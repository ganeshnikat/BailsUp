
const KEY = 'cricketMatch.v3';
const $ = id => document.getElementById(id);
let match = null;   // everything is derived from this, so undo and resume stay correct
let pending = null; // list of 'wd', 'nb', 'b', 'lb' and 'w' waiting for the runs, such as ['nb', 'b']
let view = 'match'; // 'match', 'summary' or 'details'
let previous = 'match';

const battingTeam = (i, m = match) => i === 0 ? m.first : 1 - m.first;
const maxWickets = (m = match) => m.wicketLimit ? m.wicketLimit : m.single ? m.players : m.players - 1;
const rate = t => t.balls ? (t.runs * 6 / t.balls).toFixed(2) : '0.00';
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const overText = b => `${Math.floor(b / 6)}.${b % 6}`;

function totals(i, m = match) {
  const t = { runs: 0, wickets: 0, balls: 0, overs: [[]] };
  for (const e of m.log[i]) {
    t.runs += e.runs;
    if (e.how) t.wickets++;
    const over = t.overs[t.overs.length - 1];
    over.push(e);
    if (e.kind !== 'wd' && e.kind !== 'nb') {
      t.balls++;
      if (t.balls % 6 === 0) t.overs.push([]);
    }
  }
  return t;
}

const target = (m = match) => m.target || totals(0, m).runs + 1;

function isOver(i) {
  const t = totals(i);
  return match.noResult || match.ended[i] || t.wickets >= maxWickets() || t.balls >= match.overs * 6 ||
    (i === 1 && t.runs >= target());
}

// 0 or 1 is the winning team, -1 is a tie, -2 is no result
function winner(m) {
  if (m.noResult) return -2;
  const diff = target(m) - 1 - totals(1, m).runs;
  if (diff === 0 && m.supers?.length) return winner(m.supers.at(-1));
  return diff === 0 ? -1 : battingTeam(diff < 0 ? 1 : 0, m);
}

function result(m = match) {
  const t = totals(1, m), diff = target(m) - 1 - t.runs, w = winner(m);
  if (m.noResult) return 'No result';
  if (diff === 0) {
    if (!m.supers?.length) return m.superNo ? 'Tied' : 'Match tied';
    const name = m.supers.length > 1 ? `super over ${m.supers.length}` : 'the super over';
    return `Match tied. ${w < 0 ? `${name[0].toUpperCase()}${name.slice(1)} was tied too` : `${m.teams[w]} won ${name}`}`;
  }
  return `${m.teams[w]} won by ${diff < 0 ? plural(maxWickets(m) - t.wickets, 'wicket') : plural(diff, 'run')}`;
}

const finished = () => !!match.noResult || (match.inn === 1 && isOver(1));
const lastInnings = m => m.noResult ? m.inn : 1;

// runs to the batter, and runs against the bowler
const offBat = e => e.kind === 'run' || (e.kind === 'nb' && !e.off) ? e.extra : 0;
const conceded = e => e.kind === 'b' || e.kind === 'lb' ? 0 : e.off ? e.runs - e.extra : e.runs;

// the ball after a no-ball; a wide does not use it up
function isFreeHit(i) {
  const last = match.log[i].findLast(e => e.kind !== 'wd');
  return !!match.freeHit && last?.kind === 'nb' && !isOver(i);
}

// A super over is a one-over match of its own. While it is played it is `match`, with the
// tied match inside it as `superOf`. Once over, it moves into the tied match's `supers` list.
const supersOf = m => (m.supers || []).map(s => ({ ...s, names: m.names }));
const superName = m => `Super over${m.superNo > 1 ? ` ${m.superNo}` : ''}`;
function startSuper() {
  const last = match.supers?.at(-1) || match;
  match = {
    teams: match.teams, names: match.names, players: match.players, single: match.single, simple: match.simple, freeHit: match.freeHit,
    wide: match.wide, noball: match.noball, overs: 1, wicketLimit: Math.min(2, maxWickets()),
    first: battingTeam(1, last), // the side that batted second goes first
    total: 1, results: [], target: 0, inn: 0, log: [[], []], now: [blank(), blank()], ended: [false, false],
    superNo: (match.supers?.length || 0) + 1, superOf: match
  };
}
function reopenSuper() {
  const supers = supersOf(match), last = supers.pop();
  match = { ...last, superOf: { ...match, supers } };
}
function settle() {
  if (!finished()) return;
  if (match.superOf) {
    const { superOf, ...played } = match;
    match = { ...superOf, supers: [...(superOf.supers || []), played] };
  }
  view = 'summary';
}
// run something as if another match were the current one
function within(m, work) {
  const keep = match;
  match = m;
  try { return work(); } finally { match = keep; }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(match));
    $('saved').textContent = 'Saved on this device';
  } catch {
    $('saved').textContent = 'Not saved. Keep this tab open.';
  }
}

const label = e => {
  const name = { run: '', wd: 'Wd', nb: 'Nb', b: 'B', lb: 'Lb' }[e.kind];
  const text = e.kind === 'run' ? String(e.extra) : e.extra ? `${name}+${e.extra}${e.off || ''}` : name;
  return !e.how ? text : text === '0' ? 'W' : `W ${text}`;
};
const player = (team, k, m = match) => m.names[team][k] ?? `Player ${k + 1}`;
const roster = (text, size, team) => {
  const list = text.split('\n').map(x => x.trim()).filter(Boolean);
  return Array.from({ length: size }, (_, k) => list[k] || `${team} ${k + 1}`);
};
const nameErrors = (text, size, team) => {
  const typed = text.split('\n').map(x => x.trim()).filter(Boolean), errors = [];
  // the full roster also catches a typed name that matches a default one, like "Team A 3"
  const all = (typed.length < size && size <= 30 ? roster(text, size, team) : typed).map(x => x.toLowerCase());
  if (new Set(all).size !== all.length) errors.push(`${team} has the same player name twice.`);
  if (typed.length > size) errors.push(`${team} has more names than players per side.`);
  return errors;
};
const KINDS = { wd: 'Wide', nb: 'No ball', b: 'Bye', lb: 'Leg bye', w: 'Wicket' };
const pendingName = () => Object.keys(KINDS).filter(k => pending.includes(k)).map(k => KINDS[k]).join(' + ');
const blank = () => ({ s: null, n: null, b: null });

