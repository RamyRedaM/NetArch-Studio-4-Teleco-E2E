import {
  CanvasGraph,
  ProjectState,
  ValidationFinding,
  ViewMode,
} from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { getElementSvgMarkup } from '../data/svgIcons';
import { PLANE_STYLES } from '../data/interfaces';
import { arrowEnds, buildScene, LABEL_FONT } from './scene';
import { buildContainerlab } from './containerlab';
import { buildGnpy } from './gnpy';
import { buildNetboxFiles } from './netbox';
import { buildPdf, IconRenderer } from './pdfWriter';
import { writeZip } from './zipUtils';
import { buildPptx, escXml } from './pptxWriter';
import { buildVsdx } from './visioWriter';

export type ExportFormat = 'pdf' | 'pptx' | 'vsdx' | 'json' | 'xml' | 'drawio' | 'png' | 'png4x' | 'jpeg' | 'svg' | 'csv' | 'md' | 'html' | 'clipboard' | 'netbox' | 'containerlab' | 'gnpy';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const HEX = /^#[0-9a-f]{6}$/i;
const SANS = 'system-ui,sans-serif';
const MONO = 'ui-monospace,monospace';

/** The library icon as bare markup in a 64 x 64 space. */
function iconMarkup(type: string, state: ProjectState, isDark: boolean): string {
  const def = ELEMENT_MAP[type] ?? ELEMENT_MAP['pe-router'];
  return getElementSvgMarkup(def.iconKey, def.accentColor, def.shortCode, state.visualStyle === '2.5d', isDark)
    .replace(/^\s*<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');
}

/**
 * Generates a standalone vector SVG of the diagram (with CAD title block).
 */
export function buildDiagramSvg(
  graph: CanvasGraph,
  state: ProjectState,
  modeOverride?: ViewMode,
  bgOverride?: 'dark' | 'light'
): string {
  const mode = modeOverride ?? state.viewMode;
  const isDark = (bgOverride ?? state.theme) === 'dark';
  const bg = isDark ? '#0b111c' : '#ffffff';
  const txt = isDark ? '#f1f5f9' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#475569';
  const panel = isDark ? '#111927' : '#f8fafc';
  const edge = isDark ? '#24334b' : '#cbd5e1';
  const sc = buildScene(graph, mode);
  const viewW = Math.max(sc.width, 820);
  const viewH = sc.height + 54;
  const vx = sc.minX - (viewW - sc.width) / 2;

  const zones = graph.containers.map((c) => {
    const color = HEX.test(c.color) ? c.color : '#38bdf8';
    return `<g><rect x="${c.x}" y="${c.y}" width="${c.width}" height="${c.height}" rx="10" fill="${color}" fill-opacity="${isDark ? 0.08 : 0.07}" stroke="${color}" stroke-width="1.6" stroke-dasharray="6 4"/>
      <text x="${c.x + 12}" y="${c.y + 20}" font-family="${SANS}" font-size="12" font-weight="600" fill="${color}">${escXml(c.label)}</text></g>`;
  });
  const links = sc.links.map((l) => {
    const ends = arrowEnds(l);
    const heads = [ends.start, ends.end]
      .filter((t) => t.length)
      .map((t) => `<polygon points="${t.map((p) => `${p.x},${p.y}`).join(' ')}" fill="${l.color}"/>`);
    return `<g><path d="${l.pathD}" fill="none" stroke="${l.color}" stroke-width="${l.width}"${l.dash ? ` stroke-dasharray="${l.dash}"` : ''} stroke-linecap="round"/>${heads.join('')}</g>`;
  });
  const nodes = graph.nodes.map((n) => {
    const size = Math.min(10.5, (n.width - 6) / Math.max(1, n.name.length * 0.58));
    return `<g transform="translate(${n.x}, ${n.y})"><rect width="${n.width}" height="${n.height}" rx="9" fill="${panel}" stroke="${edge}" stroke-width="1.4"/>
      <g transform="translate(${n.width / 2 - 27}, 2) scale(0.84)">${iconMarkup(n.type, state, isDark)}</g>
      <text x="${n.width / 2}" y="${n.height - 17}" text-anchor="middle" font-family="${SANS}" font-size="${size.toFixed(2)}" font-weight="600" fill="${txt}">${escXml(n.name)}</text>
      <text x="${n.width / 2}" y="${n.height - 6}" text-anchor="middle" font-family="${MONO}" font-size="9" fill="${muted}">${escXml(sc.subLine(n))}</text></g>`;
  });
  // Labels are drawn after the nodes, so none can be hidden behind one
  const labels = sc.links.map(({ label: L, color }) => {
    const top = L.y - L.h / 2;
    const rows = L.lines.map(
      (t, i) => `<text x="${L.x}" y="${top + 10.2 + 10 * i}" text-anchor="middle" font-family="${MONO}" font-size="${LABEL_FONT}" font-weight="${i ? 400 : 600}" fill="${txt}">${escXml(t)}</text>`
    );
    return `<g><rect x="${L.x - L.w / 2}" y="${top}" width="${L.w}" height="${L.h}" rx="4" fill="${bg}" stroke="${color}" stroke-opacity="0.5"/>${rows.join('')}</g>`;
  });
  const notes = graph.annotations.map((a) => {
    const rows = a.text.split('\n').map((t, i) => `<tspan x="${a.x}" y="${a.y + i * a.fontSize * 1.3}">${escXml(t)}</tspan>`);
    return `<text font-family="${SANS}" font-size="${a.fontSize}" fill="${HEX.test(a.color ?? '') ? a.color : muted}">${rows.join('')}</text>`;
  });
  const ty = sc.minY + viewH - 46;
  const titleBlock = `<g><rect x="${vx + 16}" y="${ty}" width="${viewW - 32}" height="34" rx="6" fill="${isDark ? '#111927' : '#f1f5f9'}" stroke="${edge}"/>
    <text x="${vx + 28}" y="${ty + 21}" font-family="${SANS}" font-size="11.5" font-weight="700" fill="${txt}">${escXml(state.metadata.title)} · ${mode} (${escXml(graph.name)})</text>
    <text x="${vx + viewW - 28}" y="${ty + 21}" text-anchor="end" font-family="${MONO}" font-size="10" fill="${muted}">${escXml(state.metadata.customer)} · Rev ${escXml(state.metadata.revision)} · ${escXml(state.metadata.date)}</text></g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${sc.minY} ${viewW} ${viewH}" width="${Math.round(viewW)}" height="${Math.round(viewH)}">
    <rect x="${vx}" y="${sc.minY}" width="${viewW}" height="${viewH}" fill="${bg}"/>
    ${[...zones, ...links, ...nodes, ...labels, ...notes, titleBlock].join('\n    ')}
  </svg>`;
}

/** Renders library icons to sharp bitmaps, once per icon and background. */
function iconRenderer(state: ProjectState): IconRenderer {
  const cache = new Map<string, Promise<HTMLCanvasElement>>();
  return async (n, background) => {
    const key = `icon|${ELEMENT_MAP[n.type] ? n.type : 'pe-router'}|${background ?? 'clear'}`;
    let canvas = cache.get(key);
    if (!canvas) {
      canvas = renderSvgToCanvas(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">${iconMarkup(n.type, state, false)}</svg>`, 4, background);
      cache.set(key, canvas);
    }
    return { key, canvas: await canvas };
  };
}

export async function renderSvgToCanvas(
  svgString: string,
  scale = 2,
  bg: string | null = '#0b111c'
): Promise<HTMLCanvasElement> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const svgEl = doc.documentElement;
  const w = Number(svgEl.getAttribute('width') ?? 1200);
  const h = Number(svgEl.getAttribute('height') ?? 700);
  // Browsers refuse canvases beyond about 16k pixels a side: lower the scale instead of failing
  scale = Math.min(scale, 16000 / w, 16000 / h, Math.sqrt(2.4e8 / (w * h)));
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d')!;
      if (bg) {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize SVG diagram.'));
    };
    img.src = url;
  });
}

