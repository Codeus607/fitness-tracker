'use strict';
// Strength ranks for the five main barbell lifts. Loaded before app.js; uses its helpers at call time.
//
// A lift's rank comes from its best estimated 1RM (Brzycki, working sets) of the last 12 months, so a
// rank drops once the set that earned it is a year old. Thresholds are bodyweight multiples, applied
// to the average bodyweight of the last 6 months (so they don't move with every weigh-in), rounded
// to 2.5 kg. The overall rank is the average of the five lifts.

const RANKS = [
  // hi / mid / lo: badge metal, t: text colour on the dark background
  { name: 'Iron', hi: '#e3e8ee', mid: '#8a95a3', lo: '#353c46', t: '#b4bec9' },
  { name: 'Bronze', hi: '#ffd3ae', mid: '#c47a43', lo: '#5e2f12', t: '#e59a62' },
  { name: 'Silver', hi: '#ffffff', mid: '#b8c4d0', lo: '#56636f', t: '#dfe7ee' },
  { name: 'Gold', hi: '#fff4b5', mid: '#efb72a', lo: '#7d4f03', t: '#f5c542' },
  { name: 'Platinum', hi: '#d8fff5', mid: '#3fcfae', lo: '#0f5f50', t: '#5fe3c4' },
  { name: 'Diamond', hi: '#eee9ff', mid: '#9d8cff', lo: '#3b2c9e', t: '#b3a6ff' },
  { name: 'Champion', hi: '#ffd0d6', mid: '#e23b58', lo: '#5c0a1d', t: '#ff6b84', rim: ['#fff1b0', '#e9b52c', '#7a4d02'] },
];
const UNRANKED = { name: 'Unranked', t: '#a9b6cc' };
const rankOf = idx => idx ? RANKS[idx - 1] : UNRANKED;

// m: bodyweight multiple needed for Iron … Champion
const RANK_LIFTS = [
  { ex: 'BB Bench Press', name: 'bench press', m: [0.50, 0.75, 0.95, 1.20, 1.45, 1.75, 2.20] },
  { ex: 'BB Squat', name: 'squat', m: [0.65, 0.95, 1.25, 1.55, 1.90, 2.30, 2.85] },
  { ex: 'BB Deadlift', name: 'deadlift', m: [0.80, 1.15, 1.45, 1.80, 2.20, 2.70, 3.25] },
  { ex: 'BB Overhead Press', name: 'overhead press', m: [0.33, 0.48, 0.63, 0.77, 0.95, 1.15, 1.43] },
  { ex: 'BB Row', name: 'barbell row', m: [0.40, 0.60, 0.77, 0.95, 1.20, 1.45, 1.80] },
];
// which lift colours each muscle of the body map
const RANK_MUSCLES = {
  chest: 0, triceps: 0,
  quads: 1, glutes: 1, adductors: 1,
  hamstrings: 2, lowerBack: 2, traps: 2, forearms: 2,
  frontDelt: 3, sideDelt: 3,
  lats: 4, upperBack: 4, rearDelt: 4, biceps: 4,
};
const RANK_DEFAULT_BW = 84; // until a weight is logged
const RANK_WINDOW = 365, BW_WINDOW = 183;

const addDays = (d, n) => iso(new Date(dayMs(d) + n * 864e5));

// average of the weigh-ins of the last 6 months, else the latest one, else the default
function rankBodyweight() {
  const t = today();
  const recent = S.bw.filter(b => { const d = daysBetween(b.date, t); return d >= 0 && d <= BW_WINDOW; });
  if (recent.length) return { kg: sum(recent, b => b.kg) / recent.length, n: recent.length, how: 'avg' };
  if (S.bw.length) return { kg: S.bw[S.bw.length - 1].kg, n: 1, how: 'last' };
  return { kg: RANK_DEFAULT_BW, n: 0, how: 'default' };
}
const thresholds = (lift, bw) => lift.m.map(x => Math.round(x * bw / 2.5) * 2.5);

// every working set of the lift with its estimated 1RM, oldest first
function liftSets(ex) {
  return (S.hist[ex] || []).flatMap(h => working(h.sets).filter(s => s.weight > 0).map(s => ({ s, date: h.w.date, e1: brz(s.weight, s.reps) })));
}