function el(tag, text, cls) {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
const chips = balls => balls.map(e => el('span', label(e), 'ball ' + (e.how ? 'w' : e.kind !== 'run' ? e.kind : `r${e.extra}`)));

function nameCell(name, note) {
  const n = document.createDocumentFragment();
  n.append(el('b', name), el('small', note));
  return n;
}
function table(rows) {
  const t = document.createElement('table');
  rows.forEach((r, i) => {
    const tr = t.insertRow();
    r.forEach(v => {
      const cell = el(i ? 'td' : 'th', v instanceof Node ? '' : v);
      if (v instanceof Node) cell.append(v);
      tr.append(cell);
    });
  });
  return t;
}

function stats(n, m) {
  const bat = new Map(), bowl = new Map(), extras = { wd: 0, nb: 0, b: 0, lb: 0 };
  const field = 1 - battingTeam(n, m);
  const batter = k => bat.get(k) || bat.set(k, { r: 0, b: 0, f: 0, x: 0, out: 'not out' }).get(k);
  for (const e of m.log[n]) {
    const { s, n: other, b } = e.p;
    const w = bowl.get(b) || bowl.set(b, { balls: 0, r: 0, w: 0, m: 0 }).get(b);
    const bt = batter(s);
    if (other !== null) batter(other);
    const hit = offBat(e);
    bt.r += hit;
    if (e.kind !== 'wd') bt.b++;
    if (hit === 4) bt.f++;
    if (hit === 6) bt.x++;
    if (e.kind === 'wd') extras.wd += e.runs;
    else if (e.kind === 'nb') {
      extras.nb += e.runs - e.extra;
      if (e.off) extras[e.off] += e.extra;
    }
    else if (e.kind !== 'run') extras[e.kind] += e.runs;
    w.r += conceded(e);
    if (e.kind !== 'wd' && e.kind !== 'nb') w.balls++;
    if (e.how) {
      const by = e.fielder === null ? '' : player(field, e.fielder, m);
      const name = player(field, b, m);
      batter(e.out).out = e.how === 'Run out' ? `run out (${by})`
        : e.how === 'Caught' ? `c ${by} b ${name}`
        : e.how === 'Stumped' ? `st ${by} b ${name}`
        : `${e.how.toLowerCase()} b ${name}`;
      if (e.how !== 'Run out') w.w++;
    }
  }
  (m.now[n].hurt || []).forEach(k => { batter(k).out = 'retired hurt'; });
  // maiden: one bowler, six legal balls, no runs against the bowler
  totals(n, m).overs.forEach(o => {
    const legal = o.filter(e => e.kind !== 'wd' && e.kind !== 'nb').length;
    if (legal === 6 && o.every(e => e.p.b === o[0].p.b && !conceded(e))) bowl.get(o[0].p.b).m++;
  });
  return { bat, bowl, extras };
}

let oversOpen = false; // remembered, because the scorecard is redrawn after every ball
function card(m, upTo = lastInnings(m)) {
  const nodes = [];
  for (let n = m.target ? 1 : 0; n <= upTo; n++) {
    const t = totals(n, m), team = battingTeam(n, m);
    nodes.push(el('h4', `${m.teams[team]} ${t.runs}/${t.wickets} (${overText(t.balls)} ov, run rate ${rate(t)})`));
    const overs = document.createElement('details');
    overs.open = oversOpen;
    overs.append(el('summary', 'Over by over'));
    overs.querySelector('summary').onclick = () => { oversOpen = !overs.open; };
    t.overs.forEach((o, k) => {
      if (!o.length) return;
      const row = el('div', '', 'overline');
      row.append(el('span', `Over ${k + 1}: ${o.reduce((sum, e) => sum + e.runs, 0)} runs`), ...chips(o));
      overs.append(row);
    });
    if (m.simple) { if (t.overs[0].length) nodes.push(overs); continue; }
    const { bat, bowl, extras: x } = stats(n, m);
    nodes.push(table([['Batter', 'R', 'B', '4s', '6s', 'SR'], ...[...bat].map(([k, p]) =>
      [nameCell(player(team, k, m), p.out), p.r, p.b, p.f, p.x, p.b ? (p.r * 100 / p.b).toFixed(1) : '-'])]));
    nodes.push(el('p', `Extras ${x.wd + x.nb + x.b + x.lb} (wd ${x.wd}, nb ${x.nb}, b ${x.b}, lb ${x.lb})`));
    nodes.push(table([['Bowler', 'O', 'M', 'R', 'W', 'Econ'], ...[...bowl].map(([k, p]) =>
      [player(1 - team, k, m), overText(p.balls), p.m, p.r, p.w, p.balls ? (p.r * 6 / p.balls).toFixed(2) : '-'])]));
    if (t.overs[0].length) nodes.push(overs);
  }
  supersOf(m).forEach(s => nodes.push(el('h3', `${superName(s)}: ${result(s)}`), ...card(s)));
  if (m.superOf) nodes.push(el('h3', 'Main match'), ...card(m.superOf));
  return nodes;
}

// adds up each player by team and number, so a rename part way through a series keeps one total
function tally(list, batting, bowling) {
  const total = new Map();
  const add = (t, k, v) => {
    const key = `${t}-${k}`;
    if (!total.has(key)) total.set(key, [`${player(t, k)} (${match.teams[t]})`, 0]);
    total.get(key)[1] += v;
  };
  list.forEach(m => [0, 1].forEach(n => {
    const team = battingTeam(n, m), { bat, bowl } = stats(n, m);
    if (batting) bat.forEach((p, k) => add(team, k, batting(p)));
    if (bowling) bowl.forEach((p, k) => add(1 - team, k, bowling(p)));
  }));
  return [...total.values()].sort((x, y) => y[1] - x[1]);
}

function leaders(list) {
  if (match.simple) return [];
  return [table([['Top run scorers', 'Runs'], ...tally(list, p => p.r, null).slice(0, 3)]),
    table([['Top wicket takers', 'Wickets'], ...tally(list, null, p => p.w).slice(0, 3)])];
}

const played = () => match.superOf ? match.superOf.results : finished() ? [...match.results, match] : match.results;

function seriesNodes() {
  if (match.superOf) return within({ ...match.superOf, inn: 0, ended: [false, false] }, seriesNodes); // this match is still undecided
  if (match.total < 2) return [];
  const list = played(), wins = [0, 0], runs = [0, 0], lost = [0, 0];
  let ties = 0, none = 0;
  list.forEach(m => {
    const w = winner(m);
    if (w === -2) none++; else if (w < 0) ties++; else wins[w]++;
    for (let n = 0; n < 2; n++) {
      const t = totals(n, m);
      runs[battingTeam(n, m)] += t.runs;
      lost[battingTeam(n, m)] += t.wickets;
    }
  });
  const over = list.length === match.total;
  const lead = wins[0] > wins[1] ? 0 : wins[1] > wins[0] ? 1 : -1;
  const head = over
    ? (lead < 0 ? 'Series drawn' : `${match.teams[lead]} won the series ${wins[lead]}-${wins[1 - lead]}`)
    : `Series after ${list.length} of ${match.total} matches`;
  return [el('h3', head),
    ...[0, 1].map(n => el('p', `${match.teams[n]}: ${plural(wins[n], 'win')}, ${plural(runs[n], 'run')}, ${plural(lost[n], 'wicket')} lost`)),
    el('p', `Ties: ${ties}${none ? `, no result: ${none}` : ''}`), ...leaders(list),
    ...list.map((m, k) => el('p', `Match ${k + 1}: ${result(m)}`))];
}

function fill(id, team, current, hide = [], note = () => '') {
  const options = match.names[team].map((name, k) => new Option(name + note(k), k)).filter(o => !hide.includes(Number(o.value)));
  $(id).replaceChildren(new Option('Choose', ''), ...options);
  $(id).value = current ?? '';
}

const hurt = () => match.now[match.inn].hurt || [];
// a batter who retired hurt is not available until picked again
const alone = () => match.single && totals(match.inn).wickets + hurt().length >= match.players - 1;
const ready = () => {
  const c = match.now[match.inn];
  return match.simple || (c.s !== null && c.b !== null && (alone() || c.n !== null));
};

function crease() {
  const i = match.inn, team = battingTeam(i), c = match.now[i], t = totals(i);
  const gone = match.log[i].filter(e => e.how).map(e => e.out);
  // whoever finished the last completed over cannot bowl any part of this one
  const lastOver = t.overs.length > 1 ? t.overs.at(-2).at(-1).p.b : null;
  const away = k => hurt().includes(k) ? ' (retired hurt)' : '';
  fill('s', team, c.s, [...gone, c.n], away);
  fill('n', team, c.n, [...gone, c.s], away);
  const resting = match.players > 1 ? [lastOver] : [];
  // part of an over counts as a whole one
  const used = k => t.overs.slice(0, -1).filter(o => o.some(e => e.p.b === k)).length;
  const everyone = match.names[1 - team].map((_, k) => k);
  const full = match.maxOvers ? everyone.filter(k => used(k) >= match.maxOvers) : [];
  // if nobody is left within the limit, allow anyone rather than stop the match
  const stuck = everyone.every(k => resting.includes(k) || full.includes(k));
  fill('b', 1 - team, c.b, stuck ? resting : [...resting, ...full],
    k => match.maxOvers ? ` (${used(k)} of ${match.maxOvers})` : '');
  $('swap').hidden = alone();
  $('n').parentElement.hidden = alone() && !hurt().length; // still shown so a retired batter can come back
  $('hurtS').disabled = c.s === null;
  $('hurtN').disabled = c.n === null;
  $('crease').hidden = $('live').hidden = match.simple || isOver(i);
  if (!match.simple) {
    const { bat, bowl } = stats(i, match);
    const line = (name, figures, cls) => {
      const row = el('div', '', `who ${cls}`);
      row.append(el('span', name), el('b', figures));
      return row;
    };
    const batter = (k, star) => line(`${player(team, k)}${star}`, `${bat.get(k)?.r ?? 0} (${bat.get(k)?.b ?? 0})`, star ? 'on' : '');
    const w = bowl.get(c.b);
    $('live').replaceChildren(
      ...(c.s === null ? [] : [batter(c.s, ' *')]), ...(c.n === null ? [] : [batter(c.n, '')]),
      ...(c.b === null ? [] : [line(`Bowling: ${player(1 - team, c.b)}`, `${overText(w?.balls ?? 0)}-${w?.m ?? 0}-${w?.r ?? 0}-${w?.w ?? 0}`, 'bowling')]));
  }
  $('editNames').hidden = match.simple;
}

function render() {
  $('setup').hidden = !!match || !$('tossScreen').hidden || !$('past').hidden; // stay on the open screen when redrawing
  for (const id of ['match', 'summary', 'details']) $(id).hidden = !match || view !== id;
  if (!match) return;
  const i = match.inn, t = totals(i), done = isOver(i);
  $('title').textContent = (match.superOf ? `${superName(match)}: ` : match.total > 1 ? `Match ${match.results.length + 1} of ${match.total}: ` : '') + `${match.teams[battingTeam(i)]} batting`;
  $('score').textContent = `${t.runs}/${t.wickets}`;
  let info = `${overText(t.balls)} of ${match.overs} overs. Run rate ${rate(t)}`;
  if (i === 1) {
    info += `. Target ${target()}`;
    if (!done) info += `. Need ${target() - t.runs} from ${match.overs * 6 - t.balls} balls. Required rate ${((target() - t.runs) * 6 / (match.overs * 6 - t.balls)).toFixed(2)}`;
  }
  $('info').replaceChildren(...statBoxes(i));

  const newOver = t.balls > 0 && t.balls % 6 === 0 && !t.overs.at(-1).length;
  let status = '';
  if (done) status = finished() ? result() : `Innings over. Target ${target()}`;
  else if (!ready() && !pending) status = (newOver ? `Over ${t.balls / 6} complete. ` : '') + 'Choose the batters and bowler';
  else if (pending) status = `${pendingName()}: ${pending.length === 1 && pending[0] === 'nb' ? 'tap runs, or Bye / Leg bye' : pending.length > 1 ? 'tap runs' : 'tap runs, Dot for none'}`;
  else if (isFreeHit(i)) status = 'FREE HIT: only a run out counts';
  else if (alone()) status = 'Last player batting alone';
  $('status').textContent = status;
  $('status').classList.toggle('free', isFreeHit(i));

  const shown = newOver ? t.overs.at(-2) : t.overs.at(-1);
  const left = done ? 0 : 6 - shown.filter(e => e.kind !== 'wd' && e.kind !== 'nb').length;
  $('over').replaceChildren(...chips(shown), ...Array.from({ length: left }, () => el('span', '', 'ball empty')));
  $('choosePlayers').hidden = done || ready();
  if (done || !ready()) $('wicket').hidden = true;
  document.querySelectorAll('#pad button:not(#undo)').forEach(b => { // locked while the wicket form is open
    b.disabled = done || !ready() || !$('wicket').hidden;
    b.classList.toggle('on', !!pending?.includes(b.dataset.kind));
  });
  crease();
  $('end').hidden = done;
  $('next').hidden = !(done && i === 0) || finished();
  $('abandon').hidden = finished();
  $('next').textContent = 'Start second innings';

  $('history').replaceChildren(...card(match, i));
  $('toSummary').hidden = !finished();

  if (view === 'summary' && finished()) {
    $('resultText').textContent = result();
    $('superBox').hidden = winner(match) !== -1;
    $('superOver').textContent = match.supers?.length ? 'Play another super over' : 'Play super over';
    $('card').replaceChildren(...card(match));
    $('seriesBox').replaceChildren(...seriesNodes());
    $('nextBox').hidden = played().length >= match.total;
    $('nextFirst').replaceChildren(...match.teams.map((name, n) => new Option(name, n)));
    $('nextFirst').value = 1 - match.first;
    drawChoices();
    awards();
  }
  if (view === 'details') {
    const all = [...(match.superOf || match).results, match];
    $('detailsBody').replaceChildren(...seriesNodes(), ...all.flatMap((m, k) => [
      el('h3', `Match ${k + 1}: ${m !== match || finished() ? result(m) : 'in progress'}`),
      ...card(m, m.inn)
    ]));
  }
}

function addBall(kind, taken, wicket = {}) {
  const i = match.inn, c = match.now[i], p = { ...c };
  const penalty = kind === 'wd' ? match.wide : kind === 'nb' ? match.noball : 0;
  match.log[i].push({ kind, extra: taken, runs: taken + penalty, p, ...wicket });
  delete c.prior;
  if (taken % 2 && !alone()) [c.s, c.n] = [c.n, c.s];
  const t = totals(i);
  if (kind !== 'wd' && kind !== 'nb' && t.balls % 6 === 0) {
    if (!alone()) [c.s, c.n] = [c.n, c.s];
    c.b = null;
  }
  if (wicket.how) {
    if (c.s === wicket.out) c.s = null;
    else c.n = null;
    if (alone()) { c.s = c.s ?? c.n; c.n = null; }
  }
  pending = null;
  settle();
  save(); render();
  if (view === 'summary') scrollTo(0, 0);
  const hit = kind === 'run' || (kind === 'nb' && !wicket.off) ? taken : 0;
  if (wicket.how) celebrate('WICKET!', 'out');
  else if (hit === 4) celebrate('FOUR!', 'four');
  else if (hit === 6) celebrate('SIX!', 'six');
  setTimeout(ask, wicket.how || hit >= 4 ? 1200 : 0);
}

function ask() {
  const box = $('pick');
  const open = match && view === 'match' && !match.simple && !isOver(match.inn);
  const c = open && match.now[match.inn];
  const k = !open ? null : c.s === null ? 's' : c.n === null && !alone() ? 'n' : c.b === null ? 'b' : null;
  if (!k) { if (box.open) box.close(); return; }
  $('pickTitle').textContent = { s: 'Who is on strike?', n: 'Who is the non-striker?', b: 'Who is bowling?' }[k];
  const options = [...$(k).options].slice(1);
  // retired batters go last, so the one who just left is not the first choice
  if (k !== 'b') options.sort((x, y) => hurt().includes(Number(x.value)) - hurt().includes(Number(y.value)));
  if (k !== 'b' && options.every(o => hurt().includes(Number(o.value)))) {
    $('pickTitle').textContent += ' Nobody else is left. Bring back a retired batter, or close this and tap End innings under Match options.';
  }
  $('pickUndo').hidden = !match.log[match.inn].length;
  $('pickList').replaceChildren(...options.map(o => {
    const button = el('button', o.text);
    button.onclick = () => {
      choose(k, Number(o.value));
      ask();
    };
    return button;
  }));
  if (!box.open) box.showModal();
}
function choose(k, value) {
  const c = match.now[match.inn];
  c[k] = value;
  if (k !== 'b' && c.hurt) c.hurt = c.hurt.filter(x => x !== value);
  save(); render();
}
async function retire(k) {
  const before = match.now[match.inn];
  if (!await sure(`${player(battingTeam(match.inn), before[k])} retired hurt? They can come back later.`)) return;
  const c = match.now[match.inn] = { ...before, [k]: null, hurt: [...hurt(), before[k]], prior: before }; // prior is for Undo
  if (alone()) { c.s = c.s ?? c.n; c.n = null; }
  save(); render(); ask();
}
$('hurtS').onclick = () => retire('s');
$('hurtN').onclick = () => retire('n');
$('choosePlayers').onclick = () => ask();
$('pickLater').onclick = () => $('pick').close();
$('pickUndo').onclick = () => { $('pick').close(); $('undo').click(); };

$('pad').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.id === 'undo' || isOver(match.inn) || !ready()) return;
  if (b.dataset.kind === 'w' && !match.simple) {
    const del = pending?.find(k => k === 'wd' || k === 'nb') || '';
    pending = null;
    $('wicket').hidden = false;
    render();
    $('wDel').value = del;
    $('how').value = del === 'nb' || isFreeHit(match.inn) ? 'Run out' : del ? 'Stumped' : 'Bowled';
    $('who').value = 's'; $('wRuns').value = 0;
    fill('fielder', 1 - battingTeam(match.inn), null);
    wicketFields();
    $('wicket').scrollIntoView();
  } else if (b.dataset.kind) {
    toggle(b.dataset.kind);
    render();
  } else if (b.id === 'other') {
    $('otherTitle').textContent = `${pending ? `${pendingName()}: ` : ''}How many runs?`;
    $('otherBox').showModal();
  } else score(Number(b.dataset.run));
});
function score(runs) {
  const has = k => pending?.includes(k);
  const kind = ['wd', 'nb', 'b', 'lb'].find(has) || 'run';
  const off = kind === 'nb' && runs ? ['b', 'lb'].find(has) : undefined;
  addBall(kind, runs, { ...(off && { off }), ...(has('w') && { how: 'Out', out: -1, fielder: null }) });
}
// a wicket goes with anything, byes go with a no ball, otherwise the new choice replaces the old one
function toggle(k) {
  const list = pending || [];
  const stays = x => k === 'w' || x === 'w' || (x === 'nb' && (k === 'b' || k === 'lb'));
  const next = list.includes(k) ? list.filter(x => x !== k) : [...list.filter(stays), k];
  pending = next.length ? next : null;
}
$('otherList').append(...[5, 7, 8, 9, 10, 11].map(n => {
  const button = el('button', n);
  button.onclick = () => { $('otherBox').close(); score(n); };
  return button;
}));
$('otherCancel').onclick = () => $('otherBox').close();

