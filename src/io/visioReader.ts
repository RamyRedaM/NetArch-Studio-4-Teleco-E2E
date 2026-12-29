import { CanvasGraph } from '../types/network';
import { ELEMENT_LIBRARY } from '../data/library';
import { matchTelcoLabel } from './importModel';
import { ShapeBox, ShapeLine, shapesToGraph, ShapeText } from './shapeGraph';
import { field, LINK_DATA, NODE_DATA } from './visioWriter';
import { readZip } from './zipUtils';
import { assertSafeXml } from './security';

export interface VisioPage {
  name: string;
  shapeCount: number;
  path: string;
  width: number;
  height: number;
  hiddenLayers: Set<string>;
}
export interface VisioFile {
  pages: VisioPage[];
  read: (page: VisioPage) => CanvasGraph;
}

type Rec = Record<string, unknown>;
type Matrix = [number, number, number, number, number, number]; // x' = a x + c y + e, y' = b x + d y + f

const kids = (el: Element | undefined, name: string) => (el ? Array.from(el.children).filter((c) => c.localName === name) : []);
const IP = /\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b/;
const OREL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Common stencil names, for shapes whose own text does not say what they are. */
const STENCILS: Array<[RegExp, string]> = [
  [/firewall|vpn/, 'ngfw'],
  [/load ?balanc/, 'adc-lb'],
  [/access point|wi-?fi|wlan|wireless/, 'wifi7-ap'],
  [/multi-?layer|layer 3|l3/, 'l3-switch'],
  [/switch|\bhub\b|bridge|vlan|ethernet/, 'l2-switch'],
  [/router|gateway/, 'pe-router'],
  [/cloud|internet/, 'public-cloud'],
  [/storage|database|\bdisk|\bsan\b|\bnas\b/, 'storage-node'],
  [/virtual machine|\bvm\b/, 'vnf-vm'],
  [/server|mainframe/, 'baremetal'],
  [/modem|\bcpe\b/, 'sdwan-cpe'],
  [/satellite/, 'ntn-leo'],
  [/antenna|radio tower|base station|cell site/, 'gnb'],
  [/phone|laptop|\bpc\b|workstation|desktop computer|tablet/, 'ue-phone'],
];
const byLabel = new Map(ELEMENT_LIBRARY.map((e) => [e.label.toLowerCase(), e.id]));
const stencilType = (name: string) => STENCILS.find(([rx]) => rx.test(name))?.[1];
/** "Router.168" is the 168th copy of "Router". */
const plainName = (n: string | null | undefined) => (n ?? '').replace(/\.\d+$/, '').trim();

/** Shape Data labels used by Visio's own network stencils and by common templates. */
const FOREIGN_DATA: Record<string, string> = {
  networkname: 'name', hostname: 'name', devicename: 'name',
  ipaddress: 'ipConfig.mgmtIp', ip: 'ipConfig.mgmtIp', managementip: 'ipConfig.mgmtIp', mgmtip: 'ipConfig.mgmtIp',
  loopback: 'ipConfig.loopbackIp', loopbackip: 'ipConfig.loopbackIp', asn: 'ipConfig.asn', vrf: 'ipConfig.vrf', vlan: 'ipConfig.vlans', vlans: 'ipConfig.vlans',
  manufacturer: 'vendor', vendor: 'vendor', model: 'model', productnumber: 'model',
  operatingsystem: 'specs.swVersion', softwareversion: 'specs.swVersion',
  location: 'specs.site', site: 'specs.site', building: 'specs.site', rack: 'specs.rackId',
  serialnumber: '+Serial number', assetnumber: '+Asset number', macaddress: '+MAC address', partnumber: '+Part number',
};
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function put(o: Rec, path: string, v: unknown) {
  const keys = path.split('.');
  let at = o;
  for (const k of keys.slice(0, -1)) at = (at[k] && typeof at[k] === 'object' ? at[k] : (at[k] = {})) as Rec;
  at[keys[keys.length - 1]] = v;
}

