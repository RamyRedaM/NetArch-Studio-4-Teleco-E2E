import assert from 'node:assert/strict';
import test from 'node:test';
import { createTemplates } from '../src/data/templates';
import { arrange, bulkEdit, copySelection, moveZone, nextName, pasteClip } from '../src/engine/edit';
import { runAutoIpam } from '../src/engine/ipam';
import { findCutNodes } from '../src/engine/resilience';
import { validateGraph } from '../src/engine/validator';
import { runGeoHaDuplicate } from '../src/engine/workflows';
import type { CanvasGraph } from '../src/types/network';

const sa = (): CanvasGraph => structuredClone(createTemplates().find((t) => t.id === 'tpl-5g-sa')!.graph);
const none = { nodeIds: [], linkIds: [], containerId: null, annotationId: null };

/** A small network from "a-b b-c"; every node starts as a Single AMF or router. */
function net(edges: string, type = 'pe-router'): CanvasGraph {
  const base = sa();
  const ids = [...new Set(edges.split(/[ -]/))];
  return {
    ...base,
    containers: [],
    annotations: [],
    nodes: ids.map((id) => ({ ...structuredClone(base.nodes[0]), id, name: id, type, zoneId: undefined, specs: { ...base.nodes[0].specs, redundancy: 'Single' as const } })),
    links: edges.split(' ').map((e, i) => ({ ...structuredClone(base.links[0]), id: `l${i}`, sourceId: e.split('-')[0], targetId: e.split('-')[1] })),
  };
}
const addresses = (g: CanvasGraph) => [
  ...g.nodes.flatMap((n) => [n.ipConfig.mgmtIp, n.ipConfig.mgmtIpv6, n.ipConfig.loopbackIp, n.ipConfig.signalingIp, n.ipConfig.userPlaneIp]),
  ...g.links.flatMap((l) => [l.srcIp, l.dstIp]),
].filter(Boolean);
const unique = (v: string[]) => assert.equal(new Set(v).size, v.length);

test('Auto-IPAM gives 1,000 nodes and links unique, valid addresses', () => {
  const g = sa();
  const nodes = Array.from({ length: 1000 }, (_, i) => ({ ...g.nodes[i % g.nodes.length], id: `n${i}` }));
  const links = Array.from({ length: 1000 }, (_, i) => ({ ...g.links[0], id: `l${i}` }));
  const all = addresses(runAutoIpam({ ...g, nodes, links }));
  unique(all);
  for (const a of all.filter((x) => !x.includes(':'))) assert.ok(a.split('/')[0].split('.').every((o) => Number(o) <= 255), a);
});

test('Auto-IPAM does not reuse addresses of other canvases', () => {
  const main = runAutoIpam(sa());
  unique([...addresses(main), ...addresses(runAutoIpam(sa(), [main]))]);
});

test('Geo-HA run twice still gives unique management addresses', () => {
  const g = runGeoHaDuplicate(runGeoHaDuplicate(runAutoIpam(sa()), ['amf1']), ['upf1']);
  unique(g.nodes.map((n) => n.ipConfig.mgmtIp));
});

test('cut nodes follow the drawn paths', () => {
  assert.deepEqual([...findCutNodes(net('a-b b-c')).keys()], ['b']);
  assert.equal(findCutNodes(net('a-b b-c c-a')).size, 0);
  assert.deepEqual([...findCutNodes(net('a-b b-c c-a c-d d-e e-c')).keys()], ['c']);
  // Two parallel links between the same pair do not protect against losing the node
  assert.deepEqual([...findCutNodes(net('a-b a-b b-c')).keys()], ['b']);
});

test('cut nodes match a brute-force check on random networks', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const parts = (g: CanvasGraph, skip?: string) => {
    const left = new Set(g.nodes.map((n) => n.id).filter((i) => i !== skip));
    let c = 0;
    while (left.size) {
      const q = [left.values().next().value as string];
      left.delete(q[0]);
      c++;
      for (const x of q) for (const l of g.links) for (const [p, r] of [[l.sourceId, l.targetId], [l.targetId, l.sourceId]]) if (p === x && left.delete(r)) q.push(r);
    }
    return c;
  };
  for (let k = 0; k < 200; k++) {
    const n = 3 + Math.floor(rnd() * 8);
    const edges = Array.from({ length: n + Math.floor(rnd() * 4) }, () => [Math.floor(rnd() * n), Math.floor(rnd() * n)]).filter(([a, b]) => a !== b);
    if (!edges.length) continue;
    const g = net(edges.map(([a, b]) => `n${a}-n${b}`).join(' '));
    const whole = parts(g);
    const expected = g.nodes.map((x) => x.id).filter((id) => parts(g, id) > whole).sort();
    assert.deepEqual([...findCutNodes(g).keys()].sort(), expected);
  }
});

