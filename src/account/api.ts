// Client for the Saulyq API (backend/). The session lives in an HttpOnly cookie; changes carry the CSRF token from login or /me.
export type Account = { username: string };
export type StoredState = { diary: unknown; family: unknown };
export type ServerState = { revision: number; updatedAt: string; data: StoredState | null };

export class ApiError extends Error {
  constructor(public status: number, public code: string, public body?: Record<string, unknown>) { super(code); }
}

let csrf = '';

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method, credentials: 'same-origin', cache: 'no-store',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(method === 'GET' ? {} : { 'X-CSRF-Token': csrf }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch { throw new ApiError(0, 'network'); }
  const json = response.headers.get('content-type')?.includes('application/json') ? await response.json().catch(() => null) : null;
  if (!response.ok) throw new ApiError(response.status, typeof json?.detail === 'string' ? json.detail : response.status === 422 ? 'invalid' : 'http', json ?? undefined);
  return json as T;
}

type Signed = { user: Account; csrf: string };
const signed = (r: Signed) => { csrf = r.csrf; return r.user; };

/** The signed-in account, null when signed out. Throws ApiError(0 | 404 | 5xx) when there is no API (static hosting). */
export async function me(): Promise<Account | null> {
  try { return signed(await call<Signed>('GET', '/auth/me')); }
  catch (e) { if (e instanceof ApiError && e.status === 401) return null; throw e; }
}
export const login = async (username: string, password: string) => signed(await call<Signed>('POST', '/auth/login', { username, password }));
export const register = async (username: string, password: string) => signed(await call<Signed>('POST', '/auth/register', { username, password }));
export async function logout() { await call('POST', '/auth/logout'); csrf = ''; }
export const readState = () => call<ServerState>('GET', '/state');
export const writeState = (revision: number, data: StoredState) => call<{ revision: number; updatedAt: string }>('PUT', '/state', { revision, data });
export const eraseState = () => call<null>('DELETE', '/state');
