import { Trash2 } from 'lucide-react';
import { text, type Language } from '../diary/model';
import type { LabResult } from '../account/api';
import { ANALYTES, analyte, flag, formatValue, reference } from './analytes';

export const formatDate = (iso: string, lang: Language) =>
  new Date(iso + (iso.length === 10 ? 'T00:00:00' : '')).toLocaleDateString(lang === 'kk' ? 'kk-KZ' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

/** One lab test: values against reference ranges, ↑/↓ outside them, and the doctor's note. */
export function ResultCard({ result, lang, onRemove }: { result: LabResult; lang: Language; onRemove?: () => void }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const rows = ANALYTES.filter(x => x.code in result.values);
  const outside = rows.filter(x => flag(x.code, result.values[x.code])).length;
  return <article className="panel lab-card">
    <header>
      <div><h2>{t('Биохимический анализ крови', 'Қанның биохимиялық талдауы')}</h2>
        <p>{formatDate(result.takenOn, lang)}{result.doctor ? ' · ' + t('внёс(ла) врач', 'енгізген дәрігер') + ' ' + result.doctor : ''}</p></div>
      <span className={outside ? 'lab-badge is-out' : 'lab-badge'}>{outside ? t(`Вне нормы: ${outside}`, `Нормадан тыс: ${outside}`) : t('Все в пределах нормы', 'Барлығы норма шегінде')}</span>
      {onRemove && <button className="icon-button" onClick={onRemove} aria-label={t('Удалить этот анализ', 'Бұл талдауды жою')} title={t('Удалить (если внесли с ошибкой)', 'Жою (қате енгізілсе)')}><Trash2 size={17} aria-hidden="true" /></button>}
    </header>
    <table className="lab-table">
      <thead><tr><th>{t('Показатель', 'Көрсеткіш')}</th><th>{t('Результат', 'Нәтиже')}</th><th>{t('Норма', 'Норма')}</th></tr></thead>
      <tbody>{rows.map(x => {
        const value = result.values[x.code], f = flag(x.code, value);
        return <tr key={x.code} className={f ? 'is-out' : ''}>
          <th scope="row">{x[lang]}</th>
          <td><b>{formatValue(value, lang)}</b> {x.unit[lang]}{f && <span className="lab-flag" aria-label={f === 'high' ? t('выше нормы', 'нормадан жоғары') : t('ниже нормы', 'нормадан төмен')}>{f === 'high' ? ' ↑' : ' ↓'}</span>}</td>
          <td>{reference(x, lang)}</td>
        </tr>;
      })}
      {Object.keys(result.values).filter(c => !analyte(c)).map(c => <tr key={c}><th scope="row">{c}</th><td><b>{formatValue(result.values[c], lang)}</b></td><td /></tr>)}
      </tbody>
    </table>
    {result.note && <p className="lab-note"><b>{t('Комментарий врача', 'Дәрігер түсініктемесі')}:</b> {result.note}</p>}
  </article>;
}

export function ReferenceNote({ lang }: { lang: Language }) {
  return <p className="lab-footnote">{text(lang,
    'Нормы — ориентировочные для взрослых: у разных лабораторий и для мужчин и женщин они немного отличаются. Сверяйтесь с бланком лаборатории и обсуждайте результаты с врачом.',
    'Нормалар ересектерге арналған шамамен алынған мәндер: зертханаларда және ерлер мен әйелдерде сәл өзгеше болады. Зертхана бланкімен салыстырып, нәтижелерді дәрігермен талқылаңыз.')}</p>;
}
