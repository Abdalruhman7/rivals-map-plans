'use strict';
const $ = s => document.querySelector(s);
const HEROES = window.HEROES, MAPS = window.MAPS;
const HERO_BY_ID = Object.fromEntries(HEROES.map(h => [h.id, h]));
const SIDE_COLOR = { ours: '#22d3ee', opp: '#ef4444' };
const STEPS = 9;

const cv = $('#cv'), ctx = cv.getContext('2d'), stage = $('#stage');
const st = {
  map: null, layer: 0, img: null, objs: [], sel: null, tool: 'select',
  side: 'ours', role: 'All', search: '', stepView: 0,
  view: { z: 1, ox: 0, oy: 0, fit: 1 }, draft: null, clip: null,
  hist: [], hi: -1,
};
const heroImgs = {};
for (const h of HEROES) { const i = new Image(); i.src = h.img; i.onload = () => render(); heroImgs[h.id] = i; }

// ---------- helpers ----------
const U = () => (st.img ? st.img.width : 1000) / 1000;       // 1 map unit = 1/1000 of map width
const uid = () => Math.random().toString(36).slice(2, 10);
const key = () => `mapplans:${st.map.id}:${st.layer}`;
const visible = o => !o.hidden && (!st.stepView || !o.step || o.step === st.stepView);
const selObj = () => st.objs.find(o => o.id === st.sel);

function save() { if (st.map.id !== 'custom') localStorage.setItem(key(), JSON.stringify(st.objs)); }
function commit() {
  st.hist = st.hist.slice(0, st.hi + 1);
  st.hist.push(JSON.stringify(st.objs));
  if (st.hist.length > 150) st.hist.shift();
  st.hi = st.hist.length - 1;
  save(); refreshPanels(); render();
}
function restore(i) {
  if (i < 0 || i >= st.hist.length) return;
  st.hi = i; st.objs = JSON.parse(st.hist[i]);
  if (!selObj()) st.sel = null;
  save(); refreshPanels(); render();
}

function toWorld(e) {
  const r = cv.getBoundingClientRect(), v = st.view;
  return { x: (e.clientX - r.left - v.ox) / v.z, y: (e.clientY - r.top - v.oy) / v.z };
}

// ---------- map loading ----------
function loadMap(map, layer = 0) {
  st.map = map; st.layer = layer; st.sel = null; st.draft = null;
  const img = new Image();
  img.onload = () => {
    st.img = img; st.mips = buildMips(img);
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(key()) || '[]'); } catch { saved = []; }
    st.objs = map.id === 'custom' ? [] : saved;
    st.hist = []; st.hi = -1; commit(); fit();
  };
  img.src = map.layers[layer].file;
  $('#mapSel').value = map.id;
  const seg = $('#layerSeg');
  seg.innerHTML = '';
  seg.hidden = map.layers.length < 2;
  map.layers.forEach((l, i) => {
    const b = document.createElement('button');
    b.textContent = l.name; b.className = i === layer ? 'on' : '';
    b.onclick = () => loadMap(map, i);
    seg.append(b);
  });
  localStorage.setItem('mapplans:last', JSON.stringify([map.id, layer]));
}

// Halved copies of the map: one big downscale in drawImage looks grainy, small steps stay sharp.
function buildMips(img) {
  const levels = [img];
  let src = img, w = img.width, h = img.height;
  while (w > 500) {
    w = Math.round(w / 2); h = Math.round(h / 2);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h);
    levels.push(c); src = c;
  }
  return levels;
}

// ---------- view ----------
function resize() {
  const dpr = devicePixelRatio || 1, r = stage.getBoundingClientRect();
  cv.width = Math.max(1, r.width * dpr); cv.height = Math.max(1, r.height * dpr);
  render();
}
function fit() {
  if (!st.img) return;
  const r = stage.getBoundingClientRect(), v = st.view;
  v.fit = Math.min(r.width / st.img.width, r.height / st.img.height) * 0.96;
  v.z = v.fit; v.ox = (r.width - st.img.width * v.z) / 2; v.oy = (r.height - st.img.height * v.z) / 2;
  render();
}
function zoomAt(f, sx, sy) {
  const v = st.view, nz = Math.min(Math.max(v.z * f, v.fit * 0.3), v.fit * 12);
  v.ox = sx - (sx - v.ox) * (nz / v.z); v.oy = sy - (sy - v.oy) * (nz / v.z); v.z = nz;
  render();
}

