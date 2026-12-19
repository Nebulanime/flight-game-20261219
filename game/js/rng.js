'use strict';
/* rng.js — deterministic seeded randomness + small math helpers.
   Every valley, tree, house and cloud is derived from a seed so a course
   looks identical on every visit and screenshot modes are reproducible. */
window.AR = window.AR || {};

AR.clamp = function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
AR.lerp = function (a, b, t) { return a + (b - a) * t; };
AR.smooth = function (a, b, t) { t = AR.clamp(t, 0, 1); return AR.lerp(a, b, t * t * (3 - 2 * t)); };
AR.deg2rad = function (d) { return d * Math.PI / 180; };
AR.rad2deg = function (r) { return r * 180 / Math.PI; };
AR.wrapDeg = function (d) { d = d % 360; return d < 0 ? d + 360 : d; };
AR.pad3 = function (n) { return String(Math.round(AR.wrapDeg(n))).padStart(3, '0'); };
AR.fmtTime = function (sec) {
  sec = Math.max(0, Math.floor(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
};
AR.fmtNum = function (n) { return Math.round(n).toLocaleString('en-US'); };

/* mulberry32: tiny, fast, good enough for scenery. */
AR.makeRng = function (seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/* Hash a (seed, segment, salt) triple to a stable 0..1 value.
   Used for per-segment scenery that must not flicker between frames. */
AR.hash01 = function (seed, segment, salt) {
  let h = (seed ^ Math.imul(segment | 0, 0x9E3779B1) ^ Math.imul(salt | 0, 0x85EBCA6B)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x21F0AAAD);
  h = Math.imul(h ^ (h >>> 15), 0x735A2D97);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

AR.pick = function (rng, list) { return list[Math.floor(rng() * list.length) % list.length]; };
AR.range = function (rng, lo, hi) { return lo + rng() * (hi - lo); };

/* Compass point name for a heading in degrees. */
AR.compassPoint = function (deg) {
  const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return pts[Math.round(AR.wrapDeg(deg) / 45) % 8];
};

/* Ease helpers for banners, particles and camera bob. */
AR.easeOut = function (t) { return 1 - Math.pow(1 - AR.clamp(t, 0, 1), 3); };
AR.easeInOut = function (t) { t = AR.clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
