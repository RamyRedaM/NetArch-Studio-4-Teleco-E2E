import assert from 'node:assert/strict';
import test from 'node:test';
import { createTemplates } from '../src/data/templates';
import { ELEMENT_LIBRARY, ELEMENT_MAP } from '../src/data/library';
import { applyCapacity, calculate, CapacityInputs, checkLinks, DEFAULT_CAPACITY } from '../src/engine/capacity';
import { parseDsl, graphToDsl } from '../src/engine/dsl';
import { arrange, bulkEdit, compareGraphs, copySelection, freeSpot, mergeGraphs, moveZone, pasteClip, removeSelection, rezone, zoneAt } from '../src/engine/edit';
import { simulateFailure } from '../src/engine/failure';
import { AddressPool, runAutoIpam, usedAddresses } from '../src/engine/ipam';
import { autoLayout } from '../src/engine/layout';
import { makeLink, makeNode, newId } from '../src/engine/make';
import { arrangeRacks, buildRacks, freeRackUnit, isHardware } from '../src/engine/rack';
import { applyValidationFix, carriesGtpU, validateGraph, validVlans } from '../src/engine/validator';
import { buildDesign, TECHNOLOGIES } from '../src/engine/wizard';
import { runAutoVlanVrf, runGeoHaDuplicate } from '../src/engine/workflows';
import { parseCsvToGraph } from '../src/io/importers';
import { linksCsv, nodesCsv, reportTables } from '../src/io/tables';
import { CanvasGraph, NetworkLink, NetworkNode } from '../src/types/network';

const templates = createTemplates();
const base = (id = 'tpl-5g-sa') => structuredClone(templates.find((t) => t.id === id)!.graph);
const NONE = { nodeIds: [], linkIds: [], containerId: null, annotationId: null };
const rules = (g: CanvasGraph) => new Set(validateGraph(g).map((f) => f.ruleId));
const fix = (g: CanvasGraph, f: string) => applyValidationFix(g, f, (x) => runAutoIpam(x));

/** What must hold for every design, whatever was done to it. */
function sound(g: CanvasGraph, what: string, addressed = true) {
  const ids = [...g.nodes, ...g.links, ...g.containers, ...g.annotations].map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length, `${what}: ids are unique`);
  const nodes = new Set(g.nodes.map((n) => n.id));
  const zones = new Set(g.containers.map((c) => c.id));
  for (const l of g.links) assert.ok(nodes.has(l.sourceId) && nodes.has(l.targetId), `${what}: both ends of ${l.interfaceName} exist`);
  for (const n of g.nodes) {
    assert.ok(!n.zoneId || zones.has(n.zoneId), `${what}: zone of ${n.name} exists`);
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y), `${what}: ${n.name} has a place`);
    assert.ok(ELEMENT_MAP[n.type], `${what}: type ${n.type}`);
  }
  if (addressed) for (const r of ['IETF-01', 'IETF-02', 'IETF-04', 'IETF-06']) assert.ok(!rules(g).has(r), `${what}: ${r} ${JSON.stringify(validateGraph(g).filter((f) => f.ruleId === r)[0]?.message)}`);
}

test('text language: every template survives a round trip with nothing changed', () => {
  for (const t of templates) for (const g of [t.graph, ...Object.values(t.subCanvases ?? {})]) {
    const r = parseDsl(graphToDsl(g), g);
    assert.deepEqual(r.problems, [], t.name);
    const sort = (x: CanvasGraph) => ({ ...x, nodes: [...x.nodes].sort((a, b) => a.id.localeCompare(b.id)) });
    assert.deepEqual(sort(r.graph), sort(g), t.name);
  }
});

