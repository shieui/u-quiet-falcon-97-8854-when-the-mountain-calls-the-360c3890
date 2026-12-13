// combat.js — ordinary encounters and their real tactical choice.
// Every foe telegraphs its intent (sniff -> LUNGE -> strike), so the right
// answer changes turn by turn: Strike to finish it, Brace to halve a lunge
// and gain Focus, throw a stone to push it off a ledge, Slip past it toward
// the objective, or ring the Iron Bell / eat a herb. The numbers each choice
// will produce are computed here and shown to the player before they commit.

export const INTENT_LABEL = {
  sniff: 'sniffing (?) — no hit this turn',
  lunge: 'LUNGING (!) — hits if you stay',
  sleep: 'asleep (z) — safe to pass',
};

/** Damage a foe will deal if it gets its hit in, given its intent. */
export const incoming = (foe) => (foe.sleep > 0 ? 0 : foe.intent === 'lunge' ? foe.dmg : 0);

/**
 * The five choices against an adjacent foe, with exact outcomes.
 * ctx: { player, gear:Set, onLedge:boolean, beyondFree:boolean }
 */
export function encounterChoices(foe, ctx) {
  const focusBonus = ctx.player.focus >= 2 ? 1 : 0;
  const strikeDmg = 2 + (ctx.onLedge ? 1 : 0) + focusBonus;
  const hit = incoming(foe);
  const slipFree = ctx.gear.has('crampons') || ctx.player.focus >= 1;
  return [
    { key: '1', name: 'STRIKE',
      detail: `deal ${strikeDmg}${ctx.onLedge ? ' (ledge ^ +1)' : ''}${focusBonus ? ' (Focus +1)' : ''}` +
        (strikeDmg >= foe.hp ? ' — kills it, take 0' : `, then take ${hit}`) },
    { key: '2', name: 'BRACE',
      detail: `take ${Math.ceil(hit / 2)} not ${hit}, +1 Focus, lunge spent` },
    { key: '3', name: 'THROW STONE',
      detail: ctx.player.stones > 0
        ? `1 dmg, push it back, take 0 (stones ${ctx.player.stones})`
        : 'no stones — pick up o' },
    { key: '4', name: 'SLIP PAST',
      detail: !ctx.beyondFree ? 'no free tile beyond it'
        : slipFree ? `move past it, take 0 (${ctx.gear.has('crampons') ? 'Crampons' : 'Focus'})`
        : 'move past it, take 1' },
    ctx.gear.has('bell')
      ? { key: '5', name: 'RING IRON BELL',
          detail: foe.beast ? 'Beast cowers: -2 HP, asleep, take 0' : 'asleep 3 turns, take 0' }
      : { key: '5', name: 'EAT HERB',
          detail: ctx.player.herbs > 0 ? `heal 3, then take ${hit} (herbs ${ctx.player.herbs})` : 'no herbs — pick up +' },
  ];
}

/**
 * Resolve one chosen action. Mutates player/foe, returns log lines and
 * whether the player moved (slip) so main.js can reposition them.
 * pushTo / slipTo are destination tiles main.js has already validated.
 */
