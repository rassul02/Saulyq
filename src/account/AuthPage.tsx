import { useId, useState, type FormEvent } from 'react';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { Button } from '../components/UI';
import { text, type Language } from '../diary/model';
import { ApiError } from './api';
import './account.css';

export type Mode = 'login' | 'register';

export function AuthPage({ mode, lang, offline, onSubmit }: { mode: Mode; lang: Language; offline: boolean; onSubmit: (mode: Mode, username: string, password: string) => Promise<void> }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk), id = useId();
  const [username, setUsername] = useState(''), [password, setPassword] = useState(''), [repeat, setRepeat] = useState('');
  const [adult, setAdult] = useState(false), [consent, setConsent] = useState(false);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const register = mode === 'register';

  function explain(e: unknown) {
    const code = e instanceof ApiError ? (e.status === 0 ? 'network' : e.code) : 'http';
    return ({
      invalid_credentials: t('Неверный логин или пароль.', 'Логин немесе құпиясөз қате.'),
      too_many_attempts: t('Слишком много попыток. Подождите 15 минут.', 'Әрекет тым көп. 15 минут күтіңіз.'),
      username_taken: t('Этот логин уже занят.', 'Бұл логин бос емес.'),
      password_is_username: t('Пароль не должен совпадать с логином.', 'Құпиясөз логинмен бірдей болмауы керек.'),
      network: t('Нет связи с сервером. Проверьте интернет.', 'Сервермен байланыс жоқ. Интернетті тексеріңіз.'),
    } as Record<string, string>)[code] ?? t('Не получилось. Попробуйте ещё раз.', 'Болмады. Қайталап көріңіз.');
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    const name = username.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(name)) return setError(t('Логин: от 3 до 40 символов — латинские буквы, цифры, точка, дефис или подчёркивание.', 'Логин: 3–40 таңба — латын әріптері, сандар, нүкте, сызықша немесе астын сызу.'));
    if (register) {
      if (password.length < 10 || password.length > 128) return setError(t('Пароль: от 10 до 128 символов.', 'Құпиясөз: 10–128 таңба.'));
      if (password !== repeat) return setError(t('Пароли не совпадают.', 'Құпиясөздер сәйкес емес.'));
      if (!adult) return setError(t('Подтвердите, что вам исполнилось 18 лет.', '18 жасқа толғаныңызды растаңыз.'));
      if (!consent) return setError(t('Нужно согласие на хранение записей в аккаунте.', 'Жазбаларды аккаунтта сақтауға келісім қажет.'));
    }
    setBusy(true); setError('');
    try { await onSubmit(mode, name, password); }
    catch (err) { setError(explain(err)); }
    finally { setBusy(false); }
  }

  return <div className="auth-page">
    <section className="panel auth-card">
      <div className="small-icon"><LockKeyhole size={22} aria-hidden="true" /></div>
      <h1>{register ? t('Создать аккаунт', 'Аккаунт ашу') : t('Вход в Саулық', 'Саулыққа кіру')}</h1>
      <p className="auth-lead">{register
        ? t('Записи будут храниться в аккаунте в зашифрованном виде и откроются на любом устройстве. Записи из этого браузера перенесутся автоматически.', 'Жазбалар аккаунтта шифрланып сақталады және кез келген құрылғыда ашылады. Осы браузердегі жазбалар автоматты түрде көшіріледі.')
        : t('Войдите, чтобы открыть свои записи на этом устройстве.', 'Жазбаларыңызды осы құрылғыда ашу үшін кіріңіз.')}</p>
      {offline && <p className="inline-error" role="alert">{t('Сервер Саулық сейчас недоступен. Дневник работает и без аккаунта.', 'Саулық сервері қазір қолжетімсіз. Күнделік аккаунтсыз да жұмыс істейді.')}</p>}
      <form onSubmit={submit} noValidate>
        <div className="diary-field"><label htmlFor={id + 'u'}>{t('Логин', 'Логин')}</label>
          <input id={id + 'u'} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={40} value={username} onChange={e => setUsername(e.target.value)} required /></div>
        <div className="diary-field"><label htmlFor={id + 'p'}>{t('Пароль', 'Құпиясөз')}</label>
          {register && <p>{t('Не меньше 10 символов. Удобно взять несколько слов подряд.', 'Кемінде 10 таңба. Бірнеше сөзді қатар алу ыңғайлы.')}</p>}
          <input id={id + 'p'} name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} required /></div>
        {register && <>
          <div className="diary-field"><label htmlFor={id + 'r'}>{t('Пароль ещё раз', 'Құпиясөзді қайталаңыз')}</label>
            <input id={id + 'r'} name="password-repeat" type="password" autoComplete="new-password" maxLength={128} value={repeat} onChange={e => setRepeat(e.target.value)} required /></div>
          <div className="start-checks">
            <label className="checkbox-line"><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} /><span>{t('Мне исполнилось 18 лет', 'Мен 18 жасқа толдым')}</span></label>
            <label className="checkbox-line"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>{t('Согласен(на) хранить мои записи в аккаунте Саулық', 'Жазбаларымды Саулық аккаунтында сақтауға келісемін')}<small>{t('Записи шифруются на сервере. Их можно удалить на странице «Ваши данные».', 'Жазбалар серверде шифрланады. Оларды «Деректеріңіз» бетінде жоюға болады.')}</small></span></label>
          </div>
        </>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        <Button type="submit" disabled={busy || offline} className="auth-submit">{busy ? t('Подождите…', 'Күте тұрыңыз…') : register ? t('Создать аккаунт', 'Аккаунт ашу') : t('Войти', 'Кіру')}<ArrowRight size={16} aria-hidden="true" /></Button>
      </form>
      <p className="auth-switch">{register
        ? <>{t('Уже есть аккаунт?', 'Аккаунтыңыз бар ма?')} <a className="text-link" href="#/login">{t('Войти', 'Кіру')}</a></>
        : <>{t('Нет аккаунта?', 'Аккаунтыңыз жоқ па?')} <a className="text-link" href="#/register">{t('Создать', 'Ашу')}</a></>}</p>
      <p className="auth-note">{t('Восстановления пароля пока нет — сохраните его в надёжном месте.', 'Құпиясөзді қалпына келтіру әзірге жоқ — оны сенімді жерде сақтаңыз.')}</p>
    </section>
  </div>;
}
