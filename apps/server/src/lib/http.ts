export class UpstreamError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly url: string,
  ) {
    super(message);
    this.name = 'UpstreamError';
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpClientOptions {
  userAgent: string;
  fetch?: FetchLike;
  timeoutMs?: number;
  retries?: number;
}

export interface HttpClient {
  json<T = unknown>(url: string): Promise<T>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** JSON fetcher with a timeout, an identifying User-Agent, and a retry on transient failures. */
export function createHttpClient({
  userAgent,
  fetch: fetchImpl = globalThis.fetch,
  timeoutMs = 15_000,
  retries = 1,
}: HttpClientOptions): HttpClient {
  return {
    async json<T>(url: string): Promise<T> {
      let lastError: unknown;
      for (let attempt = 0; attempt <= retries; attempt++) {
        if (attempt > 0) await sleep(400 * attempt);
        try {
          const res = await fetchImpl(url, {
            headers: { 'User-Agent': userAgent, Accept: 'application/geo+json, application/json' },
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (!res.ok) {
            const error = new UpstreamError(`Upstream responded ${res.status}`, res.status, url);
            if (res.status < 500 && res.status !== 429) throw error;
            lastError = error;
            continue;
          }
          return (await res.json()) as T;
        } catch (error) {
          if (
            error instanceof UpstreamError &&
            error.status != null &&
            error.status < 500 &&
            error.status !== 429
          ) {
            throw error;
          }
          lastError =
            error instanceof UpstreamError
              ? error
              : new UpstreamError(
                  error instanceof Error && error.name === 'TimeoutError'
                    ? `Upstream timed out after ${timeoutMs} ms`
                    : `Upstream unreachable: ${error instanceof Error ? error.message : String(error)}`,
                  null,
                  url,
                );
        }
      }
      throw lastError;
    },
  };
}
