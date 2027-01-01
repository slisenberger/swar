/* Shared code for the sWAR site. */
'use strict';

const $ = id => document.getElementById(id);
const AMPLITUDE = 3;        // extra weight on the best seasons in the published score
const FIRST_YEAR = window.SPORT?.firstYear ?? 1871;
const isPhone = () => matchMedia('(max-width: 760px)').matches;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// ── Sports: one line each, and the folder its pages are in. The switch in the bar leads to the same page of the other sport ──
const SPORTS = [
  { name: 'Baseball', folder: '' },
  { name: 'Football', folder: 'football/' },
];
function drawSports() {
  const here = window.SPORT?.folder ?? '', page = location.pathname.split('/').pop();
  const same = /^(leaderboards|compare|methodology)\.html$/.test(page) ? page : 'explorer.html';
  const bar = document.querySelector('.sports');
  if (!bar) return;  // a page a phone had kept from before there was a switch
  bar.innerHTML = SPORTS.map(s =>
    `<a href="${here && '../'}${s.folder}${same}"${s.folder === here ? ' aria-current="true"' : ''}>${s.name}</a>`).join('');
}

// ── Data ──
async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ': ' + r.status);
  return r.json();
}

// LISTED is the published ranking. PLAYERS is what the page shows: the same, or with seasons in Japan counted.
let LISTED = [], PLAYERS = [], LAST_YEAR = 0;
const BY_ID = new Map();
function usePlayers(list) {
  PLAYERS = list;
  BY_ID.clear();
  for (const p of list) BY_ID.set(p.id, p);
}
async function loadPlayers() {
  const data = await getJson('data/rankings.json');
  LISTED = data.players;
  for (const p of LISTED) p.search = searchKeys([p.name, ...p.aliases]);
  LAST_YEAR = Math.max(...LISTED.map(p => p.year_end));
  usePlayers(japan ? await loadJapan() : LISTED);
  return data;
}

// A season's `credit` is the part of its WAR estimated for military service.
const notPlayed = s => !!s.credit && s.credit === s.war;
const partCredit = s => s.credit ? ` <small class="dim" title="Estimated for the part of the season in military service">(${num(s.credit)} est.)</small>` : '';

// Season WARs are a second file so the first table does not wait for them.
let seasonsPromise = null;
function loadSeasons() {
  return seasonsPromise ||= getJson('data/seasons.json').then(all => {
    for (const p of LISTED) {
      p.seasons = (all[p.id] || []).map(([year, war, credit, playoffs, twoWay, passing]) => ({ year, war, credit: credit || 0, playoffs, twoWay, passing }));
    }
  }).catch(e => { seasonsPromise = null; throw e; });
}

// WAR from pitching alone, by season: Map of player id to { year, war, main }.
// main: pitching was his job that year.
let pitchingPromise = null;
function loadPitching() {
  return pitchingPromise ||= getJson('data/pitching_seasons.json').then(all =>
    new Map(Object.entries(all).map(([id, rows]) => [id, rows.map(([year, war, main]) => ({ year, war, main: !!main }))]))
  ).catch(e => { pitchingPromise = null; throw e; });
}

// Component runs for a span of years: Map of player id to summed stats.
const yearFiles = new Map();
async function loadSpan(from, to) {
  const years = [];
  for (let y = from; y <= to; y++) {
    if (!yearFiles.has(y)) {
      yearFiles.set(y, getJson(`data/years/${y}.json`).catch(e => { yearFiles.delete(y); throw e; }));
    }
    years.push(yearFiles.get(y).then(rows => [y, rows]));
  }
  return Promise.all(years);
}
function sumSpan(files) {
  const out = new Map();
  for (const [, rows] of files) {
    for (const pid in rows) {
      const sum = out.get(pid) || out.set(pid, {}).get(pid);
      for (const k in rows[pid]) if (rows[pid][k] != null) sum[k] = (sum[k] || 0) + rows[pid][k];
    }
  }
  return out;
}

