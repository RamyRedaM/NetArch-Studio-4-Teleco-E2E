import { ELEMENT_LIBRARY, ELEMENT_MAP } from '../data/library';
import { autoLayout } from '../engine/layout';
import { CanvasGraph, NetworkContainer, NetworkLink, NetworkNode } from '../types/network';
import { buildLinkFromImport, buildNodeFromImport, matchTelcoLabel } from './importModel';
import { neutralizeCsvCell } from './security';

/* --------------------------------- Export --------------------------------- */

type Row = Record<string, string | number>;
export interface NetboxFile {
  name: string;
  text: string;
}

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'item';
const cell = (v: string | number) => {
  // Neutralize leading = + @ tab CR and formula-like - so spreadsheets cannot run formulas
  const s = String(v).replace(/[\r\n]+/g, ' ');
  const safe = neutralizeCsvCell(s);
  return /[",]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const csv = (cols: string[], rows: Row[]) => [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c] ?? '')).join(','))].join('\n') + '\n';
const RADIO = /^(nr-uu|lte-uu|uu|um|nr uu|pc5|ntn|rf)\b/i;
const V4 = /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/;
const V6 = /^[0-9a-f:]+\/\d{1,3}$/i;

function speedType(capacity: string): string {
  const g = Number(capacity.match(/([\d.]+)\s*(?:g|gbps)\b/i)?.[1] ?? 0);
  return ({ 1: '1000base-x-sfp', 10: '10gbase-x-sfpp', 25: '25gbase-x-sfp28', 40: '40gbase-x-qsfpp', 50: '50gbase-x-sfp56', 100: '100gbase-x-qsfp28', 200: '200gbase-x-qsfp56', 400: '400gbase-x-qsfpdd', 800: '800gbase-x-qsfpdd' } as Record<number, string>)[g] ?? 'other';
}

/** CSV files for NetBox bulk import, numbered in the order they must be loaded. */
export function buildNetboxFiles(graph: CanvasGraph): NetboxFile[] {
  const uniq = <T extends Row>(rows: T[], key: (r: T) => string) => [...new Map(rows.map((r) => [key(r), r])).values()];
  const site = (n: NetworkNode) => n.specs.site.trim() || 'Main-Site';
  const maker = (n: NetworkNode) => n.vendor.trim() || 'Vendor-Neutral';
  const model = (n: NetworkNode) => n.model.trim() || ELEMENT_MAP[n.type]?.shortCode || n.type;
  const hardware = (n: NetworkNode) => n.deployment === 'PNF';

  const names = new Map<string, string>();
  const seen = new Set<string>();
  for (const n of graph.nodes) {
    let s = n.name.trim().slice(0, 60) || n.type;
    for (let i = 2; seen.has(s.toLowerCase()); i++) s = `${n.name.trim().slice(0, 56)}-${i}`;
    seen.add(s.toLowerCase());
    names.set(n.id, s);
  }

  // One height per device type: NetBox keeps it on the type, not on the device
  const height = new Map<string, number>();
  const typeKey = (n: NetworkNode) => `${maker(n)}|${model(n)}`.toLowerCase();
  for (const n of graph.nodes) height.set(typeKey(n), Math.max(height.get(typeKey(n)) ?? 0, hardware(n) ? Math.min(42, Math.max(1, Math.round(n.specs.rackHeightU) || 1)) : 0));

  // Rack units that are taken, so that no two devices claim the same position
  const units = new Map<string, Set<number>>();
  const spot = (n: NetworkNode): number | '' => {
    const k = `${site(n)}|${n.specs.rackId}`.toLowerCase();
    const h = height.get(typeKey(n))!;
    if (!units.has(k)) units.set(k, new Set());
    const used = units.get(k)!;
    const free = (u: number) => u >= 1 && u + h - 1 <= 42 && Array.from({ length: h }, (_, i) => u + i).every((x) => !used.has(x));
    const want = Math.round(n.specs.rackRu) || 1;
    const u = free(want) ? want : Array.from({ length: 42 }, (_, i) => i + 1).find(free);
    if (!u || !h) return '';
    for (let i = 0; i < h; i++) used.add(u + i);
    return u;
  };

  const makers = uniq(graph.nodes.map((n) => ({ name: maker(n), slug: slug(maker(n)) })), (r) => r.slug);
  const makerName = new Map(makers.map((m) => [m.slug, m.name]));
  const types = uniq(graph.nodes.map((n) => ({ manufacturer: makerName.get(slug(maker(n)))!, model: model(n), slug: slug(`${maker(n)} ${model(n)}`), u_height: height.get(typeKey(n))!, is_full_depth: 'false' })), (r) => r.slug);
  const typeModel = new Map(types.map((t) => [t.slug, t.model]));
  const roles = uniq(graph.nodes.map((n) => {
    const d = ELEMENT_MAP[n.type];
    return { name: d?.label ?? n.type, slug: slug(n.type), color: /^#[0-9a-f]{6}$/i.test(d?.accentColor ?? '') ? d.accentColor.slice(1).toLowerCase() : '9e9e9e' };
  }), (r) => r.slug);
  const sites = uniq(graph.nodes.map((n) => ({ name: site(n), slug: slug(site(n)), status: 'active' })), (r) => r.slug);
  const siteName = new Map(sites.map((s) => [s.slug, s.name]));
  const siteOf = (n: NetworkNode) => siteName.get(slug(site(n)))!;
  const racks = uniq(graph.nodes.filter((n) => hardware(n) && n.specs.rackId.trim()).map((n) => ({ site: siteOf(n), name: n.specs.rackId.trim(), status: 'active', width: 19, u_height: 42 })), (r) => `${r.site}|${r.name}`.toLowerCase());
  const status = { Existing: 'active', New: 'planned', Swap: 'staged', Retire: 'decommissioning' } as const;
  const devices = graph.nodes.map((n): Row => {
    const racked = hardware(n) && !!n.specs.rackId.trim();
    const position = racked ? spot(n) : '';
    return { name: names.get(n.id)!, role: ELEMENT_MAP[n.type]?.label ?? n.type, manufacturer: makerName.get(slug(maker(n)))!, device_type: typeModel.get(slug(`${maker(n)} ${model(n)}`))!, status: status[n.status] ?? 'active', site: siteOf(n), rack: racked ? n.specs.rackId.trim() : '', position, face: position === '' ? '' : 'front', description: `${n.deployment}, ${n.specs.redundancy}` };
  });

  const ifaces: Row[] = [];
  const cables: Row[] = [];
  const ips: Row[] = [];
  // NetBox finds the VRF of an interface by its route distinguisher, and the VRF of an address by its name
  const vrfs = new Map<string, string>();
  const rd = (name: string) => {
    if (!name) return '';
    if (!vrfs.has(name)) vrfs.set(name, `64512:${vrfs.size + 1}`);
    return vrfs.get(name)!;
  };
  const usedIp = new Set<string>();
  const addIp = (ip: string, device: string, iface: string, vrf = '', primary = false) => {
    if (!V4.test(ip) && !V6.test(ip)) return;
    const key = `${vrf}|${ip.split('/')[0]}`;
    if (usedIp.has(key)) return; // NetBox refuses the same address twice
    usedIp.add(key);
    rd(vrf);
    ips.push({ address: ip, vrf, status: 'active', device, interface: iface, is_primary: primary ? 'true' : 'false' });
  };
  const portNames = new Map<string, Set<string>>();
  for (const n of graph.nodes) {
    const d = names.get(n.id)!;
    portNames.set(n.id, new Set(['mgmt0', 'lo0']));
    ifaces.push({ device: d, name: 'mgmt0', type: hardware(n) ? '1000base-t' : 'virtual', enabled: 'true', mgmt_only: 'true' });
    if (n.ipConfig.loopbackIp) ifaces.push({ device: d, name: 'lo0', type: 'virtual', enabled: 'true', mgmt_only: 'false' });
    addIp(n.ipConfig.mgmtIp, d, 'mgmt0', '', true);
    addIp(n.ipConfig.mgmtIpv6, d, 'mgmt0', '', true);
    addIp(n.ipConfig.loopbackIp, d, 'lo0');
  }
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  for (const l of graph.links) {
    const [a, b] = [byId.get(l.sourceId), byId.get(l.targetId)];
    if (!a || !b || a === b) continue;
    // Only two physical boxes have a cable between them. Other links become interfaces that share a subnet.
    const cabled = hardware(a) && hardware(b) && !RADIO.test(l.interfaceName);
    const port = (n: NetworkNode, wanted: string, peer: NetworkNode, ip: string) => {
      const used = portNames.get(n.id)!;
      let name = wanted.trim().slice(0, 60);
      for (let i = 1; !name || used.has(name); i++) name = `et-0/0/${i}`;
      used.add(name);
      const mtu = l.mtu >= 1 && l.mtu <= 65536 ? Math.round(l.mtu) : '';
      ifaces.push({ device: names.get(n.id)!, name, type: cabled ? speedType(l.capacity) : 'virtual', enabled: 'true', mgmt_only: 'false', mtu, vrf: rd(l.vrf.trim()), description: `${l.interfaceName} to ${names.get(peer.id)}`.slice(0, 190) });
      addIp(ip, names.get(n.id)!, name, l.vrf.trim());
      return name;
    };
    const [pa, pb] = [port(a, l.srcPortName, b, l.srcIp), port(b, l.dstPortName, a, l.dstIp)];
    if (cabled) cables.push({ side_a_device: names.get(a.id)!, side_a_type: 'dcim.interface', side_a_name: pa, side_b_device: names.get(b.id)!, side_b_type: 'dcim.interface', side_b_name: pb, type: 'smf', status: 'connected', label: l.interfaceName.slice(0, 95) });
  }

  const vids = new Map<number, string>();
  const vlan = (text: string, vrf: string) => text.split(/[,;\s]+/).forEach((t) => {
    const v = Number(t);
    if (Number.isInteger(v) && v >= 1 && v <= 4094 && !vids.has(v)) vids.set(v, vrf);
  });
  graph.links.forEach((l) => vlan(l.vlanId, l.vrf));
  graph.nodes.forEach((n) => vlan(n.ipConfig.vlans, n.ipConfig.vrf));

  const files: Array<[string, string[], Row[]]> = [
    ['sites', ['name', 'slug', 'status'], sites],
    ['manufacturers', ['name', 'slug'], makers],
    ['device-types', ['manufacturer', 'model', 'slug', 'u_height', 'is_full_depth'], types],
    ['device-roles', ['name', 'slug', 'color'], roles],
    ['racks', ['site', 'name', 'status', 'width', 'u_height'], racks],
    ['devices', ['name', 'role', 'manufacturer', 'device_type', 'status', 'site', 'rack', 'position', 'face', 'description'], devices],
    ['vrfs', ['name', 'rd'], [...vrfs].map(([name, id]) => ({ name, rd: id }))],
    ['vlans', ['vid', 'name', 'status', 'description'], [...vids].sort((x, y) => x[0] - y[0]).map(([vid, vrf]) => ({ vid, name: `VLAN-${vid}`, status: 'active', description: vrf }))],
    ['interfaces', ['device', 'name', 'type', 'enabled', 'mgmt_only', 'mtu', 'vrf', 'description'], ifaces],
    ['cables', ['side_a_device', 'side_a_type', 'side_a_name', 'side_b_device', 'side_b_type', 'side_b_name', 'type', 'status', 'label'], cables],
    ['ip-addresses', ['address', 'vrf', 'status', 'device', 'interface', 'is_primary'], ips],
  ];
  const kept = files.filter(([, , rows]) => rows.length);
  const out = kept.map(([name, cols, rows], i) => ({ name: `${String(i + 1).padStart(2, '0')}-${name}.csv`, text: csv(cols, rows) }));
  const menu: Record<string, string> = { sites: 'Organization > Sites', manufacturers: 'Devices > Manufacturers', 'device-types': 'Devices > Device Types', 'device-roles': 'Devices > Device Roles', racks: 'Racks > Racks', devices: 'Devices > Devices', vrfs: 'IPAM > VRFs', vlans: 'IPAM > VLANs', interfaces: 'Devices > Interfaces', cables: 'Connections > Cables', 'ip-addresses': 'IPAM > IP Addresses' };
  out.push({
    name: 'README.txt',
    text: `NetBox import files from NetArch Studio Pro\n\nLoad the files in number order. In NetBox open the page, choose Import, then upload the file as CSV.\n\n${kept.map(([name], i) => `${String(i + 1).padStart(2, '0')}  ${menu[name]}`).join('\n')}\n\nNotes\n- Try it on a test NetBox first. If a site, manufacturer, role or VLAN already exists, delete that row from the file.\n- Cables are made only between two physical elements (PNF). Links between software functions become virtual interfaces that share a subnet.\n- Two devices never get the same rack position. A device that does not fit is placed in the rack without a position.\n`,
  });
  return out;
}

/* --------------------------------- Import --------------------------------- */

const norm = (h: string) => h.toLowerCase().replace(/^\ufeff/, '').replace(/[^a-z0-9]+/g, ' ').trim();
type Table = Array<Record<string, string>>;

const toTable = (rows: string[][]): Table => {
  const head = (rows[0] ?? []).map(norm);
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
};

/** REST API objects refer to others as nested objects: reduce each one to its name. */
function flat(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(flat).filter(Boolean).join(', ');
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return flat(o.name ?? o.model ?? o.address ?? o.value ?? o.display);
  }
  return String(v);
}

type Kind = 'devices' | 'cables' | 'interfaces' | 'ips' | 'other';
function kindOf(head: string[]): Kind {
  const has = (...k: string[]) => k.every((x) => head.includes(x));
  if (has('side a device', 'side b device') || has('termination a', 'termination b') || has('a terminations', 'b terminations')) return 'cables';
  if (head.includes('address') || (head.includes('ip address') && (head.includes('assigned') || head.includes('parent') || head.includes('dns name')))) return 'ips';
  if (has('device', 'name') && (head.includes('enabled') || head.includes('mtu') || head.includes('mgmt only') || head.includes('cable'))) return 'interfaces';
  if (has('name') && head.includes('site') && (head.includes('role') || head.includes('device type') || head.includes('type'))) return 'devices';
  return 'other';
}

export const looksLikeNetbox = (head: string[]) => kindOf(head.map(norm)) !== 'other' && !head.map(norm).includes('hostname');

/**
 * Builds a design from NetBox data: bulk import files, the CSV that NetBox exports, or REST API JSON.
 * The devices table is required. Cables, interfaces and IP addresses add the links and the address plan.
 */
export function netboxToGraph(files: Array<{ name: string; rows?: string[][]; json?: unknown }>): CanvasGraph {
  const found: Record<Kind, Table> = { devices: [], cables: [], interfaces: [], ips: [], other: [] };
  const rawCables: Array<Record<string, unknown>> = [];
  const rawIps: Array<Record<string, unknown>> = [];
  for (const f of files) {
    if (f.rows) {
      const t = toTable(f.rows);
      if (t.length) found[kindOf(Object.keys(t[0]))].push(...t);
      continue;
    }
    const list = Array.isArray(f.json) ? f.json : (f.json as { results?: unknown[] })?.results;
    if (!Array.isArray(list)) continue;
    for (const o of list as Array<Record<string, unknown>>) {
      if (Array.isArray(o.a_terminations)) rawCables.push(o);
      else if (typeof o.address === 'string') rawIps.push(o);
      else {
        const row = Object.fromEntries(Object.entries(o).map(([k, v]) => [norm(k), flat(v)]));
        const kind = o.device_type ? 'devices' : o.device && 'mtu' in o ? 'interfaces' : 'other';
        found[kind].push(row);
      }
    }
  }
  if (!found.devices.length) throw new Error('No NetBox device list was found. Export Devices as CSV, and add Cables and IP Addresses for links and addresses.');

  const label = new Map(ELEMENT_LIBRARY.map((e) => [e.label.toLowerCase(), e.id]));
  const id = new Map<string, NetworkNode>();
  const zones = new Map<string, NetworkContainer>();
  const palette = ['#10b981', '#0ea5e9', '#a855f7', '#f59e0b', '#f97316', '#ec4899', '#14b8a6'];
  const nodes: NetworkNode[] = [];
  found.devices.forEach((r, i) => {
    const name = r.name || r.device || `Device-${r.id || i + 1}`;
    if (id.has(name.toLowerCase())) return;
    const role = r.role || r['device role'] || '';
    const model = r['device type'] || r.type || '';
    const type = label.get(role.toLowerCase()) ?? matchTelcoLabel(name) ?? matchTelcoLabel(role) ?? matchTelcoLabel(model) ?? undefined;
    const n = buildNodeFromImport(`nb${nodes.length + 1}`, name, (i % 8) * 200, Math.floor(i / 8) * 150, type);
    const site = r.site || 'Main-Site';
    if (!zones.has(site)) zones.set(site, { id: `nbz${zones.size + 1}`, label: site, containerType: 'Data Center', x: zones.size * 400, y: 0, width: 300, height: 400, color: palette[zones.size % palette.length], metadata: {} });
    n.zoneId = zones.get(site)!.id;
    n.notes = '';
    if (r.manufacturer) n.vendor = r.manufacturer;
    if (model) n.model = model;
    const st = (r.status || '').toLowerCase();
    n.status = st === 'planned' ? 'New' : st === 'staged' ? 'Swap' : st === 'decommissioning' ? 'Retire' : 'Existing';
    n.specs.site = site;
    n.specs.dc = r.location || site;
    n.specs.rackId = r.rack || '';
    n.specs.swVersion = '';
    const pos = Number((r.position || '').replace(/^u/i, ''));
    if (pos > 0) n.specs.rackRu = Math.round(pos);
    const [dep, red] = (r.description || '').split(/,\s*/);
    if (['PNF', 'VNF', 'CNF', 'Cloud', 'SaaS'].includes(dep)) n.deployment = dep as NetworkNode['deployment'];
    if (['Single', '1+1', 'N+1', 'Geo-HA', 'Active-Active'].includes(red)) n.specs.redundancy = red as NetworkNode['specs']['redundancy'];
    const main = (r['primary ip'] || r['ip address'] || r['primary ip4'] || '').split(/[\s(]/)[0];
    if (V4.test(main)) n.ipConfig.mgmtIp = main;
    nodes.push(n);
    id.set(name.toLowerCase(), n);
  });

  // Addresses and settings per device and interface
  const ipOf = new Map<string, string>();
  const place = (device: string, iface: string, address: string, primary: boolean) => {
    const n = id.get(device.toLowerCase());
    if (!n || !address) return;
    if (/^(lo|loopback|system)/i.test(iface)) {
      if (V4.test(address)) n.ipConfig.loopbackIp = address;
    } else if (primary || /mgmt|management|^me\d|^fxp/i.test(iface)) {
      if (V4.test(address)) n.ipConfig.mgmtIp = address;
      else if (V6.test(address)) n.ipConfig.mgmtIpv6 = address;
    } else if (V4.test(address)) ipOf.set(`${device}|${iface}`.toLowerCase(), address);
  };
  for (const r of found.ips) place(r.device || r.parent || '', r.interface || r['assigned object'] || '', r.address || r['ip address'], r['is primary'] === 'true');
  for (const o of rawIps) {
    const a = o.assigned_object as { name?: string; device?: { name?: string } } | null;
    place(a?.device?.name ?? '', a?.name ?? '', String(o.address), false);
  }
  // Our own files name a VRF by its route distinguisher, NetBox exports use the name
  const vrfName = new Map(found.other.filter((r) => r.rd && r.name).map((r) => [r.rd, r.name]));
  for (const r of found.interfaces) r.vrf = vrfName.get(r.vrf) ?? (r.vrf || '').replace(/ \([^)]*\)$/, '');
  const iface = new Map(found.interfaces.map((r) => [`${r.device}|${r.name}`.toLowerCase(), r]));
  // NetBox's interface export also lists the addresses
  for (const r of found.interfaces) for (const a of (r['ip addresses'] || '').split(/[,\s]+/)) place(r.device, r.name, a, false);

  const links: NetworkLink[] = [];
  const joined = new Set<string>();
  const join = (da: string, pa: string, db: string, pb: string, name: string) => {
    const [a, b] = [id.get(da.toLowerCase()), id.get(db.toLowerCase())];
    if (!a || !b || a === b) return;
    const [ka, kb] = [`${da}|${pa}`.toLowerCase(), `${db}|${pb}`.toLowerCase()];
    if (joined.has(ka) || joined.has(kb)) return;
    joined.add(ka).add(kb);
    const [ra, rb] = [iface.get(ka), iface.get(kb)];
    const given: Record<string, unknown> = { interfaceName: name || ra?.description?.replace(/ to [^ ]+$/, '') || '', srcPortName: pa, dstPortName: pb, srcIp: ipOf.get(ka), dstIp: ipOf.get(kb), notes: '' };
    const mtu = Number(ra?.mtu || rb?.mtu);
    if (mtu > 0) given.mtu = mtu;
    if (ra?.vrf || rb?.vrf) given.vrf = ra?.vrf || rb?.vrf;
    const speed = (ra?.type || rb?.type || '').match(/(\d+)\s*g/i)?.[1];
    if (speed) given.capacity = `${speed} Gbps`;
    links.push(buildLinkFromImport(`nbl${links.length + 1}`, a, b, given));
  };
  for (const r of found.cables) {
    const side = (s: 'a' | 'b') => [r[`side ${s} device`] || r[`device ${s}`] || '', r[`side ${s} name`] || r[`termination ${s}`] || ''];
    const [[da, pa], [db, pb]] = [side('a'), side('b')];
    join(da, pa, db, pb, r.label || '');
  }
  for (const o of rawCables) {
    const end = (k: string) => (o[k] as Array<{ object?: { name?: string; device?: { name?: string } } }>)[0]?.object;
    const [a, b] = [end('a_terminations'), end('b_terminations')];
    join(a?.device?.name ?? '', a?.name ?? '', b?.device?.name ?? '', b?.name ?? '', String(o.label ?? ''));
  }
  // Two interfaces that share a /30 or /31 are the two ends of a link, also where no cable is recorded
  const nets = new Map<string, string[]>();
  for (const [k, ip] of ipOf) {
    const m = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)\/(30|31)$/);
    if (!m || joined.has(k)) continue;
    const net = `${m[1]}.${m[2]}.${m[3]}.${Number(m[4]) & (m[5] === '31' ? 254 : 252)}/${m[5]}|${iface.get(k)?.vrf ?? ''}`;
    nets.set(net, [...(nets.get(net) ?? []), k]);
  }
  const realPort = (k: string) => iface.get(k)?.name ?? k.split('|')[1];
  for (const ks of nets.values()) if (ks.length === 2) join(ks[0].split('|')[0], realPort(ks[0]), ks[1].split('|')[0], realPort(ks[1]), '');

  const graph: CanvasGraph = { id: 'root', name: 'NetBox import', nodes, links, containers: [...zones.values()], annotations: [] };
  return autoLayout(graph);
}
