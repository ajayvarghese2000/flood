import {EventEmitter} from 'node:events';
import tls from 'node:tls';
import {deflateSync, inflateSync} from 'node:zlib';

import {afterEach, describe, expect, it, vi} from 'vitest';

import ClientRequestManager from './clientRequestManager';
import {decode, encode, type RencodableArray, type RencodableData} from './util/rencode';
import {DELUGE_RPC_PROTOCOL_VERSION} from './util/rpcFrameDecoder';

vi.mock('node:tls');

const makeConnection = async () => {
  const socket = Object.assign(new EventEmitter(), {write: vi.fn(), destroy: vi.fn()});
  vi.mocked(tls.connect).mockReturnValueOnce(socket as unknown as tls.TLSSocket);
  const rpc = new ClientRequestManager({
    client: 'Deluge',
    type: 'rpc',
    version: 1,
    host: 'localhost',
    port: 58846,
    username: 'fixture',
    password: 'fixture',
  });
  const nextRequest = async () => {
    await vi.waitFor(() => expect(socket.write).toHaveBeenCalled());
    const frame = socket.write.mock.calls[0][0] as Buffer;
    const [request] = decode(inflateSync(frame.subarray(5))) as RencodableArray[];
    socket.write.mockClear();
    return request as [number, string, ...unknown[]];
  };
  const respond = (id: number, value: RencodableData) => {
    const data = deflateSync(encode([1, id, value]));
    const header = Buffer.alloc(5);
    header[0] = DELUGE_RPC_PROTOCOL_VERSION;
    header.writeUInt32BE(data.length, 1);
    socket.emit('data', Buffer.concat([header, data]));
  };

  socket.emit('secureConnect');
  const [info, infoMethod] = await nextRequest();
  expect(infoMethod).toBe('daemon.info');
  respond(info, '2.2.0');
  const [login, method] = await nextRequest();
  expect(method).toBe('daemon.login');
  respond(login, 10);
  return {rpc, socket, nextRequest, respond};
};

describe('Deluge optional RPC timeouts', () => {
  afterEach(() => vi.useRealTimers());

  it('drops timed-out replies and keeps ordinary RPC requests usable', async () => {
    const {rpc, socket, nextRequest, respond} = await makeConnection();
    vi.useFakeTimers();
    // Complete an ordinary call first so authentication has settled before the timeout test.
    const initial = rpc.coreGetListenPort();
    const [initialId] = await nextRequest();
    respond(initialId, '58846');
    await expect(initial).resolves.toBe('58846');

    const optional = rpc.autoRemovePlusGetConfig().catch((error: Error) => error);
    const [id, method] = await nextRequest();
    expect(method).toBe('autoremoveplus.get_config');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await optional).toMatchObject({message: 'Deluge RPC timed out: autoremoveplus.get_config'});

    const ordinary = rpc.coreGetListenPort();
    const [ordinaryId] = await nextRequest();
    respond(id, {enabled: true});
    respond(ordinaryId, '6881');
    await expect(ordinary).resolves.toBe('6881');
    expect(socket.destroy).not.toHaveBeenCalled();
  });

  it('clears the optional deadline when the socket closes', async () => {
    const {rpc, socket, nextRequest} = await makeConnection();
    vi.useFakeTimers();
    const pending = rpc.autoRemovePlusGetIgnore(['a']).catch((error: Error) => error);
    const [, method, args] = await nextRequest();
    expect(method).toBe('autoremoveplus.get_ignore');
    expect(args).toEqual([['a']]);
    socket.emit('close');
    expect(await pending).toMatchObject({message: 'Connection failed'});
    expect(vi.getTimerCount()).toBe(0);
  });

  it('preserves the manual update and bounded core status RPC argument structure', async () => {
    const {rpc, nextRequest, respond} = await makeConnection();
    const write = rpc.autoRemovePlusSetIgnore(['a', 'b'], false);
    const [writeId, writeMethod, writeArgs] = await nextRequest();
    expect(writeMethod).toBe('autoremoveplus.set_ignore');
    expect(writeArgs).toEqual([['a', 'b'], false]);
    respond(writeId, null);
    await expect(write).resolves.toBeUndefined();

    const statuses = rpc.coreGetTorrentsStatus(['name', 'label', 'trackers'], {}, false, 5000);
    const [statusId, statusMethod, statusArgs] = await nextRequest();
    expect(statusMethod).toBe('core.get_torrents_status');
    expect(statusArgs).toEqual([{}, ['name', 'label', 'trackers'], false]);
    respond(statusId, {});
    await expect(statuses).resolves.toEqual({});
  });
});
