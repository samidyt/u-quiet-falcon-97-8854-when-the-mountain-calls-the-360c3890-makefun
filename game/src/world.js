// The mountain: nine connected regions, one quest, gear that gates danger, and
// a pass that changes behind you. One keyboard press is one turn; every rule
// here runs on that turn, and nothing else moves the world.

import {
  MAP, PLAYER, ENEMY, GEAR, REGION_NAMES, CHESTS, QUESTS,
  COLD_REGIONS, COLD_EVERY_TURNS, TRAP_DAMAGE_PLAYER, TRAP_DAMAGE_ENEMY,
  SHRINE_HEAL, WAIT_HEAL, RATION_HEAL, SALVE_HEAL, AGGRO_RANGE,
} from './config.js';
import { createRandom, int, pick, shuffle } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_PICKUP = 4;
export const EVENT_QUEST = 8;
export const EVENT_CHANGED = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;

const SECTOR_W = 17;
const SECTOR_H = 14;

/** Region number (1-9) of a tile, from its 3x3 sector. */
export function regionOf(x, y) {
  const col = Math.min(2, Math.floor(x / SECTOR_W));
  const row = Math.min(2, Math.floor(y / SECTOR_H));
  return row * 3 + col + 1;
}

function key(x, y) {
  return `${x},${y}`;
}

function inBounds(x, y) {
  return x >= 0 && x < MAP.width && y >= 0 && y < MAP.height;
}

/** Breadth-first path over walkable tiles; returns steps from start (exclusive) to goal (inclusive), or null.
 * `avoid` names tile glyphs the path must not cross (the autopilot keeps off
 * spike traps; the mountain's own creatures do not). */
export function findPath(state, sx, sy, tx, ty, forPlayer, avoid) {
  if (!inBounds(tx, ty) || !walkable(state, tx, ty, forPlayer)) return null;
  const prev = new Map();
  const queue = [[sx, sy]];
  prev.set(key(sx, sy), null);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (queue.length > 0) {
    const [cx, cy] = queue.shift();
    if (cx === tx && cy === ty) {
      const path = [];
      let cur = key(tx, ty);
      while (cur !== null && cur !== key(sx, sy)) {
        const [px, py] = cur.split(',').map(Number);
        path.unshift([px, py]);
        cur = prev.get(cur);
      }
      return path;
    }
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(nx, ny) || prev.has(key(nx, ny))) continue;
      if (!walkable(state, nx, ny, forPlayer)) continue;
      if (avoid && avoid.has(state.tiles[ny][nx])) continue;
      prev.set(key(nx, ny), key(cx, cy));
      queue.push([nx, ny]);
    }
  }
  return null;
}

function isFloorTile(ch) {
  return ch === '.' || ch === 'G' || ch === '&' || ch === 'S' || ch === '!' || ch === '^' || ch === '$';
}

function walkable(state, x, y, forPlayer) {
  if (!inBounds(x, y)) return false;
  const ch = state.tiles[y][x];
  if (ch === '~') return forPlayer && state.player.gear.has('rope');
  if (!isFloorTile(ch)) return false;
  if (forPlayer) return true;
  // Enemies never rest on the quest goal, a chest, a shrine or the gate.
  return ch === '.' || ch === '^';
}

function enemyAt(state, x, y) {
  return state.enemies.find((e) => e.x === x && e.y === y) || null;
}

/** Can the player step onto (x, y) right now: walkable, and no enemy on it. */
export function canStep(state, x, y) {
  return inBounds(x, y) && walkable(state, x, y, true) && !enemyAt(state, x, y);
}

function carveRoom(state, x0, y0, w, h) {
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) state.tiles[y][x] = '.';
  }
}

function carveCorridor(state, x0, y0, x1, y1, segment) {
  let x = x0;
  let y = y0;
  const carve = (cx, cy) => {
    if (state.tiles[cy][cx] === '#') {
      state.tiles[cy][cx] = '.';
      segment.tiles.push({ x: cx, y: cy });
    }
  };
  while (x !== x1) {
    carve(x, y);
    x += x1 > x ? 1 : -1;
  }
  while (y !== y1) {
    carve(x, y);
    y += y1 > y ? 1 : -1;
  }
  carve(x1, y1);
}

