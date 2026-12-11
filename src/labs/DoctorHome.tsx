import { useEffect, useId, useState } from 'react';
import { ArrowLeft, ChevronRight, LogOut, UserRound } from 'lucide-react';
import { Button, Modal } from '../components/UI';
import { localDate, text, type Language } from '../diary/model';
import * as api from '../account/api';
import { ANALYTE_GROUPS, ANALYTES, parseValue, reference, type AnalyteGroup } from './analytes';
import { formatDate, ReferenceNote, ResultCard } from './Results';
import './labs.css';

type Props = { lang: Language; account: api.Account; patientId: string; notify: (m: string) => void; onSignOut: () => void };

/** The doctor's workspace: their patients (those who chose them) and lab results. No diaries, no family trees. */
export function DoctorHome({ lang, account, patientId, notify, onSignOut }: Props) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  return <>
    <div className="page-heading"><div><p className="welcome-label">{t('Кабинет врача', 'Дәрігер кабинеті')}</p><h1>{account.fullName || account.username}</h1>
      <p>{t('Здесь пациенты, которые выбрали вас лечащим врачом. Вы видите их логин и анализы; дневник и семейное древо остаются закрытыми.', 'Мұнда сізді емдеуші дәрігер ретінде таңдаған пациенттер. Сіз олардың логині мен талдауларын көресіз; күнделік пен шежіре жабық.')}</p></div>
      <Button variant="secondary" onClick={onSignOut}><LogOut size={16} aria-hidden="true" />{t('Выйти', 'Шығу')}</Button></div>
    {patientId ? <PatientCard key={patientId} lang={lang} id={patientId} notify={notify} /> : <PatientList lang={lang} />}
  </>;
}

function PatientList({ lang }: { lang: Language }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const [patients, setPatients] = useState<api.CarePatient[] | null>(null), [error, setError] = useState(false);
  useEffect(() => { api.myPatients().then(setPatients).catch(() => setError(true)); }, []);
  if (error) return <p role="alert" className="inline-error">{t('Не удалось загрузить пациентов. Проверьте связь и обновите страницу.', 'Пациенттерді жүктеу мүмкін болмады. Байланысты тексеріп, бетті жаңартыңыз.')}</p>;
  if (!patients) return <p className="lab-loading">{t('Загружаем…', 'Жүктелуде…')}</p>;
  if (!patients.length) return <section className="panel full-empty"><UserRound size={30} aria-hidden="true" /><p>{t('Пока ни один пациент не выбрал вас лечащим врачом. Пациент делает это сам на странице «Анализы».', 'Әзірге бірде-бір пациент сізді емдеуші дәрігер ретінде таңдамады. Пациент мұны «Талдаулар» бетінде өзі жасайды.')}</p></section>;
  return <section className="panel lab-patients"><h2>{t('Мои пациенты', 'Менің пациенттерім')} <span>{patients.length}</span></h2>
    <ul>{patients.map(p => <li key={p.id}><a href={`#/patients/${p.id}`}><UserRound size={18} aria-hidden="true" /><span><b>{p.username}</b><small>{t('выбрал(а) вас', 'сізді таңдады')} {formatDate(p.since.slice(0, 10), lang)}</small></span><ChevronRight size={16} aria-hidden="true" /></a></li>)}</ul>
  </section>;
}

function PatientCard({ lang, id, notify }: { lang: Language; id: string; notify: (m: string) => void }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const [data, setData] = useState<{ patient: { username: string }; results: api.LabResult[] } | null>(null), [missing, setMissing] = useState(false);
  const [removing, setRemoving] = useState<api.LabResult | null>(null);
  const load = () => api.patientLabs(id).then(setData).catch(e => { if (e instanceof api.ApiError && e.status === 404) setMissing(true); else notify(t('Нет связи с сервером', 'Сервермен байланыс жоқ')); });
  useEffect(() => { void load(); }, [id]);
  async function remove(r: api.LabResult) {
    setRemoving(null);
    try { await api.removeLab(r.id); notify(t('Анализ удалён', 'Талдау жойылды')); await load(); }
    catch { notify(t('Не удалось удалить анализ', 'Талдауды жою мүмкін болмады')); }
  }
  const back = <a className="text-link lab-back" href="#/patients"><ArrowLeft size={16} aria-hidden="true" />{t('Все пациенты', 'Барлық пациенттер')}</a>;
  if (missing) return <>{back}<section className="panel full-empty"><p>{t('Этот пациент больше не выбрал вас лечащим врачом, или такого пациента нет.', 'Бұл пациент сізді енді емдеуші дәрігер ретінде таңдамаған немесе мұндай пациент жоқ.')}</p></section></>;
  if (!data) return <>{back}<p className="lab-loading">{t('Загружаем…', 'Жүктелуде…')}</p></>;
  return <>{back}
    <h2 className="lab-patient-title">{t('Пациент', 'Пациент')}: {data.patient.username}</h2>
    <LabForm lang={lang} patientId={id} onSaved={async () => { notify(t('Анализ сохранён — пациент уже видит его', 'Талдау сақталды — пациент оны көріп тұр')); await load(); }} />
    <h2 className="lab-section-title">{t('Анализы пациента', 'Пациент талдаулары')}</h2>
    {data.results.length ? <div className="lab-list">{data.results.map(r => <ResultCard key={r.id} result={r} lang={lang} onRemove={r.mine ? () => setRemoving(r) : undefined} />)}<ReferenceNote lang={lang} /></div>
      : <p className="fam-muted">{t('Анализов пока нет.', 'Талдаулар әлі жоқ.')}</p>}
    {removing && <Modal title={t('Удалить анализ?', 'Талдауды жою керек пе?')} lang={lang} onClose={() => setRemoving(null)}>
      <p>{t(`Анализ от ${formatDate(removing.takenOn, lang)} исчезнет и у пациента. Если в нём ошибка — удалите и внесите заново.`, `${formatDate(removing.takenOn, lang)} талдауы пациентте де жойылады. Қате болса — жойып, қайта енгізіңіз.`)}</p>
      <div className="modal-actions"><Button variant="secondary" onClick={() => setRemoving(null)}>{t('Оставить', 'Қалдыру')}</Button><Button variant="danger" onClick={() => remove(removing)}>{t('Удалить', 'Жою')}</Button></div>
    </Modal>}
  </>;
}

