import { useCallback, useEffect, useRef, useState } from 'react';
import type { Diary } from '../diary/model';
import { decodeDiary } from '../diary/storage';
import type { FamilyData } from '../family/model';
import { decodeFamily } from '../family/model';
import * as api from './api';

export type Server = 'checking' | 'online' | 'offline';
export type Sync = 'idle' | 'saving' | 'saved' | 'error';
/** Data found both in this browser and in the account: the person chooses which to keep. */
export type Choice = { diary: Diary; family: FamilyData | null; revision: number };

type Options = {
  diary: Diary; family: FamilyData;
  /** True when the records on screen are the person's own, not an empty new diary. */
  hasLocal: () => boolean;
  /** Replace the records on screen with the account's. */
  onLoad: (diary: Diary, family: FamilyData | null) => void;
  /** The browser copy is now in the account: forget it locally. */
  onTransferred: () => void;
  /** Signed out: clear the records on screen. */
  onSignedOut: () => void;
  notify: (message: string) => void;
  t: (ru: string, kk: string) => string;
};

const SAVE_DELAY = 800, RETRY_DELAY = 10_000;
const decode = (data: api.StoredState) => ({ diary: decodeDiary(JSON.stringify(data.diary)), family: data.family ? decodeFamily(JSON.stringify(data.family)) : null });

export function useAccount({ diary, family, hasLocal, onLoad, onTransferred, onSignedOut, notify, t }: Options) {
  const [server, setServer] = useState<Server>('checking');
  const [user, setUser] = useState<api.Account | null>(null);
  const [sync, setSync] = useState<Sync>('idle');
  const [choice, setChoice] = useState<Choice | null>(null);
  // Autosave runs only once the account's data is on screen, never over it with stale browser records.
  const [ready, setReady] = useState(false), [retry, setRetry] = useState(0);
  const revision = useRef(0), lastSaved = useRef(''), saving = useRef(false);
  const latest = useRef({ diary, family, hasLocal, onLoad, onTransferred, notify, t });
  latest.current = { diary, family, hasLocal, onLoad, onTransferred, notify, t };

  /** After sign-in or on start with a session: bring the account's data and the browser's together. */
  const attach = useCallback(async () => {
    const { diary, family, hasLocal, onLoad, onTransferred, notify, t } = latest.current;
    const state = await api.readState();
    revision.current = state.revision;
    const stored = state.data ? decode(state.data) : null;
    if (state.data && !stored?.diary) { setSync('error'); notify(t('Данные аккаунта не прочитались. Они не изменены.', 'Аккаунт деректері оқылмады. Олар өзгертілмеді.')); return; }
    if (stored?.diary && hasLocal()) { setChoice({ diary: stored.diary, family: stored.family, revision: state.revision }); return; }
    if (stored?.diary) {
      lastSaved.current = JSON.stringify({ diary: stored.diary, family: stored.family });
      onLoad(stored.diary, stored.family);
    } else if (hasLocal()) {
      const saved = await api.writeState(state.revision, { diary, family });
      revision.current = saved.revision; lastSaved.current = JSON.stringify({ diary, family });
      onTransferred();
      notify(t('Записи из браузера перенесены в аккаунт', 'Браузердегі жазбалар аккаунтқа көшірілді'));
    }
    setSync('saved'); setReady(true);
  }, []);

  useEffect(() => {
    let alive = true;
    api.me().then(async account => {
      if (!alive) return;
      setServer('online'); setUser(account);
      if (account && account.role !== 'doctor') await attach().catch(() => setSync('error')); // a doctor has no diary to sync
    }).catch(() => { if (alive) setServer('offline'); });
    return () => { alive = false; };
  }, [attach]);

  // Autosave: shortly after the last change, send the whole document with the revision it was based on.
  useEffect(() => {
    if (!user || !ready || choice) return;
    const body = JSON.stringify({ diary, family });
    if (body === lastSaved.current || !latest.current.hasLocal()) return; // nothing new, or an empty diary after «delete all»
    const timer = setTimeout(async function save() {
      if (saving.current) return;
      saving.current = true; setSync('saving');
      try {
        const saved = await api.writeState(revision.current, { diary, family });
        revision.current = saved.revision; lastSaved.current = body; setSync('saved');
      } catch (e) {
        if (e instanceof api.ApiError && e.status === 409) {
          // Changed in another tab or on another device: show that version rather than overwrite it.
          const { notify, t } = latest.current;
          const state = await api.readState().catch(() => null), stored = state?.data ? decode(state.data) : null;
          if (state && stored?.diary) {
            revision.current = state.revision; lastSaved.current = JSON.stringify({ diary: stored.diary, family: stored.family });
            latest.current.onLoad(stored.diary, stored.family); setSync('saved');
            notify(t('Данные изменились на другом устройстве или вкладке. Показана последняя версия.', 'Деректер басқа құрылғыда немесе қойындыда өзгерді. Соңғы нұсқа көрсетілді.'));
          } else setSync('error');
        } else if (e instanceof api.ApiError && e.status === 401) { setUser(null); setReady(false); setSync('idle'); latest.current.notify(latest.current.t('Сессия истекла. Войдите снова — несохранённые изменения остались на экране.', 'Сессия аяқталды. Қайта кіріңіз — сақталмаған өзгерістер экранда қалды.')); }
        else { setSync('error'); setTimeout(() => setRetry(n => n + 1), RETRY_DELAY); }
      } finally {
        saving.current = false;
        // Edited while this save was on its way: save again.
        if (JSON.stringify({ diary: latest.current.diary, family: latest.current.family }) !== lastSaved.current) setRetry(n => n + 1);
      }
    }, SAVE_DELAY);
    return () => clearTimeout(timer);
  }, [diary, family, user, ready, choice, retry]);

  async function signIn(kind: 'login' | 'register', username: string, password: string) {
    const account = await (kind === 'login' ? api.login : api.register)(username, password);
    setUser(account); setSync('idle');
    if (account.role !== 'doctor') { try { await attach(); } catch { setSync('error'); } }
    return account;
  }
  async function signOut() {
    try { await api.logout(); } catch { /* the session is dropped on screen either way */ }
    setUser(null); setReady(false); setSync('idle'); setChoice(null); lastSaved.current = ''; revision.current = 0;
    onSignedOut();
  }
  /** Resolves a Choice: keep the account's records, or replace them with this browser's. */
  async function resolve(keep: 'account' | 'device') {
    if (!choice) return;
    const { diary, family, onLoad, onTransferred } = latest.current;
    if (keep === 'account') { lastSaved.current = JSON.stringify({ diary: choice.diary, family: choice.family }); onLoad(choice.diary, choice.family); }
    else {
      const saved = await api.writeState(choice.revision, { diary, family });
      revision.current = saved.revision; lastSaved.current = JSON.stringify({ diary, family });
    }
    onTransferred();
    setChoice(null); setSync('saved'); setReady(true);
  }
  /** Deletes the records kept in the account (the account itself stays). */
  async function erase() {
    await api.eraseState();
    const state = await api.readState();
    revision.current = state.revision; lastSaved.current = '';
  }

  /** Changes on screen that the account does not have yet (for the «leave page?» warning). */
  const unsaved = () => !!user && ready && latest.current.hasLocal() && JSON.stringify({ diary: latest.current.diary, family: latest.current.family }) !== lastSaved.current;

  return { server, user, sync, choice, signIn, signOut, resolve, erase, unsaved };
}
