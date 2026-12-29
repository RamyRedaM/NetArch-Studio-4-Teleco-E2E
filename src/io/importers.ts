import { CanvasAnnotation, CanvasGraph, NetworkLink, NetworkNode, ProjectMetadata, ProjectState } from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { DEFAULT_CAPACITY } from '../engine/capacity';
import { autoLayout } from '../engine/layout';
import { inflate } from './inflate';
import { buildLinkFromImport, buildNodeFromImport, completeNode, completeZone, matchTelcoLabel, overlay } from './importModel';
import { PdfFile } from './pdfReader';
import { ShapeBox, ShapeLine, shapesToGraph, ShapeText } from './shapeGraph';
import { LINK_CSV, NODE_CSV } from './tables';
import { readZip } from './zipUtils';
import { assertSafeXml, safeHexColor, safeImageDataUrl, stripCsvFormulaGuard } from './security';

const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/;

/* ---------------------------------- PPTX ---------------------------------- */

export interface PptxSlideSummary {
  index: number;
  title: string;
  shapeCount: number;
  xmlPath: string;
}
export interface PptxInfo {
  files: Map<string, Uint8Array>;
  slides: PptxSlideSummary[];
  slideW: number;
  slideH: number;
}

const kids = (el: Element, ...names: string[]) => Array.from(el.children).filter((c) => names.includes(c.localName));
const kid = (el: Element | undefined, name: string): Element | undefined => (el ? kids(el, name)[0] : undefined);
const deep = (el: Element | Document, name: string) => Array.from(el.getElementsByTagNameNS('*', name));
const attr = (el: Element | undefined, n: string, d = 0) => {
  const v = Number(el?.getAttribute(n) ?? d);
  return Number.isFinite(v) ? v : d;
};
function parseXml(text: string, what: string): Document {
  assertSafeXml(text, what);
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error(`${what} contains invalid XML.`);
  return doc;
}

/** Paragraphs of a shape. Runs join without spaces: PowerPoint splits one word into several runs. */
function shapeText(sp: Element): string[] {
  const body = kid(sp, 'txBody');
  if (!body) return [];
  return kids(body, 'p')
    .flatMap((p) =>
      kids(p, 'r', 'br', 'fld')
        .map((r) => (r.localName === 'br' ? '\n' : kid(r, 't')?.textContent ?? ''))
        .join('')
        .split(/[\n\v]/)
    )
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}
const phType = (sp: Element) => {
  const ph = kid(kid(kid(sp, 'nvSpPr'), 'nvPr'), 'ph');
  return ph ? ph.getAttribute('type') ?? 'body' : null;
};

export async function inspectPptxFile(file: File): Promise<PptxInfo> {
  const files = await readZip(await file.arrayBuffer());
  const dec = new TextDecoder();
  const pres = files.get('ppt/presentation.xml');
  if (!pres) throw new Error('This file is not a PowerPoint presentation.');
  const doc = parseXml(dec.decode(pres), 'The presentation');
  const sz = deep(doc, 'sldSz')[0];

  // Slide order lives in the presentation, not in the file numbers
  const relBytes = files.get('ppt/_rels/presentation.xml.rels');
  const targets = new Map<string, string>();
  if (relBytes) {
    deep(parseXml(dec.decode(relBytes), 'The presentation'), 'Relationship').forEach((r) => {
      const t = r.getAttribute('Target') ?? '';
      targets.set(r.getAttribute('Id') ?? '', t.startsWith('/') ? t.slice(1) : `ppt/${t}`);
    });
  }
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  let paths = deep(doc, 'sldId')
    .map((e) => targets.get(e.getAttributeNS(R, 'id') ?? '') ?? '')
    .filter((p) => files.has(p));
  if (!paths.length) {
    const no = (p: string) => Number(p.match(/slide(\d+)/)?.[1] ?? 0);
    paths = [...files.keys()].filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => no(a) - no(b));
  }
  if (!paths.length) throw new Error('This presentation has no slides.');

  const slides = paths.map((p, i): PptxSlideSummary => {
    const d = parseXml(dec.decode(files.get(p)!), `Slide ${i + 1}`);
    const sps = deep(d, 'sp');
    const title = sps.find((sp) => /title/i.test(phType(sp) ?? ''));
    const first = (title && shapeText(title).join(' ')) || sps.map((sp) => shapeText(sp)[0]).find(Boolean);
    return { index: i + 1, title: first?.slice(0, 60) || `Slide ${i + 1}`, shapeCount: sps.length + deep(d, 'cxnSp').length, xmlPath: p };
  });
  return { files, slides, slideW: attr(sz, 'cx') || 12192000, slideH: attr(sz, 'cy') || 6858000 };
}

