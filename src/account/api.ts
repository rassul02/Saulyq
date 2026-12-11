// Client for the Saulyq API (backend/). The session lives in an HttpOnly cookie; changes carry the CSRF token from login or /me.
/** `role`: a patient signs up; a doctor account is created by an administrator. */
export type Account = { username: string; role: 'patient' | 'doctor'; fullName: string | null };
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

// Treating doctor and lab results (backend/saulyq/routes/care.py).
export type Doctor = { id: string; fullName: string; specialty: string };
export type LabValues = Record<string, number>;
export type LabResult = { id: string; takenOn: string; values: LabValues; note: string; doctor: string | null; mine: boolean; createdAt: string };
export type CarePatient = { id: string; username: string; since: string };
export const doctors = () => call<Doctor[]>('GET', '/doctors');
export const myDoctor = () => call<{ doctor: Doctor | null }>('GET', '/care');
export const chooseDoctor = (doctorId: string) => call<{ doctor: Doctor }>('PUT', '/care', { doctorId });
export const leaveDoctor = () => call<null>('DELETE', '/care');
export const myLabs = () => call<LabResult[]>('GET', '/labs');
export const myPatients = () => call<CarePatient[]>('GET', '/doctor/patients');
export const patientLabs = (id: string) => call<{ patient: { id: string; username: string }; results: LabResult[] }>('GET', `/doctor/patients/${encodeURIComponent(id)}/labs`);
export const addLab = (id: string, lab: { takenOn: string; values: LabValues; note: string }) => call<{ id: string }>('POST', `/doctor/patients/${encodeURIComponent(id)}/labs`, lab);
export const removeLab = (id: string) => call<null>('DELETE', `/doctor/labs/${encodeURIComponent(id)}`);
