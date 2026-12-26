import { CanvasGraph, NetworkLink, NetworkNode, ProjectState, ValidationFinding, ViewMode } from '../types/network';
import { arrowEnds, buildScene, LABEL_FONT } from './scene';

const HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const HELV_B = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

/** Characters of cp1252 outside latin-1 that a standard PDF font can show. */
const CP1252: Record<string, number> = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };

type Font = 'R' | 'B' | 'M'; // regular, bold, monospace
const PAGE_W = 842;
const PAGE_H = 595;
const MARGIN = 36;

function winAnsi(ch: string): number | null {
  const c = ch.codePointAt(0)!;
  if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) return c;
  return CP1252[ch] ?? null;
}
const encodable = (t: string) => Array.from(t).every((ch) => winAnsi(ch) !== null);
const clean = (t: string) => String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ');

function pdfString(t: string): string {
  let out = '(';
  for (const ch of Array.from(t)) {
    const c = winAnsi(ch) ?? 63;
    if (c === 40 || c === 41 || c === 92) out += '\\' + String.fromCharCode(c);
    else out += c < 127 ? String.fromCharCode(c) : '\\' + c.toString(8).padStart(3, '0');
  }
  return out + ')';
}
/** UTF-16BE hex string: carries any script in document info and tag properties. */
function pdfHex(t: string): string {
  let out = '<FEFF';
  for (let i = 0; i < t.length; i++) out += t.charCodeAt(i).toString(16).padStart(4, '0');
  return out.toUpperCase() + '>';
}

let measureCtx: CanvasRenderingContext2D | null = null;
function cssFont(size: number, font: Font) {
  return `${font === 'B' ? 700 : 400} ${size}px ${font === 'M' ? 'monospace' : 'Helvetica, Arial, "Liberation Sans", sans-serif'}`;
}
function textWidth(t: string, size: number, font: Font): number {
  if (!encodable(t)) {
    measureCtx ??= document.createElement('canvas').getContext('2d')!;
    measureCtx.font = cssFont(size, font);
    return measureCtx.measureText(t).width;
  }
  if (font === 'M') return Array.from(t).length * 0.6 * size;
  const table = font === 'B' ? HELV_B : HELV;
  let w = 0;
  for (const ch of Array.from(t)) w += table[winAnsi(ch)! - 32] ?? (ch === '—' || ch === '…' ? 1000 : 556);
  return (w * size) / 1000;
}

function wrap(text: string, size: number, font: Font, maxW: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const word of clean(text).split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (textWidth(next, size, font) <= maxW) {
      cur = next;
      continue;
    }
    if (cur) lines.push(cur);
    cur = '';
    // A single word wider than the column is broken, never cut off
    for (const ch of Array.from(word)) {
      if (cur && textWidth(cur + ch, size, font) > maxW) {
        lines.push(cur);
        cur = '';
      }
      cur += ch;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
const mix = (hex: string, a: number) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * a + 255 * (1 - a)).toString(16).padStart(2, '0')).join('');
const f = (n: number) => (Math.abs(n) < 0.005 ? '0' : n.toFixed(2));

class PdfDoc {
  private objects: Array<{ dict: string; stream?: Uint8Array } | null> = [];
  private images = new Map<string, { name: string; id: number }>();
  private pages: string[][] = [];
  private enc = new TextEncoder();
  footer = '';