export function parsePptxSlideToGraph(
  files: Map<string, Uint8Array>,
  xmlPath: string,
  slideW: number,
  slideH: number,
  slideTitle: string
): CanvasGraph {
  const doc = parseXml(new TextDecoder().decode(files.get(xmlPath)!), 'This slide');
  const u = 1280 / slideW;
  const boxes: ShapeBox[] = [];
  const lines: ShapeLine[] = [];
  const texts: ShapeText[] = [];
  type Transform = (x: number, y: number) => { x: number; y: number };

  const hintOf = (nv: Element | undefined): Record<string, unknown> | undefined => {
    const d = kid(nv, 'cNvPr')?.getAttribute('descr') ?? '';
    if (!d.startsWith('NetArch:')) return undefined;
    try {
      const parsed = JSON.parse(d.slice(8));
      return isRaw(parsed) ? parsed : undefined;
    } catch {
      return undefined; // someone edited the alt text: read it as an ordinary shape
    }
  };
  const frame = (el: Element, t: Transform) => {
    const xf = kid(kid(el, 'spPr') ?? kid(el, 'grpSpPr'), 'xfrm');
    const off = kid(xf, 'off');
    const ext = kid(xf, 'ext');
    if (!xf || !off || !ext) return null;
    const [ox, oy, w, h] = [attr(off, 'x'), attr(off, 'y'), attr(ext, 'cx'), attr(ext, 'cy')];
    const turn = (((attr(xf, 'rot') / 60000) % 360) + 360) % 360;
    return { xf, ox, oy, w, h, turn, a: t(ox, oy), b: t(ox + w, oy + h) };
  };

  const walk = (tree: Element, t: Transform) => {
    for (const el of Array.from(tree.children)) {
      if (el.localName === 'AlternateContent') {
        // Choice and Fallback draw the same thing: read one of them
        const c = kid(el, 'Choice') ?? kid(el, 'Fallback');
        if (c) walk(c, t);
      } else if (el.localName === 'grpSp') {
        const fr = frame(el, t);
        const ch = kid(fr?.xf, 'chOff');
        const ce = kid(fr?.xf, 'chExt');
        if (fr && ch && ce && attr(ce, 'cx') && attr(ce, 'cy')) {
          const [sx, sy] = [fr.w / attr(ce, 'cx'), fr.h / attr(ce, 'cy')];
          walk(el, (x, y) => t(fr.ox + (x - attr(ch, 'x')) * sx, fr.oy + (y - attr(ch, 'y')) * sy));
        } else walk(el, t);
      } else if (el.localName === 'sp') {
        const ph = phType(el);
        if (ph && ph !== 'body' && ph !== 'obj') continue; // title, footer, date and slide number
        const fr = frame(el, t);
        if (!fr) continue;
        const nv = kid(el, 'nvSpPr');
        const hint = hintOf(nv);
        const para = shapeText(el);
        let [x, y, w, h] = [fr.a.x, fr.a.y, fr.b.x - fr.a.x, fr.b.y - fr.a.y];
        if (Math.abs(fr.turn - 90) < 45 || Math.abs(fr.turn - 270) < 45) [x, y, w, h] = [x + (w - h) / 2, y + (h - w) / 2, h, w];
        const props = kid(el, 'spPr');
        const line = kid(props, 'ln');
        const drawn = !!props && (kids(props, 'solidFill', 'gradFill', 'blipFill', 'pattFill').length > 0 || !!kid(line, 'solidFill'));
        const isText = kid(nv, 'cNvSpPr')?.getAttribute('txBox') === '1' && !drawn;
        const geom = kid(props, 'prstGeom')?.getAttribute('prst') ?? '';
        if (!hint && /^line$|Connector/.test(geom)) {
          const [fx, fy] = [fr.xf.getAttribute('flipH') === '1', fr.xf.getAttribute('flipV') === '1'];
          lines.push({ x1: fx ? x + w : x, y1: fy ? y + h : y, x2: fx ? x : x + w, y2: fy ? y : y + h });
        } else if (isText && !hint) {
          if (para.length && para.join(' ').length <= 60) texts.push({ x: x + w / 2, y: y + h / 2, text: para.join(' ') });
        } else {
          boxes.push({ id: kid(nv, 'cNvPr')?.getAttribute('id') ?? `sp${boxes.length}`, x, y, w, h, lines: para, hint });
        }
      } else if (el.localName === 'cxnSp') {
        const fr = frame(el, t);
        if (!fr) continue;
        const nv = kid(el, 'nvCxnSpPr');
        const glue = kid(nv, 'cNvCxnSpPr');
        // Apply flip and rotation to find where the line really starts and ends
        const fh = fr.xf.getAttribute('flipH') === '1' ? -1 : 1;
        const fv = fr.xf.getAttribute('flipV') === '1' ? -1 : 1;
        const [cx, cy] = [fr.ox + fr.w / 2, fr.oy + fr.h / 2];
        const th = (fr.turn * Math.PI) / 180;
        const end = (s: number) => {
          const [px, py] = [(s * fh * fr.w) / 2, (s * fv * fr.h) / 2];
          return t(cx + px * Math.cos(th) - py * Math.sin(th), cy + px * Math.sin(th) + py * Math.cos(th));
        };
        const [p, q] = [end(-1), end(1)];
        const ln = kid(kid(el, 'spPr'), 'ln');
        const [hd, tl] = ['headEnd', 'tailEnd'].map((n) => !['', 'none'].includes(kid(ln, n)?.getAttribute('type') ?? ''));
        lines.push({
          x1: p.x,
          y1: p.y,
          x2: q.x,
          y2: q.y,
          srcId: kid(glue, 'stCxn')?.getAttribute('id') ?? undefined,
          dstId: kid(glue, 'endCxn')?.getAttribute('id') ?? undefined,
          hint: hintOf(nv) ?? { arrow: hd === tl ? (hd ? 'both' : 'none') : 'forward' },
        });
      }
    }
  };
  const tree = deep(doc, 'spTree')[0];
  if (tree) walk(tree, (x, y) => ({ x: x * u, y: y * u }));
  const g = shapesToGraph({ width: 1280, height: slideH * u, boxes, lines, texts }, slideTitle || 'Imported slide');
  if (!g.nodes.length) {
    throw new Error('This slide has no labelled shapes to import. If the diagram is a picture, save it as PNG and import it as a trace image.');
  }
  return g;
}