function liftRank(lift, bw = rankBodyweight().kg) {
  const t = today(), thr = thresholds(lift, bw);
  const all = liftSets(lift.ex);
  const inWindow = all.filter(x => { const d = daysBetween(x.date, t); return d >= 0 && d < RANK_WINDOW; });
  const best = inWindow.reduce((b, x) => !b || x.e1 > b.e1 ? x : b, null);
  const ever = all.reduce((b, x) => !b || x.e1 > b.e1 ? x : b, null);
  const e1 = best ? best.e1 : 0;
  const idx = thr.filter(v => e1 >= v).length;
  const lo = idx ? thr[idx - 1] : 0, next = idx < 7 ? thr[idx] : null;
  const progress = next == null ? 1 : Math.max(0, Math.min(1, (e1 - lo) / (next - lo)));
  // the rank is kept until the newest set that reaches it turns a year old
  let keepUntil = null;
  if (idx) {
    const holders = inWindow.filter(x => x.e1 >= lo);
    keepUntil = addDays(holders[holders.length - 1].date, RANK_WINDOW);
  }
  return { lift, thr, idx, e1, best, ever, next, progress, keepUntil, logged: all.length > 0 };
}

function allRanks() {
  const bw = rankBodyweight();
  const lifts = RANK_LIFTS.map(l => liftRank(l, bw.kg));
  const avg = sum(lifts, r => Math.min(7, r.idx + (r.idx < 7 ? r.progress : 0))) / lifts.length;
  const idx = Math.min(7, Math.floor(avg + 1e-9));
  return { bw, lifts, overall: { idx, avg, progress: idx < 7 ? avg - idx : 1 } };
}

const rankLiftOf = ex => RANK_LIFTS.find(l => l.ex === ex);
const rankIdx = ex => { const l = rankLiftOf(ex); return l ? liftRank(l).idx : null; };

