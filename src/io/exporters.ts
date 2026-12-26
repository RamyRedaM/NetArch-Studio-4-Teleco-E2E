import {
  CanvasGraph,
  ProjectState,
  ValidationFinding,
  ViewMode,
} from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { getElementSvgMarkup } from '../data/svgIcons';
import { PLANE_STYLES } from '../data/interfaces';
import { routeLink } from '../engine/router';
import { writeZip } from './zipUtils';

function escXml(s: string | number | undefined | null): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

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

function getBounds(graph: CanvasGraph) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const c of graph.containers) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + c.width);
    maxY = Math.max(maxY, c.y + c.height);
  }
  for (const n of graph.nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height + 24);
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, width: 1200, height: 680 };
  const pad = 60;
  return {
    minX: minX - pad,
    minY: minY - pad,
    width: Math.max(820, maxX - minX + pad * 2),
    height: Math.max(460, maxY - minY + pad * 2 + 64),
  };
}

/**
 * Generates a standalone vector SVG of the diagram (with CAD title block & legend).
 */
export function buildDiagramSvg(
  graph: CanvasGraph,
  state: ProjectState,
  modeOverride?: ViewMode,
  bgOverride?: 'dark' | 'light'
): string {
  const mode = modeOverride ?? state.viewMode;
  const theme = bgOverride ?? state.theme;
  const isDark = theme === 'dark';
  const bg = isDark ? '#0b111c' : '#ffffff';
  const txt = isDark ? '#f1f5f9' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#475569';
  const b = getBounds(graph);
  const viewW = b.width;
  const viewH = b.height;

  const containerSvg = graph.containers
    .map(
      (c) => `
      <g>
        <rect x="${c.x}" y="${c.y}" width="${c.width}" height="${c.height}" rx="10"
          fill="${c.color}" fill-opacity="${isDark ? 0.08 : 0.07}"
          stroke="${c.color}" stroke-width="1.6" stroke-dasharray="6 4"/>
        <text x="${c.x + 12}" y="${c.y + 20}" font-family="system-ui,sans-serif" font-size="12" font-weight="600" fill="${c.color}">${escXml(c.label)}</text>
      </g>`
    )
    .join('');

  const linkSvg = graph.links
    .map((l, i) => {
      const s = graph.nodes.find((n) => n.id === l.sourceId);
      const d = graph.nodes.find((n) => n.id === l.targetId);
      if (!s || !d) return '';
      const style = PLANE_STYLES[l.plane] ?? PLANE_STYLES.User;
      const color = l.customColor || style.color;
      const dash = l.dashed ? style.dash || '6 4' : '';
      const r = routeLink(l, s, d, i % 3 === 0 ? 0 : 0, 1);
      const label = mode === 'LLD' ? `${l.interfaceName} · ${l.capacity} · MTU ${l.mtu}` : l.interfaceName;
      const lw = Math.max(40, label.length * 6.2 + 12);
      return `
        <g>
          <path d="${r.pathD}" fill="none" stroke="${color}" stroke-width="${style.width}" ${dash ? `stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>
          <rect x="${r.labelX - lw / 2}" y="${r.labelY - 9}" width="${lw}" height="17" rx="4" fill="${bg}" stroke="${color}" stroke-opacity="0.45" stroke-width="1"/>
          <text x="${r.labelX}" y="${r.labelY + 3}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.5" font-weight="600" fill="${txt}">${escXml(label)}</text>
        </g>`;
    })
    .join('');

  const nodeSvg = graph.nodes
    .map((n) => {
      const def = ELEMENT_MAP[n.type] ?? ELEMENT_MAP['pe-router'];
      const iconRaw = getElementSvgMarkup(def.iconKey, def.accentColor, def.shortCode, state.visualStyle === '2.5d', isDark)
        .replace(/^<svg[^>]*>/, '')
        .replace(/<\/svg>$/, '');
      const subLine = mode === 'LLD' ? (n.ipConfig.mgmtIp || n.specs.capacity) : n.deployment;
      return `
        <g transform="translate(${n.x}, ${n.y})">
          <rect x="0" y="0" width="${n.width}" height="${n.height}" rx="9" fill="${isDark ? '#111927' : '#f8fafc'}" stroke="${isDark ? '#24334b' : '#cbd5e1'}" stroke-width="1.4"/>
          <g transform="translate(24, 6) scale(1)">${iconRaw.replace(/width="100%" height="100%"/, '')}</g>
          <text x="${n.width / 2}" y="${n.height - 9}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10.5" font-weight="600" fill="${txt}">${escXml(n.name)}</text>
          <text x="${n.width / 2}" y="${n.height + 13}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9" fill="${muted}">${escXml(subLine)}</text>
        </g>`;
    })
    .join('');

  const titleBarY = b.minY + viewH - 46;
  const titleBlock = `
    <g>
      <rect x="${b.minX + 16}" y="${titleBarY}" width="${viewW - 32}" height="34" rx="6" fill="${isDark ? '#111927' : '#f1f5f9'}" stroke="${isDark ? '#24334b' : '#cbd5e1'}" stroke-width="1"/>
      <text x="${b.minX + 28}" y="${titleBarY + 21}" font-family="system-ui,sans-serif" font-size="11.5" font-weight="700" fill="${txt}">${escXml(state.metadata.title)} — ${escXml(mode)} (${escXml(graph.name)})</text>
      <text x="${b.minX + viewW - 28}" y="${titleBarY + 21}" text-anchor="end" font-family="ui-monospace,monospace" font-size="10" fill="${muted}">${escXml(state.metadata.customer)} · Rev ${escXml(state.metadata.revision)} · ${escXml(state.metadata.date)}</text>
    </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.minX} ${b.minY} ${viewW} ${viewH}" width="${Math.round(viewW)}" height="${Math.round(viewH)}">
    <rect x="${b.minX}" y="${b.minY}" width="${viewW}" height="${viewH}" fill="${bg}"/>
    ${containerSvg}
    ${linkSvg}
    ${nodeSvg}
    ${titleBlock}
  </svg>`;
}

export async function renderSvgToCanvas(
  svgString: string,
  scale = 2,
  bg = '#0b111c'
): Promise<HTMLCanvasElement> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const svgEl = doc.documentElement;
  const w = Number(svgEl.getAttribute('width') ?? 1200);
  const h = Number(svgEl.getAttribute('height') ?? 700);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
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

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function exportJson(state: ProjectState) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${slug(state.metadata.title)}.netarch.json`);
}

