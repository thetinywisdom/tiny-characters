// The town's sounds (the owner: "our game lacks liveliness"; chose B, natural, from the sound board,
// Nov 2026): what is heard where, from what the town is doing. Each frame `update` looks at the town
// and plays what has just happened near you (tinySound places it: louder near, left or right):
//   traffic   a car or the train going by (once each as it passes), a horn from a car held up a
//             while, the bus's doors and chime at its stop, the level crossing's bell while the gates
//             are down, the crossing's bird chirps while the walkers' light is green, your engine
//   people    your footsteps, a line someone says, a cyclist's bell passing you, a shop's chime
//             when you walk up to its door, a visitor's bell and claps at the shrine
//   life      birds by day (more in the morning), pigeons cooing and their flutter when they fly
//             up, crows in the evening, dogs barking when they meet, cicadas on summer days,
//             crickets on summer and autumn nights, the school chime at 8:30 and 15:30
//   weather   rain (not snow: snow is quiet), thunder after the lightning
//
//   makeTownSound({ town, traffic }) -> { sound, update(dt, t, s) }
//   s: { you, ride, view, people, life, hour, season, weather }

import { makeSound } from '../src/tinySound.js';
import { lightningAt } from '../src/tinyTown.js';

const SHOPS = ['shop', 'mixedUse', 'kissaten', 'pharmacy', 'sushi', 'florist', 'fishmonger', 'udonSoba', 'familyRestaurant', 'takoyaki',
  'laundromat', 'karaoke', 'bank', 'postOffice', 'clinic', 'kiosk', 'alleyStall'];

