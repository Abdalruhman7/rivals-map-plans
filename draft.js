'use strict';
const $ = s => document.querySelector(s);
const HEROES = window.HEROES, HERO = Object.fromEntries(HEROES.map(h => [h.id, h]));
const TYPE_COLOR = { protect: '#6b8cff', ban: '#ef4444', pick: '#f5ecd7' };
const ROW_Y = { protect: 190, pick: 450, ban: 710 };
const KEY = 'gameplan:v1';
const svg = $('#board'), layer = $('#layer');
const NS = 'http://www.w3.org/2000/svg';

const st = { items: [], sel: null, tool: 'move', color: '#facc15', role: 'All', mode: 'ban', search: '', hist: [], hi: -1 };
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const find = id => st.items.find(i => i.id === id);

// ---------- history + storage ----------
function commit() {
  st.hist = st.hist.slice(0, st.hi + 1);
  st.hist.push(JSON.stringify(st.items));
  if (st.hist.length > 200) st.hist.shift();
  st.hi = st.hist.length - 1;
  localStorage.setItem(KEY, JSON.stringify(st.items));
  render();
}
function restore(i) {
  if (i < 0 || i >= st.hist.length) return;
  st.hi = i; st.items = JSON.parse(st.hist[i]);
  if (!find(st.sel)) st.sel = null;
  localStorage.setItem(KEY, JSON.stringify(st.items));
  render();
}

// ---------- drawing ----------
function arrowHead(pts, w) {
  const [a, b] = pts.slice(-2), ang = Math.atan2(b.y - a.y, b.x - a.x), s = w * 4;
  const p = (r, d) => `${b.x - Math.cos(ang + r) * d},${b.y - Math.sin(ang + r) * d}`;
  return `${b.x + Math.cos(ang) * w},${b.y + Math.sin(ang) * w} ${p(0.5, s)} ${p(-0.5, s)}`;
}
const pathD = pts => 'M' + pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('L');

function itemSvg(it) {
  const sel = it.id === st.sel ? ' sel' : '';
  if (it.kind === 'card') {
    const c = TYPE_COLOR[it.type], h = HERO[it.heroId], name = h ? h.name : it.type[0].toUpperCase() + it.type.slice(1);
    const shape = '-45,-56 75,-56 45,56 -75,56';
    const face = h
      ? `<image href="${h.img}" x="-75" y="-56" width="150" height="112" preserveAspectRatio="xMidYMid slice" clip-path="url(#cardClip)" class="${it.type === 'ban' ? 'gray' : ''}"/>`
      : `<polygon points="${shape}" class="empty-fill"/><text class="letter" y="-4">?</text>`;
    const tint = it.type === 'ban' ? `<polygon points="${shape}" class="ban-tint"/>` : '';
    const badge = {
      protect: '<path d="M0,-11 L10,-6 L10,1 Q10,9 0,13 Q-10,9 -10,1 L-10,-6 Z" fill="#fff"/>',
      ban: '<circle r="10" fill="none" stroke="#ef4444" stroke-width="4"/><line x1="-7" y1="-7" x2="7" y2="7" stroke="#ef4444" stroke-width="4"/>',
      pick: '<polyline points="-8,0 -2,7 9,-7" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
    }[it.type];
    const badgeBg = it.type === 'pick' ? '#f5ecd7' : '#111';
    const lw = Math.max(60, name.length * 9.5 + 22);
    return `<g data-id="${it.id}" class="card${sel}" style="--c:${c}" transform="translate(${it.x},${it.y}) scale(1.35)">
      <polygon points="${shape}" fill="#101114"/>${face}${tint}
      <polygon points="${shape}" class="frame" stroke="${c}"/>
      <g transform="translate(0,56)"><circle r="20" fill="${badgeBg}" stroke="#fff" stroke-width="3"/>${badge}</g>
      <rect class="label-box" x="${-lw / 2}" y="84" width="${lw}" height="28" rx="5"/>
      <text class="label" y="99">${esc(name)}</text></g>`;
  }
  if (it.kind === 'note') {
    const w = Math.max(120, it.text.length * 12 + 36);
    return `<g data-id="${it.id}" class="note${sel}" style="--c:${it.color}" transform="translate(${it.x},${it.y})">
      <rect class="note-box" x="0" y="-26" width="${w}" height="52" rx="8"/><text class="note-text" x="18" y="1">${esc(it.text)}</text></g>`;
  }
  // stroke: pen or arrow
  const d = pathD(it.points), head = it.kind === 'arrow' ? `<polygon points="${arrowHead(it.points, it.w)}" fill="${it.color}"/>` : '';
  const dash = it.id === st.sel ? ' stroke-dasharray="14 10"' : '';
  return `<g data-id="${it.id}" class="stroke">
    <path d="${d}" fill="none" stroke="${it.color}" stroke-width="${it.w}" stroke-linecap="round" stroke-linejoin="round"${dash}/>${head}
    <path d="${d}" class="hit"/></g>`;
}
function render() {
  // strokes under cards so arrows never hide a portrait; notes on top
  const order = { pen: 0, arrow: 0, card: 1, note: 2 };
  layer.innerHTML = [...st.items].sort((a, b) => order[a.kind] - order[b.kind]).map(itemSvg).join('') + (st.draft ? itemSvg(st.draft) : '');
  const s = find(st.sel);
  $('#selBar').hidden = !s || s.kind !== 'card';
  if (s && s.kind === 'card') $('#selName').textContent = HERO[s.heroId]?.name || 'Empty card';
  $('#undo').disabled = st.hi <= 0; $('#redo').disabled = st.hi >= st.hist.length - 1;
}

