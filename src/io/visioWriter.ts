import { CanvasGraph, NetworkLink, NetworkNode, ProjectState, ViewMode } from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { IconRenderer } from './pdfWriter';
import { escXml } from './pptxWriter';
import { buildScene, LABEL_FONT, noteColor, SceneLink } from './scene';
import { writeZip } from './zipUtils';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xml:space="preserve"';
const VREL = 'http://schemas.microsoft.com/visio/2010/relationships';
const OREL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PREL = 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties';

/** Canvas pixels in one Visio inch. A standard node becomes 1.17 in wide. */
const PX = 96;
const MARGIN = 0.5;
const CARD = '#F8FAFC';
const TITLE_H = 0.6;

const num = (n: number) => String(Math.round(n * 1e6) / 1e6 || 0);
const cell = (n: string, v: string | number, f?: string, u?: string) =>
  `<Cell N="${n}" V="${typeof v === 'number' ? num(v) : escXml(v)}"${u ? ` U="${u}"` : ''}${f ? ` F="${escXml(f)}"` : ''}/>`;
const row = (cells: string, ix?: number, extra = '') => `<Row${extra}${ix !== undefined ? ` IX="${ix}"` : ''}>${cells}</Row>`;
const section = (n: string, rows: string, ix?: number) => (rows ? `<Section N="${n}"${ix !== undefined ? ` IX="${ix}"` : ''}>${rows}</Section>` : '');
const hex = (c: string, d = '#38BDF8') => (/^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : d);
const darken = (h: string) => `#${[1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.68).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

interface Font {
  pt: number;
  color: string;
  bold?: boolean;
}
const characters = (fonts: Font[]) =>
  section('Character', fonts.map((f, i) => row(cell('Font', 'Calibri') + cell('Color', f.color) + cell('Style', f.bold ? 1 : 0) + cell('Size', f.pt / 72, undefined, 'PT') + cell('ComplexScriptFont', 'Arial'), i)).join(''));
const paragraph = (align: 0 | 1 | 2) => section('Paragraph', row(cell('HorzAlign', align), 0));
/** Lines of text, each with its own character format. */
const text = (lines: Array<{ t: string; font: number }>) => (lines.length ? `<Text><pp IX="0"/>${lines.map((l, i) => `<cp IX="${l.font}"/>${escXml(l.t)}${i < lines.length - 1 ? '\n' : ''}`).join('')}</Text>` : '');

/** Shape Data: what a Visio user sees and can edit in the Shape Data window. */
function shapeData(rows: Array<[key: string, label: string, value: unknown]>): string {
  return section(
    'Property',
    rows
      .filter(([, , v]) => v !== undefined && v !== null && v !== '')
      .map(([k, label, v], i) => row(cell('Value', String(v), undefined, 'STR') + cell('Prompt', '') + cell('Label', label) + cell('Format', '') + cell('SortKey', String(i + 1).padStart(2, '0')) + cell('Type', 0) + cell('Invisible', 0) + cell('Verify', 0), undefined, ` N="${k}"`))
      .join('')
  );
}
/** Marks a shape as ours, so that an import restores every field, also those that Visio does not show. */
const marker = (o: object) => section('User', row(cell('Value', JSON.stringify(o), undefined, 'STR') + cell('Prompt', 'NetArch Studio data'), undefined, ' N="NetArch"'));

/** Shape Data rows, shared with the reader. The path says which field a row fills. */
export const NODE_DATA: Array<[key: string, label: string, path: string]> = [
  ['Hostname', 'Hostname', 'name'],
  ['ElementType', 'Element Type', 'type'],
  ['Vendor', 'Vendor', 'vendor'],
  ['Model', 'Model', 'model'],
  ['Deployment', 'Deployment', 'deployment'],
  ['Status', 'Status', 'status'],
  ['MgmtIPv4', 'Management IPv4', 'ipConfig.mgmtIp'],
  ['MgmtIPv6', 'Management IPv6', 'ipConfig.mgmtIpv6'],
  ['Loopback', 'Loopback IP', 'ipConfig.loopbackIp'],
  ['SignalingIP', 'Signaling IP', 'ipConfig.signalingIp'],
  ['UserPlaneIP', 'User Plane IP', 'ipConfig.userPlaneIp'],
  ['ASN', 'ASN', 'ipConfig.asn'],
  ['VRF', 'VRF', 'ipConfig.vrf'],
  ['VLANs', 'VLANs', 'ipConfig.vlans'],
  ['Slice', 'S-NSSAI', 'ipConfig.sliceSnssai'],
  ['Capacity', 'Capacity', 'specs.capacity'],
  ['Redundancy', 'Redundancy', 'specs.redundancy'],
  ['Software', 'Software Version', 'specs.swVersion'],
  ['Site', 'Site', 'specs.site'],
  ['DataCentre', 'Data Centre', 'specs.dc'],
  ['Rack', 'Rack', 'specs.rackId'],
  ['RackUnit', 'Rack Unit', 'specs.rackRu'],
  ['Standard', 'Standard Reference', 'standardRef'],
  ['Notes', 'Notes', 'notes'],
];
export const LINK_DATA: Array<[key: string, label: string, path: string]> = [
  ['Interface', 'Interface', 'interfaceName'],
  ['Plane', 'Plane', 'plane'],
  ['Protocol', 'Protocol', 'protocol'],
  ['Capacity', 'Capacity', 'capacity'],
  ['Utilization', 'Utilization (%)', 'utilizationPct'],
  ['MTU', 'MTU', 'mtu'],
  ['VLAN', 'VLAN', 'vlanId'],
  ['VRF', 'VRF', 'vrf'],
  ['QoS', 'QoS', 'qos'],
  ['Latency', 'Latency (ms)', 'latencyMs'],
  ['Distance', 'Distance (km)', 'distanceKm'],
  ['Media', 'Media', 'media'],
  ['SourcePort', 'Source Port', 'srcPortName'],
  ['SourceIP', 'Source IP', 'srcIp'],
  ['TargetPort', 'Target Port', 'dstPortName'],
  ['TargetIP', 'Target IP', 'dstIp'],
  ['Notes', 'Notes', 'notes'],
];
export const field = (o: object, path: string): unknown => path.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), o);

/** Fields that matter for a round trip. Position and ids belong to the drawing. */
function nodeRecord(n: NetworkNode): object {
  const { vendor, model, deployment, cloudPlatform, status, standardRef, notes, ipConfig, specs, customFields } = n;
  return { vendor, model, deployment, cloudPlatform, status, standardRef, notes, ipConfig, specs, customFields };
}
function linkRecord(l: NetworkLink): object {
  const { id: _i, sourceId: _s, targetId: _t, interfaceName, ...rest } = l;
  return { k: 'link', name: interfaceName, ...rest };
}

const PORT: Record<string, { ix: number; x: number; y: number }> = { N: { ix: 0, x: 0.5, y: 1 }, E: { ix: 1, x: 1, y: 0.5 }, S: { ix: 2, x: 0.5, y: 0 }, W: { ix: 3, x: 0, y: 0.5 } };
const CONNECTIONS = section(
  'Connection',
  Object.values(PORT)
    .map((p) => row(cell('X', '@X' + p.ix) + cell('Y', '@Y' + p.ix) + cell('DirX', 0) + cell('DirY', 0) + cell('Type', 0) + cell('AutoGen', 0) + cell('Prompt', ''), p.ix))
    .join('')
);
const connections = (w: number, h: number) =>
  Object.values(PORT).reduce((s, p) => s.replace(`V="@X${p.ix}"`, `V="${num(w * p.x)}" F="Width*${p.x}"`).replace(`V="@Y${p.ix}"`, `V="${num(h * p.y)}" F="Height*${p.y}"`), CONNECTIONS);

const RECT = section('Geometry', cell('NoFill', 0) + cell('NoLine', 0) + cell('NoShow', 0) + cell('NoSnap', 0) + [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].map(([x, y], i) => row(cell('X', x) + cell('Y', y), i + 1, ` T="${i ? 'RelLineTo' : 'RelMoveTo'}"`)).join(''), 0);

/** Position cells of a two-dimensional shape, given its top left corner on a page with y pointing up. */
const place = (x: number, top: number, w: number, h: number) =>
  cell('PinX', x + w / 2) + cell('PinY', top - h / 2) + cell('Width', w) + cell('Height', h) + cell('LocPinX', w / 2, 'Width*0.5') + cell('LocPinY', h / 2, 'Height*0.5') + cell('Angle', 0) + cell('FlipX', 0) + cell('FlipY', 0) + cell('ResizeMode', 0);

/** Route of a link in page inches. A curve is sampled, because Visio stores curves as splines. */
function routePoints(l: SceneLink): Array<{ x: number; y: number }> {
  const c = l.pathD.match(/M ([-\d.]+) ([-\d.]+) C ([-\d.]+) ([-\d.]+), ([-\d.]+) ([-\d.]+), ([-\d.]+) ([-\d.]+)/)?.slice(1).map(Number);
  if (c) {
    return Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      const u = 1 - t;
      const b = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
      return { x: b.reduce((s, k, j) => s + k * c[j * 2], 0), y: b.reduce((s, k, j) => s + k * c[j * 2 + 1], 0) };
    });
  }
  return l.points.filter((p, i, a) => !i || i === a.length - 1 || Math.hypot(p.x - a[i - 1].x, p.y - a[i - 1].y) > 0.5);
}

export async function buildVsdx(graph: CanvasGraph, state: ProjectState, icon: IconRenderer): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const m = state.metadata;
  const media = new Map<string, { file: string; data: Uint8Array }>();
  const pages: Array<{ name: string; w: number; h: number; layers: string[]; xml: string; images: string[] }> = [];

  for (const mode of ['HLD', 'LLD'] as ViewMode[]) {
    const sc = buildScene(graph, mode);
    const pageW = Math.max(sc.width / PX + MARGIN * 2, 8.5);
    const pageH = sc.height / PX + MARGIN * 2 + TITLE_H;
    const ox = (pageW - sc.width / PX) / 2;
    const X = (x: number) => ox + (x - sc.minX) / PX;
    const Y = (y: number) => pageH - MARGIN - TITLE_H - (y - sc.minY) / PX;
    const images: string[] = [];
    const layers = ['Title', 'Zones', 'Elements', 'Notes'];
    const layer = (name: string) => {
      if (!layers.includes(name)) layers.push(name);
      return cell('LayerMember', String(layers.indexOf(name)));
    };
    let id = 0;
    let shapes = '';
    let linkShapes = '';
    let connects = '';
    const open = (name: string, type = 'Shape') => {
      id++;
      return `<Shape ID="${id}" NameU="${escXml(name)}.${id}" IsCustomNameU="1" Name="${escXml(name)}.${id}" IsCustomName="1" Type="${type}" LineStyle="3" FillStyle="3" TextStyle="3">`;
    };
    const free = cell('ObjType', 4); // connectors do not route around it
    const inset = (v: number) => ['LeftMargin', 'RightMargin', 'TopMargin', 'BottomMargin'].map((k) => cell(k, v)).join('');
    const noShape = cell('FillPattern', 0) + cell('LinePattern', 0);

    // Title block
    const foot = [m.projectCode, m.customer, m.author, `Rev ${m.revision}`, m.date, m.confidentiality].filter(Boolean).join('  |  ');
    shapes += `${open('Title')}${place(MARGIN, pageH - MARGIN * 0.6, pageW - MARGIN * 2, 0.3)}${noShape}${free}${layer('Title')}${cell('VerticalAlign', 0)}${inset(0)}${marker({ k: 'skip' })}${characters([{ pt: 16, color: '#0F172A', bold: true }])}${paragraph(0)}${text([{ t: `${m.title} · ${mode}`, font: 0 }])}</Shape>`;
    shapes += `${open('Document details')}${place(MARGIN, pageH - MARGIN * 0.6 - 0.3, pageW - MARGIN * 2, 0.22)}${noShape}${free}${layer('Title')}${cell('VerticalAlign', 0)}${inset(0)}${marker({ k: 'skip' })}${characters([{ pt: 9, color: '#64748B' }])}${paragraph(0)}${text([{ t: foot, font: 0 }])}</Shape>`;

    // Largest first, so that a zone inside a zone stays on top
    for (const c of [...graph.containers].sort((a, b) => b.width * b.height - a.width * a.height)) {
      const col = hex(c.color);
      shapes += `${open('Zone')}${place(X(c.x), Y(c.y), c.width / PX, c.height / PX)}${cell('FillForegnd', col)}${cell('FillForegndTrans', 0.92)}${cell('LineColor', col)}${cell('LineWeight', 1.25 / 72, undefined, 'PT')}${cell('LinePattern', 2)}${cell('Rounding', 0.1)}${free}${layer('Zones')}${cell('VerticalAlign', 0)}${inset(6 / 72)}${marker({ k: 'zone', type: c.containerType, color: c.color, meta: c.metadata })}${characters([{ pt: 9, color: darken(col), bold: true }])}${paragraph(0)}${RECT}${text([{ t: c.label, font: 0 }])}</Shape>`;
    }

    const nodeId = new Map<string, number>();
    let nodeShapes = '';
    for (const n of graph.nodes) {
      const ic = await icon(n, CARD); // some viewers paint the clear parts of a picture blue
      if (!media.has(ic.key)) {
        const bin = atob(ic.canvas.toDataURL('image/png').split(',')[1] ?? '');
        media.set(ic.key, { file: `icon${media.size + 1}.png`, data: Uint8Array.from(bin, (ch) => ch.charCodeAt(0)) });
      }
      const file = media.get(ic.key)!.file;
      if (!images.includes(file)) images.push(file);
      const [w, h] = [n.width / PX, n.height / PX];
      const sub = sc.subLine(n);
      const name = n.name || n.type;
      const pt = Math.min(8, ((n.width - 6) / Math.max(1, name.length * 0.56)) * 0.75);
      const side = 50 / PX;
      const def = ELEMENT_MAP[n.type];
      // DisplayMode 1 keeps the card behind its icon, SelectMode 1 selects the whole element first
      nodeShapes += `${open(def?.shortCode ?? n.type, 'Group')}${place(X(n.x), Y(n.y), w, h)}${cell('FillForegnd', CARD)}${cell('LineColor', '#CBD5E1')}${cell('LineWeight', 0.9 / 72, undefined, 'PT')}${cell('Rounding', 0.07)}${cell('SelectMode', 1)}${cell('DisplayMode', 1)}${cell('IsTextEditTarget', 1)}${cell('ObjType', 1)}${layer('Elements')}${cell('VerticalAlign', 2)}${inset(2 / 72)}${shapeData(NODE_DATA.map(([k, l, p]) => [k, l, p === 'type' ? def?.label ?? n.type : field(n, p)]))}${marker({ k: 'node', type: n.type, name: n.name, data: nodeRecord(n) })}${connections(w, h)}${characters([{ pt, color: '#0F172A', bold: true }, { pt: 6.2, color: '#475569' }])}${paragraph(1)}${RECT}${text([{ t: name, font: 0 }, ...(sub ? [{ t: sub, font: 1 }] : [])])}`;
      const group = id;
      nodeId.set(n.id, group);
      nodeShapes += `<Shapes>${open('Icon', 'Foreign')}${cell('PinX', w / 2, `Sheet.${group}!Width*0.5`)}${cell('PinY', h - 3 / PX - side / 2)}${cell('Width', side)}${cell('Height', side)}${cell('LocPinX', side / 2, 'Width*0.5')}${cell('LocPinY', side / 2, 'Height*0.5')}${cell('Angle', 0)}${cell('FlipX', 0)}${cell('FlipY', 0)}${cell('ResizeMode', 0)}${cell('ImgOffsetX', 0)}${cell('ImgOffsetY', 0)}${cell('ImgWidth', side, 'Width*1')}${cell('ImgHeight', side, 'Height*1')}${noShape}${layer('Elements')}<ForeignData ForeignType="Bitmap" CompressionType="PNG"><Rel r:id="rId${images.indexOf(file) + 1}"/></ForeignData></Shape></Shapes></Shape>`;
    }

    for (const l of sc.links) {
      const k = l.link;
      const pts = routePoints(l).map((p) => ({ x: X(p.x), y: Y(p.y) }));
      const [a, b] = [pts[0], pts[pts.length - 1]];
      const [w, h] = [b.x - a.x, b.y - a.y];
      const [s, t] = [nodeId.get(l.src.id)!, nodeId.get(l.dst.id)!];
      const [sp, tp] = [PORT[k.sourcePort] ?? PORT.E, PORT[k.targetPort] ?? PORT.W];
      const glue = (sheet: number, ix: number) => `PAR(PNT(Sheet.${sheet}!Connections.X${ix + 1},Sheet.${sheet}!Connections.Y${ix + 1}))`;
      const [lx, ly] = [X(l.label.x) - a.x, Y(l.label.y) - a.y];
      const [lw, lh] = [l.label.w / PX, l.label.h / PX];
      const curved = k.routing === 'bezier';
      linkShapes +=
        open(`Link ${k.interfaceName}`) +
        cell('PinX', (a.x + b.x) / 2, 'GUARD((BeginX+EndX)/2)') + cell('PinY', (a.y + b.y) / 2, 'GUARD((BeginY+EndY)/2)') +
        cell('Width', w, 'GUARD(EndX-BeginX)') + cell('Height', h, 'GUARD(EndY-BeginY)') +
        cell('LocPinX', w / 2, 'GUARD(Width*0.5)') + cell('LocPinY', h / 2, 'GUARD(Height*0.5)') +
        cell('Angle', 0, 'GUARD(0DA)') + cell('FlipX', 0, 'GUARD(FALSE)') + cell('FlipY', 0, 'GUARD(FALSE)') + cell('ResizeMode', 0) +
        cell('BeginX', a.x, glue(s, sp.ix)) + cell('BeginY', a.y, glue(s, sp.ix)) + cell('EndX', b.x, glue(t, tp.ix)) + cell('EndY', b.y, glue(t, tp.ix)) +
        cell('BegTrigger', 2, `_XFTRIGGER(Sheet.${s}!EventXFMod)`) + cell('EndTrigger', 2, `_XFTRIGGER(Sheet.${t}!EventXFMod)`) +
        cell('TxtPinX', lx, 'SETATREF(Controls.TextPosition)') + cell('TxtPinY', ly, 'SETATREF(Controls.TextPosition.Y)') + cell('TxtWidth', lw) + cell('TxtHeight', lh) + cell('TxtLocPinX', lw / 2, 'TxtWidth*0.5') + cell('TxtLocPinY', lh / 2, 'TxtHeight*0.5') + cell('TxtAngle', 0) +
        cell('LineColor', hex(l.color)) + cell('LineWeight', Math.max(0.5, l.width * 0.6) / 72, undefined, 'PT') + cell('LinePattern', l.dash ? 2 : 1) +
        cell('BeginArrow', k.arrow === 'both' ? 4 : 0) + cell('EndArrow', k.arrow !== 'none' ? 4 : 0) + cell('BeginArrowSize', 1) + cell('EndArrowSize', 1) + cell('Rounding', 0) +
        cell('ObjType', 2) + cell('DynFeedback', 2) + cell('GlueType', 2) + cell('NoAlignBox', 1) + cell('NoLiveDynamics', 1) +
        // Moving a node makes Visio draw a new route in the same style
        cell('ShapeRouteStyle', k.routing === 'straight' ? 2 : 1) + cell('ConLineRouteExt', curved ? 2 : 1) + cell('ConFixedCode', 0) +
        layer(`Links: ${k.plane}`) + cell('VerticalAlign', 1) + cell('TextBkgnd', '#FFFFFF') + inset(0) +
        shapeData(LINK_DATA.map(([key, label, p]) => [key, label, field(k, p)])) + marker({ ...linkRecord(k), label: l.label.lines.join('\n') }) +
        section('Control', row(cell('X', lx) + cell('Y', ly) + cell('XDyn', lx, 'Controls.TextPosition') + cell('YDyn', ly, 'Controls.TextPosition.Y') + cell('XCon', 0) + cell('YCon', 0) + cell('CanGlue', 0) + cell('Prompt', 'Reposition Text'), undefined, ' N="TextPosition"')) +
        characters([{ pt: (LABEL_FONT - 0.6) * 0.75, color: '#0F172A', bold: true }, { pt: (LABEL_FONT - 0.6) * 0.75, color: '#0F172A' }]) + paragraph(1) +
        section('Geometry', cell('NoFill', 1) + cell('NoLine', 0) + cell('NoShow', 0) + cell('NoSnap', 0) + pts.map((p, i) => row(cell('X', p.x - a.x) + cell('Y', p.y - a.y), i + 1, ` T="${i ? 'LineTo' : 'MoveTo'}"`)).join(''), 0) +
        text(l.label.lines.map((line, i) => ({ t: line, font: i ? 1 : 0 }))) +
        '</Shape>';
      connects += `<Connect FromSheet="${id}" FromCell="BeginX" FromPart="9" ToSheet="${s}" ToCell="Connections.X${sp.ix + 1}" ToPart="${100 + sp.ix}"/><Connect FromSheet="${id}" FromCell="EndX" FromPart="12" ToSheet="${t}" ToCell="Connections.X${tp.ix + 1}" ToPart="${100 + tp.ix}"/>`;
    }

    shapes += linkShapes + nodeShapes; // lines pass behind the nodes, as on the canvas
    for (const a of graph.annotations) {
      const lines = a.text.split('\n');
      const w = (Math.max(...lines.map((t) => t.length)) * a.fontSize * 0.6) / PX;
      const h = (lines.length * a.fontSize * 1.4) / PX;
      shapes += `${open('Note')}${place(X(a.x), Y(a.y - a.fontSize), Math.max(w, 0.2), h)}${noShape}${free}${layer('Notes')}${cell('VerticalAlign', 0)}${inset(0)}${marker({ k: 'note', size: a.fontSize, color: noteColor(a) })}${characters([{ pt: a.fontSize * 0.75, color: noteColor(a) ?? '#334155' }])}${paragraph(0)}${text(lines.map((t) => ({ t, font: 0 })))}</Shape>`;
    }
    pages.push({ name: mode, w: pageW, h: pageH, layers, images, xml: `${HEAD}<PageContents ${NS}><Shapes>${shapes}</Shapes>${connects ? `<Connects>${connects}</Connects>` : ''}</PageContents>` });
  }

  const pageList = pages
    .map((p, i) => {
      const layers = section('Layer', p.layers.map((n, ix) => row(cell('Name', n) + cell('Color', 255) + cell('Status', 0) + cell('Visible', 1) + cell('Print', 1) + cell('Active', 0) + cell('Lock', 0) + cell('Snap', 1) + cell('Glue', 1) + cell('NameUniv', n) + cell('ColorTrans', 0), ix)).join(''));
      const sheet =
        cell('PageWidth', p.w) + cell('PageHeight', p.h) + cell('ShdwOffsetX', 0.125) + cell('ShdwOffsetY', -0.125) + cell('PageScale', 1, undefined, 'IN_F') + cell('DrawingScale', 1, undefined, 'IN_F') +
        cell('DrawingSizeType', 3) + cell('DrawingScaleType', 0) + cell('InhibitSnap', 0) + cell('DrawingResizeType', 1) +
        // Print on one sheet, whatever the size of the drawing
        cell('OnPage', 1) + cell('PagesX', 1) + cell('PagesY', 1) + cell('PrintPageOrientation', p.w > p.h ? 2 : 1);
      return `<Page ID="${i}" NameU="${p.name}" IsCustomNameU="1" Name="${p.name}" IsCustomName="1" ViewScale="-1" ViewCenterX="${num(p.w / 2)}" ViewCenterY="${num(p.h / 2)}"><PageSheet LineStyle="0" FillStyle="0" TextStyle="0">${sheet}${layers}</PageSheet><Rel r:id="rId${i + 1}"/></Page>`;
    })
    .join('');

  const rels = (items: Array<[string, string]>) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${type}" Target="${target}"/>`).join('')}</Relationships>`;
  const over = (part: string, type: string) => `<Override PartName="/${part}" ContentType="application/${type}"/>`;
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const parts: Array<[string, string]> = [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${over('visio/document.xml', 'vnd.ms-visio.drawing.main+xml')}${over('visio/pages/pages.xml', 'vnd.ms-visio.pages+xml')}${pages.map((_, i) => over(`visio/pages/page${i + 1}.xml`, 'vnd.ms-visio.page+xml')).join('')}${over('docProps/core.xml', 'vnd.openxmlformats-package.core-properties+xml')}${over('docProps/app.xml', 'vnd.openxmlformats-officedocument.extended-properties+xml')}</Types>`],
    ['_rels/.rels', rels([[`${VREL}/document`, 'visio/document.xml'], [PREL, 'docProps/core.xml'], [`${OREL}/extended-properties`, 'docProps/app.xml']])],
    ['docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escXml(m.title)}</dc:title><dc:creator>${escXml(m.author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`],
    ['docProps/app.xml', `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>NetArch Studio</Application></Properties>`],
    ['visio/document.xml', documentXml()],
    ['visio/_rels/document.xml.rels', rels([[`${VREL}/pages`, 'pages/pages.xml']])],
    ['visio/pages/pages.xml', `${HEAD}<Pages ${NS}>${pageList}</Pages>`],
    ['visio/pages/_rels/pages.xml.rels', rels(pages.map((_, i) => [`${VREL}/page`, `page${i + 1}.xml`]))],
  ];
  pages.forEach((p, i) => {
    parts.push([`visio/pages/page${i + 1}.xml`, p.xml]);
    if (p.images.length) parts.push([`visio/pages/_rels/page${i + 1}.xml.rels`, rels(p.images.map((f) => [`${OREL}/image`, `../media/${f}`]))]);
  });
  return writeZip([
    ...parts.map(([name, data]) => ({ name, data: enc.encode(data) })),
    ...[...media.values()].map((v) => ({ name: `visio/media/${v.file}`, data: v.data })),
  ]);
}

