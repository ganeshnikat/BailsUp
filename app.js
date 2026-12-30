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
const chips = balls => balls.map(e => el('span', label(e), 'ball' + (e.how ? ' w' : '')));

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
  $('crease').hidden = match.simple || isOver(i);
  document.querySelector('details').hidden = match.simple;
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
  $('info').textContent = info;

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
  if (del === 'nb' && how !== 'Run out') return alert('Only a run out is allowed off a no ball.');
  if (del === 'wd' && !['Run out', 'Stumped', 'Hit wicket'].includes(how)) return alert('That is not possible off a wide.');
  if (needs && $('fielder').value === '') return alert('Choose the fielder.');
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
document.querySelector('details').ontoggle = e => {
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

$('end').onclick = () => {
  if (!confirm('End this innings?')) return;
  match.ended[match.inn] = true;
  pending = null;
  if (finished()) view = 'summary';
  save(); render();
};

$('next').onclick = () => { match.inn = 1; save(); render(); ask(); };

document.querySelectorAll('.new').forEach(b => b.onclick = () => {
  if (!confirm('Delete this match and series, and start again?')) return;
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

$('start').onclick = () => {
  const num = id => Number($(id).value);
  const teams = [$('teamA').value.trim(), $('teamB').value.trim()];
  const single = $('single').checked;
  const whole = (id, min) => Number.isInteger(num(id)) && num(id) >= min && $(id).value !== '';
  if (!teams[0] || !teams[1] || !whole('players', single ? 1 : 2) || !whole('overs', 1) ||
      !whole('series', 1) || !whole('wide', 0) || !whole('noball', 0) || ($('target').value && !whole('target', 1))) {
    $('error').textContent = 'Fill in both team names and use whole numbers. Without single batting, each side needs 2 players.';
    return;
  }
  $('error').textContent = '';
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
  save(); render(); ask();
};

try {
  const stored = JSON.parse(localStorage.getItem(KEY));
  if (stored?.log?.length === 2) match = { total: 1, results: [], ...stored };
} catch {}
if (match && finished()) view = 'summary';
render();
ask();