// ── Seasons in Japan: left out unless the address has japan=1, which every link then passes on ──
let japan = !window.SPORT && new URLSearchParams(location.search).get('japan') === '1';
function withJapan(url) {
  const [path, hash] = url.split('#'), bare = path.replace(/([?&])japan=1(&|$)/, '$1').replace(/[?&]$/, '');
  return bare + (japan ? (bare.includes('?') ? '&' : '?') + 'japan=1' : '') + (hash ? '#' + hash : '');
}
function setJapan(on) {
  japan = on;
  for (const a of document.querySelectorAll('a[href]')) {
    const url = a.getAttribute('href');
    if (/^(explorer|leaderboards|compare|player|methodology)\.html/.test(url)) a.setAttribute('href', withJapan(url));
  }
}
function reloadWithJapan(on) {
  const u = new URL(location.href);
  if (on) u.searchParams.set('japan', '1'); else u.searchParams.delete('japan');
  location.href = u;
}
const CAREER = { wraa: 'career_bat_runs', fielding: 'career_field_runs', baserunning: 'career_br_runs', pos_adj: 'career_pos_adj', pitch_runs: 'career_pitch_runs' };
const JAPAN_NOTE = 'Seasons in Japan are counted on every page. They are an estimate, least certain before 1970. <a href="methodology.html?japan=1#japan">How they are converted</a>. Data: ProEyeKyuu, npbdata and the Nippon Baseball Data Repository.';
let japanPromise = null;
// The ranking with every career in Japan added and totalled again.
function loadJapan() {
  return japanPromise ||= Promise.all([getJson('data/japan.json'), loadSeasons()]).then(([data]) => {
    const all = new Map(LISTED.map(p => [p.id, { ...p }]));
    for (const [id, d] of Object.entries(data.players)) all.set(id, addJapan(id, all.get(id), d));
    // The same floor as the main list: more than 5 career WAR.
    return [...all.values()].filter(p => !p.extra || p.career_war > 5).sort((a, b) => b.score - a.score).map((p, i) => Object.assign(p, { rank: i + 1 }));
  }).catch(e => { japanPromise = null; throw e; });
}
function addJapan(id, listed, d) {
  const season = home => ([year, war, wraa, fielding, baserunning, pos_adj, pitch_runs, pos, war_pitch, rpw]) =>
    ({ year, war, wraa, fielding, baserunning, pos_adj, pitch_runs, pos, war_pitch, rpw, credit: 0, home });
  const p = listed || { id, name: d.name, primary_pos: d.pos, is_pitcher: d.pos === 'P', birth_year: d.born, unlisted: true, seasons: [], dwar: 0, war_credit: 0, search: searchKeys([d.name]) };
  const extra = [...d.japan.map(season(false)), ...(d.home || []).map(season(true))];
  const seasons = oneRowPerYear([...p.seasons, ...extra]), wars = seasons.map(s => s.war).sort((a, b) => b - a);
  const sum = list => list.reduce((a, b) => a + b, 0), best = n => sum(wars.slice(0, n));
  const first = seasons[0].year, last = seasons[seasons.length - 1].year;
  const q = { ...p, extra, seasons, years: `${first}-${last}`, year_start: first, year_end: last,
    japan: d.japan.length, japan_war: sum(d.japan.map(s => s[1])), japan_only: !listed && !d.home, japan_bridge: d.bridge, japan_stats: d.stats,
    career_war: sum(wars), best_season: wars[0], apex3: best(3), prime7: best(7), era11: best(11), score: scoreOf(wars),
    dwar: p.dwar + (d.bridge.fielding || 0) + (d.bridge.position || 0) };
  for (const k in CAREER) q[CAREER[k]] = (p[CAREER[k]] || 0) + sum(extra.map(s => s[k]));
  return q;
}
// A man who changed leagues in midseason has two rows for that year.
function oneRowPerYear(list) {
  const years = new Map();
  for (const s of list) {
    const t = years.get(s.year);
    years.set(s.year, t ? { ...t, war: t.war + s.war, credit: (t.credit || 0) + (s.credit || 0), home: t.home === false && s.home === false ? false : undefined } : s);
  }
  return [...years.values()].sort((a, b) => a.year - b.year);
}
// A line under the page heading.
function noteBar(html) {
  const bar = document.createElement('div');
  bar.className = 'controls';
  bar.id = 'japan-note';
  bar.innerHTML = `<span>${html}</span>`;
  document.querySelector('.head').after(bar);
  bar.querySelector('button')?.addEventListener('click', () => reloadWithJapan(!japan));
}

