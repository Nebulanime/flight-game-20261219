'use strict';
/* panels.js — DOM overlays: title/hangar menu (5 course cards, 4 aircraft
   cards with stat bars + procedural portraits, logbook, quests, how to
   play), pause/help, and the end-of-flight score screen. Logbook persists
   in localStorage; shot modes seed a plausible logbook. */
window.AR = window.AR || {};

AR.Logbook = {
  KEY: 'aurora-runner-logbook-v1',
  data: null,
  load: function () {
    if (this.data) return this.data;
    let raw = null;
    try { raw = window.localStorage.getItem(this.KEY); } catch (e) { raw = null; }
    if (raw) {
      try { this.data = JSON.parse(raw); } catch (e) { this.data = null; }
    }
    if (!this.data || typeof this.data !== 'object') {
      this.data = { flights: 0, totalRings: 0, totalStars: 0, best: {}, medals: 0, greasers: 0, cleanSweeps: 0 };
    }
    return this.data;
  },
  save: function () {
    try { window.localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { /* private mode */ }
  },
  level: function () {
    const d = this.load();
    return Math.min(4, Math.floor((d.flights + d.cleanSweeps * 2) / 2));
  },
  record: function (courseId, score, run) {
    const d = this.load();
    d.flights += 1;
    d.totalRings += run.ringsClean;
    d.totalStars += run.stars;
    if (!d.best[courseId] || score.total > d.best[courseId]) d.best[courseId] = score.total;
    if (score.grade === 'S' || score.grade === 'A') d.medals += 1;
    if (run.landing && run.landing.grade === 'greaser') d.greasers += 1;
    if (run.ringsClean === AR.RING_COUNT) d.cleanSweeps += 1;
    this.save();
    return d;
  },
  seedDemo: function () {
    this.data = {
      flights: 14, totalRings: 121, totalStars: 63, medals: 5, greasers: 3, cleanSweeps: 2,
      best: { terrace: 10420, riverbend: 9180, pine: 8640, coast: 7920, aurora: 8110 },
    };
    return this.data;
  },
};

AR.QUESTS = [
  { id: 'sweep', name: 'Clean Sweep — thread all 12 rings', target: 12, unit: 'rings in one flight' },
  { id: 'greaser', name: 'Greaser — touchdown gentler than −170 fpm', target: 1, unit: 'smooth landing' },
  { id: 'pristine', name: 'Pristine Post — land with 100% hull', target: 100, unit: '% hull' },
  { id: 'stars', name: 'Star Courier — collect all 8 beacons', target: 8, unit: 'beacons' },
  { id: 'aurora', name: 'Aurora Post — finish Aurora Night', target: 1, unit: 'night landing' },
];

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function statBar(label, value) {
  return '<div class="stat"><span>' + label + '</span>' +
    '<span class="track"><span class="fill" style="display:block;width:' + value + '%"></span></span>' +
    '<span>' + value + '</span></div>';
}

/* Menu / hangar. sel = {courseId, aircraftId}; callbacks onPickCourse,
   onPickAircraft, onTakeOff. Aircraft portraits drawn after insert. */
AR.renderMenu = function (overlay, sel, callbacks) {
  const log = AR.Logbook.load();
  const level = AR.Logbook.level();
  let courseCards = '';
  for (const c of AR.COURSES) {
    const locked = c.unlockLevel > level && !sel.unlockAll;
    const best = log.best[c.id] ? 'Best ' + AR.fmtNum(log.best[c.id]) : 'Not flown yet';
    courseCards +=
      '<button type="button" class="course' + (c.id === sel.courseId ? ' sel' : '') + '" data-course="' + c.id + '"' +
      (locked ? ' disabled' : '') + '>' +
      '<span class="swatch" style="display:block;background:linear-gradient(180deg,' +
        c.sky[0] + ',' + c.sky[2] + ' 62%,' + c.fields[0] + ')"></span>' +
      '<b>' + esc(c.name) + '</b>' +
      '<small>' + esc(c.blurb) + '</small>' +
      '<small>Wind ' + c.windKt + ' kt · 12 rings · 8 stars</small>' +
      '<small>' + (locked
        ? '<span class="lock">🔒 Logbook level ' + c.unlockLevel + '</span>'
        : best) + '</small></button>';
  }
  let planeCards = '';
  for (const a of AR.AIRCRAFT) {
    planeCards +=
      '<button type="button" class="plane-card' + (a.id === sel.aircraftId ? ' sel' : '') + '" data-plane="' + a.id + '">' +
      '<canvas width="220" height="92" data-portrait="' + a.id + '"></canvas>' +
      '<b>' + esc(a.name) + '</b><small>' + esc(a.role) + ' — ' + esc(a.blurb) +
      ' Max ' + a.maxKt + ' kt · stall ' + a.stallKt + ' kt</small>' +
      statBar('SPEED', a.speed) + statBar('AGILITY', a.agility) +
      statBar('FUEL', a.fuel) + statBar('HULL', a.hull) + '</button>';
  }
  let logRows = '';
  for (const c of AR.COURSES) {
    logRows += '<tr><td>' + esc(c.name) + '</td><td>' +
      (log.best[c.id] ? AR.fmtNum(log.best[c.id]) : '—') + '</td></tr>';
  }
  const questProgress = {
    sweep: Math.min(12, log.cleanSweeps ? 12 : 9),
    greaser: Math.min(1, log.greasers),
    pristine: log.medals > 2 ? 100 : 86,
    stars: Math.min(8, 5 + Math.min(3, log.medals)),
    aurora: log.best.aurora ? 1 : 0,
  };
  let questRows = '';
  for (const q of AR.QUESTS) {
    const cur = questProgress[q.id];
    const done = cur >= q.target;
    questRows += '<div class="quest"><span>' + (done ? '★ ' : '☆ ') + esc(q.name) + '</span>' +
      '<span class="' + (done ? 'done' : '') + '">' + cur + '/' + q.target + '</span></div>';
  }

  overlay.innerHTML =
    '<div class="panel" role="dialog" aria-label="Aurora Runner hangar">' +
      '<h1>AURORA RUNNER</h1>' +
      '<h2>12 RINGS · 5 VALLEYS · 4 AIRCRAFT · 1 RUNWAY</h2>' +
      '<p class="tag">Dawn mail-run over terraced valleys: thread <b>12 glowing survey rings</b>, ' +
      'grab <b>8 star beacons</b>, dodge birds and gusts, then grease the landing at the ' +
      '<b>lantern airfield</b>. Chase or cockpit view, lit instruments, graded touchdown.</p>' +
      '<div class="cols"><div>' +
        '<div class="sec-title">✈ CHOOSE YOUR VALLEY — 5 COURSES</div>' +
        '<div class="course-strip">' + courseCards + '</div>' +
        '<div class="sec-title">🛩 CHOOSE YOUR AIRCRAFT — 4 IN THE HANGAR</div>' +
        '<div class="fleet">' + planeCards + '</div>' +
      '</div><div>' +
        '<div class="sec-title">📖 LOGBOOK — LEVEL ' + level + ' · ' + log.flights + ' FLIGHTS · ' +
          log.totalRings + ' RINGS · ' + log.medals + ' MEDALS</div>' +
        '<div class="logbook"><table><tr><th>COURSE</th><th>BEST SCORE</th></tr>' + logRows + '</table></div>' +
        '<div class="sec-title">🎯 QUESTS</div>' +
        '<div class="logbook">' + questRows + '</div>' +
        '<div class="sec-title">🕹 HOW TO FLY</div>' +
        '<p class="howto"><b>Shift</b> throttle up, <b>↑</b> rotate at 60 kt. <b>Arrows / mouse</b> pitch &amp; roll, ' +
        '<b>A/D</b> rudder, <b>F</b> flaps, <b>G</b> gear, <b>Space</b> boost, <b>C</b> chase/cockpit camera. ' +
        'Follow the gold ring + bearing arrow. On final: gear down, flaps, ~70 kt, aim for the white bars.</p>' +
      '</div></div>' +
      '<button type="button" class="big-btn" id="btn-takeoff">🛫 TAKE OFF — ' +
        esc(AR.courseById(sel.courseId).name.toUpperCase()) + ' · ' +
        esc(AR.aircraftById(sel.aircraftId).name.toUpperCase()) + '</button>' +
    '</div>';

  // procedural aircraft portraits
  overlay.querySelectorAll('[data-portrait]').forEach(function (cv) {
    const ac = AR.aircraftById(cv.getAttribute('data-portrait'));
    const ctx = cv.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 92);
    g.addColorStop(0, '#7a5fc0'); g.addColorStop(0.65, '#ffb37d'); g.addColorStop(1, '#4f9e63');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 220, 92);
    ctx.fillStyle = 'rgba(255,243,196,0.9)';
    ctx.beginPath(); ctx.arc(182, 24, 13, 0, Math.PI * 2); ctx.fill();
    AR.drawAircraftChase(ctx, ac, 110, 52, 0.52, -0.16, 0.05,
      { time: 1.3, throttle: 0.7, airborne: true, gearDown: true });
  });

  overlay.querySelectorAll('[data-course]').forEach(function (btn) {
    btn.addEventListener('click', function () { callbacks.onPickCourse(btn.getAttribute('data-course')); });
  });
  overlay.querySelectorAll('[data-plane]').forEach(function (btn) {
    btn.addEventListener('click', function () { callbacks.onPickAircraft(btn.getAttribute('data-plane')); });
  });
  const takeoff = overlay.querySelector('#btn-takeoff');
  if (takeoff) takeoff.addEventListener('click', callbacks.onTakeOff);
};

