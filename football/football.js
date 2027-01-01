/* What is special to football: positions, flags, labels and the parts of WAR. Loaded before site.js. */
'use strict';

const GROUPS = { T: 'OL', G: 'OL', C: 'OL', EDGE: 'DL', IDL: 'DL', CB: 'DB', S: 'DB', DB: 'DB', K: 'K/P', P: 'K/P' };
const groupOf = p => GROUPS[p.primary_pos] || p.primary_pos;
const GROUP_NAMES = {
  QB: 'quarterbacks', RB: 'running backs', WR: 'wide receivers', TE: 'tight ends', OL: 'offensive linemen',
  DL: 'defensive linemen', LB: 'linebackers', DB: 'defensive backs', 'K/P': 'kickers and punters',
};

window.SPORT = {
  folder: 'football/',
  firstYear: 1920,
  positions: ['All', 'No QB', 'QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB', 'K/P'],
  playsAt: (p, pos) => pos === 'No QB' ? p.primary_pos !== 'QB' : groupOf(p) === pos,
  flags: p => (p.afl ? '<span class="flag flag-afl" title="Played in the American Football League, 1960&ndash;69">AFL</span>' : '')
    + (p.aafc ? '<span class="flag flag-afl" title="Played in the All-America Football Conference, 1946&ndash;49">AAFC</span>' : ''),
};

// The season still being played. Pages that show it say how much of it is in.
const SO_FAR = { year: 2026, text: '2026 counts the games through week 16.' };

// ── The parts of WAR, in points above an average player at the same job ──
// at: the positions that have it. from: the first season it is known for. skills: what it is split into.
const PARTS = [
  { key: 'pass', label: 'Passing', at: ['QB'], skills: ['pass_throw', 'pass_sack', 'pass_lost', 'pass_yac', 'pass_open'],
    about: "Points above an average quarterback from throws, sacks, turnovers and yards after the catch, and from what the team's other runs gain." },
  { key: 'rec', label: 'Receiving', at: ['RB', 'WR', 'TE'], skills: ['rec_catch', 'rec_lost'],
    about: 'Points above average from catching passes and from holding on to them. Yards after the catch count as running.' },
  { key: 'gravity', label: 'Gravity', at: ['RB', 'WR', 'TE'], skills: [],
    about: 'Points above average from what throws to teammates gain with this player on the field. Before 1999 it is estimated from the stat sheet.' },
  { key: 'run', label: 'Running', at: ['QB', 'RB', 'WR', 'TE'], skills: ['run_own', 'run_yac'],
    about: 'Points above average from running with the ball: on runs, and after a catch.' },
  { key: 'block', label: 'Blocking', at: ['RB', 'WR', 'TE', 'OL'], skills: ['block_pass', 'block_run', 'block_mates'],
    about: "Points above average from blocking. For backs and receivers it is what teammates' runs gain with them on the field." },
  { key: 'prush', label: 'Pass rush', at: ['DL', 'LB'], skills: ['def_rush', 'def_take'],
    about: 'Points above average from sacks, hits and hurried throws. For linemen it includes takeaways.' },
  { key: 'cov', label: 'Coverage', at: ['DL', 'LB', 'DB'], skills: ['def_cover', 'def_take', 'def_tackle'],
    about: 'Points above average from covering receivers, from takeaways and from tackling after the catch.' },
  { key: 'rundef', label: 'Run defense', at: ['DL', 'LB', 'DB'], skills: [],
    about: 'Points above average from stopping runs.' },
  { key: 'kick', label: 'Kicks and returns', at: ['QB', 'RB', 'WR', 'LB', 'DB', 'K/P'], skills: [],
    about: 'Points above average from kicking and punting, and from returning kicks and interceptions.' },
  { key: 'pen', label: 'Penalties', from: 1999, skills: [],
    about: 'Points above average from flags, the avoided ones and the ones drawn. From 1999.' },
];
const SKILLS = {
  pass_throw: { label: 'Throwing', about: 'Points from where the ball goes and whether it is caught.' },
  pass_sack: { label: 'Avoiding sacks', from: 1970, about: 'Points from getting rid of the ball before the sack. From 1970.' },
  pass_lost: { label: 'Avoiding turnovers', about: 'Points from throwing few interceptions and losing few fumbles.' },
  pass_yac: { label: 'Yards after the catch', about: "Points from what receivers gain once they have caught this passer's throws." },
  pass_open: { label: 'Opening up the run game', about: "Points from what the team's other runs gain with this quarterback on the field." },
  rec_catch: { label: 'Catching', about: 'Points from getting open and catching the ball.' },
  rec_lost: { label: 'Keeping the ball on passes', about: 'Points from few fumbles after a catch, and few interceptions on throws to this player. Fumbles on runs are in Own runs.' },
  run_own: { label: 'Own runs', about: 'Points from runs, fumbles on them included.' },
  run_yac: { label: 'Running after a catch', at: ['RB', 'WR', 'TE'], about: 'Points from yards after the catch.' },
  block_pass: { label: 'Pass blocking', about: 'Points from the time the passer gets, and from what comes of the throw.' },
  block_run: { label: 'Run blocking', about: 'Points from what runs gain with this blocker on the field.' },
  block_mates: { label: 'Runs by teammates', about: "Points from what teammates' runs gain with this player on the field." },
  def_rush: { label: 'Getting to the passer', about: 'Points from sacks, hits and hurried throws.' },
  def_cover: { label: 'Covering receivers', about: 'Points from what throws into the coverage bring.' },
  def_take: { label: 'Takeaways', about: 'Points from interceptions, and from fumbles on passes. They count as pass rush for linemen and as coverage for everybody else.' },
  def_tackle: { label: 'Tackling after the catch', about: 'Points from stopping receivers who have the ball.' },
};
for (const key in SKILLS) SKILLS[key].at ||= PARTS.filter(x => x.skills.includes(key)).flatMap(x => x.at);