  addPage() {
    this.pages.push([]);
  }
  op(s: string) {
    this.pages[this.pages.length - 1].push(s);
  }
  private alloc(): number {
    this.objects.push(null);
    return this.objects.length;
  }
  image(key: string, canvas: HTMLCanvasElement): string {
    const hit = this.images.get(key);
    if (hit) return hit.name;
    const bin = atob(canvas.toDataURL('image/jpeg', 0.92).split(',')[1] ?? '');
    const id = this.alloc();
    this.objects[id - 1] = {
      dict: `/Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,
      stream: Uint8Array.from(bin, (c) => c.charCodeAt(0)),
    };
    const name = `Im${this.images.size + 1}`;
    this.images.set(key, { name, id });
    return name;
  }
  /** Draws with a top-left origin; y is the text baseline. */
  text(t: string, x: number, y: number, size: number, font: Font, color: string, align: 'l' | 'c' | 'r' = 'l', bg = '#ffffff') {
    const s = clean(t);
    if (!s.trim()) return;
    const w = textWidth(s, size, font);
    const left = align === 'c' ? x - w / 2 : align === 'r' ? x - w : x;
    if (encodable(s)) {
      this.op(`BT ${rgb(color)} rg /F${font} ${f(size)} Tf ${f(left)} ${f(PAGE_H - y)} Td ${pdfString(s)} Tj ET`);
      return;
    }
    // Arabic, Greek, CJK...: the browser shapes the line and it is placed as a sharp image
    const k = 6;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * k));
    c.height = Math.max(1, Math.ceil(size * 1.5 * k));
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(k, k);
    ctx.font = cssFont(size, font);
    ctx.fillStyle = color;
    ctx.fillText(s, 0, size * 1.1);
    const name = this.image(`t|${s}|${size}|${font}|${color}|${bg}`, c);
    this.op(`q ${f(w)} 0 0 ${f(size * 1.5)} ${f(left)} ${f(PAGE_H - y - size * 0.4)} cm /${name} Do Q`);
  }
  roundRect(x: number, y: number, w: number, h: number, r: number, fill: string | null, stroke: string | null, lw = 1, dash = '') {
    const X = x;
    const Y = PAGE_H - y - h;
    const k = r * 0.4477;
    const p = `${f(X + r)} ${f(Y)} m ${f(X + w - r)} ${f(Y)} l ${f(X + w - k)} ${f(Y)} ${f(X + w)} ${f(Y + k)} ${f(X + w)} ${f(Y + r)} c ${f(X + w)} ${f(Y + h - r)} l ${f(X + w)} ${f(Y + h - k)} ${f(X + w - k)} ${f(Y + h)} ${f(X + w - r)} ${f(Y + h)} c ${f(X + r)} ${f(Y + h)} l ${f(X + k)} ${f(Y + h)} ${f(X)} ${f(Y + h - k)} ${f(X)} ${f(Y + h - r)} c ${f(X)} ${f(Y + r)} l ${f(X)} ${f(Y + k)} ${f(X + k)} ${f(Y)} ${f(X + r)} ${f(Y)} c h`;
    this.op(`q ${fill ? rgb(fill) + ' rg ' : ''}${stroke ? `${rgb(stroke)} RG ${f(lw)} w [${dash}] 0 d ` : ''}${p} ${fill && stroke ? 'B' : fill ? 'f' : 'S'} Q`);
  }
  build(info: { title: string; author: string; subject: string }): Uint8Array {
    const pagesId = this.alloc();
    const fonts = (['Helvetica', 'Helvetica-Bold', 'Courier'] as const).map((base) => {
      const id = this.alloc();
      this.objects[id - 1] = { dict: `/Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding` };
      return id;
    });
    const kids: number[] = [];
    const total = this.pages.length;
    // Footers first: they may register image objects
    const footers = this.pages.map((_, i) => `Page ${i + 1} of ${total}`);
    const saved = this.pages;
    saved.forEach((ops, i) => {
      this.pages = [...saved.slice(0, i), ops];
      this.op(`q 0.796 0.835 0.882 RG 0.6 w ${MARGIN} 26 m ${PAGE_W - MARGIN} 26 l S Q`);
      this.text(this.footer, MARGIN, PAGE_H - 14, 7.5, 'R', '#64748b');
      this.text(footers[i], PAGE_W - MARGIN, PAGE_H - 14, 7.5, 'R', '#64748b', 'r');
    });
    this.pages = saved;
    const xobj = [...this.images.values()].map((i) => `/${i.name} ${i.id} 0 R`).join(' ');
    const res = `<< /Font << /FR ${fonts[0]} 0 R /FB ${fonts[1]} 0 R /FM ${fonts[2]} 0 R >> /XObject << ${xobj} >> >>`;
    for (const ops of this.pages) {
      const contentId = this.alloc();
      this.objects[contentId - 1] = { dict: '', stream: this.enc.encode(ops.join('\n')) };
      const pageId = this.alloc();
      this.objects[pageId - 1] = { dict: `/Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources ${res} /Contents ${contentId} 0 R` };
      kids.push(pageId);
    }
    this.objects[pagesId - 1] = { dict: `/Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length}` };
    const catId = this.alloc();
    this.objects[catId - 1] = { dict: `/Type /Catalog /Pages ${pagesId} 0 R /ViewerPreferences << /DisplayDocTitle true >>` };
    const infoId = this.alloc();
    this.objects[infoId - 1] = { dict: `/Title ${pdfHex(info.title)} /Author ${pdfHex(info.author)} /Subject ${pdfHex(info.subject)} /Creator (NetArch Studio Pro)` };

    const chunks: Uint8Array[] = [];
    let cursor = 0;
    const push = (b: Uint8Array | string) => {
      const bytes = typeof b === 'string' ? this.enc.encode(b) : b;
      chunks.push(bytes);
      cursor += bytes.length;
    };
    push('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
    const offsets: number[] = [];
    this.objects.forEach((o, i) => {
      offsets.push(cursor);
      push(`${i + 1} 0 obj\n<< ${o!.dict}${o!.stream ? ` /Length ${o!.stream.length}` : ''} >>\n`);
      if (o!.stream) {
        push('stream\n');
        push(o!.stream);
        push('\nendstream\n');
      }
      push('endobj\n');
    });
    const xref = cursor;
    push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length + 1} /Root ${catId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(cursor);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return out;
  }
}

export type IconRenderer = (n: NetworkNode, background: string | null) => Promise<{ key: string; canvas: HTMLCanvasElement }>;

async function drawDiagram(doc: PdfDoc, graph: CanvasGraph, state: ProjectState, mode: ViewMode, icon: IconRenderer) {
  doc.addPage();
  doc.text(state.metadata.title, MARGIN, 34, 15, 'B', '#0f172a');
  doc.text(`${mode === 'HLD' ? 'High-Level Design (HLD)' : 'Low-Level Design (LLD)'} · ${graph.name}`, MARGIN, 49, 9, 'R', '#475569');
  const sc = buildScene(graph, mode);
  const availW = PAGE_W - MARGIN * 2;
  const availH = PAGE_H - 58 - 36;
  const s = Math.min(availW / sc.width, availH / sc.height, 1);
  const ox = MARGIN + (availW - sc.width * s) / 2;
  const oy = 58 + (availH - sc.height * s) / 2;
  const X = (x: number) => ox + (x - sc.minX) * s;
  const Y = (y: number) => oy + (y - sc.minY) * s;
  const P = (x: number, y: number) => `${f(X(x))} ${f(PAGE_H - Y(y))}`;
  // Tags name what each drawn shape is, using only what the page shows, so the PDF imports back exactly
  const tag = (props: Record<string, string | number>) =>
    doc.op(`/NetArch << ${Object.entries(props).map(([k, v]) => `/${k} ${typeof v === 'number' ? v : pdfHex(v)}`).join(' ')} >> BDC`);

  for (const c of graph.containers) {
    const color = /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#38bdf8';
    tag({ K: 'zone', Id: c.id, Name: c.label, Type: c.containerType, Color: color });
    const bg = mix(color, 0.07);
    doc.roundRect(X(c.x), Y(c.y), c.width * s, c.height * s, 10 * s, bg, color, 1.4 * s, `${f(6 * s)} ${f(4 * s)}`);
    doc.text(c.label, X(c.x + 12), Y(c.y + 20), 12 * s, 'B', mixDark(color), 'l', bg);
    doc.op('EMC');
  }
  for (const l of sc.links) {
    const k = l.link;
    tag({ K: 'link', Src: k.sourceId, Dst: k.targetId, SPort: k.sourcePort, TPort: k.targetPort, Name: k.interfaceName, Plane: k.plane, Routing: k.routing, Arrow: k.arrow, Dashed: k.dashed ? 1 : 0, ...(mode === 'LLD' ? { Cap: k.capacity, Mtu: k.mtu } : {}) });
    const d = l.dash.split(' ').filter(Boolean).map((v) => f(Number(v) * s)).join(' ');
    doc.op(`q ${rgb(l.color)} RG ${f(l.width * s * 0.8)} w 1 J [${d}] 0 d ${pathOps(l.pathD, P)} S Q`);
    const ends = arrowEnds(l);
    for (const tri of [ends.start, ends.end]) {
      if (tri.length) doc.op(`q ${rgb(l.color)} rg ${tri.map((p, i) => `${P(p.x, p.y)} ${i ? 'l' : 'm'}`).join(' ')} h f Q`);
    }
    doc.op('EMC');
  }
  for (const n of graph.nodes) {
    tag({ K: 'node', Id: n.id, Name: n.name, Type: n.type, Dep: n.deployment, ...(mode === 'LLD' ? { Ip: n.ipConfig.mgmtIp } : {}) });
    doc.roundRect(X(n.x), Y(n.y), n.width * s, n.height * s, 9 * s, '#f8fafc', '#cbd5e1', 1.2 * s);
    const ic = await icon(n, '#f8fafc');
    const name = doc.image(ic.key, ic.canvas);
    doc.op(`q ${f(54 * s)} 0 0 ${f(54 * s)} ${P(n.x + n.width / 2 - 27, n.y + 56)} cm /${name} Do Q`);
    const fs = Math.min(10.5, (10.5 * (n.width - 6)) / Math.max(1, textWidth(clean(n.name), 10.5, 'B')));
    doc.text(n.name, X(n.x + n.width / 2), Y(n.y + n.height - 17), fs * s, 'B', '#0f172a', 'c', '#f8fafc');
    doc.text(sc.subLine(n), X(n.x + n.width / 2), Y(n.y + n.height - 6), 8.5 * s, 'R', '#475569', 'c', '#f8fafc');
    doc.op('EMC');
  }
  for (const { label: L, color } of sc.links) {
    doc.op('/NetArchLabel BMC');
    doc.roundRect(X(L.x - L.w / 2), Y(L.y - L.h / 2), L.w * s, L.h * s, 3 * s, '#ffffff', mix(color, 0.6), 0.7 * s);
    L.lines.forEach((t, i) => doc.text(t, X(L.x), Y(L.y - L.h / 2 + 2.5 + 10 * i + 7.6), LABEL_FONT * s, i ? 'R' : 'B', '#0f172a', 'c'));
    doc.op('EMC');
  }
  for (const a of graph.annotations) {
    tag({ K: 'note', Name: a.text, X: a.x - sc.minX, Y: a.y - sc.minY, Size: a.fontSize });
    a.text.split('\n').forEach((t, i) => doc.text(t, X(a.x), Y(a.y + i * a.fontSize * 1.3), a.fontSize * s, 'R', '#334155'));
    doc.op('EMC');
  }
}

/** Zone titles need more contrast on white than the raw accent colour gives. */
function mixDark(hex: string): string {
  return '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.68).toString(16).padStart(2, '0')).join('');
}

function pathOps(d: string, P: (x: number, y: number) => string): string {
  const t = d.match(/[MLQC]|-?[\d.]+(?:e-?\d+)?/g) ?? [];
  const out: string[] = [];
  let i = 0;
  let cx = 0;
  let cy = 0;
  const n = () => Number(t[i++]);
  while (i < t.length) {
    const c = t[i++];
    if (c === 'M' || c === 'L') {
      cx = n();
      cy = n();
      out.push(`${P(cx, cy)} ${c === 'M' ? 'm' : 'l'}`);
    } else if (c === 'Q') {
      const [qx, qy, x, y] = [n(), n(), n(), n()];
      out.push(`${P(cx + ((qx - cx) * 2) / 3, cy + ((qy - cy) * 2) / 3)} ${P(x + ((qx - x) * 2) / 3, y + ((qy - y) * 2) / 3)} ${P(x, y)} c`);
      cx = x;
      cy = y;
    } else if (c === 'C') {
      const v = [n(), n(), n(), n(), n(), n()];
      out.push(`${P(v[0], v[1])} ${P(v[2], v[3])} ${P(v[4], v[5])} c`);
      cx = v[4];
      cy = v[5];
    }
  }
  return out.join(' ');
}

function drawTable(doc: PdfDoc, title: string, state: ProjectState, cols: Array<{ h: string; w: number }>, rows: string[][]) {
  const size = 7.8;
  const lh = 9.6;
  const total = cols.reduce((a, c) => a + c.w, 0);
  const W = PAGE_W - MARGIN * 2;
  const widths = cols.map((c) => (c.w / total) * W);
  let y = 0;
  const header = (cont: boolean) => {
    doc.addPage();
    doc.text(state.metadata.title, MARGIN, 34, 15, 'B', '#0f172a');
    doc.text(title + (cont ? ' (continued)' : ''), MARGIN, 49, 9, 'R', '#475569');
    doc.roundRect(MARGIN, 60, W, 16, 0.01, '#0f172a', null);
    let x = MARGIN;
    cols.forEach((c, i) => {
      doc.text(c.h, x + 4, 71, size, 'B', '#ffffff', 'l', '#0f172a');
      x += widths[i];
    });
    y = 76;
  };
  header(false);
  rows.forEach((r, ri) => {
    const cells = r.map((v, i) => wrap(v, size, 'R', widths[i] - 8));
    const h = Math.max(...cells.map((c) => c.length)) * lh + 5;
    if (y + h > PAGE_H - 34) header(true);
    const bg = ri % 2 ? '#f1f5f9' : '#ffffff';
    doc.roundRect(MARGIN, y, W, h, 0.01, bg, null);
    let x = MARGIN;
    cells.forEach((lines, i) => {
      lines.forEach((t, li) => doc.text(t, x + 4, y + 9.4 + li * lh, size, i === 0 ? 'B' : 'R', '#0f172a', 'l', bg));
      x += widths[i];
    });
    y += h;
  });
}

export const INVENTORY_COLUMNS: Array<{ h: string; w: number; v: (n: NetworkNode) => string }> = [
  { h: 'Hostname', w: 17, v: (n) => n.name },
  { h: 'Type', w: 12, v: (n) => n.type },
  { h: 'Standard', w: 21, v: (n) => n.standardRef },
  { h: 'Deploy', w: 7, v: (n) => n.deployment },
  { h: 'Mgmt IP', w: 14, v: (n) => n.ipConfig.mgmtIp || '-' },
  { h: 'Loopback', w: 14, v: (n) => n.ipConfig.loopbackIp || '-' },
  { h: 'VRF', w: 14, v: (n) => n.ipConfig.vrf || '-' },
  { h: 'Redundancy', w: 10, v: (n) => n.specs.redundancy },
];
export const LINK_COLUMNS: Array<{ h: string; w: number; v: (l: NetworkLink, name: (id: string) => string) => string }> = [
  { h: 'Source', w: 16, v: (l, name) => name(l.sourceId) },
  { h: 'Interface', w: 15, v: (l) => l.interfaceName },
  { h: 'Target', w: 16, v: (l, name) => name(l.targetId) },
  { h: 'Plane', w: 9, v: (l) => l.plane },
  { h: 'Protocol', w: 17, v: (l) => l.protocol },
  { h: 'Capacity', w: 11, v: (l) => l.capacity },
  { h: 'MTU', w: 7, v: (l) => String(l.mtu) },
  { h: 'Latency ms', w: 9, v: (l) => String(l.latencyMs) },
  { h: 'VLAN', w: 7, v: (l) => l.vlanId || '-' },
];

export async function buildPdf(graph: CanvasGraph, state: ProjectState, findings: ValidationFinding[], icon: IconRenderer): Promise<Uint8Array> {
  const doc = new PdfDoc();
  const m = state.metadata;
  doc.footer = [m.customer, m.author, `Rev ${m.revision}`, m.date, m.confidentiality].filter(Boolean).join('  |  ');
  await drawDiagram(doc, graph, state, 'HLD', icon);
  await drawDiagram(doc, graph, state, 'LLD', icon);
  const names = new Map(graph.nodes.map((n) => [n.id, n.name]));
  const cost = graph.nodes.reduce((a, n) => a + (n.specs.unitCostUsd || 0), 0);
  const count = (sev: string) => findings.filter((x) => x.severity === sev).length;
  drawTable(doc, `IP plan and element inventory · ${graph.nodes.length} nodes · BOM estimate $${cost.toLocaleString('en-US')}`, state, INVENTORY_COLUMNS, graph.nodes.map((n) => INVENTORY_COLUMNS.map((c) => c.v(n))));
  drawTable(doc, `Interface and link matrix · ${graph.links.length} links`, state, LINK_COLUMNS, graph.links.map((l) => LINK_COLUMNS.map((c) => c.v(l, (id) => names.get(id) ?? '-'))));
  drawTable(
    doc,
    `Standards audit · ${count('error')} errors, ${count('warning')} warnings, ${count('info')} info`,
    state,
    [{ h: 'Severity', w: 9 }, { h: 'Body', w: 10 }, { h: 'Reference', w: 22 }, { h: 'Finding', w: 70 }],
    findings.length
      ? findings.map((x) => [x.severity.toUpperCase(), x.sdo, x.specRef, x.message])
      : [['PASS', 'All', '-', 'No findings from the built-in 3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, Cloud-RAN, vRAN, AnyRAN and MEF rules.']]
  );
  return doc.build({ title: m.title, author: m.author, subject: m.subtitle });
}
