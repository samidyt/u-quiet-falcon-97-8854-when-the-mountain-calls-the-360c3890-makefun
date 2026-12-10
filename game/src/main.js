// Boot and the one loop: one keypress is one turn, the world answers, and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and victory.
//
// ?seed=N fixes the mountain. ?shot=start|encounter|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and marks the
// page ready for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld, step, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
let seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else document.documentElement.setAttribute('data-shot-ready', 'true');
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each turn's news.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world = createWorld(seed);
    screen = SCREEN_PLAY;
    announce(`Playing. Seed ${seed}. Quest: ${world.quest.name}. Clue: ${world.quest.clue}`);
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const regions = world.regionsVisited.size;
    if (regions > best) {
      best = regions;
      saveBest(best);
    }
    announce(won
      ? `Victory. You came down the mountain after ${world.turns} turns.`
      : `You died after ${world.turns} turns, ${world.kills} slain, ${regions} regions reached.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      seed = Math.floor(Math.random() * 4294967296);
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      if (screen === SCREEN_OVER || screen === SCREEN_WIN) seed = Math.floor(Math.random() * 4294967296);
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function handleTurns() {
    // A seed key on the title screen picks a new mountain to preview.
    if (screen === SCREEN_TITLE) {
      const queued = input.takeTurn();
      if (queued && queued.type === 'seed') {
        seed = (seed + queued.delta + 4294967296) % 4294967296;
        world = createWorld(seed);
        announce(`Seed ${seed}. Quest: ${world.quest.name}.`);
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    let action = input.takeTurn();
    while (action) {
      if (action.type === 'seed') break;
      const events = step(world, action);
      if (events & EVENT_WIN) endGame(true);
      else if (events & EVENT_OVER || world.over) endGame(false);
      if (screen !== SCREEN_PLAY) break;
      action = input.takeTurn();
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    handleTurns();
    renderer.draw(world, screen);
  }

  // Leaving the tab pauses a running game rather than letting the mountain wait unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