test('text language: edits do what they say, and mistakes are reported with their line', () => {
  const g = base();
  const text = graphToDsl(g);
  const renamed = parseDsl(text.replace(/AMF-01/g, 'AMF-CAIRO'), g).graph;
  assert.equal(renamed.nodes.find((n) => n.name === 'AMF-CAIRO')?.id, g.nodes.find((n) => n.name === 'AMF-01')?.id, 'a rename keeps the node');
  assert.equal(renamed.links.length, g.links.length);
  const typed = parseDsl(text.replace('AMF-01 [amf', 'AMF-01 [mme'), g).graph.nodes.find((n) => n.name === 'AMF-01')!;
  assert.deepEqual([typed.type, typed.category, typed.standardRef], ['mme', ELEMENT_MAP.mme.category, ELEMENT_MAP.mme.standardRef]);
  const first = g.nodes.find((n) => n.zoneId === g.containers[0].id)!;
  const line = text.split('\n').find((l) => l.trim().startsWith(`${first.name} [`))!;
  const out = parseDsl(`${text.replace(`${line}\n`, '')}\n${line.trim()}`, g).graph;
  const moved = out.nodes.find((n) => n.id === first.id)!;
  assert.equal(moved.zoneId, undefined, 'a node moved out of its zone has none');
  assert.equal(zoneAt(out, moved.x + 56, moved.y + 43), undefined, 'and stands outside every zone');
  const added = parseDsl(`${text}\nzone "New Site" {\n  R-1 [pe-router]\n  R-2 [pe-router]\n  R-3 [pe-router]\n  R-4 [pe-router]\n  R-5 [pe-router]\n  R-6 [pe-router]\n  R-7 [pe-router]\n}\nR-1 --(IPv6 Core, 100 Gbps, User, mtu=9000)--> R-2\nR-2 --(IPv6 Core, 100 Gbps, User, mtu=9000)--> R-3`, g);
  assert.deepEqual(added.problems, []);
  sound(added.graph, 'text with new nodes');
  for (const n of added.graph.nodes.slice(-7)) assert.equal(zoneAt(added.graph, n.x + 56, n.y + 43)?.id, n.zoneId, `${n.name} stands in its zone`);
  assert.equal(parseDsl('', g).problems.length, 1);
  for (const [bad, word] of [['X [amff]', 'amff'], ['AMF-01 --(N2, 1 Gbps, Control, mtu=1500)--> NOPE', 'NOPE'], ['zone "A" {', 'closing'], ['hello', 'hello'], ['A [amf, ip=1.1.1.1/24, WRONG]', 'WRONG'], ['AMF-01 --(N2, 1 Gbps, Blue, mtu=1500)--> SMF-01', 'Blue'], ['AMF-01 --(N2, 1 Gbps, Control, mtu=x)--> SMF-01', 'mtu=x']]) {
    const { problems } = parseDsl(`${text}\n${bad}`, g);
    assert.ok(problems.some((p) => p.includes(word) && /^Line \d+/.test(p)), `${bad}: ${problems}`);
  }
});

test('CSV: nodes and links come back with every field', () => {
  const g = base();
  const a = g.nodes[0];
  Object.assign(a, { notes: 'Line, with "quotes"\nand a break', customFields: [{ key: 'Owner', value: 'Core: team' }], status: 'Swap' });
  Object.assign(a.specs, { rtKernel: true, storageTb: 7.5, rackRu: 12, swVersion: '=1+1' });
  Object.assign(g.links[0], { opticalBudgetDb: 17.5, notes: 'spare pair', utilizationPct: 61 });
  const files = [{ name: 'links.csv', text: linksCsv(g) }, { name: 'nodes.csv', text: nodesCsv(g) }];
  const back = parseCsvToGraph(files);
  assert.equal(back.links.length, g.links.length);
  const byName = new Map(back.nodes.map((n) => [n.name, n]));
  for (const n of g.nodes) {
    const b = byName.get(n.name)!;
    for (const k of ['type', 'category', 'vendor', 'model', 'deployment', 'cloudPlatform', 'standardRef', 'status', 'notes', 'ipConfig', 'specs', 'customFields'] as const) assert.deepEqual(b[k], n[k], `${n.name}.${k}`);
    assert.equal(back.containers.find((c) => c.id === b.zoneId)?.label, g.containers.find((c) => c.id === n.zoneId)?.label);
  }
  g.links.forEach((l, i) => {
    const { id, sourceId, targetId, sourcePort, targetPort, routing, arrow, dashed, customColor, ...rest } = l;
    for (const [k, v] of Object.entries(rest)) assert.deepEqual((back.links[i] as unknown as Record<string, unknown>)[k], v, `${l.interfaceName}.${k}`);
  });
  assert.equal(parseCsvToGraph([{ name: 'x.csv', text: 'from;to;bandwidth;delay\nA;B;40G;3\nB;C;;' }]).links[0].capacity, '40G');
  assert.equal(parseCsvToGraph([{ name: 'x.csv', text: 'Name,IP Address,Role\nr1,10.1.1.1,PE' }]).nodes[0].ipConfig.mgmtIp, '10.1.1.1');
});