// ---------- adding ----------
function freeSpot(type) {
  const n = st.items.filter(i => i.kind === 'card' && i.type === type).length;
  return { x: 160 + (n % 6) * 255, y: ROW_Y[type] + Math.floor(n / 6) * 40 };
}
function addCard(type, heroId = null, at = null) {
  const p = at || freeSpot(type);
  const it = { id: uid(), kind: 'card', type, heroId, x: p.x, y: p.y };
  st.items.push(it); st.sel = it.id; commit();
}

// ---------- pointer on the board ----------
function pt(e) {
  const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse());
  return { x: Math.max(0, Math.min(1600, q.x)), y: Math.max(0, Math.min(900, q.y)) };
}
const idAt = e => e.target.closest('[data-id]')?.dataset.id;
let drag = null;

svg.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const p = pt(e), id = idAt(e);
  svg.setPointerCapture(e.pointerId);
  if (st.tool === 'move') {
    st.sel = id || null;
    const it = find(id);
    if (it) drag = { it, start: p, orig: JSON.stringify(it), moved: false };
    render();
  } else if (st.tool === 'pen' || st.tool === 'arrow') {
    st.draft = { id: uid(), kind: st.tool, color: st.color, w: st.tool === 'arrow' ? 7 : 6, points: [p, { ...p }] };
    drag = { draw: true };
  } else if (st.tool === 'eraser') {
    drag = { erase: true, removed: false }; eraseId(id);
  }
});
svg.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = pt(e);
  if (drag.it) {
    const dx = p.x - drag.start.x, dy = p.y - drag.start.y, o = JSON.parse(drag.orig);
    if (drag.it.points) drag.it.points = o.points.map(q => ({ x: q.x + dx, y: q.y + dy }));
    else { drag.it.x = o.x + dx; drag.it.y = o.y + dy; }
    drag.moved = true; render();
  } else if (drag.draw) {
    const pts = st.draft.points;
    if (st.draft.kind === 'arrow') pts[1] = p;
    else if (Math.hypot(p.x - pts.at(-1).x, p.y - pts.at(-1).y) > 3) pts.push(p);
    render();
  } else if (drag.erase) {
    // pointer capture keeps events on the svg, so look up what is under the pointer
    eraseId(document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]')?.dataset.id);
  }
});
svg.addEventListener('pointerup', () => {
  if (!drag) return;
  if (drag.it && drag.moved) commit();
  if (drag.draw) {
    const d = st.draft; st.draft = null;
    const [a, b] = [d.points[0], d.points.at(-1)];
    if (d.points.length > 2 || Math.hypot(b.x - a.x, b.y - a.y) > 15) { st.items.push(d); commit(); } else render();
  }
  if (drag.erase && drag.removed) commit();
  drag = null;
});
svg.addEventListener('dblclick', e => {
  const it = find(idAt(e));
  if (it?.kind !== 'note') return;
  const t = prompt('Note text', it.text);
  if (t !== null && t.trim()) { it.text = t.trim(); commit(); }
});
function eraseId(id) {
  if (!id || !find(id)) return;
  st.items = st.items.filter(i => i.id !== id);
  if (st.sel === id) st.sel = null;
  drag.removed = true; render();
}

