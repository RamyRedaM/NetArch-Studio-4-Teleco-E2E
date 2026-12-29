import { NetworkContainer, NetworkLink, NetworkNode } from '../types/network';
import { ELEMENT_LIBRARY, ELEMENT_MAP } from '../data/library';
import { inferInterface, PLANE_STYLES, presetForName } from '../data/interfaces';
import { chooseOptimalPorts } from '../engine/router';
import { safeHexColor } from './security';

/**
 * Intelligent Telco Classifier mapping imported PPTX/PDF/XML/Photo labels
 * to standards-recognized NetArch library element IDs, or null when nothing is recognized.
 */
export function matchTelcoLabel(label: string): string | null {
  const s = label.trim().toLowerCase();
  if (!s) return null;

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
    [/\bpe\b|7750|asr9k|\bmx\d/, 'pe-router'],
    [/spine/, 'spine-sw'],
    [/leaf|\btor\b/, 'leaf-sw'],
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
    [/\bmef\b|\buni\b|\benni\b/, 'mef-demarc'],
    [/\bue\b|phone|handset|user/, 'ue-phone'],
    [/agv|robot/, 'agv'],
    [/\bcloud\b|aws|azure/, 'public-cloud'],
  ];
  for (const [rx, id] of patterns) {
    if (rx.test(s)) return id;
  }
  return null;
}

export function buildNodeFromImport(
  id: string,
  name: string,
  x: number,
  y: number,
  typeOverride?: string
): NetworkNode {
  const type = typeOverride && ELEMENT_MAP[typeOverride] ? typeOverride : matchTelcoLabel(name) ?? 'pe-router';
  const def = ELEMENT_MAP[type] ?? ELEMENT_MAP['pe-router'];
  return {
    id,
    type,
    category: def.category,
    name: name.replace(/\s+/g, ' ').trim().slice(0, 64) || def.shortCode,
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

const PORTS = ['N', 'S', 'E', 'W'];
const ROUTINGS = ['orthogonal', 'bezier', 'straight', 'sba-bus'];
const ARROWS = ['none', 'forward', 'both'];

/** Copies only fields that exist in the target, and only when the value fits the same type. */
export function overlay<T extends object>(target: T, src: unknown): T {
  if (!src || typeof src !== 'object') return target;
  const out = target as Record<string, unknown>;
  for (const [k, v] of Object.entries(src)) {
    if (!Object.prototype.hasOwnProperty.call(out, k) || v === undefined || v === null) continue;
    const cur = out[k];
    if (typeof cur === 'number') {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      if (Number.isFinite(n)) out[k] = n;
    } else if (typeof cur === 'boolean') {
      if (typeof v === 'boolean') out[k] = v;
      else if (v === 'true' || v === 'false') out[k] = v === 'true';
    } else if (typeof cur === 'string' && (typeof v === 'string' || typeof v === 'number')) out[k] = String(v);
  }
  return target;
}

/** Builds a complete link from whatever the file states; the named interface supplies the rest. */
export function buildLinkFromImport(id: string, src: NetworkNode, dst: NetworkNode, given: Record<string, unknown> = {}): NetworkLink {
  const name = typeof given.interfaceName === 'string' ? given.interfaceName.trim() : '';
  const preset = (name && presetForName(name)) || inferInterface(src, dst);
  const [sp, tp] = chooseOptimalPorts(src, dst);
  const link: NetworkLink = {
    id,
    sourceId: src.id,
    sourcePort: sp,
    targetId: dst.id,
    targetPort: tp,
    interfaceName: name || preset.name,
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
    srcPortName: '',
    srcIp: '',
    dstPortName: '',
    dstIp: '',
    vlanId: '100',
    vrf: dst.ipConfig.vrf,
    routing: 'orthogonal',
    arrow: 'both',
    dashed: preset.dashed,
    notes: '',
  };
  overlay(link, { ...given, id, sourceId: src.id, targetId: dst.id, interfaceName: link.interfaceName });
  if (typeof given.customColor === 'string' && given.customColor.trim()) {
    const c = safeHexColor(given.customColor, '');
    if (c) link.customColor = c;
  }
  for (const k of ['bendX', 'bendY'] as const) {
    const v = given[k];
    if ((typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(Number(v))) link[k] = Number(v);
  }
  if (!PORTS.includes(link.sourcePort)) link.sourcePort = sp;
  if (!PORTS.includes(link.targetPort)) link.targetPort = tp;
  if (!ROUTINGS.includes(link.routing)) link.routing = 'orthogonal';
  if (!ARROWS.includes(link.arrow)) link.arrow = 'both';
  if (!Object.prototype.hasOwnProperty.call(PLANE_STYLES, link.plane)) link.plane = preset.plane;
  return link;
}

/** Completes a node from any JSON or XML so the app never meets a missing field. */
export function completeNode(raw: Record<string, unknown>, i: number): NetworkNode {
  const name = String(raw.name ?? raw.label ?? raw.id ?? `Node-${i + 1}`);
  const num = (v: unknown, d: number) => (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  const x = num(raw.x, 100 + (i % 6) * 190);
  const y = num(raw.y, 120 + Math.floor(i / 6) * 150);
  const t = typeof raw.type === 'string' ? raw.type : '';
  const n = buildNodeFromImport(String(raw.id ?? `n-${i}`), name, x, y, ELEMENT_MAP[t] ? t : matchTelcoLabel(t) ?? undefined);
  overlay(n, { ...raw, id: n.id, type: n.type, name, x, y });
  if (!(n.width > 0)) n.width = 112;
  if (!(n.height > 0)) n.height = 86;
  overlay(n.ipConfig, raw.ipConfig);
  overlay(n.specs, raw.specs);
  if (typeof raw.zoneId === 'string' && raw.zoneId) n.zoneId = raw.zoneId;
  if (typeof raw.drillDownCanvasId === 'string' && raw.drillDownCanvasId) n.drillDownCanvasId = raw.drillDownCanvasId;
  if (Array.isArray(raw.customFields)) {
    n.customFields = raw.customFields
      .filter((f): f is { key: unknown; value: unknown } => !!f && typeof f === 'object')
      .map((f) => ({ key: String(f.key ?? ''), value: String(f.value ?? '') }));
  }
  return n;
}

export function completeZone(raw: Record<string, unknown>, i: number): NetworkContainer {
  const z: NetworkContainer = {
    id: String(raw.id ?? `z-${i}`),
    label: `Zone ${i + 1}`,
    containerType: 'Domain Swimlane',
    x: 40,
    y: 60,
    width: 260,
    height: 360,
    color: '#38bdf8',
    metadata: {},
  };
  overlay(z, { ...raw, id: z.id });
  if (!/^#[0-9a-f]{6}$/i.test(z.color)) z.color = '#38bdf8';
  if (typeof raw.drillDownCanvasId === 'string' && raw.drillDownCanvasId) z.drillDownCanvasId = raw.drillDownCanvasId;
  if (raw.metadata && typeof raw.metadata === 'object') {
    for (const k of ['region', 'vrf', 'snssai', 'cloudVendor', 'complianceProfile'] as const) {
      const v = (raw.metadata as Record<string, unknown>)[k];
      if (typeof v === 'string') z.metadata[k] = v;
    }
  }
  return z;
}
