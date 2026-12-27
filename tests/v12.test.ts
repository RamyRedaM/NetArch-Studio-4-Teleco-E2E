import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createTemplates } from '../src/data/templates';
import { simulateFailure, weakPoints } from '../src/engine/failure';
import { autoLayout } from '../src/engine/layout';
import { crossings } from '../src/engine/router';
import { validateGraph } from '../src/engine/validator';
import { buildDesign, TECHNOLOGIES } from '../src/engine/wizard';
import { buildContainerlab } from '../src/io/containerlab';
import { readCsv } from '../src/io/importers';
import { buildNetboxFiles, netboxToGraph } from '../src/io/netbox';
import { buildScene } from '../src/io/scene';
import type { CanvasGraph } from '../src/types/network';

const templates = createTemplates();
const sa = () => structuredClone(templates.find((t) => t.id === 'tpl-5g-sa')!.graph);
const pairs = (g: CanvasGraph) => {
  const name = new Map(g.nodes.map((n) => [n.id, n.name]));
  return g.links.map((l) => [name.get(l.sourceId), name.get(l.targetId)].sort().join(' - ')).sort();
};

test('auto-layout: no line behind a node and no label on a label, in every template', () => {
  for (const t of templates) {
    const g = autoLayout(t.graph);
    assert.equal(g.nodes.length, t.graph.nodes.length);
    for (const mode of ['HLD', 'LLD'] as const) {
      const { links } = buildScene(g, mode);
      assert.equal(links.reduce((a, l) => a + crossings(l.points, l.link, g.nodes), 0), 0, `${t.id} crossings`);
      const box = links.map(({ label: b }) => [b.x - b.w / 2, b.y - b.h / 2, b.x + b.w / 2, b.y + b.h / 2]);
      box.forEach((a, i) => box.slice(i + 1).forEach((b) => assert.ok(a[0] >= b[2] - 1 || b[0] >= a[2] - 1 || a[1] >= b[3] - 1 || b[1] >= a[3] - 1, `${t.id} ${mode} labels overlap`)));
    }
    g.nodes.forEach((a, i) => g.nodes.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= a.width || Math.abs(a.y - b.y) >= a.height)));
  }
});

test('auto-layout keeps zones, drill-downs and every node inside its zone', () => {
  const before = sa();
  const g = autoLayout(before);
  assert.deepEqual(g.containers.map((c) => [c.id, c.label, c.drillDownCanvasId]).sort(), before.containers.map((c) => [c.id, c.label, c.drillDownCanvasId]).sort());
  for (const n of g.nodes) {
    const z = g.containers.find((c) => c.id === n.zoneId)!;
    assert.ok(n.x >= z.x && n.y >= z.y && n.x + n.width <= z.x + z.width && n.y + n.height <= z.y + z.height, n.name);
  }
});

test('failure simulation', () => {
  const g = sa();
  const id = (name: string) => g.nodes.find((n) => n.name === name)!.id;
  const names = (ids: string[]) => ids.map((i) => g.nodes.find((n) => n.id === i)!.name).sort();
  assert.deepEqual(names(simulateFailure(g, { nodes: [id('N6-FW-01')], links: [] }).cutOff), ['ASBR-01']);
  assert.deepEqual(names(simulateFailure(g, { nodes: [id('gNB-01')], links: [] }).cutOff), ['5G UE Pool']);
  const none = simulateFailure(g, { nodes: [], links: [] });
  assert.deepEqual([none.cutOff, none.deadLinks, none.degraded], [[], [], []]);
  const weak = weakPoints(g);
  assert.ok(weak.length && weak.every((w, i) => !i || w.cutOff <= weak[i - 1].cutOff));
});

test('every wizard answer gives a valid, addressed design', () => {
  for (const t of TECHNOLOGIES) for (const sites of [1, 4, 12]) for (const redundant of [true, false]) for (const coreSites of [1, 2] as const) {
    const g = buildDesign({ technology: t.id, sites, redundant, coreSites, voice: true, vendor: 'Nokia' });
    const tag = `${t.id} ${sites} ${redundant} ${coreSites}`;
    assert.deepEqual(validateGraph(g).filter((f) => f.severity === 'error').map((f) => f.message), [], tag);
    const ips = [...g.nodes.map((n) => n.ipConfig.mgmtIp), ...g.links.flatMap((l) => [l.srcIp, l.dstIp])];
    assert.equal(new Set(ips).size, ips.length, tag);
    assert.equal(new Set(g.nodes.map((n) => n.name)).size, g.nodes.length, tag);
    const linked = new Set(g.links.flatMap((l) => [l.sourceId, l.targetId]));
    assert.ok(g.nodes.every((n) => linked.has(n.id)), tag);
  }
});

