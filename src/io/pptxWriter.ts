import { CanvasGraph, ProjectState, ValidationFinding, ViewMode } from '../types/network';
import { isBent } from '../engine/router';
import { buildScene, LABEL_FONT, noteColor, SceneLink } from './scene';
import { IconRenderer } from './pdfWriter';
import { reportTables } from './tables';
import { writeZip, ZipEntryInput } from './zipUtils';

const SLIDE_W = 12192000;
const SLIDE_H = 6858000;
const LEFT = 360000;
const WIDTH = SLIDE_W - LEFT * 2;
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CT = 'application/vnd.openxmlformats-officedocument.presentationml';

export function escXml(s: unknown): string {
  return String(s ?? '')
    // Characters XML 1.0 forbids would make PowerPoint reject the whole file
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
const hex = (c: string, fallback = '38BDF8') => (/^#[0-9a-f]{6}$/i.test(c) ? c.slice(1).toUpperCase() : fallback);
const E = (n: number) => Math.round(n);
const rtl = (t: string) => /[\u0590-\u08ff\ufb1d-\ufefc]/.test(t);

interface Run {
  t: string;
  pt: number;
  bold?: boolean;
  color: string;
}
function para(r: Run, align: 'l' | 'ctr' | 'r' = 'l'): string {
  const sz = Math.max(100, Math.round(r.pt * 100));
  return `<a:p><a:pPr algn="${align}"${rtl(r.t) && align === 'l' ? ' rtl="0"' : ''}/>${r.t ? `<a:r><a:rPr lang="${rtl(r.t) ? 'ar-AE' : 'en-US'}" sz="${sz}" b="${r.bold ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${r.color}"/></a:solidFill></a:rPr><a:t>${escXml(r.t)}</a:t></a:r>` : `<a:endParaRPr lang="en-US" sz="${sz}"/>`}</a:p>`;
}
interface ShapeOpts {
  id: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  geom?: 'rect' | 'roundRect';
  adj?: number;
  fill?: string;
  fillAlpha?: number;
  line?: string;
  lineW?: number;
  dash?: string;
  runs: Run[];
  align?: 'l' | 'ctr' | 'r';
  anchor?: 't' | 'ctr' | 'b';
  inset?: number;
  textBox?: boolean;
  wrap?: boolean;
  hint?: object;
}
function shape(o: ShapeOpts): string {
  const ins = E(o.inset ?? 91440);
  return `<p:sp><p:nvSpPr><p:cNvPr id="${o.id}" name="${escXml(o.name)}"${o.hint ? ` descr="${escXml('NetArch:' + JSON.stringify(o.hint))}"` : ''}/><p:cNvSpPr${o.textBox ? ' txBox="1"' : ''}/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${E(o.x)}" y="${E(o.y)}"/><a:ext cx="${E(Math.max(1, o.w))}" cy="${E(Math.max(1, o.h))}"/></a:xfrm><a:prstGeom prst="${o.geom ?? 'rect'}"><a:avLst>${o.adj !== undefined ? `<a:gd name="adj" fmla="val ${E(o.adj)}"/>` : ''}</a:avLst></a:prstGeom>${o.fill ? `<a:solidFill><a:srgbClr val="${o.fill}">${o.fillAlpha !== undefined ? `<a:alpha val="${o.fillAlpha}"/>` : ''}</a:srgbClr></a:solidFill>` : '<a:noFill/>'}${o.line ? `<a:ln w="${E(o.lineW ?? 12700)}"><a:solidFill><a:srgbClr val="${o.line}"/></a:solidFill>${o.dash ? `<a:prstDash val="${o.dash}"/>` : ''}</a:ln>` : '<a:ln><a:noFill/></a:ln>'}</p:spPr><p:txBody><a:bodyPr wrap="${o.wrap === false ? 'none' : 'square'}" lIns="${ins}" tIns="${E(ins / 2)}" rIns="${ins}" bIns="${E(ins / 2)}" anchor="${o.anchor ?? 't'}"><a:noAutofit/></a:bodyPr><a:lstStyle/>${o.runs.map((r) => para(r, o.align)).join('') || para({ t: '', pt: 10, color: '000000' })}</p:txBody></p:sp>`;
}

const SITE: Record<string, number> = { N: 0, W: 1, S: 2, E: 3 };

/** A real PowerPoint connector, glued to both nodes, that follows the same corners as the canvas. */
function connector(l: SceneLink, id: number, srcId: number, dstId: number, X: (n: number) => number, Y: (n: number) => number, s: number): string {
  const a = { x: X(l.points[0].x), y: Y(l.points[0].y) };
  const b = { x: X(l.points[l.points.length - 1].x), y: Y(l.points[l.points.length - 1].y) };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const vert = (p: string) => p === 'N' || p === 'S';
  const k = l.link;
  const bus = k.routing === 'sba-bus';
  const sv = bus || vert(k.sourcePort);
  const tv = bus || vert(k.targetPort);
  const eps = 6 * s;
  let prst = 'straightConnector1';
  let adj: number[] = [];
  let rot = false;
  let flat = false;
  // Along = distance covered in the direction the line leaves the source
  const along = sv ? dy : dx;
  const across = sv ? dx : dy;
  if (k.routing !== 'straight' && Math.abs(across) > eps) {
    const base = k.routing === 'bezier' ? 'curvedConnector' : 'bentConnector';
    if (sv !== tv) {
      prst = `${base}2`;
      rot = sv;
    } else {
      prst = `${base}3`;
      rot = sv;
      const mid = bus ? Y(l.points[1].y) - a.y : k.routing === 'bezier' ? along / 2 : sv ? Y(l.points[2].y) - a.y : X(l.points[2].x) - a.x;
      // Both ends level: PowerPoint keeps a 1 px run and a large adjustment, as it does for its own U-shaped connectors
      flat = Math.abs(along) < 12700;
      adj = [Math.round((mid / (flat ? 12700 : along)) * 100000)];
    }
  }
  // A line the user dragged has more corners. PowerPoint has connectors with two and three adjustable corners for them
  const p = l.points.map((q) => ({ x: X(q.x), y: Y(q.y) }));
  const stairs = k.routing === 'orthogonal' && isBent(k) && (sv !== tv || (sv ? k.bendX : k.bendY) !== undefined);
  const least = (v: number) => (Math.abs(v) < 12700 ? (v < 0 ? -12700 : 12700) : v);
  if (stairs) {
    prst = sv !== tv ? 'bentConnector4' : 'bentConnector5';
    rot = sv;
    flat = false;
    const alongAt = (q: { x: number; y: number }) => Math.round(((sv ? q.y - a.y : q.x - a.x) / least(along)) * 100000);
    const acrossAt = (q: { x: number; y: number }) => Math.round(((sv ? q.x - a.x : q.y - a.y) / least(across)) * 100000);
    adj = [alongAt(p[1]), acrossAt(p[2]), ...(sv !== tv ? [] : [alongAt(p[3])])];
  }
  let w = Math.abs(dx);
  let h = Math.abs(dy);
  let flipH = dx < 0;
  let flipV = dy < 0;
  if (rot) {
    // Local x runs down the slide after the 90 degree turn, local y runs to the left
    [w, h] = [h, w];
    flipH = dy < 0;
    flipV = dx > 0;
  }
  if (flat) w = 12700;
  if (stairs) [w, h] = [Math.max(w, 12700), Math.max(h, 12700)];
  // No preset bends a straight or curved line through a free point, so that one is drawn as it is
  const free = isBent(k) && (k.routing === 'straight' || k.routing === 'bezier');
  let geometry = `<a:prstGeom prst="${prst}"><a:avLst>${adj.map((v, i) => `<a:gd name="adj${i + 1}" fmla="val ${v}"/>`).join('')}</a:avLst></a:prstGeom>`;
  if (free) {
    [w, h] = [Math.max(Math.abs(dx), 12700), Math.max(Math.abs(dy), 12700)];
    [rot, flipH, flipV] = [false, false, false];
    const [ox, oy] = [(a.x + b.x) / 2 - w / 2, (a.y + b.y) / 2 - h / 2];
    const pt = (x: number, y: number) => `<a:pt x="${E(x - ox)}" y="${E(y - oy)}"/>`;
    const curve = l.pathD.match(/C ([-\d.e]+) ([-\d.e]+), ([-\d.e]+) ([-\d.e]+)/)?.slice(1).map(Number);
    const rest = curve ? `<a:cubicBezTo>${pt(X(curve[0]), Y(curve[1]))}${pt(X(curve[2]), Y(curve[3]))}${pt(b.x, b.y)}</a:cubicBezTo>` : p.slice(1).map((q) => `<a:lnTo>${pt(q.x, q.y)}</a:lnTo>`).join('');
    geometry = `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${E(w)}" h="${E(h)}" fill="none"><a:moveTo>${pt(a.x, a.y)}</a:moveTo>${rest}</a:path></a:pathLst></a:custGeom>`;
  }
  // Glue would make other programs draw their own route instead of the free one
  const glue = free ? '' : `<a:stCxn id="${srcId}" idx="${SITE[k.sourcePort] ?? 3}"/><a:endCxn id="${dstId}" idx="${SITE[k.targetPort] ?? 1}"/>`;
  const cx = (a.x + b.x) / 2;
  const cy = (a.y + b.y) / 2;
  const attrs = `${rot ? ' rot="5400000"' : ''}${flipH ? ' flipH="1"' : ''}${flipV ? ' flipV="1"' : ''}`;
  const hint = { k: 'link', name: k.interfaceName, plane: k.plane, protocol: k.protocol, capacity: k.capacity, mtu: k.mtu, latencyMs: k.latencyMs, vlanId: k.vlanId, sourcePort: k.sourcePort, targetPort: k.targetPort, routing: k.routing, bendX: k.bendX, bendY: k.bendY, arrow: k.arrow, dashed: k.dashed };
  return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="${escXml(`Link ${k.interfaceName}`)}" descr="${escXml('NetArch:' + JSON.stringify(hint))}"/><p:cNvCxnSpPr>${glue}</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm${attrs}><a:off x="${E(cx - w / 2)}" y="${E(cy - h / 2)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm>${geometry}<a:ln w="${E(Math.max(6350, l.width * s * 0.8))}"><a:solidFill><a:srgbClr val="${hex(l.color)}"/></a:solidFill>${l.dash ? '<a:prstDash val="dash"/>' : ''}<a:round/>${k.arrow === 'both' ? '<a:headEnd type="triangle" w="sm" len="sm"/>' : ''}${k.arrow !== 'none' ? '<a:tailEnd type="triangle" w="sm" len="sm"/>' : ''}</a:ln></p:spPr></p:cxnSp>`;
}

class Deck {
  slides: Array<{ xml: string; images: string[] }> = [];
  media = new Map<string, { file: string; data: Uint8Array }>();

  slide(body: string, images: string[] = [], bg?: string) {
    this.slides.push({
      images,
      xml: `${HEAD}<p:sld ${NS}><p:cSld>${bg ? `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>` : ''}<p:spTree>${GROUP_ROOT}${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`,
    });
  }
}
const GROUP_ROOT = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

function titleShape(text: string): string {
  return `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="${rtl(text) ? 'ar-AE' : 'en-US'}" dirty="0"/><a:t>${escXml(text)}</a:t></a:r></a:p></p:txBody></p:sp>`;
}

export async function buildPptx(graph: CanvasGraph, state: ProjectState, findings: ValidationFinding[], icon: IconRenderer): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const deck = new Deck();
  const m = state.metadata;
  const cost = graph.nodes.reduce((a, n) => a + (n.specs.unitCostUsd || 0), 0);
  const count = (sev: string) => findings.filter((x) => x.severity === sev).length;
  const foot = [m.projectCode, m.customer, `Rev ${m.revision}`, m.date, m.confidentiality].filter(Boolean).join('  |  ');
  const footer = (id: number) =>
    shape({ id, name: 'Document footer', x: LEFT, y: 6530000, w: WIDTH - 900000, h: 230000, runs: [{ t: foot, pt: 9, color: '64748B' }], inset: 0, textBox: true, hint: { k: 'skip' } }) +
    `<p:sp><p:nvSpPr><p:cNvPr id="${id + 1}" name="Slide Number"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldNum" sz="quarter" idx="12"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-US"/><a:t>${deck.slides.length + 1}</a:t></a:fld><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>`;

  // Cover
  const cover = (id: number, y: number, h: number, t: string, pt: number, bold: boolean, color: string) =>
    shape({ id, name: `Cover ${id}`, x: 720000, y, w: 10750000, h, runs: [{ t, pt, bold, color }], textBox: true, hint: { k: 'skip' } });
  deck.slide(
    titleShape(m.title).replace('<p:spPr/>', '<p:spPr><a:xfrm><a:off x="720000" y="1300000"/><a:ext cx="10750000" cy="1050000"/></a:xfrm></p:spPr>').replace('<a:bodyPr/>', '<a:bodyPr anchor="b"><a:normAutofit/></a:bodyPr>').replace(/<a:rPr (lang="[^"]+") dirty="0"\/>/, '<a:rPr $1 sz="3600" b="1" dirty="0"><a:solidFill><a:srgbClr val="F1F5F9"/></a:solidFill></a:rPr>') +
      cover(3, 2400000, 480000, [m.projectCode, m.subtitle, graph.name].filter(Boolean).join(' · '), 18, false, '38BDF8') +
      cover(4, 3400000, 420000, `Customer: ${m.customer}   |   Author: ${m.author}   |   Rev: ${m.revision}   |   Date: ${m.date}   |   ${m.confidentiality}`, 13, false, 'CBD5E1') +
      cover(5, 4150000, 420000, `Elements: ${graph.nodes.length}   |   Links: ${graph.links.length}   |   BOM estimate: $${cost.toLocaleString('en-US')}   |   Standards: ${count('error')} errors, ${count('warning')} warnings`, 14, true, count('error') ? 'F87171' : '34D399') +
      cover(6, 5900000, 360000, 'Generated offline by NetArch Studio Pro', 11, false, '94A3B8'),
    [],
    '0B111C'
  );

  // Native, editable HLD and LLD diagrams
  for (const mode of ['HLD', 'LLD'] as ViewMode[]) {
    const sc = buildScene(graph, mode);
    const top = 720000;
    const availH = 6480000 - top;
    const s = Math.min(WIDTH / sc.width, availH / sc.height, 12700);
    const ox = LEFT + (WIDTH - sc.width * s) / 2;
    const oy = top + (availH - sc.height * s) / 2;
    const X = (x: number) => ox + (x - sc.minX) * s;
    const Y = (y: number) => oy + (y - sc.minY) * s;
    const pt = (px: number) => (px * s) / 12700;
    let id = 10;
    let body = titleShape(`${m.title} · ${mode}`);
    const images: string[] = [];
    for (const c of graph.containers) {
      const col = hex(c.color);
      body += shape({ id: id++, name: c.label || 'Zone', x: X(c.x), y: Y(c.y), w: c.width * s, h: c.height * s, geom: 'roundRect', adj: (10 / Math.min(c.width, c.height)) * 100000, fill: col, fillAlpha: 8000, line: col, lineW: 1.4 * s, dash: 'dash', inset: 8 * s, runs: [{ t: c.label, pt: pt(12), bold: true, color: darken(col) }], hint: { k: 'zone', type: c.containerType, color: c.color } });
    }
    const nodeIds = new Map(graph.nodes.map((n) => [n.id, id++]));
    // Connectors go under the nodes, labels over everything
    for (const l of sc.links) body += connector(l, id++, nodeIds.get(l.src.id)!, nodeIds.get(l.dst.id)!, X, Y, s);
    for (const n of graph.nodes) {
      const ic = await icon(n, null);
      if (!deck.media.has(ic.key)) {
        const bin = atob(ic.canvas.toDataURL('image/png').split(',')[1] ?? '');
        deck.media.set(ic.key, { file: `icon${deck.media.size + 1}.png`, data: Uint8Array.from(bin, (ch) => ch.charCodeAt(0)) });
      }
      const file = deck.media.get(ic.key)!.file;
      if (!images.includes(file)) images.push(file);
      const [x, y, w, h] = [X(n.x), Y(n.y), n.width * s, n.height * s].map(E);
      const sub = sc.subLine(n);
      const side = 50 * s;
      const namePt = pt(Math.min(10.5, (n.width - 6) / Math.max(1, n.name.length * 0.56)));
      const groupId = id++;
      body += `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${groupId}" name="${escXml(n.name)} group"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/><a:chOff x="${x}" y="${y}"/><a:chExt cx="${w}" cy="${h}"/></a:xfrm></p:grpSpPr>`;
      body += shape({ id: nodeIds.get(n.id)!, name: n.name || n.type, x, y, w, h, geom: 'roundRect', adj: 10000, fill: 'F8FAFC', line: 'CBD5E1', lineW: 1.2 * s, inset: 3 * s, align: 'ctr', anchor: 'b', runs: [{ t: n.name, pt: namePt, bold: true, color: '0F172A' }, ...(sub ? [{ t: sub, pt: pt(8.2), color: '475569' }] : [])], hint: { k: 'node', type: n.type, deployment: n.deployment } });
      body += `<p:pic><p:nvPicPr><p:cNvPr id="${id++}" name="${escXml(n.type)} icon" descr="${escXml(n.type)} icon"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdImg${images.indexOf(file) + 1}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${E(x + w / 2 - side / 2)}" y="${E(y + 3 * s)}"/><a:ext cx="${E(side)}" cy="${E(side)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:grpSp>`;
    }
    for (const { label: L, color } of sc.links) {
      body += shape({ id: id++, name: `Label ${L.lines[0]}`, x: X(L.x - L.w / 2), y: Y(L.y - L.h / 2), w: L.w * s, h: L.h * s, geom: 'roundRect', adj: 12000, fill: 'FFFFFF', line: hex(color), lineW: 0.6 * s, inset: 0, align: 'ctr', anchor: 'ctr', wrap: false, runs: L.lines.map((t, i) => ({ t, pt: pt(LABEL_FONT - 0.6), bold: i === 0, color: '0F172A' })), hint: { k: 'label' } });
    }
    for (const a of graph.annotations) {
      const lines = a.text.split('\n');
      body += shape({ id: id++, name: 'Note', x: X(a.x), y: Y(a.y - a.fontSize), w: Math.max(...lines.map((t) => t.length)) * a.fontSize * 0.6 * s, h: lines.length * a.fontSize * 1.4 * s, inset: 0, textBox: true, wrap: false, runs: lines.map((t) => ({ t, pt: pt(a.fontSize), color: (noteColor(a) ?? '#334155').slice(1) })), hint: { k: 'note', size: a.fontSize, color: noteColor(a) } });
    }
    deck.slide(body + footer(id), images);
  }

  // Native tables, as many slides as the data needs
  const table = (title: string, cols: Array<{ h: string; w: number }>, rows: string[][], charsPerLine: number) => {
    const total = cols.reduce((a, c) => a + c.w, 0);
    const widths = cols.map((c) => Math.floor((c.w / total) * WIDTH));
    const lineCount = (r: string[]) => Math.max(1, ...r.map((v, i) => Math.ceil(v.length / Math.max(4, (cols[i].w / total) * charsPerLine))));
    const pages: string[][][] = [[]];
    let used = 0;
    for (const r of rows) {
      const h = lineCount(r) * 150000 + 110000;
      if (used + h > 5250000 && pages[pages.length - 1].length) {
        pages.push([]);
        used = 0;
      }
      pages[pages.length - 1].push(r);
      used += h;
    }
    const cell = (t: string, hdr: boolean, first: boolean, alt: boolean) =>
      `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para({ t, pt: 10, bold: hdr || first, color: hdr ? 'FFFFFF' : '0F172A' })}</a:txBody><a:tcPr marL="72000" marR="72000" marT="36000" marB="36000" anchor="ctr">${['lnL', 'lnR', 'lnT'].map((n) => `<a:${n} w="0"><a:noFill/></a:${n}>`).join('')}<a:lnB w="6350"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill></a:lnB><a:solidFill><a:srgbClr val="${hdr ? '0F172A' : alt ? 'F1F5F9' : 'FFFFFF'}"/></a:solidFill></a:tcPr></a:tc>`;
    pages.forEach((page, pi) => {
      const heights = page.map((r) => lineCount(r) * 150000 + 110000);
      const trs = `<a:tr h="280000">${cols.map((c) => cell(c.h, true, false, false)).join('')}</a:tr>${page.map((r, ri) => `<a:tr h="${heights[ri]}">${r.map((v, i) => cell(v, false, i === 0, ri % 2 === 1)).join('')}</a:tr>`).join('')}`;
      const total_h = 280000 + heights.reduce((a, b) => a + b, 0);
      deck.slide(
        titleShape(pages.length > 1 ? `${title} (${pi + 1} of ${pages.length})` : title) +
          `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="3" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${LEFT}" y="800000"/><a:ext cx="${widths.reduce((a, b) => a + b, 0)}" cy="${total_h}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${widths.map((w) => `<a:gridCol w="${w}"/>`).join('')}</a:tblGrid>${trs}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>` +
          footer(4)
      );
    });
  };
  for (const t of reportTables(graph)) table(t.title, t.cols, t.rows, 165);
  table(
    `Standards audit: ${count('error')} errors, ${count('warning')} warnings`,
    [{ h: 'Severity', w: 10 }, { h: 'Body', w: 10 }, { h: 'Reference', w: 24 }, { h: 'Finding', w: 70 }],
    findings.length
      ? findings.map((x) => [x.severity.toUpperCase(), x.sdo, x.specRef, x.message])
      : [['PASS', 'All', '-', 'No findings from the built-in 3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, Cloud-RAN, vRAN, AnyRAN and MEF rules.']],
    165
  );

  return writeZip(packageParts(deck, m.title, m.author, enc));
}

function darken(h: string): string {
  return [0, 2, 4].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.68).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function packageParts(deck: Deck, title: string, author: string, enc: TextEncoder): ZipEntryInput[] {
  const n = deck.slides.length;
  const rels = (items: Array<[string, string, string]>) =>
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.startsWith('http') ? type : `${REL}/${type}`}" Target="${target}"/>`).join('')}</Relationships>`;
  const ln = (w: number) => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>`;
  const solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const fx = '<a:effectStyle><a:effectLst/></a:effectStyle>';
  const clr = (k: string, v: string) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`;
  const font = '<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface="Arial"/>';
  // PowerPoint needs at least three entries in every style list of a theme
  const theme = `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="NetArch"><a:themeElements><a:clrScheme name="NetArch">${clr('dk1', '0F172A')}${clr('lt1', 'FFFFFF')}${clr('dk2', '1E293B')}${clr('lt2', 'F1F5F9')}${clr('accent1', '0284C7')}${clr('accent2', '10B981')}${clr('accent3', 'A855F7')}${clr('accent4', 'F59E0B')}${clr('accent5', 'EC4899')}${clr('accent6', 'F97316')}${clr('hlink', '0284C7')}${clr('folHlink', '6366F1')}</a:clrScheme><a:fontScheme name="NetArch"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="NetArch"><a:fillStyleLst>${solid.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${ln(6350)}${ln(12700)}${ln(19050)}</a:lnStyleLst><a:effectStyleLst>${fx.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${solid.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const ph = (id: number, type: string, x: number, y: number, w: number, h: number, body: string, extra = '') =>
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${type} placeholder"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${extra}/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>${body}</p:sp>`;
  const placeholders =
    ph(2, 'title', LEFT, 200000, WIDTH, 440000, '<p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Title</a:t></a:r></a:p></p:txBody>') +
    ph(3, 'sldNum', SLIDE_W - LEFT - 800000, 6530000, 800000, 230000, '<p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"/><a:lstStyle><a:lvl1pPr algn="r"><a:defRPr sz="900"><a:solidFill><a:srgbClr val="64748B"/></a:solidFill></a:defRPr></a:lvl1pPr></a:lstStyle><a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-US"/><a:t>1</a:t></a:fld><a:endParaRPr lang="en-US"/></a:p></p:txBody>', ' sz="quarter" idx="12"');
  const levels = (sz: number, b: number, c: string) => Array.from({ length: 9 }, (_, i) => `<a:lvl${i + 1}pPr marL="0" indent="0" algn="l"><a:buNone/><a:defRPr sz="${sz}" b="${b}"><a:solidFill><a:schemeClr val="${c}"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl${i + 1}pPr>`).join('');
  const master = `${HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUP_ROOT}${placeholders}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${levels(2000, 1, 'tx1')}</p:titleStyle><p:bodyStyle>${levels(1400, 0, 'tx1')}</p:bodyStyle><p:otherStyle>${levels(1200, 0, 'tx1')}</p:otherStyle></p:txStyles></p:sldMaster>`;
  const layout = `${HEAD}<p:sldLayout ${NS} type="titleOnly" preserve="1"><p:cSld name="Title Only"><p:spTree>${GROUP_ROOT}${placeholders}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const pres = `${HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${deck.slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${SLIDE_W}" cy="${SLIDE_H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
  const over = (part: string, type: string) => `<Override PartName="${part}" ContentType="${type}"/>`;
  const types = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${over('/ppt/presentation.xml', `${CT}.presentation.main+xml`)}${over('/ppt/slideMasters/slideMaster1.xml', `${CT}.slideMaster+xml`)}${over('/ppt/slideLayouts/slideLayout1.xml', `${CT}.slideLayout+xml`)}${over('/ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml')}${over('/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml')}${over('/docProps/app.xml', 'application/vnd.openxmlformats-officedocument.extended-properties+xml')}${deck.slides.map((_, i) => over(`/ppt/slides/slide${i + 1}.xml`, `${CT}.slide+xml`)).join('')}</Types>`;
  const parts: Array<[string, string]> = [
    ['[Content_Types].xml', types],
    ['_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']])],
    ['docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escXml(title)}</dc:title><dc:creator>${escXml(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`],
    ['docProps/app.xml', `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>NetArch Studio Pro</Application><Slides>${n}</Slides></Properties>`],
    ['ppt/presentation.xml', pres],
    ['ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ...deck.slides.map((_, i): [string, string, string] => [`rId${i + 3}`, 'slide', `slides/slide${i + 1}.xml`])])],
    ['ppt/theme/theme1.xml', theme],
    ['ppt/slideMasters/slideMaster1.xml', master],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])],
    ['ppt/slideLayouts/slideLayout1.xml', layout],
    ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])],
  ];
  deck.slides.forEach((s, i) => {
    parts.push([`ppt/slides/slide${i + 1}.xml`, s.xml]);
    parts.push([`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...s.images.map((file, j): [string, string, string] => [`rIdImg${j + 1}`, 'image', `../media/${file}`])])]);
  });
  return [
    ...parts.map(([name, data]) => ({ name, data: enc.encode(data) })),
    ...[...deck.media.values()].map((v) => ({ name: `ppt/media/${v.file}`, data: v.data })),
  ];
}
