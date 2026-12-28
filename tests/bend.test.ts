import assert from 'node:assert/strict';
import test from 'node:test';
import { createTemplates } from '../src/data/templates';
import { compareGraphs, moveZone } from '../src/engine/edit';
import { autoLayout } from '../src/engine/layout';
import { makeLink, makeNode } from '../src/engine/make';
import { isBent, Point, routeLink, startBend } from '../src/engine/router';
import { NetworkLink, NetworkNode, PortSide } from '../src/types/network';

const ip = { mgmtIp: '', mgmtIpv6: '', loopbackIp: '', signalingIp: '', userPlaneIp: '' };
const box = (x: number, y: number) => makeNode('pe-router', `n${x}-${y}`, x, y, ip as never);
const link = (a: NetworkNode, b: NetworkNode, s: PortSide, t: PortSide, over: Partial<NetworkLink> = {}) => makeLink(a, b, [s, t], { srcIp: '', dstIp: '' }, over);
const drag = (l: NetworkLink, a: NetworkNode, b: NetworkNode, grab: Point, dx: number, dy: number): NetworkLink => ({ ...l, ...startBend(l, a, b, routeLink(l, a, b), grab)(dx, dy) });
const on = (p: Point[], q: Point) =>
  p.slice(1).some((e, i) => {
    const s = p[i];
    return q.x >= Math.min(s.x, e.x) - 1 && q.x <= Math.max(s.x, e.x) + 1 && q.y >= Math.min(s.y, e.y) - 1 && q.y <= Math.max(s.y, e.y) + 1;
  });

test('dragging: a line follows the mouse up, down, left and right', () => {
  const [a, far, low, under] = [box(0, 0), box(500, 0), box(500, 300), box(0, 400)];
  // level line between two boxes at the same height
  const straight = link(a, far, 'E', 'W');
  for (const dy of [-120, -40, 50, 200]) assert.ok(on(routeLink(drag(straight, a, far, { x: 300, y: 43 }, 0, dy), a, far).points, { x: 300, y: 43 + dy }), `level ${dy}`);
  // step: the upright part sideways, the level parts up and down
  const step = link(a, low, 'E', 'W');
  for (const dx of [-120, 80]) assert.ok(on(routeLink(drag(step, a, low, { x: 306, y: 190 }, dx, 0), a, low).points, { x: 306 + dx, y: 190 }), `step ${dx}`);
  for (const dy of [-90, 60]) assert.ok(on(routeLink(drag(step, a, low, { x: 200, y: 43 }, 0, dy), a, low).points, { x: 200, y: 43 + dy }), `step level ${dy}`);
  // upright line
  const down = link(a, under, 'S', 'N');
  for (const dx of [-150, 90]) assert.ok(on(routeLink(drag(down, a, under, { x: 56, y: 240 }, dx, 0), a, under).points, { x: 56 + dx, y: 240 }), `upright ${dx}`);
  // corner
  const corner = link(a, low, 'E', 'N');
  assert.ok(on(routeLink(drag(corner, a, low, { x: 300, y: 43 }, 0, 100), a, low).points, { x: 300, y: 143 }));
  assert.ok(on(routeLink(drag(corner, a, low, { x: 556, y: 180 }, -130, 0), a, low).points, { x: 426, y: 180 }));
  const corner2 = link(a, low, 'S', 'W');
  assert.ok(on(routeLink(drag(corner2, a, low, { x: 56, y: 200 }, 140, 0), a, low).points, { x: 196, y: 200 }));
  // the other styles go through the dragged point
  for (const routing of ['straight', 'bezier'] as const) {
    const l = drag(link(a, far, 'E', 'W', { routing }), a, far, { x: 306, y: 43 }, 40, 90);
    const r = routeLink(l, a, far);
    assert.ok(Math.abs(r.labelX - 346) < 1 && Math.abs(r.labelY - 133) < 10, routing);
  }
  const bus = drag(link(a, far, 'N', 'N', { routing: 'sba-bus' }), a, far, { x: 300, y: -34 }, 0, -50);
  assert.equal(routeLink(bus, a, far).points[1].y, -84);
});

test('dragging: all port pairs and places give a clean line that never runs through its own nodes', () => {
  const sides: PortSide[] = ['N', 'E', 'S', 'W'];
  const a = box(400, 400);
  let count = 0;
  for (const b of [box(800, 400), box(800, 700), box(400, 800), box(0, 100), box(0, 400), box(560, 520)]) {
    for (const s of sides) for (const t of sides) for (const dx of [-200, -30, 0, 45, 260]) for (const dy of [-220, -25, 0, 60, 240]) {
      const l0 = link(a, b, s, t);
      const r0 = routeLink(l0, a, b);
      const g = r0.points[2];
      const l = drag(l0, a, b, g, dx, dy);
      const p = routeLink(l, a, b).points;
      p.slice(1).forEach((q, i) => assert.ok(Math.abs(q.x - p[i].x) < 0.6 || Math.abs(q.y - p[i].y) < 0.6, `${s}${t} ${dx},${dy}: only level and upright parts`));
      assert.deepEqual([p[0], p[p.length - 1]], [r0.start, r0.end]);
      // The first and last part leave the box, they do not cross it
      const out = (e: Point, q: Point, side: PortSide) => (side === 'E' ? q.x >= e.x : side === 'W' ? q.x <= e.x : side === 'S' ? q.y >= e.y : q.y <= e.y);
      assert.ok(out(p[0], p[1], s) && out(p[p.length - 1], p[p.length - 2], t), `${s}${t} ${dx},${dy}: leaves its port outwards`);
      // A second drag starts where the first one ended
      const again = drag(l, a, b, p[2], 0, 0);
if (isBent(l)) routeLink(again, a, b).points.forEach((q, i) => assert.ok(Math.hypot(q.x - p[i].x, q.y - p[i].y) < 2, `${s}${t} ${dx},${dy}: no jump`));
      count++;
    }
  }
  assert.equal(count, 2400);
});

test('dragging: back to its place is automatic, nodes take the line along, layout resets it', () => {
  const [a, b] = [box(0, 0), box(500, 0)];
  const l = link(a, b, 'E', 'W');
  const bent = drag(l, a, b, { x: 300, y: 43 }, 0, -80);
  assert.ok(isBent(bent));
  assert.ok(!isBent(drag(bent, a, b, { x: 300, y: -37 }, 3, 78)), 'near its usual place the line is automatic again');
  const shift = (n: NetworkNode) => ({ ...n, x: n.x + 70, y: n.y + 30 });
  assert.deepEqual(routeLink(bent, shift(a), shift(b)).points, routeLink(bent, a, b).points.map((p) => ({ x: p.x + 70, y: p.y + 30 })));
  const g = structuredClone(createTemplates()[0].graph);
  const h = { ...g, links: g.links.map((x, i) => (i ? x : { ...x, bendX: 20, bendY: -90 })) };
  assert.deepEqual(compareGraphs(g, h), [], 'a dragged line is not a design change');
  assert.ok(isBent(moveZone(h, h.containers[0].id, 300, 300).links[0]));
  assert.ok(autoLayout(h).links.every((x) => !isBent(x)));
});