function LabForm({ lang, patientId, onSaved }: { lang: Language; patientId: string; onSaved: () => Promise<void> }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk), id = useId();
  const [takenOn, setTakenOn] = useState(localDate()), [raw, setRaw] = useState<Record<string, string>>({}), [note, setNote] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const filled = Object.entries(raw).filter(([, v]) => v.trim());
  const bad = filled.filter(([, v]) => parseValue(v) === null).map(([c]) => c);
  async function save() {
    if (!filled.length) { setError(t('Введите хотя бы один показатель.', 'Кемінде бір көрсеткішті енгізіңіз.')); return; }
    if (bad.length) { setError(t('Проверьте выделенные поля: нужно число, например 5,4.', 'Белгіленген өрістерді тексеріңіз: сан керек, мысалы 5,4.')); return; }
    setBusy(true); setError('');
    try {
      await api.addLab(patientId, { takenOn, values: Object.fromEntries(filled.map(([c, v]) => [c, parseValue(v)!])), note: note.trim() });
      setRaw({}); setNote(''); setTakenOn(localDate());
      await onSaved();
    } catch (e) {
      setError(e instanceof api.ApiError && e.status === 422
        ? t('Сервер не принял значения: проверьте дату и запятые (например, глюкоза 5,4, а не 54).', 'Сервер мәндерді қабылдамады: күн мен үтірлерді тексеріңіз (мысалы, глюкоза 54 емес, 5,4).')
        : e instanceof api.ApiError && e.status === 404 ? t('Пациент больше не выбрал вас лечащим врачом.', 'Пациент сізді енді емдеуші дәрігер ретінде таңдамаған.')
        : t('Не удалось сохранить. Проверьте связь и попробуйте ещё раз.', 'Сақтау мүмкін болмады. Байланысты тексеріп, қайталаңыз.'));
    } finally { setBusy(false); }
  }
  return <section className="panel lab-form" aria-labelledby={id + '-title'}>
    <header><h2 id={id + '-title'}>{t('Новый биохимический анализ', 'Жаңа биохимиялық талдау')}</h2><p>{t('Заполните только сданные показатели. Дробные числа — через запятую или точку.', 'Тек тапсырылған көрсеткіштерді толтырыңыз. Бөлшек сандар — үтір немесе нүкте арқылы.')}</p></header>
    <div className="diary-field lab-date"><label htmlFor={id + '-date'}>{t('Дата сдачи', 'Тапсырылған күні')}</label><input id={id + '-date'} type="date" max={localDate()} value={takenOn} onChange={e => setTakenOn(e.target.value)} /></div>
    {(Object.keys(ANALYTE_GROUPS) as AnalyteGroup[]).map(g => <fieldset key={g} className="lab-group"><legend>{ANALYTE_GROUPS[g][lang]}</legend>
      <div className="lab-inputs">{ANALYTES.filter(x => x.group === g).map(x => <label key={x.code} className={bad.includes(x.code) ? 'is-bad' : ''}>
        <span>{x[lang]}</span>
        <span className="lab-input"><input inputMode="decimal" autoComplete="off" maxLength={10} value={raw[x.code] ?? ''} aria-invalid={bad.includes(x.code) || undefined}
          onChange={e => setRaw(r => ({ ...r, [x.code]: e.target.value.replace(/[^\d.,]/g, '') }))} /><small>{x.unit[lang]}</small></span>
        <small className="lab-ref">{t('норма', 'норма')} {reference(x, lang)}</small>
      </label>)}</div>
    </fieldset>)}
    <div className="diary-field"><label htmlFor={id + '-note'}>{t('Комментарий для пациента (необязательно)', 'Пациентке түсініктеме (міндетті емес)')}</label>
      <textarea id={id + '-note'} rows={3} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></div>
    {error && <p role="alert" className="inline-error">{error}</p>}
    <Button disabled={busy} onClick={save}>{busy ? t('Сохраняем…', 'Сақталуда…') : t('Сохранить анализ', 'Талдауды сақтау')}</Button>
  </section>;
}