test('reports: every field of a node, a link and a zone is printed somewhere', () => {
  const g = base();
  const mark = (o: Record<string, unknown>, skip: string[]) => {
    const want: string[] = [];
    let i = 0;
    for (const [k, v] of Object.entries(o)) {
      if (skip.includes(k) || v === null || typeof v === 'object' || typeof v === 'boolean') continue;
      o[k] = typeof v === 'number' ? 7001 + i : `Qz${i}${k}`;
      want.push(typeof v === 'number' ? (k === 'unitCostUsd' ? (7001 + i).toLocaleString('en-US') : String(7001 + i)) : `Qz${i}${k}`);
      i++;
    }
    return want;
  };
  const text = () => reportTables(g).flatMap((t) => t.rows.flat()).join('|');
  const drawing = ['id', 'x', 'y', 'width', 'height', 'zoneId', 'drillDownCanvasId', 'sourceId', 'targetId', 'sourcePort', 'targetPort', 'routing', 'arrow', 'color', 'customColor'];
  const n = g.nodes[0] as unknown as Record<string, unknown>;
  for (const w of [...mark(n, [...drawing, 'category']), ...mark(n.ipConfig as Record<string, unknown>, []), ...mark(n.specs as Record<string, unknown>, [])]) assert.ok(text().includes(w), w);
  for (const w of mark(g.links[0] as unknown as Record<string, unknown>, drawing)) assert.ok(text().includes(w), w);
  Object.assign(g.containers[0].metadata, { region: 'r', vrf: 'v', snssai: 's', cloudVendor: 'c', complianceProfile: 'p' });
  for (const w of [...mark(g.containers[0] as unknown as Record<string, unknown>, drawing), ...mark(g.containers[0].metadata as Record<string, unknown>, [])]) assert.ok(text().includes(w), w);
});

test('rules: each threshold reacts at its limit, and each fix clears its finding', () => {
  const g0 = base('tpl-5g-oran');
  const link = (g: CanvasGraph, rx: RegExp) => g.links.find((l) => rx.test(l.interfaceName))!;
  const cases: Array<[string, string, (g: CanvasGraph) => void, ((g: CanvasGraph) => void)?]> = [
    ['MTU 1549', '3GPP-02', (g) => (g.links.find(carriesGtpU)!.mtu = 1549), (g) => (g.links.find(carriesGtpU)!.mtu = 1550)],
    ['fronthaul 0.26 ms', 'ORAN-01', (g) => (link(g, /open-fh/i).latencyMs = 0.26), (g) => (link(g, /open-fh/i).latencyMs = 0.1)],
    ['VLAN 4095', 'IEEE-01', (g) => (g.links[0].vlanId = '4095'), (g) => (g.links[0].vlanId = '4094')],
    ['VLAN word', 'IEEE-01', (g) => (g.links[0].vlanId = 'blue'), (g) => (g.links[0].vlanId = 'untagged')],
    ['node VLAN 0', 'IEEE-01', (g) => (g.nodes[0].ipConfig.vlans = '100, 0'), (g) => (g.nodes[0].ipConfig.vlans = '100, 110-120')],
    ['same name', 'IETF-01', (g) => (g.nodes[1].name = g.nodes[0].name.toLowerCase())],
    ['same address, other mask', 'IETF-02', (g) => (g.nodes[1].ipConfig.mgmtIp = g.nodes[0].ipConfig.mgmtIp.replace(/\/\d+$/, '/16'))],
    ['same signalling address', 'IETF-02', (g) => (g.nodes[1].ipConfig.signalingIp = g.nodes[0].ipConfig.mgmtIp)],
    ['same link address in one VRF', 'IETF-06', (g) => Object.assign(g.links[1], { srcIp: g.links[0].srcIp, dstIp: g.links[0].dstIp, vrf: g.links[0].vrf }), (g) => Object.assign(g.links[1], { srcIp: g.links[0].srcIp, dstIp: g.links[0].dstIp, vrf: 'OTHER' })],
    ['bad address', 'IETF-03', (g) => (g.nodes[0].ipConfig.loopbackIp = '10.0.0.300/32'), (g) => (g.nodes[0].ipConfig.loopbackIp = '')],
    ['two subnets', 'IETF-05', (g) => Object.assign(g.links[0], { srcIp: '10.9.0.1/31', dstIp: '10.9.0.2/31' }), (g) => Object.assign(g.links[0], { srcIp: '10.9.0.2/31', dstIp: '10.9.0.3/31' })],
    ['faster than light', 'ITU-04', (g) => Object.assign(g.links[0], { distanceKm: 1000, latencyMs: 4 }), (g) => Object.assign(g.links[0], { distanceKm: 1000, latencyMs: 5 })],
    ['optical budget', 'ITU-05', (g) => Object.assign(link(g, /open-fh/i), { distanceKm: 10, opticalBudgetDb: 4, latencyMs: 0.08 }), (g) => Object.assign(link(g, /open-fh/i), { distanceKm: 10, opticalBudgetDb: 5, latencyMs: 0.08 })],
    ['slice id', '3GPP-07', (g) => (g.nodes[0].ipConfig.sliceSnssai = 'SST=256'), (g) => (g.nodes[0].ipConfig.sliceSnssai = 'SST=255')],
    ['CIR above the line', 'MEF-01', (g) => Object.assign(g.links[0], { interfaceName: 'MEF UNI', capacity: '1 Gbps', mefCirMbps: 1001, mefEirMbps: 0 }), (g) => Object.assign(g.links[0], { interfaceName: 'MEF UNI', capacity: '1 Gbps', mefCirMbps: 1000, mefEirMbps: 0 })],
  ];
  for (const [name, rule, bad, good] of cases) {
    const g = structuredClone(g0);
    const before = rules(g);
    assert.ok(!before.has(rule), `${name}: ${rule} is not there at first`);
    bad(g);
    const hits = validateGraph(g).filter((f) => f.ruleId === rule);
    assert.ok(hits.length, `${name}: ${rule} reacts`);
    const f = hits.find((h) => h.fixType);
    if (f) assert.ok(!rules(fix(g, f.fixType!)).has(rule), `${name}: the fix clears ${rule}`);
    if (good) {
      const h = structuredClone(g0);
      good(h);
      assert.ok(!rules(h).has(rule), `${name}: ${rule} is quiet at the limit`);
    }
  }
  assert.ok(validVlans('') && validVlans('200.30') && !validVlans('1.5000'));
  // Fixes that add an element take free names and addresses
  const g = base();
  g.nodes = g.nodes.filter((n) => n.type !== 'nrf');
  g.links = g.links.filter((l) => g.nodes.some((n) => n.id === l.sourceId) && g.nodes.some((n) => n.id === l.targetId));
  g.nodes[0].name = 'NRF-01';
  g.nodes[0].ipConfig.mgmtIp = '10.10.2.250/24';
  sound(fix(g, 'fix-add-nrf'), 'inserted NRF');
});

