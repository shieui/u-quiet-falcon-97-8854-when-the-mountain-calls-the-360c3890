// render.js — draws the whole screen from game state: the ASCII map (left),
// and the legible panel (right) naming seed, region 1-9, quest, true clue,
// gear and — in an encounter — the exact outcome of every tactical choice.
// Pure presentation: it reads state, never changes it.

import { W, H, REGION_NAMES, GEAR, GATES, regionOf } from './world.js';
import { encounterChoices, INTENT_LABEL } from './combat.js';
import { ART_CLEAR, ART_STORM, CREDITS, LEGEND } from './art.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tileClass = (t) => ({
  '#': 'rock', '.': 'path', '^': 'ledge', '%': 'gate', '~': 'ice', ':': 'dark',
  '*': 'bramble', S: 'snow', '=': 'pine', X: 'exit',
}[t] || 'path');

function mapHtml(state) {
  const { world, player } = state;
  const cells = new Map();
  for (const p of world.pickups) cells.set(p.y * W + p.x, [p.sym, 'pickup']);
  for (const [key, at] of Object.entries(world.gearAt))
    if (!state.gear.has(key)) cells.set(at.y * W + at.x, [GEAR[key].sym, 'gear']);
  if (!world.quest.done && world.quest.kind !== 'beast')
    cells.set(world.quest.at.y * W + world.quest.at.x, [world.quest.sym, 'quest']);
  for (const f of world.foes)
    if (f.hp > 0) cells.set(f.y * W + f.x,
      [f.sym, f.beast ? 'beast' : f.intent === 'lunge' ? 'foe-lunge' : 'foe']);
  // Faint region numbers 1-9 on the first open tile of each region, so the
  // nine-region pass reads at a glance and matches the panel/clue.
  const labels = new Map();
  for (let r = 0; r < 9; r++) {
    for (let y = Math.floor(r / 3) * 9; y < Math.floor(r / 3) * 9 + 9 && !labels.has(r); y++)
      for (let x = (r % 3) * 19; x < (r % 3) * 19 + 19; x++)
        if (world.tiles[y * W + x] === '.' && !cells.has(y * W + x)) {
          labels.set(r, y * W + x); break;
        }
  }
  const labelAt = new Map([...labels].map(([r, i]) => [i, String(r + 1)]));
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (x === player.x && y === player.y) html += '<span class="you">@</span>';
      else if (cells.has(i)) { const [s, c] = cells.get(i); html += `<span class="${c}">${s}</span>`; }
      else if (labelAt.has(i)) html += `<span class="region-num">${labelAt.get(i)}</span>`;
      else { const t = world.tiles[i]; html += `<span class="${tileClass(t)}">${t}</span>`; }
    }
    html += '\n';
  }
  return html;
}

function gearHtml(state) {
  return '<div class="gear-grid">' + Object.entries(GEAR).map(([key, g]) => {
    const have = state.gear.has(key);
    const where = regionOf(state.world.gearAt[key].x, state.world.gearAt[key].y) + 1;
    return `<div class="gear ${have ? 'have' : 'lack'}">${have ? '[x]' : '[ ]'} ` +
      `<b>${g.sym} ${g.name}</b>: ${g.effect}${have ? '' : ` <i>(R${where})</i>`}</div>`;
  }).join('') + '</div>';
}

function encounterHtml(state) {
  const foe = state.adjacentFoe;
  if (!foe) {
    const near = state.world.foes.filter((f) => f.hp > 0 &&
      Math.abs(f.x - state.player.x) + Math.abs(f.y - state.player.y) <= 6);
    return `<h2>ENCOUNTER</h2><div class="dim">No foe beside you.` +
      (near.length ? ` Near: ${near.map((f) => `${f.sym} ${f.name} (${INTENT_LABEL[f.intent]})`).join('; ')}.` : '') +
      `</div><div class="dim">Step beside a foe: it telegraphs LUNGE, then you choose ` +
      `Strike / Brace / Stone / Slip / Bell — each with different damage, position and cost.</div>`;
  }
  const choices = encounterChoices(foe, state.choiceCtx(foe));
  return `<h2 class="alert">ENCOUNTER: ${foe.sym} ${esc(foe.name)} HP ${foe.hp}/${foe.maxHp}</h2>` +
    `<div class="intent">Intent: ${INTENT_LABEL[foe.intent]}. You: ` +
    `${state.world.tiles[state.player.y * W + state.player.x] === '^' ? 'ledge ^ (Strike +1)' : 'flat path'}.</div>` +
    choices.map((c) => `<div class="choice"><b>[${c.key}] ${c.name}</b> — ${esc(c.detail)}</div>`).join('') +
    `<div class="dim">Or move away (arrows/WASD). Each choice ends it differently.</div>`;
}

export function render(state, els) {
  const { world, player } = state;
  const region = regionOf(player.x, player.y);
  els.banner.textContent = world.phase === 'return'
    ? 'RETURN JOURNEY — storm changed the pass: snow S blocks paths, fallen pine = opens a shortcut. Reach X!'
    : 'OUTWARD — cross the nine regions, finish the quest, then return to X.';
  els.map.innerHTML = mapHtml(state);
  const objective = state.outcome ? state.outcome.title
    : world.phase === 'return' ? 'Objective: get back to trailhead X (Region 1) through the changed pass.'
    : `Objective: ${world.quest.verb}`;
  els.panel.innerHTML =
    `<pre class="art">${esc(world.phase === 'return' ? ART_STORM : ART_CLEAR)}</pre>` +
    `<div class="seed">SEED <b>${esc(world.seed)}</b> &nbsp; TURN ${state.turn} &nbsp; PHASE ${world.phase.toUpperCase()}</div>` +
    `<div class="region">REGION ${region + 1} / 9 — ${REGION_NAMES[region]}</div>` +
    `<div class="vitals">HP <b>${Math.max(player.hp, 0)}/${player.maxHp}</b> &nbsp; Focus ${player.focus}/3 &nbsp; ` +
    `Stones o ${player.stones} &nbsp; Herbs + ${player.herbs}</div>` +
    `<h2>QUEST: ${esc(world.quest.title)} ${world.quest.done ? '— DONE, now return!' : ''}</h2>` +
    `<div class="objective">${esc(objective)}</div>` +
    `<div class="clue"><b>TRUE CLUE:</b> ${esc(world.clue)}</div>` +
    `<h2>GEAR (gates danger)</h2>${gearHtml(state)}` +
    (state.outcome ? '' : encounterHtml(state)) +
    (state.outcome
      ? `<div class="outcome"><b>${esc(state.outcome.title)}</b><br>${esc(state.outcome.detail)}<br>` +
        `Press R to retry this seed, N for a new seed.</div>` : '') +
    '';
  els.legend.innerHTML = LEGEND.map(([s, label]) =>
    `<span><b>${esc(s)}</b> ${esc(label)}</span>`).join(' ');
  els.log.innerHTML = state.log.slice(-2).map((l) => `<div>${esc(l)}</div>`).join('');
  els.credits.textContent = CREDITS;
  document.title = `When the Mountain Calls — seed ${world.seed}, region ${region + 1}/9`;
}
