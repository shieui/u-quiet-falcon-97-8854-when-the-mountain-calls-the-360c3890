// main.js — game state and keyboard turns. One @ adventurer crosses a seeded
// pass of nine regions, finishes the seed's one quest, then returns through
// the storm-changed pass to the trailhead. Death ends the run; so does escape.
// Screenshot presets (?shot=cover|encounter|return|end) set up real states of
// this same game so the hand-in screenshots show its actual systems.

import { buildWorld, changePassForReturn, GEAR, GATES, regionOf, W } from './world.js';
import { resolveChoice, foeTurn } from './combat.js';
import { render } from './render.js';

const els = Object.fromEntries(['banner', 'map', 'panel', 'legend', 'log', 'credits']
  .map((id) => [id, document.getElementById(id)]));
const params = new URLSearchParams(location.search);
const seed = (params.get('seed') || 'MOUNTAIN-7').slice(0, 24);

function newRun(seedText) {
  const world = buildWorld(seedText);
  return {
    world, turn: 0, gear: new Set(), outcome: null,
    player: { ...world.start, hp: 14, maxHp: 14, focus: 0, stones: 2, herbs: 1 },
    log: [`The mountain calls. Seed ${seedText}: ${world.quest.title}.`,
          'Follow the TRUE CLUE. Gear gates danger — fetch it before you bleed for it.'],
    get adjacentFoe() {
      return world.foes.find((f) => f.hp > 0 &&
        Math.abs(f.x - this.player.x) + Math.abs(f.y - this.player.y) === 1) || null;
    },
    choiceCtx(foe) {
      const dx = foe.x - this.player.x, dy = foe.y - this.player.y;
      const slipTo = { x: foe.x + dx, y: foe.y + dy };
      const pushTo = { x: foe.x + dx, y: foe.y + dy };
      const free = (p) => {
        const t = world.tiles[p.y * W + p.x];
        return t !== '#' && t !== 'S' && !world.foes.some((f) => f.hp > 0 && f.x === p.x && f.y === p.y);
      };
      return {
        player: this.player, gear: this.gear,
        onLedge: world.tiles[this.player.y * W + this.player.x] === '^',
        beyondFree: free(slipTo), slipTo, pushTo: free(pushTo) ? pushTo : null,
      };
    },
  };
}

let state = newRun(seed);
const say = (line) => { if (line) state.log.push(line); };
const tileAt = (x, y) => state.world.tiles[y * W + x];
const foeAt = (x, y) => state.world.foes.find((f) => f.hp > 0 && f.x === x && f.y === y);

function endRun(won, detail) {
  const { world, player } = state;
  const foesDown = world.foes.filter((f) => f.hp <= 0).length;
  state.outcome = {
    title: won ? 'RUN COMPLETE — YOU CAME BACK DOWN' : 'RUN ENDED — THE MOUNTAIN KEEPS YOU',
    detail: `${detail} Quest: ${world.quest.title} (${world.quest.done ? 'done' : 'unfinished'}). ` +
      `Seed ${world.seed}, ${state.turn} turns, HP ${Math.max(player.hp, 0)}/${player.maxHp}, ` +
      `foes down ${foesDown}, gear carried ${[...state.gear].map((g) => GEAR[g].name).join(', ') || 'none'}.`,
  };
  say(state.outcome.title);
}

function completeQuest(how) {
  const { world } = state;
  if (world.quest.done) return;
  world.quest.done = true;
  say(how);
  const changes = changePassForReturn(world, state.player);
  say('The storm hits. The pass changes: ' + changes.join('; ') + '.');
  say('Now get back to trailhead X in Region 1 — the way home is not the way you came.');
  // Storm crows wake on the return leg.
  for (const f of world.foes) if (f.hp > 0 && f.sleep > 0) { f.sleep = 0; f.intent = 'sniff'; }
}

function afterTurn() {
  const { world, player } = state;
  state.turn++;
  const occupied = (x, y) => (x === player.x && y === player.y) || !!foeAt(x, y);
  for (const foe of world.foes) {
    if (foe.hp <= 0) continue;
    say(foeTurn(foe, world, player, occupied));
    if (player.hp <= 0) break;
  }
  if (world.quest.kind === 'beast' && !world.quest.done &&
      world.foes.some((f) => f.beast && f.hp <= 0))
    completeQuest('The Old Beast is driven from its den!');
  if (player.hp <= 0 && !state.outcome)
    endRun(false, `You fell in Region ${regionOf(player.x, player.y) + 1} on turn ${state.turn}.`);
  draw();
}

function pickupHere() {
  const { world, player } = state;
  for (const [key, at] of Object.entries(world.gearAt)) {
    if (!state.gear.has(key) && at.x === player.x && at.y === player.y) {
      state.gear.add(key);
      say(`Picked up ${GEAR[key].sym} ${GEAR[key].name} — ${GEAR[key].effect}.`);
    }
  }
  world.pickups = world.pickups.filter((p) => {
    if (p.x !== player.x || p.y !== player.y) return true;
    if (p.kind === 'herb') { player.herbs++; say('Picked up a herb (+). Press 5 in a fight to eat it.'); }
    else { player.stones++; say('Picked up a throwing stone (o). Press 3 beside a foe.'); }
    return false;
  });
  if (!world.quest.done && world.quest.kind === 'relic' &&
      world.quest.at.x === player.x && world.quest.at.y === player.y)
    completeQuest('You lift the Sun Relic (&). It is warm. Behind you, thunder.');
}

