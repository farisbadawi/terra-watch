import { SOURCES, type SourceHealth, type SourceId } from '@terra/shared';

/** Tracks the outcome of every upstream call so the UI can show a per-source status. */
export class SourceHealthRegistry {
  private state = new Map<SourceId, SourceHealth>();

  constructor(private readonly now: () => number = Date.now) {
    for (const source of Object.values(SOURCES)) {
      if (source.kind !== 'data') continue;
      this.state.set(source.id, {
        id: source.id,
        state: 'unknown',
        lastSuccessAt: null,
        lastErrorAt: null,
        lastError: null,
        latencyMs: null,
      });
    }
  }

  success(id: SourceId, latencyMs: number) {
    const prev = this.get(id);
    this.state.set(id, {
      ...prev,
      state: 'ok',
      lastSuccessAt: new Date(this.now()).toISOString(),
      latencyMs: Math.round(latencyMs),
    });
  }

  /** `hasFallback` means a cached copy is still being served, so the source is degraded, not down. */
  failure(id: SourceId, error: unknown, hasFallback: boolean) {
    const prev = this.get(id);
    this.state.set(id, {
      ...prev,
      state: hasFallback ? 'degraded' : 'down',
      lastErrorAt: new Date(this.now()).toISOString(),
      lastError: error instanceof Error ? error.message : String(error),
    });
  }

  get(id: SourceId): SourceHealth {
    return (
      this.state.get(id) ?? {
        id,
        state: 'unknown',
        lastSuccessAt: null,
        lastErrorAt: null,
        lastError: null,
        latencyMs: null,
      }
    );
  }

  all(): SourceHealth[] {
    return [...this.state.values()];
  }
}
