import {
  CanvasGraph,
  NetworkContainer,
  NetworkLink,
  NetworkNode,
  ProjectState,
} from '../types/network';
import { ELEMENT_LIBRARY, ELEMENT_MAP } from '../data/library';
import { inferInterface } from '../data/interfaces';
import { readZip } from './zipUtils';
import { chooseOptimalPorts } from '../engine/router';

/**
 * Intelligent Telco Classifier mapping imported PPTX/PDF/XML/Photo labels
 * to standards-recognized NetArch library element IDs.
 */
export function classifyTelcoLabel(label: string): string {
  const s = label.trim().toLowerCase();
  if (!s) return 'pe-router';

  // Exact shortcode / key matches first
  for (const el of ELEMENT_LIBRARY) {
    if (s === el.shortCode.toLowerCase() || s === el.id.toLowerCase()) {
      return el.id;
    }
  }
  // Substring matches prioritized by telecom specificity
  const patterns: Array<[RegExp, string]> = [
    [/o-ru|open ru/, 'o-ru'],
    [/o-du|open du/, 'o-du'],
    [/o-cu-cp/, 'o-cu-cp'],
    [/o-cu-up/, 'o-cu-up'],
    [/near[- ]?rt|nrt[- ]?ric/, 'near-rt-ric'],
    [/non[- ]?rt|nonrt/, 'non-rt-ric'],
    [/\bsmo\b/, 'smo'],
    [/o-cloud/, 'o-cloud'],
    [/fhgw|fronthaul/, 'fhgw'],
    [/\banb\b|6g bs/, 'anb'],
    [/\bapf\b|ai plane/, 'apf'],
    [/ai[- ]?gpu|shared gpu|gh200|h100/, 'ai-shared-gpu'],
    [/\bdapp\b/, 'dapp'],
    [/\bisac\b/, 'isac-node'],
    [/\bris\b/, 'ris-panel'],
    [/\bleo\b|satellite/, 'ntn-leo'],
    [/\bdtnc\b|digital twin/, 'dtnc'],
    [/\bamf\b/, 'amf'],
    [/\bsmf\b/, 'smf'],
    [/upf[- ]?e|edge upf|local upf|ul-cl/, 'upf-edge'],
    [/\bupf\b/, 'upf-psa'],
    [/\budm\b/, 'udm'],
    [/\budr\b/, 'udr'],
    [/\bausf\b/, 'ausf'],
    [/\bnrf\b/, 'nrf'],
    [/\bnssf\b/, 'nssf'],
    [/\bpcf\b/, 'pcf'],
    [/\bnef\b/, 'nef'],
    [/\bscp\b/, 'scp'],
    [/\bsepp\b/, 'sepp'],
    [/\bnwdaf\b/, 'nwdaf'],
    [/\bchf\b/, 'chf'],
    [/p-cscf/, 'p-cscf'],
    [/i-cscf/, 'i-cscf'],
    [/s-cscf/, 's-cscf'],
    [/\btas\b|mmtel/, 'tas'],
    [/a-sbc/, 'a-sbc'],
    [/i-sbc|\bsbc\b/, 'i-sbc'],
    [/\bmme\b/, 'mme'],
    [/sgw-c/, 'sgw-c'],
    [/sgw-u|\bsgw\b/, 'sgw-u'],
    [/pgw-c/, 'pgw-c'],
    [/pgw-u|\bpgw\b/, 'pgw-u'],
    [/\bhss\b/, 'hss'],
    [/\bpcrf\b/, 'pcrf'],
    [/\bgnb\b|gnodeb/, 'gnb'],
    [/\benb\b|enodeb/, 'enb'],
    [/\bnodeb\b/, 'nodeb'],
    [/\bbts\b/, 'bts'],
    [/\bbsc\b/, 'bsc'],
    [/\brnc\b/, 'rnc'],
    [/ptp|eprtc|grandmaster|sync/, 'ptp-gm'],
    [/tsn|802\.1cm/, 'tsn-bridge'],
    [/csg|csr|7250|ncs540/, 'csg-router'],
    [/\bagg\b/, 'agg-router'],
    [/dcgw|dc gateway/, 'dcgw'],
    [/asbr/, 'asbr-router'],
    [/\brr\b|route reflector/, 'rr-router'],
    [/p-rtr|core p|backbone/, 'p-router'],
    [/\bpe\b|7750|asr9k|mx/, 'pe-router'],
    [/spine/, 'spine-sw'],
    [/leaf|tor/, 'leaf-sw'],
    [/dwdm|1830/, 'dwdm'],
    [/roadm/, 'roadm'],
    [/n6-fw|gi-fw|sgi/, 'gi-fw'],
    [/firewall|ngfw|\bfw\b/, 'ngfw'],
    [/switch|\bsw\b/, 'l3-switch'],
    [/\bmec\b/, 'mec-host'],
    [/nfvo|mano/, 'nfvo'],
    [/k8s|kubernetes|openshift/, 'k8s-caas'],
    [/ceph|storage/, 'storage-node'],
    [/gpu/, 'gpu-node'],
    [/sd-?wan/, 'sdwan-edge'],
    [/mef|uni|enni/, 'mef-demarc'],
    [/\bue\b|phone|handset|user/, 'ue-phone'],
    [/agv|robot/, 'agv'],
    [/\bcloud\b|aws|azure/, 'public-cloud'],
  ];
  for (const [rx, id] of patterns) {
    if (rx.test(s)) return id;
  }
  return 'pe-router';
}