AR.renderPause = function (overlay, callbacks) {
  overlay.innerHTML =
    '<div class="panel" style="width:min(640px,94vw)" role="dialog" aria-label="Paused">' +
      '<h1 style="font-size:42px">PAUSED</h1>' +
      '<p class="tag">The valley waits. Wind, rings and lanterns hold still.</p>' +
      '<p class="howto"><b>↑↓</b> pitch · <b>←→</b> roll · <b>Shift/Ctrl</b> throttle · <b>A/D</b> rudder · ' +
      '<b>F</b> flaps · <b>G</b> gear · <b>Space</b> boost · <b>C</b> camera · <b>M</b> mute · <b>P</b> resume</p>' +
      '<div class="row-btns">' +
        '<button type="button" class="big-btn" id="btn-resume">▶ RESUME FLIGHT</button>' +
        '<button type="button" class="big-btn" id="btn-quit">🏠 HANGAR</button>' +
      '</div></div>';
  overlay.querySelector('#btn-resume').addEventListener('click', callbacks.onResume);
  overlay.querySelector('#btn-quit').addEventListener('click', callbacks.onQuit);
};

AR.renderHelp = function (overlay, callbacks) {
  overlay.innerHTML =
    '<div class="panel" style="width:min(760px,94vw)" role="dialog" aria-label="Help">' +
      '<h1 style="font-size:40px">PILOT NOTES</h1>' +
      '<p class="howto">' +
      '<b>Takeoff:</b> hold Shift to full throttle, pull ↑ past 60 kt, gear up with G.<br>' +
      '<b>Rings:</b> 12 in order — the gold one is next; the HUD arrow + minimap point to it. ' +
      'Centre hits pay +250, clean streaks build your combo multiplier.<br>' +
      '<b>Stars:</b> 8 beacons off the racing line, +300 each.<br>' +
      '<b>Weather:</b> gusts push you sideways (watch the windsock + WIND box); clouds white you out; ' +
      'bird flocks cost hull and speed.<br>' +
      '<b>Stall:</b> below stall speed the horn sounds and the nose drops — lower the nose, add throttle.<br>' +
      '<b>Landing:</b> after ring 12, line up the lantern runway: gear G, flaps F, about 70 kt, ' +
      'sink gentler than −170 fpm on the white bars for a greaser (+1,200).<br>' +
      '<b>Score:</b> rings + stars + landing + hull + fuel + time. S needs 11+ rings and a landing.</p>' +
      '<button type="button" class="big-btn" id="btn-close-help">✔ BACK TO THE SKY</button>' +
    '</div>';
  overlay.querySelector('#btn-close-help').addEventListener('click', callbacks.onClose);
};

