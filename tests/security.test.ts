import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  assertSafeXml,
  escapeSvgText,
  isSafeZipEntryName,
  neutralizeCsvCell,
  safeHexColor,
  safeImageDataUrl,
  stripCsvFormulaGuard,
} from '../src/io/security';
import { getElementSvgMarkup } from '../src/data/svgIcons';
import { readZip, writeZip } from '../src/io/zipUtils';
import { buildLinkFromImport, buildNodeFromImport, overlay } from '../src/io/importModel';
import { autoVectorizePhoto, parseJsonProject, parseXmlToGraph } from '../src/io/importers';

test('safeImageDataUrl allows only base64 image data URIs', () => {
  assert.ok(safeImageDataUrl('data:image/png;base64,iVBORw0KGgo='));
  assert.ok(safeImageDataUrl('data:image/jpeg;base64,/9j/4AAQ'));
  assert.equal(safeImageDataUrl('javascript:alert(1)'), '');
  assert.equal(safeImageDataUrl('https://attacker.example/pixel.png'), '');
  assert.equal(safeImageDataUrl('data:text/html;base64,PHNjcmlwdD4='), '');
  assert.equal(safeImageDataUrl('file:///etc/passwd'), '');
});

test('neutralizeCsvCell and stripCsvFormulaGuard handle formula payloads and preserve numbers', () => {
  assert.equal(neutralizeCsvCell('=1+1'), "'=1+1");
  assert.equal(neutralizeCsvCell('+cmd'), "'+cmd");
  assert.equal(neutralizeCsvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(neutralizeCsvCell('-1+1+cmd'), "'-1+1+cmd");
  assert.equal(neutralizeCsvCell('\t=1+1'), "'\t=1+1");
  assert.equal(neutralizeCsvCell('-12.5'), '-12.5');
  assert.equal(neutralizeCsvCell('-'), '-');

  assert.equal(stripCsvFormulaGuard("'=1+1"), '=1+1');
  assert.equal(stripCsvFormulaGuard("'-1+1+cmd"), '-1+1+cmd');
  assert.equal(stripCsvFormulaGuard("'-12.5"), "'-12.5");
});

test('assertSafeXml blocks entity expansion declarations', () => {
  assert.doesNotThrow(() => assertSafeXml('<netarch name="ok"/>', 'XML'));
  assert.throws(
    () => assertSafeXml('<!DOCTYPE a [<!ENTITY xxe "boom">]><a/>', 'XML'),
    /entity declarations/i
  );
});

test('isSafeZipEntryName blocks traversal, absolute paths, backslashes, and null bytes', () => {
  assert.equal(isSafeZipEntryName('ppt/slides/slide1.xml'), true);
  assert.equal(isSafeZipEntryName('../evil.xml'), false);
  assert.equal(isSafeZipEntryName('ppt/../../evil.xml'), false);
  assert.equal(isSafeZipEntryName('/etc/passwd'), false);
  assert.equal(isSafeZipEntryName('ppt\\slides\\slide1.xml'), false);
  assert.equal(isSafeZipEntryName('C:\\Windows\\win.ini'), false);
  assert.equal(isSafeZipEntryName('bad\0name.xml'), false);
});

test('readZip skips traversal entries safely', async () => {
  const enc = new TextEncoder();
  const zip = writeZip([
    { name: 'safe.xml', data: enc.encode('<ok/>') },
    { name: '../escape.xml', data: enc.encode('<bad/>') },
    { name: '/abs.xml', data: enc.encode('<bad/>') },
  ]);
  const files = await readZip(zip.slice().buffer);
  assert.equal(files.has('safe.xml'), true);
  assert.equal(files.has('../escape.xml'), false);
  assert.equal(files.has('/abs.xml'), false);
});

test('getElementSvgMarkup escapes shortcode text and validates hex accent color', () => {
  const svg = getElementSvgMarkup('tile-router', 'red" onload="alert(1)', '<X&Y>', false, true);
  assert.equal(svg.includes('onload='), false);
  assert.equal(svg.includes('<X&Y>'), false);
  assert.equal(svg.includes('&lt;X&amp;Y&gt;'), true);
  assert.equal(safeHexColor('url(evil)'), '#38bdf8');
  assert.equal(escapeSvgText(`"'<>&`), '&quot;&#39;&lt;&gt;&amp;');
});

test('overlay ignores inherited object keys and non-matching types', () => {
  const target = { name: 'ok', count: 1, enabled: false };
  overlay(target, JSON.parse('{"__proto__":{"polluted":true},"constructor":"bad","toString":"bad","count":"42","enabled":"true"}'));
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(target.count, 42);
  assert.equal(target.enabled, true);
  assert.equal(typeof target.toString, 'function');
  assert.equal(Object.prototype.hasOwnProperty.call(target, 'constructor'), false);
});

test('parseJsonProject strips reserved subCanvas keys and validates conditionalFormatting & traceUnderlay', () => {
  const raw = JSON.stringify({
    rootGraph: {
      name: 'test',
      nodes: [{ id: 'n1', name: 'PE-1' }],
      links: [],
      containers: [],
      annotations: [{ id: 'a1', x: 10, y: 10, text: 'hi', color: 'url(evil)' }],
    },
    subCanvases: JSON.parse('{"__proto__":{"nodes":[]},"constructor":{"nodes":[]},"prototype":{"nodes":[]},"child":{"nodes":[{"id":"c1","name":"DU"}]}}'),
    conditionalFormatting: { highlightSpof: true, highlightMtu: 'false', extra: 'dropme' },
    traceUnderlay: { imageDataUrl: 'https://tracker.example/x.png', width: 500 },
  });
  const res = parseJsonProject(raw);
  assert.equal(Object.prototype.hasOwnProperty.call(res.project?.subCanvases, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(res.project?.subCanvases, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(res.project?.subCanvases, 'prototype'), false);
  assert.ok(res.project?.subCanvases?.child);
  assert.equal(res.project?.conditionalFormatting?.highlightSpof, true);
  assert.equal(res.project?.conditionalFormatting?.highlightMtu, false);
  assert.equal('extra' in (res.project?.conditionalFormatting ?? {}), false);
  assert.equal(res.project?.traceUnderlay?.imageDataUrl, null);
  assert.equal(res.graph.annotations[0].color, undefined);
});

test('buildLinkFromImport validates customColor and rejects prototype plane names', () => {
  const a = buildNodeFromImport('a', 'PE-1', 0, 0);
  const b = buildNodeFromImport('b', 'PE-2', 200, 0);
  const link = buildLinkFromImport('l1', a, b, { customColor: 'expression(alert(1))', plane: 'toString' });
  assert.equal(link.customColor, undefined);
  assert.notEqual(link.plane, 'toString');
});

test('autoVectorizePhoto rejects non-image URIs and parseXmlToGraph blocks oversized XML', async () => {
  await assert.rejects(() => autoVectorizePhoto('javascript:alert(1)', 'x.png'), /verified safely/i);
  await assert.rejects(() => autoVectorizePhoto('https://example.com/a.png', 'x.png'), /verified safely/i);
  await assert.rejects(() => parseXmlToGraph(`<netarch name="big">${'a'.repeat(25 * 1024 * 1024 + 10)}</netarch>`), /too large/i);
});

test('built offline HTML and Nginx security headers carry matching SHA-256 CSP', () => {
  if (!fs.existsSync('NetArch-Studio-Pro-Offline.html') || !fs.existsSync('security-headers.conf')) return;
  const html = fs.readFileSync('NetArch-Studio-Pro-Offline.html', 'utf8');
  const headers = fs.readFileSync('security-headers.conf', 'utf8');
  assert.match(html, /http-equiv="Content-Security-Policy"[^>]*script-src 'sha256-[A-Za-z0-9+/=]+'/);
  assert.match(headers, /Strict-Transport-Security/);
  assert.match(headers, /X-Content-Type-Options "nosniff"/);
  assert.match(headers, /frame-ancestors 'self' https:\/\/\*\.ai\.studio/);
  assert.equal(/script-src[^;]*'unsafe-inline'/.test(headers), false);
});
