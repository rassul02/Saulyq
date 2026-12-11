import { useEffect, useId, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Button, Modal } from '../components/UI';
import { text, type Language } from '../domain/intake';
import { isAncestor, RELATIVE_LABELS, unions, UNION_STATUSES, type AddOptions, type Member, type RelativeKind, type Sex, type UnionStatus } from './engine';
import { CONDITION_GROUPS, CONDITIONS, conditionKey, conditionLabel, courseLabel, courseOf, coursesFor, validYear, withCourse, withYear, YEAR_MIN, type ConditionGroup, type CourseStatus } from './model';
import { COLORS, defaultCoParent, OtherParent, Shape, fillOf, statusLabel } from './PedigreeChart';

export function MemberEditor({ person, members, justAdded, lang, error, onChange, onParents, onAdd, onUnion, onSelect, onRemove }: {
  person: Member | undefined; members: Member[]; justAdded: string | null; lang: Language; error: string;
  onChange: (patch: Partial<Member>, key: string) => void; onParents: (parents: string[]) => void;
  onAdd: (kind: RelativeKind, options?: AddOptions) => void; onUnion: (other: string, status: UnionStatus | null) => void;
  onSelect: (id: string) => void; onRemove: () => void;
}) {
  const t = (ru: string, kk: string) => text(lang, ru, kk), id = useId();
  const [tab, setTab] = useState<'main' | 'health'>('main'), [filter, setFilter] = useState(''), [confirm, setConfirm] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const defaultOther = person ? defaultCoParent(members, person.id) : '';
  const [other, setOther] = useState(defaultOther);
  useEffect(() => { setConfirm(false); setFilter(''); }, [person?.id]);
  useEffect(() => setOther(defaultOther), [person?.id, defaultOther]);
  useEffect(() => {
    if (person && person.id === justAdded) { setTab('main'); requestAnimationFrame(() => { nameRef.current?.focus(); nameRef.current?.select(); }); }
  }, [justAdded, person?.id]);

  if (!person) return <section className="panel fam-editor"><h2>{t('Карточка родственника', 'Туыстың карточкасы')}</h2><p className="fam-muted">{t('Нажмите на человека на схеме, чтобы посмотреть и изменить его данные.', 'Деректерін көру және өзгерту үшін сызбадағы адамды басыңыз.')}</p></section>;

  const q = filter.trim().toLocaleLowerCase();
  const matches = (c: string) => conditionLabel(c, lang).toLocaleLowerCase().includes(q);
  // The person's own wording first, then the catalog by group.
  const groups = ([
    [t('Ваши записи', 'Сіздің жазбаларыңыз'), person.conditions.filter(c => !CONDITIONS[c] && matches(c))],
    ...(Object.keys(CONDITION_GROUPS) as ConditionGroup[]).map(g => [CONDITION_GROUPS[g][lang], Object.keys(CONDITIONS).filter(c => CONDITIONS[c].group === g && matches(c))]),
  ] as [string, string[]][]).filter(([, cs]) => cs.length);
  const list = groups.flatMap(([, cs]) => cs);
  const typed = filter.trim() ? conditionKey(filter) : '';
  const canAddCustom = !!typed && !person.conditions.includes(typed) && !list.some(c => c === typed);
  const toggle = (c: string, on: boolean) => onChange(on ? { conditions: [...person.conditions, c] } : { conditions: person.conditions.filter(x => x !== c), diagnosed: withYear(person, c, null), course: withCourse(person, c, undefined) }, '');
  const birthYear = person.age && !person.deceased ? new Date().getFullYear() - Number(person.age) : null;
  const addTyped = () => { if (typed && !person.conditions.includes(typed)) toggle(typed, true); setFilter(''); };
  const known = person.parents.map(p => members.find(m => m.id === p)).filter((p): p is Member => !!p && !p.unknown);
  const isDisabled = (k: RelativeKind) => (k === 'father' && known.some(p => p.sex === 'm')) || (k === 'mother' && known.some(p => p.sex === 'f'));
  const relatives: [string, RelativeKind[]][] = [[t('Родители', 'Ата-ана'), ['father', 'mother']], [t('Братья и сёстры', 'Бауырлар'), ['brother', 'sister']], [t('Дети', 'Балалар'), ['son', 'daughter']]];
  const myUnions = unions(members).filter(u => u.a === person.id || u.b === person.id).map(u => ({ other: members.find(m => m.id === (u.a === person.id ? u.b : u.a))!, status: u.status }));
  const linkable = members.filter(m => m.id !== person.id && !m.unknown && !myUnions.some(u => u.other.id === m.id) && !isAncestor(members, m.id, person.id) && !isAncestor(members, person.id, m.id));
  const sexes: [Sex, string][] = [['m', t('Мужской', 'Ер')], ['f', t('Женский', 'Әйел')], ['u', t('Не знаю', 'Білмеймін')]];

  return <section className="panel fam-editor" aria-labelledby={id + '-title'}>
    <header className="fam-editor-head">
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><Shape sex={person.sex} x={22} y={22} r={14} width={2} dashed={person.unknown} fill={fillOf(person)} stroke={COLORS.muted} /></svg>
      <div><h2 id={id + '-title'}>{person.name || t('Без имени', 'Атауы жоқ')}</h2><span>{person.me ? t('Главный человек этого древа', 'Осы шежіренің басты адамы') : person.unknown ? t('Данные не заполнены', 'Деректер толтырылмаған') : t('Родственник', 'Туыс')}</span></div>
    </header>
    {person.unknown && <p className="form-tip fam-tip">{t('Это пустая карточка: она связывает братьев и сестёр через общих родителей. Укажите имя и пол, если знаете.', 'Бұл бос карточка: ол бауырларды ортақ ата-ана арқылы байланыстырады. Білсеңіз, атын және жынысын көрсетіңіз.')}</p>}

    <div className="sheet-tabs" role="group" aria-label={t('Раздел карточки', 'Карточка бөлімі')}>
      <button aria-pressed={tab === 'main'} onClick={() => setTab('main')}>{t('Основное', 'Негізгі')}</button>
      <button aria-pressed={tab === 'health'} onClick={() => setTab('health')}>{t('Здоровье', 'Денсаулық')}{person.conditions.length > 0 && <span className="fam-count">{person.conditions.length}</span>}</button>
    </div>

    {tab === 'main' && <>
      <div className="diary-field"><label htmlFor={id + '-name'}>{t('Имя или псевдоним', 'Аты немесе бүркеншік аты')}</label>
        <input id={id + '-name'} ref={nameRef} autoComplete="off" maxLength={200} value={person.unknown ? '' : person.name} placeholder={person.unknown ? t('Например, бабушка Анна', 'Мысалы, Айгүл әже') : t('Введите имя', 'Атын енгізіңіз')} onChange={e => onChange({ name: e.target.value, unknown: false }, 'name:' + person.id)} />
        {person.id === justAdded && <p className="fam-hint">{t('Добавлено. Введите имя, чтобы было проще находить человека на схеме.', 'Қосылды. Сызбадан оңай табу үшін атын енгізіңіз.')}</p>}
      </div>
      <fieldset className="diary-detail"><legend>{t('Пол (для формы значка)', 'Жынысы (белгі пішіні үшін)')}</legend>
        <div className="choices">{sexes.map(([v, l]) => <label key={v} className={`choice ${person.sex === v ? 'selected' : ''}`}><input type="radio" name={id + '-sex'} value={v} checked={person.sex === v} onChange={() => onChange({ sex: v, unknown: false }, '')} /><span>{l}</span></label>)}</div>
      </fieldset>
      <div className="diary-field"><label htmlFor={id + '-age'}>{t('Возраст', 'Жасы')}</label>
        <input id={id + '-age'} className="short-input" type="number" min="0" max="130" inputMode="numeric" value={person.age} placeholder={t('Необязательно', 'Міндетті емес')} onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 3); if (v === '' || Number(v) <= 130) onChange({ age: v }, 'age:' + person.id); }} />
      </div>
      <label className="checkbox-line fam-deceased"><input type="checkbox" checked={!!person.deceased} onChange={e => onChange({ deceased: e.target.checked || undefined }, '')} /><span>{t('Умер(ла)', 'Қайтыс болған')}<small>{t('Возраст тогда — на момент смерти. На схеме символ будет перечёркнут.', 'Бұл жағдайда жасы — қайтыс болған кездегі жасы. Сызбада белгі сызылады.')}</small></span></label>
      <section className="fam-unions" aria-labelledby={id + '-unions'}>
        <h3 id={id + '-unions'}>{t('Супруги и партнёры', 'Жұбайлары мен серіктері')}</h3>
        {myUnions.length ? myUnions.map(u => <div className="fam-union-row" key={u.other.id}>
          <button className="text-link" onClick={() => onSelect(u.other.id)}>{u.other.name}</button>
          <select aria-label={t('Статус союза с', 'Одақ мәртебесі:') + ' ' + u.other.name} value={u.status} onChange={e => onUnion(u.other.id, e.target.value as UnionStatus)}>{UNION_STATUSES.map(s => <option key={s} value={s}>{statusLabel(s, lang)}</option>)}</select>
          <button className="icon-button" aria-label={t('Убрать связь с', 'Байланысты алып тастау:') + ' ' + u.other.name} title={t('Убрать связь (человек останется в древе)', 'Байланысты алып тастау (адам шежіреде қалады)')} onClick={() => onUnion(u.other.id, null)}><X size={16} aria-hidden="true" /></button>
        </div>) : <p>{t('Пока нет. Бывших супругов тоже можно добавить — это помогает понять, от какого брака дети.', 'Әзірге жоқ. Бұрынғы жұбайларды да қосуға болады — балалардың қай некеден екенін түсінуге көмектеседі.')}</p>}
        <div className="fam-union-actions">
          <Button variant="secondary" onClick={() => onAdd('spouse', { status: 'married' })}><Plus size={14} aria-hidden="true" />{t('Супруг(а)', 'Жұбайы')}</Button>
          <Button variant="secondary" onClick={() => onAdd('spouse', { status: 'divorced' })}><Plus size={14} aria-hidden="true" />{t('Бывший(ая) супруг(а)', 'Бұрынғы жұбайы')}</Button>
          <Button variant="secondary" onClick={() => onAdd('spouse', { status: 'partner' })}><Plus size={14} aria-hidden="true" />{t('Партнёр без брака', 'Некесіз серігі')}</Button>
        </div>
        {linkable.length > 0 && <div className="diary-field"><label htmlFor={id + '-link'}>{t('Отметить союз с человеком из древа', 'Шежіредегі адаммен одақты белгілеу')}</label>
          <select id={id + '-link'} value="" onChange={e => { if (e.target.value) onUnion(e.target.value, 'married'); }}><option value="">{t('Выберите человека', 'Адамды таңдаңыз')}</option>{linkable.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>}
      </section>
      <div className="fam-relatives">
        <h3>{t('Добавить родственника', 'Туыс қосу')}</h3>
        <p>{t('Или нажмите «+» рядом с человеком на схеме.', 'Немесе сызбадағы адамның жанындағы «+» белгісін басыңыз.')}</p>
        {relatives.map(([title, kinds]) => <div className="fam-relative-row" key={title}><span>{title}</span>{kinds.map(k => <button key={k} className="button button-secondary" disabled={isDisabled(k)} onClick={() => onAdd(k, (k === 'son' || k === 'daughter') && other ? { otherParent: other } : undefined)}><Plus size={14} aria-hidden="true" />{RELATIVE_LABELS[lang][k]}</button>)}</div>)}
        <OtherParent members={members} id={person.id} value={other} onChange={setOther} lang={lang} />
      </div>
      <details className="fam-advanced">
        <summary>{t('Ручная настройка связей', 'Байланыстарды қолмен баптау')}</summary>
        <p>{t('Обычно не нужно: связи создаются автоматически.', 'Әдетте қажет емес: байланыстар автоматты түрде жасалады.')}</p>
        {[0, 1].map(i => <div className="diary-field" key={i}><label htmlFor={`${id}-parent-${i}`}>{t('Родитель', 'Ата-ана')} {i + 1}</label>
          <select id={`${id}-parent-${i}`} value={person.parents[i] || ''} onChange={e => { const p = [...person.parents]; p[i] = e.target.value; onParents(p.filter(Boolean)); }}>
            <option value="">{t('Не указан', 'Көрсетілмеген')}</option>
            {members.filter(m => m.id !== person.id).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select></div>)}
      </details>
      {!person.me && <Button variant="danger" className="fam-remove" onClick={() => setConfirm(true)}><Trash2 size={16} aria-hidden="true" />{t('Удалить родственника', 'Туысты жою')}</Button>}
    </>}

    {tab === 'health' && <>
      <p className="fam-muted">{t('Отметьте заболевания, о которых известно в семье. Это записи со слов, а не подтверждённые диагнозы.', 'Отбасында белгілі ауруларды белгілеңіз. Бұл расталған диагноз емес, айтуы бойынша жазба.')}</p>
      {person.conditions.length > 0 && <ul className="fam-records" aria-label={t('Отмеченные заболевания', 'Белгіленген аурулар')}>{person.conditions.map(c => {
        const label = conditionLabel(c, lang), course = courseOf(person, c), since = person.diagnosed?.[c], kind = CONDITIONS[c]?.kind;
        const beforeBirth = { min: birthYear === null ? null : birthYear - 1, note: t('Раньше года рождения по возрасту', 'Жасы бойынша туған жылынан ерте') };
        const options = [...coursesFor(c), ...(course && !coursesFor(c).includes(course.status) ? [course.status] : [])]; // keep a status set before the catalog changed
        const yearLabel = course?.status === 'cured' ? t('Год выздоровления', 'Сауыққан жылы') : course?.status === 'relapse' ? t('Год рецидива', 'Рецидив жылы') : t('С какого года', 'Қай жылдан');
        return <li key={c} className={course?.status === 'cured' ? 'is-cured' : ''}>
          <span className="fam-record-dot" aria-hidden="true" /><b>{label}</b>
          <YearInput key={person.id + c} value={since} soft={[beforeBirth]} lang={lang} label={(kind === 'event' ? t('Год, когда случилось', 'Болған жылы') : t('Год диагноза', 'Диагноз жылы')) + ': ' + label} onChange={y => onChange({ diagnosed: withYear(person, c, y) }, `year:${person.id}:${c}`)} />
          <button className="icon-button" onClick={() => toggle(c, false)} aria-label={t('Убрать', 'Алып тастау') + ': ' + label}><X size={15} aria-hidden="true" /></button>
          {options.length > 0 && <div className="fam-record-cure">
            <select aria-label={t('Течение', 'Ағымы') + ': ' + label} value={course?.status ?? ''} onChange={e => onChange({ course: withCourse(person, c, e.target.value ? { status: e.target.value as CourseStatus, ...(course?.year ? { year: course.year } : {}) } : undefined) }, '')}>
              <option value="">{t('Течение не указано', 'Ағымы көрсетілмеген')}</option>
              {options.map(s => <option key={s} value={s}>{courseLabel(s, lang)}</option>)}
            </select>
            {course && <YearInput key={person.id + c + ':course'} value={course.year} lang={lang} label={yearLabel + ': ' + label}
              soft={[{ min: since ?? null, note: t('Раньше года диагноза', 'Диагноз жылынан ерте') }, beforeBirth]} onChange={y => onChange({ course: withCourse(person, c, { status: course.status, ...(y === null ? {} : { year: y }) }) }, `course:${person.id}:${c}`)} />}
          </div>}
        </li>;
      })}</ul>}
      {person.conditions.length > 0 && <p className="fam-muted fam-year-hint">{t('Год справа — когда поставили диагноз. Ниже — течение сейчас: под контролем, обострение, ремиссия, рецидив или выздоровление, и с какого года. Для хронических болезней «Вылечено» не предлагается. Всё можно оставить пустым.', 'Оң жақтағы жыл — диагноз қойылған жыл. Төменде — қазіргі ағымы: бақылауда, өршу, ремиссия, рецидив немесе сауығу және қай жылдан. Созылмалы ауруларға «Емделді» ұсынылмайды. Барлығын бос қалдыруға болады.')}</p>}
      <div className="diary-field"><label htmlFor={id + '-search'}>{t('Найти или вписать заболевание', 'Ауруды табу немесе жазу')}</label>
        <input id={id + '-search'} autoComplete="off" maxLength={200} value={filter} onChange={e => setFilter(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && canAddCustom) addTyped(); }} />
      </div>
      <div className="fam-conditions">
        {groups.map(([title, cs]) => <fieldset key={title} className="fam-condition-group"><legend>{title}</legend>
          {cs.map(c => <label className="checkbox-line" key={c}><input type="checkbox" checked={person.conditions.includes(c)} onChange={e => toggle(c, e.target.checked)} /><span>{conditionLabel(c, lang)}</span></label>)}
        </fieldset>)}
        {!list.length && <p className="fam-muted">{t('В списке ничего не найдено.', 'Тізімнен ештеңе табылмады.')}</p>}
      </div>
      {canAddCustom && <Button variant="secondary" onClick={addTyped}><Plus size={15} aria-hidden="true" />{t('Добавить', 'Қосу')} «{filter.trim()}»</Button>}
    </>}

    {error && <p role="alert" className="inline-error">{error}</p>}
    {confirm && <Modal title={t('Удалить родственника?', 'Туысты жою керек пе?')} lang={lang} onClose={() => setConfirm(false)}>
      <p>{t(`«${person.name}» будет удалён(а) из древа. Связи с детьми тоже удалятся. Отменить можно кнопкой «Отменить».`, `«${person.name}» шежіреден жойылады. Балаларымен байланыстары да жойылады. «Болдырмау» батырмасымен қайтаруға болады.`)}</p>
      <div className="modal-actions"><Button variant="secondary" onClick={() => setConfirm(false)}>{t('Оставить', 'Қалдыру')}</Button><Button variant="danger" onClick={() => { setConfirm(false); onRemove(); }}>{t('Удалить', 'Жою')}</Button></div>
    </Modal>}
  </section>;
}