/** Flat bars and small icons become full-size nodes, which can then overlap: push them apart and let their zones grow. */
function separate(g: CanvasGraph) {
  const gap = 16;
  for (let round = 0, moved = true; moved && round < 80; round++) {
    moved = false;
    for (let i = 0; i < g.nodes.length; i++) {
      for (let j = i + 1; j < g.nodes.length; j++) {
        const [a, b] = [g.nodes[i], g.nodes[j]];
        const dx = (a.width + b.width) / 2 + gap - Math.abs(a.x + a.width / 2 - b.x - b.width / 2);
        const dy = (a.height + b.height) / 2 + gap - Math.abs(a.y + a.height / 2 - b.y - b.height / 2);
        if (dx <= gap || dy <= gap) continue;
        moved = true;
        const axis = dx < dy ? 'x' : 'y';
        const half = Math.ceil(Math.min(dx, dy) / 2);
        const [lo, hi] = a[axis] < b[axis] || (a[axis] === b[axis] && i < j) ? [a, b] : [b, a];
        lo[axis] -= half;
        hi[axis] += half;
      }
    }
  }
  for (const z of g.containers) {
    const inside = g.nodes.filter((n) => n.zoneId === z.id);
    if (!inside.length) continue;
    const x2 = Math.max(z.x + z.width, ...inside.map((n) => n.x + n.width + 14));
    const y2 = Math.max(z.y + z.height, ...inside.map((n) => n.y + n.height + 14));
    z.x = Math.min(z.x, ...inside.map((n) => n.x - 14));
    z.y = Math.min(z.y, ...inside.map((n) => n.y - 32));
    z.width = x2 - z.x;
    z.height = y2 - z.y;
  }
}

/** One shape with everything it inherits from its master. */
interface Shape {
  id: string;
  el: Element;
  base?: Element;
  scope?: Map<string, Element>;
  /** Parts of the master that were deleted from this copy. */
  gone: Set<string>;
  isInstance: boolean;
  name: string;
}