function wicketFields() {
  const how = $('how').value;
  if (how !== 'Run out') $('who').value = 's';
  $('who').parentElement.hidden = $('wRuns').parentElement.hidden = how !== 'Run out';
  $('fielder').parentElement.hidden = !['Caught', 'Run out', 'Stumped'].includes(how);
  drawChoices();
}
$('how').onchange = wicketFields;

// short lists are shown as buttons; the select behind them still holds the value
function drawChoices() {
  for (const id of ['how', 'wDel', 'who', 'caller', 'first', 'nextFirst']) {
    const select = $(id);
    let box = select.nextElementSibling;
    if (!box) {
      box = el('div', '', 'chips');
      select.after(box);
      select.classList.add('swapped');
    }
    box.replaceChildren(...[...select.options].map(o => {
      const button = el('button', o.text, o.selected ? 'on' : '');
      button.type = 'button';
      button.setAttribute('aria-pressed', o.selected);
      button.onclick = () => {
        select.value = o.value;
        select.onchange?.();
        drawChoices();
        box.querySelector('.on').focus();
      };
      return button;
    }));
  }
}

$('wSave').onclick = () => {
  const how = $('how').value, del = $('wDel').value, c = match.now[match.inn];
  const needs = ['Caught', 'Run out', 'Stumped'].includes(how);
  if (del === 'nb' && how !== 'Run out') return toast('Only a run out is allowed off a no ball.');
  if (del === 'wd' && !['Run out', 'Stumped', 'Hit wicket'].includes(how)) return toast('That is not possible off a wide.');
  if (isFreeHit(match.inn) && how !== 'Run out') return toast('Free hit: only a run out is allowed.');
  if (needs && $('fielder').value === '') return toast('Choose the fielder.');
  const out = how === 'Run out' && $('who').value === 'n' && !alone() ? c.n : c.s;
  $('wicket').hidden = true;
  addBall(del || 'run', how === 'Run out' ? Math.max(0, Math.floor(Number($('wRuns').value))) : 0,
    { how, out, fielder: needs ? Number($('fielder').value) : null });
};
$('wCancel').onclick = () => { $('wicket').hidden = true; render(); };

