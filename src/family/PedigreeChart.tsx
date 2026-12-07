import { useEffect, useRef, useState } from 'react';
import { text, type Language } from '../domain/intake';
import { families, layout, plural, RELATIVE_LABELS, type Member, type RelativeKind } from './engine';
import { conditionLabel } from './model';

/** Chart colours follow the Saulyq palette (docs/design.md). */
export const COLORS = { ink: '#203b32', muted: '#63725e', line: '#b9c9b6', green: '#1d5847', halo: '#e3efcf', paper: '#fff', unknown: '#f4f7f2', unknownLine: '#9fb09c', record: '#efcdb8', recordText: '#9a4a32' };
type Group = 'parents' | 'siblings' | 'children';
type Menu = { group: Group; left: number; top: number };
const GROUPS: Record<Group, RelativeKind[]> = { parents: ['father', 'mother'], siblings: ['brother', 'sister'], children: ['son', 'daughter'] };
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export function groupTitle(group: Group, lang: Language) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  return { parents: t('Добавить родителя', 'Ата-ананы қосу'), siblings: t('Добавить брата или сестру', 'Бауырын қосу'), children: t('Добавить ребёнка', 'Баласын қосу') }[group];
}
export function subtitle(m: Member, lang: Language) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  if (m.unknown) return t('нажмите, чтобы уточнить', 'нақтылау үшін басыңыз');
  if (m.conditions.length === 1) return short(conditionLabel(m.conditions[0], lang), 24);
  if (m.conditions.length > 1) return lang === 'ru' ? `${m.conditions.length} ${plural(m.conditions.length, ['запись', 'записи', 'записей'])} о болезнях` : `${m.conditions.length} ауру жазбасы`;
  if (m.age) return lang === 'ru' ? `${m.age} ${plural(Number(m.age), ['год', 'года', 'лет'])}` : `${m.age} жас`;
  return '';
}
export const fillOf = (m: Pick<Member, 'unknown' | 'conditions'>) => m.unknown ? COLORS.unknown : m.conditions.length ? COLORS.record : COLORS.paper;

export function Shape({ sex, x, y, r = 19, fill, stroke, width = 2.5, dashed, className }: { sex: string; x: number; y: number; r?: number; fill: string; stroke: string; width?: number; dashed?: boolean; className?: string }) {
  const common = { className, fill, stroke, strokeWidth: width, strokeDasharray: dashed ? '5 4' : undefined };
  if (sex === 'm') return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} rx={4} {...common} />;
  if (sex === 'f') return <circle cx={x} cy={y} r={r} {...common} />;
  const d = r + 3;
  return <path d={`M${x} ${y - d} L${x + d} ${y} L${x} ${y + d} L${x - d} ${y} Z`} {...common} />;
}

