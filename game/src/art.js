// art.js — original ASCII art drawn for this game, and its credit.
// The art supports play: the banner marks the phase (clear sky going out,
// storm on the return), and every map glyph has a named legend entry so the
// pass reads at a glance. No external asset pack is used.

export const ART_CLEAR = String.raw`
   /\      /\
  /  \/\/\/  \   the pass, clear
 /____@_______\  nine regions, one quest`;

export const ART_STORM = String.raw`
   /\  ~  /\
  /  \/\/\/  \   STORM — the pass changed
 /__S__@__=___\  snow S, fallen pine =`;

export const CREDITS =
  'Art: original ASCII drawn for this game by shieui (banner, glyphs, legend) — credited here; no external assets. ' +
  'Code: original, no libraries.';

export const LEGEND = [
  ['@', 'you'], ['X', 'trailhead / escape'], ['#', 'rock'], ['.', 'path'],
  ['^', 'ledge: Strike +1'], ['%', 'scree: Rope'], ['~', 'ice: Crampons'],
  [':', 'dark: Lantern'], ['*', 'bramble: Bell'], ['S', 'snowdrift (return)'],
  ['=', 'fallen pine (return)'], ['+', 'herb'], ['o', 'stone'],
  ['R L C Y', 'gear'], ['h i c g', 'foes'], ['& O B', 'quest'],
];
