import { useEffect, useId, useRef, useState } from 'react';
import { text, type Language } from '../domain/intake';
import { families, layout, NODE_GAP, partnersOf, plural, RELATIVE_LABELS, unions, unionStatus, UNION_STATUSES, type AddOptions, type Member, type RelativeKind, type UnionStatus } from './engine';
import { conditionLabel, conditionText, courseOf, courseShort } from './model';

/** Chart colours follow the Saulyq palette (docs/design.md). */
export const COLORS = { ink: '#203b32', muted: '#63725e', line: '#b9c9b6', green: '#1d5847', halo: '#e3efcf', paper: '#fff', unknown: '#f4f7f2', unknownLine: '#9fb09c', record: '#1b1f1d', recordText: '#203b32' }; // record — the black fill of an affected person (pedigree convention)
type Group = 'parents' | 'siblings' | 'children' | 'spouse';
type Menu = { group: Group; left: number; top: number };
const GROUPS: Record<Exclude<Group, 'spouse'>, RelativeKind[]> = { parents: ['father', 'mother'], siblings: ['brother', 'sister'], children: ['son', 'daughter'] };
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export function groupTitle(group: Group, lang: Language) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  return { parents: t('Добавить родителя', 'Ата-ананы қосу'), siblings: t('Добавить брата или сестру', 'Бауырын қосу'), children: t('Добавить ребёнка', 'Баласын қосу'), spouse: t('Добавить супруга или партнёра', 'Жұбайын немесе серігін қосу') }[group];
}
export function statusLabel(status: UnionStatus, lang: Language) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  return { married: t('В браке', 'Некеде'), partner: t('Не в браке', 'Некесіз'), divorced: t('В разводе', 'Ажырасқан'), widowed: t('Вдовство', 'Жесір қалған') }[status];
}
/** Possible second parents for a new child: spouses and co-parents, current unions first. */
export function coParents(members: Member[], id: string) {
  const rank = (s?: UnionStatus) => s === 'married' || s === 'partner' ? 0 : s ? 1 : 2;
  return [...(partnersOf(members).get(id) ?? [])].map(p => members.find(m => m.id === p)!).filter(Boolean)
    .sort((a, b) => rank(unionStatus(members, id, a.id)) - rank(unionStatus(members, id, b.id)));
}
/** Second parent offered for a new child: the current spouse, else a former one (a child of a widower is usually also his late wife's). */
export const defaultCoParent = (members: Member[], id: string) => coParents(members, id)[0]?.id ?? '';
export function OtherParent({ members, id, value, onChange, lang }: { members: Member[]; id: string; value: string; onChange: (v: string) => void; lang: Language }) {
  const field = useId(), options = coParents(members, id);
  if (!options.length) return null;
  return <div className="diary-field fam-other-parent"><label htmlFor={field}>{text(lang, 'Второй родитель ребёнка', 'Баланың екінші ата-анасы')}</label>
    <select id={field} value={value} onChange={e => onChange(e.target.value)}><option value="">{text(lang, 'Не указан', 'Көрсетілмеген')}</option>{options.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>;
}
export function subtitle(m: Member, lang: Language) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  if (m.unknown) return t('нажмите, чтобы уточнить', 'нақтылау үшін басыңыз');
  if (m.conditions.length === 1) {
    const c = m.conditions[0], year = m.diagnosed?.[c], label = conditionLabel(c, lang);
    const course = courseOf(m, c);
    if (course) { const mark = courseShort(course.status, lang) + (course.year ? ' ' + course.year : ''); return `${short(label, Math.max(8, 24 - mark.length))} · ${mark}`; } // ✓ — cured
    return year ? `${short(label, 17)} · ${year}` : short(label, 24);
  }
  if (m.conditions.length > 1) return lang === 'ru' ? `${m.conditions.length} ${plural(m.conditions.length, ['запись', 'записи', 'записей'])} о болезнях` : `${m.conditions.length} ауру жазбасы`;
  if (m.age) return (lang === 'ru' ? `${m.age} ${plural(Number(m.age), ['год', 'года', 'лет'])}` : `${m.age} жас`) + (m.deceased ? ' †' : '');
  return m.deceased ? t('умер(ла)', 'қайтыс болған') : '';
}
export const fillOf = (m: Pick<Member, 'unknown' | 'conditions'>) => m.unknown ? COLORS.unknown : m.conditions.length ? COLORS.record : COLORS.paper;

