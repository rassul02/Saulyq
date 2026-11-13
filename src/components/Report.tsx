import { AlertCircle, Check, Clipboard, Download, FileText, Pencil, Printer } from 'lucide-react';
import { buildSummary, isConfirmed, summaryText } from '../domain/summary';
import { formatDate, text, type Intake, type Language } from '../domain/intake';
import { Button } from './UI';

export function SummarySections({ record, lang }: { record: Intake; lang: Language }) {
  return <div className="summary-sections">{buildSummary(record, lang).map((section, i) => <section key={section.title} className="summary-section">
    <div className="summary-section-heading"><span>{String(i + 1).padStart(2, '0')}</span><h3>{section.title}</h3></div>
    <dl>{section.rows.map(row => <div key={row.label} className={row.missing ? 'missing-answer' : ''}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>
  </section>)}</div>;
}
export function Report({ record, lang, demo, notify, onStart, readOnly = false }: { record: Intake; lang: Language; demo: boolean; notify: (value: string) => void; onStart: () => void; readOnly?: boolean }) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  async function copy() {
    try { await navigator.clipboard.writeText(summaryText(record, lang)); notify(t('Сводка скопирована', 'Мәлімет көшірілді')); }
    catch { notify(t('Буфер обмена недоступен. Скачайте сводку текстовым файлом.', 'Алмасу буфері қолжетімсіз. Мәліметті мәтіндік файл ретінде жүктеңіз.')); }
  }
  function download() {
    const blob = new Blob([summaryText(record, lang)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = `saulyq-${record.id.slice(0, 8)}.txt`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(t('Сводка скачана', 'Мәлімет жүктелді'));
  }
  return <>
    <div className="page-heading"><div><p className="breadcrumb">{t('Подготовка к приёму', 'Қабылдауға дайындық')}</p><h1>{t('Сводка для врача', 'Дәрігерге арналған мәлімет')}</h1><p>{t('Ваши ответы — в одном документе.', 'Жауаптарыңыз бір құжатта.')}</p></div>
      <div className="heading-actions no-print">{!readOnly && (demo ? <Button onClick={onStart}>{t('Заполнить свою анкету', 'Өз сауалнамамды толтыру')}</Button> : <a className="button button-secondary" href={`#/intake/${record.id}/0`}><Pencil size={16} aria-hidden="true" />{t('Изменить', 'Өзгерту')}</a>)}</div>
    </div>
    {demo && <div className="demo-banner no-print"><FileText size={19} aria-hidden="true" /><span>{t('Это вымышленный пример. Он не сохраняется в ваших записях.', 'Бұл ойдан шығарылған мысал. Ол жазбаларыңызда сақталмайды.')}</span><a href="#/overview">{t('Закрыть пример', 'Мысалды жабу')}</a></div>}
    <div className="report-layout">
      <article className="report-paper">
        <header className="report-header"><div className="report-wordmark" translate="no">Саулық<span>+</span></div><span>{t('Перед приёмом', 'Қабылдау алдында')}</span></header>
        <div className="report-title"><h2>{t('История здоровья', 'Денсаулық тарихы')}</h2><p>{formatDate(record.updatedAt, lang, true)}</p></div>
        <div className={`report-status ${isConfirmed(record) ? '' : 'draft'}`}>{isConfirmed(record) ? <Check size={16} aria-hidden="true" /> : <AlertCircle size={16} aria-hidden="true" />}{isConfirmed(record) ? t('Ответы проверены пациентом', 'Пациент жауаптарды тексерді') : t('Черновик · ответы ещё не подтверждены', 'Жоба · жауаптар әлі расталмаған')}</div>
        <SummarySections record={record} lang={lang} />
        <footer className="report-footer">{t('Источник — ответы пациента. Врачом не проверено. Сводка составлена по шаблону без ИИ и не является диагнозом или назначением лечения.', 'Дереккөз — пациенттің жауаптары. Дәрігер тексермеген. Мәлімет ЖИ-сыз үлгі бойынша жасалған, диагноз немесе ем тағайындау емес.')}</footer>
      </article>
      <aside className="report-aside no-print"><div className="panel"><div className="small-icon"><FileText size={21} aria-hidden="true" /></div><h2>{t('Возьмите на приём', 'Қабылдауға алып барыңыз')}</h2><p>{t('Покажите сводку на телефоне, скопируйте текст или сохраните PDF через печать.', 'Мәліметті телефоннан көрсетіңіз, мәтінді көшіріңіз немесе басып шығару арқылы PDF сақтаңыз.')}</p>
        <Button onClick={() => window.print()}><Printer size={17} aria-hidden="true" />{t('Печать / PDF', 'Басып шығару / PDF')}</Button>
        <Button variant="secondary" onClick={copy}><Clipboard size={17} aria-hidden="true" />{t('Скопировать текст', 'Мәтінді көшіру')}</Button>
        <button className="text-link" onClick={download}><Download size={16} aria-hidden="true" />{t('Скачать .txt', '.txt жүктеу')}</button>
      </div><div className="aside-note"><AlertCircle size={18} aria-hidden="true" /><p>{t('Неуказанный ответ остаётся неуказанным. Врач сможет уточнить его на приёме.', 'Көрсетілмеген жауап сол күйінде қалады. Дәрігер оны қабылдауда нақтылай алады.')}</p></div></aside>
    </div>
  </>;
}