// ---------- badges (SVG, drawn here) ----------
let badgeSeq = 0;
const hexPts = (r, cy = 0) => Array.from({ length: 6 }, (_, k) => {
  const a = (k * 60 - 90) * Math.PI / 180;
  return [+(r * Math.cos(a)).toFixed(2), +(cy + r * Math.sin(a)).toFixed(2)];
});
const ptsStr = p => p.map(q => q.join(',')).join(' ');
function starPath(R, r, cy = 0) {
  return 'M' + Array.from({ length: 10 }, (_, k) => {
    const a = (k * 36 - 90) * Math.PI / 180, rr = k % 2 ? r : R;
    return `${(rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
  }).join('L') + 'Z';
}

const EMBLEMS = [
  // Iron: dumbbell
  `<rect x="-11" y="-2.4" width="22" height="4.8" rx="1.2"/><rect x="-14.5" y="-9" width="5.5" height="18" rx="1.5"/><rect x="9" y="-9" width="5.5" height="18" rx="1.5"/><rect x="-18" y="-5.5" width="3.5" height="11" rx="1.2"/><rect x="14.5" y="-5.5" width="3.5" height="11" rx="1.2"/>`,
  // Bronze: one chevron
  `<path d="M-13,1 L0,-10 L13,1 L13,8 L0,-3 L-13,8Z" stroke-linejoin="round"/>`,
  // Silver: two chevrons
  `<path d="M-13,-3 L0,-14 L13,-3 L13,3.5 L0,-7.5 L-13,3.5Z" stroke-linejoin="round"/><path d="M-13,8 L0,-3 L13,8 L13,14.5 L0,3.5 L-13,14.5Z" stroke-linejoin="round"/>`,
  // Gold: star
  `<path d="${starPath(15, 6.6, 1)}" stroke-linejoin="round"/>`,
  // Platinum: cut gem
  `<path d="M0,-15 L12,0 L0,15 L-12,0Z" stroke-linejoin="round"/><path d="M-12,0 L12,0 M0,-15 L-4.5,0 L0,15 L4.5,0Z" fill="none" stroke-opacity=".55"/>`,
  // Diamond: brilliant cut
  `<path d="M-15,-4 L-8.5,-12 L8.5,-12 L15,-4 L0,14Z" stroke-linejoin="round"/><path d="M-15,-4 L15,-4 M-8.5,-12 L-4,-4 L0,14 L4,-4 L8.5,-12 M0,-12 L-4,-4 M0,-12 L4,-4" fill="none" stroke-opacity=".55"/>`,
  // Champion: crown
  `<path d="M-15,9 L-16,-6 L-7.5,1 L0,-13 L7.5,1 L16,-6 L15,9Z" stroke-linejoin="round"/><rect x="-15" y="9" width="30" height="5" rx="1.5"/><circle cx="-16" cy="-7.5" r="2.4"/><circle cx="16" cy="-7.5" r="2.4"/><circle cx="0" cy="-14.5" r="2.6"/>`,
];

// size in px; idx 0 = unranked; locked = greyed out (ladder ranks not reached yet)
function badge(idx, size = 64, extra = '') {
  const id = 'bdg' + (++badgeSeq);
  const attrs = `class="badge ${extra}" width="${size}" height="${Math.round(size * 104 / 124)}" viewBox="-62 -54 124 104" aria-hidden="true"`;
  if (!idx) return `<svg ${attrs}><polygon points="${ptsStr(hexPts(34))}" fill="rgba(76,86,106,.3)" stroke="#7b88a1" stroke-width="3" stroke-dasharray="7 6"/>
    <text x="0" y="9" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="26" font-weight="600" fill="#7b88a1">?</text></svg>`;
  const r = RANKS[idx - 1];
  const [rh, rm, rl] = r.rim || [r.hi, r.mid, r.lo];
  const outer = hexPts(36), inner = hexPts(28.5);

  // wings from Silver up: more and longer feathers per rank
  let wings = '';
  if (idx >= 3) {
    const n = idx >= 6 ? 4 : idx >= 4 ? 3 : 2;
    const len = [0, 0, 0, 25, 29, 31, 34, 36][idx];
    let f = '';
    for (let k = n - 1; k >= 0; k--) {
      const y0 = -12 + k * 8, L = len - k * 5, tx = -25 - L, ty = y0 - 15 + k * 3.5;
      f += `<path d="M-24,${y0 - 5} Q${(-24 - L * 0.5).toFixed(1)},${y0 - 9} ${tx},${ty} Q${(tx + L * 0.3).toFixed(1)},${ty + 10} -24,${y0 + 5}Z"/>`;
    }
    const g = `<g fill="url(#${id}w)" stroke="${r.lo}" stroke-width="1.2" stroke-linejoin="round">${f}</g>`;
    wings = g + `<g transform="scale(-1,1)">${g}</g>`;
  }
  // ribbon tails from Gold up
  const ribbon = idx >= 4 ? `<g stroke-linejoin="round" stroke-width="1.2">
      <path d="M-17,22 L-17,44 L-8,37 L0,44 L0,26Z" fill="${idx === 7 ? r.mid : '#b8324a'}" stroke="${idx === 7 ? r.lo : '#5e1222'}"/>
      <path d="M17,22 L17,44 L8,37 L0,44 L0,26Z" fill="${idx === 7 ? r.lo : '#8f2438'}" stroke="${idx === 7 ? r.lo : '#5e1222'}"/></g>` : '';
  // spikes above the top corner for Diamond and Champion
  const spikes = idx >= 6 ? `<g fill="url(#${id}m)" stroke="${rl}" stroke-width="1.2" stroke-linejoin="round">
      <path d="M-13,-31 L-17,-44 L-5,-35Z"/><path d="M13,-31 L17,-44 L5,-35Z"/><path d="M-4,-36 L0,-50 L4,-36Z"/></g>` : '';
  const glow = idx >= 5 ? `<circle r="40" fill="${r.mid}" opacity=".35" filter="url(#${id}b)"/>` : '';
  // bevel: lines from the inner to the outer corners
  const facets = outer.map((p, k) => `<path d="M${inner[k].join(',')} L${p.join(',')}"/>`).join('');
  const shine = `M${inner[5].join(',')} L${inner[0].join(',')} L${inner[1].join(',')} L${inner[1][0]},-2 Q0,6 ${inner[5][0]},-2Z`;

  return `<svg ${attrs}>
    <defs>
      <linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rh}"/><stop offset=".5" stop-color="${rm}"/><stop offset="1" stop-color="${rl}"/></linearGradient>
      <radialGradient id="${id}f" cx=".5" cy=".3" r=".75"><stop offset="0" stop-color="${r.hi}"/><stop offset=".55" stop-color="${r.mid}"/><stop offset="1" stop-color="${r.lo}"/></radialGradient>
      <linearGradient id="${id}w" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${r.hi}"/><stop offset=".6" stop-color="${r.mid}"/><stop offset="1" stop-color="${r.lo}"/></linearGradient>
      <linearGradient id="${id}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${r.hi}"/></linearGradient>
      <filter id="${id}b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="7"/></filter>
    </defs>
    ${glow}${wings}${ribbon}${spikes}
    <polygon points="${ptsStr(outer)}" fill="url(#${id}m)" stroke="${rl}" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="${ptsStr(inner)}" fill="url(#${id}f)" stroke="${rl}" stroke-width="1.5" stroke-linejoin="round"/>
    <g stroke="#ffffff" stroke-opacity=".35" stroke-width="1">${facets}</g>
    <g fill="url(#${id}e)" stroke="${r.lo}" stroke-width="1.4" transform="scale(1.18)">${EMBLEMS[idx - 1]}</g>
    <path d="${shine}" fill="#ffffff" opacity=".16"/>
  </svg>`;
}

// ---------- views ----------
const kg1 = n => fmt(n.toFixed(1));
const rankStyle = idx => `--rk:${rankOf(idx).t}`;

function rankBar(r) {
  const cur = rankOf(r.idx), nxt = r.idx < 7 ? RANKS[r.idx] : cur;
  return `<div class="rk-bar"><div style="width:${(r.progress * 100).toFixed(1)}%;background:linear-gradient(90deg,${cur.t},${nxt.t})"></div></div>`;
}

function nextLine(r) {
  if (r.idx === 7) return '<span class="good">top rank reached</span>';
  const n = RANKS[r.idx];
  return `<span style="color:${n.t}">${n.name}</span> at ${fmt(r.next)} kg · ${kg1(r.next - r.e1)} kg to go`;
}

// warn when the rank is about to expire (its set turns a year old within 6 weeks)
function expiryLine(r) {
  if (!r.keepUntil) return '';
  const d = daysBetween(today(), r.keepUntil);
  return d <= 42 ? `<div class="rk-warn">⚠ drops on ${esc(prettyDate(r.keepUntil, { day: 'numeric', month: 'short' }))} unless you hit ${fmt(r.thr[r.idx - 1])} kg est. again</div>` : '';
}

function bwLine(bw) {
  return bw.how === 'avg' ? `based on ${kg1(bw.kg)} kg bodyweight (average of ${bw.n} weigh-in${bw.n > 1 ? 's' : ''} in 6 months)`
    : bw.how === 'last' ? `based on ${kg1(bw.kg)} kg bodyweight (last weigh-in, none in 6 months)`
    : `based on ${RANK_DEFAULT_BW} kg bodyweight (default, log your weight in stats)`;
}

function rankBodyMap(lifts) {
  const vals = {};
  for (const [mu, li] of Object.entries(RANK_MUSCLES)) {
    const r = lifts[li], rk = rankOf(r.idx);
    vals[mu] = r.idx ? { fill: rk.mid, tip: `<b>${MUSCLE_NAMES[mu]}</b><br>${r.lift.name}: ${rk.name}` } : { v: null, tip: `<b>${MUSCLE_NAMES[mu]}</b><br>${r.lift.name}: unranked` };
  }
  return bodyMap(vals, ['#000000', '#000000'], 'muscles coloured by the rank of the lift that trains them');
}

function viewRanks() {
  const { bw, lifts, overall } = allRanks();
  const o = rankOf(overall.idx);
  const nextO = overall.idx < 7 ? RANKS[overall.idx] : null;
  return `
    <h1>ranks</h1>
    <div class="card rk-hero" style="${rankStyle(overall.idx)}">
      <div class="rk-hero-top">
        ${badge(overall.idx, 130, 'rk-glow')}
        <div class="grow">
          <div class="rk-label">overall</div>
          <div class="rk-title">${o.name}</div>
          <div class="rk-sub">score ${overall.avg.toFixed(2)} / 7 · average of ${lifts.length} lifts</div>
          ${rankBar(overall)}
          <div class="rk-sub">${nextO ? `<span style="color:${nextO.t}">${nextO.name}</span> at an average of ${overall.idx + 1}.00` : '<span class="good">top rank reached</span>'}</div>
        </div>
      </div>
      ${rankBodyMap(lifts)}
      <div class="rk-legend">${RANKS.map((r, k) => `<span><i style="background:${r.mid}"></i>${r.name.toLowerCase()}</span>`).join('')}</div>
    </div>

    <h2>lifts</h2>
    ${lifts.map(r => {
      const rk = rankOf(r.idx);
      return `<button class="card link rk-card" style="${rankStyle(r.idx)}" data-act="openRank" data-ex="${esc(r.lift.ex)}">
        ${badge(r.idx, 92)}
        <div class="grow">
          <div class="row between"><span class="rk-lift">${esc(r.lift.name)}</span><span class="rk-e1">${r.best ? kg1(r.e1) + ' kg' : '—'}</span></div>
          <div class="rk-rank">${rk.name}</div>
          ${rankBar(r)}
          <div class="rk-sub">${r.best ? nextLine(r) : r.logged ? 'no set in the last 12 months' : 'not logged yet'}</div>
          ${expiryLine(r)}
        </div>
      </button>`;
    }).join('')}
    <p class="meta">${bwLine(bw)} · rank = best est. 1RM (Brzycki) of the last 12 months · tap a lift for its ladder</p>`;
}

function viewRankLadder(ex) {
  const lift = rankLiftOf(ex);
  if (!lift) return '<button class="btn ghost small" data-act="back">← back</button><p class="meta">not a ranked lift</p>';
  const bw = rankBodyweight();
  const r = liftRank(lift, bw.kg);
  const i = info(ex);
  const rows = RANKS.map((rk, k) => ({ rk, k: k + 1 })).reverse().map(({ rk, k }, row) => {
    const state = k < r.idx ? 'done' : k === r.idx ? 'cur' : 'locked';
    const status = state === 'cur' ? `you · ${kg1(r.e1)} kg`
      : state === 'done' ? '✓ reached'
      : `+${kg1(r.thr[k - 1] - r.e1)} kg`;
    return `<div class="rk-step ${state}" style="--rk:${rk.t};--i:${row}">
      ${badge(k, state === 'cur' ? 100 : 70, state === 'cur' ? 'rk-glow' : '')}
      <div class="grow">
        <div class="rk-rank">${rk.name}</div>
        <div class="rk-sub">${fmt(r.thr[k - 1])} kg <span class="muted" style="opacity:.7">${lift.m[k - 1].toFixed(2)}×</span></div>
      </div>
      <div class="rk-status">${status}</div>
    </div>`;
  }).join('');
  return `
    <button class="btn ghost small" data-act="back">← back</button>
    <h1>${esc(ex)}</h1>
    <div class="meta" style="margin:-8px 0 14px">rank ladder</div>
    <div class="card rk-best" style="${rankStyle(r.idx)}">
      <div class="rk-label">best set · last 12 months</div>
      <div class="rk-rank" style="margin-top:2px">${r.best ? `${esc(setLabel(r.best.s, i))} kg <span class="rk-e1">→ ${kg1(r.e1)} kg est. 1RM</span>` : '—'}</div>
      ${r.best ? `<div class="meta" style="margin:4px 0 0">set on ${esc(prettyDate(r.best.date, { day: 'numeric', month: 'short', year: 'numeric' }))}${r.keepUntil ? ` · ${rankOf(r.idx).name} kept until ${esc(prettyDate(r.keepUntil, { day: 'numeric', month: 'short', year: 'numeric' }))}` : ''}</div>` : ''}
      ${r.ever && r.ever.e1 > r.e1 + 0.01 ? `<div class="meta" style="margin:4px 0 0">all-time best ${esc(setLabel(r.ever.s, i))} (${kg1(r.ever.e1)} kg est.) on ${esc(r.ever.date)}, older than a year</div>` : ''}
      ${rankBar(r)}
      <div class="rk-sub">${r.best ? nextLine(r) : 'log a working set to get ranked'}</div>
      ${expiryLine(r)}
    </div>
    <div class="rk-ladder">${rows}</div>
    <p class="meta">${bwLine(bw)} · ×: multiple of that bodyweight</p>
    <button class="btn block" data-act="openEx" data-ex="${esc(ex)}">exercise details</button>`;
}

// celebration sheet after a set that ranks a lift up
function showRankUp(ex, from, to) {
  const rk = RANKS[to - 1], lift = rankLiftOf(ex), r = liftRank(lift);
  $('#sheet').innerHTML = `
    <div class="sheet-body rk-up" role="dialog" aria-label="rank up" style="--rk:${rk.t}">
      <div class="rk-up-label">rank up</div>
      <div class="rk-up-badge">${badge(to, 200, 'rk-glow')}</div>
      <div class="rk-title">${rk.name}</div>
      <div class="rk-sub">${esc(lift.name)} · ${rankOf(from).name} → ${rk.name} · ${kg1(r.e1)} kg est. 1RM</div>
      <div style="height:16px"></div>
      <button class="btn primary block" data-act="closeSheet">nice 💪</button>
    </div>`;
  $('#sheet').hidden = false;
}
