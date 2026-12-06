import {clientExtensionsSchema} from '@shared/schema/api/clientExtensions';
import {clientSettingsSchema, setClientSettingsSchema} from '@shared/schema/ClientSettings';
import type {SetClientSettingsOptions} from '@shared/types/api/client';
import type {ClientSettings} from '@shared/types/ClientSettings';
import type {FastifyInstance, FastifyReply, FastifyRequest} from 'fastify';
import {ZodTypeProvider} from 'fastify-type-provider-zod';
import {boolean, strictObject, z} from 'zod';

import {getRequiredAuthContext} from '../../middleware/authenticate';
import requireAdmin from '../../middleware/requireAdmin';
import DelugeClientGatewayService from '../../services/Deluge/clientGatewayService';

const SAFE_CLIENT_SETTINGS: Array<keyof ClientSettings> = ['throttleGlobalDownSpeed', 'throttleGlobalUpSpeed'];

const clientRoutes = async (fastify: FastifyInstance) => {
  const typedFastify = fastify.withTypeProvider<ZodTypeProvider>();

  // Return extension capabilities and status for the authenticated user's torrent client.
  typedFastify.get(
    '/extensions',
    {
      schema: {
        summary: 'Get client extensions',
        description: 'Get native label options and read-only AutoRemovePlus status, when available.',
        tags: ['Client'],
        security: [{User: []}],
        querystring: z.object({
          hashes: z.string().max(6500).optional(),
          labelsOnly: z.enum(['true', 'false']).optional(),
        }),
        response: {200: clientExtensionsSchema},
      },
    },
    async (request) => {
      const {services} = getRequiredAuthContext(request);
      const gateway = services.clientGatewayService;
      if (!(gateway instanceof DelugeClientGatewayService)) {
        return {singleLabel: false, labelPluginEnabled: false, labels: [], autoRemovePlus: null};
      }
      const hashes = (request.query.hashes ?? '').split(',').filter(Boolean).slice(0, 100);
      return gateway.getClientExtensions(hashes, request.query.labelsOnly === 'true');
    },
  );

  typedFastify.patch(
    '/extensions/autoremoveplus/ignore',
    {
      schema: {
        summary: 'Set manual AutoRemovePlus exemptions',
        tags: ['Client'],
        security: [{User: []}],
        body: z.object({
          hashes: z
            .array(z.string().regex(/^[a-fA-F0-9]{40}$/))
            .min(1)
            .max(100),
          ignored: z.boolean(),
        }),
        response: {200: z.void()},
      },
    },
    async (request) => {
      const {services} = getRequiredAuthContext(request);
      const gateway = services.clientGatewayService;
      if (!(gateway instanceof DelugeClientGatewayService)) {
        throw new Error('AutoRemovePlus is only supported by Deluge.');
      }
      await gateway.setAutoRemovePlusIgnore(request.body.hashes, request.body.ignored);
      void services.torrentService.fetchTorrentList();
    },
  );

  typedFastify.get(
    '/connection-test',
    {
      schema: {
        summary: 'Test client connection',
        description: 'Check torrent client connectivity.',
        tags: ['Client'],
        security: [{User: []}],
        response: {
          200: strictObject({
            isConnected: boolean(),
          }),
        },
      },
    },
    async (req): Promise<{isConnected: boolean}> => {
      const authedContext = getRequiredAuthContext(req);
      await authedContext.services.clientGatewayService.testGateway();
      return {isConnected: true};
    },
  );

  typedFastify.get(
    '/settings',
    {
      schema: {
        summary: 'Get client settings',
        description: 'Fetch current torrent client settings.',
        tags: ['Client'],
        security: [{User: []}],
        response: {
          200: clientSettingsSchema,
        },
      },
    },
    async (req): Promise<ClientSettings> => {
      const authedContext = getRequiredAuthContext(req);
      return authedContext.services.clientGatewayService.getClientSettings();
    },
  );

  const enforceAdminForSensitiveSettings = async (
    req: FastifyRequest<{Body: SetClientSettingsOptions}>,
    reply: FastifyReply,
  ) => {
    getRequiredAuthContext(req);
    if (
      Object.keys(req.body ?? {}).some((key) => {
        return !SAFE_CLIENT_SETTINGS.includes(key as keyof ClientSettings);
      })
    ) {
      await requireAdmin(req, reply);
    }
  };

  typedFastify.patch(
    '/settings',
    {
      preHandler: enforceAdminForSensitiveSettings,
      schema: {
        summary: 'Update client settings',
        description: 'Update torrent client settings.',
        tags: ['Client'],
        security: [{User: []}],
        body: setClientSettingsSchema,
        response: {
          200: z.void(),
        },
      },
    },
    async (req: FastifyRequest<{Body: SetClientSettingsOptions}>) => {
      const authedContext = getRequiredAuthContext(req);
      return authedContext.services.clientGatewayService.setClientSettings(req.body);
    },
  );
};

export default clientRoutes;