export function resolveChoice(n, foe, ctx) {
  const { player, gear } = ctx;
  const hit = incoming(foe);
  const log = [];
  let playerMovedTo = null;
  const foeHits = (amount) => {
    if (amount > 0) {
      player.hp -= amount;
      foe.intent = 'sniff'; // the telegraphed lunge is spent, not saved for foeTurn
      log.push(`${foe.name} hits you for ${amount}. HP ${Math.max(player.hp, 0)}.`);
    }
  };
  if (n === 1) {
    const dmg = 2 + (ctx.onLedge ? 1 : 0) + (player.focus >= 2 ? 1 : 0);
    if (player.focus >= 2) player.focus -= 2;
    foe.hp -= dmg;
    log.push(`You strike the ${foe.name} for ${dmg}.`);
    if (foe.hp > 0) foeHits(hit); else log.push(`The ${foe.name} goes down. The path is yours.`);
  } else if (n === 2) {
    foeHits(Math.ceil(hit / 2));
    player.focus = Math.min(3, player.focus + 1);
    foe.intent = 'sniff';
    log.push(`You brace behind your pack. Focus ${player.focus}/3 — the lunge is spent.`);
  } else if (n === 3) {
    if (player.stones <= 0) { log.push('No stones. That choice is closed — pick another.'); return { log, playerMovedTo, spent: false }; }
    player.stones--; foe.hp -= 1;
    if (ctx.pushTo) { foe.x = ctx.pushTo.x; foe.y = ctx.pushTo.y; }
    foe.intent = 'sniff';
    log.push(`Stone cracks off the ${foe.name} (-1 HP) and knocks it back. No hit taken.`);
    if (foe.hp <= 0) log.push(`The ${foe.name} goes down.`);
  } else if (n === 4) {
    if (!ctx.beyondFree) { log.push('No room beyond it. That choice is closed — pick another.'); return { log, playerMovedTo, spent: false }; }
    const free = gear.has('crampons') || player.focus >= 1;
    if (!free) foeHits(1);
    if (player.focus >= 1 && !gear.has('crampons')) player.focus -= 1;
    playerMovedTo = ctx.slipTo;
    log.push(free ? `You slip past the ${foe.name} untouched — position won.` :
                    `You shoulder past the ${foe.name}, scratched but through.`);
  } else if (n === 5 && gear.has('bell')) {
    if (foe.beast) { foe.hp -= 2; foe.sleep = 2; log.push('The Iron Bell tolls. The Old Beast cowers (-2 HP), asleep.'); }
    else { foe.sleep = 3; log.push(`Bell-song. The ${foe.name} curls up asleep for 3 turns.`); }
    foe.intent = 'sleep';
    if (foe.hp <= 0) log.push('The Old Beast flees the pass for good!');
  } else if (n === 5) {
    if (player.herbs <= 0) { log.push('No herbs. That choice is closed — pick another.'); return { log, playerMovedTo, spent: false }; }
    player.herbs--;
    player.hp = Math.min(player.maxHp, player.hp + 3);
    log.push(`Bitter herbs. +3 HP (now ${player.hp}).`);
    foeHits(hit);
  }
  return { log, playerMovedTo, spent: true };
}

/** Advance one foe after the player's turn: sleep, telegraph, chase, strike. */
export function foeTurn(foe, world, player, occupied) {
  if (foe.hp <= 0) return null;
  if (foe.sleep > 0) { foe.sleep--; foe.intent = foe.sleep > 0 ? 'sleep' : 'sniff'; return null; }
  const dist = Math.abs(foe.x - player.x) + Math.abs(foe.y - player.y);
  if (dist === 1) {
    if (foe.intent === 'lunge') {
      foe.intent = 'sniff';
      player.hp -= foe.dmg;
      return `${foe.name} lunges and hits you for ${foe.dmg}! HP ${Math.max(player.hp, 0)}.`;
    }
    foe.intent = 'lunge'; // telegraph: the player now has a real choice
    return `${foe.name} crouches — LUNGE next turn. Strike, Brace, Stone, Slip or Bell?`;
  }
  foe.intent = 'sniff';
  if (dist <= 6) { // greedy chase through passable tiles
    const steps = [[Math.sign(player.x - foe.x), 0], [0, Math.sign(player.y - foe.y)],
                   [0, Math.sign(player.y - foe.y)], [Math.sign(player.x - foe.x), 0]];
    for (const [dx, dy] of steps) {
      if (!dx && !dy) continue;
      const x = foe.x + dx, y = foe.y + dy;
      const t = world.tiles[y * 57 + x];
      if (t !== '#' && t !== 'S' && !occupied(x, y)) { foe.x = x; foe.y = y; break; }
    }
  }
  return null;
}
