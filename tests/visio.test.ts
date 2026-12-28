import assert from 'node:assert/strict';
import test from 'node:test';
import { createTemplates } from '../src/data/templates';
import { matchTelcoLabel } from '../src/io/importModel';
import { buildVsdx, LINK_DATA, NODE_DATA } from '../src/io/visioWriter';
import { readZip } from '../src/io/zipUtils';
import type { ProjectState } from '../src/types/network';

const metadata = { title: 'A & B <test>', subtitle: '', projectCode: '', customer: 'C', author: 'R', revision: '1', date: '2026-12-28', confidentiality: 'Internal' };
const icon = async (n: { type: string }) => ({ key: n.type, canvas: { toDataURL: () => 'data:image/png;base64,iVBORw0KGgo=' } as unknown as HTMLCanvasElement });

async function pack(id: string) {
  const g = createTemplates().find((t) => t.id === id)!.graph;
  const bytes = await buildVsdx(g, { metadata } as unknown as ProjectState, icon);
  const files = await readZip(bytes.slice().buffer as ArrayBuffer);
  const text = (n: string) => new TextDecoder().decode(files.get(n)!);
  return { g, files, text };
}

test('Visio: every template gives two pages with consistent ids, glue and pictures', async () => {
  for (const t of createTemplates()) {
    const { g, files, text } = await pack(t.id);
    for (const p of [1, 2]) {
      const xml = text(`visio/pages/page${p}.xml`);
      const ids = [...xml.matchAll(/<Shape ID="(\d+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, `${t.id}: ids`);
      const used = [...xml.matchAll(/Sheet\.(\d+)!|(?:To|From)Sheet="(\d+)"/g)].map((m) => m[1] ?? m[2]);
      assert.ok(used.every((i) => ids.includes(i)), `${t.id}: a formula points to a missing shape`);
      assert.equal([...xml.matchAll(/<Connect /g)].length, g.links.length * 2, `${t.id}: both ends glued`);
      assert.equal([...xml.matchAll(/Type="Group"/g)].length, g.nodes.length);
      assert.ok(!/NaN|undefined|Infinity/.test(xml), t.id);
      const rels = text(`visio/pages/_rels/page${p}.xml.rels`);
      for (const [, target] of rels.matchAll(/Target="\.\.\/([^"]+)"/g)) assert.ok(files.has(`visio/${target}`), target);
      for (const [, id] of xml.matchAll(/r:id="(\w+)"/g)) assert.ok(rels.includes(`Id="${id}"`));
    }
  }
});

test('Visio: special characters are escaped, and Shape Data carries the design', async () => {
  const { g, text } = await pack('tpl-5g-sa');
  const xml = text('visio/pages/page2.xml');
  assert.ok(xml.includes('A &amp; B &lt;test&gt;'));
  assert.ok(xml.includes(g.nodes[0].ipConfig.mgmtIp));
  for (const [key] of [...NODE_DATA.slice(0, 7), ...LINK_DATA.slice(0, 6)]) assert.ok(xml.includes(`<Row N="${key}">`), key);
});

test('labels match whole words, not parts of words', () => {
  for (const s of ['Site Administrator', 'Community Partner', 'Monitoring']) assert.equal(matchTelcoLabel(s), null, s);
  assert.equal(matchTelcoLabel('ToR-01'), 'leaf-sw');
  assert.equal(matchTelcoLabel('MX480'), 'pe-router');
  assert.equal(matchTelcoLabel('UNI-1'), 'mef-demarc');
});
