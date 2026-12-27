import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { ELEMENT_MAP } from '../src/data/library';
import { createTemplates } from '../src/data/templates';
import { bestProcedure, checkFlow, PROCEDURES } from '../src/engine/callflow';
import { applyCapacity, calculate, checkLinks, DEFAULT_CAPACITY, fronthaulGbps, linkFor, parseGbps, peakRateMbps } from '../src/engine/capacity';
import { applyValidationFix, validateGraph, validSnssai } from '../src/engine/validator';
import { buildDesign } from '../src/engine/wizard';
import { AR, AR_PATTERNS } from '../src/i18n/ar';
import { buildGnpy } from '../src/io/gnpy';
import type { CanvasGraph } from '../src/types/network';

const templates = createTemplates();
const graph = (id: string): CanvasGraph => structuredClone(templates.find((t) => t.id === id)!.graph);
const flow = (g: CanvasGraph, id: string) => checkFlow(g, PROCEDURES.find((p) => p.id === id)!);
const rules = (g: CanvasGraph) => validateGraph(g).map((f) => f.ruleId);

test('call flows: complete designs pass, and gaps are named', () => {
  assert.ok(flow(graph('tpl-5g-sa'), 'registration').messages.every((m) => m.status === 'ok'));
  assert.ok(flow(graph('tpl-vonr'), 'vonr').messages.every((m) => m.status === 'ok'));
  assert.ok(flow(graph('tpl-4g'), 'lte-attach').messages.every((m) => m.status === 'ok'));
  assert.deepEqual(flow(graph('tpl-5g-sa'), 'handover').missing, ['Target gNB']);
  assert.equal(bestProcedure(graph('tpl-4g')), 'lte-attach');
  const g = graph('tpl-5g-sa');
  const udm = g.nodes.find((n) => n.type === 'udm')!;
  g.links = g.links.filter((l) => l.sourceId !== udm.id && l.targetId !== udm.id);
  const cut = flow(g, 'registration').messages.filter((m) => m.status === 'no-path');
  assert.ok(cut.length > 0 && cut.every((m) => m.from === 'UDM' || m.to === 'UDM'));
});

test('call flows: handover works in a wizard design with several sites, and paths are real links', () => {
  const g = buildDesign({ technology: '5g-sa', sites: 2, redundant: false, coreSites: 1, voice: true, vendor: '' });
  for (const id of ['registration', 'pdu-session', 'handover', 'vonr']) {
    const f = flow(g, id);
    assert.deepEqual(f.missing, [], id);
    const link = new Map(g.links.map((l) => [l.id, l]));
    for (const m of f.messages) {
      assert.equal(m.status, 'ok', `${id}: ${m.text}`);
      m.links.forEach((l, i) => assert.deepEqual([link.get(l)!.sourceId, link.get(l)!.targetId].sort(), [m.path[i], m.path[i + 1]].sort()));
    }
  }
});

test('capacity: known 3GPP and O-RAN values', () => {
  assert.ok(Math.abs(peakRateMbps(100, 4) - 2337) < 1); // 100 MHz, 4 layers, 256QAM
  const f = fronthaulGbps(100, 4);
  assert.ok(f > 6.8 && f < 7.8, String(f));
  const r = calculate({ ...DEFAULT_CAPACITY, subscribers: 1_000_000, gbPerMonth: 30, busyHourPct: 10, peakFactor: 1, overheadPct: 0, maxLoadPct: 100, upfGbps: 100 });
  // 1M x 30 GB x 8 / 30 days x 10% / 3600 s = 222.2 Gbps
  assert.ok(Math.abs(r.averageGbps - 222.22) < 0.01);
  assert.equal(r.upfs, 3);
});

test('capacity: links are read, compared and raised', () => {
  assert.deepEqual(['100 Gbps', '25G', '2x 100G', '400 Mbps', 'n/a'].map(parseGbps), [100, 25, 200, 0.4, null]);
  assert.ok(Math.abs(parseGbps('240 kbps')! - 0.00024) < 1e-12);
  assert.deepEqual([linkFor(7.4), linkFor(100), linkFor(900)], [{ speed: 10, count: 1 }, { speed: 100, count: 1 }, { speed: 800, count: 2 }]);
  const g = graph('tpl-5g-sa');
  g.links.find((l) => l.interfaceName.startsWith('N3'))!.capacity = '10 Gbps';
  const r = calculate(DEFAULT_CAPACITY);
  const before = checkLinks(g, r);
  assert.deepEqual(before.map((c) => [c.kind, c.ok]).sort(), [['Backhaul', true], ['N3', false], ['N6', true]]);
  const after = applyCapacity(g, before, DEFAULT_CAPACITY);
  assert.ok(checkLinks(after, r).every((c) => c.ok));
  assert.ok(after.links.every((l) => l.utilizationPct > 0 && l.utilizationPct <= 100));
});

