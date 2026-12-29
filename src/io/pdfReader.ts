import { inflate } from './inflate';
import { ShapeBox, ShapeLine, ShapePage, ShapeText } from './shapeGraph';

/* A small PDF page reader: objects, object streams, fonts with ToUnicode, text, paths and forms. */

class Name {
  constructor(public n: string) {}
}
class Ref {
  constructor(public id: number) {}
}
class Op {
  constructor(public op: string) {}
}
type Dict = Map<string, Obj>;
interface Stream {
  dict: Dict;
  start: number;
  raw?: Uint8Array;
}
type Obj = null | boolean | number | string | Name | Ref | Op | Obj[] | Dict | { stream: Stream };
type Mat = [number, number, number, number, number, number];

const isDict = (o: unknown): o is Dict => o instanceof Map;
const isStream = (o: unknown): o is { stream: Stream } => !!o && typeof o === 'object' && 'stream' in (o as object);
const mul = (a: Mat, b: Mat): Mat => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
];
const apply = (m: Mat, x: number, y: number) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
const latin1 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return s;
};

class Lexer {
  constructor(public s: string, public p = 0) {}
  ws() {
    for (;;) {
      const c = this.s.charCodeAt(this.p);
      if (c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0) this.p++;
      else if (c === 37) while (this.p < this.s.length && this.s[this.p] !== '\n' && this.s[this.p] !== '\r') this.p++;
      else return;
    }
  }
  /** Returns undefined at the end of input. */
  next(depth = 0): Obj | undefined {
    this.ws();
    const s = this.s;
    if (this.p >= s.length || depth > 60) return undefined;
    const c = s[this.p];
    if (c === '/') {
      const m = /[^\x00\t\n\f\r ()<>[\]{}/%]*/y;
      m.lastIndex = this.p + 1;
      const n = m.exec(s)![0];
      this.p += 1 + n.length;
      return new Name(n.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))));
    }
    if (c === '(') return this.str();
    if (c === '<' && s[this.p + 1] === '<') {
      this.p += 2;
      const d: Dict = new Map();
      for (;;) {
        const k = this.next(depth + 1);
        if (k === undefined || (k instanceof Op && k.op === '>>')) return d;
        if (!(k instanceof Name)) continue;
        const v = this.next(depth + 1);
        if (v === undefined || (v instanceof Op && v.op === '>>')) return d;
        d.set(k.n, v);
      }
    }
    if (c === '<') {
      const e = s.indexOf('>', this.p);
      const h = s.slice(this.p + 1, e < 0 ? undefined : e).replace(/[^0-9a-f]/gi, '');
      this.p = e < 0 ? s.length : e + 1;
      let out = '';
      for (let i = 0; i < h.length; i += 2) out += String.fromCharCode(parseInt((h[i] + (h[i + 1] ?? '0')), 16));
      return out;
    }
    if (c === '>' && s[this.p + 1] === '>') {
      this.p += 2;
      return new Op('>>');
    }
    if (c === '[') {
      this.p++;
      const a: Obj[] = [];
      for (;;) {
        const v = this.next(depth + 1);
        if (v === undefined || (v instanceof Op && v.op === ']')) return a;
        a.push(v);
      }
    }
    if (c === ']' || c === '{' || c === '}' || c === ')' || c === '>') {
      this.p++;
      return new Op(c);
    }
    const m = /[^\x00\t\n\f\r ()<>[\]{}/%]+/y;
    m.lastIndex = this.p;
    const t = m.exec(s)![0];
    this.p += t.length;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) {
      if (/^\d+$/.test(t)) {
        const r = /\s+\d+\s+R(?![A-Za-z0-9])/y;
        r.lastIndex = this.p;
        const q = r.exec(s);
        if (q) {
          this.p += q[0].length;
          return new Ref(Number(t));
        }
      }
      return Number(t);
    }
    if (t === 'true') return true;
    if (t === 'false') return false;
    if (t === 'null') return null;
    return new Op(t);
  }
  private str(): string {
    const s = this.s;
    let depth = 1;
    let out = '';
    this.p++;
    while (this.p < s.length) {
      const c = s[this.p++];
      if (c === '\\') {
        const e = s[this.p++];
        if (e >= '0' && e <= '7') {
          let o = e;
          while (o.length < 3 && s[this.p] >= '0' && s[this.p] <= '7') o += s[this.p++];
          out += String.fromCharCode(parseInt(o, 8) & 255);
        } else if (e === '\r') {
          if (s[this.p] === '\n') this.p++;
        } else if (e !== '\n') out += ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' } as Record<string, string>)[e] ?? e;
      } else if (c === '(') {
        depth++;
        out += c;
      } else if (c === ')') {
        if (--depth === 0) break;
        out += c;
      } else out += c;
    }
    return out;
  }
}