// ---------- drawing ----------
function dash(o, w) { return o.style === 'dashed' ? [w * 3, w * 2] : o.style === 'dotted' ? [0.01, w * 2] : []; }
function strokePath(c, pts) { c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) c.lineTo(p.x, p.y); }

function drawObj(c, o) {
  const u = U();
  c.save();
  c.globalAlpha = o.opacity ?? 1;
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = o.color;
  if (['pen', 'line', 'arrow', 'highlight'].includes(o.type)) {
    const w = o.width * u * (o.type === 'highlight' ? 3 : 1);
    if (o.type === 'highlight') c.globalAlpha *= 0.4;
    c.lineWidth = w; c.setLineDash(dash(o, w));
    strokePath(c, o.points); c.stroke();
    if (o.type === 'arrow') {
      const [a, b] = o.points.slice(-2), ang = Math.atan2(b.y - a.y, b.x - a.x), hs = Math.max(w * 3.2, 9 * u);
      c.setLineDash([]); c.beginPath();
      c.moveTo(b.x + Math.cos(ang) * w, b.y + Math.sin(ang) * w);
      c.lineTo(b.x - Math.cos(ang - 0.45) * hs, b.y - Math.sin(ang - 0.45) * hs);
      c.lineTo(b.x - Math.cos(ang + 0.45) * hs, b.y - Math.sin(ang + 0.45) * hs);
      c.closePath(); c.fill();
    }
  } else if (o.type === 'zone') {
    const w = o.width * u;
    strokePath(c, o.points); if (!o.open) c.closePath();
    if (!o.open) { c.globalAlpha *= 0.25; c.fill(); c.globalAlpha = (o.opacity ?? 1); }
    c.lineWidth = w; c.setLineDash(dash(o, w)); c.stroke();
  } else if (o.type === 'text') {
    c.font = `700 ${o.size * u * 1.6}px "Segoe UI", sans-serif`;
    c.textBaseline = 'middle';
    c.lineWidth = o.size * u * 0.35; c.strokeStyle = 'rgba(0,0,0,.85)';
    c.strokeText(o.label, o.points[0].x, o.points[0].y); c.fillText(o.label, o.points[0].x, o.points[0].y);
  } else if (o.type === 'hero') {
    const { x, y } = o.points[0], r = o.size * u, img = heroImgs[o.heroId];
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = '#111'; c.fill();
    if (img && img.complete && img.naturalWidth) {
      c.save(); c.clip(); c.drawImage(img, x - r, y - r, r * 2, r * 2); c.restore();
    }
    c.lineWidth = r * 0.2; c.strokeStyle = o.color; c.stroke();
    const hero = HERO_BY_ID[o.heroId];
    if (o.label && hero && o.label !== hero.name) {
      c.font = `700 ${r * 0.75}px "Segoe UI", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top';
      c.lineWidth = r * 0.2; c.strokeStyle = 'rgba(0,0,0,.85)'; c.fillStyle = '#fff';
      c.strokeText(o.label, x, y + r * 1.2); c.fillText(o.label, x, y + r * 1.2);
    }
    if (o.step) {
      const bx = x + r * 0.8, by = y - r * 0.8, br = r * 0.42;
      c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
      c.fillStyle = '#000'; c.font = `800 ${br * 1.3}px "Segoe UI", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(o.step, bx, by + br * 0.05);
    }
  }
  c.restore();
}

function bounds(o) {
  const u = U();
  if (o.type === 'hero') { const r = o.size * u, p = o.points[0]; return { x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r }; }
  if (o.type === 'text') {
    ctx.save(); ctx.font = `700 ${o.size * u * 1.6}px "Segoe UI", sans-serif`;
    const w = ctx.measureText(o.label).width; ctx.restore();
    const h = o.size * u * 1.6; return { x: o.points[0].x, y: o.points[0].y - h / 2, w, h };
  }
  const xs = o.points.map(p => p.x), ys = o.points.map(p => p.y), pad = (o.width || 0) * u;
  const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
  return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
}

