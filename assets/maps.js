// Top-down map captures from github.com/PLivdan/rivals-board (no licence there: personal use only).
const L = (id, ...names) => names.map(n => ({ name: n, file: `assets/maps/${id}-${n.toLowerCase().replace(/ /g, '-')}.webp` }));
window.MAPS = [
  { id: 'lower-manhattan', name: 'Lower Manhattan', mode: 'Convergence', layers: L('lower-manhattan', 'Overview') },
  { id: 'central-park', name: 'Central Park', mode: 'Convergence', layers: L('central-park', 'Overview') },
  { id: 'heart-of-heaven', name: 'Heart of Heaven', mode: 'Convergence', layers: L('heart-of-heaven', 'Overview') },
  { id: 'symbiotic-surface', name: 'Symbiotic Surface', mode: 'Convergence', layers: L('symbiotic-surface', 'Overview') },
  { id: 'hall-of-djalia', name: 'Hall of Djalia', mode: 'Convergence', layers: L('hall-of-djalia', 'Overview') },
  { id: 'shin-shibuya', name: 'Shin-Shibuya', mode: 'Convergence', layers: L('shin-shibuya', 'Overview') },
  { id: 'midtown', name: 'Midtown', mode: 'Convoy', layers: L('midtown', 'Overview') },
  { id: 'yggdrasill-path', name: 'Yggdrasill Path', mode: 'Convoy', layers: L('yggdrasill-path', 'Overview') },
  { id: 'spider-islands', name: 'Spider-Islands', mode: 'Convoy', layers: L('spider-islands', 'Overview', 'Interiors') },
  { id: 'museum-of-contemplation', name: 'Museum of Contemplation', mode: 'Convoy', layers: L('museum-of-contemplation', 'Overview') },
  { id: 'arakko', name: 'Arakko', mode: 'Convoy', layers: L('arakko', 'Overview') },
  { id: 'thebes', name: 'Thebes', mode: 'Convoy', layers: L('thebes', 'Overview') },
  { id: 'royal-palace', name: 'Royal Palace', mode: 'Domination', layers: L('royal-palace', 'Point A', 'Point B', 'Point C') },
  { id: 'hells-heaven', name: "Hell's Heaven", mode: 'Domination', layers: L('hells-heaven', 'Point A', 'Point B', 'Point C') },
  { id: 'birnin-tchalla', name: "Birnin T'Challa", mode: 'Domination', layers: L('birnin-tchalla', 'Point A', 'Point B', 'Point C') },
  { id: 'krakoa', name: 'Krakoa', mode: 'Domination', layers: L('krakoa', 'Point A', 'Point B', 'Point C') },
  { id: 'celestial-husk', name: 'Celestial Husk', mode: 'Domination', layers: L('celestial-husk', 'Point A', 'Point B', 'Point C') },
];