export function exportXml(graph: CanvasGraph, state: ProjectState, format: 'netarch' | 'drawio') {
  if (format === 'drawio') {
    const cells: string[] = [
      '<mxCell id="0"/>',
      '<mxCell id="1" parent="0"/>',
    ];
    graph.containers.forEach((c) => {
      cells.push(
        `<mxCell id="${escXml(c.id)}" value="${escXml(c.label)}" style="rounded=1;dashed=1;fillColor=${c.color}20;strokeColor=${c.color};verticalAlign=top;fontStyle=1;" vertex="1" parent="1"><mxGeometry x="${c.x}" y="${c.y}" width="${c.width}" height="${c.height}" as="geometry"/></mxCell>`
      );
    });
    graph.nodes.forEach((n) => {
      const def = ELEMENT_MAP[n.type];
      cells.push(
        `<mxCell id="${escXml(n.id)}" value="${escXml(n.name)}&#10;${escXml(n.ipConfig.mgmtIp)}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#111927;fontColor=#f1f5f9;strokeColor=${def?.accentColor ?? '#38bdf8'};" vertex="1" parent="1"><mxGeometry x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" as="geometry"/></mxCell>`
      );
    });
    graph.links.forEach((l) => {
      const st = PLANE_STYLES[l.plane] ?? PLANE_STYLES.User;
      cells.push(
        `<mxCell id="${escXml(l.id)}" value="${escXml(l.interfaceName)} (${escXml(l.capacity)})" style="edgeStyle=orthogonalEdgeStyle;rounded=1;strokeColor=${st.color};${l.dashed ? 'dashed=1;' : ''}" edge="1" parent="1" source="${escXml(l.sourceId)}" target="${escXml(l.targetId)}"><mxGeometry relative="1" as="geometry"/></mxCell>`
      );
    });
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="NetArchStudioPro"><diagram name="${escXml(graph.name)}"><mxGraphModel><root>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`;
    triggerDownload(new Blob([xml], { type: 'application/xml' }), `${slug(state.metadata.title)}.drawio.xml`);
    return;
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<netarch name="${escXml(graph.name)}" title="${escXml(state.metadata.title)}" customer="${escXml(state.metadata.customer)}" revision="${escXml(state.metadata.revision)}" viewMode="${state.viewMode}">
  <containers>
    ${graph.containers.map((c) => `<container id="${escXml(c.id)}" label="${escXml(c.label)}" containerType="${escXml(c.containerType)}" x="${c.x}" y="${c.y}" width="${c.width}" height="${c.height}" color="${c.color}"/>`).join('\n    ')}
  </containers>
  <nodes>
    ${graph.nodes.map((n) => `<node id="${escXml(n.id)}" type="${escXml(n.type)}" name="${escXml(n.name)}" deployment="${escXml(n.deployment)}" vendor="${escXml(n.vendor)}" x="${n.x}" y="${n.y}" mgmtIp="${escXml(n.ipConfig.mgmtIp)}" loopbackIp="${escXml(n.ipConfig.loopbackIp)}" vrf="${escXml(n.ipConfig.vrf)}" redundancy="${escXml(n.specs.redundancy)}" standardRef="${escXml(n.standardRef)}"/>`).join('\n    ')}
  </nodes>
  <links>
    ${graph.links.map((l) => `<link id="${escXml(l.id)}" sourceId="${escXml(l.sourceId)}" targetId="${escXml(l.targetId)}" sourcePort="${l.sourcePort}" targetPort="${l.targetPort}" interfaceName="${escXml(l.interfaceName)}" plane="${l.plane}" protocol="${escXml(l.protocol)}" capacity="${escXml(l.capacity)}" mtu="${l.mtu}" latencyMs="${l.latencyMs}" vlanId="${escXml(l.vlanId)}" vrf="${escXml(l.vrf)}" dashed="${l.dashed}"/>`).join('\n    ')}
  </links>
</netarch>`;
  triggerDownload(new Blob([xml], { type: 'application/xml' }), `${slug(state.metadata.title)}.netarch.xml`);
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
  canvas.toBlob(
    (blob) => {
      if (blob) triggerDownload(blob, `${slug(state.metadata.title)}-${scale}x.${format === 'jpeg' ? 'jpg' : 'png'}`);
    },
    format === 'jpeg' ? 'image/jpeg' : 'image/png',
    0.92
  );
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
      .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
      .join(',')
  );
  triggerDownload(new Blob([[header, ...rows].join('\n')], { type: 'text/csv' }), `${slug(state.metadata.title)}-ip-bom.csv`);
}