/* ----------------------------------- PDF ---------------------------------- */

export interface PdfPageResult {
  index: number;
  title: string;
  /** Null when the page holds no diagram that can be read as shapes. */
  graph: CanvasGraph | null;
  image: string | null;
}

const PDF_PAGE_LIMIT = 60;

export async function parsePdfFile(file: File): Promise<PdfPageResult[]> {
  const pdf = new PdfFile(new Uint8Array(await file.arrayBuffer()));
  await pdf.open();
  const total = pdf.pages().length;
  if (!total) throw new Error('No pages could be read from this PDF. It may be damaged.');
  const base = file.name.replace(/\.pdf$/i, '');
  const out: PdfPageResult[] = [];
  let failure = '';
  for (let i = 0; i < Math.min(total, PDF_PAGE_LIMIT); i++) {
    try {
      const page = await pdf.read(i);
      const heading = page.texts.filter((t) => t.text.length > 2).sort((a, b) => a.y - b.y)[0]?.text ?? '';
      const g = shapesToGraph(page, total > 1 ? `${base} p${i + 1}` : base);
      // One stray box is a frame or a logo, not a topology
      const found = g.nodes.length > 1 || g.nodes.some((n) => matchTelcoLabel(n.name));
      out.push({ index: i + 1, title: heading.slice(0, 60) || `Page ${i + 1}`, graph: found ? g : null, image: page.image });
    } catch (err) {
      failure = err instanceof Error ? err.message : 'unreadable page';
    }
  }
  if (!out.length) throw new Error(`This PDF could not be read (${failure}).`);
  return out;
}

/* ----------------------------------- JSON --------------------------------- */

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : []);

