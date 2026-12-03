/**
 * Talks to `@sprintforge/server` on the same origin (`/api`). When the server needs a
 * token, open the dashboard once with `?token=...`; it is kept for this browser tab only.
 */
const TOKEN_KEY = 'sprintforge.token';

function storedToken(): string | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('token');
    if (fromUrl) window.sessionStorage.setItem(TOKEN_KEY, fromUrl);
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  const token = storedToken();
  return token ? { ...extra, authorization: `Bearer ${token}` } : extra;
}

const withQuery = (base: string, qs: string) => (qs ? `${base}?${qs}` : base);

/** A URL a browser can open directly (videos, raw files, the event stream). */
export function apiUrl(path: string, query: Record<string, string> = {}): string {
  const token = storedToken();
  const params = new URLSearchParams({ ...query, ...(token ? { token } : {}) });
  return withQuery(`/api${path}`, params.toString());
}

async function parse<T>(res: Response): Promise<T> {
  if (res.ok) return (await res.json()) as T;
  let message = res.statusText;
  try {
    const body = (await res.json()) as { error?: string; detail?: string };
    message = body.detail ?? body.error ?? message;
  } catch {
    // not JSON
  }
  throw new ApiError(res.status, message);
}

export async function getJson<T>(path: string, query: Record<string, string> = {}): Promise<T> {
  const url = withQuery(`/api${path}`, new URLSearchParams(query).toString());
  return parse<T>(await fetch(url, { headers: headers() }));
}

/** A raw project file (under .forge/ or docs/) as text; null when it doesn't exist. */
export async function getText(path: string): Promise<string | null> {
  const res = await fetch(`/api/files?${new URLSearchParams({ path }).toString()}`, {
    headers: headers(),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, res.statusText);
  return res.text();
}

export async function sendJson<T>(method: 'POST' | 'PUT', path: string, body: unknown): Promise<T> {
  return parse<T>(
    await fetch(`/api${path}`, {
      method,
      headers: headers({ 'content-type': 'application/json' }),
      body: JSON.stringify(body),
    }),
  );
}

export async function upload(files: readonly File[]): Promise<{ files: string[] }> {
  const form = new FormData();
  for (const file of files) form.append('file', file, file.name);
  return parse(await fetch('/api/uploads', { method: 'POST', headers: headers(), body: form }));
}
