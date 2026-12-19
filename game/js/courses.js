'use strict';
/* courses.js — the 5 valleys: palettes, terrain profile, wind, and the
   deterministic layout of 12 survey rings + 8 star beacons per course.
   Coordinates: z = metres along the valley, x = metres left/right of the
   centreline, y = altitude in metres above the valley floor. */
window.AR = window.AR || {};

AR.COURSE_LENGTH = 12500;      // start runway z=0 .. lantern runway z=11800
AR.RUNWAY_Z = 11800;           // touchdown zone centre
AR.RING_COUNT = 12;
AR.STAR_COUNT = 8;

AR.COURSES = [
  {
    id: 'terrace', name: 'Terrace Dawn', short: 'TERRACE DAWN', seed: 1101,
    blurb: 'Gold terraces, a glass river, first light on the mail route.',
    unlockLevel: 0, windKt: 6, gust: 0.35, birdFlocks: 2, cloudBase: 330,
    hillAmp: 26, riverAmp: 210, townAt: 0.72, night: 0,
    sky: ['#2b3a8f', '#7a5fc0', '#ff9e7d', '#ffd9a0'], sun: '#fff3c4', sunX: 0.72, sunY: 0.34,
    far: '#5b5fae', mid: '#3f6d8e', near: '#2e7d5b',
    fields: ['#69b96a', '#8fd07a', '#e8c96a', '#4f9e63', '#a8d97c', '#d9b45c', '#5cab72'],
    water: '#7fe3ff', tree: '#1d5c3a', house: '#fff2dc', roof: '#c65b4e', ring: '#ffd166',
  },
  {
    id: 'riverbend', name: 'Riverbend', short: 'RIVERBEND', seed: 2202,
    blurb: 'S-bends over the wide river; crosswind off the water.',
    unlockLevel: 1, windKt: 11, gust: 0.55, birdFlocks: 3, cloudBase: 290,
    hillAmp: 34, riverAmp: 340, townAt: 0.55, night: 0,
    sky: ['#1d4e89', '#3f8fc2', '#9fd8e8', '#ffe8bd'], sun: '#fff8dc', sunX: 0.3, sunY: 0.26,
    far: '#4a7fa5', mid: '#356b7a', near: '#2b7a52',
    fields: ['#5cb877', '#93d17c', '#e5cf7a', '#47a06b', '#b5dd8a', '#d8c169', '#66b97f'],
    water: '#5fd4ff', tree: '#17573a', house: '#fdf6e3', roof: '#a8503f', ring: '#5ee7ff',
  },
  {
    id: 'pine', name: 'Pine Cathedral', short: 'PINE CATHEDRAL', seed: 3303,
    blurb: 'Tall pines, low cloud, rings threaded between green towers.',
    unlockLevel: 2, windKt: 8, gust: 0.45, birdFlocks: 4, cloudBase: 240,
    hillAmp: 48, riverAmp: 150, townAt: 0.85, night: 0.15,
    sky: ['#27436b', '#4a7a8c', '#a8c8b8', '#f2dfae'], sun: '#ffedb8', sunX: 0.62, sunY: 0.3,
    far: '#3c5f73', mid: '#2c5f4f', near: '#1e5c3d',
    fields: ['#3f8f5f', '#5aa86e', '#8fbf6a', '#2f7a4e', '#6fae62', '#c9bd6e', '#478f5a'],
    water: '#8fd8d8', tree: '#123f2a', house: '#f2e8d5', roof: '#7a4a3a', ring: '#7dff9a',
  },
  {
    id: 'coast', name: 'Lantern Coast', short: 'LANTERN COAST', seed: 4404,
    blurb: 'Harbour town at dusk, lanterns lit, sea breeze on final.',
    unlockLevel: 3, windKt: 14, gust: 0.7, birdFlocks: 3, cloudBase: 310,
    hillAmp: 22, riverAmp: 120, townAt: 0.45, night: 0.45,
    sky: ['#1b2358', '#5b3a8c', '#e86a92', '#ffb37d'], sun: '#ffd9a0', sunX: 0.82, sunY: 0.42,
    far: '#4a447e', mid: '#35506e', near: '#2a6b58',
    fields: ['#4f9e6e', '#77b877', '#d9b45c', '#3f8f63', '#93c97c', '#c9a45c', '#5cab72'],
    water: '#ffb37d', tree: '#1d4c36', house: '#ffe8c8', roof: '#b34a5e', ring: '#ff9fd0',
  },
  {
    id: 'aurora', name: 'Aurora Night', short: 'AURORA NIGHT', seed: 5505,
    blurb: 'Aurora ribbons over snowfields; land by lantern light.',
    unlockLevel: 4, windKt: 9, gust: 0.5, birdFlocks: 1, cloudBase: 380,
    hillAmp: 38, riverAmp: 190, townAt: 0.68, night: 1,
    sky: ['#050a2e', '#10245e', '#1d4e6e', '#2a7a7a'], sun: '#e8f4ff', sunX: 0.22, sunY: 0.2,
    far: '#26356e', mid: '#1d4460', near: '#1a4c4c',
    fields: ['#cfe4f2', '#a8cbe0', '#e8f2f8', '#93b8d0', '#d9eaf4', '#b5d2e4', '#c2dcee'],
    water: '#5ee7ff', tree: '#0f352e', house: '#ffe2ae', roof: '#5e3a5e', ring: '#8affd1',
  },
];