function randomFloorInRoom(state, random, region) {
  const room = state.rooms[region - 1];
  for (let tries = 0; tries < 40; tries += 1) {
    const x = int(random, room.x, room.x + room.w - 1);
    const y = int(random, room.y, room.y + room.h - 1);
    if (state.tiles[y][x] !== '.') continue;
    if (enemyAt(state, x, y)) continue;
    if (state.player && state.player.x === x && state.player.y === y) continue;
    return { x, y };
  }
  return { x: room.cx, y: room.cy };
}

function spawnEnemy(state, random, region, type) {
  const pos = randomFloorInRoom(state, random, region);
  const def = ENEMY[type];
  state.enemies.push({ x: pos.x, y: pos.y, type, hp: def.hp, cool: 0 });
}

/** Build a fresh mountain for `seed`. Quest is seed % 3: relic, curse, beast. */
export function createWorld(seed) {
  const random = createRandom(seed);
  const questKeys = ['relic', 'curse', 'beast'];
  const questKey = questKeys[seed % 3];
  const quest = QUESTS[questKey];
  const tiles = [];
  for (let y = 0; y < MAP.height; y += 1) tiles.push(new Array(MAP.width).fill('#'));

  const state = {
    seed,
    questKey,
    quest,
    tiles,
    rooms: [],
    segments: [],
    enemies: [],
    items: [],
    chests: new Map(),
    rockfalls: new Set(),
    riverTiles: [],
    player: null,
    gate: null,
    goal: null,
    turns: 0,
    kills: 0,
    regionsVisited: new Set([1]),
    questDone: false,
    changed: false,
    over: false,
    won: false,
    cause: '',
    log: [],
    random,
    coldTick: 0,
  };

  // Nine rooms, one per sector, then corridors chaining 1..9 plus a 3->6 loop.
  for (let region = 1; region <= 9; region += 1) {
    const col = (region - 1) % 3;
    const row = Math.floor((region - 1) / 3);
    const sx = col * SECTOR_W;
    const sy = row * SECTOR_H;
    const w = int(random, 8, 13);
    const h = int(random, 6, 10);
    const x = sx + int(random, 1, Math.max(1, SECTOR_W - w - 1));
    const y = sy + int(random, 1, Math.max(1, SECTOR_H - h - 1));
    carveRoom(state, x, y, w, h);
    state.rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
  }
  const links = [[1, 2], [2, 3], [3, 6], [6, 5], [5, 4], [4, 7], [7, 8], [8, 9], [3, 6]];
  for (const [a, b] of links) {
    const segment = { from: a, to: b, tiles: [] };
    const ra = state.rooms[a - 1];
    const rb = state.rooms[b - 1];
    carveCorridor(state, ra.cx, ra.cy, rb.cx, rb.cy, segment);
    state.segments.push(segment);
  }

  // The player starts at the Pine Gate, region 1.
  const start = state.rooms[0];
  state.player = {
    x: start.cx, y: start.cy, hp: PLAYER.hp, stance: 'normal',
    gear: new Set(), rations: 0, salves: 0,
  };
  state.gate = { x: start.cx, y: start.cy };
  state.tiles[start.cy][start.cx] = 'G';

  // Chests: fixed contents per region, so the pass can be learned.
  for (const [regionText, contents] of Object.entries(CHESTS)) {
    const region = Number(regionText);
    const pos = randomFloorInRoom(state, random, region);
    state.tiles[pos.y][pos.x] = '!';
    state.chests.set(key(pos.x, pos.y), contents.slice());
  }

  // Small shrines heal once; spike traps punish a careless chase.
  for (const region of [3, 7]) {
    const pos = randomFloorInRoom(state, random, region);
    state.tiles[pos.y][pos.x] = '&';
  }
  const corridorTiles = state.segments.flatMap((s) => s.tiles);
  for (const tile of shuffle(random, corridorTiles).slice(0, 6)) {
    state.tiles[tile.y][tile.x] = '^';
  }

  // The quest's goal, and the river that guards the relic.
  if (questKey === 'relic') {
    const pos = randomFloorInRoom(state, random, 7);
    state.tiles[pos.y][pos.x] = '$';
    state.goal = { x: pos.x, y: pos.y, kind: 'relic' };
    const seg = state.segments.find((s) => (s.from === 6 && s.to === 7) || (s.from === 7 && s.to === 6))
      || state.segments.find((s) => s.from === 4 && s.to === 7);
    if (seg && seg.tiles.length >= 3) {
      const mid = Math.floor(seg.tiles.length / 2);
      for (let i = -1; i <= 1; i += 1) {
        const t = seg.tiles[mid + i];
        if (t && state.tiles[t.y][t.x] === '.') {
          state.tiles[t.y][t.x] = '~';
          state.riverTiles.push(t);
        }
      }
    }
  } else if (questKey === 'curse') {
    const room = state.rooms[3];
    state.tiles[room.cy][room.cx] = 'S';
    state.goal = { x: room.cx, y: room.cy, kind: 'shrine' };
  } else {
    const room = state.rooms[8];
    state.tiles[room.cy][room.cx] = 'B';
    state.goal = { x: room.cx, y: room.cy, kind: 'beast' };
    state.enemies.push({ x: room.cx, y: room.cy, type: 'beast', hp: ENEMY.beast.hp, cool: 0 });
  }

  // The pass's inhabitants.
  const spawnPlan = [
    [1, 'wolf'], [2, 'wolf'], [2, 'wolf'], [3, 'wolf'], [3, 'imp'],
    [4, 'imp'], [4, 'imp'], [5, 'troll'], [5, 'wolf'], [6, 'troll'],
    [6, 'imp'], [7, 'wolf'], [7, 'wolf'], [7, 'imp'], [8, 'troll'],
    [8, 'imp'], [8, 'imp'],
  ];
  for (const [region, type] of spawnPlan) spawnEnemy(state, random, region, type);
  if (questKey !== 'beast') {
    spawnEnemy(state, random, 9, 'troll');
    spawnEnemy(state, random, 9, 'wolf');
    for (const region of [9, 9]) {
      const pos = randomFloorInRoom(state, random, region);
      state.items.push({ x: pos.x, y: pos.y, kind: 'ration' });
    }
  }

  log(state, `Seed ${seed}. Quest: ${quest.name}.`);
  log(state, `Clue: ${quest.clue}`);
  return state;
}

