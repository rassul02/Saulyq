import type { Answers, Workspace } from './intake';

export const STORAGE_KEY = 'saulyq.workspace.v1';
const detailKeys = ['conditions', 'surgeries', 'family', 'medications', 'allergies', 'smoking', 'alcohol'] as const;
const stringKeys = ['birthYear', 'concern', 'onset', 'severity', 'context', 'sleep'] as const;
function object(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function validAnswers(value: unknown): value is Answers {
  if (!object(value)) return false;
  if (!stringKeys.every(k => typeof value[k] === 'string' && value[k].length <= 5000)) return false;
  if (!['', 'female', 'male', 'unknown'].includes(value.sex as string)) return false;
  if (!['', 'better', 'same', 'worse', 'unknown'].includes(value.progression as string)) return false;
  if (!['', 'low', 'moderate', 'high', 'unknown'].includes(value.activity as string)) return false;
  return detailKeys.every(k => { const d = value[k]; return object(d) && ['yes', 'no', 'unknown', 'unanswered'].includes(d.answer as string) && typeof d.details === 'string' && d.details.length <= 5000; });
}
const validDate = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v));
const validId = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
export function decodeWorkspace(raw: string): Workspace | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!object(value) || value.version !== 1 || !validId(value.patientId) || !Array.isArray(value.records) || value.records.length > 100) return null;
    const ids = new Set();
    for (const r of value.records) {
      if (!object(r) || !validId(r.id) || ids.has(r.id) || r.patientId !== value.patientId || !validDate(r.createdAt) || !validDate(r.updatedAt)
        || !Number.isInteger(r.revision) || (r.revision as number) < 0 || !Number.isInteger(r.furthestStep) || (r.furthestStep as number) < 0 || (r.furthestStep as number) > 5
        || (r.completedAt !== null && !validDate(r.completedAt))
        || (r.confirmedRevision !== null && (!Number.isInteger(r.confirmedRevision) || r.confirmedRevision !== r.revision)) || !validAnswers(r.answers)) return null;
      ids.add(r.id);
    }
    if (value.activeId !== null && !ids.has(value.activeId)) return null;
    return value as unknown as Workspace;
  } catch { return null; }
}
export function loadWorkspace(): { workspace: Workspace | null; error: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { workspace: null, error: false };
    const workspace = decodeWorkspace(raw);
    return { workspace, error: !workspace };
  } catch { return { workspace: null, error: true }; }
}
export function saveWorkspace(workspace: Workspace): boolean {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace)); return true; } catch { return false; }
}
export function clearWorkspace(): boolean {
  try { localStorage.removeItem(STORAGE_KEY); return true; } catch { return false; }
}
