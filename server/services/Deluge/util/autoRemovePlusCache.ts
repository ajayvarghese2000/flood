import type {AutoRemovePlusExemption} from '@shared/types/AutoRemovePlus';

const REFRESH_MS = 15000;
const MAX_AGE_MS = 45000;

interface Snapshot {
  statuses: ReadonlyMap<string, AutoRemovePlusExemption>;
  canWrite: boolean;
}

const emptySnapshot: Snapshot = {statuses: new Map(), canWrite: false};

/** Optional plugin data is refreshed independently of torrent and transfer polling. */
export default class AutoRemovePlusCache {
  private snapshot = emptySnapshot;
  private refreshedAt = -Infinity;
  private nextRefresh = 0;
  private pending = false;
  private generation = 0;

  invalidate(): void {
    this.generation += 1;
    this.refreshedAt = -Infinity;
    this.nextRefresh = 0;
  }

  get(refresh: () => Promise<Snapshot>): Snapshot {
    const now = Date.now();
    if (!this.pending && now >= this.nextRefresh) {
      this.pending = true;
      const generation = this.generation;
      void refresh()
        .catch(() => emptySnapshot)
        .then((snapshot) => {
          if (this.generation === generation) {
            this.snapshot = snapshot;
            this.refreshedAt = Date.now();
            this.nextRefresh = this.refreshedAt + REFRESH_MS;
          }
        })
        .finally(() => {
          this.pending = false;
        });
    }
    return now - this.refreshedAt < MAX_AGE_MS ? this.snapshot : emptySnapshot;
  }
}