['s', 'n', 'b'].forEach(k => $(k).onchange = () => {
  choose(k, $(k).value === '' ? null : Number($(k).value));
});
$('swap').onclick = () => {
  const c = match.now[match.inn];
  [c.s, c.n] = [c.n, c.s];
  save(); render();
};
$('saveNames').onclick = () => {
  // one box per player, so an empty box never moves another player's score
  const names = ['editA', 'editB'].map((id, n) =>
    [...$(id).querySelectorAll('input')].map((x, k) => x.value.trim() || `${match.teams[n]} ${k + 1}`));
  const errors = names.flatMap((list, n) => nameErrors(list.join('\n'), match.players, match.teams[n]));
  if (errors.length) return toast(errors.join(' '));
  // awards already chosen follow the player's new name
  const main = match.superOf || match;
  const renamed = new Map(names.flatMap((list, n) => list.map((name, k) =>
    [`${player(n, k)} (${match.teams[n]})`, `${name} (${match.teams[n]})`])));
  for (const key of ['mom', 'mos']) if (main[key]) main[key] = renamed.get(main[key]) ?? main[key];
  main.names = match.names = names;
  names.forEach((list, n) => rememberTeam(match.teams[n], list.filter((name, k) => name !== `${match.teams[n]} ${k + 1}`)));
  save(); render();
  $('editA').closest('details').open = false;
};
$('editNames').ontoggle = e => {
  if (e.target.open) ['editA', 'editB'].forEach((id, n) => $(id).replaceChildren(el('h4', match.teams[n]),
    ...match.names[n].map((name, k) => {
      const input = el('input', '');
      input.value = name;
      input.setAttribute('aria-label', `${match.teams[n]} player ${k + 1}`);
      return input;
    })));
};

$('undo').onclick = () => {
  if (!$('wicket').hidden) { $('wicket').hidden = true; return render(); }
  delete match.mom; delete match.mos;
  if (pending) { pending = null; return render(); }
  if (match.noResult) { delete match.noResult; save(); return render(); }
  if (match.supers?.length) reopenSuper();
  const i = match.inn;
  if (match.ended[i]) match.ended[i] = false;
  else if (match.now[i].prior) match.now[i] = match.now[i].prior; // a batter had retired hurt
  else if (match.log[i].length) match.now[i] = match.log[i].pop().p;
  else if (i === 1 && !match.target) match.inn = 0; // back to first innings
  else if (match.superOf) { match = match.superOf; view = 'summary'; } // super over not started yet
  save(); render();
};

$('end').onclick = async () => {
  if (!await sure('End this innings?')) return;
  match.ended[match.inn] = true;
  pending = null;
  settle();
  save(); render();
  if (view === 'summary') scrollTo(0, 0);
};

$('abandon').onclick = async () => {
  if (!await sure(match.superOf ? 'Abandon this super over? It will not be kept, and the match stays tied.' : 'Abandon this match with no result?')) return;
  if (match.superOf) match = match.superOf;
  else match.noResult = true;
  pending = null;
  $('wicket').hidden = true;
  save(); show('summary');
};

$('next').onclick = () => { match.inn = 1; save(); render(); ask(); };

document.querySelectorAll('.new').forEach(b => b.onclick = async () => {
  const scored = match.superOf || match.noResult || match.results.length || match.log.some(l => l.length);
  if (!await sure(scored ? 'Save this to Past matches and start a new one?' : 'Nothing is scored yet. Discard this match?')) return;
  if (scored && !archive()) return toast('This match could not be saved, so it has not been cleared. Storage may be full.');
  try { localStorage.removeItem(KEY); } catch {}
  match = null; pending = null; view = 'match';
  $('wicket').hidden = true;
  render();
  scrollTo(0, 0);
});

function show(next) {
  view = next;
  render();
  scrollTo(0, 0);
}
document.querySelectorAll('.all').forEach(b => b.onclick = () => { previous = view; show('details'); });
document.querySelector('.back').onclick = () => show('match');
$('close').onclick = () => show(previous);
$('toSummary').onclick = () => show('summary');

$('superOver').onclick = () => { startSuper(); save(); show('match'); ask(); };

$('nextMatch').onclick = () => {
  const { results, mom, mos, ...last } = match, { supers, noResult, ...rules } = last;
  match = { ...rules, results: [...results, last], first: Number($('nextFirst').value), inn: 0, log: [[], []], now: [blank(), blank()], ended: [false, false] };
  save(); show('match'); ask();
};

let tossWinner = 0;
$('toss').onclick = () => {
  const face = Math.random() < 0.5 ? 'Heads' : 'Tails';
  $('toss').disabled = true;
  $('choose').hidden = true;
  $('coin').textContent = 'Flipping…';
  $('coinFace').textContent = '🪙';
  $('coinFace').classList.add('flip');
  setTimeout(() => {
    const caller = Number($('caller').value);
    tossWinner = face === $('call').value ? caller : 1 - caller;
    $('coinFace').classList.remove('flip');
    $('coinFace').textContent = face[0];
    $('coin').textContent = `${face}! ${$('first').options[tossWinner].textContent} won the toss. Bat or bowl?`;
    $('choose').hidden = false;
    $('toss').disabled = false;
  }, 1600);
};
document.querySelectorAll('[data-choose]').forEach(b => b.onclick = () => {
  const bat = b.dataset.choose === 'bat';
  $('first').value = bat ? tossWinner : 1 - tossWinner;
  drawChoices();
  $('coin').textContent = `${$('first').options[tossWinner].textContent} chose to ${b.dataset.choose}.`;
  $('choose').hidden = true;
});

function celebrate(text, type) {
  const fx = $('fx');
  const bits = Array.from({ length: 24 }, () => {
    const bit = document.createElement('i');
    bit.style.left = `${Math.random() * 100}%`;
    bit.style.animationDelay = `${Math.random() * 0.3}s`;
    return bit;
  });
  fx.replaceChildren(el('strong', text), ...bits);
  fx.className = '';
  void fx.offsetWidth; // restart the animation
  fx.className = type;
  clearTimeout(celebrate.timer);
  celebrate.timer = setTimeout(() => { fx.className = ''; fx.replaceChildren(); }, 1400);
}

// suggestion points: 1 per run, 20 per wicket
const points = list => tally(list, p => p.r, p => p.w * 20);

function awards() {
  const series = match.total > 1 && played().length === match.total;
  $('momBox').hidden = match.simple || !points([match]).length;
  $('mosBox').hidden = match.simple || !series || !points(played()).length;
  if (match.simple) return;
  const setup = (key, list) => {
    const ranked = points(list);
    $(key).replaceChildren(...ranked.map(([name, p], k) => new Option(`${name}${k ? '' : ' - suggested'}, ${p} pts`, name)));
    $(key).value = match[key] ?? ranked[0]?.[0] ?? '';
    $(key).onchange = () => { match[key] = $(key).value; save(); };
  };
  setup('mom', [match]);
  if (series) setup('mos', played());
}

function summaryLines() {
  const lines = [`${match.teams[0]} v ${match.teams[1]}`, result()];
  for (let n = match.target ? 1 : 0; n <= lastInnings(match); n++) {
    const t = totals(n), team = battingTeam(n);
    lines.push('', `${match.teams[team]}: ${t.runs}/${t.wickets} (${overText(t.balls)} ov, RR ${rate(t)})`);
    if (!match.simple) {
      const { bat, bowl, extras: x } = stats(n, match);
      lines.push('BATTING');
      bat.forEach((p, k) => lines.push(`${player(team, k)}  ${p.r} (${p.b})  4s ${p.f}, 6s ${p.x}, SR ${p.b ? (p.r * 100 / p.b).toFixed(1) : '-'}`, `   ${p.out}`));
      lines.push(`Extras ${x.wd + x.nb + x.b + x.lb} (wd ${x.wd}, nb ${x.nb}, b ${x.b}, lb ${x.lb})`);
      const waiting = match.names[team].filter((_, k) => !bat.has(k));
      if (waiting.length) lines.push(`Did not bat: ${waiting.join(', ')}`);
      lines.push('BOWLING (O-M-R-W)');
      bowl.forEach((p, k) => lines.push(`${player(1 - team, k)}  ${overText(p.balls)}-${p.m}-${p.r}-${p.w}, econ ${p.balls ? (p.r * 6 / p.balls).toFixed(2) : '-'}`));
    }
    lines.push('OVERS');
    t.overs.forEach((o, k) => {
      if (o.length) lines.push(`${k + 1}: ${o.map(label).join(' ')}  (${o.reduce((sum, e) => sum + e.runs, 0)} runs)`);
    });
  }
  supersOf(match).forEach(s => {
    lines.push('', superName(s).toUpperCase());
    [0, 1].forEach(n => {
      const t = totals(n, s);
      lines.push(`${s.teams[battingTeam(n, s)]}: ${t.runs}/${t.wickets}  (${s.log[n].map(label).join(' ')})`);
    });
  });
  lines.push('');
  if (!match.simple) {
    if (!$('momBox').hidden) lines.push(`Player of the match: ${$('mom').value}`);
    if (!$('mosBox').hidden) lines.push(`Player of the series: ${$('mos').value}`);
  }
  if (match.total > 1) lines.push(seriesNodes()[0].textContent);
  lines.push('Scored with BailsUp');
  return lines;
}

