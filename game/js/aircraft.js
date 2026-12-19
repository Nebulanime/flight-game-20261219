'use strict';
/* aircraft.js — the 4 flyable aircraft: stats, procedural chase-view
   drawing (distinct colours/markings, prop blur, banking, gear), and the
   lit cockpit instrument panel (horizon, altimeter, airspeed, compass,
   throttle, fuel). All drawn on canvas; no image assets. */
window.AR = window.AR || {};

AR.AIRCRAFT = [
  {
    id: 'kestrel', name: 'Kestrel', role: 'trainer', blurb: 'Forgiving first wings.',
    speed: 52, agility: 62, fuel: 70, hull: 66, maxKt: 118, stallKt: 46, burn: 0.62,
    body: '#f4f7fb', wing: '#e8452c', trim: '#ffb347', stripe: '#1d4e89', glass: '#9fe8ff',
  },
  {
    id: 'heron', name: 'Heron', role: 'mail plane', blurb: 'The dawn mail-runner herself.',
    speed: 64, agility: 55, fuel: 92, hull: 78, maxKt: 132, stallKt: 50, burn: 0.72,
    body: '#ffe9c4', wing: '#1d7a6e', trim: '#ff9f43', stripe: '#b34a2c', glass: '#b8f3ff',
  },
  {
    id: 'falcon', name: 'Falcon', role: 'racer', blurb: 'Fast, twitchy, thirsty.',
    speed: 96, agility: 88, fuel: 44, hull: 48, maxKt: 172, stallKt: 62, burn: 1.15,
    body: '#2c3550', wing: '#ffd166', trim: '#ff5d6c', stripe: '#5ee7ff', glass: '#cfe9ff',
  },
  {
    id: 'owl', name: 'Owl', role: 'night flyer', blurb: 'Lantern-lit, built for aurora runs.',
    speed: 58, agility: 70, fuel: 84, hull: 88, maxKt: 124, stallKt: 44, burn: 0.66,
    body: '#4a3a6e', wing: '#8affd1', trim: '#ffd166', stripe: '#ff9fd0', glass: '#ffe9b0',
  },
];

AR.aircraftById = function (id) {
  for (const a of AR.AIRCRAFT) if (a.id === id) return a;
  return AR.AIRCRAFT[0];
};

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
AR.roundRectPath = roundRectPath;

/* Chase-view aircraft, drawn large at (cx, cy), banked by rollRad,
   pitched slightly by pitchRad. s = overall scale (wingspan ~ 340*s). */