/**
 * A year field: saved once it is a valid year, cleared when emptied; typing in between stays local.
 * `soft` lists plausibility checks (not before birth, not before diagnosis) that warn but still save.
 */
function YearInput({ value, soft = [], label, lang, onChange }: { value: number | undefined; soft?: { min: number | null; note: string }[]; label: string; lang: Language; onChange: (year: number | null) => void }) {
  const [draft, setDraft] = useState(value ? String(value) : ''), id = useId();
  // Follow outside changes (undo, language switch) without wiping a year that is still being typed.
  useEffect(() => { setDraft(d => value !== undefined ? (String(value) === d ? d : String(value)) : d.length === 4 && validYear(Number(d)) ? '' : d); }, [value]);
  const n = Number(draft), complete = draft.length === 4, bad = complete && !validYear(n);
  const early = complete && !bad ? soft.find(s => s.min !== null && n < s.min)?.note : undefined;
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  return <div className="fam-year">
    <input id={id} inputMode="numeric" maxLength={4} placeholder={t('Год', 'Жыл')} aria-label={label} aria-invalid={bad || undefined} aria-describedby={bad || early ? id + '-note' : undefined} value={draft}
      onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setDraft(v); if (v.length === 4 && validYear(Number(v))) onChange(Number(v)); else if (value !== undefined) onChange(null); }} />
    {(bad || early) && <small id={id + '-note'} className={bad ? 'is-error' : ''}>{bad ? t(`С ${YEAR_MIN} по ${new Date().getFullYear()}`, `${YEAR_MIN}–${new Date().getFullYear()}`) : early}</small>}
  </div>;
}
