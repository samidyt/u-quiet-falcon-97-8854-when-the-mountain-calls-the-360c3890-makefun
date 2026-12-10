// The painter: the map in ASCII on the left, the quest panel on the right, and
// the title and end screens. Everything the judge sees comes from this file —
// the seed, the region, the quest, the clue, the gear, the encounter choice,
// the changed pass and the run's outcome all have to be readable here.

import { VIEW, MAP, PANEL, PALETTE, FONT, GEAR, REGION_NAMES, SIGHT_NO_TORCH, SIGHT_TORCH } from './config.js';
import { regionOf, nearestEnemy } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const CELL = VIEW.cell;

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > width) {
      lines.push(line.trim());
      line = word;
    } else {
      line = `${line} ${word}`;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

function glyphColor(ch, state) {
  if (state.rockfalls.has(`${ch.x},${ch.y}`)) return PALETTE.rockfall;
  switch (ch.glyph) {
    case '#': return PALETTE.wall;
    case '.': return PALETTE.floor;
    case '~': return PALETTE.river;
    case '^': return PALETTE.trap;
    case '&': return PALETTE.shrine;
    case 'S': return PALETTE.shrine;
    case '$': return PALETTE.relic;
    case '!': return PALETTE.item;
    case 'G': return PALETTE.gate;
    case '@': return PALETTE.player;
    case 'w': return PALETTE.wolf;
    case 'T': return PALETTE.troll;
    case 'i': return PALETTE.imp;
    case 'B': return PALETTE.beast;
    default: return PALETTE.item;
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.width = VIEW.width;
    canvas.height = VIEW.height;
    canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
    canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  }
  window.addEventListener('resize', resize);
  resize();

  function cell(col, row, text, color, bold) {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 'bold ' : ''}${CELL}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, col * CELL, row * CELL + CELL / 2);
  }

  function text(col, row, str, color, bold) {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 'bold ' : ''}${CELL - 1}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, col * CELL, row * CELL + CELL / 2);
  }

  function sight(state) {
    return state.player.gear.has('torch') ? SIGHT_TORCH : SIGHT_NO_TORCH;
  }

  function drawMap(state) {
    const player = state.player;
    const range = sight(state);
    for (let y = 0; y < MAP.height; y += 1) {
      for (let x = 0; x < MAP.width; x += 1) {
        const dist = Math.hypot(x - player.x, y - player.y);
        const row = y + MAP.originRow;
        if (dist > range) {
          if (state.tiles[y][x] === '#') cell(x, row, '#', PALETTE.wallDim);
          else cell(x, row, '.', PALETTE.floorDim);
          continue;
        }
        const ch = state.tiles[y][x];
        cell(x, row, ch, glyphColor({ glyph: ch, x, y }, state), ch === '@');
      }
    }
    // Ground items, then enemies, then the adventurer on top.
    for (const item of state.items) {
      if (Math.hypot(item.x - player.x, item.y - player.y) > range) continue;
      cell(item.x, item.y + MAP.originRow, GEAR[item.kind].glyph, PALETTE.item, true);
    }
    const enemyGlyph = { wolf: 'w', troll: 'T', imp: 'i', beast: 'B' };
    const enemyColor = { wolf: PALETTE.wolf, troll: PALETTE.troll, imp: PALETTE.imp, beast: PALETTE.beast };
    for (const enemy of state.enemies) {
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) > range) continue;
      cell(enemy.x, enemy.y + MAP.originRow, enemyGlyph[enemy.type], enemyColor[enemy.type], true);
    }
    cell(player.x, player.y + MAP.originRow, '@', PALETTE.player, true);
  }

  function drawPanel(state) {
    const player = state.player;
    const region = regionOf(player.x, player.y);
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(PANEL.col * CELL, 0, PANEL.width * CELL, VIEW.height);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(PANEL.col * CELL, 0, 2, VIEW.height);
    const c = PANEL.col + 1;
    // Panel text is drawn at 15px in a 432px panel, about 48 characters wide;
    // wrap at 44 so no line is ever clipped.
    const w = 44;
    let row = 1;
    text(c, row, 'WHEN THE MOUNTAIN CALLS', PALETTE.gold, true); row += 2;
    text(c, row, `SEED ${state.seed}`, PALETTE.muted); row += 1;
    text(c, row, `REGION ${region}/9 - ${REGION_NAMES[region - 1].toUpperCase()}`, PALETTE.text, true); row += 1;
    let visited = '';
    for (let r = 1; r <= 9; r += 1) visited += state.regionsVisited.has(r) ? `${r} ` : '. ';
    text(c, row, `REGIONS ${visited.trim()}`, state.regionsVisited.has(region) ? PALETTE.gold : PALETTE.muted); row += 2;
    text(c, row, 'QUEST', PALETTE.gold, true); row += 1;
    text(c, row, state.questDone ? `${state.quest.name} — DONE` : state.quest.name, state.questDone ? PALETTE.green : PALETTE.text, true); row += 1;
    for (const line of wrap(state.questDone ? 'The pass has changed. Return to the Pine Gate, Region 1.' : state.quest.goal, w)) {
      text(c, row, line, PALETTE.muted); row += 1;
    }
    row += 1;
    text(c, row, 'CLUE', PALETTE.gold, true); row += 1;
    for (const line of wrap(state.quest.clue, w)) {
      text(c, row, line, PALETTE.text); row += 1;
    }
    row += 1;
    text(c, row, 'GEAR', PALETTE.gold, true); row += 1;
    const gearNames = [...player.gear].map((g) => GEAR[g].name);
    const gearLine = gearNames.length > 0 ? gearNames.join(', ') : 'empty hands';
    for (const line of wrap(gearLine, w)) {
      text(c, row, line, PALETTE.text); row += 1;
    }
    text(c, row, `Rations ${player.rations} (Q)   Salves ${player.salves} (E)`, PALETTE.muted); row += 2;
    const hpFull = Math.max(0, Math.ceil((player.hp / 20) * 10));
    const hpBar = '#'.repeat(hpFull) + '-'.repeat(10 - hpFull);
    text(c, row, `HP ${player.hp}/20 ${hpBar}`, player.hp <= 5 ? PALETTE.red : PALETTE.green, true); row += 1;
    const stanceName = player.stance === 'bold' ? 'BOLD (+dmg, +taken)' : player.stance === 'guard' ? 'GUARD (half/half)' : 'NORMAL';
    text(c, row, `STANCE ${stanceName}  [1/2/3]`, PALETTE.text); row += 1;
    text(c, row, `TURNS ${state.turns}   SLAIN ${state.kills}`, PALETTE.muted); row += 1;
    if (state.changed) {
      text(c, row, '!! THE PASS HAS CHANGED !!', PALETTE.red, true); row += 1;
      text(c, row, 'Rockfalls block the old trail.', PALETTE.red); row += 1;
    }
    row += 1;
    const near = nearestEnemy(state);
    if (near && near.dist <= 2) {
      const foe = near.enemy;
      text(c, row, 'ENCOUNTER', PALETTE.red, true); row += 1;
      text(c, row, `${{ wolf: 'Wolf', troll: 'Rock Troll', imp: 'Cave Imp', beast: 'Mountain Beast' }[foe.type]} — HP ${foe.hp} — ${near.dist === 1 ? 'ADJACENT' : 'CLOSE'}`, PALETTE.text, true); row += 1;
      text(c, row, 'Fight it? Lure it onto spikes', PALETTE.muted); row += 1;
      text(c, row, 'with 1 BOLD / 2 GUARD / 3 NORMAL,', PALETTE.muted); row += 1;
      text(c, row, 'or step back and let it come.', PALETTE.muted); row += 1;
      row += 1;
    }
    text(c, row, '- LOG -', PALETTE.muted); row += 1;
    for (const message of state.log.slice(-4)) {
      for (const line of wrap(message, w)) {
        text(c, row, line, PALETTE.text); row += 1;
        if (row > 40) break;
      }
      if (row > 40) break;
    }
    text(c, 43, 'Arrows/WASD move - Z wait - Q/E use', PALETTE.muted);
    text(c, 44, 'ASCII original — no external art.', PALETTE.muted);
  }

  function drawTitle(state) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const art = [
      '                    /\\',
      '                   /  \\      /\\',
      '                  /    \\    /  \\       /\\',
      '                 /      \\  /    \\     /  \\',
      '                /  /\\    \\/      \\   /    \\',
      '               /  /  \\   /\\  /\\   \\ /  /\\  \\',
      '              /__/    \\_/  \\/  \\___\\_/  \\__\\',
    ];
    let row = 5;
    for (const line of art) {
      text(14, row, line, PALETTE.muted);
      row += 1;
    }
    row += 1;
    text(22, row, 'WHEN THE MOUNTAIN CALLS', PALETTE.gold, true); row += 2;
    text(24, row, 'An original ASCII roguelike', PALETTE.text); row += 2;
    text(14, row, `SEED ${state.seed} - one mountain, one quest:`, PALETTE.muted); row += 1;
    text(14, row, state.quest.name.toUpperCase(), PALETTE.text, true); row += 1;
    for (const line of wrap(state.quest.clue, 52)) {
      text(14, row, line, PALETTE.text); row += 1;
    }
    row += 1;
    text(14, row, 'Nine regions. One @. Gear opens the way;', PALETTE.muted); row += 1;
    text(14, row, 'the pass changes when you turn back. Death ends the run.', PALETTE.muted); row += 2;
    text(14, row, 'Arrows / WASD — one key, one turn      1/2/3 stance', PALETTE.text); row += 1;
    text(14, row, 'Z wait   Q ration   E salve   P pause   [ ] change seed', PALETTE.text); row += 2;
    text(24, row, 'Press ENTER to climb', PALETTE.gold, true); row += 2;
    text(14, row, 'ASCII art drawn in code — no external assets. Entry for make.fun.', PALETTE.muted);
  }

  function drawEnd(state, won) {
    ctx.fillStyle = 'rgba(13, 17, 23, 0.88)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = 22;
    let row = 10;
    text(cx, row, won ? 'THE MOUNTAIN LETS YOU GO' : 'YOU DIED', won ? PALETTE.green : PALETTE.red, true); row += 2;
    text(cx, row, won ? 'You came down the pass alive.' : `Death: ${state.cause || 'the mountain'}.`, PALETTE.text); row += 2;
    text(cx, row, `SEED ${state.seed}   QUEST ${state.quest.name} — ${state.questDone ? 'DONE' : 'UNFINISHED'}`, PALETTE.muted); row += 1;
    text(cx, row, `REGIONS REACHED ${state.regionsVisited.size}/9   TURNS ${state.turns}   SLAIN ${state.kills}`, PALETTE.muted); row += 1;
    const gearNames = [...state.player.gear].map((g) => GEAR[g].name);
    text(cx, row, `GEAR CARRIED ${gearNames.length > 0 ? gearNames.join(', ') : 'none'}`, PALETTE.muted); row += 2;
    text(cx, row, 'Death ends the run. Every seed is a new mountain.', PALETTE.text); row += 2;
    text(cx, row, 'Press R - climb again (new seed)', PALETTE.gold, true); row += 2;
    text(cx, row, 'ASCII original — no external art. Entry for make.fun.', PALETTE.muted);
  }

  function drawTopBar(state) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, PANEL.col * CELL, CELL);
    text(1, 0, 'WHEN THE MOUNTAIN CALLS', PALETTE.gold, true);
    text(30, 0, `SEED ${state.seed}  -  REGION ${regionOf(state.player.x, state.player.y)}/9 ${REGION_NAMES[regionOf(state.player.x, state.player.y) - 1]}`, PALETTE.muted);
  }

  return {
    draw(state, screen) {
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (screen === SCREEN_TITLE) {
        drawTitle(state);
        return;
      }
      drawTopBar(state);
      drawMap(state);
      drawPanel(state);
      if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(13, 17, 23, 0.72)';
        ctx.fillRect(0, 0, VIEW.width, VIEW.height);
        text(30, 20, 'PAUSED — press P to keep climbing', PALETTE.text, true);
      } else if (screen === SCREEN_OVER) {
        drawEnd(state, false);
      } else if (screen === SCREEN_WIN) {
        drawEnd(state, true);
      }
    },
  };
}