AR.drawAircraftChase = function (ctx, ac, cx, cy, s, rollRad, pitchRad, opts) {
  opts = opts || {};
  const t = opts.time || 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rollRad);
  ctx.scale(s, s * (1 - Math.abs(pitchRad) * 0.35));

  // soft shadow blob under the plane (helps it sit in the scene)
  ctx.fillStyle = 'rgba(8,20,40,0.22)';
  ctx.beginPath(); ctx.ellipse(0, 66, 150, 20, 0, 0, Math.PI * 2); ctx.fill();

  // tailplane + fin (behind fuselage)
  ctx.fillStyle = ac.wing;
  ctx.beginPath();
  ctx.moveTo(-58, 26); ctx.lineTo(58, 26); ctx.lineTo(44, 44); ctx.lineTo(-44, 44); ctx.closePath(); ctx.fill();
  ctx.fillStyle = ac.trim;
  ctx.beginPath();
  ctx.moveTo(-7, 30); ctx.lineTo(0, -34); ctx.lineTo(9, 30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = ac.stripe;
  ctx.beginPath(); ctx.arc(0, -12, 7, 0, Math.PI * 2); ctx.fill();

  // main wing (slight dihedral, tapered tips, aileron lines, roundels)
  const wingGrad = ctx.createLinearGradient(-175, 0, 175, 0);
  wingGrad.addColorStop(0, ac.wing); wingGrad.addColorStop(0.5, ac.body); wingGrad.addColorStop(1, ac.wing);
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-178, 8); ctx.lineTo(-52, -6); ctx.lineTo(52, -6); ctx.lineTo(178, 8);
  ctx.lineTo(168, 26); ctx.lineTo(48, 16); ctx.lineTo(-48, 16); ctx.lineTo(-168, 26);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,60,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(20,30,60,0.28)'; ctx.lineWidth = 1.6;
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sx * 96, 0); ctx.lineTo(sx * 92, 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx * 140, 4); ctx.lineTo(sx * 134, 23); ctx.stroke();
    // roundel
    ctx.fillStyle = ac.trim;
    ctx.beginPath(); ctx.arc(sx * 122, 12, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ac.stripe;
    ctx.beginPath(); ctx.arc(sx * 122, 12, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(sx * 122, 12, 2.6, 0, Math.PI * 2); ctx.fill();
    // nav light: red left, green right, blinking strobe
    const blink = (t * 1.4 + (sx > 0 ? 0.5 : 0)) % 1 < 0.12;
    ctx.fillStyle = sx < 0 ? '#ff4040' : '#40ff70';
    ctx.beginPath(); ctx.arc(sx * 176, 12, blink ? 6 : 4, 0, Math.PI * 2); ctx.fill();
    if (blink) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(sx * 176, 12, 11, 0, Math.PI * 2); ctx.fill();
    }
  }

  // fuselage (tapered teardrop, seen from behind-above)
  const bodyGrad = ctx.createLinearGradient(0, -58, 0, 52);
  bodyGrad.addColorStop(0, ac.body); bodyGrad.addColorStop(1, ac.trim);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.bezierCurveTo(26, -58, 34, -22, 30, 8);
  ctx.bezierCurveTo(27, 34, 14, 50, 0, 52);
  ctx.bezierCurveTo(-14, 50, -27, 34, -30, 8);
  ctx.bezierCurveTo(-34, -22, -26, -58, 0, -62);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,60,0.3)'; ctx.lineWidth = 2; ctx.stroke();
  // cheatline stripe
  ctx.fillStyle = ac.stripe;
  ctx.beginPath();
  ctx.moveTo(-29, 2); ctx.quadraticCurveTo(0, 12, 29, 2);
  ctx.lineTo(27, 14); ctx.quadraticCurveTo(0, 24, -27, 14); ctx.closePath(); ctx.fill();
  // mail satchel emblem
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, -11, 26, 22, 15, 3); ctx.fill();
  ctx.strokeStyle = ac.stripe; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-11, 27); ctx.lineTo(0, 35); ctx.lineTo(11, 27); ctx.stroke();

  // canopy glass with dawn glint
  const glassGrad = ctx.createLinearGradient(-16, -52, 16, -14);
  glassGrad.addColorStop(0, '#ffffff'); glassGrad.addColorStop(0.35, ac.glass); glassGrad.addColorStop(1, '#2c5f8f');
  ctx.fillStyle = glassGrad;
  ctx.beginPath(); ctx.ellipse(0, -32, 17, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,60,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-6, -42, 5, 10, -0.4, 0, Math.PI * 2); ctx.fill();
  // pilot helmet dot
  ctx.fillStyle = '#8a5a3a';
  ctx.beginPath(); ctx.arc(0, -30, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = ac.trim;
  ctx.beginPath(); ctx.arc(0, -33, 6.5, Math.PI, Math.PI * 2); ctx.fill();

  // engine cowling + spinning prop blur disc + blades
  ctx.fillStyle = ac.wing;
  ctx.beginPath(); ctx.ellipse(0, -60, 20, 10, 0, 0, Math.PI * 2); ctx.fill();
  const propOn = (opts.throttle || 0) > 0.03 || opts.airborne;
  if (propOn) {
    const blur = ctx.createRadialGradient(0, -64, 4, 0, -64, 58);
    blur.addColorStop(0, 'rgba(240,248,255,0.05)');
    blur.addColorStop(0.8, 'rgba(240,248,255,0.20)');
    blur.addColorStop(1, 'rgba(240,248,255,0.02)');
    ctx.fillStyle = blur;
    ctx.beginPath(); ctx.ellipse(0, -64, 58, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(30,30,40,0.55)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    const a = t * 46;
    for (let i = 0; i < 2; i++) {
      const ang = a + i * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * -54, -64 + Math.sin(ang) * -13);
      ctx.lineTo(Math.cos(ang) * 54, -64 + Math.sin(ang) * 13);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(0, -64, 6, 0, Math.PI * 2); ctx.fill();

  // landing gear (legs + wheels) when down; tucked doors when up
  if (opts.gearDown) {
    ctx.strokeStyle = '#39445e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const sx of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sx * 34, 18); ctx.lineTo(sx * 46, 52); ctx.stroke();
      ctx.fillStyle = '#1c2233';
      ctx.beginPath(); ctx.ellipse(sx * 48, 60, 9, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cfd8ea';
      ctx.beginPath(); ctx.arc(sx * 48, 60, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(0, 44); ctx.lineTo(0, 62); ctx.stroke();
    ctx.fillStyle = '#1c2233';
    ctx.beginPath(); ctx.ellipse(0, 68, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
  }
  // landing light beam at night / on approach
  if (opts.landingLight) {
    const beam = ctx.createLinearGradient(0, -60, 0, -260);
    beam.addColorStop(0, 'rgba(255,240,190,0.5)');
    beam.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-8, -62); ctx.lineTo(8, -62); ctx.lineTo(70, -270); ctx.lineTo(-70, -270);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
};

/* ---------- cockpit instrument panel ---------- */
function gaugeFace(ctx, x, y, r, label) {
  ctx.fillStyle = '#101a30';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = 'rgba(255,214,150,0.16)';
  ctx.beginPath(); ctx.arc(x, y, r - 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.font = '700 ' + Math.max(9, r * 0.24) + 'px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.62);
}
function needle(ctx, x, y, r, ang, color, w) {
  ctx.strokeStyle = color; ctx.lineWidth = w || 3; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(ang) * r * 0.18, y - Math.sin(ang) * r * 0.18);
  ctx.lineTo(x + Math.cos(ang) * r * 0.78, y + Math.sin(ang) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
}
function ticks(ctx, x, y, r, n, a0, a1, majorEvery) {
  ctx.strokeStyle = '#e8f0ff'; ctx.lineWidth = 1.6;
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    const len = i % (majorEvery || 5) === 0 ? 0.2 : 0.11;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * (1 - len), y + Math.sin(a) * r * (1 - len));
    ctx.lineTo(x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97);
    ctx.stroke();
  }
}

/* Draw the full lit panel across the bottom of the screen.
   st: {altFt, speedKt, heading, vsFpm, throttle, fuel, hull, roll, pitch, gear, flaps, stall} */
AR.drawCockpitPanel = function (ctx, W, H, ac, st) {
  const top = H * 0.60;
  // glareshield + panel body
  const grad = ctx.createLinearGradient(0, top, 0, H);
  grad.addColorStop(0, '#2c3550'); grad.addColorStop(0.12, '#1a2340'); grad.addColorStop(1, '#0d1528');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, top + 34);
  ctx.quadraticCurveTo(W * 0.5, top - 26, W, top + 34);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = ac.trim; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, top + 34);
  ctx.quadraticCurveTo(W * 0.5, top - 26, W, top + 34);
  ctx.stroke();
  // rivets + warm panel lighting wash
  ctx.fillStyle = 'rgba(255,200,120,0.10)';
  ctx.fillRect(0, top + 40, W, H - top - 40);
  ctx.fillStyle = 'rgba(255,230,190,0.5)';
  for (let i = 0; i < 26; i++) {
    ctx.beginPath(); ctx.arc(24 + i * (W - 48) / 25, top + 46, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  // windshield pillars
  ctx.fillStyle = '#141e36';
  for (const sx of [0, 1]) {
    ctx.beginPath();
    const x0 = sx ? W : 0, x1 = sx ? W - W * 0.085 : W * 0.085;
    ctx.moveTo(x0, 0); ctx.lineTo(x1, 0); ctx.lineTo(sx ? W - W * 0.16 : W * 0.16, top + 40); ctx.lineTo(x0, top + 40);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillRect(W * 0.485, 0, W * 0.03, top * 0.32);

  const cy = top + (H - top) * 0.56;
  const R = Math.min(86, (H - top) * 0.34);
  const cxA = W * 0.5;

  // --- artificial horizon (centre) ---
  ctx.save();
  ctx.beginPath(); ctx.arc(cxA, cy, R, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cxA, cy); ctx.rotate(-st.roll);
  const pitchPx = AR.clamp(st.pitch, -0.6, 0.6) * R * 1.15;
  ctx.fillStyle = '#3f8fc2'; ctx.fillRect(-R * 1.6, -R * 1.6 + pitchPx, R * 3.2, R * 1.6);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-R * 1.6, pitchPx, R * 3.2, R * 1.6);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-R * 1.6, pitchPx - 1.5, R * 3.2, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
  for (const d of [-30, -20, -10, 10, 20, 30]) {
    const y = pitchPx + d * R / 42, w = d % 20 === 0 ? R * 0.42 : R * 0.26;
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cxA, cy, R, 0, Math.PI * 2); ctx.stroke();
  // fixed aircraft symbol
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cxA - R * 0.62, cy); ctx.lineTo(cxA - R * 0.2, cy); ctx.lineTo(cxA - R * 0.2, cy + 9);
  ctx.moveTo(cxA + R * 0.62, cy); ctx.lineTo(cxA + R * 0.2, cy); ctx.lineTo(cxA + R * 0.2, cy + 9);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(cxA, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd9a0'; ctx.font = '700 11px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', cxA, cy + R + 18);

  // --- airspeed (left of horizon) ---
  const sx = cxA - R * 2.35;
  gaugeFace(ctx, sx, cy, R * 0.92, 'KNOTS');
  ticks(ctx, sx, cy, R * 0.92, 18, Math.PI * 0.75, Math.PI * 2.25, 3);
  ctx.fillStyle = '#ff5d6c';
  ctx.beginPath(); ctx.arc(sx, cy, R * 0.92, Math.PI * 0.75, Math.PI * 0.75 + (ac.stallKt / 180) * Math.PI * 1.5);
  ctx.lineWidth = 6; ctx.strokeStyle = '#ff5d6c'; ctx.stroke();
  needle(ctx, sx, cy, R * 0.92, Math.PI * 0.75 + AR.clamp(st.speedKt / 180, 0, 1) * Math.PI * 1.5, '#ffffff', 4);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + Math.round(R * 0.4) + 'px Trebuchet MS, sans-serif';
  ctx.fillText(String(Math.round(st.speedKt)), sx, cy + R * 0.42);

  // --- altimeter (right of horizon) ---
  const ax = cxA + R * 2.35;
  gaugeFace(ctx, ax, cy, R * 0.92, 'ALT FT');
  ticks(ctx, ax, cy, R * 0.92, 20, -Math.PI / 2, Math.PI * 1.5, 2);
  needle(ctx, ax, cy, R * 0.92, -Math.PI / 2 + (st.altFt % 1000) / 1000 * Math.PI * 2, '#ffffff', 4);
  needle(ctx, ax, cy, R * 0.6, -Math.PI / 2 + (st.altFt % 10000) / 10000 * Math.PI * 2, '#ffd166', 5);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + Math.round(R * 0.36) + 'px Trebuchet MS, sans-serif';
  ctx.fillText(AR.fmtNum(st.altFt), ax, cy + R * 0.44);

  // --- compass (far left) ---
  const hx = W * 0.155;
  gaugeFace(ctx, hx, cy, R * 0.8, 'HEADING');
  ctx.save(); ctx.translate(hx, cy); ctx.rotate(-AR.deg2rad(st.heading));
  ctx.fillStyle = '#e8f0ff'; ctx.font = '900 ' + Math.round(R * 0.3) + 'px Trebuchet MS, sans-serif';
  const pts = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
  for (const p of pts) {
    const a = AR.deg2rad(p[1]) - Math.PI / 2;
    ctx.fillStyle = p[0] === 'N' ? '#ff5d6c' : '#e8f0ff';
    ctx.fillText(p[0], Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55 + R * 0.11);
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(hx, cy - R * 0.78); ctx.lineTo(hx - 8, cy - R * 0.58); ctx.lineTo(hx + 8, cy - R * 0.58);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + Math.round(R * 0.34) + 'px Trebuchet MS, sans-serif';
  ctx.fillText(AR.pad3(st.heading) + '°', hx, cy + R * 0.16);

  // --- vertical speed (far right) ---
  const vx = W * 0.845;
  gaugeFace(ctx, vx, cy, R * 0.8, 'VS FPM');
  ticks(ctx, vx, cy, R * 0.8, 12, Math.PI * 0.8, Math.PI * 2.2, 3);
  needle(ctx, vx, cy, R * 0.8,
    Math.PI * 1.5 + AR.clamp(st.vsFpm / 2000, -1, 1) * Math.PI * 0.7,
    st.vsFpm < -650 ? '#ff5d6c' : '#7dff9a', 4);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + Math.round(R * 0.3) + 'px Trebuchet MS, sans-serif';
  ctx.fillText((st.vsFpm > 0 ? '+' : '') + Math.round(st.vsFpm), vx, cy + R * 0.44);

  // --- throttle quadrant + fuel/hull bars (bottom centre-left/right) ---
  const qx = W * 0.30, qy = H - 26;
  ctx.fillStyle = '#ffd9a0'; ctx.font = '700 11px Trebuchet MS, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('THROTTLE ' + Math.round(st.throttle * 100) + '%', qx, qy - 16);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRectPath(ctx, qx, qy - 11, W * 0.16, 12, 6); ctx.fill();
  ctx.fillStyle = '#ffb347';
  roundRectPath(ctx, qx, qy - 11, W * 0.16 * AR.clamp(st.throttle, 0, 1), 12, 6); ctx.fill();
  const fx = W * 0.54;
  ctx.fillStyle = '#ffd9a0';
  ctx.fillText('FUEL ' + Math.round(st.fuel) + '%   HULL ' + Math.round(st.hull) + '%', fx, qy - 16);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRectPath(ctx, fx, qy - 11, W * 0.16, 12, 6); ctx.fill();
  ctx.fillStyle = st.fuel < 20 ? '#ff5d6c' : '#ffd166';
  roundRectPath(ctx, fx, qy - 11, W * 0.16 * AR.clamp(st.fuel / 100, 0, 1), 12, 6); ctx.fill();

  // --- annunciator lamps ---
  const lamps = [
    ['GEAR', st.gear, '#7dff9a'], ['FLAPS', st.flaps, '#5ee7ff'],
    ['STALL', st.stall, '#ff5d6c'], ['BOOST', st.boost, '#b388ff'],
  ];
  lamps.forEach(function (lamp, i) {
    const lx = W * 0.045 + i * 86, ly = H - 34;
    ctx.fillStyle = lamp[1] ? lamp[2] : 'rgba(255,255,255,0.14)';
    roundRectPath(ctx, lx, ly, 76, 22, 7); ctx.fill();
    ctx.fillStyle = lamp[1] ? '#14213d' : '#8fa5c8';
    ctx.font = '900 12px Trebuchet MS, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(lamp[0], lx + 38, ly + 15);
  });
  ctx.textAlign = 'left';
};
