import { useEffect, useId, useState } from 'react';
import { FlaskConical, LogIn, Stethoscope } from 'lucide-react';
import { Button, Modal } from '../components/UI';
import { text, type Language } from '../diary/model';
import * as api from '../account/api';
import { ReferenceNote, ResultCard } from './Results';
import './labs.css';

/** The patient's lab results and their choice of a treating doctor. Needs an account: results come from the server. */
export function PatientLabs({ lang, signedIn, offline, notify }: { lang: Language; signedIn: boolean; offline: boolean; notify: (m: string) => void }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk), id = useId();
  const [doctors, setDoctors] = useState<api.Doctor[]>([]), [mine, setMine] = useState<api.Doctor | null>(null);
  const [results, setResults] = useState<api.LabResult[] | null>(null), [error, setError] = useState('');
  const [pick, setPick] = useState(''), [consent, setConsent] = useState(false), [busy, setBusy] = useState(false), [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    Promise.all([api.doctors(), api.myDoctor(), api.myLabs()]).then(([list, care, labs]) => {
      if (!alive) return;
      setDoctors(list); setMine(care.doctor); setResults(labs); setPick(''); setError('');
    }).catch(() => { if (alive) setError(t('Не удалось загрузить данные. Проверьте связь и обновите страницу.', 'Деректерді жүктеу мүмкін болмады. Байланысты тексеріп, бетті жаңартыңыз.')); });
    return () => { alive = false; };
  }, [signedIn]);

  async function choose() {
    if (!pick || !consent) return;
    setBusy(true);
    try { const r = await api.chooseDoctor(pick); setMine(r.doctor); setPick(''); setConsent(false); notify(t(`Лечащий врач: ${r.doctor.fullName}`, `Емдеуші дәрігер: ${r.doctor.fullName}`)); }
    catch { setError(t('Не удалось сохранить выбор. Попробуйте ещё раз.', 'Таңдауды сақтау мүмкін болмады. Қайталап көріңіз.')); }
    finally { setBusy(false); }
  }
  async function leave() {
    setConfirmLeave(false); setBusy(true);
    try { await api.leaveDoctor(); setMine(null); notify(t('Врач больше не видит ваши анализы', 'Дәрігер енді талдауларыңызды көрмейді')); }
    catch { setError(t('Не удалось отказаться от врача. Попробуйте ещё раз.', 'Дәрігерден бас тарту мүмкін болмады. Қайталап көріңіз.')); }
    finally { setBusy(false); }
  }

  const heading = <div className="page-heading"><div><h1>{t('Анализы', 'Талдаулар')}</h1><p>{t('Результаты анализов, которые вносит ваш лечащий врач.', 'Емдеуші дәрігеріңіз енгізетін талдау нәтижелері.')}</p></div></div>;
  if (!signedIn) return <>{heading}<section className="panel full-empty lab-signin">
    <FlaskConical size={34} aria-hidden="true" />
    <h2>{t('Анализы доступны в аккаунте', 'Талдаулар аккаунтта қолжетімді')}</h2>
    <p>{offline ? t('Сервер сейчас недоступен. Попробуйте позже.', 'Сервер қазір қолжетімсіз. Кейінірек көріңіз.') : t('Войдите или зарегистрируйтесь, выберите лечащего врача — и анализы, которые он внесёт, появятся здесь.', 'Кіріңіз немесе тіркеліңіз, емдеуші дәрігерді таңдаңыз — ол енгізген талдаулар осында пайда болады.')}</p>
    {!offline && <div className="lab-actions"><a className="button button-primary" href="#/login"><LogIn size={16} aria-hidden="true" />{t('Войти', 'Кіру')}</a><a className="button button-secondary" href="#/register">{t('Создать аккаунт', 'Аккаунт ашу')}</a></div>}
  </section></>;

  const others = doctors.filter(d => d.id !== mine?.id);
  return <>{heading}
    {error && <p role="alert" className="inline-error">{error}</p>}
    <section className="panel lab-doctor" aria-labelledby={id + '-doc'}>
      <div className="lab-doctor-icon"><Stethoscope size={22} aria-hidden="true" /></div>
      <div className="lab-doctor-body">
        <h2 id={id + '-doc'}>{t('Лечащий врач', 'Емдеуші дәрігер')}</h2>
        {mine ? <p className="lab-doctor-name"><b>{mine.fullName}</b>{mine.specialty && <span> · {mine.specialty}</span>}</p>
          : <p>{t('Пока не выбран. Врач видит только ваш логин и анализы — дневник и семейное древо остаются закрытыми.', 'Әлі таңдалмаған. Дәрігер тек логиніңіз бен талдауларыңызды көреді — күнделік пен шежіре жабық қалады.')}</p>}
        {others.length > 0 && <div className="lab-choose">
          <div className="diary-field"><label htmlFor={id + '-pick'}>{mine ? t('Сменить врача', 'Дәрігерді ауыстыру') : t('Выберите врача', 'Дәрігерді таңдаңыз')}</label>
            <select id={id + '-pick'} value={pick} onChange={e => setPick(e.target.value)}>
              <option value="">{t('— не выбран —', '— таңдалмаған —')}</option>
              {others.map(d => <option key={d.id} value={d.id}>{d.fullName}{d.specialty ? ` · ${d.specialty}` : ''}</option>)}
            </select></div>
          {pick && <label className="checkbox-line lab-consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
            <span>{t('Разрешаю этому врачу видеть мой логин и все мои анализы и вносить новые. Отменить можно в любой момент.', 'Осы дәрігерге логинімді және барлық талдауларымды көруге, жаңаларын енгізуге рұқсат етемін. Кез келген уақытта бас тартуға болады.')}
              {mine && <small>{t(`${mine.fullName} перестанет видеть ваши анализы.`, `${mine.fullName} талдауларыңызды енді көрмейді.`)}</small>}</span></label>}
          <div className="lab-actions">
            <Button disabled={!pick || !consent || busy} onClick={choose}>{mine ? t('Сменить врача', 'Дәрігерді ауыстыру') : t('Выбрать врача', 'Дәрігерді таңдау')}</Button>
            {mine && <Button variant="secondary" disabled={busy} onClick={() => setConfirmLeave(true)}>{t('Отказаться от врача', 'Дәрігерден бас тарту')}</Button>}
          </div>
        </div>}
        {!others.length && mine && <div className="lab-actions"><Button variant="secondary" disabled={busy} onClick={() => setConfirmLeave(true)}>{t('Отказаться от врача', 'Дәрігерден бас тарту')}</Button></div>}
        {!doctors.length && results !== null && <p className="fam-muted">{t('В системе пока нет врачей.', 'Жүйеде әзірге дәрігерлер жоқ.')}</p>}
      </div>
    </section>

    {results === null && !error && <p className="lab-loading">{t('Загружаем…', 'Жүктелуде…')}</p>}
    {results?.length === 0 && <section className="panel full-empty"><FlaskConical size={30} aria-hidden="true" /><p>{mine ? t('Анализов пока нет. Их внесёт ваш лечащий врач.', 'Талдаулар әлі жоқ. Оларды емдеуші дәрігеріңіз енгізеді.') : t('Анализов пока нет. Выберите лечащего врача — он сможет их вносить.', 'Талдаулар әлі жоқ. Емдеуші дәрігерді таңдаңыз — ол оларды енгізе алады.')}</p></section>}
    {!!results?.length && <div className="lab-list">{results.map(r => <ResultCard key={r.id} result={r} lang={lang} />)}<ReferenceNote lang={lang} /></div>}

    {confirmLeave && mine && <Modal title={t('Отказаться от врача?', 'Дәрігерден бас тарту керек пе?')} lang={lang} onClose={() => setConfirmLeave(false)}>
      <p>{t(`${mine.fullName} перестанет видеть ваши анализы и не сможет вносить новые. Уже внесённые анализы останутся у вас.`, `${mine.fullName} талдауларыңызды көрмейді және жаңаларын енгізе алмайды. Бұрын енгізілген талдаулар сізде қалады.`)}</p>
      <div className="modal-actions"><Button variant="secondary" onClick={() => setConfirmLeave(false)}>{t('Оставить', 'Қалдыру')}</Button><Button variant="danger" onClick={leave}>{t('Отказаться', 'Бас тарту')}</Button></div>
    </Modal>}
  </>;
}