export function log(state, message) {
  state.log.push(message);
  if (state.log.length > 5) state.log.shift();
}

function playerDamage(state) {
  const stance = state.player.stance;
  if (stance === 'bold') return PLAYER.boldDamage;
  if (stance === 'guard') return PLAYER.guardDamage;
  return PLAYER.damage;
}

function hurtPlayer(state, amount, cause) {
  state.player.hp -= amount;
  state.player.lastHurtBy = cause;
  if (state.player.hp <= 0) {
    state.player.hp = 0;
    state.over = true;
    state.cause = cause;
    log(state, `You died - ${cause}.`);
  }
}

function killEnemy(state, enemy, how) {
  state.enemies.splice(state.enemies.indexOf(enemy), 1);
  state.kills += 1;
  log(state, `You slew the ${ENEMY[enemy.type].name}${how ? ` ${how}` : ''}. (${state.kills} slain)`);
}

function attackEnemy(state, enemy) {
  const def = ENEMY[enemy.type];
  if (enemy.type === 'beast' && !state.player.gear.has('blade')) {
    log(state, 'Your edge glances off the Beast - you need the Iron Blade.');
    return EVENT_HIT;
  }
  let damage = playerDamage(state);
  enemy.hp -= damage;
  log(state, `You strike the ${def.name} for ${damage}.`);
  if (enemy.hp <= 0) {
    killEnemy(state, enemy, '');
    if (enemy.type === 'beast' && state.questKey === 'beast') {
      state.questDone = true;
      log(state, 'The Mountain Beast is driven out. The mountain groans - the way back will not be the way up.');
      return EVENT_KILL | EVENT_QUEST;
    }
    return EVENT_KILL;
  }
  return EVENT_HIT;
}