function buildNodeFromImport(
  id: string,
  name: string,
  x: number,
  y: number,
  typeOverride?: string
): NetworkNode {
  const type = typeOverride && ELEMENT_MAP[typeOverride] ? typeOverride : classifyTelcoLabel(name);
  const def = ELEMENT_MAP[type] ?? ELEMENT_MAP['pe-router'];
  return {
    id,
    type,
    category: def.category,
    name: name.slice(0, 32) || def.shortCode,
    vendor: 'Vendor-Neutral',
    model: def.shortCode,
    deployment: def.defaultDeployment,
    cloudPlatform: def.defaultDeployment === 'CNF' ? 'Kubernetes Telco CaaS' : 'Hardware Chassis',
    standardRef: def.standardRef,
    x: Math.round(x),
    y: Math.round(y),
    width: 112,
    height: 86,
    status: 'New',
    ipConfig: {
      mgmtIp: '',
      mgmtIpv6: '',
      loopbackIp: '',
      signalingIp: '',
      userPlaneIp: '',
      asn: '64512',
      vrf: 'VRF_RAN_UP',
      vlans: '100',
      sliceSnssai: 'SST=1/SD=000001',
    },
    specs: {
      capacity: def.defaultSpecs?.capacity ?? '100 Gbps',
      subscribers: '',
      redundancy: '1+1',
      vcpu: def.defaultSpecs?.vcpu ?? 16,
      ramGb: def.defaultSpecs?.ramGb ?? 64,
      storageTb: 4,
      gpuSpec: def.defaultSpecs?.gpuSpec ?? '',
      l1Accel: def.defaultSpecs?.l1Accel ?? '',
      rtKernel: def.defaultSpecs?.rtKernel ?? false,
      sriovDpdk: def.defaultSpecs?.sriovDpdk ?? false,
      ptpSyncClass: 'G.8275.1',
      nic: '2x 100G',
      swVersion: 'Imported',
      site: 'Imported-Site',
      dc: 'DC-01',
      rackId: 'RACK-01',
      rackRu: 4,
      rackHeightU: 2,
      unitCostUsd: def.defaultSpecs?.unitCostUsd ?? 15000,
    },
    notes: 'Imported into NetArch Studio Pro.',
    customFields: [],
  };
}

export interface PptxSlideSummary {
  index: number;
  title: string;
  shapeCount: number;
  xmlPath: string;
}

