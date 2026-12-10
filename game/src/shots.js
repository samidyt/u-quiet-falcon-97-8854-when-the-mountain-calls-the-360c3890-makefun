// The screenshot scenes behind ?shot=start|encounter|return|end. Each one plays
// the real rules forward from a fresh world, steered by an autopilot that walks
// the real map with the real turn engine — so every frame is what a short game
// really looks like, and the same seed always gives the same frame.

import { EVENT_OVER, EVENT_WIN, createWorld, step, findPath, nearestEnemy, canStep } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

/** The gear this quest cannot be finished without, if the player lacks it. */
function neededGear(state) {
  if (state.questKey === 'relic' && !state.player.gear.has('rope')) return 'rope';
  if (state.questKey === 'curse' && !state.player.gear.has('charm')) return 'charm';
  if (state.questKey === 'beast' && !state.player.gear.has('blade')) return 'blade';
  return null;
}

/** Where the chest holding `kind` stands, or null once it is opened. */
function chestPosFor(state, kind) {
  for (const [pos, contents] of state.chests) {
    if (contents.includes(kind)) {
      const [x, y] = pos.split(',').map(Number);
      return { x, y };
    }
  }
  return null;
}

/** Where the autopilot is heading: the gear that opens the way, then the
 * quest goal (a Warm Cloak first when the goal is in the bitter cold), then home.
 * A chest within a few steps is always worth the detour: the pass rewards
 * those who open what they pass. */
function nextTarget(state) {
  const need = neededGear(state);
  if (need) {
    const pos = chestPosFor(state, need);
    if (pos) return pos;
  }
  const player = state.player;
  let nearChest = null;
  let nearDist = 5;
  for (const [pos] of state.chests) {
    const [x, y] = pos.split(',').map(Number);
    const d = Math.abs(x - player.x) + Math.abs(y - player.y);
    if (d < nearDist) {
      nearDist = d;
      nearChest = { x, y };
    }
  }
  if (nearChest) return nearChest;
  if (!state.questDone) {
    if (state.questKey === 'beast' && !state.player.gear.has('cloak')) {
      const pos = chestPosFor(state, 'cloak');
      if (pos) return pos;
    }
    return state.goal;
  }
  return state.gate;
}

/** A step away from the nearest enemy: the walkable neighbour farthest from every foe. */
function fleeStep(state) {
  const player = state.player;
  let best = null;
  let bestScore = -1;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = player.x + dx;
    const ny = player.y + dy;
    if (!canStep(state, nx, ny)) continue;
    let closest = Infinity;
    for (const enemy of state.enemies) {
      closest = Math.min(closest, Math.abs(enemy.x - nx) + Math.abs(enemy.y - ny));
    }
    if (closest > bestScore) {
      bestScore = closest;
      best = { type: 'move', dx, dy };
    }
  }
  return best || { type: 'wait' };
}

/**
 * The autopilot's next turn: heal while it is safe or urgent, fight what is
 * adjacent with the right stance (bold for wolves and imps, guard for trolls
 * and the Beast, and step back from them while hurt), and otherwise walk the
 * shortest path to its target, keeping off spike traps where it can.
 */
function chooseTurn(state, opts) {
  const player = state.player;
  const restless = opts && opts.restless;
  const near = nearestEnemy(state);
  if (player.hp <= 12 && player.rations > 0) return { type: 'use', kind: 'ration' };
  if (player.hp <= 8 && player.salves > 0) return { type: 'use', kind: 'salve' };
  if (near && near.dist === 1) {
    const foe = near.enemy;
    const adjacent = state.enemies.filter((e) => Math.abs(e.x - player.x) + Math.abs(e.y - player.y) === 1);
    if (foe.type === 'troll' || foe.type === 'beast') {
      // Never retreat unguarded: the guard is up before the step back.
      if (player.stance !== 'guard') return { type: 'stance', stance: 'guard' };
      if (player.hp < 8) {
        // Hurt and facing a heavy foe: step back only where there is a real
        // way out. Boxed in, the guard halves everything, so stand and fight:
        // fleeing into a wall is how climbers die without landing a blow.
        const escape = fleeStep(state);
        if (escape.type === 'move') return escape;
      }
    } else if (adjacent.length >= 2 && player.hp < 16) {
      // Surrounded: guard and let the pack break on you instead of trading blows.
      if (player.stance !== 'guard') return { type: 'stance', stance: 'guard' };
    } else if (foe.type === 'imp') {
      // Bold drops an imp in one hit; against a wolf it only costs you blood.
      if (player.stance !== 'bold') return { type: 'stance', stance: 'bold' };
    } else if (player.stance !== 'normal') {
      return { type: 'stance', stance: 'normal' };
    }
    return { type: 'move', dx: foe.x - player.x, dy: foe.y - player.y };
  }
  // Closing on a troll or the Beast unguarded is how climbers die: guard first.
  if (near && near.dist === 2 && (near.enemy.type === 'troll' || near.enemy.type === 'beast')) {
    if (player.stance !== 'guard') return { type: 'stance', stance: 'guard' };
  }
  // A restless climber walks home instead of sitting down to heal, unless hurt badly.
  if (player.hp < 20 && (!near || near.dist > 2) && (!restless || player.hp <= 8)) return { type: 'wait' };
  const target = nextTarget(state);
  const path = pathTo(state, target);
  if (path && path.length > 0) {
    return { type: 'move', dx: path[0][0] - player.x, dy: path[0][1] - player.y };
  }
  return { type: 'wait' };
}