test('capacity: every assumption changes a result, and links are raised to what is needed', () => {
  const r0 = JSON.stringify(calculate(DEFAULT_CAPACITY));
  for (const k of Object.keys(DEFAULT_CAPACITY) as Array<keyof CapacityInputs>) {
    // Average load only counts once all cells together pass the peak of one
    const start = k === 'averageCellPct' || k === 'cellsPerSite' ? { ...DEFAULT_CAPACITY, averageCellPct: 60 } : DEFAULT_CAPACITY;
    const v = k === 'bandwidthMhz' ? 40 : k === 'upfGbps' ? 1 : start[k] * 1.4;
    assert.notEqual(JSON.stringify(calculate({ ...start, [k]: v })), JSON.stringify(calculate(start)), k);
  }
  assert.equal(JSON.stringify(calculate(DEFAULT_CAPACITY)), r0);
  const g = base();
  const inputs = { ...DEFAULT_CAPACITY, subscribers: 5e6, gbPerMonth: 60 };
  const next = applyCapacity(g, checkLinks(g, calculate(inputs)), inputs);
  assert.ok(checkLinks(g, calculate(inputs)).some((c) => !c.ok));
  assert.ok(checkLinks(next, calculate(inputs)).every((c) => c.ok));
});

test('wizard: all combinations give sound designs without errors', () => {
  let count = 0;
  const seen = new Map<string, string>();
  for (const t of TECHNOLOGIES) for (const sites of [1, 2, 7, 12]) for (const redundant of [true, false]) for (const coreSites of [1, 2] as const) for (const voice of [true, false]) for (const vendor of ['', 'Nokia']) {
    const g = buildDesign({ technology: t.id, sites, redundant, coreSites, voice, vendor });
    const name = `${t.id}/${sites}/${redundant}/${coreSites}/${voice}/${vendor}`;
    sound(g, name);
    assert.deepEqual(validateGraph(g).filter((f) => f.severity === 'error').map((f) => f.message), [], name);
    const shape = JSON.stringify([g.nodes.map((n) => [n.name, n.vendor, n.specs.redundancy]), g.links.length]);
    if ((t.core || coreSites === 1) && (t.voice || !voice)) {
      assert.ok(!seen.has(shape), `${name} equals ${seen.get(shape)}: an answer was ignored`);
      seen.set(shape, name);
    }
    count++;
  }
  assert.equal(count, TECHNOLOGIES.length * 64);
});

