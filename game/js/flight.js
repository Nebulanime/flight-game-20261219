'use strict';
/* flight.js — the flight model: throttle/speed, lift, pitch & roll,
   rudder, flaps, gear drag, boost, wind gusts, stall + buffet, fuel burn,
   terrain/bird damage, ring & star detection, and landing grading.
   Units: position metres, altitude metres, speed knots (display),
   vertical speed m/s internally (shown as ft/min). */
window.AR = window.AR || {};

AR.newPlaneState = function (aircraft) {
  return {
    x: 0, y: 2, z: 120,                 // on the departure runway
    heading: 90, roll: 0, pitch: 0,     // degrees / radians / radians
    speedKt: 0, vy: 0, vx: 0,
    throttle: 0, fuel: 100, hull: 100, boost: 100,
    gear: true, flaps: false, airborne: false, stalled: false, airTime: 0,
    boosting: false, onGround: true, landed: false, crashed: false,
    groundRoll: 0, buffet: 0,
  };
};

AR.KT_TO_MS = 0.514444;
AR.M_TO_FT = 3.28084;

/* Wind at the plane: base crosswind + slow gust sine + turbulence near
   the ground. Returns kt, positive = pushing right. */
AR.windAt = function (course, plane, time) {
  const gust = Math.sin(time * 0.55 + plane.z * 0.0006) * course.gust
             + Math.sin(time * 1.7 + 2.1) * course.gust * 0.45;
  const groundEffect = plane.y < 60 ? 0.55 : 1;
  return (course.windKt * 0.55 + gust * course.windKt) * groundEffect;
};

/* Advance the plane one step. input: {pitch:-1..1, roll:-1..1, rudder,
   throttleDelta, boostHeld}. events: callbacks {onStall,onBird,...} are
   handled by main via returned flags. */