test('redundant transport survives the loss of any aggregation or edge router', () => {
  const g = buildDesign({ technology: '5g-sa', sites: 4, redundant: true, coreSites: 1, voice: false, vendor: '' });
  for (const n of g.nodes.filter((x) => ['agg-router', 'pe-router'].includes(x.type))) {
    const cut = simulateFailure(g, { nodes: [n.id], links: [] }).cutOff.map((i) => g.nodes.find((x) => x.id === i)!.type);
    assert.deepEqual(cut.filter((c) => c !== 'ptp-gm'), [], n.name);
  }
});

test('Containerlab: unique ports, known nodes, no radio links', () => {
  const g = sa();
  const { yaml, links, skipped, routers, hosts } = buildContainerlab(g, 'A: "test"\nlab');
  const ends = [...yaml.matchAll(/endpoints: \["([^"]+)", "([^"]+)"\]/g)].flatMap((m) => [m[1], m[2]]);
  assert.equal(ends.length, links * 2);
  assert.equal(new Set(ends).size, ends.length);
  assert.equal(links + skipped, g.links.length);
  assert.equal(skipped, 1); // NR-Uu
  assert.equal(routers + hosts, g.nodes.length);
  assert.match(yaml, /^name: a-test-lab$/m);
});

test('NetBox: our own files come back with the same devices, links and addresses', () => {
  for (const t of templates) {
    const back = netboxToGraph(buildNetboxFiles(t.graph).filter((f) => f.name.endsWith('.csv')).map((f) => ({ name: f.name, rows: readCsv(f.text) })));
    assert.deepEqual(back.nodes.map((n) => [n.name, n.type]).sort(), t.graph.nodes.map((n) => [n.name, n.type]).sort(), t.id);
    assert.deepEqual(pairs(back), pairs(t.graph), t.id);
    const ip = (g: CanvasGraph) => g.nodes.map((n) => `${n.name} ${n.ipConfig.mgmtIp} ${n.ipConfig.loopbackIp}`).sort();
    assert.deepEqual(ip(back), ip(t.graph), t.id);
  }
});

test('NetBox: files exported by NetBox 4.7 itself are read', () => {
  const dir = new URL('./fixtures/netbox-4.7/', import.meta.url);
  const back = netboxToGraph(readdirSync(dir).map((name) => ({ name, rows: readCsv(readFileSync(new URL(name, dir), 'utf8')) })));
  assert.deepEqual(back.nodes.map((n) => [n.name, n.type]).sort(), sa().nodes.map((n) => [n.name, n.type]).sort());
  assert.deepEqual(pairs(back), pairs(sa()));
  const smf = back.nodes.find((n) => n.name === 'SMF-01')!;
  assert.match(smf.ipConfig.mgmtIp, /^10\./);
  assert.match(smf.ipConfig.loopbackIp, /^10\.255\./);
  assert.ok(back.links.some((l) => l.interfaceName === 'N4 PFCP' && l.srcIp && l.dstIp));
});

test('NetBox: rack positions never overlap', () => {
  const g = buildDesign({ technology: 'ip-mpls', sites: 12, redundant: true, coreSites: 1, voice: false, vendor: '' });
  g.nodes.forEach((n) => Object.assign(n.specs, { site: 'One', rackId: 'R1', rackRu: 5, rackHeightU: 4 }));
  const files = buildNetboxFiles(g);
  const [head, ...rows] = readCsv(files.find((f) => f.name.includes('devices'))!.text);
  const used = new Set<number>();
  for (const r of rows) {
    const p = Number(r[head.indexOf('position')]);
    if (!p) continue;
    for (let u = p; u < p + 4; u++) {
      assert.ok(!used.has(u) && u <= 42);
      used.add(u);
    }
  }
  assert.ok(used.size > 30);
});
