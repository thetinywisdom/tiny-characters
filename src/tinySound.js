// Tiny Sound: the town's sounds (the owner chose B, natural, from the sound board, Nov 2026), made
// in the browser from tones and noise (no recordings, no files), placed where things happen: louder
// near the listener, to the left or right.
//
//   makeSound()                      -> sound: { start(), muted, volume, listener(x, y, range),
//                                        at(name, x, y, opts), play(name, opts), bed(name, level), stop() }
//   SOUNDS                           the names: crossing, levelCrossing, train, car, horn, bicycle, step,
//                                    talk, shopChime, busChime, schoolChime, shrineBell, birds, pigeons,
//                                    flutter, crows, dog, cricket, thunder (and the beds: rain, cicadas, engine)
//
// start() must be called from a tap or a key press (browsers only play sound after one). at() plays a
// sound at a place in the town (heard within `range` of the listener; pan from the side it is on);
// play() plays it with { pan, k } as given. bed(name, level) eases a held sound (rain, cicadas, your
// engine) to a level 0..1 (call it every frame; 0 to fade it out). Plain ES module, no dependencies.

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const SOUNDS = ['crossing', 'levelCrossing', 'train', 'car', 'horn', 'bicycle', 'step', 'talk', 'shopChime', 'busChime',
  'schoolChime', 'shrineBell', 'birds', 'pigeons', 'flutter', 'crows', 'dog', 'cricket', 'thunder'];