function render() {
  const dpr = devicePixelRatio || 1, v = st.view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#080b11'; ctx.fillRect(0, 0, cv.width, cv.height);
  // faint grid that moves with the map
  const g = 40 * dpr;
  ctx.strokeStyle = 'rgba(148,163,184,.06)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = ((v.ox * dpr) % g + g) % g; x < cv.width; x += g) { ctx.moveTo(x, 0); ctx.lineTo(x, cv.height); }
  for (let y = ((v.oy * dpr) % g + g) % g; y < cv.height; y += g) { ctx.moveTo(0, y); ctx.lineTo(cv.width, y); }
  ctx.stroke();
  if (!st.img) return;
  ctx.setTransform(dpr * v.z, 0, 0, dpr * v.z, dpr * v.ox, dpr * v.oy);
  ctx.imageSmoothingQuality = 'high';
  const need = st.img.width * v.z * dpr;
  let lv = st.mips[0];
  for (const l of st.mips) if (l.width >= need) lv = l;   // smallest copy still at least screen size
  ctx.drawImage(lv, 0, 0, st.img.width, st.img.height);
  for (const o of st.objs) if (visible(o)) drawObj(ctx, o);
  if (st.draft) drawObj(ctx, st.draft);
  const s = selObj();
  if (s && visible(s)) {
    const b = bounds(s), pad = 6 / v.z;
    ctx.save(); ctx.setLineDash([6 / v.z, 4 / v.z]); ctx.lineWidth = 1.5 / v.z; ctx.strokeStyle = '#fff';
    ctx.strokeRect(b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad); ctx.restore();
  }
  $('#zoomPct').textContent = Math.round((v.z / v.fit) * 100) + '%';
}

// ---------- hit testing ----------
function distSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function inPoly(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function hits(o, p) {
  const tol = 6 / st.view.z, u = U();
  if (o.type === 'hero' || o.type === 'text') {
    const b = bounds(o); return p.x >= b.x - tol && p.x <= b.x + b.w + tol && p.y >= b.y - tol && p.y <= b.y + b.h + tol;
  }
  if (o.type === 'zone' && inPoly(p, o.points)) return true;
  const w = o.width * u * (o.type === 'highlight' ? 3 : 1) / 2 + tol;
  const pts = o.type === 'zone' ? [...o.points, o.points[0]] : o.points;
  if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= w;
  for (let i = 1; i < pts.length; i++) if (distSeg(p, pts[i - 1], pts[i]) <= w) return true;
  return false;
}
const topHit = p => [...st.objs].reverse().find(o => visible(o) && hits(o, p));

// ---------- object creation ----------
function newObj(type, points, extra = {}) {
  return {
    id: uid(), type, points, color: $('#color').value, style: $('#lineStyle').value,
    width: +$('#brush').value, opacity: 1, label: '', side: st.side, step: 0, size: 12, ...extra,
  };
}
function addHero(heroId, p) {
  const h = HERO_BY_ID[heroId];
  const o = newObj('hero', [p], { heroId, label: h.name, color: SIDE_COLOR[st.side], size: 12 });
  st.objs.push(o); st.sel = o.id; commit();
}

// ---------- pointer ----------
let drag = null, spaceDown = false;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!st.img) return;
  cv.setPointerCapture(e.pointerId);
  const p = toWorld(e);
  if (e.button === 1 || e.button === 2 || spaceDown) {
    drag = { pan: true, sx: e.clientX, sy: e.clientY, ox: st.view.ox, oy: st.view.oy };
    stage.classList.add('panning'); return;
  }
  if (e.button !== 0) return;
  const t = st.tool;
  if (t === 'select') {
    const o = topHit(p);
    st.sel = o ? o.id : null;
    drag = o ? { move: o, start: p, orig: JSON.stringify(o.points), moved: false }
             : { pan: true, sx: e.clientX, sy: e.clientY, ox: st.view.ox, oy: st.view.oy };
    if (!o) stage.classList.add('panning');
    refreshPanels(); render();
  } else if (t === 'pen' || t === 'highlight') {
    st.draft = newObj(t, [p]); drag = { draw: true };
  } else if (t === 'line' || t === 'arrow') {
    st.draft = newObj(t, [p, { ...p }]); drag = { draw: true };
  } else if (t === 'zone') {
    if (!st.draft) st.draft = newObj('zone', [p, { ...p }], { open: true });
    else {
      const first = st.draft.points[0];
      if (st.draft.points.length > 3 && Math.hypot(p.x - first.x, p.y - first.y) < 12 / st.view.z) return finishZone();
      st.draft.points.push({ ...p });
    }
  } else if (t === 'text') {
    const o = newObj('text', [p], { label: 'Text', size: 14 });
    st.objs.push(o); st.sel = o.id; commit();
    setTool('select'); $('#fLabel').focus(); $('#fLabel').select();
  } else if (t === 'eraser') {
    drag = { erase: true, removed: false }; eraseAt(p);
  }
});
cv.addEventListener('pointermove', e => {
  const p = toWorld(e);
  if (st.tool === 'zone' && st.draft) { st.draft.points[st.draft.points.length - 1] = p; render(); }
  if (!drag) return;
  if (drag.pan) { st.view.ox = drag.ox + e.clientX - drag.sx; st.view.oy = drag.oy + e.clientY - drag.sy; render(); }
  else if (drag.move) {
    const dx = p.x - drag.start.x, dy = p.y - drag.start.y, orig = JSON.parse(drag.orig);
    drag.move.points = orig.map(q => ({ x: q.x + dx, y: q.y + dy })); drag.moved = true; render();
  } else if (drag.draw) {
    const d = st.draft, last = d.points[d.points.length - 1];
    if (d.type === 'pen' || d.type === 'highlight') { if (Math.hypot(p.x - last.x, p.y - last.y) > 2 / st.view.z) d.points.push(p); }
    else d.points[1] = p;
    render();
  } else if (drag.erase) eraseAt(p);
});
cv.addEventListener('pointerup', () => {
  stage.classList.remove('panning');
  if (!drag) return;
  if (drag.move && drag.moved) commit();
  if (drag.draw) {
    const d = st.draft; st.draft = null;
    const b = bounds(d);
    if (d.points.length > 1 && Math.max(b.w, b.h) > (d.width * U()) + 3 / st.view.z) { st.objs.push(d); commit(); } else render();
  }
  if (drag.erase && drag.removed) commit();
  drag = null;
});
cv.addEventListener('dblclick', () => { if (st.tool === 'zone' && st.draft) finishZone(); });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const r = cv.getBoundingClientRect();
  zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

