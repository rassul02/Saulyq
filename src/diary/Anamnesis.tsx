import { useEffect, useState } from 'react';
import { Check, Clipboard, Download, FileCheck2, Info, Printer } from 'lucide-react';
import { Button } from '../components/UI';
import { localDate, text, type Diary, type Language } from './model';
import { observations, sources, statistics } from './metrics';
import { diaryReportText, hasReportCoverage, reportDate, reportSections } from './report';

type Props = { diary: Diary; lang: Language; demo: boolean; onConfirm: () => void; notify: (s: string) => void };

function ReportSection({ section }: { section: ReturnType<typeof reportSections>[number] }) {
  return <section className="summary-section">
    <div className="summary-section-heading"><h3>{section.title}</h3></div>
    <dl>{section.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>;
}

export function Anamnesis({ diary, lang, demo, onConfirm, notify }: Props) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const end = localDate();
  const coverage = statistics(diary, 30, end);
  const notes = observations(diary, lang, end);
  const sections = reportSections(diary, lang, end);
  const visit = diary.visit ? sections[0] : null;
  const lifestyle = visit ? sections.slice(1) : sections;
  const showCoverage = !visit || hasReportCoverage(coverage);
  const confirmed = diary.confirmed?.revision === diary.revision && localDate(new Date(diary.confirmed.at)) === end;
  const [reviewed, setReviewed] = useState(false), [error, setError] = useState(false);
  useEffect(() => { setReviewed(false); setError(false); }, [diary.revision]);

  const title = visit ? t('Сводка перед приёмом', 'Қабылдау алдындағы мәлімет') : t('Анамнез образа жизни', 'Өмір салты анамнезі');

  async function copy() {
    try {
      await navigator.clipboard.writeText(diaryReportText(diary, lang, demo, end));
      notify(t('Сводка скопирована', 'Мәлімет көшірілді'));
    } catch {
      notify(t('Буфер обмена недоступен. Скачайте текстовый файл.', 'Алмасу буфері қолжетімсіз. Мәтіндік файлды жүктеңіз.'));
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([diaryReportText(diary, lang, demo, end)], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = visit ? `saulyq-visit-${end}.txt` : `saulyq-lifestyle-${end}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <>
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{visit
          ? t('Ответы пациента и доступные данные профиля и дневника.', 'Пациенттің жауаптары және профиль мен күнделіктегі қолжетімді деректер.')
          : t('Профиль и последние 30 дней наблюдений.', 'Профиль мен соңғы 30 күндегі бақылаулар.')}</p>
      </div>
      <a className="button button-secondary" href="#/visit">{visit
        ? t('Изменить ответы о приёме', 'Қабылдау туралы жауаптарды өзгерту')
        : t('Подготовиться к приёму', 'Қабылдауға дайындалу')}</a>
    </div>
    <div className="report-layout">
      <article className="report-paper diary-report">
        <header className="report-header">
          <div className="report-wordmark" translate="no">Саулық<span>+</span></div>
          {visit ? <span>{t('Для врача', 'Дәрігерге арналған')}</span> : <span>{title}</span>}
        </header>
        {demo && <p className="print-demo-label">{t('Вымышленный пример', 'Ойдан шығарылған мысал')}</p>}
        <div className="report-title">
          <h2>{visit ? title : t('Профиль образа жизни', 'Өмір салты профилі')}</h2>
          <p>{reportDate(lang, end, showCoverage ? coverage.dates[0] : undefined)}</p>
        </div>
        <div className={`report-status ${confirmed ? '' : 'draft'}`}>
          <FileCheck2 size={16} aria-hidden="true" />
          {confirmed ? t('Текущая версия проверена пациентом', 'Ағымдағы нұсқаны пациент тексерді') : t('Текущая версия ещё не проверена пациентом', 'Ағымдағы нұсқаны пациент әлі тексермеген')}
        </div>
        {visit && <ReportSection section={visit} />}
        {showCoverage && <div className="report-coverage">
          <b>{t('Покрытие за 30 дней', '30 күндегі қамту')}</b>
          <p>{t('Питание', 'Тамақтану')} {coverage.foodDays}/30 · {t('Никотин', 'Никотин')} {coverage.cigaretteDays}/30 · {t('Алкоголь', 'Алкоголь')} {coverage.alcoholDays}/30 · {t('Сон', 'Ұйқы')} {coverage.sleepDays}/30</p>
        </div>}
        {notes.length > 0 && <section className="report-observations">
          <h3>{t('Обратить внимание', 'Назар аудару')}</h3>
          {notes.map(note => <div key={note.title}><Info size={15} aria-hidden="true" /><p><b>{note.title}</b> {note.detail}</p></div>)}
        </section>}
        {lifestyle.length > 0 && <>
          <div className="summary-sections">{lifestyle.map(section => <ReportSection key={section.title} section={section} />)}</div>
          <section className="report-rules">
            <h3>{t('Какие правила применены', 'Қандай ережелер қолданылды')}</h3>
            <p>{t('ИМТ: общие ориентиры для взрослых. AUDIT-C: порог 4 для мужчин, 3 для женщин; без указанного пола оценка по порогу не выполняется. Сон: ориентир 7 часов при наличии минимум 3 ночей. Алкоголь: ориентир 100 г за 7 дней. Калории: разница +20% к расчётной потребности при минимум 3 завершённых днях — черновое правило из ТЗ. SCORE2 не рассчитывается.', 'ДСИ: ересектерге арналған жалпы бағдар. AUDIT-C: ерлерге 4, әйелдерге 3; жыныс көрсетілмесе шек бойынша баға берілмейді. Ұйқы: 7 сағат, кемінде 3 түн болса. Алкоголь: 7 күнге 100 г. Калория: кемінде 3 аяқталған күнде есептік қажеттіліктен +20% — ТЗ-ның алдын ала ережесі. SCORE2 есептелмейді.')}</p>
            <ul>{sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>)}</ul>
            <p>{t('Пороги предварительные, требуют проверки врачом для целевой аудитории. Потребность в калориях: формула Миффлина–Сан Жеора × указанный коэффициент активности; приблизительная оценка.', 'Шектер алдын ала берілген, оларды дәрігер тексеруі керек. Калория қажеттілігі: Миффлин–Сан Жеор формуласы × белсенділік коэффициенті; шамамен бағалау.')}</p>
          </section>
        </>}
        <footer className="report-footer">{lifestyle.length > 0
          ? t('Данные введены пациентом, врачом не проверены. Пропуски не считаются нулями. Калорийность приблизительная; интервал в постели не равен фактическому сну. Сводка составлена без ИИ. Не является диагнозом или назначением лечения.', 'Деректерді пациент енгізген, дәрігер тексермеген. Бос күндер нөл болып саналмайды. Калория шамамен; төсектегі аралық нақты ұйқыға тең емес. Мәлімет ЖИ-сыз жасалған. Диагноз немесе ем тағайындау емес.')
          : t('Данные введены пациентом, врачом не проверены.', 'Деректерді пациент енгізген, дәрігер тексермеген.')}</footer>
      </article>
      <aside className="report-aside no-print">
        <div className="panel">
          <div className="small-icon"><FileCheck2 size={21} aria-hidden="true" /></div>
          <h2>{t('Возьмите на приём', 'Қабылдауға алып барыңыз')}</h2>
          <p>{t('Покажите на телефоне или сохраните PDF через печать.', 'Телефоннан көрсетіңіз немесе басып шығару арқылы PDF сақтаңыз.')}</p>
          <Button onClick={() => window.print()}><Printer size={16} aria-hidden="true" />{t('Печать / PDF', 'Басып шығару / PDF')}</Button>
          <Button variant="secondary" onClick={copy}><Clipboard size={16} aria-hidden="true" />{t('Скопировать', 'Көшіру')}</Button>
          <button className="text-link" onClick={download}><Download size={15} aria-hidden="true" />{t('Скачать текст', 'Мәтінді жүктеу')}</button>
        </div>
        <div className="panel confirmation-panel">
          {confirmed ? <p><Check size={17} aria-hidden="true" />{t('Ответы проверены. Новые записи потребуют новой проверки.', 'Жауаптар тексерілген. Жаңа жазбаларды қайта тексеру керек.')}</p> : <>
            <label className="checkbox-line">
              <input type="checkbox" checked={reviewed} onChange={event => { setReviewed(event.target.checked); setError(false); }} />
              <span>{t('Я проверил(а) сводку. Она верно передаёт мои ответы и записи.', 'Мәліметті тексердім. Онда жауаптарым мен жазбаларым дұрыс берілген.')}</span>
            </label>
            {error && <p className="inline-error" role="alert">{t('Сначала проверьте сводку и отметьте галочку.', 'Алдымен мәліметті тексеріп, белгі қойыңыз.')}</p>}
            <Button variant="secondary" onClick={() => { if (reviewed) onConfirm(); else setError(true); }}>{t('Подтвердить сводку', 'Мәліметті растау')}</Button>
          </>}
        </div>
      </aside>
    </div>
  </>;
}
