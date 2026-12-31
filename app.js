
const KEY = 'cricketMatch.v3';
const $ = id => document.getElementById(id);
let match = null;   // everything is derived from this, so undo and resume stay correct
let pending = null; // 'wd', 'nb' or 'w' waiting for the runs
let view = 'match'; // 'match', 'summary' or 'details'
let previous = 'match';

const battingTeam = (i, m = match) => i === 0 ? m.first : 1 - m.first;
const maxWickets = (m = match) => m.single ? m.players : m.players - 1;
const rate = t => t.balls ? (t.runs * 6 / t.balls).toFixed(2) : '0.00';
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
  return match.ended[i] || t.wickets >= maxWickets() || t.balls >= match.overs * 6 ||
    (i === 1 && t.runs >= target());
}

// 0 or 1 is the winning team, -1 is a tie
function winner(m) {
  const diff = target(m) - 1 - totals(1, m).runs;
  return diff === 0 ? -1 : battingTeam(diff < 0 ? 1 : 0, m);
}

function result(m = match) {
  const t = totals(1, m), diff = target(m) - 1 - t.runs, w = winner(m);
  if (w < 0) return 'Match tied';
  return `${m.teams[w]} won by ${diff < 0 ? `${maxWickets(m) - t.wickets} wicket(s)` : `${diff} run(s)`}`;
}

const finished = () => match.inn === 1 && isOver(1);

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
  const text = e.kind === 'run' ? String(e.extra) : e.extra ? `${name}+${e.extra}` : name;
  return !e.how ? text : text === '0' ? 'W' : `W ${text}`;
};
const player = (team, k, m = match) => m.names[team][k] ?? `Player ${k + 1}`;
const roster = (text, size, team) => {
  const list = text.split('\n').map(x => x.trim()).filter(Boolean);
  return Array.from({ length: size }, (_, k) => list[k] || `${team} ${k + 1}`);
};
const blank = () => ({ s: null, n: null, b: null });