test('GNPy: every span joins two known elements, in both directions', () => {
  const x = buildGnpy(graph('tpl-ip-mpls'), 'T');
  const topo = JSON.parse(x.topology) as { elements: Array<{ uid: string; type: string }>; connections: Array<{ from_node: string; to_node: string }> };
  const ids = topo.elements.map((e) => e.uid);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(topo.connections.every((c) => ids.includes(c.from_node) && ids.includes(c.to_node)));
  assert.equal(topo.elements.filter((e) => e.type === 'Fiber').length, x.spans * 2);
  assert.throws(() => buildGnpy(graph('tpl-5g-sa'), 'T'), /optical line/);
});

test('new rules fire on the fault, and the fix clears it', () => {
  const check = (id: string, rule: string, spoil: (g: CanvasGraph) => void) => {
    const g = graph(id);
    assert.ok(!rules(g).includes(rule), `${rule} on the clean template`);
    spoil(g);
    const f = validateGraph(g).find((x) => x.ruleId === rule);
    assert.ok(f, `${rule} did not fire`);
    if (f.fixType && !f.fixType.includes('ipam')) assert.ok(!rules(applyValidationFix(g, f.fixType, (x) => x)).includes(rule), `${rule} fix`);
  };
  const cutType = (g: CanvasGraph, type: string) => {
    const ids = new Set(g.nodes.filter((n) => n.type === type).map((n) => n.id));
    g.links = g.links.filter((l) => !ids.has(l.sourceId) && !ids.has(l.targetId));
  };
  const drop = (name: string) => (g: CanvasGraph) => void (g.links = g.links.filter((l) => l.interfaceName !== name));
  check('tpl-5g-oran', '3GPP-04', drop('E1'));
  check('tpl-4g', '3GPP-05', drop('S6a'));
  check('tpl-5g-sa', '3GPP-06', (g) => cutType(g, 'smf'));
  check('tpl-5g-sa', '3GPP-07', (g) => void (g.nodes[3].ipConfig.sliceSnssai = 'SST=300/SD=XYZ'));
  check('tpl-5g-sa', '3GPP-08', (g) => void (g.links[0].interfaceName = 'N32'));
  check('tpl-5g-oran', 'ORAN-02', (g) => cutType(g, 'o-ru'));
  check('tpl-5g-oran', 'ORAN-03', drop('E2'));
  check('tpl-5g-oran', 'ORAN-04', drop('A1'));
  check('tpl-5g-sa', 'ITU-02', (g) => cutType(g, 'ptp-gm'));
  check('tpl-5g-sa', 'ITU-04', (g) => Object.assign(g.links[0], { distanceKm: 1000, latencyMs: 1 }));
  check('tpl-5g-oran', 'ITU-05', (g) => void (g.links.find((l) => l.interfaceName.startsWith('Open-FH'))!.distanceKm = 60));
  check('tpl-5g-sa', 'IETF-03', (g) => void (g.nodes[0].ipConfig.mgmtIp = '10.0.0.300/24'));
  check('tpl-5g-sa', 'IETF-04', (g) => void (g.nodes[0].ipConfig.loopbackIp = g.nodes[1].ipConfig.loopbackIp));
  check('tpl-5g-sa', 'IETF-05', (g) => void (g.links[0].dstIp = '192.0.2.9/31'));
});

test('S-NSSAI format', () => {
  for (const s of ['SST=1/SD=000001', 'SST=1 (eMBB) / SD=000001', 'SST=255', 'SST=1 / SD=ABCDEF']) assert.ok(validSnssai(s), s);
  for (const s of ['SST=256', 'SST=1/SD=12', 'SST=x']) assert.ok(!validSnssai(s), s);
});

test('15 of the 18 templates open without findings', () => {
  assert.deepEqual(templates.filter((t) => validateGraph(t.graph).length).map((t) => t.id).sort(), ['tpl-6g', 'tpl-ai-ran', 'tpl-mega-core']);
});

test('Arabic: every entry is used, translated and keeps its placeholders', () => {
  const dir = new URL('../src/', import.meta.url);
  const src = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes('i18n')).map((f) => readFileSync(new URL(f.replaceAll('\\', '/'), dir), 'utf8')).join('\n').replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>');
  const unused = Object.keys(AR).filter((k) => !src.includes(k) && !src.includes(k.replace(/['"]/g, '\\$&')));
  assert.deepEqual(unused, []);
  const same = Object.entries(AR).filter(([k, v]) => k !== v && !/[\u0600-\u06ff]/.test(v));
  assert.deepEqual(same, []);
  // No interface text may equal an element name, or that element would be renamed in Arabic
  for (const e of Object.values(ELEMENT_MAP)) assert.ok(!(e.shortCode in AR) && !(e.label in AR), e.label);
  for (const [rx, out] of AR_PATTERNS) {
    const groups = new RegExp(`${rx.source}|`).exec('')!.length - 1;
    assert.ok([...out.matchAll(/\$(\d)/g)].every((m) => Number(m[1]) <= groups), String(rx));
  }
});
