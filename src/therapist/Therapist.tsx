import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Beaker, Check, ClipboardCheck, Droplets, FileText, HeartPulse, Upload } from 'lucide-react';
import { Button } from '../components/UI';
import { localDate, parseDate, text, type Language } from '../diary/model';
import { demoLabValues, isLabValue, labIds, labs, panels, type LabId, type LabReport, type LabValues } from './labs';
import './therapist.css';

type Review = {
  source: 'pdf' | 'demo';
  date: string;
  values: LabValues;
  omitted: LabId[];
};

const panelIcons = { cbc: Droplets, lipids: HeartPulse, anemia: Beaker };

export function Therapist({ lang, reports, onSave }: {
  lang: Language;
  reports: LabReport[];
  onSave: (report: LabReport) => void;
}) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const fileInput = useRef<HTMLInputElement>(null);
  const formTitle = useRef<HTMLHeadingElement>(null);
  const [panel, setPanel] = useState<(typeof panels)[number]>(panels[0]);
  const [draft, setDraft] = useState<LabValues>({});
  const [date, setDate] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState(false);
  const [importError, setImportError] = useState('');
  const [formError, setFormError] = useState(false);
  const [message, setMessage] = useState('');
  const values = review?.values ?? draft;
  const selectedDate = review?.date ?? date;
  const detected = labIds.filter(id => review?.values[id] !== undefined);
  const activeFields = review ? [...new Set([...detected, ...review.omitted])] : panel.fields;
  const entered = labIds.filter(id => values[id]?.trim());
  const visibleReports = reports.filter(report => panel.fields.some(id => report.values[id]));

  const reviewing = Boolean(review);
  useEffect(() => {
    if (reviewing) formTitle.current?.focus();
  }, [reviewing]);

  function edit(id: LabId, value: string) {
    setFormError(false);
    if (review) {
      setReview({ ...review, values: { ...review.values, [id]: value } });
    } else {
      setDraft(previous => ({ ...previous, [id]: value }));
    }
  }

  function openExample() {
    setImportError('');
    setFormError(false);
    setMessage('');
    setReview({ source: 'demo', date: localDate(), values: demoLabValues(), omitted: [] });
  }

  async function importFile(file: File) {
    setBusy(true);
    setImportError('');
    setFormError(false);
    setMessage('');
    try {
      if (!/\.pdf$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
        setImportError(t('Выберите PDF размером до 10 МБ.', 'Көлемі 10 МБ-қа дейінгі PDF файлын таңдаңыз.'));
        return;
      }
      const { readLabPdf } = await import('./pdf');
      const result = await readLabPdf(file);
      if (!result.hasText) {
        setImportError(t('У бланка нет текстового слоя. Можно ввести значения вручную.', 'Бланкте мәтін қабаты жоқ. Мәндерді қолмен енгізуге болады.'));
      } else if (!Object.keys(result.values).length && !result.omitted.length) {
        setImportError(t('Поддерживаемые показатели не найдены. Можно заполнить форму вручную.', 'Қолдау көрсетілетін көрсеткіштер табылмады. Нысанды қолмен толтыруға болады.'));
      } else {
        setReview({ source: 'pdf', date: '', ...result });
      }
    } catch (error) {
      setImportError(error instanceof Error && error.message === 'page-limit'
        ? t('Выберите PDF до 20 страниц.', '20 бетке дейінгі PDF файлын таңдаңыз.')
        : t('Не удалось прочитать PDF. Проверьте файл или введите значения вручную.', 'PDF файлын оқу мүмкін болмады. Файлды тексеріңіз немесе мәндерді қолмен енгізіңіз.'));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDate || localDate(parseDate(selectedDate)) !== selectedDate || selectedDate > localDate() || !entered.length || entered.some(id => !isLabValue(values[id] ?? ''))) {
      setFormError(true);
      return;
    }
    const confirmed: LabValues = {};
    for (const id of entered) confirmed[id] = values[id]!.trim().replace(',', '.');
    onSave({ id: crypto.randomUUID(), date: selectedDate, source: review?.source ?? 'manual', values: confirmed });
    const visiblePanel = panels.find(item => item.fields.some(id => confirmed[id]));
    if (visiblePanel && !panel.fields.some(id => confirmed[id])) setPanel(visiblePanel);
    if (review) {
      setReview(null);
    } else {
      setDraft({});
      setDate('');
    }
    setFormError(false);
    setMessage(t('Результаты добавлены в историю этой вкладки.', 'Нәтижелер осы қойындының тарихына қосылды.'));
  }

  function cancelReview() {
    setReview(null);
    setFormError(false);
  }

  return <div className="therapist">
    <div className="page-heading therapist-heading">
      <div>
        <h1>{t('Кабинет терапевта', 'Терапевт кабинеті')}</h1>
        <p>{t('Лабораторные результаты перед приёмом', 'Қабылдау алдындағы зертханалық нәтижелер')}</p>
      </div>
      <span className="therapist-pill"><ClipboardCheck size={16} aria-hidden="true" />{t('Демо-пациент', 'Демо-пациент')}</span>
    </div>

    <div className="therapist-grid">
      <div className="therapist-main">
        <div className="therapist-categories" role="group" aria-label={t('Категория анализов', 'Талдаулар санаты')}>
          {panels.map(item => {
            const Icon = panelIcons[item.id];
            return <button type="button" aria-pressed={item.id === panel.id} key={item.id} onClick={() => { setPanel(item); setFormError(false); }}>
              <Icon size={21} aria-hidden="true" />
              <span>{t(item.shortRu, item.shortKk)}</span>
            </button>;
          })}
        </div>

        <form className="panel therapist-form" onSubmit={save}>
          <div className="therapist-form-heading">
            <div>
              <h2 ref={formTitle} tabIndex={-1}>{review ? t('Проверка перед добавлением', 'Қосу алдында тексеру') : t(panel.ru, panel.kk)}</h2>
              <p>{review
                ? t('Сверьте значения и единицы с бланком. Пустые поля можно пропустить.', 'Мәндер мен өлшем бірліктерін бланкпен салыстырыңыз. Бос өрістерді өткізіп жіберуге болады.')
                : t('Заполните только те показатели, которые есть в бланке.', 'Бланкте бар көрсеткіштерді ғана толтырыңыз.')}</p>
            </div>
            {review && <span className="therapist-pill">{review.source === 'demo' ? t('Пример', 'Мысал') : 'PDF'}</span>}
          </div>

          <label className="therapist-date">
            <span>{t('Дата анализа', 'Талдау күні')}</span>
            <input type="date" required max={localDate()} value={selectedDate} onChange={event => {
              setFormError(false);
              if (review) setReview({ ...review, date: event.target.value });
              else setDate(event.target.value);
            }} />
          </label>

          {review && review.omitted.length > 0 && <p className="therapist-notice" role="status">
            {t('Показатели с неподдерживаемыми единицами или неоднозначными значениями оставлены пустыми.', 'Өлшем бірліктері қолдау таппаған немесе мәндері екіұшты көрсеткіштер бос қалдырылды.')}
          </p>}

          <div className="therapist-fields">
            {activeFields.map(id => {
              const lab = labs[id];
              return <label key={id} className="therapist-field">
                <span>{t(lab.ru, lab.kk)} <small>{lab.unit}</small></span>
                <input value={values[id] ?? ''} type="text" inputMode="decimal" placeholder="—" maxLength={17}
                  onChange={event => edit(id, event.target.value)}
                  aria-invalid={formError && !!values[id] && !isLabValue(values[id] ?? '') || undefined} />
              </label>;
            })}
          </div>

          {formError && <p className="inline-error" role="alert">{t('Укажите дату и хотя бы одно числовое значение.', 'Күнді және кемінде бір сандық мәнді көрсетіңіз.')}</p>}
          <div className="therapist-actions">
            <span>{entered.length} {t('заполнено', 'толтырылды')}</span>
            <div>
              {review && <Button type="button" variant="secondary" onClick={cancelReview}>{t('Отмена', 'Бас тарту')}</Button>}
              <Button type="submit" disabled={busy || !entered.length}><Check size={17} aria-hidden="true" />{review ? t('Подтвердить и добавить', 'Растау және қосу') : t('Добавить результаты', 'Нәтижелерді қосу')}</Button>
            </div>
          </div>
        </form>

        <section className="panel therapist-history" aria-labelledby="therapist-history-title">
          <h2 id="therapist-history-title">{t('История анализов', 'Талдаулар тарихы')}</h2>
          {message && <p className="therapist-success" role="status"><Check size={17} aria-hidden="true" />{message}</p>}
          {!visibleReports.length && <p className="therapist-muted">{t('В этой категории пока нет результатов.', 'Бұл санатта әлі нәтижелер жоқ.')}</p>}
          {visibleReports.map(report => <article key={report.id} className="therapist-record">
            <header>
              <time dateTime={report.date}>{new Intl.DateTimeFormat(lang === 'ru' ? 'ru-KZ' : 'kk-KZ', { dateStyle: 'medium' }).format(parseDate(report.date))}</time>
              <span>{report.source === 'pdf' ? 'PDF' : report.source === 'demo' ? t('Пример', 'Мысал') : t('Вручную', 'Қолмен')}</span>
            </header>
            <dl>
              {panel.fields.flatMap(id => report.values[id] ? [<div key={id}>
                <dt>{t(labs[id].ru, labs[id].kk)}</dt>
                <dd>{report.values[id]?.replace('.', ',')} <small>{labs[id].unit}</small></dd>
              </div>] : [])}
            </dl>
          </article>)}
        </section>
      </div>

      <aside className="panel therapist-import">
        <div className="therapist-import-icon"><FileText size={22} aria-hidden="true" /></div>
        <h2>{t('Импорт бланка', 'Бланкті импорттау')}</h2>
        <p>{t('Подставим найденные значения из PDF с текстом. Файл обрабатывается в браузере.', 'Мәтіні бар PDF файлынан табылған мәндер енгізіледі. Файл браузерде өңделеді.')}</p>
        <input type="file" accept=".pdf,application/pdf" ref={fileInput} hidden onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void importFile(file);
        }} />
        <Button type="button" variant="secondary" disabled={busy || !!review} onClick={() => fileInput.current?.click()}>
          <Upload size={16} aria-hidden="true" />{busy ? t('Читаем PDF…', 'PDF оқылуда…') : t('Выбрать PDF', 'PDF таңдау')}
        </Button>
        <Button type="button" variant="ghost" disabled={busy || !!review} onClick={openExample}>
          {t('Загрузить пример', 'Мысалды жүктеу')}<ArrowRight size={16} aria-hidden="true" />
        </Button>
        {importError && <p className="inline-error" role="alert">{importError}</p>}
        <p className="therapist-import-note">{t('Используйте вымышленные данные. Записи доступны до обновления вкладки.', 'Ойдан шығарылған деректерді қолданыңыз. Жазбалар қойынды жаңартылғанға дейін қолжетімді.')}</p>
      </aside>
    </div>
  </div>;
}
