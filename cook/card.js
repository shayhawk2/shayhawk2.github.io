/* PDF recipe card. Draws the card on a canvas, wraps the pages in a PDF, and adds an invisible text layer
   so the text can be searched and copied. No libraries, works offline.
   window.recipeCardPDF(card) -> Promise<Blob>. app.js builds `card` in cardModel(). */
(() => {
'use strict';
const PW = 612, PH = 792, SCALE = 2.6;            // US Letter in points; about 187 dpi
const L = 28.8, R = PW - 28.8, T = 28.8, B = PH - 28.8;
const FOOT = 25, PAD = 19;                        // footer height, inner padding
const C = { card: '#FFFCF3', ink: '#3A2A1F', soft: '#7A6553', line: '#E6D8BE', rule: '#C3D3E1', red: '#B5362A', mustard: '#D69E1E', sage: '#5F7D52', blue: '#3F6C8C', note: '#F6E5B9', blob: '#F5DFAE' };
const SERIF = 'Palatino, "Palatino Linotype", "TeX Gyre Pagella", "Book Antiqua", Georgia, serif';
const hand = (s, w = 700) => `${w} ${s}px Caveat, "Bradley Hand", cursive`;
const serif = (s, st = '') => `${st} ${s}px ${SERIF}`.trim();

let mctx;
const width = (t, font) => { mctx.font = font; return mctx.measureText(t).width; };

// Wraps styled pieces [{t, font, color}] into lines. Pieces with no space between them stay together.
function wrap(segs, w) {
  const words = [];
  let cur = [];
  const flush = () => { if (cur.length) words.push(cur); cur = []; };
  segs.forEach(s => String(s.t).split(/([^\S\u00a0]+)/).forEach(p => {
    if (!p) return;
    if (/^[^\S\u00a0]+$/.test(p)) return flush();
    // Break anything wider than the column, such as a long web address.
    let t = p;
    while (width(t, s.font) > w && t.length > 1) {
      let n = t.length - 1;
      while (n > 1 && width(t.slice(0, n), s.font) > w) n--;
      flush(); cur.push({ ...s, t: t.slice(0, n) }); flush(); t = t.slice(n);
    }
    cur.push({ ...s, t });
  }));
  flush();
  const lines = [];
  let line = [], x = 0;
  words.forEach(word => {
    const ww = word.reduce((n, p) => n + width(p.t, p.font), 0), sp = line.length ? width(' ', word[0].font) : 0;
    if (line.length && x + sp + ww > w + .01) { lines.push(line); line = []; x = 0; } else x += sp;
    word.forEach((p, i) => { line.push({ ...p, x, gap: i === 0 && x > 0 }); x += width(p.t, p.font); });
  });
  if (line.length) lines.push(line);
  return lines;
}
// **bold** in technique text.
const rich = (t, size, color) => String(t).split(/\*\*(.+?)\*\*/).map((p, i) => ({ t: p, font: serif(size, i % 2 ? 'bold' : ''), color })).filter(p => p.t);

function build(card, k) {
  const pages = [], links = [];
  const fs = 11.3 * k, lh = fs * 1.34;
  const page = () => pages[pages.length - 1];
  const op = (p, f) => pages[p].ops.push(f);
  const rect = (p, x, y, w, h, color) => op(p, c => { c.fillStyle = color; c.fillRect(x, y, w, h); });
  // y is the top of the first line. Returns the height used.
  function text(p, lines, x, y, size, lead) {
    lines.forEach((ln, i) => {
      const base = y + i * lead + (lead - size) / 2 + size * .8;
      op(p, c => ln.forEach(s => { c.font = s.font; c.fillStyle = s.color; c.fillText(s.t, x + s.x, base); }));
      const last = ln[ln.length - 1];
      pages[p].text.push({ t: ln.map(s => (s.gap ? ' ' : '') + s.t).join(''), x, y: base, size, w: last.x + width(last.t, last.font) });
    });
    return lines.length * lead;
  }
  const one = (t, font, color) => [[{ t, font, color, x: 0 }]];

  function footer(p, left, url) {
    const y = B - FOOT;
    rect(p, L, y, R - L, .75, C.line);
    const bw = width('There and Snack Again', hand(13.5));
    text(p, one('There and Snack Again', hand(13.5), C.ink), R - PAD - bw, y, 13.5, FOOT);
    let t = left; const f = serif(9), max = R - L - 2 * PAD - bw - 16;
    while (width(t, f) > max) t = t.slice(0, -2).trimEnd() + '…';
    text(p, one(t, f, url ? C.blue : C.soft), L + PAD, y, 9, FOOT);
    if (url) links.push({ p, url, x: L + PAD, y: y + 6, w: width(t, f), h: 13 });
  }
  function newPage() { pages.push({ ops: [], text: [] }); return pages.length - 1; }
  const redline = (p, y) => rect(p, L, y, R - L, 1.5, C.red);

  function mainHeader() {
    const p = newPage(), tx = L + PAD + 70, tw = R - PAD - tx;
    let size = 34, lines;
    for (;; size -= 2) { lines = wrap([{ t: card.title, font: hand(size), color: C.ink }], tw); if (lines.length === 1 || size <= 26) break; }
    const facts = [];
    card.facts.forEach(([a, b]) => { facts.push({ t: a + '\u00a0', font: hand(15), color: C.ink }, { t: String(b).replace(/ /g, '\u00a0') + '\u00a0\u00a0\u00a0', font: serif(11.3), color: C.ink }, { t: ' ' }); });
    const fl = facts.length ? wrap(facts.map(f => f.font ? f : { ...f, font: serif(11.3), color: C.ink }), tw) : [];
    const h = lines.length * size + fl.length * 17 + 3, top = T + 8 + 9, box = Math.max(h, 58);
    op(p, c => { c.save(); c.translate(L + PAD + 28, top + box / 2); c.rotate(-.3); c.fillStyle = C.blob; c.beginPath(); c.ellipse(0, 0, 30, 27, 0, 0, 7); c.fill(); c.restore();
      c.font = '31px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'; c.fillStyle = C.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(card.emoji, L + PAD + 28, top + box / 2 + 1.5); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; });
    let y = top + (box - h) / 2;
    y += text(p, lines, tx, y, size, size) + 3;
    if (fl.length) text(p, fl, tx, y, 11.3, 17);
    y = top + box + 9; redline(p, y);
    return y + 1.5;
  }
  function smallHeader(title, sub) {
    const p = newPage(), size = sub ? 30 : 22;
    let y = T + 8 + 7;
    const lines = wrap([{ t: title, font: hand(size), color: C.ink }], R - L - 2 * PAD);
    y += text(p, lines, L + PAD, y, size, size * 1.05);
    if (sub) y += text(p, one(sub, serif(11.3, 'italic'), C.soft), L + PAD, y, 11.3, 15);
    y += 7; redline(p, y);
    return y + 1.5;
  }

  /* ----- page 1: ingredients and steps side by side ----- */
  const limit = B - FOOT - 5, tops = [mainHeader() + 9];
  const colL = { x: L + PAD, w: 178 }, divider = L + PAD + 178 + 11, colR = { x: divider + 13, w: R - PAD - divider - 13 };
  const para = (segs, w, size, lead, before = 0, after = 0) => { const lines = wrap(segs, w); return { h: before + lines.length * lead + after, draw: (p, x, y) => text(p, lines, x, y + before, size, lead) }; };
  const heading = (t, size, color, before = 0) => ({ h: before + size * 1.1 + 3, keep: true, draw: (p, x, y) => text(p, one(t, hand(size), color), x, y + before, size, size * 1.1) });

  const left = [heading('Ingredients', 22, C.red)];
  card.ingredients.forEach(g => {
    const lines = wrap([...(g.amt ? [{ t: g.amt + ' ', font: serif(fs, 'bold'), color: C.ink }] : []), { t: g.item, font: serif(fs), color: C.ink }, ...(g.note ? [{ t: ', ' + g.note, font: serif(fs, 'italic'), color: C.soft }] : [])], colL.w - 16);
    const lead = fs * 1.25, h = lines.length * lead + 6.5 * k;
    left.push({ h, draw(p, x, y) {
      op(p, c => { c.strokeStyle = C.ink; c.lineWidth = 1; round(c, x + .5, y + 3 * k + (lead - 9) / 2, 9, 9, 2); c.stroke(); });
      text(p, lines, x + 16, y + 3 * k, fs, lead); rect(p, x, y + h - .75, colL.w, .75, C.rule);
    } });
  });
  // Equipment and a short note sit under the ingredients, or under the steps when that saves a page.
  const extras = [];
  if (card.equipment) extras.push(heading('Equipment', 18, C.red, 9), para([{ t: card.equipment, font: serif(fs * .93), color: C.ink }], colL.w, fs * .93, lh * .93));
  const shortNote = card.note && card.note.length <= 160;
  const noteBox = (w, size) => {
    const lines = card.note.split('\n').flatMap(t => wrap([{ t, font: hand(size, 500), color: C.ink }], w - 20)), lead = size * 1.18, h = lines.length * lead + 14;
    return { h: h + 10, draw(p, x, y) { op(p, c => { c.fillStyle = C.note; round(c, x, y + 10, w, h, 2, 11); c.fill(); }); text(p, lines, x + 10, y + 17, size, lead); } };
  };
  

  const right = [heading('Steps', 22, C.red)];
  card.steps.forEach((s, i) => {
    if (s.heading) right.push(heading(s.heading, 17, C.sage, i ? 6 : 0));
    const lines = wrap([{ t: s.text, font: serif(fs), color: C.ink }], colR.w - 26), h = Math.max(lines.length * lh, 18) + 5.4 * k;
    right.push({ h, draw(p, x, y) {
      const n = String(i + 1), f = hand(13);
      op(p, c => { c.strokeStyle = C.red; c.lineWidth = 1.2; c.beginPath(); c.arc(x + 9.5, y + 2.7 * k + 8.6, 8.6, 0, 7); c.stroke(); });
      text(p, one(n, f, C.red), x + 9.3 - width(n, f) / 2, y + 2.7 * k, 13, 17.2);
      text(p, lines, x + 26, y + 2.7 * k, fs, lh);
    } });
  });

  function flow(items, col, p = 0, y = tops[0]) {
    items.forEach((it, i) => {
      const need = it.h + (it.keep && items[i + 1] ? items[i + 1].h : 0);
      if (y + need > limit && y > tops[p]) {
        p++;
        if (!tops[p]) tops[p] = smallHeader(card.title + ' (continued)') + 9;
        y = tops[p];
      }
      it.draw(p, col.x, y); y += it.h;
    });
    return { p, y };
  }
  let a = flow(left, colL), b = flow(right, colR);
  const sizeOf = w => extras.reduce((n, i) => n + i.h, 0) + (shortNote ? noteBox(w, 15).h : 0);
  const underSteps = a.y + sizeOf(colL.w) > limit && b.p <= a.p && b.y + sizeOf(colR.w) <= limit;
  const under = underSteps ? colR : colL, from = underSteps ? b : a;
  const more = flow([...extras, ...(shortNote ? [noteBox(under.w, 15)] : [])], under, from.p, from.y);
  if (underSteps) b = more; else a = more;
  const mainPages = tops.length;
  let endY = Math.max(a.p === mainPages - 1 ? a.y : 0, b.p === mainPages - 1 ? b.y : 0);

  let note = card.note && !shortNote ? noteBox(R - L - 2 * PAD, 14) : null;
  let dividerEnd = B - FOOT;
  if (note && endY + note.h + 6 <= limit) { dividerEnd = endY + 4; note.draw(mainPages - 1, L + PAD, endY + 4); endY += 4 + note.h; note = null; }

  /* ----- tips, quick fixes and long notes ----- */
  if (note || card.tips.length || card.fixes.length) {
    const tipsOn = card.tips.length || card.fixes.length;
    const sub = !tipsOn ? '' : card.tips.some(t => t.change) ? 'What each technique does, and what happens if you change it' : 'The techniques behind this recipe';
    const tf = 10.8 * k, tl = tf * 1.28, gap = 20, tw = (R - L - 2 * PAD - gap) / 2;
    let y;
    const next = () => { y = smallHeader(card.title + ' (continued)') + 4; };
    const items = card.tips.map(t => {
      const lw = width(t.label, serif(9.5, 'italic'));
      const title = wrap([{ t: t.title, font: hand(16.5), color: C.red }], tw - lw - 8), body = wrap(rich(t.text, tf, C.ink), tw);
      const change = t.change ? wrap([{ t: 'If you change it: ', font: serif(tf, 'bold'), color: C.sage }, ...rich(t.change, tf, C.ink)], tw) : [];
      const h = 6 + title.length * 17 + 1 + body.length * tl + (change.length ? 3 + change.length * tl : 0) + 6;
      return { h, draw(p, x, y) {
        const y0 = y; y += 6;
        text(p, one(t.label, serif(9.5, 'italic'), C.sage), x + tw - lw, y + 2, 9.5, 17);
        y += text(p, title, x, y, 16.5, 17) + 1;
        y += text(p, body, x, y, tf, tl);
        if (change.length) text(p, change, x, y + 3, tf, tl);
        rect(p, x, y0 + h - .75, tw, .75, C.rule);
      } };
    });
    const sum = l => l.reduce((n, i) => n + i.h, 0);
    const x1 = L + PAD, x2 = x1 + tw + gap;
    let rest = items;
    const fixRows = [];
    for (let i = 0; i < card.fixes.length; i += 3) {
      const row = card.fixes.slice(i, i + 3), full = R - L - 2 * PAD, cw = (full - 20 - 14 * (row.length - 1)) / row.length;
      const cells = row.map(f => ({ t: wrap([{ t: f.title, font: hand(15), color: C.ink }], cw), b: wrap(rich(f.text, 10.4 * k, C.ink), cw) }));
      fixRows.push({ cells, full, cw, h: Math.max(...cells.map(c => c.t.length * 17 + c.b.length * 13.3 * k)) + 15 });
    }
    // A few tips fit under the recipe itself; otherwise they start their own page.
    let even = items.length ? Infinity : 0;
    for (let i = 1; i <= items.length; i++) even = Math.min(even, Math.max(sum(items.slice(0, i)), sum(items.slice(i))));
    const all = 38 + even + fixRows.reduce((n, r) => n + r.h + 7, 0);
    if (!note && endY + all <= limit) {
      dividerEnd = Math.min(dividerEnd, endY + 4);
      rect(mainPages - 1, L + PAD, endY + 9, R - L - 2 * PAD, 1, C.red);
      text(mainPages - 1, one('Tips & Tricks', hand(22), C.red), L + PAD, endY + 13, 22, 22);
      y = endY + 38;
    } else {
      y = smallHeader(tipsOn ? 'Tips & Tricks' : 'Notes', sub) + 4;
      if (note) { note.draw(pages.length - 1, L + PAD, y - 4); y += note.h; }
    }
    while (rest.length) {
      const H = limit - y;
      // Most even split where both columns fit; otherwise fill this page and carry on.
      let cut = -1, best = Infinity;
      for (let i = 1; i <= rest.length; i++) { const m = Math.max(sum(rest.slice(0, i)), sum(rest.slice(i))); if (m <= H && m < best) { best = m; cut = i; } }
      let c1, c2;
      if (cut > 0) { c1 = rest.slice(0, cut); c2 = rest.slice(cut); rest = []; }
      else {
        const take = () => { const o = []; let h = 0; while (rest.length && h + rest[0].h <= H) { h += rest[0].h; o.push(rest.shift()); } return o; };
        rest = rest.slice(); c1 = take(); c2 = take();
        if (!c1.length) { if (H > 560) c1 = [rest.shift()]; else { next(); continue; } }
      }
      const p = pages.length - 1;
      [[c1, x1], [c2, x2]].forEach(([l, x]) => { let yy = y; l.forEach(i => { i.draw(p, x, yy); yy += i.h; }); });
      y += Math.max(sum(c1), sum(c2));
      if (rest.length) next();
    }
    for (const { cells, full, cw, h } of fixRows) {
      if (y + 7 + h > limit) next();
      const p = pages.length - 1, top = y + 7;
      op(p, c => { c.fillStyle = C.note; round(c, L + PAD, top, full, h, 2, 11); c.fill(); });
      cells.forEach((c, j) => { const x = L + PAD + 10 + j * (cw + 14); const th = text(p, c.t, x, top + 6, 15, 17); text(p, c.b, x, top + 7 + th, 10.4 * k, 13.3 * k); });
      y = top + h;
    }
  }
  tops.forEach((t, p) => op(p, c => { c.strokeStyle = C.mustard; c.lineWidth = 1.5; c.setLineDash([1.5, 3]); c.beginPath(); c.moveTo(divider, t - 9); c.lineTo(divider, p === mainPages - 1 ? dividerEnd : B - FOOT); c.stroke(); c.setLineDash([]); }));
  pages.forEach((_, p) => p === 0 && card.source.name ? footer(p, 'From ' + card.source.name, card.source.url) : footer(p, card.title));
  return { pages, links, mainPages };
}

// Rounded rectangle; `br` is the bottom-right corner when it differs (sticky notes).
function round(c, x, y, w, h, r, br = r) {
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, br); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function frame(c) {
  c.fillStyle = '#fff'; c.fillRect(0, 0, PW, PH);
  c.save(); round(c, L, T, R - L, B - T, 8); c.fillStyle = C.card; c.fill(); c.clip();
  c.fillStyle = C.red; for (let x = L; x < R; x += 21) c.fillRect(x, T, 13.5, 7.5);
  c.restore();
  round(c, L, T, R - L, B - T, 8); c.strokeStyle = C.line; c.lineWidth = .75; c.stroke();
}

/* ---------- PDF file ---------- */
const WIN = { '€': 128, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153 };
const ALT = { '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '−': '-', '×': 'x' };
function pdfText(t) {
  let o = '';
  for (const ch of t.replace(/[⅓⅔⅛−]/g, c => ALT[c]).replace(/\u00a0/g, ' ')) {
    const n = WIN[ch] || ch.codePointAt(0);
    if (n < 32 || n > 255 || (n > 126 && n < 160 && !WIN[ch])) continue;
    o += n > 126 || '()\\'.includes(ch) ? '\\' + n.toString(8).padStart(3, '0') : ch;
  }
  return o;
}
const n2 = n => +n.toFixed(2);
async function toPDF(pages, links, title) {
  const enc = new TextEncoder(), parts = [], at = [];
  let pos = 0;
  const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); pos += b.length; };
  const obj = (n, dict, stream) => {
    at[n] = pos; put(`${n} 0 obj\n${dict}\n`);
    if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); }
    put('endobj\n');
  };
  put('%PDF-1.4\n%'); put(new Uint8Array([226, 227, 207, 211, 10]));
  const first = 5, id = i => first + i * 3;
  const hex = [...title].flatMap(c => c.length > 1 ? [c.charCodeAt(0), c.charCodeAt(1)] : [c.charCodeAt(0)]).map(n => n.toString(16).padStart(4, '0')).join('');
  obj(1, '<< /Type /Catalog /Pages 2 0 R /Lang (en-US) /ViewerPreferences << /DisplayDocTitle true >> >>');
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => id(i) + ' 0 R').join(' ')}] >>`);
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(4, `<< /Title <FEFF${hex}> /Creator (There and Snack Again) >>`);
  const cv = document.createElement('canvas');
  cv.width = Math.round(PW * SCALE); cv.height = Math.round(PH * SCALE);
  const c = cv.getContext('2d');
  for (let i = 0; i < pages.length; i++) {
    c.setTransform(SCALE, 0, 0, SCALE, 0, 0); frame(c); pages[i].ops.forEach(f => f(c));
    const jpg = await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('canvas')), 'image/jpeg', .9));
    const img = new Uint8Array(await jpg.arrayBuffer());
    let s = `q ${PW} 0 0 ${PH} 0 0 cm /Im Do Q\nBT 3 Tr\n`;
    pages[i].text.forEach(t => {
      const str = pdfText(t.t); if (!str.trim()) return;
      const w = width(t.t, `${t.size}px Helvetica, Arial, sans-serif`) || 1;
      s += `/F ${n2(t.size)} Tf ${n2(100 * t.w / w)} Tz 1 0 0 1 ${n2(t.x)} ${n2(PH - t.y)} Tm (${str}) Tj\n`;
    });
    const body = enc.encode(s + 'ET');
    const annots = links.filter(l => l.p === i && /^https?:/i.test(l.url)).map(l => `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${n2(l.x)} ${n2(PH - l.y - l.h)} ${n2(l.x + l.w)} ${n2(PH - l.y)}] /A << /S /URI /URI (${pdfText(new URL(l.url).href)}) >> >>`).join(' ');
    obj(id(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F 3 0 R >> /XObject << /Im ${id(i) + 2} 0 R >> >> /Contents ${id(i) + 1} 0 R${annots ? ` /Annots [${annots}]` : ''} >>`);
    obj(id(i) + 1, `<< /Length ${body.length} >>`, body);
    obj(id(i) + 2, `<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>`, img);
  }
  cv.width = cv.height = 0;
  const start = pos, count = at.length;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${count} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

window.recipeCardPDF = async card => {
  try { await Promise.all([document.fonts.load('700 30px Caveat'), document.fonts.load('500 15px Caveat')]); } catch {}
  mctx = document.createElement('canvas').getContext('2d');
  // Shrink the type a little if that saves a page; never below about 10 pt.
  let best = build(card, 1);
  for (const k of [.96, .92, .9]) { const t = build(card, k); if (t.pages.length < best.pages.length) best = t; }
  return toPDF(best.pages, best.links, card.title);
};
})();
