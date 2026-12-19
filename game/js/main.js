'use strict';
/* main.js — game loop, state machine, HUD updates, particles, minimap,
   artificial-horizon mini, banners/warnings, and the four deterministic
   screenshot modes (?shot=cover|cockpit|night|hangar).
   States: menu -> flying -> (paused | help) -> score -> menu. */
window.AR = window.AR || {};

(function () {
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');
  const overlay = document.getElementById('overlay');
  const el = {};
  ['hud-alt', 'hud-vs', 'hud-spd', 'hud-thr', 'hud-hdg', 'compass-tape', 'hud-ring',
   'hud-ring-dist', 'hud-score', 'hud-combo', 'hud-time', 'hud-course', 'bar-fuel',
   'hud-fuel', 'bar-hull', 'hud-hull', 'bar-boost', 'hud-boost', 'chip-gear',
   'chip-flaps', 'chip-cam', 'hud-wind', 'hud-wind-note', 'hud-next', 'next-arrow',
   'hud-stars', 'hud-quest', 'hud-plane', 'banner', 'warning', 'approach',
  ].forEach(function (id) { el[id] = document.getElementById(id); });
  const minimap = document.getElementById('minimap').getContext('2d');
  const horizonMini = document.getElementById('horizon-mini').getContext('2d');

  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');

  const G = {
    state: 'menu', time: 0, lastTs: 0, shake: 0, whiteout: 0,
    course: AR.COURSES[0], aircraft: AR.AIRCRAFT[1], // Heron mail plane default
    layout: null, plane: null, camera: 'chase',
    sel: { courseId: 'terrace', aircraftId: 'heron', unlockAll: false },
    run: null, bannerUntil: 0, stallHornAt: 0, demo: false,
    particles: [], contrail: [], speedLines: 0,
  };

  function freshRun() {
    return {
      score: 0, combo: 1, bestCombo: 1, comboBonus: 0,
      ringsClean: 0, ringsCentre: 0, stars: 0, nextRing: 0,
      timeSec: 0, landing: null, landed: false, crashed: false,
      hull: 100, fuel: 100, finished: false,
    };
  }

  function setupFlight(courseId, aircraftId) {
    G.course = AR.courseById(courseId);
    G.aircraft = AR.aircraftById(aircraftId);
    G.layout = AR.buildCourseLayout(G.course);
    G.plane = AR.newPlaneState(G.aircraft);
    G.run = freshRun();
    G.particles = []; G.contrail = []; G.whiteout = 0; G.shake = 0;
  }

  function showMenu() {
    G.state = 'menu';
    setupFlight(G.sel.courseId, G.sel.aircraftId);
    // menu backdrop: plane parked at dawn, valley alive behind the panel
    G.plane.z = 340; G.plane.y = 26; G.plane.speedKt = 0; G.plane.throttle = 0.12;
    AR.renderMenu(overlay, G.sel, {
      onPickCourse: function (id) { G.sel.courseId = id; AR.Audio.ensure(); AR.Audio.click(); showMenu(); },
      onPickAircraft: function (id) { G.sel.aircraftId = id; AR.Audio.ensure(); AR.Audio.click(); showMenu(); },
      onTakeOff: startFlight,
    });
    updateHud();
  }

  function startFlight() {
    AR.Audio.ensure();
    setupFlight(G.sel.courseId, G.sel.aircraftId);
    overlay.innerHTML = '';
    G.state = 'flying';
    G.camera = 'chase';
    banner('🛫 THROTTLE UP — SHIFT, THEN ↑ TO ROTATE', 3.4);
    updateHud();
  }

  function finishFlight() {
    const run = G.run, plane = G.plane;
    run.finished = true;
    run.hull = plane.hull; run.fuel = plane.fuel;
    run.landed = plane.landed; run.crashed = plane.crashed;
    const score = AR.scoreFlight(run);
    AR.Logbook.record(G.course.id, score, run);
    AR.Audio.idle();
    if (!run.crashed) AR.Audio.fanfare(score.grade);
    G.state = 'score';
    AR.renderScore(overlay, G.course, G.aircraft, run, score, {
      onAgain: startFlight,
      onHangar: function () {
        const idx = AR.COURSES.indexOf(G.course);
        const next = AR.COURSES[Math.min(AR.COURSES.length - 1, idx + 1)];
        if (next.unlockLevel <= AR.Logbook.level()) G.sel.courseId = next.id;
        showMenu();
      },
    });
  }

  function banner(text, seconds) {
    el.banner.textContent = text;
    el.banner.classList.remove('hidden');
    G.bannerUntil = G.time + (seconds || 2.4);
  }

  /* ---------- particles ---------- */
  function burst(x, y, z, colors, n, speed, life, size) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 2;
      G.particles.push({
        x: x, y: y, z: z,
        vx: Math.cos(a) * speed * Math.random(), vy: e * speed * 0.7,
        vz: Math.sin(a) * speed * Math.random(),
        life: life * (0.5 + Math.random() * 0.8), age: 0,
        color: colors[i % colors.length], size: size * (0.6 + Math.random()),
      });
    }
  }
  function stepParticles(dt) {
    for (const p of G.particles) {
      p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= 6 * dt; p.vx *= 0.985; p.vz *= 0.985;
    }
    G.particles = G.particles.filter(function (p) { return p.age < p.life; });
    // contrail puffs from wingtips while airborne & fast
    const plane = G.plane;
    if (plane && plane.airborne && plane.speedKt > 74 && G.state === 'flying') {
      for (const sx of [-1, 1]) {
        G.contrail.push({
          x: plane.x + sx * 15 * Math.cos(plane.roll), y: plane.y - 1 + sx * 15 * Math.sin(plane.roll) * -1,
          z: plane.z - 6, age: 0, life: 1.15,
        });
      }
    }
    for (const c of G.contrail) { c.age += dt; c.y += dt * 1.6; }
    G.contrail = G.contrail.filter(function (c) { return c.age < c.life; });
    if (G.contrail.length > 260) G.contrail.splice(0, G.contrail.length - 260);
  }
  function drawParticles(cam) {
    for (const c of G.contrail) {
      const p = AR.project(cam, c.x, c.y, c.z);
      if (!p) continue;
      const a = 0.30 * (1 - c.age / c.life);
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.5, p.s * (2 + c.age * 7)), 0, Math.PI * 2); ctx.fill();
    }
    for (const p0 of G.particles) {
      const p = AR.project(cam, p0.x, p0.y, p0.z);
      if (!p) continue;
      ctx.globalAlpha = Math.max(0, 1 - p0.age / p0.life);
      ctx.fillStyle = p0.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, p.s * p0.size), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- actions ---------- */
  function handleActions() {
    for (const action of AR.Input.drainActions()) {
      if (action === 'mute') {
        AR.Audio.ensure();
        banner(AR.Audio.toggleMute() ? '🔇 MUTED' : '🔊 SOUND ON', 1.2);
      } else if (G.state === 'flying') {
        if (action === 'flaps') {
          G.plane.flaps = !G.plane.flaps;
          banner(G.plane.flaps ? 'FLAPS DOWN — SLOWER, MORE LIFT' : 'FLAPS UP', 1.3);
          AR.Audio.click();
        } else if (action === 'gear') {
          G.plane.gear = !G.plane.gear;
          banner(G.plane.gear ? 'GEAR DOWN ▼' : 'GEAR UP ▲', 1.3);
          AR.Audio.ensure(); AR.Audio.gearClunk();
        } else if (action === 'camera') {
          G.camera = G.camera === 'chase' ? 'cockpit' : 'chase';
          banner(G.camera === 'cockpit' ? '🛩 COCKPIT VIEW' : '🎥 CHASE VIEW', 1.2);
        } else if (action === 'pause') {
          G.state = 'paused'; AR.Audio.idle();
          AR.renderPause(overlay, {
            onResume: function () { overlay.innerHTML = ''; G.state = 'flying'; },
            onQuit: showMenu,
          });
        } else if (action === 'help') {
          G.state = 'help';
          AR.renderHelp(overlay, { onClose: function () { overlay.innerHTML = ''; G.state = 'flying'; } });
        } else if (action === 'restart') {
          startFlight();
        }
      } else if (G.state === 'paused' && action === 'pause') {
        overlay.innerHTML = ''; G.state = 'flying';
      } else if (G.state === 'menu' && action === 'confirm') {
        startFlight();
      } else if (G.state === 'score' && action === 'confirm') {
        showMenu();
      }
    }
  }

  /* ---------- flight update ---------- */
  function updateFlight(dt) {
    const plane = G.plane, run = G.run;
    if (G.demo) {
      // Screenshot states: hold the composed framing, keep everything
      // alive (prop, rings, lanterns, particles, HUD) with a gentle bob
      // instead of flying away from the shot.
      plane.y += Math.sin(G.time * 1.7) * dt * 1.6;
      plane.roll += Math.sin(G.time * 0.9) * dt * 0.012;
      plane.windKt = G.course.windKt * (0.6 + 0.25 * Math.sin(G.time * 0.7));
      return; // frame loop steps particles
    }
    const prevZ = plane.z;
    const input = G.demo ? demoInput() : AR.Input.sample();
    const flags = AR.stepFlight(plane, G.aircraft, G.course, G.layout, input, dt, G.time);
    if (plane.airborne || plane.throttle > 0.05) run.timeSec += dt;

    if (flags.takeoff) banner('✈ AIRBORNE — FOLLOW THE GOLD RING', 2.6);
    if (flags.touchAndGo) banner('TOUCH-AND-GO — CLIMB AWAY', 2.2);
    if (flags.stallStart) banner('⚠ STALL — NOSE DOWN, POWER UP', 1.8);
    if (flags.birdHit) {
      banner('🐦 BIRD STRIKE — HULL −13%', 2.2);
      G.shake = Math.max(G.shake, 0.55);
      AR.Audio.birdHit();
      burst(plane.x, plane.y, plane.z + 8, ['#ffffff', '#cfe3ff', '#8fa5c8'], 26, 16, 0.9, 2.4);
    }
    if (flags.ranOffRunway && Math.random() < dt * 2) banner('⚠ OFF THE STRIP — CLIMB OR STOP', 1.6);
    G.whiteout = flags.inCloud ? Math.min(0.88, G.whiteout + dt * 2.6) : Math.max(0, G.whiteout - dt * 1.7);
    if (plane.stalled && G.time > G.stallHornAt) {
      AR.Audio.stallHorn(); G.stallHornAt = G.time + 0.85;
    }

    for (const ev of AR.checkPickups(plane, G.layout, run.nextRing, prevZ)) {
      if (ev.type === 'ring') {
        run.ringsClean += 1;
        if (ev.centre) run.ringsCentre += 1;
        const pts = (500 + (ev.centre ? 250 : 0)) * run.combo;
        run.comboBonus += pts - 500 - (ev.centre ? 250 : 0);
        run.score += pts;
        banner('RING ' + ev.ring.n + '/12 — ' + (ev.centre ? 'CENTRE! ' : 'CLEAN ') + '+' + AR.fmtNum(pts), 2.3);
        AR.Audio.ringChime(run.combo);
        burst(ev.ring.x, ev.ring.y, ev.ring.z, ['#ffd166', '#7dff9a', '#ffffff', '#ff9fd0'], 42, 26, 1.1, 3);
        run.combo = Math.min(5, run.combo + 1);
        run.bestCombo = Math.max(run.bestCombo, run.combo);
        run.nextRing += 1;
        if (run.nextRing >= AR.RING_COUNT) banner('🏁 ALL 12 RINGS — LAND AT THE LANTERN FIELD', 3.2);
      } else if (ev.type === 'miss') {
        banner('RING ' + ev.ring.n + ' MISSED — COMBO RESET', 2.1);
        AR.Audio.missBuzz();
        run.combo = 1;
        run.nextRing += 1;
      } else if (ev.type === 'star') {
        run.stars += 1;
        run.score += 300;
        banner('★ STAR BEACON ' + run.stars + '/8 — +300', 1.9);
        AR.Audio.starSparkle();
        burst(ev.star.x, ev.star.y, ev.star.z, ['#ffe98a', '#ffffff', '#ffb347'], 30, 20, 0.9, 2.6);
      }
    }

    if (flags.touchdown && (plane.landed || plane.crashed)) {
      run.landing = flags.touchdown;
      run.score += flags.touchdown.points;
      G.shake = Math.max(G.shake, flags.touchdown.grade === 'greaser' ? 0.12 : 0.65);
      burst(plane.x, 3, plane.z, ['#ffffff', '#d9d9d9', '#ffb347'], 36, 15, 1.2, 3.4);
      if (plane.crashed) { AR.Audio.crash(); banner('💥 ' + flags.touchdown.note.toUpperCase(), 3); }
      else {
        AR.Audio.touchdown(flags.touchdown.grade === 'hard' || flags.touchdown.grade === 'belly');
        banner('🛬 ' + flags.touchdown.grade.toUpperCase() + ' LANDING +' + flags.touchdown.points +
          ' · ' + flags.touchdown.vsFpm + ' FPM', 3.2);
      }
      window.setTimeout(function () { if (G.state === 'flying') finishFlight(); }, 2100);
      G.state = 'landing';
    }
    if (flags.hullGone && !run.finished) {
      banner('💥 HULL GONE — GOING DOWN', 2.6);
      AR.Audio.crash();
      window.setTimeout(function () { if (G.state === 'flying' || G.state === 'landing') finishFlight(); }, 1600);
      G.state = 'landing';
    }
    AR.Audio.update(plane.throttle, plane.speedKt, plane.airborne, plane.boosting);
  }

  /* Gentle autopilot used only to keep shot-mode scenes alive. */
  function demoInput() {
    const plane = G.plane, ring = G.layout.rings[G.run.nextRing];
    const target = ring || { x: 0, y: 90, z: AR.RUNWAY_Z };
    return {
      pitch: AR.clamp((target.y - plane.y) / 90, -0.7, 0.7),
      roll: AR.clamp((target.x - plane.x) / 260, -0.75, 0.75),
      rudder: 0, throttleDelta: plane.throttle < 0.82 ? 0.6 : 0, boostHeld: false,
    };
  }

  /* ---------- HUD ---------- */
  function updateHud() {
    const plane = G.plane, run = G.run;
    if (!plane || !run) return;
    const altFt = Math.max(0, plane.y * AR.M_TO_FT);
    const vsFpm = Math.round(plane.vy * AR.M_TO_FT * 60);
    el['hud-alt'].textContent = AR.fmtNum(altFt) + ' ft';
    el['hud-vs'].textContent = 'VS ' + (vsFpm > 0 ? '+' : '') + AR.fmtNum(vsFpm) + ' fpm';
    el['hud-spd'].textContent = Math.round(plane.speedKt) + ' kt';
    el['hud-thr'].textContent = 'THR ' + Math.round(plane.throttle * 100) + '%' + (plane.boosting ? ' · BOOST' : '');
    el['hud-hdg'].textContent = AR.pad3(plane.heading) + '° ' + AR.compassPoint(plane.heading);
    let tape = '';
    for (let d = -60; d <= 60; d += 15) {
      const h = AR.wrapDeg(plane.heading + d);
      tape += (h % 90 === 0 ? AR.compassPoint(h) : AR.pad3(h).slice(0, 2)) + ' · ';
    }
    el['compass-tape'].textContent = tape;
    const ring = G.layout ? G.layout.rings[run.nextRing] : null;
    if (ring) {
      const dist = Math.max(0, Math.round(ring.z - plane.z));
      el['hud-ring'].textContent = ring.n + ' / 12';
      el['hud-ring-dist'].textContent = AR.fmtNum(dist) + ' m ahead';
      el['hud-next'].textContent = 'RING ' + ring.n + ' · ' + AR.fmtNum(dist) + ' m';
      const bearing = Math.atan2(ring.x - plane.x, Math.max(60, ring.z - plane.z));
      el['next-arrow'].style.transform = 'rotate(' + (AR.rad2deg(bearing) - 90 + (ring.y > plane.y + 45 ? -24 : ring.y < plane.y - 45 ? 24 : 0)) + 'deg)';
    } else {
      const dist = Math.max(0, Math.round(AR.RUNWAY_Z - plane.z));
      el['hud-ring'].textContent = run.ringsClean + ' / 12 ✓';
      el['hud-ring-dist'].textContent = 'runway ' + AR.fmtNum(dist) + ' m';
      el['hud-next'].textContent = 'LANTERN FIELD · ' + AR.fmtNum(dist) + ' m';
      el['next-arrow'].style.transform = 'rotate(' + (plane.x > 30 ? -115 : plane.x < -30 ? -65 : -90) + 'deg)';
    }
    el['hud-score'].textContent = AR.fmtNum(run.score);
    el['hud-combo'].textContent = 'COMBO ×' + run.combo + ' · RINGS ' + run.ringsClean + '/12';
    el['hud-time'].textContent = AR.fmtTime(run.timeSec);
    el['hud-course'].textContent = G.course.short;
    el['bar-fuel'].style.width = plane.fuel + '%';
    el['hud-fuel'].textContent = Math.round(plane.fuel) + '%';
    el['bar-hull'].style.width = plane.hull + '%';
    el['hud-hull'].textContent = Math.round(plane.hull) + '%';
    el['bar-boost'].style.width = plane.boost + '%';
    el['hud-boost'].textContent = plane.boosting ? 'BOOSTING' : (plane.boost > 92 ? 'READY' : Math.round(plane.boost) + '%');
    el['chip-gear'].className = 'chip' + (plane.gear ? ' on' : '');
    el['chip-gear'].textContent = plane.gear ? 'GEAR ▼' : 'GEAR ▲';
    el['chip-flaps'].className = 'chip' + (plane.flaps ? ' on' : '');
    el['chip-cam'].textContent = G.camera === 'cockpit' ? 'COCKPIT CAM' : 'CHASE CAM';
    const wind = plane.windKt || 0;
    el['hud-wind'].textContent = (wind >= 0 ? '→ ' : '← ') + Math.abs(Math.round(wind)) + ' kt';
    el['hud-wind-note'].textContent = Math.abs(wind) > 13 ? 'strong gusts — crab into it'
      : Math.abs(wind) > 7 ? 'gusts in the valley' : 'gentle valley breeze';
    el['hud-stars'].textContent =
      '★'.repeat(run.stars) + '☆'.repeat(AR.STAR_COUNT - run.stars) + ' ' + run.stars + '/8';
    el['hud-quest'].textContent = !ring ? 'Greaser landing — gentler than −170 fpm'
      : run.stars < 8 ? 'Star Courier — ' + run.stars + '/8 beacons'
      : 'Clean sweep — ' + run.ringsClean + '/12 rings';
    el['hud-plane'].textContent = G.aircraft.name.toUpperCase() + ' · ' + G.aircraft.role + ' · ' + G.course.name;

    // warnings + approach grading strip
    const warn = plane.stalled ? '⚠ STALL ⚠'
      : (plane.airborne && plane.y < 42 && plane.vy < -4.5 && plane.z < AR.RUNWAY_Z - 900) ? '⚠ TERRAIN — PULL UP'
      : (plane.fuel < 12 && plane.airborne) ? '⚠ LOW FUEL'
      : '';
    el.warning.textContent = warn;
    el.warning.classList.toggle('hidden', !warn);
    const onFinal = plane.airborne && plane.z > AR.RUNWAY_Z - 2600 && !ring;
    if (onFinal) {
      const glide = plane.y > (AR.RUNWAY_Z - plane.z) * 0.052 + 26 ? 'HIGH — reduce power'
        : plane.y < (AR.RUNWAY_Z - plane.z) * 0.052 - 18 ? 'LOW — add power' : 'ON GLIDEPATH ✓';
      el.approach.innerHTML = 'FINAL · <b>' + glide + '</b> · ' + Math.round(plane.speedKt) + ' kt · ' +
        (plane.gear ? 'GEAR ▼' : '<b>GEAR UP — PRESS G</b>') + ' · ' + (plane.flaps ? 'FLAPS' : 'no flaps') +
        ' · sink ' + vsFpm + ' fpm';
      el.approach.classList.remove('hidden');
    } else {
      el.approach.classList.add('hidden');
    }
    if (G.time > G.bannerUntil) el.banner.classList.add('hidden');
    drawMinimap();
    drawHorizonMini();
  }

  function drawMinimap() {
    const c = minimap, W = 196, H = 252;
    c.clearRect(0, 0, W, H);
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, G.course.sky[1]); g.addColorStop(1, G.course.fields[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const mx = function (x) { return W / 2 + x / 1500 * W * 0.92; };
    const mz = function (z) { return H - 14 - (z / (AR.COURSE_LENGTH + 500)) * (H - 30); };
    // river
    c.strokeStyle = G.course.water; c.lineWidth = 5; c.lineCap = 'round';
    c.beginPath();
    for (let z = 0; z <= AR.COURSE_LENGTH; z += 420) {
      const px = mx(AR.riverX(G.course, z)), py = mz(z);
      if (z === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
    // runways
    c.fillStyle = '#39445e';
    c.fillRect(mx(0) - 4, mz(980), 8, mz(60) - mz(980));
    c.fillRect(mx(0) - 4, mz(AR.RUNWAY_Z + 620), 8, mz(AR.RUNWAY_Z - 620) - mz(AR.RUNWAY_Z + 620));
    c.fillStyle = '#ffd166';
    c.font = '900 9px Trebuchet MS, sans-serif'; c.textAlign = 'center';
    c.fillText('LANTERN FIELD', mx(0), mz(AR.RUNWAY_Z + 620) - 4);
    c.fillText('HOME', mx(0), mz(60) + 12);
    // rings + stars
    if (G.layout) {
      G.layout.rings.forEach(function (ring, i) {
        c.strokeStyle = ring.state === 'clean' ? '#7dff9a'
          : ring.state === 'missed' ? 'rgba(160,175,200,0.7)'
          : i === G.run.nextRing ? '#ffd166' : '#ffffff';
        c.lineWidth = i === G.run.nextRing ? 3 : 1.8;
        c.beginPath(); c.arc(mx(ring.x), mz(ring.z), i === G.run.nextRing ? 7 : 5, 0, Math.PI * 2); c.stroke();
        if (i === G.run.nextRing) {
          c.fillStyle = '#ffd166'; c.font = '900 10px Trebuchet MS, sans-serif';
          c.fillText(String(ring.n), mx(ring.x), mz(ring.z) + 3.5);
        }
      });
      for (const st of G.layout.stars) {
        if (st.taken) continue;
        AR.drawStar(c, mx(st.x), mz(st.z), 4.6, 0.4, '#ffe98a', '#ff9f43');
      }
    }
    // plane arrow
    const px = mx(G.plane.x), py = mz(G.plane.z);
    c.save(); c.translate(px, py); c.rotate(AR.deg2rad(G.plane.heading - 90));
    c.fillStyle = '#ffffff'; c.strokeStyle = '#b34a2c'; c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0, -10); c.lineTo(7, 7); c.lineTo(0, 3); c.lineTo(-7, 7); c.closePath();
    c.fill(); c.stroke();
    c.restore();
    c.fillStyle = 'rgba(10,22,44,0.75)';
    c.fillRect(0, 0, W, 17);
    c.fillStyle = '#ffd9a0'; c.font = '900 10px Trebuchet MS, sans-serif';
    c.fillText(G.course.short + ' · 12 RINGS · 8 STARS', W / 2, 12);
  }

  function drawHorizonMini() {
    const c = horizonMini, W = 132, H = 92, plane = G.plane;
    c.clearRect(0, 0, W, H);
    c.save();
    AR.roundRectPath(c, 1, 1, W - 2, H - 2, 10); c.clip();
    c.translate(W / 2, H / 2); c.rotate(-plane.roll);
    const pitchPx = AR.clamp(plane.pitch, -0.6, 0.6) * 62;
    c.fillStyle = '#3f8fc2'; c.fillRect(-W, -H + pitchPx, W * 2, H);
    c.fillStyle = '#8a5a33'; c.fillRect(-W, pitchPx, W * 2, H);
    c.fillStyle = '#ffffff'; c.fillRect(-W, pitchPx - 1, W * 2, 2);
    c.restore();
    c.strokeStyle = '#ffd166'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(W / 2 - 34, H / 2); c.lineTo(W / 2 - 10, H / 2);
    c.moveTo(W / 2 + 34, H / 2); c.lineTo(W / 2 + 10, H / 2);
    c.stroke();
    c.fillStyle = '#ffd166';
    c.beginPath(); c.arc(W / 2, H / 2, 3.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.font = '900 10px Trebuchet MS, sans-serif'; c.textAlign = 'center';
    c.fillText('HORIZON · ' + Math.round(AR.rad2deg(plane.roll)) + '° BANK', W / 2, H - 7);
  }

  /* ---------- render ---------- */
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function render() {
    const W = canvas.width, H = canvas.height;
    const plane = G.plane, course = G.course;
    ctx.save();
    if (G.shake > 0.01) {
      ctx.translate((Math.random() - 0.5) * G.shake * 22, (Math.random() - 0.5) * G.shake * 16);
    }
    if (plane.buffet > 0.05) {
      ctx.translate((Math.random() - 0.5) * plane.buffet * 7, (Math.random() - 0.5) * plane.buffet * 6);
    }
    const cam = AR.makeCamera(W, H, plane, G.camera);
    AR.drawSky(ctx, W, H, course, G.time, plane);
    AR.drawMountainsAndRiver(ctx, W, H, course, cam, plane, G.time);
    AR.projectTerrainStrips(ctx, course, cam, plane, G.time);
    AR.drawRunwayAndTown(ctx, course, cam, plane, G.time, plane.windKt || course.windKt);
    if (G.layout) AR.drawRingsAndBeacons(ctx, course, cam, G.layout, G.run.nextRing, G.time, plane);
    drawParticles(cam);

    if (G.camera === 'chase') {
      const bob = Math.sin(G.time * 2.1) * H * 0.006;
      const px = W / 2 - plane.roll * W * 0.035;
      const py = H * 0.615 + bob + plane.pitch * H * 0.05;
      const scale = Math.min(W, H) / 720 * 1.28;
      AR.drawAircraftChase(ctx, G.aircraft, px, py, scale, plane.roll, plane.pitch, {
        time: G.time, throttle: plane.throttle, airborne: plane.airborne,
        gearDown: plane.gear, landingLight: course.night > 0.35 || (plane.z > AR.RUNWAY_Z - 2600 && plane.airborne),
      });
      // speed lines at boost / very fast
      const speedFx = plane.boosting ? 1 : AR.clamp((plane.speedKt - 138) / 60, 0, 0.7);
      if (speedFx > 0.03) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.34 * speedFx).toFixed(3) + ')';
        ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2 + G.time * 0.7;
          const r0 = Math.min(W, H) * (0.34 + AR.hash01(7, i, Math.floor(G.time * 9)) * 0.2);
          const len = 34 + speedFx * 90;
          ctx.beginPath();
          ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.72);
          ctx.lineTo(W / 2 + Math.cos(a) * (r0 + len), H / 2 + Math.sin(a) * (r0 + len) * 0.72);
          ctx.stroke();
        }
      }
    } else {
      AR.drawCockpitPanel(ctx, W, H, G.aircraft, {
        altFt: Math.max(0, plane.y * AR.M_TO_FT), speedKt: plane.speedKt,
        heading: plane.heading, vsFpm: plane.vy * AR.M_TO_FT * 60,
        throttle: plane.throttle, fuel: plane.fuel, hull: plane.hull,
        roll: plane.roll, pitch: plane.pitch, gear: plane.gear,
        flaps: plane.flaps, stall: plane.stalled, boost: plane.boosting,
      });
    }
    if (G.whiteout > 0.02) {
      ctx.fillStyle = 'rgba(250,252,255,' + G.whiteout.toFixed(3) + ')';
      ctx.fillRect(-30, -30, W + 60, H + 60);
    }
    // gentle vignette for the polished indie look
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(6,10,30,0)');
    vg.addColorStop(1, 'rgba(6,10,30,0.34)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  /* ---------- screenshot modes (deterministic demo states) ---------- */
  function applyShot(mode) {
    G.demo = true;
    AR.Logbook.seedDemo();
    G.sel.unlockAll = true;
    if (mode === 'hangar') {
      G.sel.courseId = 'terrace'; G.sel.aircraftId = 'heron';
      showMenu();
      G.plane.y = 120; G.plane.z = 2600; G.plane.x = -140; // live valley behind panel
      return;
    }
    if (mode === 'cover') {
      setupFlight('terrace', 'heron');
      const ring7 = G.layout.rings[6];
      G.plane.x = ring7.x - 26; G.plane.y = ring7.y + 4; G.plane.z = ring7.z - 150;
      G.plane.speedKt = 104; G.plane.throttle = 0.84; G.plane.heading = 97;
      G.plane.roll = -0.38; G.plane.pitch = 0.1; G.plane.gear = false;
      G.plane.airborne = true; G.plane.onGround = false; G.plane.vy = 3.2;
      G.plane.fuel = 76; G.plane.hull = 94; G.plane.windKt = 7;
      for (let i = 0; i < 6; i++) G.layout.rings[i].state = 'clean';
      for (let i = 0; i < 4; i++) G.layout.stars[i].taken = true;
      G.run.nextRing = 6; G.run.ringsClean = 6; G.run.ringsCentre = 3;
      G.run.stars = 4; G.run.score = 4850; G.run.combo = 4; G.run.bestCombo = 4;
      G.run.timeSec = 96;
      G.state = 'flying'; G.camera = 'chase';
      banner('RING 7/12 — CLEAN +500', 9999);
      burst(ring7.x, ring7.y, ring7.z - 30, ['#ffd166', '#7dff9a', '#ffffff', '#ff9fd0'], 46, 24, 1.4, 3.2);
    } else if (mode === 'cockpit') {
      setupFlight('coast', 'heron');
      const ring = G.layout.rings[8];
      G.plane.x = ring.x - 40; G.plane.y = ring.y + 12; G.plane.z = ring.z - 620;
      G.plane.speedKt = 96; G.plane.throttle = 0.72; G.plane.heading = 94;
      G.plane.roll = 0.14; G.plane.pitch = 0.05; G.plane.gear = true; G.plane.flaps = true;
      G.plane.airborne = true; G.plane.onGround = false; G.plane.vy = -1.4;
      G.plane.fuel = 58; G.plane.hull = 88; G.plane.windKt = -11;
      for (let i = 0; i < 8; i++) G.layout.rings[i].state = i === 5 ? 'missed' : 'clean';
      for (let i = 0; i < 5; i++) G.layout.stars[i].taken = true;
      G.run.nextRing = 8; G.run.ringsClean = 7; G.run.stars = 5;
      G.run.score = 6120; G.run.combo = 3; G.run.timeSec = 143;
      G.state = 'flying'; G.camera = 'cockpit';
      banner('RING 9/12 — LANTERN COAST', 9999);
    } else if (mode === 'night') {
      setupFlight('aurora', 'owl');
      G.plane.x = 18; G.plane.y = 128; G.plane.z = AR.RUNWAY_Z - 1500;
      G.plane.speedKt = 74; G.plane.throttle = 0.44; G.plane.heading = 91;
      G.plane.roll = -0.07; G.plane.pitch = -0.06; G.plane.gear = true; G.plane.flaps = true;
      G.plane.airborne = true; G.plane.onGround = false; G.plane.vy = -2.1;
      G.plane.fuel = 41; G.plane.hull = 97; G.plane.windKt = 6;
      G.layout.rings.forEach(function (r) { r.state = 'clean'; });
      for (let i = 0; i < 7; i++) G.layout.stars[i].taken = true;
      G.run.nextRing = 12; G.run.ringsClean = 12; G.run.ringsCentre = 5;
      G.run.stars = 7; G.run.score = 8940; G.run.combo = 5; G.run.bestCombo = 5;
      G.run.timeSec = 188;
      G.state = 'flying'; G.camera = 'chase';
      banner('AURORA NIGHT — FINAL · GEAR DOWN ▼', 9999);
    }
    overlay.innerHTML = '';
    updateHud();
  }

  /* ---------- main loop ---------- */
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, G.lastTs ? (ts - G.lastTs) / 1000 : 0.016);
    G.lastTs = ts;
    G.time += dt;
    handleActions();
    if (G.state === 'flying' || G.state === 'landing') {
      if (G.state === 'flying') updateFlight(dt);
      else { // rollout / settle after touchdown
        G.plane.speedKt = Math.max(0, G.plane.speedKt - dt * 26);
        G.plane.z += G.plane.speedKt * AR.KT_TO_MS * dt;
        if (Math.random() < dt * 8 && G.plane.speedKt > 18) {
          burst(G.plane.x, 3, G.plane.z, ['#ffffff', '#e8e8e8'], 3, 6, 0.8, 3);
        }
      }
      stepParticles(dt);
    } else if (G.state === 'menu') {
      // slow scenic drift behind the hangar panel
      G.plane.z += dt * 26;
      if (G.plane.z > 9000) G.plane.z = 400;
      G.plane.y = 120 + Math.sin(G.time * 0.24) * 26;
      G.plane.x = Math.sin(G.time * 0.11) * 210;
      G.plane.roll = Math.cos(G.time * 0.11) * 0.22;
      G.plane.heading = 90 + Math.cos(G.time * 0.11) * 9;
      G.plane.speedKt = 92; G.plane.throttle = 0.66; G.plane.airborne = true;
      G.plane.gear = false; G.plane.windKt = G.course.windKt * 0.6;
      stepParticles(dt);
    }
    G.shake = Math.max(0, G.shake - dt * 1.7);
    render();
    if (G.state !== 'menu') updateHud();
    else if (Math.floor(G.time * 4) !== Math.floor((G.time - dt) * 4)) updateHud();
  }

  AR.Input.attach(canvas);
  if (shot && ['cover', 'cockpit', 'night', 'hangar'].indexOf(shot) >= 0) {
    applyShot(shot);
  } else {
    showMenu();
  }
  requestAnimationFrame(frame);
})();