test('SPOF findings need a real gap, not only a label', () => {
  const spof = (g: CanvasGraph) => validateGraph(g).filter((f) => f.ruleId === 'RES-01').map((f) => f.entityIds[0]);
  assert.deepEqual(spof(net('a-b b-c')), ['b']);
  assert.deepEqual(spof(net('a-b b-c c-a')), []);
  const pair = net('a-b b-c');
  pair.nodes[1].specs.redundancy = '1+1';
  assert.deepEqual(spof(pair), []);
});

test('copy and paste keeps inner links and avoids clashes', () => {
  const g = runAutoIpam(sa());
  const clip = copySelection(g, { ...none, nodeIds: ['amf1', 'nrf1'] })!;
  assert.ok(clip.links.length > 0);
  const { graph, selection } = pasteClip(g, clip, 40);
  assert.equal(graph.nodes.length, g.nodes.length + 2);
  assert.equal(graph.links.length, g.links.length + clip.links.length);
  assert.equal(selection.nodeIds.length, 2);
  unique(graph.nodes.map((n) => n.name));
  unique(graph.nodes.map((n) => n.id));
  unique(addresses(graph));
  const ids = new Set(graph.nodes.map((n) => n.id));
  assert.ok(graph.links.every((l) => ids.has(l.sourceId) && ids.has(l.targetId)));
});

test('copying a zone copies its contents into the new zone', () => {
  const g = sa();
  const inside = g.nodes.filter((n) => n.zoneId === 'z-5gc').length;
  const { graph, selection } = pasteClip(g, copySelection(g, { ...none, containerId: 'z-5gc' })!, 40);
  assert.ok(inside > 0);
  assert.equal(graph.nodes.filter((n) => n.zoneId === selection.containerId).length, inside);
});

test('next free name', () => {
  assert.equal(nextName('AMF-01', new Set(['amf-01', 'amf-02'])), 'AMF-03');
  assert.equal(nextName('AMF-99', new Set(['amf-99'])), 'AMF-100');
  assert.equal(nextName('Factory AGV', new Set(['factory agv'])), 'Factory AGV-2');
});

test('align, spread, move zone and bulk edit', () => {
  const g = net('a-b b-c');
  g.nodes.forEach((n, i) => Object.assign(n, { x: [0, 150, 700][i], y: i * 37 }));
  assert.deepEqual(arrange(g, ['a', 'b', 'c'], 'top').nodes.map((n) => n.y), [0, 0, 0]);
  assert.deepEqual(arrange(g, ['a', 'b', 'c'], 'spread-x').nodes.map((n) => n.x), [0, 350, 700]);
  const s = sa();
  const z = s.containers.find((c) => c.id === 'z-5gc')!;
  const moved = moveZone(s, z.id, z.x + 100, z.y + 20);
  s.nodes.forEach((n, i) => assert.equal(moved.nodes[i].x - n.x, n.zoneId === z.id ? 100 : 0));
  const e = bulkEdit(s, ['amf1', 'nrf1'], { node: { vendor: 'Nokia' }, ip: { vrf: 'V1' }, specs: { site: 'DXB' }, link: { mtu: 9000 } });
  assert.deepEqual(e.nodes.filter((n) => n.vendor === 'Nokia').map((n) => [n.id, n.ipConfig.vrf, n.specs.site]).sort(), [['amf1', 'V1', 'DXB'], ['nrf1', 'V1', 'DXB']]);
  assert.ok(e.links.every((l) => (l.mtu === 9000) === (['amf1', 'nrf1'].includes(l.sourceId) && ['amf1', 'nrf1'].includes(l.targetId)) || s.links.find((o) => o.id === l.id)!.mtu === 9000));
});
