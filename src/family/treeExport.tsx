// Family tree as a picture: an SVG page (title, chart, legend, recorded conditions) drawn to JPEG, or a JPEG wrapped in a one-page PDF.
import { text, type Language } from '../domain/intake';
import { layout, type Member } from './engine';
import { conditionText } from './model';
import { COLORS, PedigreeChart, Shape, UnionLine } from './PedigreeChart';

const FONT = "-apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
// The chart's line colours come from family.css; a standalone image needs them inline.
const STYLE = `.fam-line path{stroke:#b9c9b6;stroke-width:1.8;fill:none}.fam-union path,.fam-union-far{stroke:#7d917e;stroke-width:2;fill:none}.fam-union-far{stroke-width:1.6;opacity:.8}.fam-union .fam-union-mark{stroke:#7d917e;stroke-width:2;stroke-linecap:round}.fam-union circle.fam-union-mark{fill:#fff}.fam-union-divorced path:first-child{stroke:#a5b4a3}`;
const PAD = 36, MAX_SIDE = 8000;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** The whole picture as an SVG document; `width` and `height` are its size in CSS pixels. */
export async function treeSvg(members: Member[], meLabel: string, title: string, lang: Language) {
  const t = (ru: string, kk: string) => text(lang, ru, kk);
  const { renderToStaticMarkup } = await import('react-dom/server'); // loaded only when someone exports
  // Rendered with nothing selected: no halo and no green «+» buttons, just the pedigree.
  const chart = renderToStaticMarkup(<PedigreeChart members={members} selected="" meLabel={meLabel} lang={lang} onSelect={() => {}} onAdd={() => {}} />);
  const inner = chart.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1] ?? '';
  const { width: cw, height: ch } = layout(members);

  const legend: [string, string][] = [
    [renderToStaticMarkup(<Shape sex="m" x={11} y={11} r={7} width={1.6} fill={COLORS.paper} stroke={COLORS.muted} />), t('Мужчина', 'Ер')],
    [renderToStaticMarkup(<Shape sex="f" x={11} y={11} r={7} width={1.6} fill={COLORS.paper} stroke={COLORS.muted} />), t('Женщина', 'Әйел')],
    [renderToStaticMarkup(<Shape sex="u" x={11} y={11} r={6} width={1.6} fill={COLORS.paper} stroke={COLORS.muted} />), t('Пол не указан', 'Жынысы көрсетілмеген')],
    [renderToStaticMarkup(<Shape sex="f" x={11} y={11} r={7} width={1.6} fill={COLORS.record} stroke={COLORS.muted} />), t('Есть запись о болезни', 'Ауру жазбасы бар')],
    [renderToStaticMarkup(<Shape sex="m" x={11} y={11} r={6} width={1.6} fill={COLORS.paper} stroke={COLORS.muted} deceased />), t('Умер(ла)', 'Қайтыс болған')],
    [renderToStaticMarkup(<UnionLine x1={0} x2={22} y={11} status="married" />), t('Брак', 'Неке')],
    [renderToStaticMarkup(<UnionLine x1={0} x2={22} y={11} status="partner" />), t('Без брака', 'Некесіз')],
    [renderToStaticMarkup(<UnionLine x1={0} x2={22} y={11} status="divorced" />), t('Развод', 'Ажырасу')],
  ];
  const records = members.filter(m => m.conditions.length).map(m =>
    cut(`${m.name}${m.me ? ` (${meLabel})` : ''}${m.deceased ? ', ' + t('умер(ла)', 'қайтыс болған') : ''}: ${m.conditions.map(c => conditionText(m, c, lang)).join('; ')}`, 120));

  const width = Math.max(cw, 760) + PAD * 2, chartX = (width - cw) / 2, chartY = 70; // the chart has its own top margin
  const parts: string[] = [];
  let y = chartY + ch + 28, x = PAD;
  for (const [icon, label] of legend) {
    const w = 30 + label.length * 6.2 + 22;
    if (x + w > width - PAD) { x = PAD; y += 26; }
    parts.push(`<g transform="translate(${x} ${y})">${icon}<text x="30" y="15" font-size="12" fill="${COLORS.muted}">${esc(label)}</text></g>`);
    x += w;
  }
  y += 30;
  parts.push(`<line x1="${PAD}" x2="${width - PAD}" y1="${y}" y2="${y}" stroke="#e3e9de"/>`);
  y += 28;
  if (records.length) {
    parts.push(`<text x="${PAD}" y="${y}" font-size="14" font-weight="600" fill="${COLORS.ink}">${esc(t('Заболевания в семье (со слов)', 'Отбасыдағы аурулар (айтуы бойынша)'))}</text>`);
    for (const r of records) { y += 22; parts.push(`<text x="${PAD}" y="${y}" font-size="12.5" fill="${COLORS.ink}">• ${esc(r)}</text>`); }
    y += 26;
  }
  parts.push(`<text x="${PAD}" y="${y}" font-size="11" fill="${COLORS.muted}">${esc(t('Цвет и записи о болезнях — со слов пользователя, это не подтверждённый диагноз.', 'Түс пен ауру жазбалары — пайдаланушының айтуы бойынша, расталған диагноз емес.'))}</text>`);
  const height = y + PAD;
  const date = new Date().toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'kk-KZ');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${esc(FONT)}"><style>${STYLE}</style>`
    + `<rect width="100%" height="100%" fill="#fff"/>`
    + `<text x="${PAD}" y="${PAD + 18}" font-size="22" font-weight="650" fill="${COLORS.ink}">${esc(title)}</text>`
    + `<text x="${PAD}" y="${PAD + 44}" font-size="12.5" fill="${COLORS.muted}">${esc(`Саулық · ${t('Семейный анамнез', 'Отбасылық анамнез')} · ${date}`)}</text>`
    + `<svg x="${chartX}" y="${chartY}" width="${cw}" height="${ch}" viewBox="0 0 ${cw} ${ch}">${inner}</svg>`
    + parts.join('') + '</svg>';
  return { svg, width, height };
}