export function Shape({ sex, x, y, r = 19, fill, stroke, width = 2.5, dashed, deceased, className }: { sex: string; x: number; y: number; r?: number; fill: string; stroke: string; width?: number; dashed?: boolean; deceased?: boolean; className?: string }) {
  const common = { className, fill, stroke, strokeWidth: width, strokeDasharray: dashed ? '5 4' : undefined };
  const d = r + 3;
  const shape = sex === 'm' ? <rect x={x - r} y={y - r} width={r * 2} height={r * 2} rx={4} {...common} />
    : sex === 'f' ? <circle cx={x} cy={y} r={r} {...common} />
    : <path d={`M${x} ${y - d} L${x + d} ${y} L${x} ${y + d} L${x - d} ${y} Z`} {...common} />;
  // Pedigree convention: a diagonal line through the symbol marks a deceased person.
  return deceased ? <g>{shape}<path d={`M${x - r - 5} ${y + r + 5} L${x + r + 5} ${y - r - 5}`} stroke={stroke} strokeWidth={Math.max(1.5, width - .5)} strokeLinecap="round" /></g> : shape;
}
/** Union line: solid — marriage, dashed — partnership, «//» — divorce, ring — widowhood. */
export function UnionLine({ x1, x2, y, status, arch }: { x1: number; x2: number; y: number; status: UnionStatus; arch?: number }) {
  // `arch`: the line passes over people standing between the two partners, at this height.
  const line = arch === undefined ? y : arch, mid = x1 + (x2 - x1) * (arch === undefined ? .3 : .5); // off-centre: the line to the children starts at the middle
  const d = arch === undefined ? `M${x1} ${y} H${x2}` : `M${x1 + 12} ${y - 18} V${arch} H${x2 - 12} V${y - 18}`; // ends off-centre: the line from the parents enters at the centre
  return <g className={`fam-union fam-union-${status}`}>
    <path d={d} strokeDasharray={status === 'partner' ? '6 5' : undefined} />
    {status === 'divorced' && <path className="fam-union-mark" d={`M${mid - 8} ${line + 8} l7 -16 M${mid} ${line + 8} l7 -16`} />}
    {status === 'widowed' && <circle className="fam-union-mark" cx={mid} cy={line} r={4} />}
  </g>;
}

