/** Talks to the server. Every failure becomes an ApiError with a message that can be shown as it is. */

export class ApiError extends Error {
  /** 0 when the server could not be reached. */
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }

  /** Worth sending again: the request never got a real answer. */
  get isPassing(): boolean {
    return this.status === 0;
  }
}

const TIMEOUT_MS = 10_000;

const unreachable = () => new ApiError(0, 'offline', 'Can’t reach the game server. Check your connection.');

export async function call<T = void>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let response: Response;
  let text: string;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      signal: abort.signal,
      ...(method !== 'GET' && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
    });
    text = await response.text();
  } catch {
    throw unreachable();
  } finally {
    clearTimeout(timer);
  }

  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // The sign-in page of a public Wi-Fi, or a proxy that has no server behind it at the moment.
    throw unreachable();
  }
  if (response.ok) return data as T;
  const error = (data as { error?: { code: string; message: string } } | null)?.error;
  throw error ? new ApiError(response.status, error.code, error.message) : unreachable();
}

export const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Refresh the page and try again.';