// What a skill adds to a part in one season. Takeaways are in two parts: see their text above.
const ON_THE_LINE = ['EDGE', 'IDL', 'T', 'G', 'C', 'TE'];
const skillIn = (part, key, season) => key === 'def_take' && ON_THE_LINE.includes(season.pos) !== (part.key === 'prush') ? 0 : season[key] || 0;

// Does a position have this part or skill? Before 1950 most players went both ways, so there everybody has them all.
const hasPart = (x, pos, span) => !(span?.to < x.from)
  && (!x.at || pos === 'All' || span?.to < 1950 || x.at.some(g => pos === 'No QB' ? g !== 'QB' : g === pos));

// The seasons of all players are in 64 files.
const playerFiles = new Map();
function loadDetail(p) {
  if (!playerFiles.has(p.file)) {
    playerFiles.set(p.file, getJson(`data/players/${p.file}.json`).catch(e => { playerFiles.delete(p.file); throw e; }));
  }
  return playerFiles.get(p.file).then(all => all[p.id]);
}

// ── Where career WAR comes from ──
// What is in WAR besides the parts
const OTHERS = [
  ['time', 'Playing time', 'Compared with a replacement on the same plays: someone signed off the street'],
  ['league', 'League strength', 'Cost for seasons in a league that was easier to stand out in'],
  ['military', 'Military service', 'Estimate for time lost to war'],
  ['two_way', 'Two-way years', 'Before 1950 nearly everybody played offense and defense. The two are counted as one job'],
];
// Round so the figures shown add up to the total shown.
function addUp(values, total, digits) {
  const unit = 10 ** digits, out = values.map(v => Math.floor(v * unit + 1e-9));
  const order = values.map((v, i) => [v * unit - out[i], i]).sort((a, b) => b[0] - a[0]);
  let left = Math.round(Number(total.toFixed(digits)) * unit) - out.reduce((a, b) => a + b, 0);
  for (let k = 0; left && order.length; k++) { out[order[k % order.length][1]] += Math.sign(left); left -= Math.sign(left); }
  return out.map(v => v / unit);
}
// Each line is [wins, points] in the file; points = wins times the points a win took that season. w and pts are the figures to show.
function winLines(p, detail) {
  const b = detail.bridge, lines = [...PARTS.map(x => [x.key, x.label]), ...OTHERS]
    .filter(([key]) => b[key] && (Math.abs(b[key][0]) >= 0.05 || Math.abs(b[key][1]) >= 1));
  const wins = addUp(lines.map(([key]) => b[key][0]), p.career_war, 1);
  return lines.map(([key, label, note], i) => ({ key, label, note, wins: b[key][0], w: wins[i], pts: Number(b[key][1].toFixed(0)) }));
}