export function makeTownSound({ town, traffic }) {
  const sound = makeSound();
  const heard = new WeakMap();                           // per vehicle / person: when it was last heard, and how
  const memo = (o) => { let m = heard.get(o); if (!m) { m = {}; heard.set(o, m); } return m; };
  let stepT = 0, bellT = 0, bellAlt = false, chirpT = 0, birdT = 0, cricketT = 0, crowT = 0, pigeonT = 0, shrineT = 8, lastHour = null, lastStrike = -1, atDoor = null;
  const school = town.buildings.find((b) => b.type === 'school'), hall = town.buildings.find((b) => b.type === 'shrineHall');
  const near = (a, x, y, r) => Math.abs(a.x - x) < r && Math.abs(a.y - y) < r * 0.7;

  function update(dt, t, s) {
    const { you, ride, view, people, life, hour, season, weather } = s;
    const range = Math.max(160, view.w * 0.75);
    sound.listener(you.x, you.y, range);
    if (!sound.running) return;
    const day = hour >= 5.5 && hour < 18.5, night = hour >= 19 || hour < 4.5;
    const raining = (weather === 'rain' || weather === 'storm') && season !== 'winter';

    // --- the weather and the held sounds --------------------------------------------------------
    sound.bed('rain', raining ? (weather === 'storm' ? 1 : 0.75) : 0);
    sound.bed('cicadas', season === 'summer' && hour >= 8.5 && hour < 17.5 && !raining ? 0.8 : 0);
    const driving = ride && (ride.kind === 'car' || ride.kind === 'scooter');
    sound.bed('engine', driving ? 0.5 + Math.min(0.5, Math.abs(ride.v.speed ?? 0) / 60) : 0, { speed: driving ? Math.min(1, Math.abs(ride.v.speed ?? 0) / 50) : 0 });
    if (weather === 'storm' && season !== 'winter') {
      const { f, n } = lightningAt(t);
      if (f > 0 && n !== lastStrike) { lastStrike = n; sound.play('thunder', { k: 0.8, delay: 0.6 + Math.random() * 1.2, pan: Math.random() - 0.5 }); }
    }

    // --- traffic ---------------------------------------------------------------------------------
    for (const v of traffic.vehicles) {
      if (v.you) continue;
      const m = memo(v), dx = v.x - you.x, ady = Math.abs(v.y - you.y);
      if (v.type === 'train') {
        // the train: as it comes within reach, heading your way
        const dir = v.dir ?? Math.sign((v.x - (m.x ?? v.x)) || 1); m.x = v.x;
        if (!m.on && Math.abs(dx) < range * 1.2 && dx * dir < 0 && ady < range * 0.9 && (v.speed ?? 1) > 2) {
          m.on = true; const k = Math.max(0.2, 1 - ady / (range * 0.9));
          sound.play('train', { k, dur: 5.5, from: dir > 0 ? -0.9 : 0.9, to: dir > 0 ? 0.9 : -0.9 });
        }
        if (Math.abs(dx) > range * 1.6) m.on = false;
        continue;
      }
      // a car going by: once, as it comes near (heard most as it passes), not while it stands
      const moving = (v.speed ?? 0) > 6;
      const mvx = v.x - (m.x ?? v.x), mvy = v.y - (m.y ?? v.y); m.x = v.x; m.y = v.y;
      const coming = dx * mvx < 0 || (Math.abs(mvy) > Math.abs(mvx) && (v.y - you.y) * mvy < 0);
      if (moving && !m.passed && Math.hypot(dx, (v.y - you.y) * 1.3) < 70 && coming) {
        m.passed = true;
        const across = Math.abs(mvx) >= Math.abs(mvy), from = across ? (mvx > 0 ? -0.8 : 0.8) : dx / range, to = across ? -from : dx / range;
        sound.play('car', { k: Math.max(0.15, 1 - ady / 70) * (v.type === 'scooter' || v.type === 'moped' ? 0.55 : 1), from, to, wet: raining, big: ['bus', 'fireEngine', 'rubbishTruck', 'parcelTruck'].includes(v.type) });
      }
      if (m.passed && Math.hypot(dx, v.y - you.y) > 120) m.passed = false;
      // a horn: held up a good while (once in a while)
      if ((v.held ?? 0) > 5 && t > (m.horn ?? 0) && Math.random() < dt * 0.15) { m.horn = t + 25; sound.at('horn', v.x, v.y); }
      // the bus: doors and chime as it stops
      if (v.type === 'bus') { if ((v.wait ?? 0) > 0 && !m.stopped) { m.stopped = true; sound.at('busChime', v.x, v.y); } else if (!(v.wait > 0)) m.stopped = false; }
    }
    // the level crossing: its bell while the gates near you are down
    const gate = town.props.find((p) => p.type === 'crossingGate' && p.down && near(p, you.x, you.y, range));
    if (gate && (bellT -= dt) <= 0) { bellT = 0.42; bellAlt = !bellAlt; sound.at('levelCrossing', gate.x, gate.y, { alt: bellAlt, k: 0.8 }); }
    // the crossing's chirps: the walkers' light green at the junction you stand by
    if ((chirpT -= dt) <= 0) {
      chirpT = 1.2;
      const jn = town.junctions.find((j) => near({ x: j.box.x + j.box.w / 2, y: j.box.y + j.box.h / 2 }, you.x, you.y, 70));
      if (jn && traffic.lightAt(jn, 'h', t) === 'red') sound.at('crossing', jn.box.x + jn.box.w / 2, jn.box.y + jn.box.h / 2, { k: 0.6 });
    }

    // --- people ----------------------------------------------------------------------------------
    // your steps (not riding; softer on grass and in snow)
    if (!ride && you.walking && (stepT -= dt) <= 0) {
      stepT = 0.32;
      const soft = season === 'winter' ? 0.5 : town.roadAt(you.x, you.y) ? 1 : 0.8;
      sound.play('step', { k: 0.5, soft, f: season === 'winter' ? 600 : 900, pan: Math.random() * 0.2 - 0.1 });
    }
    for (const p of people) {
      if (p.away) continue;
      const m = memo(p);
      // a line said (a bubble with words): a little babble, as long as the line
      if (p.say && p.say.start !== m.said) {
        m.said = p.say.start;
        const words = p.say.text.split(/\s+/).length;
        if (!p.cat && !p.dog && !p.monster) sound.at('talk', p.x, p.y, { n: Math.min(14, 3 + words * 2), kid: !!p.kid, low: p.hair === '#c8c8c8' || p.hair === '#e8e8e8', k: 0.9 });
      }
      // a cyclist passing you rings now and then
      if (p !== you && p.pose?.kind === 'ride' && Math.hypot(p.x - you.x, p.y - you.y) < 30 && t > (m.bell ?? 0)) { m.bell = t + 15; if (Math.random() < 0.5) sound.at('bicycle', p.x, p.y); }
      // dogs meeting
      if (p.dog && p.greet && !m.greeted) { m.greeted = true; sound.at('dog', p.x, p.y); } else if (p.dog && !p.greet) m.greeted = false;
    }
    // a shop's chime as you walk up to its door
    const door = town.buildings.find((b) => SHOPS.includes(b.type) && Math.abs(you.x - b.x) < 7 && you.y > b.y - 1 && you.y < b.y + 9);
    if (door && door !== atDoor && !ride) sound.at('shopChime', door.x, door.y, { k: 0.8 });
    atDoor = door ?? null;
    // the shrine: now and then a visitor rings the bell and claps
    if (hall && day && (shrineT -= dt) <= 0) { shrineT = 18 + Math.random() * 20; sound.at('shrineBell', hall.x, hall.y, { k: 0.8 }); }
    // the school chime: 8:30 and 15:30 (heard across town, softly)
    if (school && lastHour !== null) for (const at of [8.5, 15.5]) if (lastHour < at && hour >= at) sound.at('schoolChime', school.x, school.y - 20, { min: 0.25 });
    lastHour = hour;

    // --- small life ------------------------------------------------------------------------------
    if (!raining && day && (birdT -= dt) <= 0) {
      birdT = (hour < 9 ? 0.8 : 2.2) * (0.5 + Math.random());
      sound.play('birds', { k: 0.35 + Math.random() * 0.4, pan: Math.random() * 1.6 - 0.8 });
    }
    if ((season === 'summer' || season === 'autumn') && night && !raining && (cricketT -= dt) <= 0) {
      cricketT = 0.35 + Math.random() * 0.6;
      sound.play('cricket', { k: 0.25 + Math.random() * 0.4, pan: Math.random() * 1.6 - 0.8 });
    }
    const birds = (life?.sprites ?? []).filter((b) => b.bird);
    for (const b of birds) { const m = memo(b); if (b.flying && !m.up) { m.up = true; if (near(b, you.x, you.y, range)) sound.at('flutter', b.x, b.y, { k: 0.8 }); } else if (!b.flying) m.up = false; }
    if ((pigeonT -= dt) <= 0) { pigeonT = 3 + Math.random() * 4; const b = birds.find((q) => !q.flying && near(q, you.x, you.y, range * 0.7)); if (b) sound.at('pigeons', b.x, b.y, { k: 0.7 }); }
    if (hour >= 16 && hour < 19.5 && (crowT -= dt) <= 0) {
      crowT = 6 + Math.random() * 8;
      const c = (life?.above ?? []).find((q) => q.draw?.name === 'drawCrow' && near(q, you.x, you.y, range));
      if (c) sound.at('crows', c.x, c.y, { k: 0.8 });
    }
  }

  return { sound, update };
}