/** Makes any graph-shaped JSON safe to draw: fills missing fields, drops links without both ends. */
export function completeGraph(raw: Raw, id = 'root', fallbackName = 'Imported architecture'): CanvasGraph {
  const used = new Set<string>();
  const nodes = list(raw.nodes).map((r, i) => {
    const n = completeNode(r, i);
    while (used.has(n.id)) n.id += '-2';
    used.add(n.id);
    return n;
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const byName = new Map(nodes.map((n) => [n.name.toLowerCase(), n]));
  const find = (...v: unknown[]) => {
    const k = String(v.find((x) => x !== undefined && x !== null) ?? '');
    return byId.get(k) ?? byName.get(k.toLowerCase());
  };
  const links: NetworkLink[] = [];
  list(raw.links ?? raw.edges).forEach((r, i) => {
    const s = find(r.sourceId, r.source, r.from);
    const d = find(r.targetId, r.target, r.to);
    if (s && d) links.push(buildLinkFromImport(String(r.id ?? `l-${i}`), s, d, { ...r, interfaceName: r.interfaceName ?? r.label ?? r.name }));
  });
  const annotations = list(raw.annotations).map((r, i) => {
    const a: CanvasAnnotation = { id: `ann-${i}`, x: 80, y: 40, text: '', fontSize: 12 };
    overlay(a, r);
    if (typeof r.color === 'string') {
      const c = safeHexColor(r.color, '');
      if (c) a.color = c;
    }
    return a;
  });
  return { id, name: String(raw.name ?? fallbackName), nodes, links, containers: list(raw.containers).map(completeZone), annotations };
}

/** Project settings that travel with a file, besides its main canvas. */
export type ProjectRestore = Partial<
  Pick<ProjectState, 'subCanvases' | 'milestones' | 'viewMode' | 'perspective' | 'visualStyle' | 'capacity' | 'gridSize' | 'snapToGrid' | 'showTitleBlock' | 'showMinimap'>
> & {
  metadata?: Partial<ProjectMetadata>;
  traceUnderlay?: Partial<ProjectState['traceUnderlay']>;
  conditionalFormatting?: Partial<ProjectState['conditionalFormatting']>;
};

function metadataFrom(get: (k: string) => unknown): Partial<ProjectMetadata> {
  const out: Raw = {};
  for (const k of ['title', 'subtitle', 'projectCode', 'customer', 'author', 'revision', 'date']) {
    const v = get(k);
    if (typeof v === 'string') out[k] = v;
  }
  const c = get('confidentiality');
  if (typeof c === 'string' && ['Public', 'Internal', 'Confidential', 'Restricted'].includes(c)) out.confidentiality = c;
  return out as Partial<ProjectMetadata>;
}

export function parseJsonProject(text: string): { graph: CanvasGraph; project?: ProjectRestore } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\ufeff/, ''));
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (isRaw(parsed) && isRaw(parsed.rootGraph) && Array.isArray(parsed.rootGraph.nodes)) {
    const p = parsed;
    const subCanvases: Record<string, CanvasGraph> = {};
    if (isRaw(p.subCanvases)) {
      Object.entries(p.subCanvases).forEach(([k, v]) => {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
        if (isRaw(v)) subCanvases[k] = completeGraph(v, k);
      });
    }
    const project: ProjectRestore = {
      subCanvases,
      milestones: list(p.milestones)
        .filter((m) => isRaw(m.graph))
        .map((m, i) => ({
          id: String(m.id ?? `ms-${i}`),
          name: String(m.name ?? `Version ${i + 1}`),
          timestamp: String(m.timestamp ?? ''),
          author: String(m.author ?? ''),
          summary: String(m.summary ?? ''),
          graph: completeGraph(m.graph as Raw, typeof (m.graph as Raw).id === 'string' ? ((m.graph as Raw).id as string) : undefined),
          ...(typeof m.canvasId === 'string' ? { canvasId: m.canvasId } : {}),
        })),
    };
    const meta = p.metadata;
    if (isRaw(meta)) project.metadata = metadataFrom((k) => meta[k]);
    if (isRaw(p.traceUnderlay)) {
      const tu = p.traceUnderlay as Raw;
      const safeUrl = safeImageDataUrl(tu.imageDataUrl);
      project.traceUnderlay = {
        ...overlay(
          {
            visible: true,
            locked: false,
            fileName: '',
            x: 0,
            y: 0,
            width: 800,
            height: 600,
            opacity: 0.45,
            rotation: 0,
            contrast: 100,
          },
          tu
        ),
        imageDataUrl: safeUrl || null,
      };
    }
    if (isRaw(p.conditionalFormatting)) {
      project.conditionalFormatting = overlay(
        {
          highlightSpof: false,
          highlightMtu: false,
          highlightLifecycle: false,
          highlightUtilization: false,
        },
        p.conditionalFormatting
      );
    }
    if (isRaw(p.capacity)) project.capacity = overlay({ ...DEFAULT_CAPACITY }, p.capacity);
    if (p.viewMode === 'HLD' || p.viewMode === 'LLD') project.viewMode = p.viewMode;
    if (p.visualStyle === '2d' || p.visualStyle === '2.5d') project.visualStyle = p.visualStyle;
    for (const k of ['snapToGrid', 'showTitleBlock', 'showMinimap'] as const) if (typeof p[k] === 'boolean') project[k] = p[k];
    if (typeof p.gridSize === 'number' && p.gridSize >= 5 && p.gridSize <= 100) project.gridSize = p.gridSize;
    const view = (['logical', 'physical', 'planes', 'slices', 'sync'] as const).find((v) => v === p.perspective);
    if (view) project.perspective = view;
    return { graph: completeGraph(p.rootGraph as Raw), project };
  }
  if (isRaw(parsed) && Array.isArray(parsed.nodes)) return { graph: completeGraph(parsed) };
  throw new Error('Unrecognised JSON. Expected a NetArch project, or an object with "nodes" and "links".');
}

/* ------------------------------ XML and Draw.io --------------------------- */