export function makeSound() {
  let ctx = null, master = null, bus = null, smooth = null, rainBuf = null;
  let muted = false, volume = 0.6, lx = 0, ly = 0, range = 200;
  const LOUD = 3;                                         // make-up gain (a compressor keeps the peaks in hand)
  const beds = {};
  let cur = { pan: 0, k: 1 };                             // where the sound being made goes (set by at / play)

  function start() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      master = ctx.createGain(); master.gain.value = muted ? 0 : volume * LOUD;
      master.connect(comp); comp.connect(ctx.destination);
      bus = master;
      const n = ctx.sampleRate * 2;
      smooth = ctx.createBuffer(1, n, ctx.sampleRate);
      const s = smooth.getChannelData(0);
      for (let i = 0; i < n; i++) s[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  const ready = () => ctx && ctx.state === 'running' && !muted;
  const out = (pan = cur.pan) => {
    const p = ctx.createStereoPanner(), g = ctx.createGain();
    p.pan.value = clamp(pan, -1, 1); g.gain.value = cur.k; p.connect(g); g.connect(bus); return p;
  };
  function tone(type, f, t, dur, peak, { a = 0.005, to = null, dest = null, pan, vib = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = f * 0.03; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.1); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    o.connect(g); g.connect(dest ?? out(pan)); o.start(t); o.stop(t + a + dur + 0.05);
  }
  function noise(t, dur, peak, { type = 'bandpass', f = 1000, q = 1, a = 0.005, pan, dest = null } = {}) {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = smooth; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    s.connect(fl); fl.connect(g); g.connect(dest ?? out(pan)); s.start(t, Math.random()); s.stop(t + a + dur + 0.05);
  }
  function swell(node, t, dur, peak) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    node.connect(g); return g;
  }
  const panSweep = (t, dur, from, to) => { const p = ctx.createStereoPanner(), g = ctx.createGain(); p.pan.setValueAtTime(clamp(from, -1, 1), t); p.pan.linearRampToValueAtTime(clamp(to, -1, 1), t + dur); g.gain.value = cur.k; p.connect(g); g.connect(bus); return p; };
  const bell = (f, t, peak, dec, partials = [1, 2.76, 5.4, 8.9]) => partials.forEach((m, i) => tone('sine', f * m, t, dec / (1 + i * 0.7), peak / (1 + i * 1.4), { a: 0.002 }));

  // the sounds (as on the sound board, style B): each (t, o) schedules itself at time t
  const S = {
    crossing(t) { for (let i = 0; i < 2; i++) { const at = t + i * 0.55; tone('sine', 2500, at, 0.08, 0.12, { to: 3500, vib: 30 }); tone('sine', 2400, at + 0.13, 0.09, 0.1, { to: 3300, vib: 30 }); } },
    levelCrossing(t, o) { bell(o.alt ? 790 : 830, t, 0.16, 0.5); },
    train(t, o) {
      const dur = o.dur ?? 5, p = panSweep(t, dur, o.from ?? -0.9, o.to ?? 0.9);
      const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter();
      s.buffer = smooth; s.loop = true; fl.type = 'lowpass'; fl.frequency.value = 650;
      s.connect(fl); swell(fl, t, dur, 0.35).connect(p); s.start(t); s.stop(t + dur + 0.1);
      for (let i = 0; i < Math.floor(dur * 1.8); i++) {
        const at = t + 0.5 + i * 0.45, v = Math.sin(((i + 0.5) / (dur * 1.8)) * Math.PI) * 0.9 + 0.1;
        for (const d of [0, 0.11]) noise(at + d, 0.06, 0.25 * v, { f: 1400, q: 2, dest: p });
      }
    },
    car(t, o) {
      const dur = o.dur ?? 2.6, p = panSweep(t, dur, o.from ?? -0.9, o.to ?? 0.9), big = o.big ? 0.7 : 1;
      const e = ctx.createOscillator(), fl = ctx.createBiquadFilter();
      e.type = 'sawtooth'; e.frequency.setValueAtTime(70 * big, t); e.frequency.exponentialRampToValueAtTime(52 * big, t + dur);
      fl.type = 'lowpass'; fl.frequency.value = 260;
      e.connect(fl); swell(fl, t, dur, 0.18).connect(p); e.start(t); e.stop(t + dur + 0.1);
      const s = ctx.createBufferSource(), f2 = ctx.createBiquadFilter();
      s.buffer = smooth; s.loop = true; f2.type = 'bandpass'; f2.frequency.value = o.wet ? 2200 : 500; f2.Q.value = 0.7;
      s.connect(f2); swell(f2, t, dur, o.wet ? 0.2 : 0.15).connect(p); s.start(t, Math.random()); s.stop(t + dur + 0.1);
    },
    horn(t) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1400; fl.connect(out()); tone('sawtooth', 350, t, 0.38, 0.09, { dest: fl, a: 0.02 }); tone('sawtooth', 440, t, 0.38, 0.08, { dest: fl, a: 0.02 }); },
    bicycle(t) { for (const d of [0, 0.16]) bell(3100, t + d, 0.1, 0.7, [1, 1.52, 2.1]); },
    step(t, o) { noise(t, 0.05, 0.3 * (o.soft ?? 1), { type: 'lowpass', f: o.f ?? 900 }); },
    talk(t, o) {
      let at = t; const n = o.n ?? 8, lo = o.kid ? 260 : o.low ? 150 : 190, hi = lo * 1.55;
      for (let i = 0; i < n; i++) {
        const f = rnd(lo, hi), d = rnd(0.05, 0.09), fl = ctx.createBiquadFilter();
        fl.type = 'bandpass'; fl.frequency.value = rnd(700, 1300); fl.Q.value = 2; fl.connect(out());
        tone('triangle', f, at, d, 0.5, { dest: fl, a: 0.01 });
        at += d + (i % 3 === 2 ? 0.12 : 0.03);
      }
    },
    shopChime(t) { [784, 659, 523, 659].forEach((f, i) => bell(f, t + i * 0.22, 0.12, 0.9, [1, 2, 3.01])); },
    busChime(t) { noise(t, 0.6, 0.14, { type: 'highpass', f: 2200 }); bell(1047, t + 0.7, 0.1, 0.6); bell(784, t + 0.9, 0.1, 0.9); },
    schoolChime(t) { [330, 262, 294, 196, 196, 294, 330, 262].forEach((f, i) => bell(f * 2, t + i * 0.42 + (i >= 4 ? 0.3 : 0), 0.12, 1.4, [1, 2.4, 3.9])); },
    shrineBell(t) { for (let i = 0; i < 5; i++) bell(1200, t + i * 0.08, 0.05, 0.4, [1, 1.7, 2.9]); for (const d of [1.1, 1.45]) noise(t + d, 0.05, 0.4, { f: 1200, q: 1.2 }); },
    birds(t) { const f = rnd(2200, 3400); for (let j = 0; j < 3; j++) tone('sine', f, t + j * 0.1, 0.07, 0.06, { to: f * rnd(0.8, 1.35), vib: 40 }); },
    pigeons(t) { tone('sine', 420, t, 0.22, 0.12, { to: 340, vib: 18 }); tone('sine', 380, t + 0.26, 0.3, 0.1, { to: 300, vib: 18 }); },
    flutter(t) { for (let i = 0; i < 10; i++) noise(t + i * 0.045, 0.035, 0.12, { f: 700, q: 0.8 }); },
    crows(t) {
      for (const d of [0, 0.45]) {
        const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 1300; fl.Q.value = 3; fl.connect(out());
        tone('sawtooth', 520, t + d, 0.3, 0.3, { to: 430, dest: fl, a: 0.02 }); noise(t + d, 0.28, 0.05, { f: 1500, q: 2 });
      }
    },
    dog(t) { for (const d of [0, 0.22]) { tone('sawtooth', 260, t + d, 0.1, 0.12, { to: 170 }); noise(t + d, 0.1, 0.18, { f: 900, q: 2 }); } },
    cricket(t) { for (let j = 0; j < 3; j++) tone('sine', 4600, t + j * 0.05, 0.03, 0.04); },
    thunder(t) { noise(t, 3, 0.3, { type: 'lowpass', f: 160, a: 0.3 }); },
  };

  // held sounds: rain (thousands of soft taps over a deep wash, rendered once), cicadas, your engine
  function rainBuffer() {
    if (rainBuf) return rainBuf;
    const sr = ctx.sampleRate, n = sr * 4, buf = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, l1 = 0, l2 = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
        l1 += (pink - l1) * 0.18; l2 += (l1 - l2) * 0.18; d[i] = l2 * 0.22;
      }
      for (let k = 0; k < 380 * 4; k++) {                 // the taps: no pitch (pitched drops gurgled)
        const at = Math.floor(Math.random() * n), amp = 0.05 * Math.pow(Math.random(), 2.5), len = Math.floor(sr * (0.0015 + Math.random() * 0.0025));
        let last = 0;
        for (let i = 0; i < len && at + i < n; i++) { const v = Math.random() * 2 - 1; d[at + i] += (v - last * 0.85) * amp * Math.exp(-i / (len * 0.35)); last = v; }
      }
    }
    return (rainBuf = buf);
  }
  function makeBed(name) {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(bus);
    if (name === 'rain') { const s = ctx.createBufferSource(); s.buffer = rainBuffer(); s.loop = true; s.connect(g); s.start(); return { g, peak: 0.45 }; }
    if (name === 'cicadas') {
      const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), am = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), sl = ctx.createOscillator(), sd = ctx.createGain();
      s.buffer = smooth; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 4600; fl.Q.value = 5;
      lfo.frequency.value = 85; depth.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(depth); depth.connect(am.gain);
      sl.frequency.value = 0.12; sd.gain.value = 0.35; sl.connect(sd); sd.connect(am.gain);     // the min-min rising and falling
      s.connect(fl); fl.connect(am); am.connect(g); s.start(); lfo.start(); sl.start(); return { g, peak: 0.3 };
    }
    if (name === 'engine') {                               // your car or scooter: pitch with speed
      const e = ctx.createOscillator(), fl = ctx.createBiquadFilter();
      e.type = 'sawtooth'; e.frequency.value = 50; fl.type = 'lowpass'; fl.frequency.value = 300;
      e.connect(fl); fl.connect(g); e.start(); return { g, peak: 0.16, osc: e };
    }
    return null;
  }

  return {
    start,
    get running() { return !!ctx && ctx.state === 'running'; },
    get muted() { return muted; },
    set muted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : volume * LOUD, ctx.currentTime, 0.05); },
    get volume() { return volume; },
    set volume(v) { volume = v; if (master && !muted) master.gain.setTargetAtTime(v * LOUD, ctx.currentTime, 0.05); },
    /** Where you hear from, and how far (px) sounds carry. */
    listener(x, y, r = range) { lx = x; ly = y; range = r; },
    /** How loud and where a place is heard: { k (0..1), pan } (k 0: out of hearing). */
    hear(x, y) { const dx = x - lx, dy = (y - ly) * 1.3, d = Math.hypot(dx, dy); return { k: Math.pow(clamp(1 - d / range, 0, 1), 1.4), pan: clamp(dx / (range * 0.55), -0.9, 0.9) }; },
    /** A sound at a place in the town (o.min: heard at least this loud, e.g. the school chime across town). */
    at(name, x, y, o = {}) {
      if (!ready() || !S[name]) return;
      const h = this.hear(x, y), k = Math.max(h.k, o.min ?? 0) * (o.k ?? 1);
      if (k < 0.03) return;
      cur = { pan: h.pan, k }; try { S[name](ctx.currentTime + (o.delay ?? 0.02), o); } finally { cur = { pan: 0, k: 1 }; }
    },
    /** A sound as given: { pan, k }. */
    play(name, o = {}) {
      if (!ready() || !S[name]) return;
      cur = { pan: o.pan ?? 0, k: o.k ?? 1 }; try { S[name](ctx.currentTime + (o.delay ?? 0.02), o); } finally { cur = { pan: 0, k: 1 }; }
    },
    /** Ease a held sound (rain, cicadas, engine) to a level 0..1; for the engine, o.speed (0..1) sets its pitch. */
    bed(name, level, o = {}) {
      if (!ctx) return;
      if (!beds[name]) { if (level <= 0) return; beds[name] = makeBed(name); if (!beds[name]) return; }
      const b = beds[name];
      b.g.gain.setTargetAtTime(level * b.peak, ctx.currentTime, 0.4);
      if (b.osc && o.speed !== undefined) b.osc.frequency.setTargetAtTime(45 + o.speed * 70, ctx.currentTime, 0.15);
    },
    stop() { for (const b of Object.values(beds)) b?.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
  };
}