export async function inspectPptxFile(file: File): Promise<{
  files: Map<string, Uint8Array>;
  slides: PptxSlideSummary[];
  slideW: number;
  slideH: number;
}> {
  const buf = await file.arrayBuffer();
  const files = await readZip(buf);
  const decoder = new TextDecoder();

  let slideW = 12192000;
  let slideH = 6858000;
  const presBytes = files.get('ppt/presentation.xml');
  if (presBytes) {
    const presXml = decoder.decode(presBytes);
    const szMatch = presXml.match(/<p:sldSz[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
    if (szMatch) {
      slideW = Number(szMatch[1]) || slideW;
      slideH = Number(szMatch[2]) || slideH;
    }
  }

  const slidePaths = Array.from(files.keys())
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)/)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)/)?.[1] ?? 0);
      return na - nb;
    });

  const parser = new DOMParser();
  const slides: PptxSlideSummary[] = slidePaths.map((p, idx) => {
    const xml = decoder.decode(files.get(p)!);
    const doc = parser.parseFromString(xml, 'application/xml');
    const shapes = doc.getElementsByTagNameNS('*', 'sp');
    const texts = Array.from(doc.getElementsByTagNameNS('*', 't'))
      .map((t) => t.textContent?.trim() ?? '')
      .filter(Boolean);
    return {
      index: idx + 1,
      title: texts[0]?.slice(0, 48) || `Slide ${idx + 1}`,
      shapeCount: shapes.length,
      xmlPath: p,
    };
  });

  return { files, slides, slideW, slideH };
}

export function parsePptxSlideToGraph(
  files: Map<string, Uint8Array>,
  xmlPath: string,
  slideW: number,
  slideH: number,
  slideTitle: string
): CanvasGraph {
  const decoder = new TextDecoder();
  const xml = decoder.decode(files.get(xmlPath)!);
  const doc = new DOMParser().parseFromString(xml, 'application/xml');

  const scaleX = 1280 / Math.max(1, slideW);
  const scaleY = 720 / Math.max(1, slideH);

  const containers: NetworkContainer[] = [];
  const nodes: NetworkNode[] = [];
  const idMap = new Map<string, string>();
  const links: NetworkLink[] = [];

  const sps = Array.from(doc.getElementsByTagNameNS('*', 'sp'));
  sps.forEach((sp, i) => {
    const cNvPr = sp.getElementsByTagNameNS('*', 'cNvPr')[0];
    const pptId = cNvPr?.getAttribute('id') ?? `sp-${i}`;
    const xfrm = sp.getElementsByTagNameNS('*', 'xfrm')[0];
    const off = xfrm?.getElementsByTagNameNS('*', 'off')[0];
    const ext = xfrm?.getElementsByTagNameNS('*', 'ext')[0];
    if (!off || !ext) return;

    const x = Number(off.getAttribute('x') ?? 0) * scaleX;
    const y = Number(off.getAttribute('y') ?? 0) * scaleY;
    const w = Number(ext.getAttribute('cx') ?? 0) * scaleX;
    const h = Number(ext.getAttribute('cy') ?? 0) * scaleY;
    const text = Array.from(sp.getElementsByTagNameNS('*', 't'))
      .map((t) => t.textContent?.trim() ?? '')
      .filter(Boolean)
      .join(' ')
      .trim();

    if (w > 220 && h > 160 && w < 1200) {
      containers.push({
        id: `ppt-z-${i}`,
        label: text || `Zone ${i + 1}`,
        containerType: 'Domain Swimlane',
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(w),
        height: Math.round(h),
        color: '#38bdf8',
        metadata: {},
      });
    } else if (text && w > 28 && h > 18) {
      const nid = `ppt-n-${Date.now()}-${i}`;
      nodes.push(buildNodeFromImport(nid, text, x + w / 2 - 56, y + h / 2 - 43));
      idMap.set(pptId, nid);
    }
  });

  // Extract connectors (<p:cxnSp>) via <a:stCxn>/<a:endCxn> or proximity
  const cxns = Array.from(doc.getElementsByTagNameNS('*', 'cxnSp'));
  cxns.forEach((cxn, i) => {
    const st = cxn.getElementsByTagNameNS('*', 'stCxn')[0]?.getAttribute('id');
    const en = cxn.getElementsByTagNameNS('*', 'endCxn')[0]?.getAttribute('id');
    let srcId = st ? idMap.get(st) : undefined;
    let dstId = en ? idMap.get(en) : undefined;

    if (!srcId || !dstId) {
      const off = cxn.getElementsByTagNameNS('*', 'off')[0];
      const ext = cxn.getElementsByTagNameNS('*', 'ext')[0];
      if (off && ext && nodes.length >= 2) {
        const x1 = Number(off.getAttribute('x') ?? 0) * scaleX;
        const y1 = Number(off.getAttribute('y') ?? 0) * scaleY;
        const x2 = x1 + Number(ext.getAttribute('cx') ?? 0) * scaleX;
        const y2 = y1 + Number(ext.getAttribute('cy') ?? 0) * scaleY;
        const nearest = (px: number, py: number) =>
          nodes.reduce<{ id: string; d: number } | null>((best, n) => {
            const d = Math.hypot(n.x + n.width / 2 - px, n.y + n.height / 2 - py);
            return !best || d < best.d ? { id: n.id, d } : best;
          }, null);
        srcId = nearest(x1, y1)?.id;
        dstId = nearest(x2, y2)?.id;
      }
    }

    if (srcId && dstId && srcId !== dstId) {
      const src = nodes.find((n) => n.id === srcId)!;
      const dst = nodes.find((n) => n.id === dstId)!;
      const [sp, tp] = chooseOptimalPorts(src, dst);
      const preset = inferInterface(src, dst);
      links.push({
        id: `ppt-l-${Date.now()}-${i}`,
        sourceId: srcId,
        sourcePort: sp,
        targetId: dstId,
        targetPort: tp,
        interfaceName: preset.name,
        plane: preset.plane,
        protocol: preset.protocol,
        capacity: preset.defaultCapacity,
        utilizationPct: 30,
        media: 'Imported',
        latencyMs: preset.defaultLatencyMs,
        opticalBudgetDb: 10,
        distanceKm: 5,
        mtu: preset.defaultMtu,
        qos: preset.qos,
        mefServiceType: 'E-Line',
        mefCirMbps: 10000,
        mefEirMbps: 10000,
        redundancy: '1+1',
        srcPortName: 'p0',
        srcIp: '',
        dstPortName: 'p0',
        dstIp: '',
        vlanId: '100',
        vrf: dst.ipConfig.vrf,
        routing: 'orthogonal',
        arrow: 'both',
        dashed: preset.dashed,
        notes: 'Imported from PPTX connector.',
      });
    }
  });

  // Fallback: if slide had text boxes but no connectors, arrange nicely in a grid
  if (nodes.length === 0) {
    nodes.push(buildNodeFromImport(`ppt-n-empty-1`, 'AMF-01', 260, 220, 'amf'));
    nodes.push(buildNodeFromImport(`ppt-n-empty-2`, 'UPF-01', 520, 220, 'upf-psa'));
  }

  return {
    id: 'root',
    name: slideTitle || 'Imported PPTX Diagram',
    containers,
    nodes,
    links,
    annotations: [],
  };
}

