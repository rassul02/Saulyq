import { Check, Info, LockKeyhole } from 'lucide-react';
import { text, type Language } from '../domain/intake';
import { punnett, risk, type Genotype, type Member } from './engine';
import { conditionLabel, type FamilyData } from './model';

export function familyHistory(members: Member[], lang: Language) {
  const byCondition = new Map<string, string[]>();
  for (const m of members) for (const c of m.conditions) { const year = m.diagnosed?.[c]; byCondition.set(c, [...(byCondition.get(c) ?? []), m.name + (year ? (lang === 'ru' ? ` (с ${year})` : ` (${year} жылдан)`) : '')]); }
  return [...byCondition.entries()].map(([c, who]) => [conditionLabel(c, lang), who] as const);
}

export function Risk({ data, lang, set }: { data: FamilyData; lang: Language; set: (patch: Partial<FamilyData>) => void }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const { consent, ga, gb } = data, result = consent ? risk(ga, gb) : null, square = consent ? punnett(ga, gb) : null, ill = result?.aa ?? 0;
  const outcome: Record<string, { label: string; cls: string }> = {
    AA: { label: t('Здоров, не носитель', 'Сау, тасымалдаушы емес'), cls: 'fam-ok' },
    Aa: { label: t('Здоров, носитель', 'Сау, тасымалдаушы'), cls: 'fam-carrier' },
    aa: { label: t('Болеет', 'Ауырады'), cls: 'fam-ill' },
  };
  const options: [Genotype, string][] = [['?', t('Не знаю', 'Білмеймін')], ['AA', t('Не носитель (AA)', 'Тасымалдаушы емес (AA)')], ['Aa', t('Носитель (Aa)', 'Тасымалдаушы (Aa)')], ['aa', t('Болеет (aa)', 'Ауырады (aa)')]];
  const step = (n: number, done: boolean) => <span className={`step-number ${done ? 'fam-step-done' : ''}`} aria-hidden="true">{done ? <Check size={14} /> : n}</span>;

  return <div className="fam-risk">
    <section className="panel fam-step">
      <h2>{step(1, consent)}{t('Согласие обоих партнёров', 'Екі серіктестің келісімі')}</h2>
      <p>{t('Совместный анализ показывает данные двух семей друг другу. В этой версии согласие отмечается на одном устройстве.', 'Бірлескен талдау екі отбасының деректерін бір-біріне көрсетеді. Бұл нұсқада келісім бір құрылғыда белгіленеді.')}</p>
      <label className="checkbox-line fam-consent"><input type="checkbox" checked={consent} onChange={e => set({ consent: e.target.checked })} /><span>{t('Оба участника согласны на совместный просмотр', 'Екі қатысушы да бірлесіп қарауға келіседі')}</span></label>
    </section>

    <section className={`panel fam-step ${consent ? '' : 'is-locked'}`} aria-disabled={!consent}>
      <h2>{step(2, consent && ga !== '?' && gb !== '?')}{t('Статус по одному гену', 'Бір ген бойынша мәртебе')}</h2>
      <p>{t('Модель для одного рецессивного заболевания, например муковисцидоза. Носитель обычно здоров, но может передать вариант гена ребёнку. Записи из древа сюда не подставляются.', 'Бір рецессивті ауруға арналған модель, мысалы, муковисцидоз. Тасымалдаушы әдетте сау, бірақ ген нұсқасын балаға беруі мүмкін. Шежіре жазбалары мұнда қойылмайды.')}</p>
      <div className="field-grid">{([['ga', ga, t('Вы', 'Сіз')], ['gb', gb, t('Партнёр', 'Серіктес')]] as const).map(([key, v, title]) =>
        <div className="diary-field" key={key}><label htmlFor={'fam-' + key}>{title}</label><select id={'fam-' + key} value={v} disabled={!consent} onChange={e => set({ [key]: e.target.value as Genotype })}>{options.map(([g, l]) => <option key={g} value={g}>{l}</option>)}</select></div>)}
      </div>
    </section>

    <section className={`panel fam-step ${result ? '' : 'is-locked'}`}>
      <h2>{step(3, !!result)}{t('Чего ожидать у ребёнка', 'Балада не күтуге болады')}</h2>
      {!consent ? <p className="fam-locked-note"><LockKeyhole size={16} aria-hidden="true" />{t('Сначала отметьте согласие в шаге 1.', 'Алдымен 1-қадамда келісімді белгілеңіз.')}</p>
        : !result ? <p className="fam-locked-note"><Info size={16} aria-hidden="true" />{t('Выберите статус для вас и партнёра в шаге 2 — тогда покажем расчёт.', '2-қадамда өзіңіз бен серіктесіңіздің мәртебесін таңдаңыз — сонда есепті көрсетеміз.')}</p>
        : <>
          <p className="fam-summary">{ill === 0 ? t('При таких данных ребёнок не унаследует это заболевание.', 'Мұндай деректермен бала бұл ауруды мұраға алмайды.')
            : <>{t('Вероятность, что ребёнок будет болеть', 'Баланың ауыру ықтималдығы')}: <b>{ill}%</b> ({lang === 'ru' ? `${ill / 25} из 4` : `4 нұсқаның ${ill / 25}`}).</>}{' '}{t('Шанс стать здоровым носителем', 'Сау тасымалдаушы болу мүмкіндігі')}: <b>{result.Aa}%</b>.</p>
          <div className="fam-risk-grid">
            <div className="fam-punnett" role="table" aria-label={t('Четыре равновероятных варианта', 'Төрт бірдей ықтимал нұсқа')}>
              <span />{[...gb].map((b, i) => <span key={i} className="fam-ph">{b}<small>{t('партнёр', 'серіктес')}</small></span>)}
              {square!.map((row, i) => [<span key={'h' + i} className="fam-ph">{ga[i]}<small>{t('вы', 'сіз')}</small></span>, ...row.map((g, j) => <span key={i + '-' + j} className={'fam-cell ' + outcome[g].cls}>{g}<small>{outcome[g].label}</small></span>)])}
            </div>
            <div>{Object.entries(result).map(([k, v]) => <div className="fam-bar" key={k}><span><i className={'fam-dot ' + outcome[k].cls} />{outcome[k].label}</span><b>{v}%</b><div className="fam-track"><div className={outcome[k].cls} style={{ width: `${v}%` }} /></div></div>)}</div>
          </div>
          <p className="fam-muted">{t('Каждый родитель передаёт ребёнку одну из двух копий гена — получается 4 равновероятных варианта. Это учебная модель одного гена; реальный риск зависит от конкретных вариантов и других факторов. Не является медицинским заключением — обсудите результаты с врачом-генетиком.', 'Әр ата-ана балаға геннің екі көшірмесінің бірін береді — 4 бірдей ықтимал нұсқа шығады. Бұл бір геннің оқу моделі; нақты қауіп нақты нұсқалар мен басқа факторларға байланысты. Медициналық қорытынды емес — нәтижелерді генетик дәрігермен талқылаңыз.')}</p>
        </>}
    </section>

    <section className="panel">
      <h2>{t('Семейный анамнез двух семей', 'Екі отбасының анамнезі')}</h2>
      {!consent ? <p className="fam-locked-note"><LockKeyhole size={16} aria-hidden="true" />{t('Скрыто до согласия обоих участников.', 'Екі қатысушының келісіміне дейін жасырылған.')}</p>
        : <div className="fam-history-grid">{([[t('Ваша семья', 'Сіздің отбасыңыз'), data.trees.a], [t('Семья партнёра', 'Серіктестің отбасы'), data.trees.b]] as const).map(([title, ms]) => {
          const h = familyHistory(ms, lang);
          return <div key={title}><h3>{title}</h3>{h.length ? <ul className="fam-history">{h.map(([c, who]) => <li key={c}><b>{c}</b> — {who.join(', ')}</li>)}</ul> : <p className="fam-muted">{t('Нет записей о заболеваниях.', 'Ауру туралы жазбалар жоқ.')}</p>}</div>;
        })}</div>}
    </section>
  </div>;
}
