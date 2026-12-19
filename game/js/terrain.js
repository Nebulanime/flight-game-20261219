'use strict';
/* terrain.js — pseudo-3D valley renderer: sky, sun/moon, aurora, parallax
   mountains, projected terrain strips (terraced fields), river ribbon,
   road, trees, houses, lantern town, both runways, rings, star beacons,
   birds and clouds. Camera sits behind/above the plane (chase) or at the
   pilot's eyes (cockpit); projection is a simple pinhole model. */
window.AR = window.AR || {};

AR.makeCamera = function (W, H, plane, mode) {
  const horizon = H * (mode === 'cockpit' ? 0.40 : 0.42) + plane.pitch * H * 0.55;
  return {
    W: W, H: H, cx: W / 2, horizon: horizon,
    f: H * 1.05,                       // focal length in px
    x: plane.x, y: plane.y + (mode === 'cockpit' ? 2 : 9), z: plane.z - (mode === 'cockpit' ? 0 : 26),
    roll: plane.roll,
  };
};

/* Project a world point. Returns null when behind the camera. */
AR.project = function (cam, x, y, z) {
  const dz = z - cam.z;
  if (dz < 4) return null;
  const s = cam.f / dz;
  let sx = cam.cx + (x - cam.x) * s;
  let sy = cam.horizon + (cam.y - y) * s;
  if (cam.roll) { // world tilts opposite the bank
    const dx = sx - cam.cx, dy = sy - cam.horizon, c = Math.cos(-cam.roll * 0.55), sn = Math.sin(-cam.roll * 0.55);
    sx = cam.cx + dx * c - dy * sn;
    sy = cam.horizon + dx * sn + dy * c;
  }
  return { x: sx, y: sy, s: s, dz: dz };
};

AR.drawSky = function (ctx, W, H, course, time, plane) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, course.sky[0]);
  grad.addColorStop(0.42, course.sky[1]);
  grad.addColorStop(0.74, course.sky[2]);
  grad.addColorStop(1, course.sky[3]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // stars (fade in with night factor)
  if (course.night > 0.1) {
    for (let i = 0; i < 190; i++) {
      const sx = AR.hash01(course.seed, i, 71) * W;
      const sy = AR.hash01(course.seed, i, 72) * H * 0.52;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.6 + i));
      ctx.fillStyle = 'rgba(255,255,255,' + (course.night * tw * 0.95).toFixed(3) + ')';
      const r = AR.hash01(course.seed, i, 73) < 0.12 ? 2.1 : 1.2;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // aurora ribbons (Aurora Night, faint on Lantern Coast)
  if (course.night > 0.4) {
    const bands = [
      ['rgba(90,255,190,', 0.16, 0.10, 1.0],
      ['rgba(120,220,255,', 0.13, 0.17, 1.7],
      ['rgba(200,140,255,', 0.10, 0.25, 2.6],
    ];
    for (const band of bands) {
      ctx.beginPath();
      for (let px = -40; px <= W + 40; px += 28) {
        const wave = Math.sin(px * 0.0042 * band[3] + time * 0.35 + band[3] * 4) * H * 0.045
                   + Math.sin(px * 0.011 + time * 0.6) * H * 0.016;
        const py = H * band[2] + wave;
        if (px === -40) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      for (let px = W + 40; px >= -40; px -= 28) {
        const wave = Math.sin(px * 0.0042 * band[3] + time * 0.35 + band[3] * 4) * H * 0.045
                   + Math.sin(px * 0.011 + time * 0.6) * H * 0.016;
        ctx.lineTo(px, H * band[2] + wave + H * 0.15);
      }
      ctx.closePath();
      const ag = ctx.createLinearGradient(0, H * band[2] - 30, 0, H * band[2] + H * 0.18);
      ag.addColorStop(0, band[0] + '0)');
      ag.addColorStop(0.35, band[0] + (band[1] * course.night).toFixed(3) + ')');
      ag.addColorStop(1, band[0] + '0)');
      ctx.fillStyle = ag;
      ctx.fill();
    }
  }

  // sun / moon with glow (parallax against heading-ish x drift)
  const sunX = W * course.sunX - plane.x * 0.04;
  const sunY = H * course.sunY;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.42);
  glow.addColorStop(0, course.night > 0.7 ? 'rgba(220,238,255,0.5)' : 'rgba(255,220,150,0.75)');
  glow.addColorStop(0.25, course.night > 0.7 ? 'rgba(160,200,255,0.16)' : 'rgba(255,180,110,0.32)');
  glow.addColorStop(1, 'rgba(255,180,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H * 0.75);
  ctx.fillStyle = course.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, course.night > 0.7 ? 26 : 38, 0, Math.PI * 2); ctx.fill();
  if (course.night > 0.7) { // moon craters
    ctx.fillStyle = 'rgba(160,180,210,0.55)';
    for (const c of [[-8, -5, 6], [9, 7, 4.5], [3, -12, 3.5]]) {
      ctx.beginPath(); ctx.arc(sunX + c[0], sunY + c[1], c[2], 0, Math.PI * 2); ctx.fill();
    }
  }
};