const attrs = (el: Element): Raw => Object.fromEntries(Array.from(el.attributes).map((a) => [a.name, a.value]));
const jsonAttr = (el: Element, n: string): unknown => {
  try {
    return JSON.parse(el.getAttribute(n) ?? 'null');
  } catch {
    return null;
  }
};

export async function parseXmlToGraph(xmlText: string): Promise<{ graph: CanvasGraph; metadata?: Partial<ProjectMetadata> }> {
  const doc = parseXml(xmlText.replace(/^\ufeff/, ''), 'This file');
  const root = doc.getElementsByTagName('netarch')[0];
  if (!root) return { graph: await parseDrawio(doc) };
  const all = (tag: string) => Array.from(root.getElementsByTagName(tag));
  const graph = completeGraph({
    name: root.getAttribute('name') ?? 'Imported NetArch XML',
    // Node, IP and hardware fields are flat attributes with distinct names
    nodes: all('node').map((el) => ({ ...attrs(el), ipConfig: attrs(el), specs: attrs(el), customFields: jsonAttr(el, 'customFields') })),
    links: all('link').map(attrs),
    containers: all('container').map((el) => ({ ...attrs(el), metadata: attrs(el) })),
    annotations: all('annotation').map(attrs),
  });
  return { graph, metadata: metadataFrom((k) => root.getAttribute(k)) };
}