function openChest(state, x, y) {
  const contents = state.chests.get(key(x, y)) || [];
  state.chests.delete(key(x, y));
  state.tiles[y][x] = '.';
  let events = EVENT_PICKUP;
  for (const kind of contents) {
    if (kind === 'ration') {
      state.player.rations += 1;
      log(state, 'Found a Ration. (Q to eat, +5 HP)');
    } else if (kind === 'salve') {
      state.player.salves += 1;
      log(state, 'Found a Salve. (E to drink, +8 HP)');
    } else {
      state.player.gear.add(kind);
      log(state, `Found the ${GEAR[kind].name} — ${GEAR[kind].blurb}.`);
    }
  }
  return events;
}

function stepOnTile(state, x, y) {
  const ch = state.tiles[y][x];
  let events = 0;
  if (ch === '!') events |= openChest(state, x, y);
  else if (ch === '&') {
    state.tiles[y][x] = '.';
    state.player.hp = Math.min(PLAYER.hp, state.player.hp + SHRINE_HEAL);
    log(state, `A small shrine warms you. (+${SHRINE_HEAL} HP)`);
  } else if (ch === '^') {
    hurtPlayer(state, TRAP_DAMAGE_PLAYER, 'a spike trap');
    if (!state.over) log(state, `Spikes! (-${TRAP_DAMAGE_PLAYER} HP)`);
    events |= EVENT_HIT;
  } else if (ch === '$' && state.questKey === 'relic') {
    state.tiles[y][x] = '.';
    state.player.gear.add('relic');
    state.questDone = true;
    log(state, 'You lift the Sunken Relic. The mountain groans - the way back will not be the way up.');
    events |= EVENT_QUEST;
  } else if (ch === 'S' && state.questKey === 'curse') {
    if (state.player.gear.has('charm')) {
      state.tiles[y][x] = '.';
      state.questDone = true;
      log(state, 'The ward-charm flares. The curse breaks like ice - the pass shudders behind you.');
      events |= EVENT_QUEST;
    } else {
      hurtPlayer(state, 4, 'the curse-shrine');
      if (!state.over) log(state, 'The shrine burns you - you need the ward-charm from Region 6.');
      events |= EVENT_HIT;
    }
  } else if (ch === 'G' && state.questDone && !state.over) {
    state.over = true;
    state.won = true;
    log(state, 'You came down the mountain. The Pine Gate closes behind you.');
    events |= EVENT_WIN;
  }
  const ground = state.items.find((it) => it.x === x && it.y === y);
  if (ground) {
    state.items.splice(state.items.indexOf(ground), 1);
    if (ground.kind === 'ration') {
      state.player.rations += 1;
      log(state, 'Picked up a Ration. (Q to eat, +5 HP)');
    } else if (ground.kind === 'salve') {
      state.player.salves += 1;
      log(state, 'Picked up a Salve. (E to drink, +8 HP)');
    }
    events |= EVENT_PICKUP;
  }
  return events;
}

/**
 * The pass changes behind you: a shortcut cracks open, rockfalls block the
 * old trail, and fresh wolves den where you stand. The corridor graph is a
 * tree with one doubled link, so a blocked corridor must never be a bridge:
 * the shortcut (Ember Caves to River Bend) is carved first, and only then do
 * two tiles of the 4->7 corridor fall — River Bend stays reachable through
 * the shortcut, and the way home stays open.
 */
