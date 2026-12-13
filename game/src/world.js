// world.js — builds the seeded mountain pass: nine connected regions (3x3),
// exactly one quest per seed (relic, curse or beast), one TRUE clue that names
// where the quest and the key gear really are, gear-gated danger tiles, and
// the changed pass for the return journey. No rendering or input here.

import { makeRng } from './random.js';

export const W = 57;          // map columns (3 regions of 19)
export const H = 27;          // map rows    (3 regions of 9)
export const REGION_NAMES = [
  'Trailhead Pines', 'Rope Bridge', 'Goat Steps',
  'Lantern Hollow', 'Windy Saddle', 'Icefall',
  'Old Shrine', 'High Shrine', 'Beast Den',
];
export const GEAR = {
  rope:     { sym: 'R', name: 'Rope',     effect: 'scree % safe' },
  lantern:  { sym: 'L', name: 'Lantern',  effect: 'dark : safe' },
  crampons: { sym: 'C', name: 'Crampons', effect: 'ice ~ safe' },
  bell:     { sym: 'Y', name: 'Iron Bell', effect: '[5] calm foe' },
};
// Danger tiles and the gear that makes each safe. Without the gear the tile
// still lets you try — at a cost in blood — so gear gates danger, not progress.
export const GATES = {
  '%': { gear: 'rope',     label: 'scree',  cost: 2 },
  '~': { gear: 'crampons', label: 'ice',    cost: 2 },
  ':': { gear: 'lantern',  label: 'dark',   cost: 1 },
  '*': { gear: 'bell',     label: 'bramble', cost: 1 },
};
const QUESTS = [
  { kind: 'relic', sym: '&', title: 'Recover the Sun Relic',
    verb: 'Take the Sun Relic (&), then get back to the trailhead X.' },
  { kind: 'curse', sym: 'O', title: 'Break the Pass Curse',
    verb: 'Reach the curse shrine (O), press E with the Lantern lit, then return to X.' },
  { kind: 'beast', sym: 'B', title: 'Drive Out the Old Beast',
    verb: 'Drive the Old Beast (B) from its den — the Iron Bell weakens it — then return to X.' },
];
const FOE_KINDS = [
  { sym: 'h', name: 'pass hound', hp: 4, dmg: 2 },
  { sym: 'i', name: 'stone imp',  hp: 3, dmg: 2 },
  { sym: 'c', name: 'snow crow',  hp: 3, dmg: 1 },
  { sym: 'g', name: 'cliff goat', hp: 5, dmg: 2 },
];

export const regionOf = (x, y) => Math.floor(y / 9) * 3 + Math.floor(x / 19); // 0..8
const idx = (x, y) => y * W + x;
const inBounds = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;

/** Build a whole pass from a seed. Pure and deterministic. */
export function buildWorld(seed) {
  const rng = makeRng(seed);
  const tiles = new Array(W * H).fill('#');
  const centers = [];
  // One carved room per region, jittered by the seed.
  for (let r = 0; r < 9; r++) {
    const ox = (r % 3) * 19, oy = Math.floor(r / 3) * 9;
    const rw = rng.int(13, 16), rh = rng.int(5, 7);
    const rx = ox + rng.int(1, 19 - rw - 1), ry = oy + rng.int(1, 9 - rh - 1);
    for (let y = ry; y < ry + rh; y++)
      for (let x = rx; x < rx + rw; x++) tiles[idx(x, y)] = '.';
    centers.push({ x: rx + Math.floor(rw / 2), y: ry + Math.floor(rh / 2) });
  }
  // Corridors: a snake through all nine regions (guaranteed connected) plus
  // two seed-chosen shortcuts, so route choice exists on every seed.
  const carve = (a, b) => {
    let { x, y } = a;
    const path = [];
    while (x !== b.x) { x += Math.sign(b.x - x); if (tiles[idx(x, y)] === '#') tiles[idx(x, y)] = '.'; path.push({ x, y }); }
    while (y !== b.y) { y += Math.sign(b.y - y); if (tiles[idx(x, y)] === '#') tiles[idx(x, y)] = '.'; path.push({ x, y }); }
    return path;
  };
  const snake = [0, 1, 2, 5, 4, 3, 6, 7, 8];
  const corridorTiles = [];
  for (let i = 0; i + 1 < snake.length; i++)
    corridorTiles.push(...carve(centers[snake[i]], centers[snake[i + 1]]));
  carve(centers[1], centers[4]); carve(centers[4], centers[7]);

  // High ledges (^): standing on one adds +1 to a Strike. Scattered, seeded.
  const floors = () => tiles.map((t, i) => (t === '.' ? i : -1)).filter((i) => i >= 0);
  for (const i of rng.shuffle(floors()).slice(0, 26)) tiles[i] = '^';

  // Gear-gated danger: scree on the way up, ice and dark deeper in. Placed on
  // corridor/floor tiles in mid regions; the matching gear sits earlier.
  const gateSpots = rng.shuffle(corridorTiles.filter((p) =>
    regionOf(p.x, p.y) >= 3 && regionOf(p.x, p.y) <= 7));
  const gateKinds = ['%', '%', '~', '~', ':', '*'];
  gateKinds.forEach((g, i) => { const p = gateSpots[i * 3]; if (p) tiles[idx(p.x, p.y)] = g; });

  const freeIn = (region, taken) => {
    const opts = rng.shuffle(floors().filter((i) => {
      const x = i % W, y = Math.floor(i / W);
      return regionOf(x, y) === region && !taken.has(i) &&
        Math.abs(x - centers[region].x) + Math.abs(y - centers[region].y) > 1;
    }));
    const i = opts[0] ?? idx(centers[region].x, centers[region].y);
    taken.add(i);
    return { x: i % W, y: Math.floor(i / W) };
  };

  const taken = new Set([idx(centers[0].x, centers[0].y)]);
  // Gear: found in the pass, earlier than the danger it gates.
  const gearAt = {
    rope: freeIn(1, taken), lantern: freeIn(3, taken),
    crampons: freeIn(2, taken), bell: freeIn(4, taken),
  };
  // The seed's one quest, in a far region (7, 8 or 9 in 1-based terms).
  const quest = { ...QUESTS[rng.int(0, 2)] };
  quest.region = rng.pick([6, 7, 8]);
  quest.at = freeIn(quest.region, taken);
  quest.done = false;
  // The true clue: generated from the real placements, so it never lies.
  const keyGear = quest.kind === 'curse' ? 'lantern' : quest.kind === 'beast' ? 'bell' : 'rope';
  const clue =
    `${quest.sym} waits in Region ${quest.region + 1} (${REGION_NAMES[quest.region]}). ` +
    `${GEAR[keyGear].name} (${GEAR[keyGear].sym}) lies in Region ${regionOf(gearAt[keyGear].x, gearAt[keyGear].y) + 1} — ` +
    `it makes the ${quest.kind === 'curse' ? 'dark :' : quest.kind === 'beast' ? 'bramble *' : 'scree %'} safe. ` +
    `Storm will change the pass on your way back.`;

  // Ordinary foes spread through regions 2-9; the Beast is its own creature.
  const foes = [];
  for (let r = 1; r < 9; r++) {
    const n = r >= 6 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const at = freeIn(r, taken);
      const kind = FOE_KINDS[rng.int(0, FOE_KINDS.length - 1)];
      foes.push({ ...kind, ...at, maxHp: kind.hp, intent: 'sniff', sleep: 0, id: foes.length });
    }
  }
  if (quest.kind === 'beast')
    foes.push({ sym: 'B', name: 'Old Beast', hp: 7, maxHp: 7, dmg: 3,
                ...quest.at, intent: 'sniff', sleep: 0, id: foes.length, beast: true });

  // Pickups: healing herbs (+) and throwing stones (o).
  const pickups = [];
  for (let i = 0; i < 5; i++) pickups.push({ sym: '+', kind: 'herb', ...freeIn(rng.int(0, 8), taken) });
  for (let i = 0; i < 6; i++) pickups.push({ sym: 'o', kind: 'stone', ...freeIn(rng.int(0, 8), taken) });

  tiles[idx(centers[0].x, centers[0].y)] = 'X'; // trailhead: start and escape
  return {
    seed, tiles, centers, gearAt, quest, clue, foes, pickups,
    start: { ...centers[0] }, phase: 'out', storm: false,
  };
}