/** Draws the SVG on a white canvas and returns JPEG bytes with the pixel size. */
export async function svgToJpeg(svg: string, width: number, height: number) {
  const scale = Math.min(2, MAX_SIDE / width, MAX_SIDE / height);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); // data: — the only image source the CSP allows besides 'self'
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.92));
  if (!blob) throw new Error('jpeg');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
}

/** A one-page A4 PDF (portrait or landscape, whichever fits better) showing a JPEG with margins. */
export function jpegToPdf(jpeg: Uint8Array, width: number, height: number): Uint8Array<ArrayBuffer> {
  const [pw, ph] = width > height ? [842, 595] : [595, 842], margin = 28;
  const fit = Math.min((pw - margin * 2) / width, (ph - margin * 2) / height);
  const dw = +(width * fit).toFixed(2), dh = +(height * fit).toFixed(2);
  const dx = +((pw - dw) / 2).toFixed(2), dy = +(ph - margin - dh).toFixed(2); // top-aligned
  const content = `q ${dw} 0 0 ${dh} ${dx} ${dy} cm /Im0 Do Q`;
  const enc = new TextEncoder(), chunks: Uint8Array[] = [], offsets: number[] = [];
  let length = 0;
  const put = (part: string | Uint8Array) => { const b = typeof part === 'string' ? enc.encode(part) : part; chunks.push(b); length += b.length; };
  const obj = (n: number, body: string, stream?: Uint8Array) => {
    offsets[n] = length;
    put(`${n} 0 obj\n${body}\n`);
    if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); }
    put('endobj\n');
  };
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(4, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  obj(5, `<< /Length ${enc.encode(content).length} >>`, enc.encode(content));
  const xref = length;
  put(`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`);
  put(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