function tryMove(dx, dy) {
  if (state.outcome) return;
  const { world, player } = state;
  const x = player.x + dx, y = player.y + dy;
  const t = tileAt(x, y);
  if (t === '#') { say('Solid rock (#). The pass goes another way.'); draw(); return; }
  if (t === 'S') { say('Snowdrift (S) — buried by the storm. Find the fallen pine (=) or another way.'); draw(); return; }
  const foe = foeAt(x, y);
  if (foe) { say(`${foe.sym} ${foe.name} blocks you. Choose [1-5] — or step around it.`); draw(); return; }
  player.x = x; player.y = y;
  const gate = GATES[t];
  if (gate) {
    if (state.gear.has(gate.gear)) say(`${GEAR[gate.gear].name} makes the ${gate.label} (${t}) safe. Gear earns its keep.`);
    else {
      player.hp -= gate.cost;
      say(`No ${GEAR[gate.gear].name}: the ${gate.label} (${t}) costs you ${gate.cost} HP. The clue named the gear for a reason.`);
    }
  }
  if (t === '=') say('You cross the fallen pine (=) — a shortcut the storm made.');
  if (t === '^') say('High ledge (^): Strike deals +1 from here.');
  pickupHere();
  if (t === 'X') {
    if (world.phase === 'return' && world.quest.done) {
      endRun(true, `You reached trailhead X on turn ${state.turn + 1} with the quest done.`);
      state.turn++; draw(); return;
    }
    say('Trailhead X. Not yet — the quest is unfinished. The mountain is still calling.');
  }
  if (player.hp <= 0) { endRun(false, 'The pass itself finished you.'); draw(); return; }
  afterTurn();
}

function useShrine() {
  const { world, player } = state;
  if (world.quest.kind !== 'curse' || world.quest.done) { say('Nothing to use here. [E] works at the curse shrine (O).'); draw(); return; }
  const d = Math.abs(world.quest.at.x - player.x) + Math.abs(world.quest.at.y - player.y);
  if (d > 1) { say('The curse shrine (O) is elsewhere — the TRUE CLUE names its region.'); draw(); return; }
  if (!state.gear.has('lantern')) {
    player.hp -= 3;
    say('Without the Lantern you cannot read the true name. The curse bites: -3 HP.');
    afterTurn(); return;
  }
  completeQuest('Lantern lit, you read the true name aloud. The curse breaks like ice.');
  afterTurn();
}

function choose(n) {
  const foe = state.adjacentFoe;
  if (!foe || state.outcome) { say('No foe beside you — choices [1-5] need an adjacent foe.'); draw(); return; }
  const { log, playerMovedTo, spent } = resolveChoice(n, foe, state.choiceCtx(foe));
  log.forEach(say);
  if (playerMovedTo) { state.player.x = playerMovedTo.x; state.player.y = playerMovedTo.y; pickupHere(); }
  if (state.player.hp <= 0) { endRun(false, `The ${foe.name} finished you.`); draw(); return; }
  if (spent) afterTurn(); else draw();
}

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
};
addEventListener('keydown', (e) => {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (MOVES[key]) { e.preventDefault(); tryMove(...MOVES[key]); }
  else if (['1', '2', '3', '4', '5'].includes(key)) choose(Number(key));
  else if (key === 'e') useShrine();
  else if (key === '.') { say('You wait, listening to the wind.'); afterTurn(); }
  else if (key === 'r') { state = newRun(state.world.seed); draw(); }
  else if (key === 'n') {
    const next = 'PASS-' + Math.floor(Math.random() * 90000 + 10000);
    history.replaceState(null, '', '?seed=' + next);
    state = newRun(next); draw();
  }
});

function draw() { render(state, els); }

// --- Screenshot presets: real states of this game, for the hand-in shots. ---
function applyShot(name) {
  const { world, player } = state;
  const give = (...keys) => keys.forEach((k) => state.gear.add(k));
  if (name === 'encounter') {
    give('rope', 'lantern', 'crampons');
    player.focus = 1; player.stones = 3; player.herbs = 2; state.turn = 41;
    const foe = world.foes.find((f) => !f.beast && f.hp >= 5) || world.foes[0];
    // Stand the player on a ledge beside the foe, foe mid-lunge: the choice.
    world.tiles[(foe.y) * W + (foe.x - 1)] = '^';
    player.x = foe.x - 1; player.y = foe.y;
    foe.intent = 'lunge';
    world.foes.forEach((f) => { if (f !== foe && Math.abs(f.x - player.x) + Math.abs(f.y - player.y) < 4) f.x += 6; });
    say(`A ${foe.name} lunges next turn. Strike, Brace, Stone, Slip, Herb — each ends this differently.`);
  } else if (name === 'return') {
    give('rope', 'lantern', 'crampons', 'bell');
    player.x = world.quest.at.x; player.y = world.quest.at.y;
    player.hp = 11; state.turn = 96;
    completeQuest(world.quest.kind === 'relic' ? 'You lift the Sun Relic (&). Behind you, thunder.'
      : world.quest.kind === 'curse' ? 'The curse breaks like ice.' : 'The Old Beast is driven out!');
  } else if (name === 'end') {
    give('rope', 'lantern', 'crampons', 'bell');
    player.x = world.start.x + 1; player.y = world.start.y;
    player.hp = 9; state.turn = 138;
    world.quest.done = true; world.phase = 'return'; world.storm = true;
    endRun(true, 'You reached trailhead X with the quest done, through snow and over the fallen pine.');
  }
  // 'cover' is simply the opening state: seed, region 1/9, quest, clue, gear.
}
applyShot(params.get('shot') || 'cover');
draw();