async function parseDrawio(doc: Document): Promise<CanvasGraph> {
  const diagram = doc.getElementsByTagName('diagram')[0];
  let model: Element | undefined = (diagram ?? doc).getElementsByTagName('mxGraphModel')[0];
  if (!model && diagram?.textContent?.trim()) {
    // Draw.io can store pages compressed: base64, raw deflate, then URL encoding
    try {
      const b64 = diagram.textContent.trim();
      if (b64.length > 25 * 1024 * 1024) throw new Error('Compressed Draw.io diagram exceeds 25 MB limit.');
      const bin = atob(b64);
      const raw = await inflate(Uint8Array.from(bin, (c) => c.charCodeAt(0)), 'deflate-raw');
      model = parseXml(decodeURIComponent(new TextDecoder().decode(raw)), 'The diagram').documentElement;
    } catch {
      throw new Error('The compressed Draw.io page could not be read. In Draw.io, export it as XML without compression.');
    }
  }
  if (!model) throw new Error('No Draw.io or NetArch diagram was found in this XML file.');

  interface Cell {
    id: string;
    el: Element;
    wrap: Element | null;
    parent: string;
    text: string[];
    x: number;
    y: number;
    w: number;
    h: number;
  }
  const cells = new Map<string, Cell>();
  for (const el of Array.from(model.getElementsByTagName('mxCell'))) {
    // Shapes with extra data are wrapped in <object> or <UserObject>, which then hold the id and label
    const up = el.parentElement;
    const wrap = up && ['object', 'UserObject'].includes(up.localName) ? up : null;
    const id = (wrap ?? el).getAttribute('id') ?? `c${cells.size}`;
    const value = wrap?.getAttribute('label') ?? el.getAttribute('value') ?? '';
    const html = new DOMParser().parseFromString(value.replace(/<(br|\/div|\/p|\/li)[^>]*>/gi, '\n'), 'text/html');
    const g = el.getElementsByTagName('mxGeometry')[0];
    cells.set(id, {
      id,
      el,
      wrap,
      parent: el.getAttribute('parent') ?? '',
      text: (html.body.textContent ?? '').split('\n').map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean),
      x: attr(g, 'x'),
      y: attr(g, 'y'),
      w: attr(g, 'width'),
      h: attr(g, 'height'),
    });
  }
  const isV = (c?: Cell) => c?.el.getAttribute('vertex') === '1';
  const isE = (c?: Cell) => c?.el.getAttribute('edge') === '1';
  const abs = (c: Cell) => {
    let [x, y] = [c.x, c.y];
    let p = cells.get(c.parent);
    for (let i = 0; p && isV(p) && i < 30; i++) {
      x += p.x;
      y += p.y;
      p = cells.get(p.parent);
    }
    return { x, y };
  };
  const vertices = [...cells.values()].filter((c) => isV(c) && !isE(cells.get(c.parent)));
  const parents = new Set(vertices.map((c) => c.parent));
  const nodes: NetworkNode[] = [];
  const zones: CanvasGraph['containers'] = [];
  const annotations: CanvasAnnotation[] = [];
  const byCell = new Map<string, NetworkNode>();
  for (const c of vertices) {
    const style = c.el.getAttribute('style') ?? '';
    const p = abs(c);
    const kind = c.wrap?.getAttribute('netarchKind') ?? '';
    if (kind === 'zone' || (!kind && (parents.has(c.id) || /swimlane/.test(style) || (c.w >= 200 && c.h >= 160)))) {
      if (!kind && /(^|;)group(;|$)/.test(style) && !c.text.length) continue;
      const color = style.match(/strokeColor=(#[0-9a-f]{6})/i)?.[1];
      zones.push(completeZone({ id: `dio-z-${c.id}`, label: c.text[0] || 'Zone', containerType: c.wrap?.getAttribute('containerType') ?? 'Domain Swimlane', x: p.x, y: p.y, width: c.w || 260, height: c.h || 240, color }, zones.length));
    } else if (kind === 'note' || /(^|;)text(;|$)/.test(style)) {
      if (c.text.length) annotations.push({ id: `dio-a-${c.id}`, x: p.x, y: p.y + 12, text: c.text.join('\n'), fontSize: Number(c.wrap?.getAttribute('fontSize')) || 12, color: safeHexColor(c.wrap?.getAttribute('color'), '') || undefined });
    } else {
      const ip = c.wrap?.getAttribute('mgmtIp') ?? c.text.map((t) => t.match(IPV4)?.[0]).find(Boolean) ?? '';
      const name = c.text.map((t) => (ip ? t.replace(ip, '') : t).trim()).find(Boolean);
      if (!name && !kind) continue; // decoration without a label
      const n = buildNodeFromImport(`dio-n-${c.id}`, name || `Node-${nodes.length + 1}`, p.x + (c.w || 112) / 2 - 56, p.y + (c.h || 86) / 2 - 43, c.wrap?.getAttribute('netarchType') ?? undefined);
      n.ipConfig.mgmtIp = ip;
      overlay(n, { deployment: c.wrap?.getAttribute('deployment') || undefined });
      nodes.push(n);
      byCell.set(c.id, n);
    }
  }
  nodes.forEach((n) => {
    const host = zones
      .filter((z) => n.x + 56 > z.x && n.x + 56 < z.x + z.width && n.y + 43 > z.y && n.y + 43 < z.y + z.height)
      .sort((a, b) => a.width * a.height - b.width * b.height)[0];
    if (host) n.zoneId = host.id;
  });

  // Edges after all shapes: a file may list them in any order
  const links: NetworkLink[] = [];
  for (const c of cells.values()) {
    if (!isE(c)) continue;
    const s = byCell.get(c.el.getAttribute('source') ?? '');
    const d = byCell.get(c.el.getAttribute('target') ?? '');
    if (!s || !d) continue;
    const child = [...cells.values()].find((k) => k.parent === c.id && k.text.length);
    const given = c.wrap ? attrs(c.wrap) : {};
    links.push(buildLinkFromImport(`dio-l-${c.id}`, s, d, { ...given, interfaceName: given.interfaceName ?? c.text[0] ?? child?.text[0] }));
  }
  if (!nodes.length && !zones.length) throw new Error('This Draw.io page has no labelled shapes to import.');
  return { id: 'root', name: diagram?.getAttribute('name') || 'Imported Draw.io Diagram', containers: zones, nodes, links, annotations };
}

/* ----------------------------------- CSV ---------------------------------- */

/** RFC 4180 reader: quoted fields may hold separators, quotes and line breaks. */
export function readCsv(text: string): string[][] {
  const s = text.replace(/^\ufeff/, '');
  const head = s.split(/\r?\n/, 1)[0];
  const sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"' && cur.trim() === '') {
      quoted = true;
      cur = '';
    } else if (c === sep) {
      row.push(cur);
      cur = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else cur += c;
  }
  row.push(cur);
  rows.push(row);
  // A leading apostrophe is how the exporter stops spreadsheets from running text as a formula
  return rows.map((r) => r.map((v) => stripCsvFormulaGuard(v.trim()))).filter((r) => r.some(Boolean));
}

/** An empty cell in one of these columns means the usual value. In any other column it means empty. */
const NEEDED = new Set(['category', 'standardRef', 'deployment', 'status', 'cloudPlatform', 'capacity', 'redundancy', 'interfaceName', 'plane', 'protocol']);
const isYes = (v: string) => (/^(true|yes|y|1|on)$/i.test(v) ? 'true' : /^(false|no|n|0|off)$/i.test(v) ? 'false' : v);