function finishZone() {
  const d = st.draft; st.draft = null;
  d.points.pop();                                  // drop the rubber-band point
  // a dblclick adds the same point twice: drop near-duplicates
  d.points = d.points.filter((q, i, a) => i === 0 || Math.hypot(q.x - a[i - 1].x, q.y - a[i - 1].y) > 1 / st.view.z);
  if (d.points.length >= 3) { delete d.open; st.objs.push(d); st.sel = d.id; commit(); } else render();
}
function eraseAt(p) {
  const o = topHit(p);
  if (o) { st.objs = st.objs.filter(x => x !== o); if (st.sel === o.id) st.sel = null; drag.removed = true; refreshPanels(); render(); }
}

// hero drag & drop from the palette
stage.addEventListener('dragover', e => e.preventDefault());
stage.addEventListener('drop', e => {
  e.preventDefault();
  const id = e.dataTransfer.getData('text/hero');
  if (id && HERO_BY_ID[id] && st.img) addHero(id, toWorld(e));
});

// ---------- keyboard ----------
const typing = () => ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
addEventListener('keydown', e => {
  if (e.key === 'Escape') { st.draft = null; render(); if (typing()) document.activeElement.blur(); return; }
  if (typing()) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (k === ' ') { spaceDown = true; e.preventDefault(); return; }
  if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); restore(st.hi - 1); }
  else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); restore(st.hi + 1); }
  else if (mod && k === 'c') copySel();
  else if (mod && k === 'v') pasteClip();
  else if (k === 'delete' || k === 'backspace') delSel();
  else if (k === 'enter' && st.draft?.type === 'zone') finishZone();
  else if (!mod) {
    const map = { v: 'select', p: 'pen', h: 'highlight', l: 'line', a: 'arrow', z: 'zone', t: 'text', e: 'eraser' };
    if (map[k]) setTool(map[k]);
    if (k === 'f') fit();
  }
});
addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; });

// ---------- actions ----------
function setTool(t) {
  st.tool = t; st.draft = null; stage.dataset.tool = t;
  document.querySelectorAll('#toolSeg button').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  render();
}
function copySel() { const s = selObj(); if (s) st.clip = JSON.stringify(s); }
function pasteClip() {
  if (!st.clip) return;
  const o = JSON.parse(st.clip), off = 20 * U();
  o.id = uid(); o.points = o.points.map(p => ({ x: p.x + off, y: p.y + off }));
  st.clip = JSON.stringify(o);                     // next paste lands one step further
  st.objs.push(o); st.sel = o.id; commit();
}
function delSel() { if (!st.sel) return; st.objs = st.objs.filter(o => o.id !== st.sel); st.sel = null; commit(); }