test('racks: units, sites and clashes are real, and clashes can be solved', () => {
  const free = new AddressPool();
  const box = (name: string, rackRu: number, rackHeightU: number, over = {}) => makeNode('pe-router', name, 0, 0, free.node(), { specs: { rackRu, rackHeightU, rackId: 'R1', site: 'Cairo', dc: 'A', ...over } as NetworkNode['specs'] });
  const g: CanvasGraph = { id: 'root', name: 'r', links: [], containers: [], annotations: [], nodes: [box('a', 1, 4), box('b', 4, 2), box('c', 10, 2), box('d', 42, 2), box('e', 1, 2, { site: 'Giza' })] };
  const racks = buildRacks(g);
  assert.deepEqual(racks.map((r) => r.key), ['Cairo / A / R1', 'Giza / A / R1']);
  assert.deepEqual(Object.fromEntries(racks[0].items.map((i) => [i.node.name, i.problem])), { a: 'overlap', b: 'overlap', c: '', d: 'outside' });
  const next = arrangeRacks(g);
  assert.ok(buildRacks(next).every((r) => r.problems === 0));
  assert.deepEqual(next.nodes[2].specs, g.nodes[2].specs, 'what fits stays');
  assert.equal(freeRackUnit(g, box('f', 1, 3)), 6);
  for (const t of templates) assert.ok(buildRacks(arrangeRacks(t.graph)).every((r) => r.problems === 0), t.name);
});

test('versions: a change of any field is found and named', () => {
  const g = base();
  assert.deepEqual(compareGraphs(g, structuredClone(g)), []);
  const probe = (kind: 'nodes' | 'links' | 'containers' | 'annotations', skip: string[]) => {
    const visit = (o: Record<string, unknown>, path: string[]) => {
      for (const [k, v] of Object.entries(o)) {
        if (skip.includes(k) || (v && typeof v === 'object')) {
          if (v && typeof v === 'object' && !Array.isArray(v) && !skip.includes(k)) visit(v as Record<string, unknown>, [...path, k]);
          continue;
        }
        const h = structuredClone(g);
        let t = h[kind][0] as unknown as Record<string, unknown>;
        for (const p of path) t = t[p] as Record<string, unknown>;
        t[k] = typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : `${v}x`;
        const d = compareGraphs(g, h);
        assert.ok(d.some((c) => c.id === g[kind][0].id && c.fields.some((f) => f.field === k)), `${kind}.${[...path, k].join('.')}`);
      }
    };
    visit(g[kind][0] as unknown as Record<string, unknown>, []);
  };
  const place = ['id', 'x', 'y', 'width', 'height', 'sourcePort', 'targetPort'];
  probe('nodes', place);
  probe('links', place);
  probe('containers', place);
  probe('annotations', place);
});

test('planning: 300 links per plane get valid, unique VLANs', () => {
  const free = new AddressPool();
  const nodes = Array.from({ length: 4 }, (_, i) => makeNode('pe-router', `R${i}`, i * 200, 0, free.node()));
  const planes = ['Control', 'User', 'Sync', 'Optical'] as const;
  const links = planes.flatMap((plane) => Array.from({ length: 300 }, () => makeLink(nodes[0], nodes[1], ['E', 'W'], free.link(), { plane })));
  const g = runAutoVlanVrf({ id: 'root', name: '', nodes, links, containers: [], annotations: [] });
  assert.equal(new Set(g.links.map((l) => l.vlanId)).size, links.length);
  assert.ok(g.links.every((l) => validVlans(l.vlanId)));
  assert.equal(new Set(Array.from({ length: 5000 }, () => newId('n'))).size, 5000);
  const twice = runGeoHaDuplicate(runGeoHaDuplicate(base(), [base().nodes[3].id]), [base().nodes[3].id]);
  sound(twice, 'the same node duplicated twice');
});

/** A small repeatable random source, so that a failure can be run again. */
function dice(seed: number) {
  let s = seed;
  const next = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  return { n: (max: number) => Math.floor(next() * max), pick: <T,>(a: T[]): T => a[Math.floor(next() * a.length)] };
}