async function share(data, fallback) {
  try {
    if (navigator.share && (!data.files || navigator.canShare?.(data))) await navigator.share(data);
    else await fallback();
  } catch (e) {
    if (e.name !== 'AbortError') $('shared').textContent = 'Could not share on this device.';
  }
}

$('shareText').onclick = () => {
  const text = summaryLines().join('\n');
  share({ text }, async () => {
    await navigator.clipboard.writeText(text);
    $('shared').textContent = 'Summary copied.';
  });
};

function scoreImage() {
  const W = 1080, c = document.createElement('canvas'), g = c.getContext('2d');
  const ops = [];
  let y = 0;
  const box = (h, color) => { const top = y; ops.push(() => { g.fillStyle = color; g.fillRect(30, top, W - 60, h); }); y += h; return top; };
  const text = (value, x, ty, color, size = 28, align = 'left', width = 960, bold = false) => ops.push(() => {
    g.fillStyle = color; g.textAlign = align;
    g.font = `${bold ? 'bold ' : ''}${size}px system-ui, sans-serif`;
    g.fillText(value, x, ty, width);
  });
  const bar = (value, bg, color, size = 32) => { const top = box(64, bg); text(value, 54, top + 43, color, size, 'left', 970, true); };
  // first column is wide and may have a second line, the rest are numbers
  const grid = (head, rows) => {
    [head, ...rows].forEach((row, r) => {
      const sub = row.sub, top = box(sub ? 76 : 50, r === 0 ? '#0a7a45' : r % 2 ? '#ffffff' : '#eaf5ee');
      const color = r === 0 ? '#fff' : '#1c2b22';
      text(row[0], 54, top + 34, color, 28, 'left', 470, true);
      if (sub) text(sub, 54, top + 64, '#687a6f', 23, 'left', 470);
      row.slice(1).forEach((v, n) => text(v, 620 + n * 102, top + 34, color, 28, 'right', 96, r === 0));
    });
  };
  // full-width list of names, wrapped onto as many lines as it needs
  const names = (title, list) => {
    g.font = 'bold 28px system-ui, sans-serif';
    const lines = [title];
    list.forEach((name, k) => {
      const part = name + (k < list.length - 1 ? ',' : ''), longer = `${lines.at(-1)} ${part}`;
      if (g.measureText(longer).width > 960) lines.push(part);
      else lines[lines.length - 1] = longer;
    });
    const top = box(16 + lines.length * 34, '#0a7a45');
    lines.forEach((line, k) => text(line, 54, top + 34 + k * 34, '#fff', 28, 'left', 960, true));
  };

  y = 30;
  bar(`${match.teams[0]} v ${match.teams[1]}`, '#0d3b2a', '#fff', 40);
  bar(result(), '#f5cf6b', '#222');
  for (let n = match.target ? 1 : 0; n <= lastInnings(match); n++) {
    const t = totals(n), team = battingTeam(n);
    y += 24;
    bar(`${match.teams[team]}  ${t.runs}/${t.wickets}  (${overText(t.balls)} ov, RR ${rate(t)})`, '#0d3b2a', '#fff');
    if (!match.simple) {
      const { bat, bowl, extras: x } = stats(n, match);
      grid(['Batter', 'R', 'B', '4s', '6s', 'SR'], [...bat].map(([k, p]) => Object.assign(
        [player(team, k), p.r, p.b, p.f, p.x, p.b ? (p.r * 100 / p.b).toFixed(0) : '-'], { sub: p.out })));
      grid([`Extras (wd ${x.wd}, nb ${x.nb}, b ${x.b}, lb ${x.lb})`, x.wd + x.nb + x.b + x.lb], []);
      const waiting = match.names[team].filter((_, k) => !bat.has(k));
      if (waiting.length) names('Did not bat:', waiting);
      grid(['Bowler', 'O', 'M', 'R', 'W', 'Econ'], [...bowl].map(([k, p]) =>
        [player(1 - team, k), overText(p.balls), p.m, p.r, p.w, p.balls ? (p.r * 6 / p.balls).toFixed(1) : '-']));
    }
    grid(['Over by over', '', '', '', '', 'Runs'], t.overs.filter(o => o.length).map((o, k) =>
      [`${k + 1}:  ${o.map(label).join('  ')}`, '', '', '', '', o.reduce((sum, e) => sum + e.runs, 0)]));
  }
  supersOf(match).forEach(s => {
    y += 24;
    grid([superName(s), '', '', '', '', 'Score'], [0, 1].map(n => {
      const t = totals(n, s);
      return Object.assign([s.teams[battingTeam(n, s)], '', '', '', '', `${t.runs}/${t.wickets}`], { sub: s.log[n].map(label).join('  ') });
    }));
  });
  y += 24;
  if (!match.simple) {
    if (!$('momBox').hidden) bar(`Player of the match: ${$('mom').value}`, '#f5cf6b', '#222', 28);
    if (!$('mosBox').hidden) bar(`Player of the series: ${$('mos').value}`, '#f5cf6b', '#222', 28);
  }
  if (match.total > 1) bar(seriesNodes()[0].textContent, '#0d3b2a', '#fff', 28);

  text('Scored with BailsUp', W / 2, y + 42, '#57655d', 26, 'center');
  c.width = W; c.height = y + 66;
  g.fillStyle = '#f4f7f5'; g.fillRect(0, 0, W, c.height);
  ops.forEach(draw => draw());
  return c;
}

$('shareImage').onclick = () => {
  scoreImage().toBlob(blob => {
    const file = new File([blob], 'bailsup-scorecard.png', { type: 'image/png' });
    share({ files: [file] }, () => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = file.name;
      link.click();
      $('shared').textContent = 'Scorecard image downloaded.';
    });
  });
};

['teamA', 'teamB'].forEach((id, n) => $(id).oninput = () =>
  $('first').options[n].textContent = $('caller').options[n].textContent = $(id).value || `Team ${'AB'[n]}`);

let typedCount = false;
$('players').oninput = () => { typedCount = true; };
['namesA', 'namesB'].forEach(id => $(id).oninput = () => {
  const count = Math.max(...['namesA', 'namesB'].map(x => $(x).value.split('\n').filter(n => n.trim()).length));
  if (!typedCount) $('players').value = count || 8;
});