export async function openVisio(file: File): Promise<VisioFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error('This is an old .vsd file, or a protected one. Open it in Visio and save it as .vsdx without a password.');
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('This file is damaged or is not a Visio drawing.');
  const files = await readZip(bytes.buffer as ArrayBuffer);
  const dec = new TextDecoder();
  const parse = (path: string) => {
    const data = files.get(path);
    if (!data) return undefined;
    const text = dec.decode(data);
    assertSafeXml(text, 'This Visio file');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('This Visio file contains invalid XML.');
    return doc.documentElement;
  };
  const relations = (path: string) => {
    const cut = path.lastIndexOf('/');
    const dir = path.slice(0, cut + 1);
    const out = new Map<string, { target: string; type: string }>();
    for (const r of kids(parse(`${dir}_rels/${path.slice(cut + 1)}.rels`), 'Relationship')) {
      const parts = (r.getAttribute('Target') ?? '').startsWith('/') ? [] : dir.split('/').filter(Boolean);
      for (const p of (r.getAttribute('Target') ?? '').split('/')) {
        if (p === '..') parts.pop();
        else if (p && p !== '.') parts.push(p);
      }
      out.set(r.getAttribute('Id') ?? '', { target: parts.join('/'), type: r.getAttribute('Type') ?? '' });
    }
    return out;
  };
  const linked = (rels: Map<string, { target: string; type: string }>, kind: string) => [...rels.values()].find((r) => r.type.endsWith(`/relationships/${kind}`))?.target;

  const docPath = linked(relations(''), 'document') ?? 'visio/document.xml';
  const root = parse(docPath);
  if (root?.localName !== 'VisioDocument') throw new Error('This file is not a Visio drawing.');
  const docRels = relations(docPath);
  const pagesPath = linked(docRels, 'pages') ?? 'visio/pages/pages.xml';
  const mastersPath = linked(docRels, 'masters') ?? 'visio/masters/masters.xml';

  /* Cells, with inheritance: the shape itself, its master, then its style sheets */
  const cellMaps = new WeakMap<Element, Map<string, string>>();
  const own = (el: Element | undefined, n: string): string | undefined => {
    if (!el) return undefined;
    let map = cellMaps.get(el);
    if (!map) {
      map = new Map(kids(el, 'Cell').filter((c) => c.hasAttribute('V')).map((c) => [c.getAttribute('N') ?? '', c.getAttribute('V') ?? '']));
      cellMaps.set(el, map);
    }
    return map.get(n);
  };
  const sheets = new Map(kids(kids(root, 'StyleSheets')[0], 'StyleSheet').map((s) => [s.getAttribute('ID') ?? '', s]));
  const styled = (s: Shape, n: string, kind: 'LineStyle' | 'FillStyle'): string | undefined => {
    const direct = own(s.el, n) ?? own(s.base, n);
    if (direct !== undefined) return direct;
    let id = s.el.getAttribute(kind) ?? s.base?.getAttribute(kind);
    for (let i = 0; id && i < 12; i++) {
      const sheet = sheets.get(id);
      const v = own(sheet, n);
      if (v !== undefined) return v;
      id = sheet?.getAttribute(kind);
    }
    return undefined;
  };
  const cell = (s: Shape, n: string) => own(s.el, n) ?? own(s.base, n);
  const val = (s: Shape, n: string, d = 0) => {
    const v = Number(cell(s, n) ?? d);
    return Number.isFinite(v) ? v : d;
  };

  const masters = new Map<string, { name: string; path: string }>();
  const masterRels = relations(mastersPath);
  for (const m of kids(parse(mastersPath), 'Master')) {
    const path = masterRels.get(kids(m, 'Rel')[0]?.getAttributeNS(OREL, 'id') ?? '')?.target;
    if (path) masters.set(m.getAttribute('ID') ?? '', { name: plainName(m.getAttribute('NameU') ?? m.getAttribute('Name')), path });
  }
  const masterCache = new Map<string, { top?: Element; scope: Map<string, Element> }>();
  const masterOf = (id: string) => {
    let m = masterCache.get(id);
    if (!m) {
      const doc = masters.has(id) ? parse(masters.get(id)!.path) : undefined;
      m = { top: kids(kids(doc, 'Shapes')[0], 'Shape')[0], scope: new Map(Array.from(doc?.getElementsByTagNameNS('*', 'Shape') ?? []).map((e) => [e.getAttribute('ID') ?? '', e])) };
      masterCache.set(id, m);
    }
    return m;
  };
  const resolve = (el: Element, scope?: Map<string, Element>, n = 0, gone = new Set<string>()): Shape => {
    const master = el.getAttribute('Master');
    const m = master ? masterOf(master) : undefined;
    const ref = el.getAttribute('MasterShape');
    const base = m ? m.top : ref ? scope?.get(ref) : undefined;
    return {
      id: el.getAttribute('ID') ?? `x${n}`,
      el,
      base: base === el ? undefined : base,
      scope: m?.scope ?? scope,
      gone: m ? new Set(Array.from(el.getElementsByTagNameNS('*', 'Shape')).filter((c) => c.getAttribute('Del') === '1').map((c) => c.getAttribute('MasterShape') ?? '')) : gone,
      isInstance: !!m,
      name: (master && masters.get(master)?.name) || plainName(el.getAttribute('NameU') ?? el.getAttribute('Name') ?? base?.getAttribute('NameU')),
    };
  };
  const childrenOf = (s: Shape): Shape[] => {
    const mine = kids(s.el, 'Shapes')[0];
    const list = mine ? kids(mine, 'Shape') : kids(kids(s.base, 'Shapes')[0], 'Shape').filter((c) => !s.gone.has(c.getAttribute('ID') ?? ''));
    return list.filter((c) => c.getAttribute('Del') !== '1').map((c, i) => resolve(c, s.scope, i, s.gone));
  };
  const rowsOf = (el: Element | undefined, name: string) => kids(el, 'Section').filter((x) => x.getAttribute('N') === name && x.getAttribute('Del') !== '1').flatMap((x) => kids(x, 'Row'));
  /** Rows of a User or Property section, own values over inherited ones. */
  const namedRows = (s: Shape, name: string) => {
    const out = new Map<string, { value: string; label: string }>();
    for (const el of [s.base, s.el]) {
      for (const r of rowsOf(el, name)) {
        const key = r.getAttribute('N') ?? '';
        if (r.getAttribute('Del') === '1') out.delete(key);
        else out.set(key, { value: own(r, 'Value') ?? out.get(key)?.value ?? '', label: own(r, 'Label') ?? out.get(key)?.label ?? key });
      }
    }
    return out;
  };
  const linesOf = (s: Shape): string[] => {
    if (cell(s, 'HideText') === '1') return [];
    const t = kids(s.el, 'Text')[0] ?? kids(s.base, 'Text')[0];
    return (t?.textContent ?? '').split(/[\n\r\u2028\u2029\v]/).map((x) => x.replace(/[\s\u00a0\ufffc]+/g, ' ').trim()).filter(Boolean);
  };
  const isLine = (s: Shape) => cell(s, 'BeginX') !== undefined && cell(s, 'EndX') !== undefined;
  /** Does the shape itself put a line or a fill on the page? */
  const isDrawn = (s: Shape): boolean => {
    if ((s.el.getAttribute('Type') ?? s.base?.getAttribute('Type')) === 'Foreign') return true;
    const geo = new Map<string, Element[]>();
    for (const el of [s.base, s.el]) for (const g of kids(el, 'Section')) if (g.getAttribute('N') === 'Geometry') geo.set(g.getAttribute('IX') ?? '0', [...(geo.get(g.getAttribute('IX') ?? '0') ?? []), g]);
    const fill = styled(s, 'FillPattern', 'FillStyle') !== '0' && Number(styled(s, 'FillForegndTrans', 'FillStyle') ?? 0) < 1;
    const line = styled(s, 'LinePattern', 'LineStyle') !== '0';
    return [...geo.values()].some((parts) => {
      const last = parts[parts.length - 1];
      if (last.getAttribute('Del') === '1') return false;
      const flag = (n: string) => parts.reduce<string | undefined>((v, p) => own(p, n) ?? v, undefined) === '1';
      return !flag('NoShow') && ((fill && !flag('NoFill')) || (line && !flag('NoLine')));
    });
  };
  const matrixOf = (s: Shape, parent: Matrix): Matrix => {
    const [px, py, lx, ly, th] = ['PinX', 'PinY', 'LocPinX', 'LocPinY', 'Angle'].map((n) => val(s, n));
    const [fx, fy] = [cell(s, 'FlipX') === '1' ? -1 : 1, cell(s, 'FlipY') === '1' ? -1 : 1];
    const [cos, sin] = [Math.cos(th), Math.sin(th)];
    const m: Matrix = [cos * fx, sin * fx, -sin * fy, cos * fy, 0, 0];
    m[4] = px - m[0] * lx - m[2] * ly;
    m[5] = py - m[1] * lx - m[3] * ly;
    const [a, b, c, d, e, f] = parent;
    return [a * m[0] + c * m[1], b * m[0] + d * m[1], a * m[2] + c * m[3], b * m[2] + d * m[3], a * m[4] + c * m[5] + e, b * m[4] + d * m[5] + f];
  };
  const at = (m: Matrix, x: number, y: number) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

  const pageRels = relations(pagesPath);
  const pages: VisioPage[] = kids(parse(pagesPath), 'Page')
    .filter((p) => p.getAttribute('Background') !== '1')
    .flatMap((p) => {
      const path = pageRels.get(kids(p, 'Rel')[0]?.getAttributeNS(OREL, 'id') ?? '')?.target;
      if (!path || !files.has(path)) return [];
      const sheet = kids(p, 'PageSheet')[0];
      const hidden = rowsOf(sheet, 'Layer').filter((r) => own(r, 'Visible') === '0');
      return [{
        name: p.getAttribute('Name') ?? p.getAttribute('NameU') ?? 'Page',
        shapeCount: kids(kids(parse(path), 'Shapes')[0], 'Shape').length,
        path,
        width: Number(own(sheet, 'PageWidth')) || 8.5,
        height: Number(own(sheet, 'PageHeight')) || 11,
        hiddenLayers: new Set(hidden.map((r) => r.getAttribute('IX') ?? '')),
      }];
    });
  if (!pages.length) throw new Error('This Visio file has no drawing pages.');

  const read = (page: VisioPage): CanvasGraph => {
    const u = 1280 / page.width;
    const doc = parse(page.path)!;
    /** An element of the drawing. Everything inside a group that acts as one device belongs to it. */
    interface Item extends ShapeBox {
      type?: string;
      icon?: boolean;
      caption?: string;
    }
    const items: Item[] = [];
    const texts: ShapeText[] = [];
    const conns: Array<ShapeLine & { id: string }> = [];
    /** Which element a shape belongs to, for connectors glued to a part of a group. */
    const owner = new Map<string, string>();
    const Y = (y: number) => (page.height - y) * u;

    const bounds = (s: Shape, m: Matrix) => {
      const [w, h] = [val(s, 'Width'), val(s, 'Height')];
      const c = [at(m, 0, 0), at(m, w, 0), at(m, 0, h), at(m, w, h)];
      const [xs, ys] = [c.map((p) => p.x * u), c.map((p) => Y(p.y))];
      const [x, y] = [Math.min(...xs), Math.min(...ys)];
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    };
    const textAt = (s: Shape, m: Matrix) => {
      const has = cell(s, 'TxtPinX') !== undefined;
      const p = at(m, has ? val(s, 'TxtPinX') : val(s, 'Width') / 2, has ? val(s, 'TxtPinY') : val(s, 'Height') / 2);
      return { x: p.x * u, y: Y(p.y) };
    };
    interface Part {
      s: Shape;
      m: Matrix;
      lines: string[];
    }
    const partsOf = (s: Shape, m: Matrix): Part[] => [{ s, m, lines: linesOf(s) }, ...childrenOf(s).flatMap((c) => partsOf(c, matrixOf(c, m)))];
    const markerOf = (s: Shape): Rec | undefined => {
      const raw = namedRows(s, 'User').get('NetArch')?.value;
      try {
        return raw ? (JSON.parse(raw) as Rec) : undefined;
      } catch {
        return undefined; // edited by hand: read it as an ordinary shape
      }
    };
    /** Fills in what Shape Data says. Our own rows win over the stored record, because they may have been edited in Visio. */
    const withData = (s: Shape, record: Rec, mine: typeof NODE_DATA | null): Rec => {
      const extra: Array<{ key: string; value: string }> = [];
      for (const [key, r] of namedRows(s, 'Property')) {
        const path = mine ? mine.find(([k]) => k === key)?.[2] : FOREIGN_DATA[flat(r.label)] ?? FOREIGN_DATA[flat(key)];
        if (!r.value || r.value === '0' || !path || (path === 'ipConfig.mgmtIp' && !mine && !IP.test(r.value))) continue;
        if (path.startsWith('+')) extra.push({ key: path.slice(1), value: r.value });
        else if (path !== 'type') put(record, path, r.value);
      }
      if (extra.length) record.customFields = extra;
      return record;
    };

    const walk = (s: Shape, parent: Matrix) => {
      const layers = (cell(s, 'LayerMember') ?? '').split(';').filter(Boolean);
      if (layers.length && layers.every((l) => page.hiddenLayers.has(l))) return;
      const m = matrixOf(s, parent);
      const mark = markerOf(s);
      if (mark?.k === 'skip' || (!mark && /^(title block|border|legend)/i.test(s.name))) return;

      if (isLine(s)) {
        const [p, q] = [at(parent, val(s, 'BeginX'), val(s, 'BeginY')), at(parent, val(s, 'EndX'), val(s, 'EndY'))];
        const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        // Small texts at the ends of a cable are its port names, the rest is its label
        const tags = { srcPortName: '', dstPortName: '' };
        const label = partsOf(s, m)
          .flatMap((x) => {
            if (!x.lines.length || x.s === s) return x.lines;
            const t = textAt(x.s, x.m);
            const share = ((t.x / u - p.x) * (q.x - p.x) + (page.height - t.y / u - p.y) * (q.y - p.y)) / length ** 2;
            if (share > 0.25 && share < 0.75) return x.lines;
            tags[share <= 0.25 ? 'srcPortName' : 'dstPortName'] ||= x.lines.join(' ').slice(0, 24);
            return [];
          })
          .join(' ');
        const arrow = (n: string) => Number(styled(s, n, 'LineStyle') ?? 0) > 0; // "Themed" is no arrow
        const [b, e] = [arrow('BeginArrow'), arrow('EndArrow')];
        const back = b && !e && !mark; // an arrow at the start only: the link points the other way
        const hint: Rec = mark?.k === 'link' ? withData(s, { ...mark }, LINK_DATA) : { arrow: b && e ? 'both' : b || e ? 'forward' : 'none' };
        if (mark?.k === 'link') {
          const own = linesOf(s);
          const typed = own.join('\n') === mark.label ? mark.name : own[0]?.split(' · ')[0];
          const data = hint.interfaceName;
          // The label on the line and the Interface row can both be edited: the one that changed counts
          hint.name = typed && typed !== mark.name ? typed : typeof data === 'string' ? data : mark.name;
        } else {
          if (label && label.length <= 40) hint.name = label;
          else if (label) hint.notes = label;
          const [a, z] = back ? [tags.dstPortName, tags.srcPortName] : [tags.srcPortName, tags.dstPortName];
          if (a) hint.srcPortName = a;
          if (z) hint.dstPortName = z;
        }
        const ends = [{ x: p.x * u, y: Y(p.y) }, { x: q.x * u, y: Y(q.y) }];
        if (back) ends.reverse();
        conns.push({ id: back ? `-${s.id}` : s.id, x1: ends[0].x, y1: ends[0].y, x2: ends[1].x, y2: ends[1].y, hint });
        return;
      }

      const box = bounds(s, m);
      const parts = partsOf(s, m);
      const claim = (id: string) => parts.forEach((x) => owner.set(x.s.id, id));
      const isGroup = childrenOf(s).length > 0;
      if (mark?.k === 'note' || (!mark && /callout|comment|sticky|^note/i.test(s.name))) {
        const lines = parts.flatMap((x) => x.lines);
        if (lines.length) items.push({ id: s.id, ...box, lines, hint: { k: 'note', size: mark?.size ?? 12, color: mark?.color } });
        return;
      }
      if (mark?.k === 'zone' || namedRows(s, 'User').get('msvStructureType')?.value === 'Container') {
        const lines = parts.flatMap((x) => x.lines);
        items.push({ id: s.id, ...box, lines, hint: { k: 'zone', ...(mark ?? {}) } });
        return;
      }
      if (mark?.k === 'node') {
        const data = withData(s, structuredClone((mark.data ?? {}) as Rec), NODE_DATA);
        const lines = linesOf(s);
        const typedIp = lines.map((t) => t.match(IP)?.[0]).find(Boolean);
        const before = field(mark, 'data.ipConfig.mgmtIp');
        const dataName = String(data.name ?? mark.name ?? '');
        const name = lines[0] && lines[0] !== mark.name && !IP.test(lines[0]) ? lines[0] : dataName;
        if (typedIp && typedIp !== before) put(data, 'ipConfig.mgmtIp', typedIp);
        const dep = data.deployment;
        items.push({ id: s.id, ...box, lines: [name], hint: { k: 'node', type: mark.type, name, deployment: dep, data } });
        claim(s.id);
        return;
      }

      const names = [s.name, ...parts.slice(1).map((x) => x.s.name)].filter(Boolean);
      const known = byLabel.get(s.name.toLowerCase()) ?? names.map((n) => stencilType(n.toLowerCase())).find(Boolean);
      const labelled = parts.filter((x) => x.lines.length);
      if (isGroup) {
        const nested = parts.slice(1).filter((x) => x.s.isInstance && partsOf(x.s, x.m).some((y) => y.lines.length));
        const hasLines = parts.slice(1).some((x) => isLine(x.s) && x.s.isInstance);
        const one = !hasLines && nested.length < 2 && (s.isInstance ? nested.length === 0 || !!known : labelled.length <= 1 && nested.length === 0);
        if (!one) {
          // A plain grouping: read what is inside. Text of the group itself stays where it is drawn
          if (parts[0].lines.length) texts.push({ ...textAt(s, m), text: parts[0].lines.join(' ') });
          if (isDrawn(s)) items.push({ id: s.id, ...box, lines: [] });
          childrenOf(s).forEach((c) => walk(c, m));
          return;
        }
      }
      const pos = (x: Part) => textAt(x.s, x.m).y;
      const lines = labelled.sort((a, b) => pos(a) - pos(b)).flatMap((x) => x.lines);
      const drawn = !/text ?(block|box)/i.test(s.name) && parts.some((x) => isDrawn(x.s)) && box.w > 0 && box.h > 0;
      const data = withData(s, {}, null);
      const named = typeof data.name === 'string' ? data.name : undefined;
      if (!drawn) {
        const text = lines.join(' ');
        if (text && text.length <= 60) texts.push({ ...textAt(labelled[0].s, labelled[0].m), text });
        else if (text) items.push({ id: s.id, ...box, lines, hint: { k: 'note', size: 12 } });
        return;
      }
      if (!lines.length && named) lines.push(named);
      const type = lines.map((t) => matchTelcoLabel(t)).find(Boolean) ?? known;
      const ip = lines.map((t) => t.match(IP)?.[0]).find(Boolean);
      if (ip && !field(data, 'ipConfig.mgmtIp')) put(data, 'ipConfig.mgmtIp', ip);
      items.push({ id: s.id, ...box, lines, type, icon: !lines.length && !!known, caption: s.name, hint: Object.keys(data).length ? { data } : undefined });
      claim(s.id);
    };
    const top: Matrix = [1, 0, 0, 1, 0, 0];
    kids(kids(doc, 'Shapes')[0], 'Shape').forEach((el, i) => el.getAttribute('Del') !== '1' && walk(resolve(el, undefined, i), top));

    const area = (b: ShapeBox) => b.w * b.h;
    const holds = (o: ShapeBox, x: number, y: number) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h;
    const mid = (b: ShapeBox) => [b.x + b.w / 2, b.y + b.h / 2] as const;
    const inside = (i: ShapeBox, o: ShapeBox) => o !== i && area(o) > area(i) && holds(o, ...mid(i));
    const drop = new Set<Item>();
    const alias = (from: Item, to: Item) => {
      drop.add(from);
      for (const [k, v] of owner) if (v === from.id) owner.set(k, to.id);
      owner.set(from.id, to.id);
    };
    const live = () => items.filter((i) => !drop.has(i));
    const ours = items.some((i) => i.hint?.k === 'node');

    // A picture says what its card is. A card without its own text takes the texts on it
    for (const ic of ours ? [] : items.filter((i) => i.icon)) {
      const host = live().filter((b) => !b.icon && b.hint?.k === undefined && inside(ic, b) && area(b) < area(ic) * 40).sort((a, b) => area(a) - area(b))[0];
      if (host) {
        const rest = live().filter((b) => b !== ic && b.lines.length && inside(b, host));
        if (!host.lines.length && rest.length && rest.length <= 6 && rest.every((b) => !b.icon && !b.type)) {
          const on = [...rest.map((b) => ({ y: mid(b)[1], lines: b.lines })), ...texts.filter((t) => holds(host, t.x, t.y)).map((t) => ({ y: t.y, lines: [t.text] }))];
          host.lines = on.sort((a, b) => a.y - b.y).flatMap((b) => b.lines);
          rest.forEach((b) => alias(b, host));
          texts.splice(0, texts.length, ...texts.filter((t) => !holds(host, t.x, t.y)));
        }
        if (host.lines.length) {
          host.type ??= ic.type;
          alias(ic, host);
        }
        continue;
      }
      // A caption under or over the picture is its name
      const under = texts
        .map((t) => ({ t, dx: Math.abs(t.x - mid(ic)[0]), dy: Math.abs(t.y - mid(ic)[1]) }))
        .filter((q) => q.dx < Math.max(ic.w, 30) && q.dy < ic.h * 1.3 + 14)
        .sort((a, b) => a.dy - b.dy)[0];
      if (under) texts.splice(texts.indexOf(under.t), 1);
      ic.lines = [under?.t.text ?? ic.caption ?? ''].filter(Boolean);
    }

    // A small tag across the edge of a device is a port, not a device
    const ports = new Map<string, Item>();
    for (const b of ours ? [] : live().filter((i) => i.hint?.k === undefined && !i.icon)) {
      const host = live()
        .filter((o) => {
          if (o === b || o.hint?.k !== undefined || !o.lines.length || area(b) > area(o) * 0.12) return false;
          const touches = b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y;
          const within = b.x >= o.x && b.x + b.w <= o.x + o.w && b.y >= o.y && b.y + b.h <= o.y + o.h;
          const isZone = live().some((c) => c !== b && c.lines.length && inside(c, o) && area(c) > area(o) * 0.12);
          return touches && !within && !isZone;
        })
        .sort((p, q) => area(p) - area(q))[0];
      if (host) {
        ports.set(b.id, b);
        alias(b, host);
      }
    }

    // Connectors: glue first, then a port tag at the end of the line. The rest is found by position
    const glue = new Map<string, { from?: string; to?: string }>();
    const handles: Array<[string, string]> = [];
    for (const c of kids(kids(doc, 'Connects')[0], 'Connect')) {
      const id = c.getAttribute('FromSheet') ?? '';
      const cellName = c.getAttribute('FromCell') ?? '';
      const g = glue.get(id) ?? {};
      if (/^Begin/.test(cellName)) g.from ??= c.getAttribute('ToSheet') ?? undefined;
      else if (/^End/.test(cellName)) g.to ??= c.getAttribute('ToSheet') ?? undefined;
      else if (/^Controls/.test(cellName)) handles.push([id, c.getAttribute('ToSheet') ?? '']);
      glue.set(id, g);
    }
    const portAt = (x: number, y: number) => [...ports.values()].find((p) => x > p.x - 6 && x < p.x + p.w + 6 && y > p.y - 6 && y < p.y + p.h + 6)?.id;
    const portText = (id: string | undefined) => {
      const p = id ? ports.get(id) : undefined;
      if (!p) return {};
      const ip = p.lines.map((t) => t.match(IP)?.[0]).find(Boolean) ?? '';
      const own = p.lines.filter((t) => !IP.test(t));
      return { name: own.slice(0, own[1]?.startsWith('.') ? 2 : 1).join(''), ip };
    };
    const lines: ShapeLine[] = conns.map(({ id, ...l }) => {
      const back = id.startsWith('-');
      const g = glue.get(back ? id.slice(1) : id) ?? {};
      const [from, to] = back ? [g.to, g.from] : [g.from, g.to];
      const [a, b] = [from ?? portAt(l.x1, l.y1), to ?? portAt(l.x2, l.y2)];
      const [p, q] = [portText(a), portText(b)];
      const hint: Rec = { ...l.hint };
      if (p.name) hint.srcPortName = p.name;
      if (p.ip) hint.srcIp = p.ip;
      if (q.name) hint.dstPortName = q.name;
      if (q.ip) hint.dstIp = q.ip;
      return { ...l, srcId: a && (owner.get(a) ?? a), dstId: b && (owner.get(b) ?? b), hint };
    });

    // Visio's Ethernet and ring shapes reach their devices with handles instead of connectors
    for (const [f, t] of handles) {
      const [a, b] = [owner.get(f), owner.get(t)];
      if (!a || !b || a === b || lines.some((l) => (l.srcId === a && l.dstId === b) || (l.srcId === b && l.dstId === a))) continue;
      const p = portText(t);
      lines.push({ x1: 0, y1: 0, x2: 0, y2: 0, srcId: a, dstId: b, hint: { arrow: 'none', ...(p.name ? { dstPortName: p.name } : {}), ...(p.ip ? { dstIp: p.ip } : {}) } });
    }

    const boxes = live().map((i): ShapeBox => ({ id: i.id, x: i.x, y: i.y, w: i.w, h: i.h, lines: i.lines, hint: i.type && i.hint?.k === undefined ? { ...i.hint, type: i.type } : i.hint }));
    const g = shapesToGraph({ width: 1280, height: page.height * u, boxes, lines, texts, separateBoxes: true }, page.name);
    if (!g.nodes.length && !g.containers.length) throw new Error('This page has no labelled shapes to import.');
    if (!ours) separate(g);
    return g;
  };
  return { pages, read };
}