/* River centreline x at distance z (a lazy sine meander). */
AR.riverX = function (course, z) {
  return Math.sin(z * 0.00042 + course.seed * 0.01) * course.riverAmp
       + Math.sin(z * 0.00113 + 1.7) * course.riverAmp * 0.35;
};

/* Valley-floor height: gentle swells, flattened near both runways. */
AR.groundHeight = function (course, x, z) {
  const edge = AR.clamp(Math.abs(x) / 900, 0, 1);
  let h = Math.sin(z * 0.0009 + course.seed) * course.hillAmp * 0.5
        + Math.sin(z * 0.0027 + x * 0.004) * course.hillAmp * 0.3
        + edge * edge * 160;
  const ss = function (t) { t = AR.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const flatStart = ss(z / 900);
  const flatEnd = ss((AR.COURSE_LENGTH - z) / 900);
  return Math.max(0, h) * Math.min(flatStart, flatEnd) * (1 - edge * 0.4) + edge * edge * 120 * Math.min(flatStart, flatEnd);
};

/* Build the 12 rings + 8 stars for a course. Deterministic per seed.
   Rings arc left/right and climb/dive so the pilot must work the stick;
   the last ring lines up the final approach to the lantern runway. */
AR.buildCourseLayout = function (course) {
  const rng = AR.makeRng(course.seed * 7919 + 13);
  const rings = [];
  for (let i = 0; i < AR.RING_COUNT; i++) {
    const t = i / (AR.RING_COUNT - 1);
    const z = 1500 + t * 9000 + AR.range(rng, -160, 160);
    const swing = Math.sin(i * 1.35 + course.seed) * (300 - t * 190);
    const x = i === AR.RING_COUNT - 1 ? AR.range(rng, -40, 40) : swing + AR.range(rng, -90, 90);
    const y = i === AR.RING_COUNT - 1 ? 95
      : AR.clamp(150 + Math.sin(i * 0.9 + 0.6) * 95 + AR.range(rng, -35, 45), 70, 330);
    rings.push({ n: i + 1, x: x, y: y, z: z, r: 46 - Math.min(10, i), state: 'todo' });
  }
  rings.sort(function (a, b) { return a.z - b.z; });
  rings.forEach(function (r, i) { r.n = i + 1; });
  const stars = [];
  for (let i = 0; i < AR.STAR_COUNT; i++) {
    const near = rings[Math.min(AR.RING_COUNT - 1, 1 + i + (i > 4 ? 2 : 0))];
    stars.push({
      n: i + 1,
      x: near.x + AR.range(rng, -190, 190),
      y: AR.clamp(near.y + AR.range(rng, -60, 110), 55, 380),
      z: near.z + AR.range(rng, -420, 420),
      taken: false,
    });
  }
  const birds = [];
  for (let f = 0; f < course.birdFlocks; f++) {
    birds.push({
      x: AR.range(rng, -320, 320), y: AR.range(rng, 130, 260),
      z: 2600 + f * 2400 + AR.range(rng, -500, 500),
      vx: AR.range(rng, 6, 13) * (rng() < 0.5 ? -1 : 1), hit: false, phase: rng() * 9,
    });
  }
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    clouds.push({
      x: AR.range(rng, -650, 650), y: course.cloudBase + AR.range(rng, -55, 130),
      z: 700 + i * 470 + AR.range(rng, -200, 200), s: AR.range(rng, 90, 230),
    });
  }
  return { rings: rings, stars: stars, birds: birds, clouds: clouds };
};

AR.courseById = function (id) {
  for (const c of AR.COURSES) if (c.id === id) return c;
  return AR.COURSES[0];
};