function changePass(state) {
  if (state.changed) return;
  state.changed = true;
  const r6 = state.rooms[5];
  const r7 = state.rooms[6];
  const segment = { from: 6, to: 7, tiles: [] };
  // Carve from River Bend toward the Ember Caves, not the other way: the
  // corridor runs east along the foot of the mountain and then north, so it
  // never merges into the old 4->7 trail it replaces — a shortcut that shares
  // the blocked corridor's own stones is no way out at all.
  carveCorridor(state, r7.cx, r7.cy, r6.cx, r6.cy, segment);
  state.segments.push(segment);
  const shortcutTiles = new Set(segment.tiles.map((t) => key(t.x, t.y)));
  const oldTrail = state.segments.find((s) => s.from === 4 && s.to === 7);
  if (oldTrail) {
    // Two neighbouring tiles of the old trail fall, even if a trap sits there:
    // the fall buries it. A river tile or the shortcut itself is left alone.
    const candidates = oldTrail.tiles.filter((t) =>
      (state.tiles[t.y][t.x] === '.' || state.tiles[t.y][t.x] === '^')
      && !shortcutTiles.has(key(t.x, t.y)));
    const mid = Math.floor(candidates.length / 2);
    for (const t of candidates.slice(mid, mid + 2)) {
      state.tiles[t.y][t.x] = '#';
      state.rockfalls.add(key(t.x, t.y));
    }
  }
  // Fresh wolves den where you stand: the changed pass hunts you at once.
  const here = regionOf(state.player.x, state.player.y);
  for (let i = 0; i < 3; i += 1) {
    spawnEnemy(state, state.random, here, 'wolf');
  }
  log(state, 'THE PASS HAS CHANGED - rockfalls block the old trail, and new wolves den in the dark.');
}

/** Move one enemy one step; returns true when it attacked the player. */
function enemyAct(state, enemy) {
  const def = ENEMY[enemy.type];
  const player = state.player;
  const dist = Math.abs(enemy.x - player.x) + Math.abs(enemy.y - player.y);
  if (dist === 1) {
    let damage = def.damage;
    if (player.stance === 'bold') damage += 1;
    if (player.stance === 'guard') damage = Math.floor(damage / 2);
    if (damage > 0) {
      hurtPlayer(state, damage, `the ${def.name}`);
      log(state, `The ${def.name} hits you for ${damage}.`);
    } else {
      log(state, `The ${def.name} strikes — your guard turns it aside.`);
    }
    return true;
  }
  let step = null;
  if (dist > AGGRO_RANGE) {
    // Beyond its notice: it wanders instead of hunting you across the mountain.
    if (state.random() < 0.5) {
      const dirs = shuffle(state.random, [[1, 0], [-1, 0], [0, 1], [0, -1]]);
      for (const [dx, dy] of dirs) {
        const nx = enemy.x + dx;
        const ny = enemy.y + dy;
        if (walkable(state, nx, ny, false) && !enemyAt(state, nx, ny)
          && !(player.x === nx && player.y === ny)) {
          step = [nx, ny];
          break;
        }
      }
    }
  } else if (enemy.type === 'imp' && state.random() < 0.5) {
    const dirs = shuffle(state.random, [[1, 0], [-1, 0], [0, 1], [0, -1]]);
    for (const [dx, dy] of dirs) {
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (walkable(state, nx, ny, false) && !enemyAt(state, nx, ny)
        && !(player.x === nx && player.y === ny)) {
        step = [nx, ny];
        break;
      }
    }
  } else {
    let path = findPath(state, enemy.x, enemy.y, player.x, player.y, false);
    if (!path) {
      // The player's own tile is not walkable for enemies (gate, chest...):
      // close on a tile beside the player instead.
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        path = findPath(state, enemy.x, enemy.y, player.x + dx, player.y + dy, false);
        if (path) break;
      }
    }
    if (path && path.length > 0) step = path[0];
  }
  if (step) {
    enemy.x = step[0];
    enemy.y = step[1];
    if (state.tiles[enemy.y][enemy.x] === '^') {
      enemy.hp -= TRAP_DAMAGE_ENEMY;
      log(state, `The ${def.name} stumbles onto spikes (-${TRAP_DAMAGE_ENEMY}).`);
      if (enemy.hp <= 0) killEnemy(state, enemy, 'on the spikes');
    }
  }
  return false;
}