/* End-of-flight score screen with grade, breakdown and logbook entry. */
AR.renderScore = function (overlay, course, aircraft, run, score, callbacks) {
  const landing = run.landing;
  const verdict = run.crashed
    ? 'The mail run ended in the fields — the valley forgives, the logbook remembers.'
    : (landing ? landing.note : 'Flight complete.');
  const cells = [
    ['RINGS', run.ringsClean + '/12', '+' + AR.fmtNum(score.ringPts)],
    ['STARS', run.stars + '/8', '+' + AR.fmtNum(score.starPts)],
    ['LANDING', landing ? landing.grade.toUpperCase() : '—', '+' + AR.fmtNum(score.landingPts)],
    ['TIME', AR.fmtTime(run.timeSec), '+' + AR.fmtNum(score.timePts)],
    ['HULL', Math.round(run.hull) + '%', '+' + AR.fmtNum(score.hullPts)],
    ['FUEL LEFT', Math.round(run.fuel) + '%', '+' + AR.fmtNum(score.fuelPts)],
    ['COMBO BONUS', '×' + run.bestCombo, '+' + AR.fmtNum(score.comboBonus)],
    ['TOTAL', AR.fmtNum(score.total), 'points'],
  ];
  let grid = '';
  for (const c of cells) {
    grid += '<div class="score-cell"><label>' + c[0] + '</label><strong>' + c[1] +
      '</strong><div>' + c[2] + '</div></div>';
  }
  const log = AR.Logbook.load();
  overlay.innerHTML =
    '<div class="panel" style="width:min(920px,96vw)" role="dialog" aria-label="Flight score">' +
      '<h2 style="text-align:center">' + esc(course.name.toUpperCase()) + ' · ' +
        esc(aircraft.name.toUpperCase()) + ' · LOGBOOK ENTRY #' + log.flights + '</h2>' +
      '<div class="grade">' + score.grade + '</div>' +
      '<p class="verdict"><b>' + AR.fmtNum(score.total) + ' points.</b> ' + esc(verdict) + '</p>' +
      '<div class="score-grid">' + grid + '</div>' +
      '<div class="row-btns">' +
        '<button type="button" class="big-btn" id="btn-again">↻ FLY IT AGAIN</button>' +
        '<button type="button" class="big-btn" id="btn-next">➤ NEXT COURSE / HANGAR</button>' +
      '</div></div>';
  overlay.querySelector('#btn-again').addEventListener('click', callbacks.onAgain);
  overlay.querySelector('#btn-next').addEventListener('click', callbacks.onHangar);
};
