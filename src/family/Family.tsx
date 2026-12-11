import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Download, Undo2 } from 'lucide-react';
import { Button } from '../components/UI';
import { text, type Language } from '../domain/intake';
import { addRelative, FamilyError, plural, RELATIVE_LABELS, removeMember, setUnion, validParents, type AddOptions, type Member, type RelativeKind, type UnionStatus } from './engine';
import { mainLabel, type FamilyData, type Side } from './model';
import { COLORS, PedigreeChart, Shape, UnionLine } from './PedigreeChart';
import { MemberEditor } from './MemberEditor';
import { Risk } from './Risk';
import { jpegToPdf, svgToJpeg, treeSvg } from './treeExport';
import './family.css';

export type FamilyView = 'tree' | 'partner' | 'risk';
const people = (n: number, lang: Language) => lang === 'ru' ? `${n} ${plural(n, ['человек', 'человека', 'человек'])}` : `${n} адам`;

export function Family({ data, lang, view, onChange, notify }: { data: FamilyData; lang: Language; view: FamilyView; onChange: (next: FamilyData) => void; notify: (message: string) => void }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const [past, setPast] = useState<FamilyData[]>([]), lastKey = useRef<string | null>(null), exportMenu = useRef<HTMLDetailsElement>(null);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<Record<Side, string>>({ a: 'a3', b: 'b3' });
  const [error, setError] = useState(''), [justAdded, setJustAdded] = useState<string | null>(null);
  const side: Side = view === 'partner' ? 'b' : 'a', members = data.trees[side], meLabel = mainLabel(side, lang);
  const current = members.some(m => m.id === selected[side]) ? selected[side] : members.find(m => m.me)!.id;
  const person = members.find(m => m.id === current);

  /** Records an undo step; consecutive commits with the same key (typing in one field) merge. */
  function commit(next: FamilyData, key?: string) {
    if (!key || key !== lastKey.current) setPast(p => [...p.slice(-49), data]);
    lastKey.current = key ?? null;
    onChange(next);
  }
  function undo() {
    if (!past.length) return;
    onChange(past[past.length - 1]); setPast(p => p.slice(0, -1)); lastKey.current = null; setError('');
    notify(t('Последнее изменение отменено', 'Соңғы өзгеріс болдырылмады'));
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, select, textarea');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !typing) { e.preventDefault(); undo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => { // the download menu closes on a click elsewhere or Escape, like other menus
    const close = (e: Event) => { const menu = exportMenu.current; if (menu?.open && (e.type === 'keydown' ? (e as KeyboardEvent).key === 'Escape' : !menu.contains(e.target as Node))) menu.open = false; };
    document.addEventListener('click', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', close); };
  }, []);

  const setMembers = (next: Member[], key?: string) => commit({ ...data, trees: { ...data.trees, [side]: next } }, key);
  const select = (id: string) => { setSelected(s => ({ ...s, [side]: id })); setError(''); if (id !== justAdded) setJustAdded(null); };
  const explain = (e: unknown) => {
    if (!(e instanceof FamilyError)) return String(e);
    if (e.code === 'parent-exists') return t(`${RELATIVE_LABELS.ru[e.kind!]} уже указан(а). Выберите его на схеме, чтобы изменить.`, `${RELATIVE_LABELS.kk[e.kind!]} көрсетілген. Өзгерту үшін оны сызбадан таңдаңыз.`);
    if (e.code === 'two-parents') return t('Уже указаны два биологических родителя.', 'Екі биологиялық ата-ана көрсетілген.');
    if (e.code === 'bad-parent') return t('Этого человека нельзя указать вторым родителем.', 'Бұл адамды екінші ата-ана ретінде көрсетуге болмайды.');
    if (e.code === 'bad-union') return t('Союз между кровными предками и потомками указать нельзя.', 'Тікелей ата-баба мен ұрпақ арасында одақ көрсетуге болмайды.');
    if (e.code === 'remove-main') return t('Нельзя удалить главного человека древа.', 'Шежіренің басты адамын жоюға болмайды.');
    return t('Выберите родственника на схеме.', 'Сызбадан туысты таңдаңыз.');
  };
  const union = (other: string, status: UnionStatus | null) => {
    try {
      const next = setUnion(members, current, other, status);
      // Widowhood means the partner has died: mark it, as when a late spouse is added.
      setMembers(status === 'widowed' ? next.map(m => m.id === other ? { ...m, deceased: true } : m) : next); setError('');
    } catch (e) { setError(explain(e)); }
  };
  const add = (kind: RelativeKind, options?: AddOptions) => {
    try { const r = addRelative(members, current, kind, () => crypto.randomUUID(), lang, options); setMembers(r.members); setSelected(s => ({ ...s, [side]: r.selected })); setJustAdded(r.selected); setError(''); }
    catch (e) { setError(explain(e)); }
  };
  const change = (patch: Partial<Member>, key: string) => { setError(''); setMembers(members.map(m => m.id === current ? { ...m, ...patch } : m), key || undefined); };
  const setParents = (parents: string[]) => {
    if (!validParents(members, current, parents)) { setError(t('Так связать нельзя: человек не может быть предком самого себя или указан дважды.', 'Бұлай байланыстыруға болмайды: адам өзінің арғы атасы бола алмайды немесе екі рет көрсетілген.')); return; }
    change({ parents }, '');
  };
  const remove = () => {
    try { const name = person?.name ?? ''; setMembers(removeMember(members, current)); select(members.find(m => m.me)!.id); notify(t(`«${name}» удалён(а) из древа`, `«${name}» шежіреден жойылды`)); }
    catch (e) { setError(explain(e)); }
  };

  function save(blob: Blob, ext: string) {
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = `saulyq-family-${side === 'a' ? 'my' : 'partner'}-${new Date().toISOString().slice(0, 10)}.${ext}`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  async function exportTree(format: 'pdf' | 'jpg') {
    exportMenu.current?.removeAttribute('open');
    setExporting(true);
    try {
      const title = `${t('Семейное древо', 'Отбасылық шежіре')} · ${side === 'a' ? t('Моя семья', 'Менің отбасым') : t('Семья партнёра', 'Серіктестің отбасы')}`;
      const { svg, width, height } = await treeSvg(members, meLabel, title, lang);
      const jpeg = await svgToJpeg(svg, width, height);
      if (format === 'jpg') save(new Blob([jpeg.bytes], { type: 'image/jpeg' }), 'jpg');
      else save(new Blob([jpegToPdf(jpeg.bytes, jpeg.width, jpeg.height)], { type: 'application/pdf' }), 'pdf');
    } catch { notify(t('Не удалось подготовить файл. Попробуйте ещё раз.', 'Файлды дайындау мүмкін болмады. Қайталап көріңіз.')); }
    finally { setExporting(false); }
  }

  const mine = data.trees.a, me = mine.find(m => m.me)!;
  const knownParents = me.parents.map(p => mine.find(m => m.id === p)).filter(p => p && !p.unknown).length;
  const steps = [
    { title: t('Укажите родителей', 'Ата-анаңызды көрсетіңіз'), done: knownParents >= 2 && me.parents.every(p => mine.find(m => m.id === p)?.name.trim()) },
    { title: t('Добавьте других родственников', 'Басқа туыстарды қосыңыз'), done: mine.length >= 5 },
    { title: t('Отметьте известные заболевания', 'Белгілі ауруларды белгілеңіз'), done: mine.some(m => m.conditions.length > 0) },
    { title: t('Посмотрите риски вместе с партнёром', 'Серіктеспен бірге қауіптерді қараңыз'), done: data.consent },
  ];
  const done = steps.filter(s => s.done).length;

  const views: { id: FamilyView; title: string; href: string }[] = [
    { id: 'tree', title: t('Моя семья', 'Менің отбасым'), href: '#/family' },
    { id: 'partner', title: t('Семья партнёра', 'Серіктестің отбасы'), href: '#/family/partner' },
    { id: 'risk', title: t('Генетические риски', 'Генетикалық қауіптер'), href: '#/family/risk' },
  ];
  const heading = {
    tree: [t('Моя семья', 'Менің отбасым'), t('Добавляйте родственников и отмечайте известные заболевания. Можно использовать псевдонимы.', 'Туыстарды қосып, белгілі ауруларды белгілеңіз. Бүркеншік аттарды қолдануға болады.')],
    partner: [t('Семья партнёра', 'Серіктестің отбасы'), t('Родословная второго участника для совместного расчёта рисков.', 'Қауіптерді бірлесіп есептеуге арналған екінші қатысушының шежіресі.')],
    risk: [t('Наследственные риски', 'Тұқым қуалайтын қауіптер'), t('Учебный расчёт для одного гена — три простых шага.', 'Бір генге арналған оқу есебі — үш қарапайым қадам.')],
  }[view];

  return <>
    <div className="page-heading fam-heading">
      <div><p className="welcome-label">{t('Семейный анамнез · GeneTree', 'Отбасылық анамнез · GeneTree')}</p><h1>{heading[0]}</h1><p>{heading[1]}</p></div>
      <div className="fam-actions">
        {view !== 'risk' && <details className="fam-export" ref={exportMenu}>
            <summary className="button button-secondary" aria-disabled={exporting}><Download size={16} aria-hidden="true" />{exporting ? t('Готовим файл…', 'Файл дайындалуда…') : t('Скачать древо', 'Шежірені жүктеп алу')}<ChevronDown size={14} aria-hidden="true" /></summary>
            <div className="fam-export-menu">
              <button type="button" disabled={exporting} onClick={() => void exportTree('pdf')}><b>PDF</b><span>{t('Для печати и врача', 'Басып шығару және дәрігер үшін')}</span></button>
              <button type="button" disabled={exporting} onClick={() => void exportTree('jpg')}><b>JPEG</b><span>{t('Картинка для телефона и мессенджеров', 'Телефон мен мессенджерлерге арналған сурет')}</span></button>
            </div>
          </details>}
        <Button variant="secondary" onClick={undo} disabled={!past.length} title={t('Отменить (Ctrl/⌘+Z)', 'Болдырмау (Ctrl/⌘+Z)')}><Undo2 size={16} aria-hidden="true" />{t('Отменить', 'Болдырмау')}</Button>
      </div>
    </div>
    <nav className="range-switch fam-switch" aria-label={t('Разделы семейного анамнеза', 'Отбасылық анамнез бөлімдері')}>{views.map(v => <a key={v.id} href={v.href} className={view === v.id ? 'selected' : ''} aria-current={view === v.id ? 'page' : undefined}>{v.title}</a>)}</nav>

    {view === 'tree' && <section className="fam-progress" aria-label={t('Прогресс', 'Үдеріс')}>
      <div className="fam-progress-head"><h2>{t('Ваш прогресс', 'Сіздің үдерісіңіз')}</h2><span>{done} {t('из', '/')} {steps.length}</span></div>
      <div className="fam-track"><div style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <ol>{steps.map((s, i) => <li key={s.title} className={s.done ? 'is-done' : ''}><span className="step-number" aria-hidden="true">{s.done ? <Check size={13} /> : i + 1}</span>{s.title}{s.done && <span className="sr-only"> — {t('готово', 'дайын')}</span>}</li>)}</ol>
    </section>}

    {view === 'risk' ? <Risk data={data} lang={lang} set={patch => commit({ ...data, ...patch })} /> : <div className="fam-layout">
      <section className="panel fam-graph">
        <header className="fam-graph-head"><h2>{t('Схема семьи', 'Отбасы сызбасы')}</h2><span>{people(members.length, lang)}</span></header>
        <p className="form-tip fam-tip">{t('Нажмите на человека, затем на зелёный значок: сверху — родители, слева «=» — супруг или партнёр, справа — брат или сестра, снизу — дети.', 'Адамды, содан кейін жасыл белгіні басыңыз: жоғарыда — ата-ана, сол жақта «=» — жұбайы немесе серігі, оң жақта — бауыр, төменде — балалар.')}</p>
        <PedigreeChart members={members} selected={current} meLabel={meLabel} lang={lang} onSelect={select} onAdd={add} />
        <div className="fam-legend" aria-label={t('Обозначения', 'Белгілер')}>
          <span><svg width="22" height="22" aria-hidden="true"><Shape sex="m" x={11} y={11} r={7} width={1.6} fill={COLORS.paper} stroke={COLORS.muted} /></svg>{t('Мужчина', 'Ер')}</span>
          <span><svg width="22" height="22" aria-hidden="true"><Shape sex="f" x={11} y={11} r={7} width={1.6} fill={COLORS.paper} stroke={COLORS.muted} /></svg>{t('Женщина', 'Әйел')}</span>
          <span><svg width="22" height="22" aria-hidden="true"><Shape sex="u" x={11} y={11} r={6} width={1.6} fill={COLORS.paper} stroke={COLORS.muted} /></svg>{t('Пол не указан', 'Жынысы көрсетілмеген')}</span>
          <span><svg width="22" height="22" aria-hidden="true"><Shape sex="f" x={11} y={11} r={7} width={1.6} fill={COLORS.record} stroke={COLORS.muted} /></svg>{t('Есть запись о болезни', 'Ауру жазбасы бар')}</span>
          <span><svg width="22" height="22" aria-hidden="true"><Shape sex="u" x={11} y={11} r={6} width={1.6} fill={COLORS.unknown} stroke={COLORS.unknownLine} dashed /></svg>{t('Неизвестный', 'Белгісіз')}</span>
          <span><svg width="22" height="22" aria-hidden="true"><Shape sex="m" x={11} y={11} r={6} width={1.6} fill={COLORS.paper} stroke={COLORS.muted} deceased /></svg>{t('Умер(ла)', 'Қайтыс болған')}</span>
          <span><b className="fam-legend-check" aria-hidden="true">✓</b>{t('Вылечено; «ремиссия», «контроль» и др. — течение болезни', 'Емделді; «ремиссия», «бақылауда» т.б. — аурудың ағымы')}</span>
          {(['married', 'partner', 'divorced', 'widowed'] as const).map(s => <span key={s}><svg width="34" height="22" aria-hidden="true"><UnionLine x1={3} x2={31} y={11} status={s} /></svg>{{ married: t('Брак', 'Неке'), partner: t('Без брака', 'Некесіз'), divorced: t('Развод', 'Ажырасу'), widowed: t('Вдовство', 'Жесір қалу') }[s]}</span>)}
        </div>
        <p className="fam-muted">{t('Цвет означает запись со слов пользователя, а не подтверждённый диагноз.', 'Түс расталған диагнозды емес, пайдаланушының айтуы бойынша жазбаны білдіреді.')}</p>
      </section>
      <MemberEditor person={person} members={members} justAdded={justAdded} lang={lang} error={error} onChange={change} onParents={setParents} onAdd={add} onUnion={union} onSelect={select} onRemove={remove} />
    </div>}
  </>;
}