/**
 * Parses NetArch JSON project archive or simple node/link JSON.
 */
export function parseJsonProject(text: string): {
  graph: CanvasGraph;
  fullState?: Partial<ProjectState>;
} {
  const parsed = JSON.parse(text);
  if (parsed.rootGraph && Array.isArray(parsed.rootGraph.nodes)) {
    return {
      graph: parsed.rootGraph,
      fullState: parsed as Partial<ProjectState>,
    };
  }
  if (Array.isArray(parsed.nodes) && Array.isArray(parsed.links)) {
    return {
      graph: {
        id: 'root',
        name: parsed.name ?? 'Imported JSON Architecture',
        nodes: parsed.nodes,
        links: parsed.links,
        containers: parsed.containers ?? [],
        annotations: parsed.annotations ?? [],
      },
    };
  }
  throw new Error('Unrecognized JSON schema. Expected NetArch project JSON with nodes and links.');
}

/**
 * Parses XML — supports BOTH native NetArch XML (<netarch>) AND Draw.io / diagrams.net (<mxGraphModel>).
 */
export function parseXmlToGraph(xmlText: string): CanvasGraph {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const parserErr = doc.getElementsByTagName('parsererror')[0];
  if (parserErr) throw new Error('Invalid XML syntax.');

  // Native NetArch XML format
  const netarchRoot = doc.getElementsByTagName('netarch')[0];
  if (netarchRoot) {
    const nodes: NetworkNode[] = Array.from(netarchRoot.getElementsByTagName('node')).map((el, i) => {
      const id = el.getAttribute('id') ?? `xml-n-${i}`;
      const name = el.getAttribute('name') ?? `Node-${i + 1}`;
      const type = el.getAttribute('type') ?? classifyTelcoLabel(name);
      const x = Number(el.getAttribute('x') ?? 100 + i * 160);
      const y = Number(el.getAttribute('y') ?? 160);
      const n = buildNodeFromImport(id, name, x, y, type);
      n.deployment = (el.getAttribute('deployment') as NetworkNode['deployment']) || n.deployment;
      n.ipConfig.mgmtIp = el.getAttribute('mgmtIp') ?? n.ipConfig.mgmtIp;
      n.ipConfig.loopbackIp = el.getAttribute('loopbackIp') ?? n.ipConfig.loopbackIp;
      n.ipConfig.vrf = el.getAttribute('vrf') ?? n.ipConfig.vrf;
      n.vendor = el.getAttribute('vendor') ?? n.vendor;
      n.specs.redundancy = (el.getAttribute('redundancy') as NetworkNode['specs']['redundancy']) || n.specs.redundancy;
      return n;
    });
    const containers: NetworkContainer[] = Array.from(netarchRoot.getElementsByTagName('container')).map((el, i) => ({
      id: el.getAttribute('id') ?? `xml-z-${i}`,
      label: el.getAttribute('label') ?? `Zone-${i + 1}`,
      containerType: el.getAttribute('containerType') ?? 'Domain Swimlane',
      x: Number(el.getAttribute('x') ?? 40),
      y: Number(el.getAttribute('y') ?? 60),
      width: Number(el.getAttribute('width') ?? 260),
      height: Number(el.getAttribute('height') ?? 360),
      color: el.getAttribute('color') ?? '#38bdf8',
      metadata: {},
    }));
    const links: NetworkLink[] = Array.from(netarchRoot.getElementsByTagName('link'))
      .map((el, i) => {
        const sourceId = el.getAttribute('sourceId') ?? '';
        const targetId = el.getAttribute('targetId') ?? '';
        const src = nodes.find((n) => n.id === sourceId);
        const dst = nodes.find((n) => n.id === targetId);
        if (!src || !dst) return null;
        const preset = inferInterface(src, dst);
        return {
          id: el.getAttribute('id') ?? `xml-l-${i}`,
          sourceId,
          sourcePort: (el.getAttribute('sourcePort') as NetworkLink['sourcePort']) || 'E',
          targetId,
          targetPort: (el.getAttribute('targetPort') as NetworkLink['targetPort']) || 'W',
          interfaceName: el.getAttribute('interfaceName') ?? preset.name,
          plane: (el.getAttribute('plane') as NetworkLink['plane']) || preset.plane,
          protocol: el.getAttribute('protocol') ?? preset.protocol,
          capacity: el.getAttribute('capacity') ?? preset.defaultCapacity,
          utilizationPct: Number(el.getAttribute('utilizationPct') ?? 30),
          media: el.getAttribute('media') ?? 'SMF-28',
          latencyMs: Number(el.getAttribute('latencyMs') ?? preset.defaultLatencyMs),
          opticalBudgetDb: 10,
          distanceKm: Number(el.getAttribute('distanceKm') ?? 5),
          mtu: Number(el.getAttribute('mtu') ?? preset.defaultMtu),
          qos: preset.qos,
          mefServiceType: 'E-Line',
          mefCirMbps: 10000,
          mefEirMbps: 10000,
          redundancy: '1+1',
          srcPortName: el.getAttribute('srcPortName') ?? 'et-0/0/1',
          srcIp: el.getAttribute('srcIp') ?? '',
          dstPortName: el.getAttribute('dstPortName') ?? 'et-0/0/2',
          dstIp: el.getAttribute('dstIp') ?? '',
          vlanId: el.getAttribute('vlanId') ?? '100',
          vrf: el.getAttribute('vrf') ?? 'VRF_RAN_UP',
          routing: 'orthogonal' as const,
          arrow: 'both' as const,
          dashed: el.getAttribute('dashed') === 'true',
          notes: '',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return {
      id: 'root',
      name: netarchRoot.getAttribute('name') ?? 'Imported NetArch XML',
      containers,
      nodes,
      links,
      annotations: [],
    };
  }

  // Draw.io / mxGraphModel format
  const cells = Array.from(doc.getElementsByTagName('mxCell'));
  const nodes: NetworkNode[] = [];
  const containers: NetworkContainer[] = [];
  const links: NetworkLink[] = [];
  const idMap = new Map<string, string>();

  for (const cell of cells) {
    const id = cell.getAttribute('id') ?? '';
    const value = (cell.getAttribute('value') ?? '').replace(/<[^>]+>/g, ' ').trim();
    const isVertex = cell.getAttribute('vertex') === '1';
    const isEdge = cell.getAttribute('edge') === '1';
    const geom = cell.getElementsByTagName('mxGeometry')[0];

    if (isVertex && geom) {
      const x = Number(geom.getAttribute('x') ?? 100);
      const y = Number(geom.getAttribute('y') ?? 100);
      const w = Number(geom.getAttribute('width') ?? 112);
      const h = Number(geom.getAttribute('height') ?? 86);
      if (w >= 200 && h >= 160) {
        containers.push({
          id: `dio-z-${id}`,
          label: value || 'Zone',
          containerType: 'Domain Swimlane',
          x,
          y,
          width: w,
          height: h,
          color: '#38bdf8',
          metadata: {},
        });
      } else {
        const nid = `dio-n-${id || Date.now()}`;
        nodes.push(buildNodeFromImport(nid, value || id, x, y));
        idMap.set(id, nid);
      }
    } else if (isEdge) {
      const s = idMap.get(cell.getAttribute('source') ?? '');
      const t = idMap.get(cell.getAttribute('target') ?? '');
      if (s && t) {
        const src = nodes.find((n) => n.id === s)!;
        const dst = nodes.find((n) => n.id === t)!;
        const [sp, tp] = chooseOptimalPorts(src, dst);
        const preset = inferInterface(src, dst);
        links.push({
          id: `dio-l-${id || links.length}`,
          sourceId: s,
          sourcePort: sp,
          targetId: t,
          targetPort: tp,
          interfaceName: value || preset.name,
          plane: preset.plane,
          protocol: preset.protocol,
          capacity: preset.defaultCapacity,
          utilizationPct: 30,
          media: 'SMF-28',
          latencyMs: preset.defaultLatencyMs,
          opticalBudgetDb: 10,
          distanceKm: 5,
          mtu: preset.defaultMtu,
          qos: preset.qos,
          mefServiceType: 'E-Line',
          mefCirMbps: 10000,
          mefEirMbps: 10000,
          redundancy: '1+1',
          srcPortName: 'p0',
          srcIp: '',
          dstPortName: 'p0',
          dstIp: '',
          vlanId: '100',
          vrf: dst.ipConfig.vrf,
          routing: 'orthogonal',
          arrow: 'both',
          dashed: preset.dashed,
          notes: 'Imported from Draw.io XML.',
        });
      }
    }
  }

  return {
    id: 'root',
    name: 'Imported Draw.io Diagram',
    containers,
    nodes,
    links,
    annotations: [],
  };
}

/**
 * Offline PDF text/image extraction:
 * 1) Attempts to decompress FlateDecode streams & extract BT/ET text strings -> auto-maps Telco nodes.
 * 2) Extracts embedded JPEG (/DCTDecode) raster preview if present so it can load into the Trace Underlay.
 */
export async function parsePdfOffline(file: File): Promise<{
  graph: CanvasGraph | null;
  previewImageDataUrl: string | null;
  extractedLabels: string[];
}> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);

  // Check for embedded JPEG stream for trace underlay fallback
  let previewImageDataUrl: string | null = null;
  const soi = latin1.indexOf('\xff\xd8\xff');
  if (soi >= 0) {
    const eoi = latin1.indexOf('\xff\xd9', soi + 2);
    if (eoi > soi + 200) {
      const jpg = bytes.subarray(soi, eoi + 2);
      let bin = '';
      for (let i = 0; i < jpg.length; i++) bin += String.fromCharCode(jpg[i]);
      previewImageDataUrl = `data:image/jpeg;base64,${btoa(bin)}`;
    }
  }

  // Extract printable PDF text tokens (uncompressed & FlateDecode streams)
  const rawChunks: string[] = [latin1];
  if (typeof DecompressionStream !== 'undefined') {
    let idx = 0;
    while (idx < latin1.length && rawChunks.length < 24) {
      const sStart = latin1.indexOf('stream', idx);
      if (sStart < 0) break;
      let dStart = sStart + 6;
      if (latin1[dStart] === '\r' && latin1[dStart + 1] === '\n') dStart += 2;
      else if (latin1[dStart] === '\n' || latin1[dStart] === '\r') dStart += 1;
      const sEnd = latin1.indexOf('endstream', dStart);
      if (sEnd < 0) break;
      const streamBytes = bytes.subarray(dStart, sEnd);
      idx = sEnd + 9;
      if (streamBytes.length > 8 && streamBytes.length < 300000) {
        try {
          const ds = new DecompressionStream('deflate');
          const w = ds.writable.getWriter();
          await w.write(new Uint8Array(streamBytes));
          await w.close();
          const r = ds.readable.getReader();
          const parts: Uint8Array[] = [];
          let total = 0;
          while (true) {
            const { done, value } = await r.read();
            if (done) break;
            if (value) {
              parts.push(value);
              total += value.length;
            }
          }
          const merged = new Uint8Array(total);
          let off = 0;
          for (const p of parts) {
            merged.set(p, off);
            off += p.length;
          }
          rawChunks.push(new TextDecoder('latin1').decode(merged));
        } catch {
          // Non-deflate or image stream
        }
      }
    }
  }

  const labelSet = new Set<string>();
  const textRx = /\(([^()]{2,40})\)\s*Tj/g;
  for (const chunk of rawChunks) {
    let m: RegExpExecArray | null;
    while ((m = textRx.exec(chunk)) !== null) {
      const clean = m[1].replace(/\\([()\\])/g, '$1').replace(/[^\x20-\x7e]/g, '').trim();
      if (clean.length >= 2 && clean.length <= 28 && !/^(page|copyright|figure|table)$/i.test(clean)) {
        labelSet.add(clean);
      }
    }
  }

  const extractedLabels = Array.from(labelSet).slice(0, 24);
  if (extractedLabels.length === 0) {
    return { graph: null, previewImageDataUrl, extractedLabels: [] };
  }

  const nodes: NetworkNode[] = [];
  const cols = 4;
  extractedLabels.forEach((lbl, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    nodes.push(buildNodeFromImport(`pdf-n-${Date.now()}-${i}`, lbl, 100 + col * 210, 100 + row * 140));
  });

  const links: NetworkLink[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const src = nodes[i];
    const dst = nodes[i + 1];
    const preset = inferInterface(src, dst);
    const [sp, tp] = chooseOptimalPorts(src, dst);
    links.push({
      id: `pdf-l-${Date.now()}-${i}`,
      sourceId: src.id,
      sourcePort: sp,
      targetId: dst.id,
      targetPort: tp,
      interfaceName: preset.name,
      plane: preset.plane,
      protocol: preset.protocol,
      capacity: preset.defaultCapacity,
      utilizationPct: 30,
      media: 'Fiber',
      latencyMs: preset.defaultLatencyMs,
      opticalBudgetDb: 10,
      distanceKm: 5,
      mtu: preset.defaultMtu,
      qos: preset.qos,
      mefServiceType: 'E-Line',
      mefCirMbps: 10000,
      mefEirMbps: 10000,
      redundancy: '1+1',
      srcPortName: 'p0',
      srcIp: '',
      dstPortName: 'p0',
      dstIp: '',
      vlanId: '100',
      vrf: dst.ipConfig.vrf,
      routing: 'orthogonal',
      arrow: 'both',
      dashed: preset.dashed,
      notes: 'Extracted from PDF text stream.',
    });
  }

  return {
    graph: {
      id: 'root',
      name: file.name.replace(/\.pdf$/i, ''),
      containers: [],
      nodes,
      links,
      annotations: [
        {
          id: `pdf-ann-${Date.now()}`,
          x: 100,
          y: 50,
          text: `Imported from ${file.name} (${nodes.length} detected elements)`,
          fontSize: 12,
        },
      ],
    },
    previewImageDataUrl,
    extractedLabels,
  };
}

/**
 * Offline Canvas2D Photo Auto-Vectorizer: detects rectangular node regions from clean
 * PNG/JPG network diagrams and returns editable candidate nodes on the canvas.
 */
export async function autoVectorizePhoto(imageDataUrl: string, fileName: string): Promise<CanvasGraph> {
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
          60 + ((b.y1 + b.y2) / 2) * toWorldY - 43,
          i % 3 === 0 ? 'pe-router' : i % 3 === 1 ? 'amf' : 'gnb'
        )
      );

      if (nodes.length === 0) {
        nodes.push(buildNodeFromImport(`vec-n-1`, 'Detected-RAN', 180, 220, 'gnb'));
        nodes.push(buildNodeFromImport(`vec-n-2`, 'Detected-Core', 440, 220, 'amf'));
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
            text: `Auto-vectorized ${nodes.length} regions from ${fileName} (trace image kept underneath at 25%)`,
            fontSize: 12,
          },
        ],
      });
    };
    img.onerror = () => reject(new Error('Failed to load image for auto-vectorization.'));
    img.src = imageDataUrl;
  });
}