// player names are typed into the Add box; the text area behind it only holds the list
const field = id => $(id.replace('names', 'add'));
function validate() {
  const errors = [];
  document.querySelectorAll('.bad').forEach(x => x.classList.remove('bad'));
  const fail = (id, message) => errors.push([id, message]);
  const whole = (id, label, min, max) => {
    const v = $(id).value, n = Number(v);
    if (v === '' || !Number.isInteger(n) || n < min || n > max) fail(id, `${label} must be a whole number from ${min} to ${max}.`);
  };
  const a = $('teamA').value.trim(), b = $('teamB').value.trim();
  if (!a) fail('teamA', 'Enter a name for Team A.');
  if (!b) fail('teamB', 'Enter a name for Team B.');
  else if (a.toLowerCase() === b.toLowerCase()) fail('teamB', 'The two teams need different names.');
  whole('players', 'Players per side', $('single').checked ? 1 : 2, 30);
  whole('overs', 'Overs', 1, 50);
  if ($('maxOvers').value || $('maxOvers').validity.badInput) {
    whole('maxOvers', 'Overs limit per bowler', 1, 50);
    const most = Number($('maxOvers').value), players = Number($('players').value), overs = Number($('overs').value);
    if (!$('namesA').value.trim() && !$('namesB').value.trim()) fail('maxOvers', 'Enter player names to use an overs limit per bowler.');
    else if (most > 0 && players > 0 && most * players < overs) fail('maxOvers', `With ${players} players, the limit per bowler must be at least ${Math.ceil(overs / players)}.`);
  }
  whole('series', 'Matches in series', 1, 15);
  whole('wide', 'Runs for a wide', 0, 10);
  whole('noball', 'Runs for a no-ball', 0, 10);
  if ($('target').value || $('target').validity.badInput) whole('target', 'Target', 1, 1000);
  for (const id of ['namesA', 'namesB']) {
    const team = id === 'namesA' ? a : b;
    nameErrors($(id).value, Number($('players').value), team || `Team ${id.at(-1)}`).forEach(message => fail(id, message));
  }
  $('error').replaceChildren(...errors.map(([, message]) => el('span', message)));
  errors.forEach(([id]) => {
    field(id).classList.add('bad');
    const folded = field(id).closest('details');
    if (folded) folded.open = true;
  });
  if (errors.length) field(errors[0][0]).focus();
  return !errors.length;
}
const squad = side => $(`names${side}`).value.split('\n').map(x => x.trim()).filter(Boolean);
function setSquad(side, names) {
  $(`names${side}`).value = names.join('\n');
  $(`names${side}`).dispatchEvent(new Event('input', { bubbles: true }));
}
// says what is wrong with a name, or nothing if it is fine
function nameProblem(side, name, skip = -1) {
  if (squad(side).some((x, k) => k !== skip && x.toLowerCase() === name.toLowerCase())) return `${name} is already in this team.`;
  return '';
}
function addPlayers(side) {
  const box = $(`add${side}`), names = box.value.split(/[\n,;]/).map(x => x.trim()).filter(Boolean);
  const left = [];
  let problem = '';
  for (const name of names) {
    const wrong = squad(side).length >= 30 ? 'A team can have up to 30 players.' : nameProblem(side, name);
    if (wrong) { problem = problem || wrong; left.push(name); } else setSquad(side, [...squad(side), name]);
  }
  box.value = left.join(', ');
  $(`note${side}`).textContent = problem;
  return !problem;
}
function drawSquad(side, editing = -1) {
  const button = (text, label, work, cls) => {
    const b = el('button', text, cls);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.onclick = work;
    return b;
  };
  $(`list${side}`).replaceChildren(...squad(side).map((name, k) => {
    const row = el('li', '');
    row.append(el('small', k + 1));
    if (k !== editing) {
      row.append(el('span', name),
        button('Edit', `Edit ${name}`, () => drawSquad(side, k)),
        button('Delete', `Delete ${name}`, () => {
          $(`note${side}`).textContent = '';
          setSquad(side, squad(side).filter((_, n) => n !== k));
          $(`add${side}`).focus({ preventScroll: true });
        }, 'delete'));
      return row;
    }
    const input = el('input', '');
    input.value = name;
    input.maxLength = 40;
    input.setAttribute('aria-label', `New name for ${name}`);
    const done = () => {
      const next = input.value.replace(/[\n,;]/g, ' ').trim(), problem = next ? nameProblem(side, next, k) : 'Enter a name, or use Delete.';
      $(`note${side}`).textContent = problem;
      if (!problem) setSquad(side, squad(side).map((x, n) => n === k ? next : x));
    };
    input.oninput = e => e.stopPropagation(); // not finished yet, so leave the list alone
    input.onkeydown = e => { if (e.key === 'Enter') done(); if (e.key === 'Escape') cancel(); };
    const cancel = () => { $(`note${side}`).textContent = ''; drawSquad(side); };
    row.append(input, button('Save', `Save ${name}`, done), button('Cancel', 'Cancel', cancel));
    return row;
  }));
  $(`list${side}`).querySelector('input')?.select();
}
for (const side of ['A', 'B']) {
  const box = $(`add${side}`);
  $(`addBtn${side}`).onclick = () => { addPlayers(side); box.focus({ preventScroll: true }); };
  box.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addPlayers(side); } };
  box.oninput = e => { e.stopPropagation(); box.classList.remove('bad'); $(`note${side}`).textContent = ''; };
  // a pasted list, one name per line, is added in one go
  box.onpaste = e => {
    const text = e.clipboardData.getData('text');
    if (!/\n/.test(text.trim())) return;
    e.preventDefault();
    box.value = text.replace(/\s*\n\s*/g, ', ');
    addPlayers(side);
  };
  $(`names${side}`).addEventListener('input', () => { box.classList.remove('bad'); drawSquad(side); });
}
function setupHints() {
  document.querySelectorAll('[data-overs]').forEach(b => b.classList.toggle('on', b.dataset.overs === $('overs').value));
  for (const side of ['A', 'B']) {
    const count = squad(side).length;
    $(`squad${side}`).hidden = !count;
    $(`count${side}`).textContent = `Players (${count})`;
  }
}
$('setup').addEventListener('input', e => { e.target.classList.remove('bad'); setupHints(); });
document.querySelectorAll('[data-overs]').forEach(b => b.onclick = () => {
  $('overs').value = b.dataset.overs;
  $('overs').classList.remove('bad');
  setupHints();
});
setupHints();

$('start').onclick = () => {
  const num = id => Number($(id).value);
  const teams = [$('teamA').value.trim(), $('teamB').value.trim()];
  const single = $('single').checked;
  if (!validate()) return;
  const chase = num('target');
  ['namesA', 'namesB'].forEach((id, n) => rememberTeam(teams[n], $(id).value.split('\n').map(x => x.trim()).filter(Boolean)));
  match = {
    at: Date.now(), teams, single, freeHit: $('freeHit').checked, players: num('players'), overs: num('overs'), wide: num('wide'), noball: num('noball'),
    // in chase-only mode the selected team is the one batting now
    first: chase ? 1 - num('first') : num('first'),
    total: chase ? 1 : num('series'), results: [],
    names: ['namesA', 'namesB'].map((id, n) => roster($(id).value, num('players'), teams[n])),
    now: [blank(), blank()],
    simple: !$('namesA').value.trim() && !$('namesB').value.trim(),
    maxOvers: num('maxOvers'), target: chase, inn: chase ? 1 : 0, log: [[], []], ended: [false, false]
  };
  view = 'match';
  requestAnimationFrame(() => scrollTo(0, 0));
  save(); render(); ask();
};

try {
  const stored = JSON.parse(localStorage.getItem(KEY));
  if (stored?.log?.length === 2) match = { total: 1, results: [], ...stored };
} catch {}
if (match && finished()) view = 'summary';
render();
ask();

function toast(message) { $('toastText').textContent = message; $('toast').showModal(); }
function sure(message) {
  $('sureText').textContent = message;
  $('sure').returnValue = '';
  $('sure').showModal();
  return new Promise(done => $('sure').onclose = () => done($('sure').returnValue === 'yes'));
}

// ---------- past matches, saved teams and backup ----------
const PAST_KEY = 'cricketPast.v1', TEAMS_KEY = 'cricketTeams.v1';
const load = key => { try { const list = JSON.parse(localStorage.getItem(key)); return Array.isArray(list) ? list : []; } catch { return []; } };
const store = (key, list) => { try { localStorage.setItem(key, JSON.stringify(list)); return true; } catch { return false; } };
const sameTeam = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// saving the same match again replaces its earlier copy
function archive() {
  const main = match.superOf || match;
  main.at = main.at || Date.now();
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear it
  return store(PAST_KEY, [...load(PAST_KEY).filter(p => p.id !== main.at), { id: main.at, match }]);
}

function rememberTeam(name, players) {
  if (!players.length || /^team [ab]$/i.test(name)) return;
  store(TEAMS_KEY, [...load(TEAMS_KEY).filter(t => !sameTeam(t.name, name)), { name, players }]);
  fillTeams();
}

function fillTeams() {
  const teams = load(TEAMS_KEY).sort((a, b) => a.name.localeCompare(b.name));
  for (const side of ['A', 'B']) {
    $(`pick${side}`).hidden = !teams.length;
    $(`saved${side}`).replaceChildren(new Option('Use a saved team', ''), ...teams.map((t, k) => new Option(`${t.name} (${t.players.length} players)`, k)));
    $(`saved${side}`).onchange = e => {
      const team = teams[e.target.value];
      if (!team) return;
      for (const [id, value] of [[`team${side}`, team.name], [`names${side}`, team.players.join('\n')]]) {
        $(id).value = value;
        $(id).dispatchEvent(new Event('input', { bubbles: true }));
      }
    };
  }
}

const describe = m => within(m, () => {
  const scores = [0, 1].filter(n => m.log[n].length).map(n => {
    const t = totals(n);
    return `${m.teams[battingTeam(n)]} ${t.runs}/${t.wickets} (${overText(t.balls)})`;
  }).join(', ');
  if (m.superOf) return 'Super over not finished';
  if (m.total > 1) return seriesNodes()[0].textContent;
  return `${finished() ? result() : 'Not finished'}. ${scores}`;
});

function showPast() {
  const past = load(PAST_KEY).sort((a, b) => b.id - a.id), teams = load(TEAMS_KEY);
  const button = (text, work) => { const b = el('button', text); b.onclick = work; return b; };
  const item = (title, text, ...buttons) => {
    const n = el('div', '', 'feed'), row = el('div', '', 'row');
    row.append(...buttons);
    n.append(el('b', title), el('div', text), row);
    return n;
  };
  const remove = (key, question, keep) => async () => {
    if (!await sure(question)) return;
    store(key, load(key).filter(keep));
    fillTeams(); showPast();
  };
  $('pastList').replaceChildren(...past.map(p => {
    const title = `${p.match.teams[0]} v ${p.match.teams[1]}`;
    const date = new Date(p.id).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    return item(title, `${date}. ${describe(p.match)}`,
      button('Open', () => {
        match = p.match;
        view = finished() ? 'summary' : 'match';
        save(); show(view); ask();
      }),
      button('Delete', remove(PAST_KEY, `Delete ${title} (${date}) for good?`, x => x.id !== p.id)));
  }));
  if (!past.length) $('pastList').append(el('p', 'No past matches yet. A match is saved here when you tap New match.'));
  $('teamList').replaceChildren(...teams.map(t => item(t.name, t.players.join(', '),
    button('Delete', remove(TEAMS_KEY, `Delete the saved team ${t.name}?`, x => !sameTeam(x.name, t.name))))));
  if (!teams.length) $('teamList').append(el('p', 'No saved teams yet.'));
}

$('toPast').onclick = () => { $('pastNote').textContent = ''; showPast(); $('past').hidden = false; render(); scrollTo(0, 0); };
$('closePast').onclick = () => { $('past').hidden = true; render(); scrollTo(0, 0); };