function exportPng() {
  const c = document.createElement('canvas'); c.width = st.img.width; c.height = st.img.height;
  const x = c.getContext('2d'); x.fillStyle = '#080b11'; x.fillRect(0, 0, c.width, c.height); x.drawImage(st.img, 0, 0);
  for (const o of st.objs) if (visible(o)) drawObj(x, o);
  const step = st.stepView ? `-step${st.stepView}` : '';
  c.toBlob(b => download(b, `${st.map.id}-${st.map.layers[st.layer].name.replace(/ /g, '')}${step}.png`), 'image/png');
}
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- panels ----------
function refreshPanels() {
  const s = selObj();
  $('#selFields').classList.toggle('off', !s);
  $('#selHint').textContent = s ? 'Edit the selected item.' : 'Nothing selected: click an item with Select.';
  if (s) {
    $('#fLabel').value = s.label || '';
    $('#fSide').value = s.side || 'ours';
    $('#fStep').value = s.step || 0;
    $('#fColor').value = s.color;
    $('#fOpacity').value = s.opacity ?? 1;
    const big = s.type === 'hero' || s.type === 'text';
    $('#fSize').value = $('#fSizeN').value = big ? s.size : s.width;
  }
  const ul = $('#layers'); ul.innerHTML = '';
  if (!st.objs.length) ul.innerHTML = '<li class="empty">Nothing on this map yet.</li>';
  [...st.objs].reverse().forEach(o => {
    const li = document.createElement('li');
    li.className = (o.id === st.sel ? 'on ' : '') + (o.hidden ? 'hid' : '');
    const icon = o.type === 'hero' ? `<img src="${HERO_BY_ID[o.heroId]?.img}" alt="">` : `<span class="sw" style="background:${o.color}"></span>`;
    const name = o.type === 'hero' ? o.label : `${o.type[0].toUpperCase() + o.type.slice(1)}${o.label ? ': ' + o.label : ''}`;
    li.innerHTML = `${icon}<span class="nm"></span><button data-a="up" title="Bring forward">↑</button><button data-a="down" title="Send back">↓</button><button data-a="eye" title="Show / hide">${o.hidden ? '◌' : '●'}</button>`;
    li.querySelector('.nm').textContent = name + (o.step ? `  (step ${o.step})` : '');
    li.onclick = ev => {
      const a = ev.target.dataset.a, i = st.objs.indexOf(o);
      if (a === 'eye') { o.hidden = !o.hidden; commit(); }
      else if (a === 'up' && i < st.objs.length - 1) { [st.objs[i], st.objs[i + 1]] = [st.objs[i + 1], st.objs[i]]; commit(); }
      else if (a === 'down' && i > 0) { [st.objs[i], st.objs[i - 1]] = [st.objs[i - 1], st.objs[i]]; commit(); }
      else if (!a) { st.sel = o.id; refreshPanels(); render(); }
    };
    ul.append(li);
  });
}

function bindField(sel, apply) {
  const el = $(sel);
  el.addEventListener('input', () => { const s = selObj(); if (s) { apply(s, el.value); render(); } });
  el.addEventListener('change', () => { if (selObj()) commit(); });
}
bindField('#fLabel', (s, v) => { s.label = v; });
bindField('#fSide', (s, v) => { s.side = v; if (s.type === 'hero') s.color = SIDE_COLOR[v]; $('#fColor').value = s.color; });
bindField('#fStep', (s, v) => { s.step = +v; });
bindField('#fColor', (s, v) => { s.color = v; });
bindField('#fOpacity', (s, v) => { s.opacity = +v; });
const setSize = (s, v) => { v = Math.min(40, Math.max(1, +v || 1)); if (s.type === 'hero' || s.type === 'text') s.size = v; else s.width = v; $('#fSize').value = $('#fSizeN').value = v; };
bindField('#fSize', setSize);
bindField('#fSizeN', setSize);
$('#delSel').onclick = delSel;