/** Can the player still reach the trailhead? Guards the return-journey change. */
export function reachableToExit(world, from) {
  const seen = new Set([idx(from.x, from.y)]);
  const queue = [from];
  while (queue.length) {
    const p = queue.pop();
    if (world.tiles[idx(p.x, p.y)] === 'X') return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = p.x + dx, y = p.y + dy;
      if (!inBounds(x, y) || seen.has(idx(x, y))) continue;
      if (world.tiles[idx(x, y)] === '#' || world.tiles[idx(x, y)] === 'S') continue;
      seen.add(idx(x, y)); queue.push({ x, y });
    }
  }
  return false;
}

/**
 * The return journey: the storm buries some paths in snowdrifts (S), a fallen
 * pine (=) opens a shortcut through rock, ice melts and fresh ice forms, and
 * storm crows wake. Every change is checked so a way home always remains —
 * but it is never the same way you came.
 */
export function changePassForReturn(world, playerAt) {
  const changes = [];
  const rng = makeRng(world.seed + ':storm');
  // Fallen pine: carve a short shortcut through a wall band between regions.
  let carved = 0;
  for (let tries = 0; tries < 300 && carved < 5; tries++) {
    const x = rng.int(6, W - 7), y = rng.int(3, H - 4);
    if (world.tiles[idx(x, y)] !== '#') continue;
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .filter(([dx, dy]) => world.tiles[idx(x + dx, y + dy)] !== '#').length;
    if (near >= 2) { world.tiles[idx(x, y)] = '='; carved++; }
  }
  if (carved) changes.push('a fallen pine (=) bridges the rock — a new shortcut');
  // Snowdrifts bury floor tiles, but never the last way home.
  let buried = 0;
  const floors = rng.shuffle(world.tiles.map((t, i) => (t === '.' ? i : -1)).filter((i) => i >= 0));
  for (const i of floors) {
    if (buried >= 14) break;
    const x = i % W, y = Math.floor(i / W);
    if (Math.abs(x - playerAt.x) + Math.abs(y - playerAt.y) < 4) continue;
    world.tiles[i] = 'S';
    if (reachableToExit(world, playerAt)) buried++;
    else world.tiles[i] = '.';
  }
  if (buried) changes.push(`storm buried ${buried} path tiles under snowdrifts (S)`);
  // Ice melts in one place, forms in another: gear decisions change too.
  let melted = 0, froze = 0;
  for (let i = 0; i < world.tiles.length; i++) {
    if (world.tiles[i] === '~' && melted < 2) { world.tiles[i] = '.'; melted++; }
    else if (world.tiles[i] === '^' && froze < 4 && rng.next() < 0.3) { world.tiles[i] = '~'; froze++; }
  }
  if (melted || froze) changes.push('ice melted here, fresh ice (~) formed there');
  world.phase = 'return';
  world.storm = true;
  return changes;
}