$('backup').onclick = () => {
  const data = { app: 'cricket-scorer' /* the old name, kept so earlier backups still restore */, version: 1, past: load(PAST_KEY), teams: load(TEAMS_KEY) };
  const now = new Date(), two = n => String(n).padStart(2, '0');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  link.download = `bailsup-backup-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  $('pastNote').textContent = `Backup file made: ${plural(data.past.length, 'match', 'matches')}, ${plural(data.teams.length, 'team')}.`;
};

// only accept matches that every screen can actually show
function usable(p) {
  try {
    const m = p.match;
    if (!Number.isFinite(p.id) || m.log.length !== 2 || m.now.length !== 2 || m.names.length !== 2 || !Array.isArray(m.results)) return false;
    describe(m); card(m, m.inn); within(m, () => { seriesNodes(); story(); });
    return true;
  } catch { return false; }
}
const usableTeam = t => typeof t?.name === 'string' && Array.isArray(t.players) && t.players.every(x => typeof x === 'string');

// adds what is missing and never replaces anything already on this device
async function restore(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch {}
  if (data?.app !== 'cricket-scorer' || !Array.isArray(data.past) || !Array.isArray(data.teams)) return 'That is not a BailsUp backup file.';
  const past = load(PAST_KEY), teams = load(TEAMS_KEY), before = [past.length, teams.length];
  let bad = 0;
  data.past.forEach(p => { if (!usable(p)) bad++; else if (!past.some(x => x.id === p.id)) past.push(p); });
  data.teams.forEach(t => { if (!usableTeam(t)) bad++; else if (!teams.some(x => sameTeam(x.name, t.name))) teams.push(t); });
  if (!store(PAST_KEY, past) || !store(TEAMS_KEY, teams)) return 'Could not restore everything. Storage may be full.';
  return `Added ${plural(past.length - before[0], 'match', 'matches')} and ${plural(teams.length - before[1], 'team')}.${bad ? ` Skipped ${plural(bad, 'damaged item')}.` : ''}`;
}
$('restore').onclick = () => $('restoreFile').click();
$('restoreFile').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  const message = await restore(file);
  e.target.value = ''; // so the same file can be chosen again
  fillTeams(); showPast();
  $('pastNote').textContent = message;
};
fillTeams();

// keep the screen on while scoring or watching; the browser drops this whenever the page is hidden
let awake = null, asking = false;
async function keepAwake() {
  const wanted = !!match && ['match', 'viewer'].includes(view) && !document.hidden;
  if (!wanted) { awake?.release(); awake = null; return; }
  if (awake || asking || !navigator.wakeLock) return;
  asking = true;
  try {
    const lock = awake = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { if (awake === lock) awake = null; });
  } catch {} // not allowed, for example on low battery
  asking = false;
  if (awake && (!match || !['match', 'viewer'].includes(view))) keepAwake();
}
document.addEventListener('visibilitychange', () => keepAwake());

let tab = 'live';
const wide = matchMedia('(min-width: 860px)');
const baseRender = render;
render = function () {
  baseRender();
  if (match) $('tossScreen').hidden = $('past').hidden = true;
  keepAwake();
  const split = !!match && view === 'match' && wide.matches;
  document.body.classList.toggle('split', split);
  $('nav').hidden = !match || !['match', 'viewer'].includes(view);
  $('viewer').hidden = !match || !(view === 'viewer' || split);
  document.querySelectorAll('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === view));
  if (!$('viewer').hidden) renderViewer();
};

// ready-made commentary lines, rotated so repeats don't read the same
const LINES = {
  0: ['Dot ball, good length.', 'No run, straight to the fielder.', 'Beaten! Nothing off that.'],
  1: ['Pushed away for a single.', 'Quick single taken.'],
  2: ['Good running, they come back for two.', 'Placed in the gap for a couple.'],
  3: ['Excellent running, three runs!'],
  4: ['FOUR! Cracked to the boundary.', 'FOUR! Beautifully timed, no chance for the fielder.'],
  6: ['SIX! That has gone a long way!', 'SIX! Clean hit, out of the ground.'],
  5: ['Extra runs taken!'],
  wd: ['Wide ball, the bowler strays off line.'], nb: ['No ball! The bowler oversteps.'],
  b: ['Byes, it sneaks past everyone.'], lb: ['Leg byes, off the pads.'],
  Bowled: ['BOWLED HIM! The stumps are shattered.'], Caught: ['OUT! Taken cleanly, a fine catch.'],
  LBW: ['OUT! Trapped plumb in front.'], 'Run out': ['RUN OUT! A direct chance and he is short.'],
  Stumped: ['STUMPED! Lightning work behind the stumps.'], 'Hit wicket': ['Hit wicket! What an unlucky way to go.'],
  Out: ['OUT! The bowler strikes.']
};

function commentary(i) {
  const runs = {}, spell = {}, out = [];
  let balls = 0;
  match.log[i].forEach((e, n) => {
    const legal = e.kind !== 'wd' && e.kind !== 'nb';
    const at = `${Math.floor(balls / 6)}.${balls % 6 + 1}`;
    if (legal) balls++;
    const key = e.how || (e.kind === 'run' ? (LINES[e.extra] ? e.extra : 5) : e.kind);
    let text = LINES[key][n % LINES[key].length];
    if (e.off) text += e.off === 'b' ? ' They run byes.' : ' They run leg byes.';
    if (e.runs && (e.how || e.kind !== 'run' || e.extra === 5 || e.extra > 6)) text += ` ${plural(e.runs, 'run')} added.`;
    const special = [];
    if (!match.simple) {
      const { s, b } = e.p, team = battingTeam(i);
      text = `${player(1 - team, b)} to ${player(team, s)}: ${text}`;
      const before = runs[s] || 0;
      runs[s] = before + offBat(e);
      for (const [mark, line] of [[50, 'FIFTY'], [100, 'HUNDRED']]) {
        if (before < mark && runs[s] >= mark) special.push(`${line} for ${player(team, s)}! Raise the bat, what an innings.`);
      }
      // wides and no balls without a wicket do not break a hat-trick
      if (legal || e.how) {
        spell[b] = e.how && e.how !== 'Run out' ? (spell[b] || 0) + 1 : 0;
        if (spell[b] === 3) special.push(`HAT-TRICK! ${player(1 - team, b)} has three wickets in three balls!`);
      }
    }
    out.push(el('div', `${at}  ${text}`, 'feed'));
    special.forEach(line => out.push(el('div', line, 'feed special')));
    if (legal && balls % 6 === 0) out.push(el('div', `End of over ${balls / 6}: ${totals(i).overs[balls / 6 - 1].reduce((sum, x) => sum + x.runs, 0)} runs from it.`, 'feed over'));
  });
  if (finished() && i === match.inn) out.push(el('div', `${match.superNo ? `${superName(match)}:` : 'That is the match!'} ${result()}.`, 'feed special'));
  return out.reverse();
}

function thisOver(i) {
  const overs = totals(i).overs, last = overs.at(-1).length ? overs.at(-1) : overs.at(-2) || [];
  const row = el('div', '', 'now');
  row.append(el('span', 'This over'));
  row.append(...chips(last));
  return row;
}

function box(title, value, cls = 'stat') {
  const n = el('div', '', cls);
  n.append(el('small', title), el('b', value));
  return n;
}

function statBoxes(i) {
  const t = totals(i), left = match.overs * 6 - t.balls;
  const nodes = [box('Overs', `${overText(t.balls)} / ${match.overs}`), box('CRR', rate(t))];
  if (i === 1) {
    nodes.push(box('Target', target()));
    if (!isOver(i)) nodes.push(box('Need', `${target() - t.runs} off ${left}`), box('RRR', ((target() - t.runs) * 6 / left).toFixed(2)));
  }
  return nodes;
}

// two batters side by side, then the bowler's figures and this over
function playerBoxes(i) {
  const { bat, bowl } = stats(i, match), c = match.now[i], team = battingTeam(i), t = totals(i);
  const row = el('div', '', 'players');
  [c.s, c.n].forEach((k, n) => {
    if (k === null) return;
    const p = bat.get(k) || { r: 0, b: 0, f: 0, x: 0 };
    const card = box(`${player(team, k)}${n ? '' : ' *'}`, `${p.r} (${p.b})`, 'pbox');
    card.append(el('small', `4s ${p.f}  6s ${p.x}  SR ${p.b ? (p.r * 100 / p.b).toFixed(0) : '-'}`));
    row.append(card);
  });
  // between overs, keep showing the bowler who has just finished
  const last = match.log[i].at(-1);
  const b = c.b ?? last?.p.b;
  if (b === undefined) return [row];
  const w = bowl.get(b) || { balls: 0, r: 0, w: 0, m: 0 };
  const card = box(`Bowler: ${player(1 - team, b)}`, `${overText(w.balls)}-${w.m}-${w.r}-${w.w}`, 'pbox bowler');
  const current = c.b === null ? t.overs.at(-2) || [] : t.overs.at(-1);
  card.append(el('small', `O-M-R-W  Econ ${w.balls ? (w.r * 6 / w.balls).toFixed(2) : '-'}  This over: ${current.reduce((sum, e) => sum + e.runs, 0)} runs`));
  return [row, card];
}

function inningsBreak() {
  const t = totals(0), team = battingTeam(0);
  const all = match.log[0];
  const extras = all.reduce((sum, e) => sum + e.runs - offBat(e), 0);
  const count = n => all.filter(e => offBat(e) === n).length;
  const card = el('div', '', 'break');
  const figures = el('div', '', 'stats');
  figures.append(box('Runs', t.runs), box('Wickets', t.wickets), box('Overs', overText(t.balls)), box('RR', rate(t)),
    box('4s', count(4)), box('6s', count(6)), box('Extras', extras));
  card.append(el('h3', `Innings break: ${match.teams[team]}`), figures);
  if (!match.simple) {
    const { bat, bowl } = stats(0, match);
    const [bk, bp] = [...bat].sort((x, y) => y[1].r - x[1].r)[0] || [];
    const [wk, wp] = [...bowl].sort((x, y) => y[1].w - x[1].w || x[1].r - y[1].r)[0] || [];
    if (bp) card.append(el('p', `Top batter: ${player(team, bk)} ${bp.r} (${bp.b})`));
    if (wp) card.append(el('p', `Best bowler: ${player(1 - team, wk)} ${wp.w}/${wp.r}`));
  }
  card.append(el('b', `${match.teams[1 - team]} need ${target()} to win`));
  return card;
}

// newest first: second innings, innings break, then first innings
function fullCommentary(i) {
  if (match.target) return commentary(1);
  if (i === 1) return [...commentary(1), inningsBreak(), ...commentary(0)];
  return isOver(0) && !match.noResult ? [inningsBreak(), ...commentary(0)] : commentary(0);
}

// the whole story, with any super overs above the main match
function story() {
  const start = m => el('div', `${superName(m)} begins`, 'feed over');
  if (match.superOf) return [...fullCommentary(match.inn), start(match), ...within(match.superOf, story)];
  return [...supersOf(match).reverse().flatMap(s => [...within(s, () => fullCommentary(1)), start(s)]), ...fullCommentary(match.inn)];
}

function renderViewer() {
  const i = match.inn, t = totals(i), team = battingTeam(i);
  $('vTitle').textContent = `${match.teams[0]} v ${match.teams[1]}${match.superOf ? `: ${superName(match)}` : ''}`;
  $('vScore').replaceChildren(el('small', match.teams[team]), ` ${t.runs}/${t.wickets}`);
  $('vInfo').className = 'stats';
  $('vInfo').replaceChildren(...(finished() ? [el('b', result())] : statBoxes(i)));
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  let nodes;
  if (tab === 'card') nodes = card(match, i);
  else if (tab === 'series') nodes = seriesNodes();
  else {
    nodes = [thisOver(i), ...story()];
    if (isFreeHit(i)) nodes.unshift(el('div', 'Free hit next ball', 'feed special'));
    if (!match.simple && !finished()) {
      nodes.unshift(...playerBoxes(i));
    }
  }
  $('vBody').className = tab === 'live' ? '' : 'panel';
  $('vBody').replaceChildren(...nodes);
}

document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; renderViewer(); });
document.querySelectorAll('[data-call]').forEach(b => b.onclick = () => {
  $('call').value = b.dataset.call;
  document.querySelectorAll('[data-call]').forEach(x => x.classList.toggle('on', x === b));
});
const step = toToss => { $('setup').hidden = toToss; $('tossScreen').hidden = !toToss; drawChoices(); scrollTo(0, 0); };
$('toToss').onclick = () => {
  // a name typed but not yet added still counts
  const added = ['A', 'B'].filter(side => !addPlayers(side));
  if (added.length) return $(`add${added[0]}`).focus();
  if (validate()) step(true);
};
$('backSetup').onclick = () => step(false);
wide.onchange = () => render();
render();

// ---------- live link (Firebase Realtime Database over its REST API) ----------
const LIVE_DB = ''; // paste your database URL, e.g. https://your-project-default-rtdb.firebaseio.com
const LIVE_KEY = 'cricketLive';
const watchId = new URLSearchParams(location.search).get('watch');

const liveInfo = () => { try { return JSON.parse(localStorage.getItem(LIVE_KEY)); } catch { return null; } };
let sending = false, again = false;

async function push() {
  const live = liveInfo();
  if (!LIVE_DB || !live || !match || watchId) return;
  if (sending) { again = true; return; } // one upload at a time, so an older score never wins
  sending = true;
  try {
    const res = await fetch(`${LIVE_DB}/matches/${live.id}.json`, {
      method: 'PUT', body: JSON.stringify({ key: live.key, data: JSON.stringify(match) })
    });
    if (!res.ok) throw new Error(res.status);
    $('saved').textContent = 'Saved. Live score updated.';
  } catch {
    $('saved').textContent = 'Saved on this device. Live score will update later.';
  }
  sending = false;
  if (again) { again = false; push(); }
}

const localSave = save;
save = function () { localSave(); push(); };
addEventListener('online', push);
setInterval(() => { if ($('saved').textContent.includes('later')) push(); }, 15000);

async function shareLive() {
  const random = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join('');
  if (!liveInfo()) localStorage.setItem(LIVE_KEY, JSON.stringify({ id: random(), key: random() }));
  push();
  const url = `${location.origin}${location.pathname}?watch=${liveInfo().id}`;
  showLink(url);
}

function showLink(url) {
  toast(`Match ID: ${liveInfo().id}`);
  const link = el('a', url);
  link.href = url;
  link.target = '_blank';
  link.style.cssText = 'display:block;margin-top:8px;overflow-wrap:anywhere';
  const copy = el('button', 'Copy link');
  copy.type = 'button';
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(url); copy.textContent = 'Copied'; }
    catch { copy.textContent = 'Press and hold the link to copy'; }
  };
  $('toastText').append(link, copy);
}

if (!watchId) {
  // without a database the link only works in this browser, so don't offer it
  if (LIVE_DB) for (const id of ['match', 'summary']) {
    const button = el('button', 'Share live link', 'primary');
    button.onclick = shareLive;
    $(id).insertBefore(button, $(id).children[1]);
  }
  // a new match gets a new link; the next match of a series keeps the same one
  $('start').addEventListener('click', () => { localStorage.removeItem(LIVE_KEY); });
} else {
  // viewer only: never touches this device's own match
  const note = el('h2', 'Waiting for the live score…');
  document.querySelector('main').prepend(note);
  const umpireRender = render;
  render = function () {
    umpireRender();
    for (const id of ['setup', 'tossScreen', 'nav', 'match', 'summary', 'details']) $(id).hidden = true;
    note.hidden = !!match;
  };
  save = () => {};
  match = null;
  view = 'viewer';
  if ($('pick').open) $('pick').close();
  $('viewer').querySelector('p:last-child').textContent = 'Read only. Updates by itself after every ball.';
  render();
  if (!LIVE_DB) {
    // testing mode: read the umpire's match saved in this same browser
    let shown;
    const read = () => {
      const data = liveInfo()?.id === watchId ? localStorage.getItem(KEY) : null;
      if (data === shown) return;
      shown = data;
      match = data ? JSON.parse(data) : null;
      note.textContent = 'No match found for this link in this browser.';
      render();
    };
    addEventListener('storage', read);
    setInterval(read, 2000);
    read();
  } else {
    const stream = new EventSource(`${LIVE_DB}/matches/${encodeURIComponent(watchId)}/data.json`);
    stream.addEventListener('put', e => {
      const { data } = JSON.parse(e.data);
      if (!data) { note.textContent = 'No match found for this link yet.'; return; }
      match = JSON.parse(data);
      render();
    });
  }
}

// ---------- accidental double taps ----------
// A second tap on the same scoring button straight after the first is ignored. In the pop-up
// lists any quick second tap is, because the list changes under the finger.
let lastTap = { at: -1000 };
for (const id of ['pad', 'pickList', 'otherList']) {
  $(id).addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button || !e.isTrusted) return;
    if (e.timeStamp - lastTap.at < 350 && (id !== 'pad' || button === lastTap.button)) return e.stopPropagation();
    lastTap = { at: e.timeStamp, button };
  }, true);
}

// ---------- the app open in two tabs ----------
// Follow whatever the other tab saved, so an old score never replaces a newer one.
if (!watchId) addEventListener('storage', e => {
  if (e.key === TEAMS_KEY) fillTeams();
  if (e.key === PAST_KEY && !$('past').hidden) showPast();
  if (e.key !== KEY && e.key !== null) return;
  let latest = null;
  try { latest = JSON.parse(localStorage.getItem(KEY)); } catch {}
  match = latest?.log?.length === 2 ? { total: 1, results: [], ...latest } : null;
  pending = null;
  $('wicket').hidden = true;
  if (!match) view = 'match';
  else if (view === 'match' || view === 'summary') view = finished() ? 'summary' : 'match';
  render();
  ask();
});

// ---------- offline use (see sw.js) ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const saved = !!navigator.serviceWorker.controller; // this page came from the copy on the device
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.ready.then(({ active }) => {
    $('offline').textContent = 'Ready to use offline on this device.';
    const update = () => active.postMessage('update');
    if (!saved) return;
    if (document.readyState === 'complete') update();
    else addEventListener('load', update);
  });
}