/**
 * The way to `target`, in order of preference: a clean path that keeps off
 * spike traps; a clean path to a tile beside the target, for a goal that
 * cannot be stepped on (the Beast's den); a path that crosses traps; and a
 * path to a tile beside the target that crosses traps. The pass is a tree of
 * corridors, so one trap can block the clean road entirely — the autopilot
 * must be willing to pay the spikes rather than stand still.
 */
function pathTo(state, target) {
  const player = state.player;
  const tries = [
    [target.x, target.y, true],
    [target.x + 1, target.y, true],
    [target.x - 1, target.y, true],
    [target.x, target.y + 1, true],
    [target.x, target.y - 1, true],
    [target.x, target.y, false],
    [target.x + 1, target.y, false],
    [target.x - 1, target.y, false],
    [target.x, target.y + 1, false],
    [target.x, target.y - 1, false],
  ];
  for (const [tx, ty, clean] of tries) {
    const path = clean
      ? findPath(state, player.x, player.y, tx, ty, true, new Set(['^']))
      : findPath(state, player.x, player.y, tx, ty, true);
    if (path) return path;
  }
  return null;
}

/** The reckless way: always close with the nearest enemy, never rest, never eat. */
function autopilotStep(state) {
  const player = state.player;
  const near = nearestEnemy(state);
  if (!near) return { type: 'wait' };
  const foe = near.enemy;
  if (near.dist === 1) return { type: 'move', dx: foe.x - player.x, dy: foe.y - player.y };
  const path = findPath(state, player.x, player.y, foe.x, foe.y, true);
  if (path && path.length > 0) {
    return { type: 'move', dx: path[0][0] - player.x, dy: path[0][1] - player.y };
  }
  return { type: 'wait' };
}

/** Play the quest through with the careful autopilot, up to `maxTurns` turns.
 * With `stopAtQuestDone` it stops the moment the quest is done, so the caller
 * can stage the walk home through the changed pass. */
function playQuest(state, maxTurns, stopAtQuestDone) {
  let events = 0;
  for (let turn = 0; turn < maxTurns; turn += 1) {
    if (state.over) break;
    if (stopAtQuestDone && state.questDone) break;
    events |= step(state, chooseTurn(state));
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over a fresh mountain. encounter: mid-climb, a wolf close
 * enough that the choice panel shows. return: the quest done, the pass
 * changed, on the way home. end: a run played hard until it ends.
 */
export function stageShot(name, world) {
  if (name === 'encounter') {
    for (let turn = 0; turn < 400; turn += 1) {
      if (world.over) break;
      const near = nearestEnemy(world);
      if (near && near.dist <= 2 && world.turns > 5) {
        return { screen: SCREEN_PLAY };
      }
      step(world, chooseTurn(world));
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    playQuest(world, 900, true);
    if (!world.questDone) {
      // The rush fell short of the goal; keep at it with the same pilot.
      for (let turn = 0; turn < 600 && !world.questDone && !world.over; turn += 1) {
        step(world, chooseTurn(world));
      }
    }
    // Walk home through the changed pass, far enough that the rockfalls and
    // the new wolves are on screen with the player. Restless: walk, do not sit.
    for (let turn = 0; turn < 40 && !world.over; turn += 1) {
      step(world, chooseTurn(world, { restless: true }));
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // Play bold and careless: always close with the nearest enemy, never rest,
    // never eat - the mountain wins, as it should.
    world.player.stance = 'bold';
    for (let turn = 0; turn < 2000; turn += 1) {
      if (world.over) break;
      const near = nearestEnemy(world);
      if (!near) break;
      step(world, autopilotStep(world));
    }
    return { screen: world.won ? SCREEN_WIN : SCREEN_OVER };
  }
  return { screen: SCREEN_TITLE };
}

export { EVENT_OVER, EVENT_WIN, createWorld, chooseTurn, nextTarget };