export function exportJson(state: ProjectState) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${slug(state.metadata.title)}.netarch.json`);
}

/** Every simple field of an object as XML attributes. */
const attrList = (o: object) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && typeof v !== 'object')
    .map(([k, v]) => `${k}="${escXml(v).replace(/\n/g, '&#10;')}"`)
    .join(' ');

/** All fields are written, so exporting and importing returns the same topology. */
export function buildNetarchXml(graph: CanvasGraph, state: ProjectState): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<netarch name="${escXml(graph.name)}" ${attrList(state.metadata)} viewMode="${state.viewMode}">
  <containers>
    ${graph.containers.map((c) => `<container ${attrList(c)} ${attrList(c.metadata)}/>`).join('\n    ')}
  </containers>
  <nodes>
    ${graph.nodes.map((n) => `<node ${attrList(n)} ${attrList(n.ipConfig)} ${attrList(n.specs)} customFields="${escXml(JSON.stringify(n.customFields))}"/>`).join('\n    ')}
  </nodes>
  <links>
    ${graph.links.map((l) => `<link ${attrList(l)}/>`).join('\n    ')}
  </links>
  <annotations>
    ${graph.annotations.map((a) => `<annotation ${attrList(a)}/>`).join('\n    ')}
  </annotations>
</netarch>`;
}

