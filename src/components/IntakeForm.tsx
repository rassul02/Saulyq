import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleHelp, FileText, LockKeyhole } from 'lucide-react';
import { steps, text, validateStep, type Answers, type DetailAnswer, type Intake, type Language } from '../domain/intake';
import { SummarySections } from './Report';
import { Button } from './UI';

function Field({ label, hint, children, optional = true }: { label: string; hint?: string; children: ReactNode; optional?: boolean }) {
  return <div className="field"><div className="field-heading">{label}{!optional && <span aria-hidden="true">*</span>}</div>{hint && <p className="field-hint">{hint}</p>}{children}</div>;
}
function Choices({ name, value, options, onChange, label }: { name: string; label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return <div className="choices" role="radiogroup" aria-label={label}>{options.map(([id, title]) => <label key={id} className={`choice ${value === id ? 'selected' : ''}`}><input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} /><span>{title}</span>{value === id && <Check size={15} aria-hidden="true" />}</label>)}</div>;
}
function DetailField({ name, label, hint, placeholder, value, onChange, lang }: { name: string; label: string; hint?: string; placeholder: string; value: DetailAnswer; onChange: (value: DetailAnswer) => void; lang: Language }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  return <Field label={label} hint={hint}>
    <Choices name={name} label={label} value={value.answer} options={[
      ['yes', t('Да', 'Иә')], ['no', t('Нет', 'Жоқ')], ['unknown', t('Не знаю', 'Білмеймін')], ['unanswered', t('Не отвечать', 'Жауап бермеу')],
    ]} onChange={answer => onChange({ ...value, answer: answer as DetailAnswer['answer'] })} />
    {value.answer === 'yes' && <label className="detail-label">{t('Уточните, если помните', 'Есіңізде болса, нақтылаңыз')}<textarea name={`${name}-details`} autoComplete="off" maxLength={2000} value={value.details} onChange={e => onChange({ ...value, details: e.target.value })} placeholder={placeholder} rows={3} /></label>}
  </Field>;
}
export function IntakeForm({ record, lang, step: requestedStep, persistent, onUpdate, onAdvance, onComplete }: {
  record: Intake; lang: Language; step: number; persistent: boolean; onUpdate: (patch: Partial<Answers>) => void;
  onAdvance: (step: number) => void; onComplete: () => void;
}) {
  const step = Math.min(requestedStep, record.furthestStep);
  const [error, setError] = useState(''); const [reviewed, setReviewed] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null); const headingRef = useRef<HTMLHeadingElement>(null);
  const a = record.answers; const t = (ru: string, kk: string) => text(lang, ru, kk);
  useEffect(() => { setError(''); setReviewed(false); headingRef.current?.focus(); }, [step, record.id]);
  function fail(message: string) {
    setError(message);
    requestAnimationFrame(() => {
      const field = document.getElementById(step === 0 ? 'birthYear' : step === 1 ? 'concern' : step === 4 ? 'sleep' : '');
      (field || errorRef.current)?.focus();
    });
  }
  function next() {
    const issue = validateStep(a, step, lang); if (issue) { fail(issue); return; }
    if (step === 5) {
      for (const s of [0, 1, 4]) { const err = validateStep(a, s, lang); if (err) { onAdvance(s); return; } }
      if (!reviewed) { fail(t('Подтвердите, что проверили ответы. Можно вернуться и исправить любой раздел.', 'Жауаптарды тексергеніңізді растаңыз. Кез келген бөлімге оралып, түзете аласыз.')); return; }
      onComplete();
    } else onAdvance(step + 1);
  }
  const sections = [
    [t('Начнём с основного', 'Негізгі мәліметтерден бастайық'), t('Эти сведения помогут врачу прочитать вашу историю в контексте.', 'Бұл мәліметтер дәрігерге тарихыңызды түсінуге көмектеседі.')],
    [t('Что вас беспокоит?', 'Сізді не мазалайды?'), t('Расскажите своими словами. Медицинские термины не нужны.', 'Өз сөзіңізбен айтыңыз. Медициналық терминдер қажет емес.')],
    [t('Ваша история здоровья', 'Денсаулық тарихыңыз'), t('Укажите то, что знаете. Можно ответить «Не знаю» или пропустить.', 'Білетініңізді көрсетіңіз. «Білмеймін» деп жауап беруге немесе өткізіп жіберуге болады.')],
    [t('Лекарства и аллергии', 'Дәрілер мен аллергия'), t('Эти ответы особенно полезно уточнить перед приёмом.', 'Бұл жауаптарды қабылдау алдында нақтылау пайдалы.')],
    [t('Немного об образе жизни', 'Өмір салты туралы'), t('Ответы помогут врачу задать подходящие уточняющие вопросы.', 'Жауаптар дәрігерге тиісті нақтылаушы сұрақтар қоюға көмектеседі.')],
    [t('Всё ли верно?', 'Барлығы дұрыс па?'), t('Проверьте ответы перед тем, как сохранить сводку для врача.', 'Дәрігерге арналған мәліметті сақтамас бұрын жауаптарды тексеріңіз.')],
  ];
  return <>
    <div className="page-heading form-page-heading"><div><a className="breadcrumb back-link" href="#/overview"><ArrowLeft size={14} aria-hidden="true" />{t('Вернуться к обзору', 'Шолуға оралу')}</a><h1>{t('Подготовка к приёму', 'Қабылдауға дайындық')}</h1></div><span className="draft-pill"><span />{t('Черновик', 'Жоба')}</span></div>
    <div className="intake-layout"><aside className="step-aside"><p className="step-caption">{t('Ваша анкета', 'Сауалнамаңыз')}</p><ol className="step-list">{steps.map((s, i) => <li key={s[0]} className={`${step === i ? 'current' : ''} ${i < step ? 'passed' : ''}`}>
      {i <= record.furthestStep ? <a href={`#/intake/${record.id}/${i}`} aria-current={step === i ? 'step' : undefined}><span className="step-number">{i < step ? <Check size={15} aria-hidden="true" /> : i + 1}</span><span>{s[lang === 'ru' ? 0 : 1]}</span></a> : <span className="future-step"><span className="step-number">{i + 1}</span><span>{s[lang === 'ru' ? 0 : 1]}</span></span>}
    </li>)}</ol><div className="step-storage"><LockKeyhole size={19} aria-hidden="true" /><p>{persistent ? t('Черновик сохраняется в этом браузере.', 'Жоба осы браузерде сақталады.') : t('Черновик доступен до закрытия или обновления вкладки.', 'Жоба қойынды жабылғанша немесе жаңартылғанша қолжетімді.')} <a href="#/data">{t('Настройки хранения', 'Сақтау параметрлері')}</a></p></div></aside>
      <section className="form-panel"><div className="mobile-progress"><span>{t('Шаг', 'Қадам')} {step + 1} / 6</span><span>{steps[step][lang === 'ru' ? 0 : 1]}</span><div><i style={{ width: `${(step + 1) / 6 * 100}%` }} /></div></div>
        <header className="form-heading"><span className="form-step-label">{t('Шаг', 'Қадам')} {step + 1} {t('из 6', '/ 6')}</span><h2 ref={headingRef} tabIndex={-1}>{sections[step][0]}</h2><p>{sections[step][1]}</p></header>
        <form onSubmit={e => { e.preventDefault(); next(); }} noValidate>
          {step !== 5 && <p className="optional-note">{t('Все поля необязательны, кроме причины обращения.', 'Жүгіну себебінен басқа барлық өрістер міндетті емес.')}</p>}
          <div className="form-fields">
            {step === 0 && <>
              <Field label={t('В каком году вы родились?', 'Қай жылы тудыңыз?')}><label className="sr-only" htmlFor="birthYear">{t('Год рождения', 'Туған жылы')}</label><input className="short-input" id="birthYear" aria-invalid={!!error} aria-describedby={error ? "form-error" : undefined} name="birthYear" type="text" inputMode="numeric" autoComplete="bday-year" maxLength={4} value={a.birthYear} onChange={e => onUpdate({ birthYear: e.target.value })} placeholder="1990" /></Field>
              <Field label={t('Пол', 'Жынысы')}><Choices name="sex" label={t('Пол', 'Жынысы')} value={a.sex} options={[["female", t('Женский', 'Әйел')], ['male', t('Мужской', 'Ер')], ['unknown', t('Не указывать', 'Көрсетпеу')]]} onChange={v => onUpdate({ sex: v as Answers['sex'] })} /></Field>
              <div className="form-tip"><CircleHelp size={20} aria-hidden="true" /><p>{t('Имя, ИИН и номер телефона для анкеты не нужны.', 'Сауалнама үшін аты-жөніңіз, ЖСН мен телефон нөміріңіз қажет емес.')}</p></div>
            </>}
            {step === 1 && <>
              <Field optional={false} label={t('С чем вы хотите обратиться к врачу?', 'Дәрігерге қандай себеппен жүгінгіңіз келеді?')} hint={t('Если жалоб нет, так и напишите: «Профилактический приём».', 'Шағым болмаса, «Профилактикалық қабылдау» деп жазыңыз.')}><label className="sr-only" htmlFor="concern">{t('Причина обращения', 'Жүгіну себебі')}</label><textarea id="concern" name="concern" autoComplete="off" maxLength={2000} value={a.concern} onChange={e => onUpdate({ concern: e.target.value })} placeholder={t('Например, быстро устаю в течение дня…', 'Мысалы, күн ішінде тез шаршаймын…')} rows={4} required aria-invalid={!!error} aria-describedby={error ? "form-error" : undefined} /></Field>
              <Field label={t('Когда вы это заметили?', 'Мұны қашан байқадыңыз?')}><label className="sr-only" htmlFor="onset">{t('Когда началось', 'Қашан басталды')}</label><input id="onset" name="onset" autoComplete="off" value={a.onset} maxLength={500} onChange={e => onUpdate({ onset: e.target.value })} placeholder={t('Например, около трёх недель назад…', 'Мысалы, шамамен үш апта бұрын…')} /></Field>
              <Field label={t('Как меняется состояние?', 'Жағдай қалай өзгеруде?')}><Choices name="progression" label={t('Изменение состояния', 'Жағдайдың өзгеруі')} value={a.progression} options={[["better", t('Лучше', 'Жақсаруда')], ['same', t('Без изменений', 'Өзгеріссіз')], ['worse', t('Хуже', 'Нашарлауда')], ['unknown', t('Не знаю', 'Білмеймін')]]} onChange={v => onUpdate({ progression: v as Answers['progression'] })} /></Field>
              <Field label={t('Насколько это мешает повседневной жизни?', 'Бұл күнделікті өмірге қаншалықты кедергі келтіреді?')} hint={t('0 — не мешает, 10 — полностью мешает.', '0 — кедергі келтірмейді, 10 — толық кедергі келтіреді.')}><Choices name="severity" label={t('Влияние от 0 до 10', '0-ден 10-ға дейінгі әсер')} value={a.severity} options={Array.from({ length: 11 }, (_, i) => [String(i), String(i)] as const)} onChange={v => onUpdate({ severity: v })} /><Choices name="severity" label={t('Затрудняюсь оценить', 'Бағалау қиын')} value={a.severity} options={[["unknown", t('Не знаю', 'Білмеймін')]]} onChange={v => onUpdate({ severity: v })} /></Field>
              <Field label={t('Что усиливает или облегчает состояние?', 'Жағдайды не күшейтеді немесе жеңілдетеді?')}><label className="sr-only" htmlFor="context">{t('Что влияет на состояние', 'Жағдайға не әсер етеді')}</label><textarea id="context" name="context" autoComplete="off" maxLength={2000} value={a.context} onChange={e => onUpdate({ context: e.target.value })} placeholder={t('Например, после отдыха становится легче…', 'Мысалы, демалғаннан кейін жеңілдейді…')} rows={3} /></Field>
            </>}
            {step === 2 && <>
              <DetailField name="conditions" lang={lang} label={t('Есть ли у вас хронические заболевания?', 'Сізде созылмалы аурулар бар ма?')} placeholder={t('Название, когда поставили диагноз…', 'Атауы, диагноз қашан қойылды…')} value={a.conditions} onChange={v => onUpdate({ conditions: v })} />
              <DetailField name="surgeries" lang={lang} label={t('Были ли операции или госпитализации?', 'Операциялар немесе ауруханаға жату болды ма?')} placeholder={t('Причина и примерный год…', 'Себебі мен шамамен жылы…')} value={a.surgeries} onChange={v => onUpdate({ surgeries: v })} />
              <DetailField name="family" lang={lang} label={t('Есть ли важные заболевания у близких родственников?', 'Жақын туыстарыңызда маңызды аурулар бар ма?')} placeholder={t('Какое заболевание и у кого…', 'Қандай ауру және кімде…')} value={a.family} onChange={v => onUpdate({ family: v })} />
            </>}
            {step === 3 && <>
              <DetailField name="medications" lang={lang} label={t('Принимаете ли вы лекарства или добавки?', 'Дәрілер немесе қоспалар қабылдайсыз ба?')} hint={t('Включая препараты без рецепта и недавний приём.', 'Рецептсіз дәрілерді және жақында қабылдаған дәрілерді қоса.')} placeholder={t('Название, дозировка и как часто принимаете…', 'Атауы, дозасы және қаншалықты жиі қабылдайсыз…')} value={a.medications} onChange={v => onUpdate({ medications: v })} />
              <DetailField name="allergies" lang={lang} label={t('Известны ли вам аллергии или реакции на лекарства?', 'Аллергия немесе дәріге реакциялар белгілі ме?')} hint={t('Важно указать, на что была реакция и как она проявлялась.', 'Реакция неге болғанын және қалай көрінгенін көрсету маңызды.')} placeholder={t('На что была реакция и что произошло…', 'Реакция неге болды және не болғанын жазыңыз…')} value={a.allergies} onChange={v => onUpdate({ allergies: v })} />
            </>}
            {step === 4 && <>
              <DetailField name="smoking" lang={lang} label={t('Курите или употребляете никотин сейчас?', 'Қазір темекі шегесіз бе немесе никотин қолданасыз ба?')} placeholder={t('Что употребляете, как часто и как давно…', 'Не қолданасыз, қаншалықты жиі және қашаннан бері…')} value={a.smoking} onChange={v => onUpdate({ smoking: v })} />
              <DetailField name="alcohol" lang={lang} label={t('Употребляете ли вы алкоголь?', 'Алкоголь ішесіз бе?')} placeholder={t('Как часто, какие напитки и примерно сколько…', 'Қаншалықты жиі, қандай сусындар және шамамен қанша…')} value={a.alcohol} onChange={v => onUpdate({ alcohol: v })} />
              <Field label={t('Сколько часов в сутки вы обычно спите?', 'Әдетте тәулігіне неше сағат ұйықтайсыз?')}><label className="sr-only" htmlFor="sleep">{t('Часов сна', 'Ұйқы сағаты')}</label><div className="input-unit"><input id="sleep" aria-invalid={!!error} aria-describedby={error ? "form-error" : undefined} name="sleep" type="number" inputMode="decimal" autoComplete="off" min={0} max={24} step={0.5} value={a.sleep} onChange={e => onUpdate({ sleep: e.target.value })} placeholder="7.5" /><span>{t('часов', 'сағат')}</span></div></Field>
              <Field label={t('Как обычно проходит ваш день?', 'Әдетте күніңіз қалай өтеді?')}><Choices name="activity" label={t('Физическая активность', 'Дене белсенділігі')} value={a.activity} options={[["low", t('В основном сижу', 'Көбіне отырамын')], ['moderate', t('Регулярно хожу пешком', 'Үнемі жаяу жүремін')], ['high', t('Тренировки или физический труд', 'Жаттығу немесе дене еңбегі')], ['unknown', t('Не знаю', 'Білмеймін')]]} onChange={v => onUpdate({ activity: v as Answers['activity'] })} /></Field>
            </>}
            {step === 5 && <><div className="review-note"><FileText size={20} aria-hidden="true" /><p>{t('Сводка содержит только ваши ответы. Пропуски отмечены как «Не указано».', 'Мәліметте тек жауаптарыңыз бар. Бос өрістер «Көрсетілмеген» деп белгіленген.')}</p></div><SummarySections record={record} lang={lang} /><label className="checkbox-line review-checkbox"><input type="checkbox" name="reviewed" checked={reviewed} onChange={e => setReviewed(e.target.checked)} /><span>{t('Я проверил(а) ответы. Они верно передают то, что я хочу сообщить врачу.', 'Жауаптарды тексердім. Олар дәрігерге айтқым келетін мәліметті дұрыс жеткізеді.')}</span></label></>}
          </div>
          {error && <p className="form-error" id="form-error" role="alert" ref={errorRef} tabIndex={-1}>{error}</p>}
          <footer className="form-navigation">{step > 0 ? <a className="button button-secondary" href={`#/intake/${record.id}/${step - 1}`}><ArrowLeft size={17} aria-hidden="true" />{t('Назад', 'Артқа')}</a> : <a className="button button-ghost" href="#/overview">{t('Продолжить позже', 'Кейін жалғастыру')}</a>}<Button type="submit">{step === 5 ? t('Сохранить сводку', 'Мәліметті сақтау') : t('Далее', 'Әрі қарай')}<ArrowRight size={17} aria-hidden="true" /></Button></footer>
        </form>
      </section>
    </div>
  </>;
}