AR.stepFlight = function (plane, ac, course, layout, input, dt, time) {
  const flags = {};
  if (plane.landed || plane.crashed) return flags;
  if (plane.airborne) { plane.airTime = (plane.airTime || 0) + dt; plane.onGround = false; }

  // --- throttle & boost ---
  plane.throttle = AR.clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  plane.boosting = !!input.boostHeld && plane.boost > 1 && plane.airborne;
  if (plane.boosting) plane.boost = Math.max(0, plane.boost - dt * 26);
  else plane.boost = Math.min(100, plane.boost + dt * 7);

  // --- airspeed: engine thrust vs drag (gear/flaps/turn/stall) ---
  const fuelFactor = plane.fuel > 0 ? 1 : 0.12;
  let targetKt = ac.maxKt * Math.pow(plane.throttle, 0.82) * fuelFactor;
  if (plane.boosting) targetKt += 34;
  if (plane.gear && plane.airborne) targetKt -= 4;
  if (plane.flaps) targetKt -= 6;
  targetKt -= Math.abs(plane.roll) * 9;                 // turning bleeds speed
  targetKt -= Math.max(0, plane.vy) * 1.15;             // climbing bleeds speed
  targetKt += Math.max(0, -plane.vy) * 0.85;            // diving gains speed
  const accel = plane.onGround ? 0.11 : 0.09;
  plane.speedKt += (targetKt - plane.speedKt) * Math.min(1, accel * dt * 3.2);
  plane.speedKt = AR.clamp(plane.speedKt, 0, ac.maxKt + 52);

  // --- attitude from stick (agility scales response) ---
  const agility = 0.65 + ac.agility / 130;
  const authority = AR.clamp(plane.speedKt / 70, 0.25, 1.15);
  const targetRoll = input.roll * 0.92 * agility;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 4.6 * agility);
  const targetPitch = input.pitch * 0.42 * agility;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 3.8 * agility);
  if (plane.onGround) { plane.roll *= 0.8; plane.pitch = Math.max(0, plane.pitch) * (plane.speedKt > ac.stallKt ? 1 : 0.15); }

  // heading follows bank + rudder
  plane.heading = AR.wrapDeg(plane.heading
    + Math.sin(plane.roll) * 26 * authority * dt
    + input.rudder * 13 * authority * dt);

  // --- vertical: lift from pitch & speed, gravity, flaps, stall ---
  const stallKt = ac.stallKt - (plane.flaps ? 9 : 0);
  const wasStalled = plane.stalled;
  plane.stalled = plane.airborne && plane.speedKt < stallKt;
  if (plane.stalled && !wasStalled) flags.stallStart = true;
  let climb = Math.sin(plane.pitch) * plane.speedKt * AR.KT_TO_MS * 0.62;
  climb += (plane.speedKt - stallKt) * 0.02;            // excess speed = lift
  if (plane.flaps) climb += 0.7;
  if (plane.stalled) climb = -7.5 - (stallKt - plane.speedKt) * 0.22;
  if (!plane.airborne) climb = Math.min(climb, 0);
  climb = AR.clamp(climb, -17, 15);
  plane.vy += (climb - plane.vy) * Math.min(1, dt * 2.1);
  plane.buffet = plane.stalled ? Math.min(1, plane.buffet + dt * 3) : Math.max(0, plane.buffet - dt * 2.4);

  // --- position ---
  const speedMs = plane.speedKt * AR.KT_TO_MS;
  const headingRad = AR.deg2rad(plane.heading - 90);    // 090 = straight down-valley
  const windKt = AR.windAt(course, plane, time);
  plane.windKt = windKt;
  const lateral = Math.sin(headingRad) * speedMs
                + Math.sin(plane.roll) * speedMs * 0.34
                + windKt * AR.KT_TO_MS * (plane.airborne ? 0.72 : 0.12);
  plane.vx = lateral;
  plane.x += lateral * dt;
  plane.z += Math.cos(headingRad) * speedMs * dt * (plane.onGround ? 1 : 0.985);
  plane.y += plane.vy * dt;
  plane.x = AR.clamp(plane.x, -1250, 1250);
  if (plane.z < 40) plane.z = 40;

  // --- takeoff / touchdown / terrain ---
  const ground = Math.max(0, AR.groundHeight(course, plane.x, plane.z));
  const overRunway = Math.abs(plane.x) < 60
    && ((plane.z > 0 && plane.z < 1150) || (plane.z > AR.RUNWAY_Z - 700 && plane.z < AR.RUNWAY_Z + 700));
  if (!plane.airborne) {
    plane.y = Math.max(plane.y, 2);
    if (plane.speedKt > stallKt + 6 && input.pitch > 0.18 && plane.throttle > 0.45) {
      plane.airborne = true; plane.onGround = false;
      plane.vy = Math.max(plane.vy, 3.2); plane.y = Math.max(plane.y, ground + 4);
      plane.airTime = 0;
      flags.takeoff = true;
    } else if (plane.z > 1250 && !overRunway && plane.speedKt > 30) {
      flags.ranOffRunway = true; // bumpy fields ahead
      plane.hull = Math.max(0, plane.hull - dt * 2.2);
    }
  } else if (plane.y <= ground + 2.2 && plane.vy < 0.6 && (plane.airTime || 0) > 1.1) {
    plane.y = ground + 2.2;
    flags.touchdown = AR.gradeTouchdown(plane, ac);
    if (overRunway && plane.z > AR.RUNWAY_Z - 700) {
      plane.landed = true; plane.airborne = false; plane.onGround = true;
    } else if (overRunway && plane.z < 1150 && flags.touchdown.grade !== 'crash') {
      plane.airborne = false; plane.onGround = true; // touch-and-go at home field
      flags.touchAndGo = true;
    } else {
      plane.crashed = true; plane.airborne = false;
      flags.touchdown.grade = 'crash';
    }
  }
  if (plane.airborne && plane.y > 520) { plane.y = 520; plane.vy = Math.min(plane.vy, 0); }

  // --- fuel & hull wear ---
  if (plane.throttle > 0.02) {
    plane.fuel = Math.max(0, plane.fuel - dt * ac.burn * (0.25 + plane.throttle * 0.95) * (plane.boosting ? 1.7 : 1));
    if (plane.fuel <= 0 && !flags.fuelEmpty) flags.fuelEmpty = true;
  }
  if (plane.hull <= 0 && !plane.crashed) { plane.crashed = true; flags.hullGone = true; }

  // --- birds ---
  for (const flock of layout.birds) {
    if (flock.hit) continue;
    flock.x += flock.vx * dt;
    if (Math.abs(flock.x) > 700) flock.vx *= -1;
    const dx = flock.x - plane.x, dy = flock.y - plane.y, dz = flock.z - plane.z;
    if (plane.airborne && dx * dx + dy * dy < 30 * 30 && Math.abs(dz) < 26) {
      flock.hit = true;
      plane.hull = Math.max(0, plane.hull - 13);
      plane.speedKt = Math.max(30, plane.speedKt - 9);
      flags.birdHit = true;
    }
  }

  // --- cloud whiteout flag (main draws the puff + slows combo timer) ---
  flags.inCloud = false;
  if (plane.airborne) {
    for (const cl of layout.clouds) {
      const dx = cl.x - plane.x, dy = cl.y - plane.y, dz = cl.z - plane.z;
      if (dx * dx + dy * dy < 95 * 95 && Math.abs(dz) < 80) { flags.inCloud = true; break; }
    }
  }
  return flags;
};