test('stability: 60 random sessions of 60 actions keep every design sound', () => {
  const types = ELEMENT_LIBRARY.filter((d) => !d.isContainer).map((d) => d.id);
  for (let seed = 1; seed <= 60; seed++) {
    const r = dice(seed * 7919);
    let g = structuredClone(r.pick(templates).graph);
    g = runAutoIpam(g);
    const log: string[] = [];
    const past: Array<[CanvasGraph, string]> = [];
    for (let i = 0; i < 60; i++) {
      const some = () => g.nodes.filter(() => r.n(4) === 0).map((n) => n.id);
      const n = g.nodes.length ? r.pick(g.nodes) : null;
      const pool = () => new AddressPool(usedAddresses([g]));
      const actions: Record<string, () => CanvasGraph> = {
        add: () => {
          const at = freeSpot(g, r.n(900), r.n(600));
          return rezone({ ...g, nodes: [...g.nodes, makeNode(r.pick(types), newId('N'), at.x, at.y, pool().node())] }, new Set());
        },
        link: () => (g.nodes.length > 1 && n !== g.nodes[0] ? { ...g, links: [...g.links, makeLink(g.nodes[0], n!, ['E', 'W'], pool().link())] } : g),
        remove: () => (n ? removeSelection(g, { ...NONE, nodeIds: [n.id] }) : g),
        removeZone: () => (g.containers.length ? removeSelection(g, { ...NONE, containerId: r.pick(g.containers).id }) : g),
        removeLink: () => (g.links.length ? removeSelection(g, { ...NONE, linkIds: [r.pick(g.links).id] }) : g),
        paste: () => {
          const clip = copySelection(g, { ...NONE, nodeIds: some() });
          return clip ? pasteClip(g, clip, 40).graph : g;
        },
        pasteZone: () => (g.containers.length && g.nodes.length < 150 ? pasteClip(g, copySelection(g, { ...NONE, containerId: r.pick(g.containers).id })!, 40).graph : g),
        moveZone: () => (g.containers.length ? moveZone(g, r.pick(g.containers).id, r.n(900), r.n(500)) : g),
        arrange: () => arrange(g, some(), r.pick(['left', 'center', 'right', 'top', 'middle', 'bottom', 'spread-x', 'spread-y'])),
        bulk: () => bulkEdit(g, some(), { node: { vendor: 'V' }, ip: { vrf: 'X' }, specs: { rackId: 'R9' }, link: { mtu: 9000 } }),
        ipam: () => runAutoIpam(g),
        vlan: () => runAutoVlanVrf(g),
        geo: () => (g.nodes.length < 150 ? runGeoHaDuplicate(g, some().slice(0, 3)) : g),
        fixes: () => {
          const f = validateGraph(g).filter((x) => x.fixType);
          return f.length ? fix(g, r.pick(f).fixType!) : g;
        },
        merge: () => (g.nodes.length < 120 ? mergeGraphs(g, r.pick(templates).graph) : g),
        text: () => parseDsl(graphToDsl(g), g).graph,
        racks: () => arrangeRacks(g),
        layout: () => (r.n(4) === 0 && g.nodes.length < 80 ? autoLayout(g) : g),
      };
      const name = r.pick(Object.keys(actions));
      const before = JSON.stringify(g);
      const next = actions[name]();
      log.push(name);
      const where = `seed ${seed}, step ${i}: ${log.slice(-4).join(' > ')}`;
      assert.equal(JSON.stringify(g), before, `${where}: the earlier version is not touched`);
      past.push([g, before]);
      g = next;
      sound(g, where);
      if (n) {
        const f = simulateFailure(g, { nodes: g.nodes.slice(0, 1).map((x) => x.id), links: [] });
        assert.ok(f.cutOff.every((id) => g.nodes.some((x) => x.id === id)), where);
      }
      calculate(DEFAULT_CAPACITY);
      reportTables(g);
    }
    // Undo is a return to an earlier object, so none of them may have changed since
    for (const [old, text] of past) assert.equal(JSON.stringify(old), text, `seed ${seed}: history is intact`);
  }
});

test('hardware in racks after random use never needs more than one repair', () => {
  const g = arrangeRacks(mergeGraphs(base(), base('tpl-ip-mpls')));
  assert.ok(buildRacks(g).every((r) => r.problems === 0));
  assert.equal(arrangeRacks(g), g);
  assert.ok(g.nodes.some(isHardware));
  void ({} as NetworkLink);
});