function enemiesAct(state) {
  for (const enemy of state.enemies.slice()) {
    if (state.over) break;
    if (!state.enemies.includes(enemy)) continue;
    const def = ENEMY[enemy.type];
    enemy.cool += 1;
    if (enemy.cool < def.every) continue;
    enemy.cool = 0;
    enemyAct(state, enemy);
    if (state.over) break;
    // A wolf at full sprint sometimes takes a second step.
    if (enemy.type === 'wolf' && state.enemies.includes(enemy)
      && state.turns % def.extraStep === 0 && !state.over) {
      enemyAct(state, enemy);
    }
  }
}

function endTurn(state) {
  state.turns += 1;
  const region = regionOf(state.player.x, state.player.y);
  state.regionsVisited.add(region);
  if (COLD_REGIONS.includes(region) && !state.player.gear.has('cloak')) {
    state.coldTick += 1;
    if (state.coldTick >= COLD_EVERY_TURNS) {
      state.coldTick = 0;
      hurtPlayer(state, 1, 'the bitter cold');
      if (!state.over) log(state, 'The bitter cold bites you. (-1 HP - a Warm Cloak would stop it)');
    }
  }
  if (!state.over) enemiesAct(state);
  if (state.questDone && !state.changed && !state.over) {
    changePass(state);
    return EVENT_CHANGED;
  }
  return 0;
}

/**
 * One keyboard turn. `action` is {type:'move',dx,dy} | {type:'wait'} |
 * {type:'stance',stance} | {type:'use',kind} — stance changes are free, the
 * rest cost a turn and let the mountain answer.
 */
export function step(state, action) {
  if (state.over) return 0;
  const player = state.player;
  if (action.type === 'stance') {
    const names = { normal: 'Normal', bold: 'Bold', guard: 'Guard' };
    if (player.stance !== action.stance) {
      player.stance = action.stance;
      log(state, `Stance: ${names[action.stance]}${action.stance === 'bold' ? ' (+1 damage, +1 taken)' : action.stance === 'guard' ? ' (half damage taken, half dealt)' : ' (balanced)'}.`);
    }
    return 0;
  }
  let events = 0;
  if (action.type === 'wait') {
    player.hp = Math.min(PLAYER.hp, player.hp + WAIT_HEAL);
    log(state, 'You catch your breath. (+1 HP)');
  } else if (action.type === 'use') {
    if (action.kind === 'ration' && player.rations > 0) {
      player.rations -= 1;
      player.hp = Math.min(PLAYER.hp, player.hp + RATION_HEAL);
      log(state, `You eat a ration. (+${RATION_HEAL} HP)`);
    } else if (action.kind === 'salve' && player.salves > 0) {
      player.salves -= 1;
      player.hp = Math.min(PLAYER.hp, player.hp + SALVE_HEAL);
      log(state, `You drink the salve. (+${SALVE_HEAL} HP)`);
    } else {
      log(state, 'You have none to use.');
      return 0;
    }
  } else if (action.type === 'move') {
    const nx = player.x + action.dx;
    const ny = player.y + action.dy;
    if (!inBounds(nx, ny)) return 0;
    const foe = enemyAt(state, nx, ny);
    if (foe) {
      events |= attackEnemy(state, foe);
    } else if (walkable(state, nx, ny, true)) {
      player.x = nx;
      player.y = ny;
      events |= stepOnTile(state, nx, ny);
    } else if (state.tiles[ny][nx] === '~') {
      log(state, 'The river is too deep to wade — you need a Rope.');
      return 0;
    } else {
      return 0;
    }
  }
  events |= endTurn(state);
  if (state.over && !state.won) events |= EVENT_OVER;
  return events;
}

/** The nearest living enemy to the player, or null. */
export function nearestEnemy(state) {
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    const d = Math.abs(enemy.x - state.player.x) + Math.abs(enemy.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = enemy;
    }
  }
  return best ? { enemy: best, dist: bestDist } : null;
}

/** A one-line summary of the run, for the end screen. */
export function runReport(state) {
  return {
    seed: state.seed,
    quest: state.quest.name,
    questDone: state.questDone,
    regions: state.regionsVisited.size,
    turns: state.turns,
    kills: state.kills,
    gear: [...state.player.gear].map((g) => GEAR[g] ? GEAR[g].name : g),
  };
}
