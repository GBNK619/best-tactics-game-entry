// Saltcinder Tactics — static game data: terrain, 5 heroes, 9 foe types, 4 missions, upgrades.
// Classic script (no modules) so the game runs from file:// with no network.
(function () {
  'use strict';

  var TERRAIN = {
    '.': { key: 'plain',  name: 'Salt Flat',   cost: 1, cover: 0, glyph: '',  fill: '#2b3442', edge: '#39445a' },
    'F': { key: 'forest', name: 'Ashwood',     cost: 2, cover: 2, glyph: '♣', fill: '#1e3a34', edge: '#2c574c' },
    'R': { key: 'ruins',  name: 'Ruins',       cost: 2, cover: 2, glyph: '▦', fill: '#3d3648', edge: '#5a4f6e' },
    'H': { key: 'high',   name: 'High Ground', cost: 1, cover: 0, glyph: '▲', fill: '#4a3f2a', edge: '#7a6535' },
    'W': { key: 'water',  name: 'Brine Pool',  cost: 99, cover: 0, glyph: '≈', fill: '#17384d', edge: '#25607f' },
    'E': { key: 'ember',  name: 'Ember Vent',  cost: 1, cover: 0, glyph: '♨', fill: '#4d2417', edge: '#8a3d1c' },
    'B': { key: 'beacon', name: 'Beacon',      cost: 1, cover: 1, glyph: '✺', fill: '#14532d', edge: '#2f9e5f' }
  };

  // The 5 heroes. range is [min, max] in Manhattan tiles.
  var HEROES = [
    { type: 'blade',  name: 'Mara Voss',  role: 'Blade',       glyph: '⚔', color: '#2dd4bf',
      hp: 32, move: 4, range: [1, 1], dmg: 9, init: 7,
      special: 'Cleave: foes beside her target take 3 splash damage.' },
    { type: 'archer', name: 'Ilya Quill', role: 'Archer',      glyph: '➶', color: '#7dd3fc',
      hp: 22, move: 4, range: [2, 3], dmg: 8, init: 9,
      special: 'Longshot: high ground grants +1 range and +2 damage.' },
    { type: 'mage',   name: 'Sable Rook', role: 'Cinder Mage', glyph: '✦', color: '#f0abfc',
      hp: 20, move: 3, range: [2, 3], dmg: 7, init: 6, splash: true,
      special: 'Cinder Nova: hits the target tile and its 4 neighbours.' },
    { type: 'medic',  name: 'Ana Pell',   role: 'Field Medic', glyph: '✚', color: '#86efac',
      hp: 24, move: 4, range: [1, 1], dmg: 4, init: 8, heal: 9, healRange: 2,
      special: 'Field Dressing: heal an ally within 2 tiles for 9 HP.' },
    { type: 'scout',  name: 'Fen Lark',   role: 'Scout',       glyph: '➤', color: '#fde68a',
      hp: 24, move: 6, range: [1, 2], dmg: 6, init: 11,
      special: 'Dash: once per turn, gain +1 action point for free.' }
  ];

  // The 9 foe types.
  var FOES = {
    husk:    { type: 'husk',    name: 'Husk',    glyph: '☠', color: '#fb923c', hp: 14, move: 3, range: [1, 1], dmg: 5, init: 4,
               note: 'Shambling salt-corpse. Slow, numerous.' },
    spitter: { type: 'spitter', name: 'Spitter', glyph: '◉', color: '#a3e635', hp: 12, move: 3, range: [2, 3], dmg: 5, init: 6,
               note: 'Lobs brine from range and keeps its distance.' },
    brute:   { type: 'brute',   name: 'Brute',   glyph: '⬢', color: '#f87171', hp: 26, move: 3, range: [1, 1], dmg: 8, init: 3,
               note: 'A wall of cinder muscle with a heavy swing.' },
    wraith:  { type: 'wraith',  name: 'Wraith',  glyph: '◐', color: '#c4b5fd', hp: 13, move: 5, range: [1, 1], dmg: 7, init: 10,
               note: 'Fast and cruel; hunts the wounded.' },
    lancer:  { type: 'lancer',  name: 'Lancer',  glyph: '†', color: '#fda4af', hp: 16, move: 5, range: [1, 2], dmg: 6, init: 8,
               note: 'Long spear, longer stride. Strikes from 2 tiles.' },
    hexer:   { type: 'hexer',   name: 'Hexer',   glyph: '✧', color: '#e879f9', hp: 12, move: 3, range: [2, 3], dmg: 7, init: 7,
               note: 'Cinder-hexes from the back line. Fragile, dangerous.' },
    bulwark: { type: 'bulwark', name: 'Bulwark', glyph: '⛨', color: '#fbbf24', hp: 30, move: 2, range: [1, 1], dmg: 6, init: 2,
               note: 'Tower shield of fused salt. Very hard to shift.' },
    stinger: { type: 'stinger', name: 'Stinger', glyph: '✕', color: '#facc15', hp: 11, move: 6, range: [1, 1], dmg: 6, init: 12,
               note: 'Glass-fast skirmisher. First to strike, first to fall.' },
    captain: { type: 'captain', name: 'Captain Vey', glyph: '♛', color: '#ef4444', hp: 40, move: 4, range: [1, 2], dmg: 9, init: 9,
               note: 'The Cinder Captain. Kill him and his guard to end it.' }
  };

  // 4 missions, 11x7 grids. Map chars index into TERRAIN.
  var MISSIONS = [
    {
      name: 'Salt Shore Landing', kind: 'rout',
      objective: 'Rout the shore party — defeat every foe.',
      intro: 'The cinder fleet has beached. Clear the salt shore.',
      map: [
        '..F....F...',
        '.F..RR...H.',
        '..W..F..F..',
        '.H.W....E..',
        '..W..RR....',
        '.F....F..H.',
        '....E....F.'
      ],
      heroes: [[0, 1], [0, 3], [1, 5], [0, 5], [1, 0]],
      foes: [
        ['husk', 8, 1], ['husk', 9, 3], ['spitter', 10, 2],
        ['stinger', 8, 5], ['husk', 9, 6], ['spitter', 10, 5]
      ]
    },
    {
      name: 'Seize the Beacon', kind: 'seize',
      objective: 'Stand a hero on the Beacon ✺ at end of turn, twice (charge 2).',
      intro: 'Light the beacon and hold it while the fleet watches.',
      map: [
        '.F...H...F.',
        '..RR...RR..',
        '.H..W.W..H.',
        '...F.B.F...',
        '.H..W.W..H.',
        '..RR.E.RR..',
        '.F...H...F.'
      ],
      heroes: [[0, 1], [0, 3], [1, 5], [0, 5], [1, 0]],
      foes: [
        ['lancer', 8, 1], ['hexer', 10, 2], ['bulwark', 8, 3],
        ['husk', 9, 5], ['lancer', 8, 6], ['hexer', 10, 4], ['husk', 9, 0]
      ]
    },
    {
      name: 'Three Waves at Dusk', kind: 'survive',
      objective: 'Survive 3 waves — reinforcements land on turns 2 and 3.',
      intro: 'Hold the causeway until dark. They will keep coming.',
      map: [
        '..F..E..F..',
        '.RR..W..RR.',
        '..H.....H..',
        '.F..RRR..F.',
        '....E.E....',
        '.H..W.W..H.',
        '..F.....F..'
      ],
      heroes: [[1, 1], [0, 3], [1, 5], [0, 5], [2, 3]],
      foes: [
        ['wraith', 9, 1], ['brute', 9, 3], ['spitter', 10, 5], ['stinger', 8, 6]
      ],
      waves: [
        [['stinger', 10, 0], ['hexer', 10, 3], ['husk', 9, 6]],
        [['wraith', 10, 2], ['brute', 10, 4], ['spitter', 9, 0], ['stinger', 10, 6]]
      ]
    },
    {
      name: 'The Cinder Captain', kind: 'boss',
      objective: 'Defeat Captain Vey ♛ and every guard around him.',
      intro: 'Vey waits on the high salt. End the landing here.',
      map: [
        '.F..H.H..F.',
        '..RR...RR..',
        '.H.W...W.H.',
        '...F.E.F...',
        '.H.W...W.H.',
        '..RR...RR..',
        '.F..H.H..F.'
      ],
      heroes: [[0, 1], [0, 3], [1, 5], [0, 5], [1, 0]],
      foes: [
        ['captain', 9, 3], ['bulwark', 8, 2], ['brute', 8, 4],
        ['lancer', 9, 1], ['wraith', 9, 5], ['hexer', 10, 3]
      ]
    }
  ];

  var UPGRADES = [
    { id: 'hp',    title: '+2 Max HP — whole squad', text: 'Every hero gains +2 max HP and heals 2 now.' },
    { id: 'dmg',   title: '+1 Damage — whole squad', text: 'Every hero weapon hits for +1 damage.' },
    { id: 'move',  title: '+1 Move — Fen & Mara',   text: 'Scout and Blade move 1 tile further each action.' },
    { id: 'heal',  title: '+3 Healing — Ana Pell',  text: 'Field Dressing restores 3 more HP.' },
    { id: 'hit',   title: '+5% Hit — whole squad',  text: 'Every hero attack is 5% more likely to land.' },
    { id: 'armor', title: 'Saltweave — take −1',    text: 'Heroes take 1 less damage from every foe hit.' }
  ];

  window.SALT_DATA = {
    COLS: 11, ROWS: 7, TILE: 74,
    TERRAIN: TERRAIN, HEROES: HEROES, FOES: FOES,
    MISSIONS: MISSIONS, UPGRADES: UPGRADES
  };
})();