// Best seasons count extra: 4x for the best, fading to 1x.
function scoreOf(warsBestFirst, amplitude = AMPLITUDE) {
  return warsBestFirst.reduce((sum, w, i) => sum + w * (1 + amplitude * Math.exp(-i / 5)), 0);
}

// ── Search: ignores accents, punctuation, spacing and word order ──
function plain(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.'\u2019]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function searchKeys(names) {
  return names.map(n => ({ words: plain(n).split(' '), joined: plain(n).replace(/ /g, '') }));
}
function matches(p, query) {
  const words = query.split(' '), joined = query.replace(/ /g, '');
  return p.search.some(k => k.joined.includes(joined) || words.every(w => k.words.some(kw => kw.startsWith(w))));
}
function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    }
    row = next;
  }
  return row[b.length];
}
// Returns matching players in rank order, or the closest name if there are none.
function findPlayers(text, pool = PLAYERS) {
  const query = plain(text);
  if (!query) return { found: pool };
  let found = pool.filter(p => matches(p, query));
  if (!found.length && /\b(jr|sr)\b/.test(query)) {
    const bare = query.replace(/\b(jr|sr)\b/g, '').replace(/ +/g, ' ').trim();
    if (bare) found = pool.filter(p => matches(p, bare));
  }
  if (found.length) return { found };
  const words = query.split(' ');
  let best = null, bestCost = 1 + Math.floor(query.length / 5);
  for (const p of pool) {
    for (const k of p.search) {
      const cost = words.reduce((sum, w) => sum + Math.min(...k.words.map(kw => editDistance(w, kw))), 0);
      if (cost < bestCost) { best = p; bestCost = cost; }
    }
  }
  return { found: [], suggestion: best };
}

// Turns a text input inside .picker into a player chooser.
function attachPicker(input, onPick, exclude = () => false) {
  const list = document.createElement('ul');
  list.id = input.id + '-list';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  input.parentElement.append(list);
  for (const [k, v] of Object.entries({ role: 'combobox', autocomplete: 'off', 'aria-expanded': 'false', 'aria-controls': list.id })) {
    input.setAttribute(k, v);
  }
  let items = [], active = 0;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); };
  const pick = p => { input.value = ''; close(); onPick(p); };
  const draw = () => {
    const hit = findPlayers(input.value);
    items = (hit.suggestion ? [hit.suggestion] : hit.found).filter(p => !exclude(p)).slice(0, 8);
    if (!plain(input.value)) return close();
    active = 0;
    list.innerHTML = (hit.suggestion ? '<li class="none">Did you mean:</li>' : items.length ? '' : '<li class="none">No ranked player by that name</li>')
      + items.map((p, i) => `<li role="option" id="${list.id}-${i}" data-i="${i}">${esc(p.name)}<span>#${p.rank} · ${p.years}</span></li>`).join('');
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    mark();
  };
  const mark = () => {
    list.querySelectorAll('[data-i]').forEach((li, i) => li.setAttribute('aria-selected', i === active));
    if (items.length) input.setAttribute('aria-activedescendant', `${list.id}-${active}`);
  };
  input.addEventListener('input', draw);
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') close();
    if (list.hidden || !items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
      mark();
    }
    if (e.key === 'Enter') { e.preventDefault(); pick(items[active]); }
  });
  list.addEventListener('mousedown', e => {
    e.preventDefault();
    const li = e.target.closest('[data-i]');
    if (li) pick(items[li.dataset.i]);
  });
  input.addEventListener('blur', close);
}