function el(tag, text, cls) {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
const chips = balls => balls.map(e => el('span', label(e), 'ball ' + (e.how ? 'w' : e.kind !== 'run' ? e.kind : `r${e.extra}`)));

function table(rows) {
  const t = document.createElement('table');
  rows.forEach((r, i) => {
    const tr = t.insertRow();
    r.forEach(v => tr.append(el(i ? 'td' : 'th', v)));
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
    const offBat = e.kind === 'run' || e.kind === 'nb' ? e.extra : 0;
    bt.r += offBat;
    if (e.kind !== 'wd') bt.b++;
    if (offBat === 4) bt.f++;
    if (offBat === 6) bt.x++;
    if (e.kind === 'wd') extras.wd += e.runs;
    else if (e.kind === 'nb') extras.nb += e.runs - offBat;
    else if (e.kind !== 'run') extras[e.kind] += e.runs;
    if (e.kind !== 'b' && e.kind !== 'lb') w.r += e.runs;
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
  // maiden: one bowler, six legal balls, no runs against the bowler
  totals(n, m).overs.forEach(o => {
    const legal = o.filter(e => e.kind !== 'wd' && e.kind !== 'nb').length;
    if (legal === 6 && o.every(e => e.p.b === o[0].p.b && (e.kind === 'b' || e.kind === 'lb' || !e.runs))) bowl.get(o[0].p.b).m++;
  });
  return { bat, bowl, extras };
}

function card(m, upTo = 1) {
  const nodes = [];
  for (let n = m.target ? 1 : 0; n <= upTo; n++) {
    const t = totals(n, m), team = battingTeam(n, m);
    nodes.push(el('h4', `${m.teams[team]} ${t.runs}/${t.wickets} (${overText(t.balls)} ov, run rate ${rate(t)})`));
    t.overs.forEach((o, k) => {
      if (!o.length) return;
      const row = el('div', `Over ${k + 1}: ${o.reduce((sum, e) => sum + e.runs, 0)} runs `);
      row.append(...chips(o));
      nodes.push(row);
    });
    if (m.simple) continue;
    const { bat, bowl, extras: x } = stats(n, m);
    nodes.push(table([['Batter', 'R', 'B', '4s', '6s', 'SR'], ...[...bat].map(([k, p]) =>
      [`${player(team, k, m)}, ${p.out}`, p.r, p.b, p.f, p.x, p.b ? (p.r * 100 / p.b).toFixed(1) : '-'])]));
    nodes.push(el('p', `Extras ${x.wd + x.nb + x.b + x.lb} (wd ${x.wd}, nb ${x.nb}, b ${x.b}, lb ${x.lb})`));
    nodes.push(table([['Bowler', 'O', 'M', 'R', 'W', 'Econ'], ...[...bowl].map(([k, p]) =>
      [player(1 - team, k, m), overText(p.balls), p.m, p.r, p.w, p.balls ? (p.r * 6 / p.balls).toFixed(2) : '-'])]));
  }
  return nodes;
}

function leaders(list) {
  if (match.simple) return [];
  const runs = {}, wickets = {};
  list.forEach(m => [0, 1].forEach(n => {
    const team = battingTeam(n, m), { bat, bowl } = stats(n, m);
    const add = (o, t, k, v) => { const key = `${player(t, k, m)} (${m.teams[t]})`; o[key] = (o[key] || 0) + v; };
    bat.forEach((p, k) => add(runs, team, k, p.r));
    bowl.forEach((p, k) => add(wickets, 1 - team, k, p.w));
  }));
  const top = o => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 3);
  return [table([['Top run scorers', 'Runs'], ...top(runs)]), table([['Top wicket takers', 'Wickets'], ...top(wickets)])];
}

const played = () => finished() ? [...match.results, match] : match.results;

function seriesNodes() {
  if (match.total < 2) return [];
  const list = played(), wins = [0, 0], runs = [0, 0], lost = [0, 0];
  let ties = 0;
  list.forEach(m => {
    const w = winner(m);
    if (w < 0) ties++; else wins[w]++;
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
    ...[0, 1].map(n => el('p', `${match.teams[n]}: ${wins[n]} win(s), ${runs[n]} runs, ${lost[n]} wickets lost`)),
    el('p', `Ties: ${ties}`), ...leaders(list),
    ...list.map((m, k) => el('p', `Match ${k + 1}: ${result(m)}`))];
}

function fill(id, team, current, hide = []) {
  const options = match.names[team].map((name, k) => new Option(name, k)).filter(o => !hide.includes(Number(o.value)));
  $(id).replaceChildren(new Option('Choose', ''), ...options);
  $(id).value = current ?? '';
}

const alone = () => match.single && totals(match.inn).wickets >= match.players - 1;
const ready = () => {
  const c = match.now[match.inn];
  return match.simple || (c.s !== null && c.b !== null && (alone() || c.n !== null));
};

function crease() {
  const i = match.inn, team = battingTeam(i), c = match.now[i], t = totals(i);
  const gone = match.log[i].filter(e => e.how).map(e => e.out);
  const lastOver = t.balls && t.balls % 6 === 0 && !t.overs.at(-1).length ? t.overs.at(-2).at(-1).p.b : null;
  fill('s', team, c.s, [...gone, c.n]);
  fill('n', team, c.n, [...gone, c.s]);
  fill('b', 1 - team, c.b, match.players > 1 ? [lastOver] : []);
  $('n').parentElement.hidden = $('swap').hidden = alone();
  $('crease').hidden = $('live').hidden = match.simple || isOver(i);
  if (!match.simple) {
    const { bat, bowl } = stats(i, match);
    const batter = (k, star) => k === null ? null : `${player(team, k)}${star} ${bat.get(k)?.r ?? 0}(${bat.get(k)?.b ?? 0})`;
    const w = bowl.get(c.b);
    const bowler = c.b === null ? 'choose bowler' : `${player(1 - team, c.b)} ${overText(w?.balls ?? 0)}-${w?.r ?? 0}-${w?.w ?? 0}`;
    $('live').replaceChildren(
      el('span', [batter(c.s, '*'), batter(c.n, '')].filter(Boolean).join(', ') || 'choose batters'),
      el('span', `Bowl: ${bowler}`));
  }
  $('editNames').hidden = match.simple;
}

function render() {
  $('setup').hidden = !!match;
  for (const id of ['match', 'summary', 'details']) $(id).hidden = !match || view !== id;
  if (!match) return;
  const i = match.inn, t = totals(i), done = isOver(i);
  $('title').textContent = (match.total > 1 ? `Match ${match.results.length + 1} of ${match.total}: ` : '') + `${match.teams[battingTeam(i)]} batting`;
  $('score').textContent = `${t.runs}/${t.wickets}`;
  let info = `${overText(t.balls)} of ${match.overs} overs. Run rate ${rate(t)}`;
  if (i === 1) {
    info += `. Target ${target()}`;
    if (!done) info += `. Need ${target() - t.runs} from ${match.overs * 6 - t.balls} balls. Required rate ${((target() - t.runs) * 6 / (match.overs * 6 - t.balls)).toFixed(2)}`;
  }
  $('info').replaceChildren(...statBoxes(i));

  const newOver = t.balls > 0 && t.balls % 6 === 0 && !t.overs.at(-1).length;
  let status = '';
  if (done) status = i === 1 ? result() : `Innings over. Target ${target()}`;
  else if (!ready() && !pending) status = (newOver ? `Over ${t.balls / 6} complete. ` : '') + 'Choose the batters and bowler';
  else if (pending) status = `${{ wd: 'Wide', nb: 'No ball', b: 'Bye', lb: 'Leg bye', w: 'Wicket' }[pending]}: tap the extra runs taken (Dot for none). Tap again to cancel.`;
  else if (match.single && t.wickets === match.players - 1) status = 'Last player batting alone';
  $('status').textContent = status;

  $('over').replaceChildren(...chips(newOver ? t.overs.at(-2) : t.overs.at(-1)));
  document.querySelectorAll('#pad button').forEach(b => {
    b.disabled = done || !ready();
    b.classList.toggle('on', !!pending && b.dataset.kind === pending);
  });
  crease();
  if (done) $('wicket').hidden = true;
  $('end').hidden = done;
  $('next').hidden = !(done && i === 0);
  $('next').textContent = 'Start second innings';

  $('history').replaceChildren(...card(match, i));
  $('toSummary').hidden = !finished();

  if (view === 'summary' && finished()) {
    $('resultText').textContent = result();
    $('card').replaceChildren(...card(match));
    $('seriesBox').replaceChildren(...seriesNodes());
    $('nextBox').hidden = played().length >= match.total;
    $('nextFirst').replaceChildren(...match.teams.map((name, n) => new Option(name, n)));
    $('nextFirst').value = 1 - match.first;
    awards();
  }
  if (view === 'details') {
    const all = [...match.results, match];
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
  if (finished()) view = 'summary';
  save(); render();
  const hit = kind === 'run' || kind === 'nb' ? taken : 0;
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
  $('pickUndo').hidden = !match.log[match.inn].length;
  $('pickList').replaceChildren(...[...$(k).options].slice(1).map(o => {
    const button = el('button', o.text);
    button.onclick = () => {
      match.now[match.inn][k] = Number(o.value);
      save(); render(); ask();
    };
    return button;
  }));
  if (!box.open) box.showModal();
}
$('pickLater').onclick = () => $('pick').close();
$('pickUndo').onclick = () => { $('pick').close(); $('undo').click(); };

$('pad').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || isOver(match.inn) || !ready()) return;
  if (b.dataset.kind === 'w' && !match.simple) {
    pending = null;
    render();
    $('wicket').hidden = false;
    $('wDel').value = ''; $('who').value = 's'; $('wRuns').value = 0;
    fill('fielder', 1 - battingTeam(match.inn), null);
    wicketFields();
    $('wicket').scrollIntoView();
  } else if (b.dataset.kind) {
    pending = pending === b.dataset.kind ? null : b.dataset.kind;
    render();
  } else if (pending === 'w') addBall('run', Number(b.dataset.run), { how: 'Out', out: -1, fielder: null });
  else addBall(pending || 'run', Number(b.dataset.run));
});

function wicketFields() {
  const how = $('how').value;
  if (how !== 'Run out') $('who').value = 's';
  $('who').parentElement.hidden = $('wRuns').parentElement.hidden = how !== 'Run out';
  $('fielder').parentElement.hidden = !['Caught', 'Run out', 'Stumped'].includes(how);
}
$('how').onchange = wicketFields;

$('wSave').onclick = () => {
  const how = $('how').value, del = $('wDel').value, c = match.now[match.inn];
  const needs = ['Caught', 'Run out', 'Stumped'].includes(how);
  if (del === 'nb' && how !== 'Run out') return toast('Only a run out is allowed off a no ball.');
  if (del === 'wd' && !['Run out', 'Stumped', 'Hit wicket'].includes(how)) return toast('That is not possible off a wide.');
  if (needs && $('fielder').value === '') return toast('Choose the fielder.');
  const out = how === 'Run out' && $('who').value === 'n' && !alone() ? c.n : c.s;
  $('wicket').hidden = true;
  addBall(del || 'run', how === 'Run out' ? Math.max(0, Math.floor(Number($('wRuns').value))) : 0,
    { how, out, fielder: needs ? Number($('fielder').value) : null });
};
$('wCancel').onclick = () => { $('wicket').hidden = true; };

['s', 'n', 'b'].forEach(k => $(k).onchange = () => {
  match.now[match.inn][k] = $(k).value === '' ? null : Number($(k).value);
  save(); render();
});
$('swap').onclick = () => {
  const c = match.now[match.inn];
  [c.s, c.n] = [c.n, c.s];
  save(); render();
};
$('saveNames').onclick = () => {
  match.names = ['editA', 'editB'].map((id, n) => roster($(id).value, match.players, match.teams[n]));
  save(); render();
  $('editA').closest('details').open = false;
};
$('editNames').ontoggle = e => {
  if (e.target.open) ['editA', 'editB'].forEach((id, n) => $(id).value = match.names[n].join('\n'));
};

$('undo').onclick = () => {
  delete match.mom; delete match.mos;
  if (pending) { pending = null; return render(); }
  let i = match.inn;
  if (match.ended[i]) match.ended[i] = false;
  else if (match.log[i].length) match.now[i] = match.log[i].pop().p;
  else if (i === 1 && !match.target) match.inn = 0; // back to first innings
  save(); render();
};

$('end').onclick = async () => {
  if (!await sure('End this innings?')) return;
  match.ended[match.inn] = true;
  pending = null;
  if (finished()) view = 'summary';
  save(); render();
};

$('next').onclick = () => { match.inn = 1; save(); render(); ask(); };

document.querySelectorAll('.new').forEach(b => b.onclick = async () => {
  if (!await sure('Delete this match and series, and start again?')) return;
  try { localStorage.removeItem(KEY); } catch {}
  match = null; pending = null; view = 'match';
  render();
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

$('nextMatch').onclick = () => {
  const { results, mom, mos, ...last } = match;
  match = { ...last, results: [...results, last], first: Number($('nextFirst').value), inn: 0, log: [[], []], now: [blank(), blank()], ended: [false, false] };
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
function points(list) {
  const total = {};
  list.forEach(m => [0, 1].forEach(n => {
    const team = battingTeam(n, m), { bat, bowl } = stats(n, m);
    const add = (t, k, v) => { const key = `${player(t, k, m)} (${m.teams[t]})`; total[key] = (total[key] || 0) + v; };
    bat.forEach((p, k) => add(team, k, p.r));
    bowl.forEach((p, k) => add(1 - team, k, p.w * 20));
  }));
  return Object.entries(total).sort((x, y) => y[1] - x[1]);
}

function awards() {
  const series = match.total > 1 && played().length === match.total;
  $('momBox').hidden = match.simple;
  $('mosBox').hidden = match.simple || !series;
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
  for (let n = match.target ? 1 : 0; n < 2; n++) {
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
  lines.push('');
  if (!match.simple) {
    lines.push(`Player of the match: ${$('mom').value}`);
    if (!$('mosBox').hidden) lines.push(`Player of the series: ${$('mos').value}`);
  }
  if (match.total > 1) lines.push(seriesNodes()[0].textContent);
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
      const sub = row.sub, top = box(sub ? 76 : 50, r === 0 ? '#12965a' : r % 2 ? '#ffffff' : '#eaf5ee');
      const color = r === 0 ? '#fff' : '#1c2b22';
      text(row[0], 54, top + 34, color, 28, 'left', 470, true);
      if (sub) text(sub, 54, top + 64, '#687a6f', 23, 'left', 470);
      row.slice(1).forEach((v, n) => text(v, 620 + n * 102, top + 34, color, 28, 'right', 96, r === 0));
    });
  };

  y = 30;
  bar(`${match.teams[0]} v ${match.teams[1]}`, '#0b3d2e', '#fff', 40);
  bar(result(), '#ffd166', '#222');
  for (let n = match.target ? 1 : 0; n < 2; n++) {
    const t = totals(n), team = battingTeam(n);
    y += 24;
    bar(`${match.teams[team]}  ${t.runs}/${t.wickets}  (${overText(t.balls)} ov, RR ${rate(t)})`, n ? '#1565c0' : '#6a1b9a', '#fff');
    if (!match.simple) {
      const { bat, bowl, extras: x } = stats(n, match);
      grid(['Batter', 'R', 'B', '4s', '6s', 'SR'], [...bat].map(([k, p]) => Object.assign(
        [player(team, k), p.r, p.b, p.f, p.x, p.b ? (p.r * 100 / p.b).toFixed(0) : '-'], { sub: p.out })));
      grid([`Extras (wd ${x.wd}, nb ${x.nb}, b ${x.b}, lb ${x.lb})`, x.wd + x.nb + x.b + x.lb], []);
      const waiting = match.names[team].filter((_, k) => !bat.has(k));
      if (waiting.length) grid([`Did not bat: ${waiting.join(', ')}`], []);
      grid(['Bowler', 'O', 'M', 'R', 'W', 'Econ'], [...bowl].map(([k, p]) =>
        [player(1 - team, k), overText(p.balls), p.m, p.r, p.w, p.balls ? (p.r * 6 / p.balls).toFixed(1) : '-']));
    }
    grid(['Over by over', '', '', '', '', 'Runs'], t.overs.filter(o => o.length).map((o, k) =>
      [`${k + 1}:  ${o.map(label).join('  ')}`, '', '', '', '', o.reduce((sum, e) => sum + e.runs, 0)]));
  }
  y += 24;
  if (!match.simple) {
    bar(`Player of the match: ${$('mom').value}`, '#ffd166', '#222', 28);
    if (!$('mosBox').hidden) bar(`Player of the series: ${$('mos').value}`, '#ffd166', '#222', 28);
  }
  if (match.total > 1) bar(seriesNodes()[0].textContent, '#0b3d2e', '#fff', 28);

  c.width = W; c.height = y + 30;
  g.fillStyle = '#f4f7f5'; g.fillRect(0, 0, W, c.height);
  ops.forEach(draw => draw());
  return c;
}

$('shareImage').onclick = () => {
  scoreImage().toBlob(blob => {
    const file = new File([blob], 'scorecard.png', { type: 'image/png' });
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
  whole('series', 'Matches in series', 1, 15);
  whole('wide', 'Runs for a wide', 0, 10);
  whole('noball', 'Runs for a no-ball', 0, 10);
  if ($('target').value || $('target').validity.badInput) whole('target', 'Target', 1, 1000);
  for (const id of ['namesA', 'namesB']) {
    const names = $(id).value.split('\n').map(x => x.trim().toLowerCase()).filter(Boolean);
    const team = `Team ${id.at(-1)}`;
    if (new Set(names).size !== names.length) fail(id, `${team} has the same player name twice.`);
    if (names.length > Number($('players').value)) fail(id, `${team} has more names than players per side.`);
  }
  $('error').replaceChildren(...errors.map(([, message]) => el('span', message)));
  errors.forEach(([id]) => $(id).classList.add('bad'));
  if (errors.length) $(errors[0][0]).focus();
  return !errors.length;
}
$('setup').addEventListener('input', e => e.target.classList.remove('bad'));

$('start').onclick = () => {
  const num = id => Number($(id).value);
  const teams = [$('teamA').value.trim(), $('teamB').value.trim()];
  const single = $('single').checked;
  if (!validate()) return;
  const chase = num('target');
  match = {
    teams, single, players: num('players'), overs: num('overs'), wide: num('wide'), noball: num('noball'),
    // in chase-only mode the selected team is the one batting now
    first: chase ? 1 - num('first') : num('first'),
    total: chase ? 1 : num('series'), results: [],
    names: ['namesA', 'namesB'].map((id, n) => roster($(id).value, num('players'), teams[n])),
    now: [blank(), blank()],
    simple: !$('namesA').value.trim() && !$('namesB').value.trim(),
    target: chase, inn: chase ? 1 : 0, log: [[], []], ended: [false, false]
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
function demo() {
  const names = [['Amit', 'Rahul', 'Kiran', 'Sachin', 'Omkar'], ['Sameer', 'Vikas', 'Nitin', 'Prasad', 'Yogesh']];
  match = { teams: ['Tigers', 'Lions'], single: true, players: 5, overs: 2, wide: 1, noball: 1, total: 3, results: [],
    names, simple: false, target: 0, first: 0, inn: 0, log: [[], []], now: [blank(), blank()], ended: [false, false] };
  const play = balls => [...balls].forEach(x => {
    const c = match.now[match.inn], out = match.log[match.inn].filter(e => e.how).map(e => e.out);
    const free = () => names[0].map((_, k) => k).find(k => !out.includes(k) && k !== c.s && k !== c.n);
    c.s ??= free();
    if (!alone()) c.n ??= free();
    c.b ??= Math.floor(totals(match.inn).balls / 6) % 2 + 2;
    if (x === 'W') addBall('run', 0, { how: 'Bowled', out: c.s, fielder: null });
    else addBall('run', Number(x));
  });
  const next = () => {
    const { results, ...last } = match;
    match = { ...last, results: [...results, last], first: 1 - last.first, inn: 0, log: [[], []], now: [blank(), blank()], ended: [false, false] };
  };
  play('41062 1W41126'.replace(' ', '')); match.inn = 1; play('64126444'); next();
  play('1462W4160241'); match.inn = 1; play('10W120410101'); next();
  play('2416014W6121'); match.inn = 1; play('461246');
  view = 'match';
  $('fx').className = '';
  save(); render(); scrollTo(0, 0);
}
$('demo').onclick = demo;

let tab = 'live';
const wide = matchMedia('(min-width: 860px)');
const baseRender = render;
render = function () {
  baseRender();
  if (match) $('tossScreen').hidden = true;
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
    if (e.runs && (e.how || e.kind !== 'run')) text += ` ${e.runs} run(s) added.`;
    const special = [];
    if (!match.simple) {
      const { s, b } = e.p, team = battingTeam(i);
      text = `${player(1 - team, b)} to ${player(team, s)}: ${text}`;
      const before = runs[s] || 0;
      runs[s] = before + (e.kind === 'run' || e.kind === 'nb' ? e.extra : 0);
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
  if (finished() && i === 1) out.push(el('div', `That is the match! ${result()}.`, 'feed special'));
  return out.reverse();
}

function thisOver(i) {
  const overs = totals(i).overs, last = overs.at(-1).length ? overs.at(-1) : overs.at(-2) || [];
  const row = el('div', 'This over ');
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
  const extras = all.reduce((sum, e) => sum + (e.kind === 'run' ? 0 : e.kind === 'nb' ? e.runs - e.extra : e.runs), 0);
  const count = n => all.filter(e => (e.kind === 'run' || e.kind === 'nb') && e.extra === n).length;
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
  return isOver(0) ? [inningsBreak(), ...commentary(0)] : commentary(0);
}

function renderViewer() {
  const i = match.inn, t = totals(i), team = battingTeam(i);
  $('vTitle').textContent = `${match.teams[0]} v ${match.teams[1]}`;
  $('vScore').textContent = `${match.teams[team]} ${t.runs}/${t.wickets}`;
  $('vInfo').className = 'stats';
  $('vInfo').replaceChildren(...(finished() ? [el('b', result())] : statBoxes(i)));
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  let nodes;
  if (tab === 'card') nodes = card(match, i);
  else if (tab === 'series') nodes = seriesNodes();
  else {
    nodes = [thisOver(i), ...fullCommentary(i)];
    if (!match.simple && !finished()) {
      nodes.unshift(...playerBoxes(i));
    }
  }
  $('vBody').replaceChildren(...nodes);
}

document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; renderViewer(); });
document.querySelectorAll('[data-call]').forEach(b => b.onclick = () => {
  $('call').value = b.dataset.call;
  document.querySelectorAll('[data-call]').forEach(x => x.classList.toggle('on', x === b));
});
const step = toToss => { $('setup').hidden = toToss; $('tossScreen').hidden = !toToss; scrollTo(0, 0); };
$('toToss').onclick = () => { if (validate()) step(true); };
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
  for (const id of ['match', 'summary']) {
    const button = el('button', 'Share live link', 'primary');
    button.onclick = shareLive;
    $(id).insertBefore(button, $(id).children[1]);
  }
  // a new match gets a new link; the next match of a series keeps the same one
  $('start').addEventListener('click', () => { localStorage.removeItem(LIVE_KEY); });
  $('demo').addEventListener('click', () => { localStorage.removeItem(LIVE_KEY); });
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