const utf16 = (s: string) => {
  let o = '';
  for (let i = 0; i + 1 < s.length; i += 2) o += String.fromCharCode((s.charCodeAt(i) << 8) | s.charCodeAt(i + 1));
  return o;
};
const textString = (s: string) => (s.startsWith('\xfe\xff') ? utf16(s.slice(2)) : s);

const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const GLYPHS: Record<string, string> = { space: ' ', hyphen: '-', minus: '-', period: '.', comma: ',', colon: ':', slash: '/', underscore: '_', parenleft: '(', parenright: ')', plus: '+', ampersand: '&', at: '@', percent: '%', equal: '=', endash: '–', emdash: '—', bullet: '•', quotesingle: "'", quoteright: '’', quoteleft: '‘', quotedblleft: '“', quotedblright: '”', bracketleft: '[', bracketright: ']', numbersign: '#', asterisk: '*', less: '<', greater: '>', bar: '|', semicolon: ';', exclam: '!', question: '?', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', mu: 'µ', periodcentered: '·' };
function glyph(n: string): string {
  if (GLYPHS[n]) return GLYPHS[n];
  if (/^[A-Za-z]$/.test(n)) return n;
  const u = n.match(/^uni([0-9A-F]{4})/) ?? n.match(/^u([0-9A-F]{4,6})$/);
  return u ? String.fromCodePoint(Math.min(0x10ffff, parseInt(u[1], 16))) : '';
}

interface Font {
  two: boolean;
  map: Map<number, string>;
  width: (c: number) => number;
  decode: (c: number) => string;
}

export class PdfFile {
  private s: string;
  private objs = new Map<number, Obj>();
  private fonts = new Map<Dict, Font>();

  constructor(private bytes: Uint8Array) {
    this.s = latin1(bytes);
  }

  async open() {
    if (!/%PDF-/.test(this.s.slice(0, 1024))) throw new Error('This is not a PDF file.');
    const rx = /(\d+)\s+\d+\s+obj\b/g;
    const trailers: Dict[] = [];
    let m: RegExpExecArray | null;
    while ((m = rx.exec(this.s))) {
      const lx = new Lexer(this.s, rx.lastIndex);
      const v = lx.next();
      if (v === undefined) continue;
      lx.ws();
      if (isDict(v) && this.s.startsWith('stream', lx.p)) {
        let st = lx.p + 6;
        if (this.s[st] === '\r') st++;
        if (this.s[st] === '\n') st++;
        const len = v.get('Length');
        let end = typeof len === 'number' && /^\s*endstream/.test(this.s.slice(st + len, st + len + 20)) ? st + len : this.s.indexOf('endstream', st);
        if (end < 0) end = this.s.length;
        this.objs.set(Number(m[1]), { stream: { dict: v, start: st, raw: this.bytes.subarray(st, end) } });
        if ((v.get('Type') as Name)?.n === 'XRef') trailers.push(v);
        rx.lastIndex = end;
      } else {
        this.objs.set(Number(m[1]), v);
        rx.lastIndex = Math.max(rx.lastIndex, lx.p);
      }
    }
    for (const t of this.s.matchAll(/\btrailer\b/g)) {
      const d = new Lexer(this.s, t.index! + 7).next();
      if (isDict(d)) trailers.push(d);
    }
    if (trailers.some((t) => t.has('Encrypt'))) throw new Error('This PDF is encrypted or password-protected. Save an unprotected copy and import that.');
    for (const o of [...this.objs.values()]) {
      if (!isStream(o) || (this.get(o.stream.dict.get('Type') ?? null) as Name)?.n !== 'ObjStm') continue;
      try {
        const body = latin1(await this.data(o));
        const rawN = Number(this.get(o.stream.dict.get('N') ?? 0));
        const n = Number.isFinite(rawN) && rawN > 0 ? Math.min(rawN, 50000) : 0;
        const first = Number(this.get(o.stream.dict.get('First') ?? 0));
        if (!Number.isFinite(first) || first < 0 || first >= body.length) continue;
        const lx = new Lexer(body);
        const idx: Array<[number, number]> = [];
        for (let i = 0; i < n && lx.p < body.length; i++) {
          const objId = lx.next();
          const objOff = lx.next();
          if (typeof objId !== 'number' || typeof objOff !== 'number') break;
          idx.push([objId, objOff]);
        }
        for (const [id, off] of idx) if (off >= 0 && first + off < body.length && !this.objs.has(id)) this.objs.set(id, new Lexer(body, first + off).next() ?? null);
      } catch {
        // One damaged object stream must not stop the rest of the file
      }
    }
  }

  get(o: Obj | undefined): Obj {
    let v = o ?? null;
    for (let i = 0; v instanceof Ref && i < 20; i++) v = this.objs.get(v.id) ?? null;
    return v;
  }
  private dict(o: Obj | undefined): Dict | null {
    const v = this.get(o);
    return isDict(v) ? v : isStream(v) ? v.stream.dict : null;
  }
  private nums(o: Obj | undefined): number[] | null {
    const v = this.get(o);
    return Array.isArray(v) ? v.map((x) => Number(this.get(x))) : null;
  }

  async data(o: { stream: Stream }): Promise<Uint8Array> {
    const d = o.stream.dict;
    const list = (v: Obj) => (Array.isArray(v) ? v : v === null ? [] : [v]);
    const filters = list(this.get(d.get('Filter') ?? d.get('F'))).map((f) => (this.get(f) as Name)?.n);
    const parms = list(this.get(d.get('DecodeParms') ?? d.get('DP')));
    let b = o.stream.raw!;
    for (let i = 0; i < filters.length; i++) {
      const f = filters[i];
      if (f === 'FlateDecode' || f === 'Fl') {
        b = await inflate(b, 'deflate');
        const p = this.dict(parms[i]);
        const pred = Number(this.get(p?.get('Predictor')) ?? 1);
        if (p && pred >= 10) b = unpredict(b, Number(this.get(p.get('Columns')) ?? 1), Number(this.get(p.get('Colors')) ?? 1), Number(this.get(p.get('BitsPerComponent')) ?? 8));
      } else if (f === 'ASCII85Decode' || f === 'A85') b = ascii85(latin1(b));
      else if (f === 'ASCIIHexDecode' || f === 'AHx') b = Uint8Array.from((latin1(b).split('>')[0].replace(/\s/g, '').match(/../g) ?? []).map((h) => parseInt(h, 16)));
      else if (f === 'DCTDecode' || f === 'DCT') return b;
      else throw new Error(`Unsupported PDF filter ${f}`);
    }
    return b;
  }

  pages(): Array<{ dict: Dict; res: Dict | null; box: number[] }> {
    const out: Array<{ dict: Dict; res: Dict | null; box: number[] }> = [];
    const seen = new Set<Dict>();
    const walk = (o: Obj | undefined, res: Dict | null, box: number[] | null) => {
      const d = this.dict(o);
      if (!d || seen.has(d)) return;
      seen.add(d);
      const r = this.dict(d.get('Resources')) ?? res;
      const b = this.nums(d.get('CropBox')) ?? this.nums(d.get('MediaBox')) ?? box;
      const kids = this.get(d.get('Kids'));
      if (Array.isArray(kids)) kids.forEach((k) => walk(k, r, b));
      else out.push({ dict: d, res: r, box: b && b.length === 4 ? b : [0, 0, 612, 792] });
    };
    for (const o of this.objs.values()) {
      if (isDict(o) && (o.get('Type') as Name)?.n === 'Catalog') walk(o.get('Pages'), null, null);
      if (out.length) return out;
    }
    for (const o of this.objs.values()) if (isDict(o) && (o.get('Type') as Name)?.n === 'Page') walk(o, null, null);
    return out;
  }

  private async font(d: Dict): Promise<Font> {
    const hit = this.fonts.get(d);
    if (hit) return hit;
    const two = (this.get(d.get('Subtype')) as Name)?.n === 'Type0';
    const map = new Map<number, string>();
    const base = new Map<number, string>();
    if (!two) {
      for (let c = 32; c < 256; c++) base.set(c, c >= 128 && c < 160 ? CP1252[c - 128] : String.fromCharCode(c));
      const enc = this.get(d.get('Encoding'));
      const diff = isDict(enc) ? this.get(enc.get('Differences')) : null;
      if (Array.isArray(diff)) {
        let c = 0;
        for (const x of diff.map((v) => this.get(v))) {
          if (typeof x === 'number') c = x;
          else if (x instanceof Name) base.set(c++, glyph(x.n));
        }
      }
    }
    const tu = this.get(d.get('ToUnicode'));
    if (isStream(tu)) {
      try {
        readCMap(latin1(await this.data(tu)), map);
      } catch {
        // Fall back to the base encoding
      }
    }
    const widths = new Map<number, number>();
    let dflt = 500;
    if (two) {
      const desc = this.dict((this.get(d.get('DescendantFonts')) as Obj[] | null)?.[0]);
      dflt = Number(this.get(desc?.get('DW')) ?? 1000);
      const w = this.get(desc?.get('W'));
      if (Array.isArray(w)) {
        for (let i = 0; i < w.length; ) {
          const a = Number(this.get(w[i]));
          const n = this.get(w[i + 1]);
          if (Array.isArray(n)) {
            n.forEach((v, j) => widths.set(a + j, Number(this.get(v))));
            i += 2;
          } else {
            for (let c = a; c <= Math.min(Number(n), a + 65535); c++) widths.set(c, Number(this.get(w[i + 2])));
            i += 3;
          }
        }
      }
    } else {
      const first = Number(this.get(d.get('FirstChar')) ?? 0);
      this.nums(d.get('Widths'))?.forEach((v, i) => widths.set(first + i, v));
    }
    const font: Font = { two, map, width: (c) => widths.get(c) ?? dflt, decode: (c) => map.get(c) ?? base.get(c) ?? '' };
    this.fonts.set(d, font);
    return font;
  }

  async read(i: number): Promise<ShapePage & { image: string | null }> {
    const page = this.pages()[i];
    const [bx0, by0, bx1, by1] = page.box;
    const width = Math.abs(bx1 - bx0);
    const height = Math.abs(by1 - by0);
    // Flip once, so everything after this uses a top-left origin
    const base: Mat = [1, 0, 0, -1, -Math.min(bx0, bx1), Math.max(by0, by1)];
    const c = this.get(page.dict.get('Contents'));
    let src = '';
    for (const part of Array.isArray(c) ? c.map((x) => this.get(x)) : [c]) {
      if (isStream(part)) src += latin1(await this.data(part)) + '\n';
    }
    const sink = new Sink();
    await this.run(src, page.res, base, sink, 0);
    const art = sink.images.sort((a, b) => b.area - a.area)[0];
    const image = art && art.area > width * height * 0.15 ? await this.toDataUrl(art.obj) : null;
    return { width, height, ...sink.finish(), image };
  }

  private async toDataUrl(o: { stream: Stream }): Promise<string | null> {
    try {
      const d = o.stream.dict;
      const b = await this.data(o);
      const f = this.get(d.get('Filter'));
      const last = Array.isArray(f) ? this.get(f[f.length - 1]) : f;
      if (last instanceof Name && last.n === 'DCTDecode') return `data:image/jpeg;base64,${btoa(latin1(b))}`;
      const w = Number(this.get(d.get('Width')));
      const h = Number(this.get(d.get('Height')));
      const cs = this.get(d.get('ColorSpace'));
      const arr = Array.isArray(cs) ? cs : null;
      const icc = arr ? this.dict(arr[1]) : null;
      const n = cs instanceof Name ? (cs.n === 'DeviceRGB' ? 3 : cs.n === 'DeviceGray' ? 1 : 0) : Number(this.get(icc?.get('N')) ?? 0);
      if (Number(this.get(d.get('BitsPerComponent'))) !== 8 || (n !== 3 && n !== 1) || w * h > 6e7 || b.length < w * h * n) return null;
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d')!;
      const im = ctx.createImageData(w, h);
      for (let p = 0; p < w * h; p++) {
        for (let k = 0; k < 3; k++) im.data[p * 4 + k] = b[p * n + (n === 3 ? k : 0)];
        im.data[p * 4 + 3] = 255;
      }
      ctx.putImageData(im, 0, 0);
      return cv.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private async run(src: string, res: Dict | null, ctm0: Mat, sink: Sink, depth: number): Promise<void> {
    const lx = new Lexer(src);
    const fonts = this.dict(res?.get('Font'));
    const xobjs = this.dict(res?.get('XObject'));
    const props = this.dict(res?.get('Properties'));
    let st = { ctm: ctm0, font: null as Font | null, size: 1, tc: 0, tw: 0, th: 1, tl: 0, ts: 0 };
    const stack: Array<typeof st> = [];
    let tm: Mat = [1, 0, 0, 1, 0, 0];
    let lm: Mat = tm;
    let path: Array<{ pts: Array<{ x: number; y: number }>; closed: boolean }> = [];
    let args: Obj[] = [];
    const N = (i: number) => (typeof args[i] === 'number' ? (args[i] as number) : 0);
    const pt = (x: number, y: number) => apply(st.ctm, x, y);
    const add = (x: number, y: number) => path[path.length - 1]?.pts.push(pt(x, y));
    const move = (x: number, y: number) => {
      lm = mul([1, 0, 0, 1, x, y], lm);
      tm = lm;
    };
    const show = (t: string) => {
      const fo = st.font;
      if (!fo) return;
      let text = '';
      const start = mul([st.size * st.th, 0, 0, st.size, 0, st.ts], mul(tm, st.ctm));
      let adv = 0;
      for (let i = 0; i < t.length; i += fo.two ? 2 : 1) {
        const c = fo.two ? (t.charCodeAt(i) << 8) | (t.charCodeAt(i + 1) || 0) : t.charCodeAt(i);
        text += fo.decode(c);
        adv += ((fo.width(c) / 1000) * st.size + st.tc + (!fo.two && c === 32 ? st.tw : 0)) * st.th;
      }
      tm = mul([1, 0, 0, 1, adv, 0], tm);
      const e = apply(mul(tm, st.ctm), 0, st.ts);
      sink.text(text, start[4], start[5], e.x, e.y, Math.hypot(start[2], start[3]));
    };
    const paint = (stroke: boolean) => {
      path.forEach((s) => sink.path(s.pts, s.closed || !stroke, stroke));
      path = [];
    };
    let count = 0;
    for (;;) {
      const o = lx.next();
      if (o === undefined) return;
      if (++count % 200000 === 0) await new Promise((r) => setTimeout(r));
      if (!(o instanceof Op)) {
        args.push(o);
        if (args.length > 600) args = args.slice(-300);
        continue;
      }
      switch (o.op) {
        case 'q': stack.push({ ...st }); break;
        case 'Q': st = stack.pop() ?? st; break;
        case 'cm': st.ctm = mul([N(0), N(1), N(2), N(3), N(4), N(5)], st.ctm); break;
        case 'BT': tm = lm = [1, 0, 0, 1, 0, 0]; break;
        case 'Tf': {
          const d = this.dict(fonts?.get((args[0] as Name)?.n ?? ''));
          st.font = d ? await this.font(d) : null;
          st.size = N(1);
          break;
        }
        case 'Tc': st.tc = N(0); break;
        case 'Tw': st.tw = N(0); break;
        case 'Tz': st.th = N(0) / 100; break;
        case 'TL': st.tl = N(0); break;
        case 'Ts': st.ts = N(0); break;
        case 'Td': move(N(0), N(1)); break;
        case 'TD': st.tl = -N(1); move(N(0), N(1)); break;
        case 'Tm': tm = lm = [N(0), N(1), N(2), N(3), N(4), N(5)]; break;
        case 'T*': move(0, -st.tl); break;
        case 'Tj': if (typeof args[0] === 'string') show(args[0]); break;
        case "'": move(0, -st.tl); if (typeof args[0] === 'string') show(args[0]); break;
        case '"': st.tw = N(0); st.tc = N(1); move(0, -st.tl); if (typeof args[2] === 'string') show(args[2]); break;
        case 'TJ':
          if (Array.isArray(args[0])) {
            for (const x of args[0]) {
              if (typeof x === 'string') show(x);
              else if (typeof x === 'number') tm = mul([1, 0, 0, 1, (-x / 1000) * st.size * st.th, 0], tm);
            }
          }
          break;
        case 'm': path.push({ pts: [pt(N(0), N(1))], closed: false }); break;
        case 'l': add(N(0), N(1)); break;
        case 'c': add(N(4), N(5)); break;
        case 'v': case 'y': add(N(2), N(3)); break;
        case 'h': if (path.length) path[path.length - 1].closed = true; break;
        case 're': {
          const [x, y, w, h] = [N(0), N(1), N(2), N(3)];
          path.push({ pts: [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)], closed: true });
          break;
        }
        case 's': case 'b': case 'b*': if (path.length) path[path.length - 1].closed = true; paint(true); break;
        case 'S': case 'B': case 'B*': paint(true); break;
        case 'f': case 'F': case 'f*': paint(false); break;
        case 'n': path = []; break;
        case 'BDC': {
          const p = args[1] instanceof Name ? this.dict(props?.get(args[1].n)) : args[1];
          sink.begin((args[0] as Name)?.n ?? '', isDict(p) ? p : null);
          break;
        }
        case 'BMC': sink.begin((args[0] as Name)?.n ?? '', null); break;
        case 'EMC': sink.end(); break;
        case 'BI': {
          // Inline image: skip its binary data
          const e = /\sEI(?=\s|$)/g;
          e.lastIndex = lx.p;
          const q = e.exec(src);
          lx.p = q ? q.index + 3 : src.length;
          break;
        }
        case 'Do': {
          const x = this.get(xobjs?.get((args[0] as Name)?.n ?? ''));
          if (!isStream(x)) break;
          const sub = (this.get(x.stream.dict.get('Subtype')) as Name)?.n;
          if (sub === 'Image') sink.images.push({ obj: x, area: Math.abs(st.ctm[0] * st.ctm[3] - st.ctm[1] * st.ctm[2]) });
          else if (sub === 'Form' && depth < 8) {
            const mt = this.nums(x.stream.dict.get('Matrix'));
            const inner = mt && mt.length === 6 ? mul(mt as Mat, st.ctm) : st.ctm;
            await this.run(latin1(await this.data(x)), this.dict(x.stream.dict.get('Resources')) ?? res, inner, sink, depth + 1);
          }
          break;
        }
      }
      args = [];
    }
  }
}

interface Glyphs { text: string; x0: number; x1: number; y: number; size: number }

class Sink {
  images: Array<{ obj: { stream: Stream }; area: number }> = [];
  private runs: Glyphs[] = [];
  private boxes: ShapeBox[] = [];
  private lines: ShapeLine[] = [];
  private tags: Array<Record<string, unknown> | null> = [];
  private fresh = false;

  begin(name: string, props: Dict | null) {
    if (name === 'NetArchLabel') return void this.tags.push({ k: 'label' });
    if (name !== 'NetArch' || !props) return void this.tags.push(null);
    const h: Record<string, unknown> = {};
    props.forEach((v, k) => (h[k] = typeof v === 'string' ? textString(v) : v));
    this.tags.push(h);
    this.fresh = true;
    if (h.K === 'note') {
      this.boxes.push({ id: `note${this.boxes.length}`, x: 0, y: 0, w: 0, h: 0, lines: [], hint: { k: 'note', name: h.Name, size: h.Size, color: h.Color } });
    }
  }
  end() {
    this.tags.pop();
  }
  private get tag() {
    for (let i = this.tags.length - 1; i >= 0; i--) if (this.tags[i]) return this.tags[i];
    return null;
  }
  text(t: string, x0: number, y0: number, x1: number, y1: number, size: number) {
    const g = this.tag;
    if (g) {
      if (g.K === 'note') {
        const b = this.boxes[this.boxes.length - 1];
        if (!b.x && !b.y) Object.assign(b, { x: x0, y: y0 - size });
      }
      return; // tagged shapes carry their own text
    }
    if (t.trim() || t) this.runs.push({ text: t, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y: (y0 + y1) / 2, size });
  }
  path(pts: Array<{ x: number; y: number }>, closed: boolean, stroke: boolean) {
    if (pts.length < 2) return;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    const [w, h] = [Math.max(...xs) - x, Math.max(...ys) - y];
    const a = pts[0];
    const e = pts[pts.length - 1];
    const loop = pts.length > 3 && Math.hypot(a.x - e.x, a.y - e.y) < 0.5;
    const g = this.tag;
    if (g) {
      if (!this.fresh || g.k === 'label' || g.K === 'note') return;
      this.fresh = false;
      if (g.K === 'link') {
        this.lines.push({
          x1: a.x, y1: a.y, x2: e.x, y2: e.y, srcId: `#${g.Src}`, dstId: `#${g.Dst}`,
          hint: { k: 'link', name: g.Name, plane: g.Plane, sourcePort: g.SPort, targetPort: g.TPort, routing: g.Routing, arrow: g.Arrow, dashed: g.Dashed === 1, capacity: g.Cap, mtu: g.Mtu, bendX: g.BendX, bendY: g.BendY },
        });
      } else {
        this.boxes.push({ id: `#${g.Id}`, x, y, w, h, lines: [], hint: { k: g.K, name: g.Name, type: g.Type, color: g.Color, deployment: g.Dep, ip: g.Ip } });
      }
      return;
    }
    if (closed || loop) {
      if (w < 6 || h < 6) return;
      // Gradients are painted as many slices that share edges with the full shape under them
      const e2 = (p: number, q: number) => (Math.abs(p - q) < 1.5 ? 1 : 0);
      if (
        !stroke &&
        this.boxes.some(
          (b) =>
            x > b.x - 2 && y > b.y - 2 && x + w < b.x + b.w + 2 && y + h < b.y + b.h + 2 &&
            e2(x, b.x) + e2(y, b.y) + e2(x + w, b.x + b.w) + e2(y + h, b.y + b.h) >= 2
        )
      ) return;
      // Fill and outline are usually painted as two identical paths
      if (this.boxes.some((b) => Math.abs(b.x - x) < 2.5 && Math.abs(b.y - y) < 2.5 && Math.abs(b.w - w) < 4 && Math.abs(b.h - h) < 4)) return;
      this.boxes.push({ id: `b${this.boxes.length}`, x, y, w, h, lines: [] });
    } else if (stroke && Math.hypot(e.x - a.x, e.y - a.y) > 5) {
      this.lines.push({ x1: a.x, y1: a.y, x2: e.x, y2: e.y });
    }
  }
  finish(): { boxes: ShapeBox[]; lines: ShapeLine[]; texts: ShapeText[] } {
    // Glyph runs on one baseline join into a phrase until there is a wide gap
    const rs = this.runs.sort((a, b) => (Math.abs(a.y - b.y) > 1.5 ? a.y - b.y : a.x0 - b.x0));
    const texts: ShapeText[] = [];
    let cur: Glyphs | null = null;
    const flush = () => {
      const t = cur?.text.replace(/\s+/g, ' ').trim();
      if (cur && t) texts.push({ text: t, x: (cur.x0 + cur.x1) / 2, y: cur.y - cur.size * 0.35 });
      cur = null;
    };
    const wall = (a: number, b: number, y: number) =>
      this.boxes.some((o) => y > o.y && y < o.y + o.h && ((o.x > a - 1 && o.x < b + 1) || (o.x + o.w > a - 1 && o.x + o.w < b + 1)));
    for (const r of rs) {
      const c = cur as Glyphs | null;
      const gap = c ? r.x0 - c.x1 : 0;
      if (c && Math.abs(c.y - r.y) <= 1.5 && gap < c.size * 0.9 && gap > -c.size && !wall(c.x1, r.x0, c.y)) {
        c.text += (gap > c.size * 0.2 ? ' ' : '') + r.text;
        c.x1 = Math.max(c.x1, r.x1);
      } else {
        flush();
        cur = { ...r };
      }
    }
    flush();
    return { boxes: this.boxes, lines: this.lines, texts };
  }
}

function readCMap(s: string, map: Map<number, string>) {
  const lx = new Lexer(s);
  const code = (h: string) => Array.from(h).reduce((a, c) => a * 256 + c.charCodeAt(0), 0);
  let args: Obj[] = [];
  for (;;) {
    const o = lx.next();
    if (o === undefined) return;
    if (!(o instanceof Op)) {
      args.push(o);
      continue;
    }
    if (o.op === 'endbfchar') {
      for (let i = 0; i + 1 < args.length; i += 2) map.set(code(String(args[i])), utf16(String(args[i + 1])));
    } else if (o.op === 'endbfrange') {
      for (let i = 0; i + 2 < args.length; i += 3) {
        const [a, b, d] = [code(String(args[i])), code(String(args[i + 1])), args[i + 2]];
        for (let c = a; c <= Math.min(b, a + 65535); c++) {
          if (Array.isArray(d)) map.set(c, utf16(String(d[c - a] ?? '')));
          else {
            const u = utf16(String(d));
            map.set(c, u.slice(0, -1) + String.fromCharCode(u.charCodeAt(u.length - 1) + c - a));
          }
        }
      }
    }
    args = [];
  }
}

function unpredict(b: Uint8Array, cols: number, colors: number, bits: number): Uint8Array {
  const bpp = Math.max(1, (colors * bits) >> 3);
  const row = Math.ceil((cols * colors * bits) / 8);
  const rows = Math.floor(b.length / (row + 1));
  const out = new Uint8Array(rows * row);
  for (let r = 0; r < rows; r++) {
    const t = b[r * (row + 1)];
    for (let i = 0; i < row; i++) {
      const v = b[r * (row + 1) + 1 + i];
      const l = i >= bpp ? out[r * row + i - bpp] : 0;
      const u = r ? out[(r - 1) * row + i] : 0;
      const ul = r && i >= bpp ? out[(r - 1) * row + i - bpp] : 0;
      let p = 0;
      if (t === 1) p = l;
      else if (t === 2) p = u;
      else if (t === 3) p = (l + u) >> 1;
      else if (t === 4) {
        const q = l + u - ul;
        const [pa, pb, pc] = [Math.abs(q - l), Math.abs(q - u), Math.abs(q - ul)];
        p = pa <= pb && pa <= pc ? l : pb <= pc ? u : ul;
      }
      out[r * row + i] = v + p;
    }
  }
  return out;
}

function ascii85(s: string): Uint8Array {
  const out: number[] = [];
  const t = s.replace(/\s/g, '').replace(/^<~/, '').split('~>')[0];
  let g: number[] = [];
  const flush = (n: number) => {
    const v = g.reduce((a, c) => a * 85 + c, 0);
    for (let i = 0; i < n; i++) out.push(Math.floor(v / 256 ** (3 - i)) & 255);
    g = [];
  };
  for (const ch of t) {
    if (ch === 'z' && !g.length) out.push(0, 0, 0, 0);
    else {
      g.push(ch.charCodeAt(0) - 33);
      if (g.length === 5) flush(4);
    }
  }
  if (g.length > 1) {
    const n = g.length - 1;
    while (g.length < 5) g.push(84);
    flush(n);
  }
  return Uint8Array.from(out);
}