/* Landing quality from vertical speed, alignment, gear and speed. */
AR.gradeTouchdown = function (plane, ac) {
  const vsFpm = plane.vy * AR.M_TO_FT * 60;
  const align = Math.abs(plane.x);                       // metres off centreline
  const headingErr = Math.abs(((plane.heading - 90 + 540) % 360) - 180);
  let grade, points, note;
  if (!plane.gear) {
    grade = 'belly'; points = 60; note = 'Belly landing — gear was up!';
    plane.hull = Math.max(0, plane.hull - 34);
  } else if (vsFpm < -780 || plane.speedKt > ac.maxKt * 0.92 || headingErr > 42) {
    grade = 'crash'; points = 0; note = 'Too hard / too fast / sideways.';
    plane.hull = Math.max(0, plane.hull - 55);
  } else if (vsFpm > -170 && align < 26 && headingErr < 14) {
    grade = 'greaser'; points = 1200; note = 'Greaser! Butter-smooth touchdown.';
  } else if (vsFpm > -360 && align < 48) {
    grade = 'smooth'; points = 800; note = 'Smooth landing on the lantern strip.';
  } else if (vsFpm > -580) {
    grade = 'firm'; points = 420; note = 'Firm arrival — the mail survived.';
    plane.hull = Math.max(0, plane.hull - 8);
  } else {
    grade = 'hard'; points = 140; note = 'Hard landing — check the gear legs.';
    plane.hull = Math.max(0, plane.hull - 22);
  }
  return { grade: grade, points: points, note: note, vsFpm: Math.round(vsFpm), align: Math.round(align) };
};

/* Check ring/star crossing between prevZ and plane.z. Mutates layout
   states; returns event list for scoring/sound/banner. */
AR.checkPickups = function (plane, layout, nextIdx, prevZ) {
  const events = [];
  const ring = layout.rings[nextIdx];
  if (ring && plane.airborne && prevZ < ring.z && plane.z >= ring.z) {
    const dx = plane.x - ring.x, dy = plane.y - ring.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist <= ring.r) {
      ring.state = 'clean';
      events.push({ type: 'ring', ring: ring, centre: dist < ring.r * 0.42, dist: dist });
    } else {
      ring.state = 'missed';
      events.push({ type: 'miss', ring: ring, dist: dist });
    }
  }
  for (const st of layout.stars) {
    if (st.taken || !plane.airborne) continue;
    const dx = st.x - plane.x, dy = st.y - plane.y, dz = st.z - plane.z;
    if (dx * dx + dy * dy + dz * dz < 52 * 52) {
      st.taken = true;
      events.push({ type: 'star', star: st });
    }
  }
  return events;
};

/* Final score + letter grade for the score screen. */
AR.scoreFlight = function (run) {
  const ringPts = run.ringsClean * 500 + run.ringsCentre * 250;
  const starPts = run.stars * 300;
  const landingPts = run.landing ? run.landing.points : 0;
  const hullPts = Math.round(run.hull) * 6;
  const fuelPts = Math.round(run.fuel) * 4;
  const timePts = run.landed ? Math.max(0, Math.round(1500 - run.timeSec * 4)) : 0;
  const total = ringPts + starPts + landingPts + hullPts + fuelPts + timePts + run.comboBonus;
  let grade = 'C';
  if (run.landed && run.ringsClean >= 11 && total >= 9800) grade = 'S';
  else if (run.landed && total >= 7600) grade = 'A';
  else if (total >= 4800) grade = 'B';
  else if (total >= 2400) grade = 'C';
  else grade = 'D';
  if (run.crashed && grade === 'S') grade = 'B';
  return {
    ringPts: ringPts, starPts: starPts, landingPts: landingPts,
    hullPts: hullPts, fuelPts: fuelPts, timePts: timePts,
    comboBonus: run.comboBonus, total: total, grade: grade,
  };
};