/** Document settings and the base styles every Visio file has. Cells that are not listed default to 0. */
function documentXml(): string {
  const base =
    'EnableLineProps=1 EnableFillProps=1 EnableTextProps=1 HideForApply=0 LineWeight=0.01041666666667 LineColor=0 LinePattern=1 Rounding=0 EndArrowSize=2 BeginArrow=0 EndArrow=0 LineCap=0 BeginArrowSize=2 LineColorTrans=0 CompoundType=0 FillForegnd=1 FillBkgnd=0 FillPattern=1 ShdwForegnd=0 ShdwPattern=0 FillForegndTrans=0 FillBkgndTrans=0 ShdwForegndTrans=0 LeftMargin=0 RightMargin=0 TopMargin=0 BottomMargin=0 VerticalAlign=1 TextBkgnd=0 DefaultTabStop=0.5 TextDirection=0 TextBkgndTrans=0 HideText=0 ObjType=0 LangID=en-US SelectMode=1 DisplayMode=2 IsDropTarget=0 IsSnapTarget=1 IsTextEditTarget=1 DropOnPageScale=1 LineJumpCode=1 LineToNodeX=0.125 LineToNodeY=0.125 BlockSizeX=0.25 BlockSizeY=0.25 AvenueSizeX=0.375 AvenueSizeY=0.375 LineToLineX=0.125 LineToLineY=0.125 LineJumpFactorX=0.66666666666667 LineJumpFactorY=0.66666666666667 PageLeftMargin=0.25 PageRightMargin=0.25 PageTopMargin=0.25 PageBottomMargin=0.25 ScaleX=1 ScaleY=1 PagesX=1 PagesY=1 PrintPageOrientation=1 PaperKind=1 PaperSource=7'
      .split(' ')
      .map((p) => cell(...(p.split('=') as [string, string])))
      .join('') +
    section('Character', row(cell('Font', 'Calibri') + cell('Color', 0) + cell('Style', 0) + cell('Case', 0) + cell('Pos', 0) + cell('FontScale', 1) + cell('Size', 0.16666666666667) + cell('LangID', 'en-US'), 0)) +
    section('Paragraph', row(cell('IndFirst', 0) + cell('IndLeft', 0) + cell('IndRight', 0) + cell('SpLine', -1.2) + cell('SpBefore', 0) + cell('SpAfter', 0) + cell('HorzAlign', 1) + cell('Bullet', 0), 0));
  const style = (id: number, name: string, parent: number | null, cells: string) => `<StyleSheet ID="${id}" NameU="${name}" IsCustomNameU="1" Name="${name}" IsCustomName="1"${parent === null ? '' : ` LineStyle="${parent}" FillStyle="${parent}" TextStyle="${parent}"`}>${cells}</StyleSheet>`;
  const on = cell('EnableLineProps', 1) + cell('EnableFillProps', 1) + cell('EnableTextProps', 1) + cell('HideForApply', 0);
  return `${HEAD}<VisioDocument ${NS}><DocumentSettings TopPage="0" DefaultTextStyle="3" DefaultLineStyle="3" DefaultFillStyle="3" DefaultGuideStyle="4"><GlueSettings>9</GlueSettings><SnapSettings>295</SnapSettings><SnapExtensions>34</SnapExtensions><SnapAngles/><DynamicGridEnabled>1</DynamicGridEnabled><ProtectStyles>0</ProtectStyles><ProtectShapes>0</ProtectShapes><ProtectMasters>0</ProtectMasters><ProtectBkgnds>0</ProtectBkgnds></DocumentSettings><FaceNames><FaceName NameU="Calibri"/><FaceName NameU="Arial"/></FaceNames><StyleSheets>${style(0, 'No Style', null, base)}${style(1, 'Text Only', 3, on + cell('FillPattern', 0) + cell('LinePattern', 0))}${style(2, 'None', 3, on + cell('FillPattern', 0) + cell('LinePattern', 0))}${style(3, 'Normal', 0, on)}${style(4, 'Guide', 3, on + cell('LinePattern', 23))}</StyleSheets></VisioDocument>`;
}