export function PedigreeChart({ members, selected, meLabel, lang, onSelect, onAdd }: { members: Member[]; selected: string; meLabel: string; lang: Language; onSelect: (id: string) => void; onAdd: (kind: RelativeKind, options?: AddOptions) => void }) {
  const { pos, width, height } = layout(members);
  const wrap = useRef<HTMLDivElement>(null), [menu, setMenu] = useState<Menu | null>(null), [other, setOther] = useState('');
  const person = members.find(m => m.id === selected);
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const allUnions = unions(members), joined = new Set(allUnions.map(u => [u.a, u.b].sort().join('|')));

  useEffect(() => setMenu(null), [selected, members.length]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu]);

  const open = (group: Group, el: Element) => {
    const r = el.getBoundingClientRect(), w = wrap.current!.getBoundingClientRect();
    if (group === 'children') setOther(defaultCoParent(members, selected));
    setMenu(m => (m?.group === group ? null : { group, left: r.left + r.width / 2 - w.left, top: r.bottom - w.top + 6 }));
  };
  const known = person?.parents.map(p => members.find(m => m.id === p)).filter((p): p is Member => !!p && !p.unknown) ?? [];
  const disabled = (k: RelativeKind) => (k === 'father' && known.some(p => p.sex === 'm')) || (k === 'mother' && known.some(p => p.sex === 'f'));
  const plus = (group: Group, x: number, y: number) => (
    <g className="fam-plus" role="button" tabIndex={0} aria-label={groupTitle(group, lang)} aria-haspopup="menu" aria-expanded={menu?.group === group}
      onClick={e => { e.stopPropagation(); open(group, e.currentTarget); }}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(group, e.currentTarget); } }}>
      <title>{groupTitle(group, lang)}</title>
      <circle cx={x} cy={y} r={17} className="fam-plus-hit" />
      <circle cx={x} cy={y} r={12} className={group === 'spouse' ? 'fam-plus-bg fam-plus-spouse' : 'fam-plus-bg'} />
      {group === 'spouse'
        ? <path d={`M${x - 6} ${y - 2.5} H${x + 6} M${x - 6} ${y + 2.5} H${x + 6}`} stroke={COLORS.halo} strokeWidth="2" strokeLinecap="round" />
        : <path d={`M${x - 5} ${y} H${x + 5} M${x} ${y - 5} V${y + 5}`} stroke={COLORS.halo} strokeWidth="2.2" strokeLinecap="round" />}
    </g>
  );
  const add = (kind: RelativeKind, options?: AddOptions) => { setMenu(null); onAdd(kind, options); };

  return <div className="fam-chart" ref={wrap}>
    <div className="fam-chart-scroll" onScroll={() => setMenu(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ minWidth: width }} onClick={() => setMenu(null)} role="group" aria-label={t('Схема семьи', 'Отбасы сызбасы')}>
        {allUnions.map(u => {
          const p = pos[u.a], q = pos[u.b];
          if (p.y !== q.y) return <path key={u.a + u.b} className="fam-union-far" d={`M${p.x} ${p.y + 24} V${Math.max(p.y, q.y) + 70} H${q.x} V${q.y + 24}`} strokeDasharray={u.status === 'partner' ? '6 5' : undefined} />;
          const [l, r] = [Math.min(p.x, q.x), Math.max(p.x, q.x)];
          const between = members.some(m => pos[m.id].y === p.y && pos[m.id].x > l && pos[m.id].x < r);
          return between ? <UnionLine key={u.a + u.b} x1={l} x2={r} y={p.y} status={u.status} arch={p.y - 32 - Math.max(0, Math.round((r - l) / NODE_GAP) - 2) * 5} />
            : <UnionLine key={u.a + u.b} x1={l + 24} x2={r - 24} y={p.y} status={u.status} />;
        })}
        {families(members).map(f => {
          const ps = f.parents.map(p => pos[p]), cs = f.children.map(c => pos[c]);
          const top = Math.max(...ps.map(p => p.y)), midX = ps.reduce((a, p) => a + p.x, 0) / ps.length;
          const busY = Math.min(...cs.map(c => c.y)) - 56, couple = ps.length === 2 && ps[0].y === ps[1].y;
          const xs = [midX, ...cs.map(c => c.x)];
          return <g key={f.parents.join()} className="fam-line">
            {couple && !joined.has(f.parents.join('|')) && <path d={`M${Math.min(ps[0].x, ps[1].x) + 22} ${top} H${Math.max(ps[0].x, ps[1].x) - 22}`} />}
            <path d={`M${midX} ${couple ? top : top + 64} V${busY} M${Math.min(...xs)} ${busY} H${Math.max(...xs)}`} />
            {cs.map((c, i) => <path key={i} d={`M${c.x} ${busY} V${c.y - 23}`} />)}
          </g>;
        })}
        {members.map(m => {
          const { x, y } = pos[m.id], isSel = m.id === selected;
          const stroke = isSel ? COLORS.green : m.unknown ? COLORS.unknownLine : COLORS.muted;
          const label = [m.name + (m.me ? ` (${meLabel})` : ''), m.deceased ? t('умер(ла)', 'қайтыс болған') : '', ...m.conditions.map(c => conditionText(m, c, lang))].filter(Boolean);
          return <g key={m.id} className={'fam-node' + (isSel ? ' selected' : '')} tabIndex={0} role="button" aria-pressed={isSel} aria-label={label.join(', ')}
            onClick={e => { e.stopPropagation(); onSelect(m.id); }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(m.id); } }}>
            <title>{[label[0], ...label.slice(1).map(l => '• ' + l)].join('\n')}</title>
            <rect x={x - 62} y={y - 30} width={124} height={96} fill="transparent" />
            {isSel && <Shape sex={m.sex} x={x} y={y} r={27} fill={COLORS.halo} stroke="none" />}
            <Shape className="fam-shape" sex={m.sex} x={x} y={y} fill={fillOf(m)} stroke={stroke} width={isSel ? 3 : 2} dashed={m.unknown} deceased={m.deceased} />
            {m.unknown && <text x={x} y={y + 6} textAnchor="middle" fontSize="17" fontWeight="600" fill={COLORS.unknownLine}>?</text>}
            {m.me && <g>
              <path d={`M${x - 46} ${y + 32} L${x - 25} ${y + 13}`} stroke={COLORS.green} strokeWidth="2" />
              <path d={`M${x - 25} ${y + 13} l-9 2 l7 7 Z`} fill={COLORS.green} />
              <rect x={x + 15} y={y - 36} width={meLabel.length * 7.5 + 16} height={20} rx={6} fill={COLORS.green} />
              <text x={x + 23} y={y - 22} fontSize="11.5" fontWeight="550" fill="#fff">{meLabel}</text>
            </g>}
            <text x={x} y={y + 42} textAnchor="middle" fontSize="14" fontWeight={isSel ? 600 : 480} fill={m.unknown ? COLORS.muted : COLORS.ink}>{short(m.name, 20)}</text>
            <text x={x} y={y + 59} textAnchor="middle" fontSize="11" fontWeight={m.conditions.length ? 550 : 400} fill={m.conditions.length ? COLORS.recordText : COLORS.muted}>{subtitle(m, lang)}</text>
          </g>;
        })}
        {person && pos[person.id] && (() => {
          const { x, y } = pos[person.id];
          return <g>{known.length < 2 && plus('parents', x, y - 44)}{plus('spouse', x - 48, y)}{plus('siblings', x + 48, y)}{plus('children', x, y + 82)}</g>;
        })()}
      </svg>
    </div>
    {menu && person && <div className="fam-popover" style={{ left: menu.left, top: menu.top }} role="menu" onClick={e => e.stopPropagation()}>
      <p className="fam-popover-title">{groupTitle(menu.group, lang)}<span> · {short(person.name, 18)}</span></p>
      {menu.group === 'spouse'
        ? <div className="fam-popover-row">{UNION_STATUSES.map((s, i) => <button key={s} role="menuitem" className="button button-secondary" autoFocus={i === 0} onClick={() => add('spouse', { status: s })}>{statusLabel(s, lang)}</button>)}</div>
        : <>
          {menu.group === 'children' && <OtherParent members={members} id={person.id} value={other} onChange={setOther} lang={lang} />}
          <div className="fam-popover-row">{GROUPS[menu.group].map((k, i) => <button key={k} role="menuitem" className="button button-secondary" disabled={disabled(k)} autoFocus={i === 0} onClick={() => add(k, menu.group === 'children' && other ? { otherParent: other } : undefined)}>{RELATIVE_LABELS[lang][k]}</button>)}</div>
        </>}
      {menu.group === 'siblings' && <p>{t('Если родители ещё не указаны, появятся пустые карточки «?» — их можно заполнить позже.', 'Ата-ана әлі көрсетілмесе, «?» бос карточкалары пайда болады — оларды кейін толтыруға болады.')}</p>}
      {menu.group === 'spouse' && <p>{t('Статус союза можно изменить в карточке человека.', 'Одақ мәртебесін адамның карточкасында өзгертуге болады.')}</p>}
    </div>}
  </div>;
}