function renderHeroes() {
  const q = st.search.toLowerCase(), grid = $('#heroGrid');
  grid.innerHTML = '';
  for (const h of HEROES) {
    if (st.role !== 'All' && h.role !== st.role) continue;
    if (q && !h.name.toLowerCase().includes(q)) continue;
    const b = document.createElement('button');
    b.className = 'hero'; b.draggable = true; b.title = `${h.name} (${h.role})`;
    b.innerHTML = `<img src="${h.img}" alt=""><span></span>`;
    b.querySelector('span').textContent = h.name;
    b.addEventListener('dragstart', e => { e.dataTransfer.setData('text/hero', h.id); e.dataTransfer.effectAllowed = 'copy'; });
    b.onclick = () => {
      if (!st.img) return;
      const r = stage.getBoundingClientRect();
      addHero(h.id, toWorld({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    };
    grid.append(b);
  }
  if (!grid.children.length) grid.innerHTML = '<p class="empty">No hero matches.</p>';
}

// ---------- wiring ----------
const segPick = (seg, attr, fn) => $(seg).addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $(seg).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset[attr]);
});
segPick('#sideSeg', 'side', v => { st.side = v; });
segPick('#roleSeg', 'role', v => { st.role = v; renderHeroes(); });
$('#toolSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.tool); });
$('#search').addEventListener('input', e => { st.search = e.target.value; renderHeroes(); });

const stepOpts = (none) => `<option value="0">${none}</option>` + Array.from({ length: STEPS }, (_, i) => `<option value="${i + 1}">Step ${i + 1}</option>`).join('');
$('#fStep').innerHTML = stepOpts('None');
$('#stepView').innerHTML = stepOpts('All steps');
$('#stepView').onchange = e => { st.stepView = +e.target.value; render(); };

const sel = $('#mapSel');
for (const mode of ['Convergence', 'Convoy', 'Domination']) {
  const g = document.createElement('optgroup'); g.label = mode;
  for (const m of MAPS.filter(x => x.mode === mode)) g.append(new Option(m.name, m.id));
  sel.append(g);
}
sel.onchange = () => loadMap(MAPS.find(m => m.id === sel.value));
$('#importMap').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const custom = { id: 'custom', name: f.name, layers: [{ name: f.name, file: URL.createObjectURL(f) }] };
  if (!sel.querySelector('option[value=custom]')) sel.append(new Option('Imported image', 'custom'));
  loadMap(custom); e.target.value = '';
};

$('#undo').onclick = () => restore(st.hi - 1);
$('#redo').onclick = () => restore(st.hi + 1);
$('#copy').onclick = copySel;
$('#paste').onclick = pasteClip;
$('#fit').onclick = fit;
const zoomCenter = f => { const r = stage.getBoundingClientRect(); zoomAt(f, r.width / 2, r.height / 2); };
$('#zoomIn').onclick = () => zoomCenter(1.25);
$('#zoomOut').onclick = () => zoomCenter(1 / 1.25);
$('#clear').onclick = () => { if (st.objs.length && confirm('Clear everything on this map?')) { st.objs = []; st.sel = null; commit(); } };
$('#exportPng').onclick = exportPng;
$('#savePlan').onclick = () => {
  const plan = { app: 'mapplans', map: st.map.id, layer: st.layer, objs: st.objs };
  download(new Blob([JSON.stringify(plan, null, 1)], { type: 'application/json' }), `${st.map.id}-plan.json`);
};
$('#loadPlan').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const plan = JSON.parse(await f.text());
    if (plan.app !== 'mapplans' || !Array.isArray(plan.objs)) throw new Error('not a plan file');
    const map = MAPS.find(m => m.id === plan.map);
    if (!map) throw new Error('unknown map ' + plan.map);
    localStorage.setItem(`mapplans:${map.id}:${plan.layer || 0}`, JSON.stringify(plan.objs));
    loadMap(map, plan.layer || 0);
  } catch (err) { alert('Could not load this file: ' + err.message); }
};

new ResizeObserver(() => {
  // keep the map fitted while the user has not zoomed; otherwise only refresh the fit reference
  const v = st.view, atFit = Math.abs(v.z - v.fit) < 1e-9;
  resize();
  if (!st.img) return;
  if (atFit) fit();
  else { const r = stage.getBoundingClientRect(); v.fit = Math.min(r.width / st.img.width, r.height / st.img.height) * 0.96; render(); }
}).observe(stage);
renderHeroes(); setTool('select');
let last = null;
try { last = JSON.parse(localStorage.getItem('mapplans:last')); } catch { last = null; }
const startMap = (last && MAPS.find(m => m.id === last[0])) || MAPS.find(m => m.id === 'krakoa');
loadMap(startMap, last && startMap.layers[last[1]] ? last[1] : 0);