export function buildDrawioXml(graph: CanvasGraph): string {
  // Labels are HTML inside an XML attribute, so they are escaped twice
  const label = (...parts: string[]) => escXml(parts.filter(Boolean).map(escXml).join('<br>'));
  const geo = (x: number, y: number, w: number, h: number) => `<mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/>`;
  const pin = { N: [0.5, 0], S: [0.5, 1], W: [0, 0.5], E: [1, 0.5] };
  const cells = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>'];
  graph.containers.forEach((c) => {
    const color = HEX.test(c.color) ? c.color : '#38bdf8';
    cells.push(
      `<object label="${label(c.label)}" netarchKind="zone" containerType="${escXml(c.containerType)}" id="${escXml(c.id)}"><mxCell style="rounded=1;arcSize=4;html=1;whiteSpace=wrap;dashed=1;fillColor=${color};fillOpacity=8;strokeColor=${color};fontColor=${color};verticalAlign=top;align=left;spacingLeft=8;fontStyle=1;" vertex="1" parent="1">${geo(c.x, c.y, c.width, c.height)}</mxCell></object>`
    );
  });
  graph.nodes.forEach((n) => {
    cells.push(
      `<object label="${label(n.name, n.ipConfig.mgmtIp)}" netarchKind="node" netarchType="${escXml(n.type)}" deployment="${escXml(n.deployment)}" mgmtIp="${escXml(n.ipConfig.mgmtIp)}" id="${escXml(n.id)}"><mxCell style="rounded=1;whiteSpace=wrap;html=1;fillColor=#111927;fontColor=#f1f5f9;fontSize=11;strokeColor=${ELEMENT_MAP[n.type]?.accentColor ?? '#38bdf8'};" vertex="1" parent="1">${geo(n.x, n.y, n.width, n.height)}</mxCell></object>`
    );
  });
  graph.links.forEach((l) => {
    const st = PLANE_STYLES[l.plane] ?? PLANE_STYLES.User;
    const a = pin[l.sourcePort] ?? pin.E;
    const b = pin[l.targetPort] ?? pin.W;
    const { interfaceName, plane, protocol, capacity, mtu, latencyMs, vlanId, sourcePort, targetPort, routing, arrow, dashed } = l;
    const meta = attrList({ interfaceName, plane, protocol, capacity, mtu, latencyMs, vlanId, sourcePort, targetPort, routing, arrow, dashed });
    cells.push(
      `<object label="${label(l.interfaceName, l.capacity)}" ${meta} id="${escXml(l.id)}"><mxCell style="edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;fontSize=9;strokeWidth=2;strokeColor=${HEX.test(l.customColor ?? '') ? l.customColor : st.color};${dashed ? 'dashed=1;' : ''}startArrow=${arrow === 'both' ? 'block' : 'none'};endArrow=${arrow === 'none' ? 'none' : 'block'};startSize=4;endSize=4;exitX=${a[0]};exitY=${a[1]};entryX=${b[0]};entryY=${b[1]};" edge="1" parent="1" source="${escXml(l.sourceId)}" target="${escXml(l.targetId)}"><mxGeometry relative="1" as="geometry"/></mxCell></object>`
    );
  });
  graph.annotations.forEach((a) => {
    cells.push(
      `<object label="${label(...a.text.split('\n'))}" netarchKind="note" fontSize="${a.fontSize}" id="${escXml(a.id)}"><mxCell style="text;html=1;align=left;verticalAlign=top;fontSize=${a.fontSize};" vertex="1" parent="1">${geo(a.x, a.y - 12, Math.max(80, a.text.length * a.fontSize * 0.6), a.fontSize * 1.6)}</mxCell></object>`
    );
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="NetArchStudioPro"><diagram id="netarch" name="${escXml(graph.name)}"><mxGraphModel grid="1" page="0"><root>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`;
}

export function exportXml(graph: CanvasGraph, state: ProjectState, format: 'netarch' | 'drawio') {
  const xml = format === 'drawio' ? buildDrawioXml(graph) : buildNetarchXml(graph, state);
  triggerDownload(new Blob([xml], { type: 'application/xml' }), `${slug(state.metadata.title)}.${format}.xml`);
}

export function exportSvg(graph: CanvasGraph, state: ProjectState) {
  const svg = buildDiagramSvg(graph, state);
  triggerDownload(new Blob([svg], { type: 'image/svg+xml' }), `${slug(state.metadata.title)}.svg`);
}

export async function exportRaster(
  graph: CanvasGraph,
  state: ProjectState,
  format: 'png' | 'jpeg',
  scale = 2
) {
  const svg = buildDiagramSvg(graph, state, state.viewMode, format === 'jpeg' ? 'light' : state.theme);
  const canvas = await renderSvgToCanvas(svg, scale, format === 'jpeg' ? '#ffffff' : state.theme === 'dark' ? '#0b111c' : '#ffffff');
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, format === 'jpeg' ? 'image/jpeg' : 'image/png', 0.92));
  if (!blob) throw new Error('This diagram is too large to export as an image. Use SVG or PDF.');
  triggerDownload(blob, `${slug(state.metadata.title)}-${scale}x.${format === 'jpeg' ? 'jpg' : 'png'}`);
}

export async function copyPngToClipboard(graph: CanvasGraph, state: ProjectState): Promise<void> {
  const svg = buildDiagramSvg(graph, state, state.viewMode, state.theme);
  const canvas = await renderSvgToCanvas(svg, 2, state.theme === 'dark' ? '#0b111c' : '#ffffff');
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('Could not encode PNG.');
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

export function exportCsv(graph: CanvasGraph, state: ProjectState) {
  const header = 'Hostname,Type,Category,Standard,Deployment,Vendor,Mgmt IP,Loopback IP,VRF,VLAN,Slice,Capacity,Redundancy,vCPU,RAM GB,Cost USD';
  const rows = graph.nodes.map((n) =>
    [n.name, n.type, n.category, n.standardRef, n.deployment, n.vendor, n.ipConfig.mgmtIp, n.ipConfig.loopbackIp, n.ipConfig.vrf, n.ipConfig.vlans, n.ipConfig.sliceSnssai, n.specs.capacity, n.specs.redundancy, n.specs.vcpu, n.specs.ramGb, n.specs.unitCostUsd]
      .map((v) => String(v ?? ''))
      // Stops Excel from running a hostname such as "=cmd" as a formula
      .map((v) => `"${(/^[=+@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`)
      .join(',')
  );
  triggerDownload(new Blob(['\ufeff' + [header, ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${slug(state.metadata.title)}-ip-bom.csv`);
}

export function exportNetbox(graph: CanvasGraph, state: ProjectState): string {
  if (!graph.nodes.length) throw new Error('There are no nodes to export.');
  const enc = new TextEncoder();
  const files = buildNetboxFiles(graph);
  triggerDownload(new Blob([writeZip(files.map((f) => ({ name: f.name, data: enc.encode(f.text) }))) as BlobPart], { type: 'application/zip' }), `${slug(state.metadata.title)}-netbox.zip`);
  return `Exported ${files.length - 1} NetBox files. README.txt in the ZIP gives the import order.`;
}

export function exportContainerlab(graph: CanvasGraph, state: ProjectState): string {
  if (!graph.nodes.length) throw new Error('There are no nodes to export.');
  const lab = buildContainerlab(graph, state.metadata.title);
  triggerDownload(new Blob([lab.yaml], { type: 'text/yaml;charset=utf-8' }), `${slug(state.metadata.title)}.clab.yml`);
  return `Exported a lab with ${lab.routers} routers, ${lab.hosts} hosts and ${lab.links} links.${lab.skipped ? ` ${lab.skipped} radio link(s) left out.` : ''}`;
}

export function exportGnpy(graph: CanvasGraph, state: ProjectState): string {
  const g = buildGnpy(graph, state.metadata.title);
  const enc = new TextEncoder();
  const files = [['topology.json', g.topology], ['services.json', g.services], ['README.txt', g.readme]].map(([name, text]) => ({ name, data: enc.encode(text) }));
  triggerDownload(new Blob([writeZip(files) as BlobPart], { type: 'application/zip' }), `${slug(state.metadata.title)}-gnpy.zip`);
  return `Exported ${g.sites} optical sites and ${g.spans} spans for GNPy. README.txt gives the command.`;
}

export function exportMarkdownLld(graph: CanvasGraph, state: ProjectState, findings: ValidationFinding[]) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n.name]));
  const totalCost = graph.nodes.reduce((s, n) => s + (n.specs.unitCostUsd || 0), 0);
  const c = (v: unknown) => String(v ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
  const md = [
    `# ${state.metadata.title} — HLD / LLD Architecture Report`,
    '',
    `- **Customer:** ${state.metadata.customer}`,
    `- **Author:** ${state.metadata.author} · **Revision:** ${state.metadata.revision} · **Date:** ${state.metadata.date}`,
    `- **Nodes:** ${graph.nodes.length} · **Links:** ${graph.links.length} · **Est. BOM:** $${totalCost.toLocaleString()}`,
    `- **Standards Findings:** ${findings.filter((f) => f.severity === 'error').length} Errors, ${findings.filter((f) => f.severity === 'warning').length} Warnings`,
    '',
    '## IP Address Plan & Compute Inventory',
    '| Hostname | Type | Standard | Deployment | Mgmt IP | Loopback | VRF | Redundancy |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...graph.nodes.map((n) => `| ${[n.name, n.type, n.standardRef, n.deployment, n.ipConfig.mgmtIp, n.ipConfig.loopbackIp, n.ipConfig.vrf, n.specs.redundancy].map(c).join(' | ')} |`),
    '',
    '## Interface & Connectivity Matrix',
    '| Source | Interface | Target | Plane | Protocol | Capacity | MTU | Latency (ms) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...graph.links.map((l) => `| ${[byId.get(l.sourceId), l.interfaceName, byId.get(l.targetId), l.plane, l.protocol, l.capacity, l.mtu, l.latencyMs].map(c).join(' | ')} |`),
    '',
    '## Standards Compliance Audit',
    ...(findings.length === 0
      ? ['All 3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, Cloud-RAN, vRAN, AnyRAN, and MEF checks passed with 0 errors.']
      : findings.map((f) => `- **[${f.severity.toUpperCase()}] ${f.sdo} (${f.specRef}):** ${f.message}`)),
  ].join('\n');
  triggerDownload(new Blob([md], { type: 'text/markdown' }), `${slug(state.metadata.title)}-LLD.md`);
}

/** Multi-page vector PDF: HLD, LLD, full inventory, link matrix and standards audit. */
export async function exportPdf(graph: CanvasGraph, state: ProjectState, findings: ValidationFinding[]) {
  const bytes = await buildPdf(graph, state, findings, iconRenderer(state));
  triggerDownload(new Blob([bytes.slice()], { type: 'application/pdf' }), `${slug(state.metadata.title)}.pdf`);
}

/** Editable PowerPoint: native shapes and glued connectors for HLD and LLD, plus native tables. */
export async function exportPptx(graph: CanvasGraph, state: ProjectState, findings: ValidationFinding[]) {
  const bytes = await buildPptx(graph, state, findings, iconRenderer(state));
  triggerDownload(
    new Blob([bytes.slice()], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }),
    `${slug(state.metadata.title)}.pptx`
  );
}

/** Editable Visio drawing: an HLD and an LLD page with glued connectors, layers and Shape Data. */
export async function exportVsdx(graph: CanvasGraph, state: ProjectState) {
  const bytes = await buildVsdx(graph, state, iconRenderer(state));
  triggerDownload(new Blob([bytes.slice()], { type: 'application/vnd.ms-visio.drawing.main+xml' }), `${slug(state.metadata.title)}.vsdx`);
}

/**
 * Exports a self-contained single-file offline HTML deliverable embedding the diagram
 * (interactive SVG viewer + HLD/LLD table + standards compliance report).
 */
export function exportStandaloneHtml(
  graph: CanvasGraph,
  state: ProjectState,
  findings: ValidationFinding[]
) {
  const svgHld = buildDiagramSvg(graph, state, 'HLD', 'dark');
  const svgLld = buildDiagramSvg(graph, state, 'LLD', 'dark');
  const byId = new Map(graph.nodes.map((n) => [n.id, n.name]));
  const totalCost = graph.nodes.reduce((s, n) => s + (n.specs.unitCostUsd || 0), 0);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escXml(state.metadata.title)} — Offline HLD/LLD</title>
<style>
  body{margin:0;background:#0b111c;color:#f1f5f9;font-family:system-ui,-apple-system,sans-serif;line-height:1.45}
  header{display:flex;align-items:center;justify-content:space-between;padding:14px 24px;border-bottom:1px solid #24334b;background:#111927}
  button{background:#172235;color:#f1f5f9;border:1px solid #354b6e;padding:6px 14px;border-radius:6px;cursor:pointer;font-size:13px}
  button.active{background:#0284c7;border-color:#38bdf8}
  main{max-width:1400px;margin:0 auto;padding:24px}
  .frame{background:#111927;border:1px solid #24334b;border-radius:10px;padding:16px;overflow:auto}
  table{width:100%;border-collapse:collapse;font-size:12px;margin-top:12px}
  th,td{padding:8px 10px;border-bottom:1px solid #24334b;text-align:left}
  th{color:#94a3b8;font-weight:600}
  .mono{font-family:ui-monospace,monospace}
</style>
</head>
<body>
<header>
  <div><strong>${escXml(state.metadata.title)}</strong> · <span style="color:#94a3b8;font-size:12px">${escXml(state.metadata.customer)} · Rev ${escXml(state.metadata.revision)} · ${escXml(state.metadata.date)}</span></div>
  <div style="display:flex;gap:8px">
    <button id="bHld" class="active" onclick="show('hld')">HLD View</button>
    <button id="bLld" onclick="show('lld')">LLD View</button>
    <button onclick="window.print()">Print / PDF</button>
  </div>
</header>
<main>
  <div id="hld" class="frame">${svgHld}</div>
  <div id="lld" class="frame" style="display:none">${svgLld}</div>
  <h2 style="margin-top:28px;font-size:16px">IP Plan & Inventory (${graph.nodes.length} Nodes · Est. BOM $${totalCost.toLocaleString()})</h2>
  <div class="frame"><table><thead><tr><th>Hostname</th><th>Type</th><th>Standard</th><th>Deployment</th><th>Mgmt IP</th><th>VRF</th><th>Redundancy</th></tr></thead><tbody>
  ${graph.nodes.map((n) => `<tr><td>${escXml(n.name)}</td><td class="mono">${escXml(n.type)}</td><td>${escXml(n.standardRef)}</td><td>${escXml(n.deployment)}</td><td class="mono">${escXml(n.ipConfig.mgmtIp)}</td><td class="mono">${escXml(n.ipConfig.vrf)}</td><td>${escXml(n.specs.redundancy)}</td></tr>`).join('')}
  </tbody></table></div>
  <h2 style="margin-top:28px;font-size:16px">Interface Matrix (${graph.links.length} Links)</h2>
  <div class="frame"><table><thead><tr><th>Source</th><th>Interface</th><th>Target</th><th>Plane</th><th>Protocol</th><th>Capacity</th><th>MTU</th><th>Latency (ms)</th></tr></thead><tbody>
  ${graph.links.map((l) => `<tr><td>${escXml(byId.get(l.sourceId))}</td><td class="mono">${escXml(l.interfaceName)}</td><td>${escXml(byId.get(l.targetId))}</td><td>${escXml(l.plane)}</td><td>${escXml(l.protocol)}</td><td class="mono">${escXml(l.capacity)}</td><td class="mono">${l.mtu}</td><td class="mono">${l.latencyMs}</td></tr>`).join('')}
  </tbody></table></div>
  <h2 style="margin-top:28px;font-size:16px">Standards Compliance Audit (${findings.length} Findings)</h2>
  <div class="frame">${findings.length === 0 ? '<p style="color:#10b981;margin:0">0 Errors across 3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, Cloud-RAN, vRAN, AnyRAN, and MEF 3.0.</p>' : `<ul>${findings.map((f) => `<li><strong>[${f.severity.toUpperCase()}] ${escXml(f.sdo)} (${escXml(f.specRef)}):</strong> ${escXml(f.message)}</li>`).join('')}</ul>`}</div>
</main>
<script>function show(v){document.getElementById('hld').style.display=v==='hld'?'block':'none';document.getElementById('lld').style.display=v==='lld'?'block':'none';document.getElementById('bHld').className=v==='hld'?'active':'';document.getElementById('bLld').className=v==='lld'?'active':'';}</script>
</body></html>`;

  triggerDownload(new Blob([html], { type: 'text/html' }), `${slug(state.metadata.title)}-offline.html`);
}

function slug(s: string): string {
  return (s || 'netarch-project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'netarch-project';
}
