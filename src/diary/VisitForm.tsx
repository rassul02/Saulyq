import { useRef, useState, type FormEvent } from 'react';
import { Button, Modal } from '../components/UI';
import { Input, Select } from './Fields';
import { text, type Language } from './model';
import { emptyVisit, visitLimits, visitProgressions, type VisitAnswers } from './visit';

type Props = {
  visit: VisitAnswers | null;
  lang: Language;
  onSave: (visit: VisitAnswers | null) => void;
};

export function VisitForm({ visit, lang, onSave }: Props) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const [answers, setAnswers] = useState(visit ?? emptyVisit);
  const [missingConcern, setMissingConcern] = useState(false);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const concernRef = useRef<HTMLTextAreaElement>(null);
  const progressions = Object.entries(visitProgressions).map(([value, labels]) => [value, labels[lang]] as const);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const concern = answers.concern.trim();
    if (!concern) {
      setMissingConcern(true);
      concernRef.current?.focus();
      return;
    }
    onSave({ ...answers, concern, onset: answers.onset.trim(), context: answers.context.trim() });
  }

  return <>
    <div className="page-heading">
      <div>
        <h1>{t('Подготовиться к приёму', 'Қабылдауға дайындалу')}</h1>
        <p>{t('Опишите причину визита. Добавим её в сводку для врача вместе с заполненными данными профиля и дневника.', 'Қабылдауға бару себебін жазыңыз. Оны профиль мен күнделіктегі толтырылған деректермен бірге дәрігерге арналған мәліметке қосамыз.')}</p>
      </div>
    </div>
    <form className="panel visit-form" noValidate onSubmit={submit}>
      <div className="diary-field">
        <label htmlFor="visit-concern">{t('Причина обращения (обязательно)', 'Жүгіну себебі (міндетті)')}</label>
        <p id="visit-hint">{t('Напишите, что беспокоит. Если жалоб нет, можно указать «Профилактический приём».', 'Не мазалайтынын жазыңыз. Шағым болмаса, «Профилактикалық қабылдау» деп жазуға болады.')}</p>
        <textarea id="visit-concern" name="concern" ref={concernRef} rows={3} required maxLength={visitLimits.concern}
          value={answers.concern} aria-invalid={missingConcern || undefined} aria-describedby={missingConcern ? 'visit-hint visit-error' : 'visit-hint'}
          onChange={event => { setAnswers({ ...answers, concern: event.target.value }); setMissingConcern(false); }} />
        {missingConcern && <p className="inline-error" id="visit-error" role="alert">{t('Укажите причину обращения.', 'Жүгіну себебін жазыңыз.')}</p>}
      </div>
      <div className="visit-field-grid">
        <Input label={t('Когда началось?', 'Қашан басталды?')} name="onset" maxLength={visitLimits.onset}
          value={answers.onset} onChange={onset => setAnswers({ ...answers, onset })} />
        <Select label={t('Как меняется состояние?', 'Жағдай қалай өзгеріп жатыр?')} name="progression" lang={lang}
          value={answers.progression} options={progressions}
          onChange={progression => setAnswers({ ...answers, progression: progression as VisitAnswers['progression'] })} />
      </div>
      <div className="diary-field">
        <label htmlFor="visit-context">{t('Что усиливает или облегчает состояние?', 'Жағдайды не күшейтеді немесе жеңілдетеді?')}</label>
        <textarea id="visit-context" name="context" rows={3} maxLength={visitLimits.context}
          value={answers.context} onChange={event => setAnswers({ ...answers, context: event.target.value })} />
      </div>
      <div className="visit-actions">
        <Button type="submit">{t('Сохранить и открыть сводку', 'Сақтап, мәліметті ашу')}</Button>
        <a className="button button-secondary" href="#/anamnesis">{t('К сводке', 'Мәліметке өту')}</a>
        {visit && <Button type="button" variant="ghost" onClick={() => setConfirmRemoval(true)}>{t('Удалить ответы', 'Жауаптарды жою')}</Button>}
      </div>
    </form>
    {confirmRemoval && <Modal title={t('Удалить ответы о приёме?', 'Қабылдауға қатысты жауаптар жойылсын ба?')} lang={lang} onClose={() => setConfirmRemoval(false)}>
      <p>{t('Причина обращения и уточнения будут удалены из сводки.', 'Жүгіну себебі мен нақтылаулар мәліметтен жойылады.')}</p>
      <div className="modal-actions">
        <Button variant="secondary" onClick={() => setConfirmRemoval(false)}>{t('Отмена', 'Бас тарту')}</Button>
        <Button variant="danger" onClick={() => onSave(null)}>{t('Удалить ответы', 'Жауаптарды жою')}</Button>
      </div>
    </Modal>}
  </>;
}