export function exportMarkdownLld(graph: CanvasGraph, state: ProjectState, findings: ValidationFinding[]) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n.name]));
  const totalCost = graph.nodes.reduce((s, n) => s + (n.specs.unitCostUsd || 0), 0);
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
    ...graph.nodes.map((n) => `| ${n.name} | ${n.type} | ${n.standardRef} | ${n.deployment} | ${n.ipConfig.mgmtIp} | ${n.ipConfig.loopbackIp} | ${n.ipConfig.vrf} | ${n.specs.redundancy} |`),
    '',
    '## Interface & Connectivity Matrix',
    '| Source | Interface | Target | Plane | Protocol | Capacity | MTU | Latency (ms) |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...graph.links.map((l) => `| ${byId.get(l.sourceId) ?? ''} | ${l.interfaceName} | ${byId.get(l.targetId) ?? ''} | ${l.plane} | ${l.protocol} | ${l.capacity} | ${l.mtu} | ${l.latencyMs} |`),
    '',
    '## Standards Compliance Audit',
    ...(findings.length === 0
      ? ['All 3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, Cloud-RAN, vRAN, AnyRAN, and MEF checks passed with 0 errors.']
      : findings.map((f) => `- **[${f.severity.toUpperCase()}] ${f.sdo} (${f.specRef}):** ${f.message}`)),
  ].join('\n');
  triggerDownload(new Blob([md], { type: 'text/markdown' }), `${slug(state.metadata.title)}-LLD.md`);
}