/** Parses CSV node inventories and link matrices into one CanvasGraph. */
export function parseCsvToGraph(files: Array<{ name: string; text: string }>): CanvasGraph {
  const nodes: NetworkNode[] = [];
  const links: NetworkLink[] = [];
  const zones: CanvasGraph['containers'] = [];
  const known = new Map<string, NetworkNode>();
  const place = (i: number): [number, number] => [80 + (i % 5) * 200, 100 + Math.floor(i / 5) * 140];
  const tables = files.map(({ name, text }) => {
    const rows = readCsv(text);
    if (rows.length < 2) throw new Error(files.length > 1 ? `${name} needs a header row and at least one data row.` : 'CSV needs a header row and at least one data row.');
    const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
    /** The first test that any column passes wins. A text test needs the exact title. */
    const col = (...tests: Array<RegExp | string>) => {
      for (const t of tests) {
        const i = headers.findIndex((h) => (typeof t === 'string' ? h === t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() : t.test(h)));
        if (i >= 0) return i;
      }
      return -1;
    };
    const s = col('source', 'from', 'source node', 'source device', /^(source|from)(?!.*(ip|port|address))/);
    const t = col('target', 'destination', 'to', 'target node', 'target device', /^(target|destination)(?!.*(ip|port|address))/);
    return { data: rows.slice(1), col, s, t, isLinks: s >= 0 && t >= 0 };
  });
  const at = (r: string[], i: number) => (i >= 0 ? r[i] ?? '' : '');

  // Nodes first, so that a link matrix finds them whatever the order of the files
  for (const { data, col } of tables.filter((x) => !x.isLinks)) {
    const loose: Record<string, RegExp[]> = {
      Hostname: [/^(name|node|device)$/, /name|host/], Type: [/type|role/], Deployment: [/^deploy/], Vendor: [/vendor|manufacturer/], Standard: [/^standard/],
      'Mgmt IP': [/(mgmt|management).*ip(?!v6)/, /^ip( address)?$/, /\bip(v4)?\b/], 'Loopback IP': [/loopback/], VRF: [/^vrf/], VLAN: [/^vlan/], Slice: [/slice|nssai/],
      Capacity: [/^capacity/], Redundancy: [/^redundancy/], vCPU: [/cpu/], 'RAM GB': [/\bram\b/], 'Cost USD': [/cost/],
    };
    const cols = NODE_CSV.map(([h, path]) => ({ i: col(h, ...(loose[h] ?? [])), path }));
    const [ct, cz, cf] = [cols.find((c) => c.path[1] === 'type')!.i, col('zone'), col('custom fields')];
    const cn = Math.max(0, cols.find((c) => c.path[1] === 'name')!.i);
    data.forEach((r) => {
      const type = at(r, ct);
      const n = buildNodeFromImport(`csv-n-${nodes.length}`, at(r, cn) || `Node-${nodes.length + 1}`, ...place(nodes.length), ELEMENT_MAP[type] ? type : matchTelcoLabel(type) ?? undefined);
      for (const part of ['', 'ipConfig', 'specs'] as const) {
        const given = cols.filter((c) => c.path[0] === part && c.path[1] !== 'type' && c.path[1] !== 'name' && (at(r, c.i) || (c.i >= 0 && !NEEDED.has(c.path[1])))).map((c) => [c.path[1], ['rtKernel', 'sriovDpdk'].includes(c.path[1]) ? isYes(at(r, c.i)) : at(r, c.i)]);
        overlay(part ? n[part] : n, Object.fromEntries(given));
      }
      const label = at(r, cz);
      if (label) {
        let zone = zones.find((z) => z.label === label);
        if (!zone) zones.push((zone = completeZone({ id: `csv-z-${zones.length}`, label }, zones.length)));
        n.zoneId = zone.id;
      }
      n.customFields = at(r, cf).split(';').map((x) => x.split(':')).filter((x) => x[0].trim()).map(([key, ...v]) => ({ key: key.trim(), value: v.join(':').trim() }));
      nodes.push(n);
      if (!known.has(n.name.toLowerCase())) known.set(n.name.toLowerCase(), n);
    });
  }
  for (const { data, col, s, t } of tables.filter((x) => x.isLinks)) {
    const loose: Record<string, RegExp[]> = { Interface: [/interface|ref/], Capacity: [/cap|bandwidth|\bbw\b/], MTU: [/mtu/], Plane: [/plane/], Protocol: [/protocol/], 'Latency ms': [/latency|delay/], 'Distance km': [/distance|\bkm\b/], VLAN: [/vlan/], VRF: [/vrf/], 'Utilization %': [/util|load/], Media: [/media/], QoS: [/qos/] };
    const cols = LINK_CSV.map(([h, key]) => ({ i: col(h, ...(loose[h] ?? [])), key }));
    const ensure = (name: string) => {
      const k = name.toLowerCase();
      let n = known.get(k);
      if (!n) {
        n = buildNodeFromImport(`csv-n-${nodes.length}`, name, ...place(nodes.length));
        known.set(k, n);
        nodes.push(n);
      }
      return n;
    };
    data.forEach((r) => {
      if (!at(r, s) || !at(r, t)) return;
      const given = Object.fromEntries(cols.filter((c) => at(r, c.i) || (c.i >= 0 && !NEEDED.has(c.key))).map((c) => [c.key, at(r, c.i)]));
      links.push(buildLinkFromImport(`csv-l-${links.length}`, ensure(at(r, s)), ensure(at(r, t)), given));
    });
  }
  if (!nodes.length) throw new Error('No usable rows were found in this CSV.');
  const graph: CanvasGraph = { id: 'root', name: files[0].name.replace(/\.csv$/i, ''), containers: zones, nodes, links, annotations: [] };
  // A table has no positions, so a file with zones or links is arranged
  return zones.length || links.length ? autoLayout(graph) : graph;
}

