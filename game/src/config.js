// Every tuning number, name and colour in one place. The playfield is a fixed
// 1280x720 logical area drawn on a canvas; the map is a 52x44 tile grid on the
// left and the quest panel sits on the right, so no rule below depends on the
// window size.

export const VIEW = { width: 1280, height: 720, cell: 16, cols: 80, rows: 45 };
export const MAP = { width: 52, height: 44, originRow: 1 };
export const PANEL = { col: 53, width: 27 };

/** One keyboard press is one turn: the world never advances on its own. */
export const PLAYER = { hp: 20, damage: 2, boldDamage: 3, guardDamage: 1 };

export const ENEMY = {
  wolf: { glyph: 'w', name: 'Wolf', hp: 4, damage: 1, every: 1, extraStep: 3 },
  troll: { glyph: 'T', name: 'Rock Troll', hp: 10, damage: 3, every: 2, extraStep: 0 },
  imp: { glyph: 'i', name: 'Cave Imp', hp: 3, damage: 1, every: 1, extraStep: 0 },
  beast: { glyph: 'B', name: 'Mountain Beast', hp: 12, damage: 3, every: 1, extraStep: 0 },
};

export const GEAR = {
  torch: { glyph: 't', name: 'Torch', blurb: 'light: see 9 tiles' },
  cloak: { glyph: 'C', name: 'Warm Cloak', blurb: 'no cold in R8-9' },
  rope: { glyph: '=', name: 'Rope', blurb: 'cross the river' },
  blade: { glyph: '/', name: 'Iron Blade', blurb: 'wounds the Beast' },
  charm: { glyph: 'o', name: 'Ward Charm', blurb: 'stills the curse' },
  ration: { glyph: '%', name: 'Ration', blurb: 'Q: heal 5' },
  salve: { glyph: '+', name: 'Salve', blurb: 'E: heal 8' },
  relic: { glyph: '$', name: 'Sunken Relic', blurb: 'the quest, done' },
};

export const REGION_NAMES = [
  'Pine Gate', 'Wolf Hollow', 'Frozen Brook', 'Old Shrine', 'The Narrows',
  'Ember Caves', 'River Bend', 'The High Shelf', 'Summit of the Call',
];

/** Chest contents, by region: the pass is learnable, the seed shuffles the rest. */
export const CHESTS = {
  1: ['torch'],
  2: ['cloak'],
  3: ['rope', 'ration'],
  5: ['blade'],
  6: ['charm'],
  8: ['ration', 'salve'],
};

export const QUESTS = {
  relic: {
    name: 'Recover the Relic',
    goal: 'Take the Sunken Relic in Region 7',
    clue: 'The relic sleeps where the river bends - Region 7. A rope will carry you across the water.',
  },
  curse: {
    name: 'Break the Curse',
    goal: 'Break the curse at the Old Shrine, Region 4',
    clue: 'Only the ward-charm of the Ember Caves stills the curse - find it in Region 6, then kneel at the Shrine.',
  },
  beast: {
    name: 'Drive Out the Beast',
    goal: 'Slay the Mountain Beast in Region 9',
    clue: 'The beast dens at the Summit - Region 9. No dull edge will wound it; find the Iron Blade.',
  },
};

/** How close an enemy must be to notice you: beyond this it wanders, so the whole mountain never converges on one fight. */
export const AGGRO_RANGE = 8;
export const COLD_REGIONS = [8, 9];
export const COLD_EVERY_TURNS = 8;
export const SIGHT_NO_TORCH = 5;
export const SIGHT_TORCH = 9;
export const TRAP_DAMAGE_PLAYER = 2;
export const TRAP_DAMAGE_ENEMY = 3;
export const SHRINE_HEAL = 4;
export const WAIT_HEAL = 1;
export const RATION_HEAL = 5;
export const SALVE_HEAL = 8;

export const PALETTE = {
  backdrop: '#0d1117',
  wall: '#6b7686',
  wallDim: '#39424e',
  floor: '#98a2ae',
  floorDim: '#5d6f88',
  river: '#4fc3f7',
  trap: '#ff8c42',
  shrine: '#7ee081',
  rockfall: '#e5534b',
  player: '#ffd60a',
  wolf: '#e07a5f',
  troll: '#c0564f',
  imp: '#b388eb',
  beast: '#ff3b30',
  item: '#f2c94c',
  relic: '#ffe45e',
  gate: '#7ee081',
  panel: '#161c26',
  panelEdge: '#2a3342',
  text: '#eef1f5',
  muted: '#8b93a3',
  gold: '#f2c94c',
  red: '#ff6b5e',
  green: '#7ee081',
};

export const FONT = '"Courier New", Courier, monospace';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls.best';
