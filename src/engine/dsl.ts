import { CanvasGraph, NetworkContainer, NetworkLink, NetworkNode, PlaneType } from '../types/network';
import { ELEMENT_MAP } from '../data/library';
import { PLANE_STYLES } from '../data/interfaces';
import { matchTelcoLabel } from '../io/importModel';
import { AddressPool, usedAddresses } from './ipam';
import { makeLink, makeNode, newId } from './make';
import { chooseOptimalPorts } from './router';

const DEPLOYMENTS = ['PNF', 'VNF', 'CNF', 'Cloud', 'SaaS'];
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const zoneLabel = (s: string) => oneLine(s.replace(/"/g, "'"));
const nodeName = (s: string) => oneLine(s.replace(/[[\]]/g, ' '));

/** Writes a canvas as text: zones, nodes with type, address and deployment, then links. */
export function graphToDsl(graph: CanvasGraph): string {
  const out = [`# NetArch DSL: ${oneLine(graph.name)}`, '# Edit nodes or links below and click "Apply to Canvas"', ''];
  const line = (n: NetworkNode) => `${nodeName(n.name)} [${n.type}, ip=${n.ipConfig.mgmtIp}, ${n.deployment}]`;
  const zones = new Set(graph.containers.map((c) => c.id));
  for (const c of graph.containers) {
    out.push(`zone "${zoneLabel(c.label)}" {`, ...graph.nodes.filter((n) => n.zoneId === c.id).map((n) => `  ${line(n)}`), '}');
  }
  const loose = graph.nodes.filter((n) => !n.zoneId || !zones.has(n.zoneId));
  if (loose.length) out.push('', ...loose.map(line));
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  out.push('', '# Interfaces & Links');
  for (const l of graph.links) {
    const [s, d] = [byId.get(l.sourceId), byId.get(l.targetId)];
    if (s && d) out.push(`${nodeName(s.name)} --(${oneLine(l.interfaceName)}, ${oneLine(l.capacity)}, ${l.plane}, mtu=${l.mtu})--> ${nodeName(d.name)}`);
  }
  return out.join('\n');
}

export interface DslResult {
  graph: CanvasGraph;
  /** Lines that could not be used, with their numbers. Empty when the whole text was understood. */
  problems: string[];
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** Takes the first item that fits out of the list. */
function take<T>(list: T[], fits: (x: T) => boolean): T | undefined {
  const i = list.findIndex(fits);
  return i < 0 ? undefined : list.splice(i, 1)[0];
}

/** Reads the text back. What it names keeps its other fields and its place; what it no longer names is removed. */
export function parseDsl(text: string, current: CanvasGraph, others: CanvasGraph[] = []): DslResult {
  const problems: string[] = [];
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).map((raw, i) => ({ s: raw.trim(), no: i + 1 })).filter((l) => l.s && !l.s.startsWith('#'));
  const pool = new AddressPool(usedAddresses([current, ...others]));
  const freeZones = [...current.containers];
  const freeNodes = [...current.nodes];
  const freeLinks = [...current.links];
  const zones: NetworkContainer[] = [];
  const nodes: NetworkNode[] = [];
  const moved = new Set<string>();
  const right = Math.max(0, ...current.containers.map((c) => c.x + c.width), ...current.nodes.map((n) => n.x + n.width));
  let newZoneX = right + (right ? 60 : 80);
  let zone: NetworkContainer | undefined;
  let open = 0;

  type Row = { no: number; name: string; type: string; ip?: string; dep?: NetworkNode['deployment']; zone?: NetworkContainer };
  const rows: Row[] = [];
  const linkLines: Array<{ no: number; from: string; to: string; name: string; capacity: string; plane?: PlaneType; mtu?: number }> = [];
  for (const { s, no } of lines) {
    const z = s.match(/^zone\s+"([^"]*)"\s*\{\s*(\})?$/i);
    if (z) {
      if (zone) problems.push(`Line ${no}: the zone opened on line ${open} has no closing }.`);
      const label = zoneLabel(z[1]) || 'Zone';
      const found = take(freeZones, (c) => same(zoneLabel(c.label), label));
      zone = found ?? { id: newId('z'), label, containerType: 'Domain Swimlane', x: newZoneX, y: 70, width: 260, height: 360, color: '#38bdf8', metadata: {} };
      if (!found) newZoneX += 320;
      zones.push(zone);
      open = no;
      if (z[2]) zone = undefined;
      continue;
    }
    if (s === '}') {
      if (!zone) problems.push(`Line ${no}: this } closes nothing.`);
      zone = undefined;
      continue;
    }
    const l = s.match(/^(.+?)\s*--\((.*)\)-->\s*(.+)$/);
    if (l) {
      const parts = l[2].split(',').map((x) => x.trim());
      const row: (typeof linkLines)[number] = { no, from: nodeName(l[1]), to: nodeName(l[3]), name: '', capacity: '' };
      const last = parts[parts.length - 1];
      if (/^mtu\s*=/i.test(last ?? '')) {
        row.mtu = Number(last.split('=')[1]);
        parts.pop();
        if (!Number.isInteger(row.mtu) || row.mtu < 1 || row.mtu > 65535) problems.push(`Line ${no}: "${last}" is not a valid MTU.`);
      }
      if (parts.length > 2) {
        const p = parts.pop()!;
        const plane = Object.keys(PLANE_STYLES).find((k) => same(k, p));
        if (plane) row.plane = plane as PlaneType;
        else problems.push(`Line ${no}: "${p}" is not a plane. Use one of ${Object.keys(PLANE_STYLES).join(', ')}.`);
      }
      if (parts.length > 1) row.capacity = parts.pop()!;
      row.name = parts.join(', ');
      linkLines.push(row);
      continue;
    }
    const n = s.match(/^([^[]+)\[([^\]]*)\]$/);
    if (!n) {
      problems.push(`Line ${no}: "${s.slice(0, 60)}" is not a zone, a node or a link.`);
      continue;
    }
    const row: Row = { no, name: nodeName(n[1]), type: '', zone };
    for (const [i, p] of n[2].split(',').map((x) => x.trim()).entries()) {
      const dep = DEPLOYMENTS.find((d) => same(d, p));
      if (/^ip\s*=/i.test(p)) row.ip = p.slice(p.indexOf('=') + 1).trim();
      else if (dep) row.dep = dep as NetworkNode['deployment'];
      else if (i === 0) {
        const type = ELEMENT_MAP[p.toLowerCase()] && !ELEMENT_MAP[p.toLowerCase()].isContainer ? p.toLowerCase() : matchTelcoLabel(p);
        if (type) row.type = type;
        else problems.push(`Line ${no}: "${p}" is not a known element type.`);
      } else if (p) problems.push(`Line ${no}: "${p}" is not understood. Use ip=... or ${DEPLOYMENTS.join(', ')}.`);
    }
    rows.push(row);
  }
  if (zone) problems.push(`Line ${open}: this zone has no closing }.`);

  // Same name first. A node that is left over with the same type and address was renamed.
  const match = new Map<Row, NetworkNode | undefined>();
  for (const r of rows) match.set(r, take(freeNodes, (n) => same(nodeName(n.name), r.name)));
  for (const r of rows) if (!match.get(r)) match.set(r, take(freeNodes, (n) => !!r.ip && n.ipConfig.mgmtIp === r.ip && n.type === r.type));
  for (const r of rows) {
    const old = match.get(r);
    if (!old) {
      const made = makeNode(r.type || 'pe-router', r.name, 0, 0, pool.node(), { zoneId: r.zone?.id, ...(r.dep ? { deployment: r.dep } : {}) });
      if (r.ip !== undefined) made.ipConfig.mgmtIp = r.ip;
      nodes.push(made);
      moved.add(made.id);
      continue;
    }
    const n: NetworkNode = { ...old, name: same(nodeName(old.name), r.name) ? old.name : r.name, deployment: r.dep ?? old.deployment, zoneId: r.zone?.id, ipConfig: { ...old.ipConfig, mgmtIp: r.ip ?? old.ipConfig.mgmtIp } };
    if (r.type && r.type !== old.type) {
      const [was, def] = [ELEMENT_MAP[old.type], ELEMENT_MAP[r.type]];
      Object.assign(n, { type: r.type, category: def.category, standardRef: def.standardRef, model: !was || old.model === was.shortCode ? def.shortCode : old.model });
    }
    if (old.zoneId !== n.zoneId && !(n.zoneId === undefined && !current.containers.some((c) => c.id === old.zoneId && zones.includes(c)))) moved.add(n.id);
    nodes.push(n);
  }
  place(nodes, zones, moved);

  const links: NetworkLink[] = [];
  const byName = (name: string, no: number) => {
    const n = nodes.find((x) => same(nodeName(x.name), name));
    if (!n) problems.push(`Line ${no}: there is no node called "${name}".`);
    return n;
  };
  const ends = linkLines.map((r) => ({ r, a: byName(r.from, r.no), b: byName(r.to, r.no) }));
  const kept = new Map<object, NetworkLink | undefined>();
  const joins = (l: NetworkLink, e: (typeof ends)[number]) => l.sourceId === e.a?.id && l.targetId === e.b?.id;
  for (const e of ends) kept.set(e, take(freeLinks, (l) => joins(l, e) && same(oneLine(l.interfaceName), e.r.name)));
  for (const e of ends) if (!kept.get(e)) kept.set(e, take(freeLinks, (l) => joins(l, e)));
  for (const e of ends) {
    if (!e.a || !e.b) continue;
    if (e.a === e.b) {
      problems.push(`Line ${e.r.no}: a link needs two different nodes.`);
      continue;
    }
    const old = kept.get(e);
    const base = old ?? makeLink(e.a, e.b, chooseOptimalPorts(e.a, e.b), pool.link());
    links.push({ ...base, interfaceName: e.r.name || base.interfaceName, capacity: e.r.capacity || base.capacity, plane: e.r.plane ?? base.plane, mtu: e.r.mtu ?? base.mtu });
  }
  if (!nodes.length && !zones.length && !problems.length) problems.push('No nodes were found. Expected lines such as: AMF-01 [amf, ip=10.0.0.1/24, CNF]');
  return { graph: { ...current, containers: zones, nodes, links }, problems };
}

/** Finds a free place for new nodes and for nodes that changed zone. A zone grows when it is full. */
function place(nodes: NetworkNode[], zones: NetworkContainer[], moved: Set<string>) {
  const settled = nodes.filter((n) => !moved.has(n.id));
  const free = (x: number, y: number) => settled.every((o) => Math.abs(o.x - x) >= 130 || Math.abs(o.y - y) >= 104);
  const outside = (x: number, y: number) => zones.every((z) => x + 122 < z.x || x > z.x + z.width + 10 || y + 96 < z.y || y > z.y + z.height + 10);
  for (const n of nodes) {
    if (!moved.has(n.id)) continue;
    const zi = zones.findIndex((z) => z.id === n.zoneId);
    const z = zones[zi];
    for (let i = 0, done = false; !done; i++) {
      const cols = z ? Math.max(1, Math.floor((z.width - 30) / 140)) : 6;
      const x = (z ? z.x + 24 : 80) + (i % cols) * 140;
      const y = (z ? z.y + 44 : 100) + Math.floor(i / cols) * 110;
      if (!free(x, y) || (!z && !outside(x, y))) continue;
      Object.assign(n, { x, y });
      if (z && y + 100 > z.y + z.height) zones[zi] = { ...z, height: y + 110 - z.y };
      done = true;
    }
    settled.push(n);
  }
}