/* ---------------------------------- Photos -------------------------------- */

/**
 * In-browser Canvas2D photo Auto-Vectorizer: detects rectangular node regions from clean
 * PNG/JPG network diagrams and returns editable candidate nodes on the canvas.
 */
export async function autoVectorizePhoto(imageDataUrl: string, fileName: string): Promise<CanvasGraph> {
  const safeUrl = safeImageDataUrl(imageDataUrl);
  if (!safeUrl) {
    throw new Error('This image format or content could not be verified safely.');
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const targetW = 360;
      const scale = targetW / Math.max(1, img.width);
      const targetH = Math.max(120, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas2D context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const data = ctx.getImageData(0, 0, targetW, targetH).data;

      // Simple edge energy map & connected-box heuristic
      const edge = new Uint8Array(targetW * targetH);
      for (let y = 1; y < targetH - 1; y++) {
        for (let x = 1; x < targetW - 1; x++) {
          const i = (y * targetW + x) * 4;
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const lumR = 0.299 * data[i + 4] + 0.587 * data[i + 5] + 0.114 * data[i + 6];
          const lumD = 0.299 * data[i + targetW * 4] + 0.587 * data[i + targetW * 4 + 1] + 0.114 * data[i + targetW * 4 + 2];
          if (Math.abs(lum - lumR) > 32 || Math.abs(lum - lumD) > 32) {
            edge[y * targetW + x] = 1;
          }
        }
      }

      // Coarse grid cell clustering (20x15 cells)
      const visited = new Uint8Array(targetW * targetH);
      const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      for (let y = 4; y < targetH - 4; y += 3) {
        for (let x = 4; x < targetW - 4; x += 3) {
          const idx = y * targetW + x;
          if (!edge[idx] || visited[idx]) continue;
          let minX = x, maxX = x, minY = y, maxY = y, count = 0;
          const stack = [idx];
          visited[idx] = 1;
          while (stack.length > 0 && count < 1800) {
            const cur = stack.pop()!;
            const cx = cur % targetW;
            const cy = Math.floor(cur / targetW);
            minX = Math.min(minX, cx);
            maxX = Math.max(maxX, cx);
            minY = Math.min(minY, cy);
            maxY = Math.max(maxY, cy);
            count++;
            for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
              const nx = cx + dx;
              const ny = cy + dy;
              if (nx < 1 || ny < 1 || nx >= targetW - 1 || ny >= targetH - 1) continue;
              const nIdx = ny * targetW + nx;
              if (edge[nIdx] && !visited[nIdx]) {
                visited[nIdx] = 1;
                stack.push(nIdx);
              }
            }
          }
          const bw = maxX - minX;
          const bh = maxY - minY;
          if (bw >= 18 && bh >= 12 && bw <= 110 && bh <= 90) {
            boxes.push({ x1: minX, y1: minY, x2: maxX, y2: maxY });
          }
        }
      }

      const toWorldX = 1100 / targetW;
      const toWorldY = 660 / targetH;
      const nodes: NetworkNode[] = boxes.slice(0, 16).map((b, i) =>
        buildNodeFromImport(
          `vec-n-${Date.now()}-${i}`,
          `Node-${i + 1}`,
          60 + ((b.x1 + b.x2) / 2) * toWorldX - 56,
          60 + ((b.y1 + b.y2) / 2) * toWorldY - 43
        )
      );

      if (nodes.length === 0) {
        reject(new Error('No separate boxes were found in this picture. Use it as a trace underlay instead.'));
        return;
      }

      resolve({
        id: 'root',
        name: `Vectorized: ${fileName}`,
        containers: [],
        nodes,
        links: [],
        annotations: [
          {
            id: `vec-ann-${Date.now()}`,
            x: 60,
            y: 30,
            text: `Auto-vectorized ${nodes.length} regions from ${fileName} (trace image kept underneath)`,
            fontSize: 12,
          },
        ],
      });
    };
    img.onerror = () => reject(new Error('Failed to load image for auto-vectorization.'));
    img.src = safeUrl;
  });
}
