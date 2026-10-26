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
  text(url: string): Promise<string>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** JSON fetcher with a timeout, an identifying User-Agent, and a retry on transient failures. */
export function createHttpClient({
  userAgent,
  fetch: fetchImpl = globalThis.fetch,
  timeoutMs = 15_000,
  retries = 1,
}: HttpClientOptions): HttpClient {
  async function request(url: string, accept: string): Promise<Response> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) await sleep(400 * attempt);
      try {
        const res = await fetchImpl(url, {
          headers: { 'User-Agent': userAgent, Accept: accept },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) {
          const error = new UpstreamError(`Upstream responded ${res.status}`, res.status, url);
          if (res.status < 500 && res.status !== 429) throw error;
          lastError = error;
          continue;
        }
        return res;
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
  }

  return {
    async json<T>(url: string): Promise<T> {
      // Some feeds (EONET) label JSON as RSS, so parse the body regardless of the content type.
      const res = await request(url, 'application/geo+json, application/json');
      return JSON.parse(await res.text()) as T;
    },
    async text(url: string): Promise<string> {
      const res = await request(url, 'text/csv, text/plain, */*');
      return res.text();
    },
  };
}