// heroes dragged in from the list below
const wrap = $('#boardWrap');
wrap.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
wrap.addEventListener('drop', e => {
  e.preventDefault();
  const heroId = e.dataTransfer.getData('text/hero');
  if (!HERO[heroId]) return;
  const onCard = find(document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]')?.dataset.id);
  if (onCard?.kind === 'card') { onCard.heroId = heroId; st.sel = onCard.id; commit(); }
  else addCard(st.mode, heroId, pt(e));
});

// ---------- keyboard ----------
addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); restore(st.hi - 1); }
  else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); restore(st.hi + 1); }
  else if ((k === 'delete' || k === 'backspace') && st.sel) { st.items = st.items.filter(i => i.id !== st.sel); st.sel = null; commit(); }
  else if (k === 'escape') { st.sel = null; render(); }
  else if (!mod && { v: 1, p: 1, a: 1, e: 1 }[k]) setTool({ v: 'move', p: 'pen', a: 'arrow', e: 'eraser' }[k]);
});

// ---------- controls ----------
function setTool(t) {
  st.tool = t; svg.dataset.tool = t;
  document.querySelectorAll('#toolSeg button').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
}
const segPick = (sel, attr, fn) => $(sel).addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $(sel).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset[attr]);
});
$('#toolSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.tool); });
document.querySelectorAll('#colorSeg button').forEach(b => b.style.setProperty('--c', b.dataset.color));
segPick('#colorSeg', 'color', c => {
  st.color = c;
  const s = find(st.sel);
  if (s && s.kind !== 'card') { s.color = c; commit(); }        // recolour the selected arrow, line or note
});
segPick('#roleSeg', 'role', r => { st.role = r; renderHeroes(); });
segPick('#modeSeg', 'mode', m => { st.mode = m; });
$('#search').addEventListener('input', e => { st.search = e.target.value.toLowerCase(); renderHeroes(); });
document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addCard(b.dataset.add));
$('#addNote').onclick = () => {
  const t = prompt('Note text', 'Push together on ult');
  if (t && t.trim()) { const it = { id: uid(), kind: 'note', text: t.trim(), color: st.color, x: 620, y: 80 }; st.items.push(it); st.sel = it.id; commit(); }
};
$('#undo').onclick = () => restore(st.hi - 1);
$('#redo').onclick = () => restore(st.hi + 1);
$('#clearDraw').onclick = () => { st.items = st.items.filter(i => i.kind === 'card' || i.kind === 'note'); commit(); };
$('#clearAll').onclick = () => { if (st.items.length && confirm('Clear the whole board?')) { st.items = []; st.sel = null; commit(); } };
$('#selBar').addEventListener('click', e => {
  const a = e.target.dataset.set, s = find(st.sel); if (!a || !s) return;
  if (a === 'delete') { st.items = st.items.filter(i => i !== s); st.sel = null; } else s.type = a;
  commit();
});

function renderHeroes() {
  const g = $('#heroGrid'); g.innerHTML = '';
  for (const h of HEROES) {
    if (st.role !== 'All' && h.role !== st.role) continue;
    if (st.search && !h.name.toLowerCase().includes(st.search)) continue;
    const b = document.createElement('button');
    b.className = 'hero'; b.draggable = true; b.title = `Drag ${h.name} to the board`;
    b.innerHTML = `<img src="${h.img}" alt=""><b></b><small>${h.role}</small>`;
    b.querySelector('b').textContent = h.name;
    b.addEventListener('dragstart', e => { e.dataTransfer.setData('text/hero', h.id); e.dataTransfer.effectAllowed = 'copy'; });
    b.onclick = () => addCard(st.mode, h.id);
    g.append(b);
  }
  if (!g.children.length) g.innerHTML = '<p class="empty">No hero matches.</p>';
}

// ---------- start ----------
try { st.items = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { st.items = []; }
if (!Array.isArray(st.items)) st.items = [];
setTool('move'); renderHeroes(); commit();