export function PedigreeChart({ members, selected, meLabel, lang, onSelect, onAdd }: { members: Member[]; selected: string; meLabel: string; lang: Language; onSelect: (id: string) => void; onAdd: (kind: RelativeKind) => void }) {
  const { pos, width, height } = layout(members);
  const wrap = useRef<HTMLDivElement>(null), [menu, setMenu] = useState<Menu | null>(null);
  const person = members.find(m => m.id === selected);
  const t = (ru: string, kk: string) => text(lang, ru, kk);

  useEffect(() => setMenu(null), [selected, members.length]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menu]);

  const open = (group: Group, el: Element) => {
    const r = el.getBoundingClientRect(), w = wrap.current!.getBoundingClientRect();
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
      <circle cx={x} cy={y} r={12} className="fam-plus-bg" />
      <path d={`M${x - 5} ${y} H${x + 5} M${x} ${y - 5} V${y + 5}`} stroke={COLORS.halo} strokeWidth="2.2" strokeLinecap="round" />
    </g>
  );

  return <div className="fam-chart" ref={wrap}>
    <div className="fam-chart-scroll" onScroll={() => setMenu(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ minWidth: width }} onClick={() => setMenu(null)} role="group" aria-label={t('Схема семьи', 'Отбасы сызбасы')}>
        {families(members).map(f => {
          const ps = f.parents.map(p => pos[p]), cs = f.children.map(c => pos[c]);
          const top = Math.max(...ps.map(p => p.y)), midX = ps.reduce((a, p) => a + p.x, 0) / ps.length;
          const busY = Math.min(...cs.map(c => c.y)) - 48, couple = ps.length === 2 && ps[0].y === ps[1].y;
          const xs = [midX, ...cs.map(c => c.x)];
          return <g key={f.parents.join()} className="fam-line">
            {couple && <path d={`M${Math.min(ps[0].x, ps[1].x) + 22} ${top} H${Math.max(ps[0].x, ps[1].x) - 22}`} />}
            <path d={`M${midX} ${couple ? top : top + 64} V${busY} M${Math.min(...xs)} ${busY} H${Math.max(...xs)}`} />
            {cs.map((c, i) => <path key={i} d={`M${c.x} ${busY} V${c.y - 23}`} />)}
          </g>;
        })}
        {members.map(m => {
          const { x, y } = pos[m.id], isSel = m.id === selected;
          const stroke = isSel ? COLORS.green : m.unknown ? COLORS.unknownLine : COLORS.muted;
          return <g key={m.id} className={'fam-node' + (isSel ? ' selected' : '')} tabIndex={0} role="button" aria-pressed={isSel}
            aria-label={[m.name + (m.me ? ` (${meLabel})` : ''), ...m.conditions.map(c => conditionLabel(c, lang))].join(', ')}
            onClick={e => { e.stopPropagation(); onSelect(m.id); }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(m.id); } }}>
            <title>{[m.name, ...m.conditions.map(c => '• ' + conditionLabel(c, lang))].join('\n')}</title>
            <rect x={x - 62} y={y - 30} width={124} height={96} fill="transparent" />
            {isSel && <Shape sex={m.sex} x={x} y={y} r={27} fill={COLORS.halo} stroke="none" />}
            <Shape className="fam-shape" sex={m.sex} x={x} y={y} fill={fillOf(m)} stroke={stroke} width={isSel ? 3 : 2} dashed={m.unknown} />
            {m.unknown && <text x={x} y={y + 6} textAnchor="middle" fontSize="17" fontWeight="600" fill={COLORS.unknownLine}>?</text>}
            {m.me && <g>
              <path d={`M${x - 46} ${y + 32} L${x - 25} ${y + 13}`} stroke={COLORS.green} strokeWidth="2" />
              <path d={`M${x - 25} ${y + 13} l-9 2 l7 7 Z`} fill={COLORS.green} />
              <rect x={x + 15} y={y - 36} width={meLabel.length * 7.5 + 16} height={20} rx={6} fill={COLORS.green} />
              <text x={x + 23} y={y - 22} fontSize="11.5" fontWeight="550" fill="#fff">{meLabel}</text>
            </g>}
            <text x={x} y={y + 42} textAnchor="middle" fontSize="14" fontWeight={isSel ? 600 : 480} fill={m.unknown ? COLORS.muted : COLORS.ink}>{short(m.name, 20)}</text>
            <text x={x} y={y + 59} textAnchor="middle" fontSize="11" fill={m.conditions.length ? COLORS.recordText : COLORS.muted}>{subtitle(m, lang)}</text>
          </g>;
        })}
        {person && pos[person.id] && (() => {
          const { x, y } = pos[person.id];
          return <g>{known.length < 2 && plus('parents', x, y - 44)}{plus('siblings', x + 48, y)}{plus('children', x, y + 82)}</g>;
        })()}
      </svg>
    </div>
    {menu && person && <div className="fam-popover" style={{ left: menu.left, top: menu.top }} role="menu" onClick={e => e.stopPropagation()}>
      <p className="fam-popover-title">{groupTitle(menu.group, lang)}<span> · {short(person.name, 18)}</span></p>
      <div className="fam-popover-row">{GROUPS[menu.group].map((k, i) => <button key={k} role="menuitem" className="button button-secondary" disabled={disabled(k)} autoFocus={i === 0} onClick={() => { setMenu(null); onAdd(k); }}>{RELATIVE_LABELS[lang][k]}</button>)}</div>
      {menu.group === 'siblings' && <p>{t('Если родители ещё не указаны, появятся пустые карточки «?» — их можно заполнить позже.', 'Ата-ана әлі көрсетілмесе, «?» бос карточкалары пайда болады — оларды кейін толтыруға болады.')}</p>}
    </div>}
  </div>;
}