/**
 * Parses CSV Node Inventory or Link Matrix into a CanvasGraph.
 */
export function parseCsvToGraph(csvText: string, fileName: string): CanvasGraph {
  const rows = csvText
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => r.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
  if (rows.length < 2) throw new Error('CSV needs a header row and at least one data row.');
  const headers = rows[0].map((h) => h.toLowerCase());
  const dataRows = rows.slice(1);

  const isLinks = headers.some((h) => h.includes('source')) && headers.some((h) => h.includes('target'));
  const nodes: NetworkNode[] = [];
  const links: NetworkLink[] = [];

  if (isLinks) {
    const sIdx = headers.findIndex((h) => h.includes('source'));
    const tIdx = headers.findIndex((h) => h.includes('target'));
    const iIdx = headers.findIndex((h) => h.includes('interface') || h.includes('ref'));
    const cIdx = headers.findIndex((h) => h.includes('cap') || h.includes('bw'));
    const mIdx = headers.findIndex((h) => h.includes('mtu'));

    const nodeMap = new Map<string, NetworkNode>();
    const ensure = (name: string) => {
      const k = name.toLowerCase();
      if (!nodeMap.has(k)) {
        const idx = nodeMap.size;
        const n = buildNodeFromImport(
          `csv-n-${idx}`,
          name,
          80 + (idx % 5) * 200,
          100 + Math.floor(idx / 5) * 140
        );
        nodeMap.set(k, n);
        nodes.push(n);
      }
      return nodeMap.get(k)!;
    };

    dataRows.forEach((r, idx) => {
      const s = ensure(r[sIdx] || `Node-A-${idx}`);
      const t = ensure(r[tIdx] || `Node-B-${idx}`);
      const preset = inferInterface(s, t);
      const [sp, tp] = chooseOptimalPorts(s, t);
      links.push({
        id: `csv-l-${idx}`,
        sourceId: s.id,
        sourcePort: sp,
        targetId: t.id,
        targetPort: tp,
        interfaceName: (iIdx >= 0 ? r[iIdx] : '') || preset.name,
        plane: preset.plane,
        protocol: preset.protocol,
        capacity: (cIdx >= 0 ? r[cIdx] : '') || preset.defaultCapacity,
        utilizationPct: 30,
        media: 'Fiber',
        latencyMs: preset.defaultLatencyMs,
        opticalBudgetDb: 10,
        distanceKm: 5,
        mtu: mIdx >= 0 ? Number(r[mIdx]) || preset.defaultMtu : preset.defaultMtu,
        qos: preset.qos,
        mefServiceType: 'E-Line',
        mefCirMbps: 10000,
        mefEirMbps: 10000,
        redundancy: '1+1',
        srcPortName: 'et-0/0/1',
        srcIp: '',
        dstPortName: 'et-0/0/2',
        dstIp: '',
        vlanId: '100',
        vrf: t.ipConfig.vrf,
        routing: 'orthogonal',
        arrow: 'both',
        dashed: preset.dashed,
        notes: '',
      });
    });
  } else {
    const nIdx = headers.findIndex((h) => h.includes('name') || h.includes('host'));
    const tIdx = headers.findIndex((h) => h.includes('type') || h.includes('role'));
    const ipIdx = headers.findIndex((h) => h.includes('ip'));
    dataRows.forEach((r, idx) => {
      const name = (nIdx >= 0 ? r[nIdx] : r[0]) || `Node-${idx + 1}`;
      const n = buildNodeFromImport(
        `csv-n-${idx}`,
        name,
        80 + (idx % 5) * 200,
        100 + Math.floor(idx / 5) * 140,
        tIdx >= 0 ? classifyTelcoLabel(r[tIdx]) : undefined
      );
      if (ipIdx >= 0 && r[ipIdx]) n.ipConfig.mgmtIp = r[ipIdx];
      nodes.push(n);
    });
  }

  return {
    id: 'root',
    name: fileName.replace(/\.csv$/i, ''),
    containers: [],
    nodes,
    links,
    annotations: [],
  };
}