// ── Formatting ──
function num(v, digits = 1) {
  if (v == null || Number.isNaN(v)) return '\u2014';
  const s = v.toFixed(digits);
  return Number(s) === 0 ? s.replace('-', '') : s.replace('-', '\u2212');
}
const signed = (v, digits = 1) => (v != null && Number(v.toFixed(digits)) > 0 ? '+' : '') + num(v, digits);
const tone = v => (v == null || Math.abs(v) <= 0.5 ? 'dim' : v > 0 ? 'pos' : 'neg');
const runs = v => `<td class="${tone(v)}">${num(v, 0)}</td>`;
function flags(p, military = true) {
  return (window.SPORT?.flags(p) ?? '') + (p.nlb_seasons ? '<span class="flag flag-nlb" title="Played in the Negro Leagues">NLB</span>' : '')
    + (military && p.war_credit > 0 ? '<span class="flag flag-wc" title="Includes an estimate for time lost to military service">WC</span>' : '')
    + (p.japan ? `<span class="flag flag-jp" title="Seasons in Japan, and the WAR they add">JPN${p.japan_only ? '' : ' ' + signed(p.japan_war)}</span>` : '');
}
const playerUrl = p => withJapan(`player.html?id=${encodeURIComponent(p.id)}`);
const posLabel = p => p.two_way ? (p.is_pitcher ? 'P/Bat' : p.primary_pos + '/P') : p.primary_pos;

// ── Position filter ──
const POSITIONS = window.SPORT?.positions ?? ['All', 'C', '1B', '2B', 'SS', '3B', 'OF', 'P'];
const OUTFIELD = new Set(['OF', 'LF', 'CF', 'RF']);
function playsAt(p, pos) {
  if (!pos || pos === 'All') return true;
  if (window.SPORT) return SPORT.playsAt(p, pos);
  if (pos === 'P') return p.is_pitcher || p.two_way;
  return pos === 'OF' ? OUTFIELD.has(p.primary_pos) : p.primary_pos === pos;
}
function pills(el, options, current, onPick) {
  el.innerHTML = options.map(o => {
    const [value, label] = Array.isArray(o) ? o : [o, o];
    return `<button type="button" class="pill" data-v="${value}" aria-pressed="${value === current}">${label}</button>`;
  }).join('');
  el.onclick = e => {
    const b = e.target.closest('[data-v]');
    if (b) onPick(b.dataset.v);
  };
}

// ── Year range inputs: a value counts only once it is a full year ──
function yearRange() {
  const read = id => { const v = parseInt($(id).value, 10); return v >= FIRST_YEAR && v <= LAST_YEAR ? v : null; };
  let from = read('from'), to = read('to');
  if (from == null && to == null) return null;
  from ??= FIRST_YEAR; to ??= LAST_YEAR;
  return from <= to ? { from, to } : { from: to, to: from };
}

const spanText = r => r.from === r.to ? String(r.from) : `${r.from}\u2013${r.to}`;

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// ── Canvas ──
function openCanvas(canvas, height) {
  const width = canvas.parentElement.clientWidth, dpr = devicePixelRatio || 1;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.height = height + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.font = '11px ' + getComputedStyle(document.body).fontFamily;
  return { ctx, width };
}
function niceStep(range, ticks, least = 1) {
  const mag = 10 ** Math.floor(Math.log10(range / ticks)), r = range / ticks / mag;
  return Math.max(least, (r <= 1.5 ? 1 : r <= 3.5 ? 2 : r <= 7.5 ? 5 : 10) * mag);
}

drawSports();
setJapan(japan);
addEventListener('keydown', e => {
  if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && $('search')) {
    e.preventDefault();
    $('search').focus();
  }
});
