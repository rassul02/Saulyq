import { useId, type InputHTMLAttributes } from 'react';
import { text, type DetailAnswer, type Language } from './model';
type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & { label: string; hint?: string; onChange: (value: string) => void };
export function Input({ label, hint, onChange, ...props }: InputProps) {
  const id = useId();
  return <div className="diary-field"><label htmlFor={id}>{label}</label>{hint && <p id={id + '-hint'}>{hint}</p>}<input id={id} aria-describedby={hint ? id + '-hint' : undefined} autoComplete="off" {...props} onChange={e => onChange(e.target.value)} onBlur={e => { props.onBlur?.(e); if ((props.type === 'date' || props.type === 'time') && e.currentTarget.value !== props.value) onChange(e.currentTarget.value); }} /></div>;
}
export function Select({ label, name, value, options, onChange, lang }: { label: string; name: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void; lang: Language }) {
  const id = useId();
  return <div className="diary-field"><label htmlFor={id}>{label}</label><select id={id} name={name} value={value} onChange={e => onChange(e.target.value)}><option value="">{text(lang, 'Не указано', 'Көрсетілмеген')}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
}
export function Detail({ label, name, value, onChange, lang, hint }: { label: string; name: string; value: DetailAnswer; onChange: (v: DetailAnswer) => void; lang: Language; hint?: string }) {
  const id = useId(), t = (ru: string, kk: string) => text(lang, ru, kk);
  return <fieldset className="diary-detail"><legend>{label}</legend>{hint && <p>{hint}</p>}<div className="choices">{[['yes', t('Да', 'Иә')], ['no', t('Нет', 'Жоқ')], ['unknown', t('Не знаю', 'Білмеймін')], ['unanswered', t('Пропустить', 'Өткізу')]].map(([v, title]) => <label key={v} className={`choice ${value.answer === v ? 'selected' : ''}`}><input type="radio" name={name} value={v} checked={value.answer === v} onChange={() => onChange({ ...value, answer: v as DetailAnswer['answer'] })} /><span>{title}</span></label>)}</div>{value.answer === 'yes' && <label className="detail-label" htmlFor={id}>{t('Уточните, если помните', 'Есіңізде болса, нақтылаңыз')}<textarea id={id} name={name + '-details'} value={value.details} maxLength={2000} onChange={e => onChange({ ...value, details: e.target.value })} rows={3} /></label>}</fieldset>;
}