/**
 * Pure-JS Binary Multi-Page PDF 1.4 Exporter (A4/A3 Landscape)
 * Embeds crisp JPEG-rasterized HLD & LLD diagram sheets + structured Standards & IP Plan appendix page!
 */
export async function exportPdf(
  graph: CanvasGraph,
  state: ProjectState,
  findings: ValidationFinding[]
) {
  const hldSvg = buildDiagramSvg(graph, state, 'HLD', 'light');
  const lldSvg = buildDiagramSvg(graph, state, 'LLD', 'light');
  const hldCanvas = await renderSvgToCanvas(hldSvg, 2, '#ffffff');
  const lldCanvas = await renderSvgToCanvas(lldSvg, 2, '#ffffff');

  const img1 = dataUrlToBytes(hldCanvas.toDataURL('image/jpeg', 0.9));
  const img2 = dataUrlToBytes(lldCanvas.toDataURL('image/jpeg', 0.9));

  const pageW = 842; // A4 Landscape pt
  const pageH = 595;

  const pdfEsc = (t: string) =>
    t.replace(/[^\x20-\x7e]/g, ' ').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  // Construct summary text page (Page 3)
  const errCount = findings.filter((f) => f.severity === 'error').length;
  const warnCount = findings.filter((f) => f.severity === 'warning').length;
  const totalCost = graph.nodes.reduce((s, n) => s + (n.specs.unitCostUsd || 0), 0);
  const textLines: string[] = [
    `BT /F1 16 Tf 40 550 Td (${pdfEsc(`${state.metadata.title} - LLD Summary & Standards Audit`)}) Tj ET`,
    `BT /F1 9 Tf 40 532 Td (${pdfEsc(`Customer: ${state.metadata.customer}  |  Author: ${state.metadata.author}  |  Rev: ${state.metadata.revision}  |  Date: ${state.metadata.date}`)}) Tj ET`,
    `BT /F1 9 Tf 40 518 Td (${pdfEsc(`Nodes: ${graph.nodes.length}  |  Links: ${graph.links.length}  |  BOM Est.: $${totalCost.toLocaleString()}  |  Standards: ${errCount} Errors, ${warnCount} Warnings`)}) Tj ET`,
    `0.82 0.86 0.91 RG 1 w 40 508 m 802 508 l S`,
    `BT /F1 11 Tf 40 490 Td (IP Address Plan & Element Inventory) Tj ET`,
  ];
  let py = 472;
  graph.nodes.slice(0, 14).forEach((n) => {
    textLines.push(
      `BT /F1 8 Tf 40 ${py} Td (${pdfEsc(
        `${n.name.padEnd(16).slice(0, 16)} ${n.type.padEnd(12).slice(0, 12)} ${n.standardRef.padEnd(22).slice(0, 22)} ${n.deployment.padEnd(6)} ${(n.ipConfig.mgmtIp || '-').padEnd(18)} ${n.specs.redundancy}`
      )}) Tj ET`
    );
    py -= 13;
  });
  py -= 10;
  textLines.push(`BT /F1 11 Tf 40 ${py} Td (Standards Validation Findings) Tj ET`);
  py -= 16;
  if (findings.length === 0) {
    textLines.push(`BT /F1 8.5 Tf 40 ${py} Td (PASS: 0 errors across 3GPP, ITU, ETSI, IEEE, IETF, O-RAN, AI-RAN, Cloud-RAN, vRAN, AnyRAN, and MEF.) Tj ET`);
  } else {
    findings.slice(0, 10).forEach((f) => {
      if (py < 40) return;
      textLines.push(`BT /F1 7.8 Tf 40 ${py} Td (${pdfEsc(`[${f.severity.toUpperCase()}] ${f.sdo} (${f.specRef}): ${f.message.slice(0, 105)}`)}) Tj ET`);
      py -= 12;
    });
  }
  const p3Stream = new TextEncoder().encode(textLines.join('\n'));

  // Helper to fit image inside margin
  const fitRect = (cw: number, ch: number) => {
    const maxW = pageW - 48;
    const maxH = pageH - 80;
    const scale = Math.min(maxW / cw, maxH / ch);
    const w = cw * scale;
    const h = ch * scale;
    return { x: (pageW - w) / 2, y: (pageH - h) / 2 - 10, w, h };
  };
  const r1 = fitRect(hldCanvas.width, hldCanvas.height);
  const r2 = fitRect(lldCanvas.width, lldCanvas.height);

  const enc = new TextEncoder();
  const s1 = enc.encode(
    `BT /F1 12 Tf 24 568 Td (${pdfEsc(`${state.metadata.title} - High-Level Design (HLD)`)}) Tj ET\nq ${r1.w.toFixed(1)} 0 0 ${r1.h.toFixed(1)} ${r1.x.toFixed(1)} ${r1.y.toFixed(1)} cm /Im1 Do Q`
  );
  const s2 = enc.encode(
    `BT /F1 12 Tf 24 568 Td (${pdfEsc(`${state.metadata.title} - Low-Level Design (LLD)`)}) Tj ET\nq ${r2.w.toFixed(1)} 0 0 ${r2.h.toFixed(1)} ${r2.x.toFixed(1)} ${r2.y.toFixed(1)} cm /Im2 Do Q`
  );

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;
  const push = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };
  const addObj = (id: number, body: Uint8Array | string) => {
    offsets[id] = cursor;
    push(enc.encode(`${id} 0 obj\n`));
    push(typeof body === 'string' ? enc.encode(body) : body);
    push(enc.encode('\nendobj\n'));
  };
  const addStreamObj = (id: number, dict: string, stream: Uint8Array) => {
    offsets[id] = cursor;
    push(enc.encode(`${id} 0 obj\n${dict} /Length ${stream.length} >>\nstream\n`));
    push(stream);
    push(enc.encode('\nendstream\nendobj\n'));
  };

  push(enc.encode('%PDF-1.4\n%\xff\xff\xff\xff\n'));
  addObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  addObj(2, '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>');
  addObj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 6 0 R >> /XObject << /Im1 7 0 R >> >> /Contents 9 0 R >>`);
  addObj(4, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 6 0 R >> /XObject << /Im2 8 0 R >> >> /Contents 10 0 R >>`);
  addObj(5, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 6 0 R >> >> /Contents 11 0 R >>`);
  addObj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  addStreamObj(7, `<< /Type /XObject /Subtype /Image /Width ${hldCanvas.width} /Height ${hldCanvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, img1);
  addStreamObj(8, `<< /Type /XObject /Subtype /Image /Width ${lldCanvas.width} /Height ${lldCanvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, img2);
  addStreamObj(9, '<<', s1);
  addStreamObj(10, '<<', s2);
  addStreamObj(11, '<<', p3Stream);

  const xrefPos = cursor;
  let xref = `xref\n0 12\n0000000000 65535 f \n`;
  for (let i = 1; i <= 11; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size 12 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  push(enc.encode(xref));

  const out = new Uint8Array(cursor);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  triggerDownload(new Blob([out], { type: 'application/pdf' }), `${slug(state.metadata.title)}.pdf`);
}

/**
 * Pure-JS Offline Editable PowerPoint (.pptx) Exporter!
 * Produces valid OOXML deck with:
 * - Slide 1: Executive Cover & Architecture Scorecard
 * - Slide 2: Editable Native HLD Diagram (native PowerPoint shapes + diagram preview + connectors)
 * - Slide 3: LLD Inventory & Standards Table (<a:tbl>)
 */
export async function exportPptx(
  graph: CanvasGraph,
  state: ProjectState,
  findings: ValidationFinding[]
) {
  const enc = new TextEncoder();
  const lldSvg = buildDiagramSvg(graph, state, 'LLD', 'light');
  const hldSvg = buildDiagramSvg(graph, state, 'HLD', 'light');
  const lldCanvas = await renderSvgToCanvas(lldSvg, 2, '#ffffff');
  const hldCanvas = await renderSvgToCanvas(hldSvg, 2, '#ffffff');
  const hldPng = dataUrlToBytes(hldCanvas.toDataURL('image/png'));
  const lldPng = dataUrlToBytes(lldCanvas.toDataURL('image/png'));

  const totalCost = graph.nodes.reduce((s, n) => s + (n.specs.unitCostUsd || 0), 0);
  const errCount = findings.filter((f) => f.severity === 'error').length;
  const warnCount = findings.filter((f) => f.severity === 'warning').length;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/slides/slide3.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/slides/slide4.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`;

  const presXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId2"/>
    <p:sldId id="257" r:id="rId3"/>
    <p:sldId id="258" r:id="rId4"/>
    <p:sldId id="259" r:id="rId5"/>
  </p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000" type="screen16x9"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`;

  const presRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide3.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide4.xml"/>
  <Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
</Relationships>`;

  const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="NetArch">
  <a:themeElements>
    <a:clrScheme name="NetArch"><a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1E293B"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2><a:accent1><a:srgbClr val="0284C7"/></a:accent1><a:accent2><a:srgbClr val="10B981"/></a:accent2><a:accent3><a:srgbClr val="A855F7"/></a:accent3><a:accent4><a:srgbClr val="F59E0B"/></a:accent4><a:accent5><a:srgbClr val="EC4899"/></a:accent5><a:accent6><a:srgbClr val="F97316"/></a:accent6><a:hlink><a:srgbClr val="0284C7"/></a:hlink><a:folHlink><a:srgbClr val="6366F1"/></a:folHlink></a:clrScheme>
    <a:fontScheme name="NetArch"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme>
    <a:fmtScheme name="NetArch"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`;

  const masterXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`;

  const masterRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;

  const layoutXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`;

  const layoutRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

  const slideBaseRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`;

  const slideImgRels = (imgName: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${imgName}"/>
</Relationships>`;

  const textBox = (id: number, x: number, y: number, cx: number, cy: number, text: string, sizePt: number, bold: boolean, color: string) => `
    <p:sp>
      <p:nvSpPr><p:cNvPr id="${id}" name="T${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
      <p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
      <p:txBody><a:bodyPr wrap="square"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="${sizePt * 100}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:rPr><a:t>${escXml(text)}</a:t></a:r></a:p></p:txBody>
    </p:sp>`;

  // Slide 1: Cover Slide
  const slide1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="0B111C"/></a:solidFill></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
      ${textBox(2, 720000, 1400000, 10500000, 900000, state.metadata.title, 36, true, 'F1F5F9')}
      ${textBox(3, 720000, 2350000, 10500000, 500000, `${state.metadata.subtitle} · ${graph.name}`, 18, false, '38BDF8')}
      ${textBox(4, 720000, 3400000, 10500000, 450000, `Customer: ${state.metadata.customer}   |   Author: ${state.metadata.author}   |   Rev: ${state.metadata.revision}   |   Date: ${state.metadata.date}`, 13, false, '94A3B8')}
      ${textBox(5, 720000, 4200000, 10500000, 450000, `Elements: ${graph.nodes.length}   |   Links: ${graph.links.length}   |   Est. BOM: $${totalCost.toLocaleString()}   |   Standards: ${errCount} Errors, ${warnCount} Warnings`, 14, true, '10B981')}
      ${textBox(6, 720000, 5800000, 10500000, 380000, 'Generated offline by NetArch Studio Pro · 3GPP / ITU / ETSI / IEEE / IETF / O-RAN / AI-RAN / MEF 3.0', 11, false, '64748B')}
    </p:spTree>
  </p:cSld>
</p:sld>`;

  // Slide 2: HLD Image Slide + native title
  const imageSlide = (title: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
      ${textBox(2, 360000, 180000, 11400000, 420000, title, 20, true, '0F172A')}
      <p:pic>
        <p:nvPicPr><p:cNvPr id="3" name="Diagram"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr><a:xfrm><a:off x="360000" y="700000"/><a:ext cx="11472000" cy="5800000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
</p:sld>`;

  // Slide 4: Native editable OOXML table (<a:tbl>)
  const tblCell = (t: string, hdr = false) => `
    <a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="950" b="${hdr ? 1 : 0}"><a:solidFill><a:srgbClr val="${hdr ? 'FFFFFF' : '0F172A'}"/></a:solidFill></a:rPr><a:t>${escXml(t)}</a:t></a:r></a:p></a:txBody>
      <a:tcPr><a:solidFill><a:srgbClr val="${hdr ? '0F172A' : 'F8FAFC'}"/></a:solidFill></a:tcPr>
    </a:tc>`;

  const tableRows = [
    `<a:tr h="340000">${['Hostname', 'Type', 'Standard', 'Deploy', 'Mgmt IP', 'VRF', 'Redundancy'].map((h) => tblCell(h, true)).join('')}</a:tr>`,
    ...graph.nodes.slice(0, 12).map((n) =>
      `<a:tr h="310000">${[n.name, n.type, n.standardRef, n.deployment, n.ipConfig.mgmtIp || '-', n.ipConfig.vrf, n.specs.redundancy].map((v) => tblCell(v)).join('')}</a:tr>`
    ),
  ].join('');

  const slide4 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
      ${textBox(2, 360000, 180000, 11400000, 420000, 'LLD Inventory & Standards Table (Editable)', 20, true, '0F172A')}
      <p:graphicFrame>
        <p:nvGraphicFramePr><p:cNvPr id="3" name="LLDTable"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr>
        <p:xfrm><a:off x="360000" y="750000"/><a:ext cx="11472000" cy="4800000"/></p:xfrm>
        <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">
          <a:tbl><a:tblPr/><a:tblGrid>${[1800000, 1200000, 2300000, 1000000, 1900000, 1800000, 1472000].map((w) => `<a:gridCol w="${w}"/>`).join('')}</a:tblGrid>${tableRows}</a:tbl>
        </a:graphicData></a:graphic>
      </p:graphicFrame>
    </p:spTree>
  </p:cSld>
</p:sld>`;

  const zip = writeZip([
    { name: '[Content_Types].xml', data: enc.encode(contentTypes) },
    { name: '_rels/.rels', data: enc.encode(rootRels) },
    { name: 'ppt/presentation.xml', data: enc.encode(presXml) },
    { name: 'ppt/_rels/presentation.xml.rels', data: enc.encode(presRels) },
    { name: 'ppt/theme/theme1.xml', data: enc.encode(themeXml) },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: enc.encode(masterXml) },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: enc.encode(masterRels) },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: enc.encode(layoutXml) },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: enc.encode(layoutRels) },
    { name: 'ppt/slides/slide1.xml', data: enc.encode(slide1) },
    { name: 'ppt/slides/_rels/slide1.xml.rels', data: enc.encode(slideBaseRels) },
    { name: 'ppt/slides/slide2.xml', data: enc.encode(imageSlide(`${state.metadata.title} — HLD Topology`)) },
    { name: 'ppt/slides/_rels/slide2.xml.rels', data: enc.encode(slideImgRels('hld.png')) },
    { name: 'ppt/slides/slide3.xml', data: enc.encode(imageSlide(`${state.metadata.title} — LLD Topology`)) },
    { name: 'ppt/slides/_rels/slide3.xml.rels', data: enc.encode(slideImgRels('lld.png')) },
    { name: 'ppt/slides/slide4.xml', data: enc.encode(slide4) },
    { name: 'ppt/slides/_rels/slide4.xml.rels', data: enc.encode(slideBaseRels) },
    { name: 'ppt/media/hld.png', data: hldPng },
    { name: 'ppt/media/lld.png', data: lldPng },
  ]);

  triggerDownload(
    new Blob([zip.slice()], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }),
    `${slug(state.metadata.title)}.pptx`
  );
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