/* Three parallax mountain layers with snow caps. */
AR.drawMountainsAndRiver = function (ctx, W, H, course, cam, plane, time) {
  const layers = [
    { col: course.far, base: 0.46, amp: 0.20, par: 0.012, seed: 31, snow: 0.55 },
    { col: course.mid, base: 0.50, amp: 0.16, par: 0.03, seed: 47, snow: 0.72 },
    { col: course.near, base: 0.545, amp: 0.115, par: 0.07, seed: 63, snow: 1.2 },
  ];
  for (const L of layers) {
    ctx.fillStyle = L.col;
    ctx.beginPath();
    ctx.moveTo(-60, H * (L.base + 0.06));
    const step = 46;
    const peaks = [];
    for (let px = -60; px <= W + 60; px += step) {
      const world = (px + plane.x * L.par * 22 + plane.z * L.par * 0.55) / step;
      const seg = Math.floor(world), frac = world - seg;
      const h0 = AR.hash01(course.seed, seg, L.seed);
      const h1 = AR.hash01(course.seed, seg + 1, L.seed);
      const h = AR.lerp(h0, h1, frac * frac * (3 - 2 * frac));
      const py = H * L.base - h * H * L.amp;
      peaks.push([px, py, h]);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(W + 60, H * (L.base + 0.06));
    ctx.closePath(); ctx.fill();
    // snow caps on the tallest peaks
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (const p of peaks) {
      if (p[2] > L.snow) {
        const wCap = 17, dCap = 15;
        ctx.beginPath();
        ctx.moveTo(p[0] - wCap, p[1] + dCap);
        ctx.lineTo(p[0], p[1] - 1);
        ctx.lineTo(p[0] + wCap, p[1] + dCap);
        ctx.lineTo(p[0] + wCap * 0.35, p[1] + dCap * 0.62);
        ctx.lineTo(p[0], p[1] + dCap * 0.85);
        ctx.lineTo(p[0] - wCap * 0.4, p[1] + dCap * 0.6);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  void cam; void time;
};

/* Projected terrain strips: terraced fields, river ribbon, dirt road,
   plus per-segment trees/houses/lanterns. Drawn far -> near. */
AR.projectTerrainStrips = function (ctx, course, cam, plane, time) {
  const SEG = 150, AHEAD = 34, HALF = 1500;
  const startSeg = Math.max(0, Math.floor((plane.z - 120) / SEG));
  // pass 1: ground strips
  for (let i = AHEAD; i >= 0; i--) {
    const seg = startSeg + i;
    const z0 = seg * SEG, z1 = z0 + SEG;
    if (z0 > AR.COURSE_LENGTH + 900) continue;
    const c00 = AR.project(cam, -HALF, AR.groundHeight(course, -HALF, z0), z0);
    const c10 = AR.project(cam, HALF, AR.groundHeight(course, HALF, z0), z0);
    const c01 = AR.project(cam, -HALF, AR.groundHeight(course, -HALF, z1), z1);
    const c11 = AR.project(cam, HALF, AR.groundHeight(course, HALF, z1), z1);
    if (!c00 || !c10 || !c01 || !c11) continue;
    if (c01.y < cam.horizon - 6 && i > 4) continue;
    // terraced field bands across the strip (5 bands, seeded colours)
    const BANDS = 5;
    for (let b = 0; b < BANDS; b++) {
      const xa = -HALF + (2 * HALF) * b / BANDS, xb = -HALF + (2 * HALF) * (b + 1) / BANDS;
      const p00 = AR.project(cam, xa, AR.groundHeight(course, xa, z0), z0);
      const p10 = AR.project(cam, xb, AR.groundHeight(course, xb, z0), z0);
      const p01 = AR.project(cam, xa, AR.groundHeight(course, xa, z1), z1);
      const p11 = AR.project(cam, xb, AR.groundHeight(course, xb, z1), z1);
      if (!p00 || !p10 || !p01 || !p11) continue;
      const ci = Math.floor(AR.hash01(course.seed, seg * 7 + b, 91) * course.fields.length);
      ctx.fillStyle = course.fields[ci];
      ctx.beginPath();
      ctx.moveTo(p00.x, p00.y); ctx.lineTo(p10.x, p10.y);
      ctx.lineTo(p11.x, p11.y); ctx.lineTo(p01.x, p01.y);
      ctx.closePath(); ctx.fill();
      // terrace lip shadow on the near edge
      ctx.strokeStyle = 'rgba(30,60,40,0.20)'; ctx.lineWidth = Math.max(1, p00.s * 1.4);
      ctx.beginPath(); ctx.moveTo(p00.x, p00.y); ctx.lineTo(p10.x, p10.y); ctx.stroke();
    }
    // river ribbon
    const rx0 = AR.riverX(course, z0), rx1 = AR.riverX(course, z1);
    const rw = 62;
    const r00 = AR.project(cam, rx0 - rw, 1, z0), r10 = AR.project(cam, rx0 + rw, 1, z0);
    const r01 = AR.project(cam, rx1 - rw, 1, z1), r11 = AR.project(cam, rx1 + rw, 1, z1);
    if (r00 && r10 && r01 && r11) {
      const rg = ctx.createLinearGradient(0, r01.y, 0, r00.y);
      rg.addColorStop(0, course.water); rg.addColorStop(1, '#ffffff');
      ctx.fillStyle = rg;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.moveTo(r00.x, r00.y); ctx.lineTo(r10.x, r10.y);
      ctx.lineTo(r11.x, r11.y); ctx.lineTo(r01.x, r01.y);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      // sun glint dashes
      if (AR.hash01(course.seed, seg, 97) < 0.6) {
        const gx = (r00.x + r10.x) / 2 + Math.sin(time * 2.4 + seg) * 6 * r00.s;
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(gx, r00.y - 1.5, Math.max(3, 26 * r00.s), Math.max(1.5, 2.4 * r00.s));
      }
    }
    // dirt road beside the river
    const dx0 = rx0 + 150, dx1 = rx1 + 150;
    const d00 = AR.project(cam, dx0 - 13, 1, z0), d10 = AR.project(cam, dx0 + 13, 1, z0);
    const d01 = AR.project(cam, dx1 - 13, 1, z1), d11 = AR.project(cam, dx1 + 13, 1, z1);
    if (d00 && d10 && d01 && d11) {
      ctx.fillStyle = course.night > 0.7 ? '#8fa5bd' : '#d9bd8a';
      ctx.beginPath();
      ctx.moveTo(d00.x, d00.y); ctx.lineTo(d10.x, d10.y);
      ctx.lineTo(d11.x, d11.y); ctx.lineTo(d01.x, d01.y);
      ctx.closePath(); ctx.fill();
    }
  }

  // pass 2: scenery sprites far -> near (trees, houses, lanterns, windsock)
  for (let i = AHEAD; i >= 0; i--) {
    const seg = startSeg + i;
    const zBase = seg * SEG;
    if (zBase > AR.COURSE_LENGTH + 600) continue;
    const townT = zBase / AR.COURSE_LENGTH;
    const inTown = Math.abs(townT - course.townAt) < 0.09 || zBase > AR.RUNWAY_Z - 1300;
    const nTrees = course.id === 'pine' ? 7 : 4;
    for (let k = 0; k < nTrees; k++) {
      const h1 = AR.hash01(course.seed, seg * 13 + k, 101);
      const h2 = AR.hash01(course.seed, seg * 13 + k, 102);
      const tx = (h1 - 0.5) * 2300;
      if (Math.abs(tx) < 130 && zBase < 1400) continue;          // keep departure clear
      if (Math.abs(tx - AR.riverX(course, zBase)) < 110) continue; // not in the river
      const tz = zBase + h2 * SEG;
      const p = AR.project(cam, tx, AR.groundHeight(course, tx, tz), tz);
      if (!p || p.x < -80 || p.x > cam.W + 80) continue;
      drawPine(ctx, p.x, p.y, AR.clamp(p.s * 15, 2, 92), course);
    }
    if (inTown) {
      for (let k = 0; k < 3; k++) {
        const h1 = AR.hash01(course.seed, seg * 17 + k, 111);
        const h2 = AR.hash01(course.seed, seg * 17 + k, 112);
        const hx = (h1 < 0.5 ? -1 : 1) * (260 + h1 * 620);
        const hz = zBase + h2 * SEG;
        const p = AR.project(cam, hx, AR.groundHeight(course, hx, hz), hz);
        if (!p || p.x < -120 || p.x > cam.W + 120) continue;
        drawHouse(ctx, p.x, p.y, AR.clamp(p.s * 22, 3, 120), course, h2);
      }
    }
    // lantern poles along the road (lit at dusk/night)
    if (seg % 2 === 0) {
      const lx = AR.riverX(course, zBase) + 185;
      const p = AR.project(cam, lx, 0, zBase);
      if (p && p.x > -40 && p.x < cam.W + 40) {
        const hgt = AR.clamp(p.s * 17, 2, 70);
        ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = Math.max(1, p.s * 1.6);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - hgt); ctx.stroke();
        const lit = 0.35 + course.night * 0.65;
        ctx.fillStyle = 'rgba(255,190,90,' + lit.toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y - hgt, Math.max(1.6, p.s * 3.4), 0, Math.PI * 2); ctx.fill();
        if (course.night > 0.3) {
          ctx.fillStyle = 'rgba(255,180,80,0.16)';
          ctx.beginPath(); ctx.arc(p.x, p.y - hgt, Math.max(4, p.s * 11), 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
};

function drawPine(ctx, x, y, h, course) {
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(x - h * 0.035, y - h * 0.18, h * 0.07, h * 0.18);
  ctx.fillStyle = course.tree;
  for (let tier = 0; tier < 3; tier++) {
    const w = h * (0.52 - tier * 0.13);
    const ty = y - h * (0.16 + tier * 0.27);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, ty); ctx.lineTo(x, ty - h * 0.42); ctx.lineTo(x + w / 2, ty);
    ctx.closePath(); ctx.fill();
  }
  if (course.night > 0.7) { // snow dusting
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.1, y - h * 0.86); ctx.lineTo(x, y - h * 1.0); ctx.lineTo(x + h * 0.1, y - h * 0.86);
    ctx.closePath(); ctx.fill();
  }
}

function drawHouse(ctx, x, y, s, course, variant) {
  const w = s * 1.5, h = s * 0.85;
  ctx.fillStyle = course.house;
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = course.roof;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.62, y - h); ctx.lineTo(x, y - h - s * 0.55); ctx.lineTo(x + w * 0.62, y - h);
  ctx.closePath(); ctx.fill();
  // lit windows
  const lit = 0.3 + course.night * 0.7;
  ctx.fillStyle = 'rgba(255,205,110,' + lit.toFixed(2) + ')';
  const cols = variant < 0.5 ? 2 : 3;
  for (let i = 0; i < cols; i++) {
    ctx.fillRect(x - w / 2 + w * (0.16 + i * 0.3), y - h * 0.68, w * 0.16, h * 0.3);
  }
  ctx.fillStyle = 'rgba(90,55,35,0.9)';
  ctx.fillRect(x - w * 0.07, y - h * 0.45, w * 0.14, h * 0.45);
}

/* Both runways: departure strip near z=0 and the lantern airfield at the
   end, with threshold bars, centreline dashes, edge lanterns, windsock,
   hangar + tower at the destination. */
AR.drawRunwayAndTown = function (ctx, course, cam, plane, time, windKt) {
  drawRunway(ctx, course, cam, 60, 980, 'DEPARTURE', time, false);
  drawRunway(ctx, course, cam, AR.RUNWAY_Z - 620, AR.RUNWAY_Z + 620, 'LANTERN FIELD', time, true);
  // windsock near the destination threshold (shows live wind)
  const p = AR.project(cam, 120, 0, AR.RUNWAY_Z - 560);
  if (p && p.dz < 2600) {
    const hgt = AR.clamp(p.s * 26, 3, 110);
    ctx.strokeStyle = '#e8eef8'; ctx.lineWidth = Math.max(1.4, p.s * 2);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - hgt); ctx.stroke();
    const flap = Math.sin(time * 6) * 0.14;
    const dir = windKt >= 0 ? 1 : -1;
    const len = hgt * (0.35 + Math.min(0.6, Math.abs(windKt) / 22));
    ctx.fillStyle = '#ff7a2c';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - hgt);
    ctx.lineTo(p.x + dir * len, p.y - hgt + len * (0.16 + flap));
    ctx.lineTo(p.x + dir * len, p.y - hgt + len * (0.34 + flap));
    ctx.lineTo(p.x, p.y - hgt + hgt * 0.12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x + dir * len * 0.45 - (dir < 0 ? len * 0.18 : 0), p.y - hgt + len * 0.1, len * 0.18, len * 0.2);
  }
  void plane;
};

function drawRunway(ctx, course, cam, z0, z1, label, time, destination) {
  const HALF_W = 46;
  const a = AR.project(cam, -HALF_W, 0, z0), b = AR.project(cam, HALF_W, 0, z0);
  const c = AR.project(cam, -HALF_W, 0, z1), d = AR.project(cam, HALF_W, 0, z1);
  if (!a || !b || !c || !d) return;
  if (a.dz > 5200) return;
  ctx.fillStyle = course.night > 0.7 ? '#5a6b84' : '#4a4f5e';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(d.x, d.y); ctx.lineTo(c.x, c.y);
  ctx.closePath(); ctx.fill();
  // edge lines
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, a.s * 2.2);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(d.x, d.y); ctx.stroke();
  // threshold piano keys at the near end
  for (let i = 0; i < 6; i++) {
    const x0 = -HALF_W + 8 + i * (2 * HALF_W - 16) / 6;
    const p0 = AR.project(cam, x0, 0, z0 + 26), p1 = AR.project(cam, x0 + 8, 0, z0 + 26);
    const p2 = AR.project(cam, x0, 0, z0 + 96), p3 = AR.project(cam, x0 + 8, 0, z0 + 96);
    if (p0 && p1 && p2 && p3) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p2.x, p2.y);
      ctx.closePath(); ctx.fill();
    }
  }
  // centreline dashes
  ctx.fillStyle = '#ffe9a0';
  for (let z = z0 + 150; z < z1 - 80; z += 130) {
    const p0 = AR.project(cam, -3.4, 0, z), p1 = AR.project(cam, 3.4, 0, z);
    const p2 = AR.project(cam, -3.4, 0, z + 62), p3 = AR.project(cam, 3.4, 0, z + 62);
    if (p0 && p1 && p2 && p3) {
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p2.x, p2.y);
      ctx.closePath(); ctx.fill();
    }
  }
  // touchdown aiming bars (destination only)
  if (destination) {
    for (const sx of [-1, 1]) {
      const p0 = AR.project(cam, sx * 24 - 6, 0, AR.RUNWAY_Z - 60);
      const p1 = AR.project(cam, sx * 24 + 6, 0, AR.RUNWAY_Z - 60);
      const p2 = AR.project(cam, sx * 24 - 6, 0, AR.RUNWAY_Z + 130);
      const p3 = AR.project(cam, sx * 24 + 6, 0, AR.RUNWAY_Z + 130);
      if (p0 && p1 && p2 && p3) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p2.x, p2.y);
        ctx.closePath(); ctx.fill();
      }
    }
    // PAPI-style approach lights: 2 white + 2 red when on glidepath
    for (let i = 0; i < 4; i++) {
      const p = AR.project(cam, -HALF_W - 26, 2, AR.RUNWAY_Z - 240 + i * 4);
      if (p) {
        ctx.fillStyle = i < 2 ? '#ffffff' : '#ff4040';
        ctx.beginPath(); ctx.arc(p.x + i * Math.max(4, p.s * 9), p.y, Math.max(1.8, p.s * 3.2), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // edge lanterns (warm, brighter at night, gentle flicker)
  for (let z = z0; z <= z1; z += 155) {
    for (const sx of [-1, 1]) {
      const p = AR.project(cam, sx * (HALF_W + 12), 3, z);
      if (!p) continue;
      const flick = 0.8 + 0.2 * Math.sin(time * 7 + z * 0.05 + sx);
      ctx.fillStyle = 'rgba(255,190,90,' + ((0.45 + course.night * 0.55) * flick).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, p.s * 3.6), 0, Math.PI * 2); ctx.fill();
      if (course.night > 0.3) {
        ctx.fillStyle = 'rgba(255,180,80,0.15)';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(4, p.s * 12), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // hangar + tower + label at destination
  if (destination) {
    const hp = AR.project(cam, 210, 0, AR.RUNWAY_Z + 120);
    if (hp && hp.dz < 4200) {
      const s = AR.clamp(hp.s * 30, 3, 150);
      ctx.fillStyle = course.house;
      ctx.fillRect(hp.x - s * 1.5, hp.y - s, s * 3, s);
      ctx.fillStyle = course.roof;
      ctx.beginPath();
      ctx.arc(hp.x, hp.y - s, s * 1.5, Math.PI, Math.PI * 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,205,110,' + (0.4 + course.night * 0.6).toFixed(2) + ')';
      ctx.fillRect(hp.x - s * 0.9, hp.y - s * 0.72, s * 1.8, s * 0.72);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 ' + Math.max(9, s * 0.34) + 'px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, hp.x, hp.y - s * 1.85);
    }
    const tp = AR.project(cam, -215, 0, AR.RUNWAY_Z - 60);
    if (tp && tp.dz < 4200) {
      const s = AR.clamp(tp.s * 30, 3, 150);
      ctx.fillStyle = '#e8eef8';
      ctx.fillRect(tp.x - s * 0.28, tp.y - s * 1.9, s * 0.56, s * 1.9);
      ctx.fillStyle = '#2c5f8f';
      ctx.fillRect(tp.x - s * 0.5, tp.y - s * 2.35, s, s * 0.5);
      ctx.fillStyle = 'rgba(255,205,110,' + (0.4 + course.night * 0.6).toFixed(2) + ')';
      ctx.fillRect(tp.x - s * 0.42, tp.y - s * 2.27, s * 0.84, s * 0.34);
      const beacon = (time * 0.9) % 1 < 0.14;
      ctx.fillStyle = beacon ? '#7dff9a' : 'rgba(125,255,154,0.25)';
      ctx.beginPath(); ctx.arc(tp.x, tp.y - s * 2.55, Math.max(2, s * 0.14), 0, Math.PI * 2); ctx.fill();
    }
  }
}

/* Rings (next one pulsing gold, cleared green, missed dim), star beacons,
   bird flocks and cloud puffs. */
AR.drawRingsAndBeacons = function (ctx, course, cam, layout, nextIdx, time, plane) {
  // clouds behind rings
  for (const cl of layout.clouds) {
    const p = AR.project(cam, cl.x, cl.y, cl.z);
    if (!p || p.dz > 4200 || p.x < -320 || p.x > cam.W + 320) continue;
    const s = AR.clamp(p.s * cl.s, 6, 340);
    const alpha = AR.clamp(1.15 - p.dz / 4200, 0.12, 0.82) * (1 - course.night * 0.45);
    ctx.fillStyle = 'rgba(255,250,244,' + alpha.toFixed(3) + ')';
    for (const puff of [[0, 0, 1], [-0.55, 0.14, 0.68], [0.55, 0.12, 0.74], [0.1, -0.24, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + puff[0] * s, p.y + puff[1] * s, s * 0.62 * puff[2], s * 0.3 * puff[2], 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,190,150,' + (alpha * 0.35).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + s * 0.2, s * 0.66, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // star beacons
  for (const st of layout.stars) {
    if (st.taken) continue;
    const p = AR.project(cam, st.x, st.y + Math.sin(time * 2 + st.n) * 4, st.z);
    if (!p || p.dz > 3800) continue;
    const s = AR.clamp(p.s * 13, 3, 46);
    const pulse = 1 + Math.sin(time * 4 + st.n * 1.7) * 0.16;
    ctx.fillStyle = 'rgba(255,233,138,0.28)';
    ctx.beginPath(); ctx.arc(p.x, p.y, s * 1.7 * pulse, 0, Math.PI * 2); ctx.fill();
    drawStar(ctx, p.x, p.y, s * pulse, time * 0.8 + st.n, '#ffe98a', '#ff9f43');
  }

  // rings far -> near
  const ordered = layout.rings.slice().sort(function (a, b) { return b.z - a.z; });
  for (const ring of ordered) {
    const p = AR.project(cam, ring.x, ring.y, ring.z);
    if (!p || p.dz > 5200 || p.dz < 6) continue;
    const r = Math.max(4, ring.r * p.s);
    const isNext = layout.rings[nextIdx] === ring;
    let col = course.ring, alpha = 0.5, width = Math.max(2, p.s * 3.2);
    if (ring.state === 'clean') { col = '#7dff9a'; alpha = 0.85; }
    if (ring.state === 'missed') { col = '#8fa5c8'; alpha = 0.3; }
    if (isNext) {
      alpha = 1; width = Math.max(4, p.s * 6.5);
      const pulse = 1 + Math.sin(time * 5) * 0.045;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = width * 2.1;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2); ctx.stroke();
      // beacon light pillar so the next ring is findable
      const pillar = ctx.createLinearGradient(0, p.y - r * 2.6, 0, p.y + r);
      pillar.addColorStop(0, 'rgba(255,240,190,0)');
      pillar.addColorStop(1, 'rgba(255,240,190,0.30)');
      ctx.fillStyle = pillar;
      ctx.fillRect(p.x - width * 0.8, p.y - r * 2.6, width * 1.6, r * 3.6);
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = col; ctx.lineWidth = width;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
    // ring segment lights
    ctx.fillStyle = '#ffffff';
    const lights = 10;
    for (let i = 0; i < lights; i++) {
      const a = (i / lights) * Math.PI * 2 + time * (isNext ? 1.4 : 0.25);
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, Math.max(1.4, width * 0.42), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // ring number tag
    if (r > 26) {
      ctx.fillStyle = 'rgba(10,22,44,0.78)';
      const label = 'RING ' + ring.n;
      ctx.font = '900 ' + Math.max(11, Math.min(24, r * 0.3)) + 'px Trebuchet MS, sans-serif';
      const tw = ctx.measureText(label).width + 16;
      AR.roundRectPath(ctx, p.x - tw / 2, p.y - r - Math.max(24, r * 0.42), tw, Math.max(19, r * 0.34), 8);
      ctx.fill();
      ctx.fillStyle = isNext ? '#ffd166' : '#e8f0ff';
      ctx.textAlign = 'center';
      ctx.fillText(label, p.x, p.y - r - Math.max(24, r * 0.42) + Math.max(14, r * 0.25));
    }
  }

  // bird flocks (V formation, flapping)
  for (const flock of layout.birds) {
    if (flock.hit) continue;
    for (let i = 0; i < 7; i++) {
      const row = Math.ceil(i / 2), side = i === 0 ? 0 : (i % 2 ? -1 : 1);
      const bx = flock.x + side * row * 17;
      const by = flock.y + Math.sin(time * 3 + flock.phase + i) * 2.5 - row * 2;
      const bz = flock.z - row * 19;
      const p = AR.project(cam, bx, by, bz);
      if (!p || p.dz > 3000) continue;
      const s = AR.clamp(p.s * 7, 1.6, 30);
      const flap = Math.sin(time * 11 + flock.phase + i * 0.9) * 0.75;
      ctx.strokeStyle = 'rgba(24,32,54,0.92)';
      ctx.lineWidth = Math.max(1.2, s * 0.22); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap * s * 0.55);
      ctx.quadraticCurveTo(p.x - s * 0.3, p.y + s * 0.18, p.x, p.y);
      ctx.quadraticCurveTo(p.x + s * 0.3, p.y + s * 0.18, p.x + s, p.y - flap * s * 0.55);
      ctx.stroke();
      ctx.fillStyle = 'rgba(24,32,54,0.92)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, s * 0.34, s * 0.17, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  void plane;
};

function drawStar(ctx, x, y, r, rot, fill, edge) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.46;
    const a = rot + i * Math.PI / 5 - Math.PI / 2;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = Math.max(1.2, r * 0.1); ctx.stroke();
}
AR.drawStar = drawStar;
