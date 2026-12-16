// Open World sound. Every note and every sound effect is made here in the browser with Web Audio:
// nothing to download, nothing on the server. Music changes with where you are (land, shallow sea, deep sea,
// each part of the Caverns, Null Isle); the films get their own music; effects follow what happens in the game.
const LS = "ow_audio_v1";
const DEFAULTS = { music: 0.6, sfx: 0.6, muted: false };
// Everything plays 3× louder than it used to; the volume sliders still turn it down.
const LOUDER = 3;
let ac = null, master, comp, musicBus, sfxBus, sfxBusReal, musicRev, sfxRev, noiseBuf;
const settings = (() => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(LS) || "{}") }; } catch { return { ...DEFAULTS }; } })();

export function getSettings() { return { ...settings }; }
export function setSettings(p) { Object.assign(settings, p); try { localStorage.setItem(LS, JSON.stringify(settings)); } catch {} applyVolumes(); }
function applyVolumes() {
  if (!ac) return; const t = ac.currentTime;
  master.gain.setTargetAtTime(settings.muted ? 0 : 1, t, 0.05);
  musicBus.gain.setTargetAtTime(settings.music * 0.8 * LOUDER, t, 0.1);
  sfxBusReal.gain.setTargetAtTime(settings.sfx * 0.45 * LOUDER, t, 0.05); // effects sit under the music, not on top of it
}
// Browsers only allow sound after the player has clicked or pressed a key.
export function unlock() {
  if (!ac) init();
  if (ac && ac.state === "suspended") ac.resume().catch(() => {});
}
function impulse(seconds, decay) {
  const len = Math.floor(ac.sampleRate * seconds), buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  return buf;
}
function init() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
  try { ac = new AC(); } catch { ac = null; return; }
  graph();
  applyVolumes();
  setInterval(tick, 25);
}
function graph() {
  comp = ac.createDynamicsCompressor(); comp.threshold.value = -4; comp.knee.value = 3; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.15; comp.connect(ac.destination);
  master = ac.createGain(); master.connect(comp);
  musicBus = ac.createGain(); musicBus.connect(master);
  sfxBus = sfxBusReal = ac.createGain(); sfxBus.connect(master);
  musicRev = ac.createConvolver(); musicRev.buffer = impulse(2.8, 2.4); musicRev.connect(musicBus);
  sfxRev = ac.createConvolver(); sfxRev.buffer = impulse(1.8, 2.6); sfxRev.connect(sfxBus);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
}

// ---------------------------------------------------------------- building blocks
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const PAN = (m) => Math.max(-0.6, Math.min(0.6, (m - 64) / 30)); // low notes a bit left, high notes a bit right, like a piano
function send(node, bus, rev) {
  node.connect(bus);
  if (rev > 0) { const g = ac.createGain(); g.gain.value = rev; node.connect(g); g.connect(bus === sfxBus ? sfxRev : musicRev); }
}
// One note: oscillators -> amp envelope -> optional filter -> optional pan -> bus (+ reverb).
function voice(o) {
  const { t, f, dur = 0.3, waves = [["sine", 1, 0, 1]], peak = 0.3, a = 0.005, dec = 0.2, sus = 0.5, rel = 0.25, cut = 0, q = 0.7, cutEnv = 0, ftype = "lowpass",
    bus = musicBus, rev = 0.2, glide = 0, pan = 0, vib = 0, vibRate = 5, from = 0, slide = 0.09, det: detAll = 0 } = o;
  const g = ac.createGain(), end = t + dur + rel * 1.5;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setTargetAtTime(Math.max(0.0001, peak * sus), t + a, Math.max(0.005, dec / 3));
  g.gain.setTargetAtTime(0.0001, t + dur, Math.max(0.01, rel / 4));
  let node = g;
  if (cut) { const fl = ac.createBiquadFilter(); fl.type = ftype; fl.Q.value = q; fl.frequency.setValueAtTime(Math.min(18000, cut + cutEnv), t); if (cutEnv) fl.frequency.setTargetAtTime(cut, t + a, Math.max(0.01, dec / 2)); g.connect(fl); node = fl; }
  if (pan) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(p); node = p; }
  send(node, bus, rev);
  let lfo = null;
  if (vib) { lfo = ac.createOscillator(); lfo.frequency.value = vibRate; const lg = ac.createGain(); lg.gain.value = vib; lfo.connect(lg); lfo._g = lg; lfo.start(t); lfo.stop(end); }
  for (const [w, mul, det, lvl] of waves) {
    const os = ac.createOscillator(); os.type = w; os.frequency.setValueAtTime(f * mul, t); if (det || detAll) os.detune.value = det + detAll;
    if (from) { os.frequency.setValueAtTime(from * mul, t); os.frequency.exponentialRampToValueAtTime(f * mul, t + slide); } // slide in from the last note
    if (glide) os.frequency.exponentialRampToValueAtTime(Math.max(20, glide * mul), t + Math.max(0.02, dur * 0.9));
    if (lfo) lfo._g.connect(os.detune);
    let src = os; if (lvl !== 1) { const lg = ac.createGain(); lg.gain.value = lvl; os.connect(lg); src = lg; }
    src.connect(g); os.start(t); os.stop(end);
  }
}
function noiseHit(o) {
  const { t, dur = 0.2, peak = 0.3, cut = 2000, ftype = "bandpass", q = 1, sweepTo = 0, bus = sfxBus, rev = 0.1, a = 0.002, pan = 0 } = o;
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ac.createBiquadFilter(); f.type = ftype; f.frequency.setValueAtTime(cut, t); if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur); f.Q.value = q;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); let node = g;
  if (pan) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
  send(node, bus, rev); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
// ---- drums
function kick(t, bus, v = 1, low = 42, len = 0.45) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(low, t + 0.11); g.gain.setValueAtTime(v * 0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); send(g, bus, 0); o.start(t); o.stop(t + len + 0.05); }
function snare(t, bus, v = 1) { noiseHit({ t, dur: 0.2, peak: 0.32 * v, cut: 1900, q: 0.7, bus, rev: 0.25 }); voice({ t, f: 185, dur: 0.04, waves: [["triangle", 1, 0, 1]], peak: 0.22 * v, dec: 0.05, sus: 0.01, rel: 0.06, bus, rev: 0 }); }
function clap(t, bus, v = 1) { for (let i = 0; i < 3; i++) noiseHit({ t: t + i * 0.011, dur: i === 2 ? 0.2 : 0.03, peak: 0.28 * v, cut: 1300, q: 1.2, bus, rev: 0.3 }); }
function hat(t, bus, v = 1, open = false) { noiseHit({ t, dur: open ? 0.28 : 0.045, peak: 0.1 * v, cut: 8500, ftype: "highpass", q: 0.6, bus, rev: 0.05 }); }
function tom(t, bus, v = 1, f = 110) { voice({ t, f, glide: f * 0.6, dur: 0.25, waves: [["sine", 1, 0, 1]], peak: 0.5 * v, a: 0.002, dec: 0.3, sus: 0.1, rel: 0.3, bus, rev: 0.25 }); noiseHit({ t, dur: 0.08, peak: 0.08 * v, cut: 900, bus, rev: 0.1 }); }
function taiko(t, bus, v = 1) { voice({ t, f: 80, glide: 50, dur: 0.5, waves: [["sine", 1, 0, 1]], peak: 0.75 * v, a: 0.002, dec: 0.5, sus: 0.1, rel: 0.5, bus, rev: 0.35 }); noiseHit({ t, dur: 0.12, peak: 0.18 * v, cut: 600, q: 0.6, bus, rev: 0.3 }); }
function shaker(t, bus, v = 1) { noiseHit({ t, dur: 0.06, peak: 0.06 * v, cut: 6000, q: 1.5, bus, rev: 0.05, a: 0.02 }); }
function crash(t, bus, v = 1) { noiseHit({ t, dur: 1.8, peak: 0.16 * v, cut: 6000, ftype: "highpass", q: 0.4, bus, rev: 0.4 }); }
function swell(t, bus, v = 1, len = 1.2) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 3000; const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15 * v, t + len); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.08); s.connect(f); f.connect(g); send(g, bus, 0.3); s.start(t); s.stop(t + len + 0.1); }
// ---- instruments
const I = {
  keys: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sine", 1, 0, 1], ["sine", 2, 3, 0.22], ["triangle", 1, -4, 0.25]], peak: 0.13 * v, a: 0.006, dec: 0.6, sus: 0.45, rel: 0.6, bus, rev: 0.35, vib: 4, vibRate: 4.5 }),
  bell: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sine", 1, 0, 1], ["sine", 3.01, 0, 0.3], ["sine", 4.2, 0, 0.12]], peak: 0.1 * v, a: 0.002, dec: 0.9, sus: 0.15, rel: 1.2, bus, rev: 0.5 }),
  pluck: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: Math.min(d, 0.3), waves: [["triangle", 1, 0, 1], ["sawtooth", 1, 5, 0.25]], peak: 0.16 * v, a: 0.002, dec: 0.25, sus: 0.08, rel: 0.35, cut: 900, cutEnv: 2600, bus, rev: 0.3 }),
  marimba: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: 0.12, waves: [["sine", 1, 0, 1], ["sine", 4, 0, 0.2]], peak: 0.17 * v, a: 0.001, dec: 0.15, sus: 0.02, rel: 0.2, bus, rev: 0.25 }),
  accordion: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: d, waves: [["square", 1, 0, 0.5], ["sawtooth", 1, 9, 0.5], ["sawtooth", 2, -6, 0.15]], peak: 0.06 * v, a: 0.02, dec: 0.15, sus: 0.8, rel: 0.12, cut: 1700, q: 0.8, bus, rev: 0.25, vib: 7, vibRate: 5.5 }),
  pad: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -9, 0.5], ["sawtooth", 1, 9, 0.5], ["triangle", 0.5, 0, 0.4]], peak: 0.045 * v, a: Math.min(1.2, d * 0.3), dec: 0.5, sus: 0.9, rel: 1.2, cut: 900, q: 0.5, bus, rev: 0.6 }),
  choir: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -7, 0.5], ["sawtooth", 1, 7, 0.5]], peak: 0.07 * v, a: Math.min(0.8, d * 0.3), dec: 0.4, sus: 0.9, rel: 1.0, cut: 1100, q: 3, ftype: "bandpass", bus, rev: 0.6, vib: 6, vibRate: 5 }),
  bass: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["triangle", 1, 0, 1], ["sine", 0.5, 0, 0.5]], peak: 0.3 * v, a: 0.005, dec: 0.3, sus: 0.6, rel: 0.15, cut: 700, bus, rev: 0.05 }),
  squelch: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, 0, 1]], peak: 0.12 * v, a: 0.003, dec: 0.15, sus: 0.3, rel: 0.1, cut: 280, cutEnv: 1800, q: 9, bus, rev: 0.1 }),
  brass: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -6, 0.6], ["sawtooth", 1, 6, 0.6], ["square", 0.5, 0, 0.25]], peak: 0.07 * v, a: 0.04, dec: 0.25, sus: 0.75, rel: 0.3, cut: 700, cutEnv: 2200, q: 1.2, bus, rev: 0.35 }),
  square: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["square", 1, 0, 1]], peak: 0.05 * v, a: 0.002, dec: 0.08, sus: 0.6, rel: 0.05, bus, rev: 0.15 }),
  stac: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: Math.min(d * 0.8, 0.09), waves: [["sawtooth", 1, -8, 0.5], ["sawtooth", 1, 8, 0.5]], peak: 0.075 * v, a: 0.004, dec: 0.08, sus: 0.3, rel: 0.08, cut: 2200, q: 0.8, bus, rev: 0.3 }),
};
Object.assign(I, {
  // a warm singing lead: soft attack, slides into each note from the last one, vibrato that comes in late
  sing: (t, m, d, v = 0.5, bus = musicBus, prev = 0) => wide({ t, f: mtof(m), from: prev ? mtof(prev) : 0, slide: 0.11, dur: d, waves: [["sine", 1, 0, 1], ["triangle", 1, 4, 0.35], ["sine", 2, -3, 0.1]], peak: 0.1 * v, a: 0.09, dec: 0.5, sus: 0.8, rel: 0.55, cut: 2400, bus, rev: 0.45, vib: 7, vibRate: 4.6 }),
  // electric piano: round and soft, notes ring into each other
  ep: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: d, waves: [["sine", 1, 0, 1], ["sine", 2, 2, 0.12], ["triangle", 1, -3, 0.18]], peak: 0.085 * v, a: 0.012, dec: 1.1, sus: 0.35, rel: 1.1, cut: 1800, bus, rev: 0.4, vib: 3, vibRate: 5 }),
  // the phonk cowbell: two square tones through a band filter, short and pitched
  cowbell: (t, m, d, v = 0.5, bus = musicBus) => { const f = mtof(m); voice({ t, f, dur: Math.min(0.12, d), waves: [["square", 1, 0, 0.6], ["square", 1.48, 0, 0.45], ["square", 2, 6, 0.15]], peak: 0.085 * v, a: 0.001, dec: 0.15, sus: 0.14, rel: 0.16, cut: f * 2.4, q: 1.6, ftype: "bandpass", bus, rev: 0.22, pan: (Math.random() - 0.5) * 0.3 }); },
});
const wide = (o) => { voice({ ...o, pan: -0.5, det: -7, peak: o.peak * 0.62 }); voice({ ...o, pan: 0.5, det: 7, peak: o.peak * 0.62 }); };
Object.assign(I, {
  pad: (t, m, d, v = 0.5, bus = musicBus) => wide({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -9, 0.5], ["sawtooth", 1, 9, 0.5], ["triangle", 0.5, 0, 0.4]], peak: 0.045 * v, a: Math.min(1.2, d * 0.3), dec: 0.5, sus: 0.9, rel: 1.2, cut: 900, q: 0.5, bus, rev: 0.5 }),
  choir: (t, m, d, v = 0.5, bus = musicBus) => wide({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -7, 0.5], ["sawtooth", 1, 7, 0.5]], peak: 0.07 * v, a: Math.min(0.8, d * 0.3), dec: 0.4, sus: 0.9, rel: 1.0, cut: 1100, q: 3, ftype: "bandpass", bus, rev: 0.6, vib: 6, vibRate: 5 }),
  brass: (t, m, d, v = 0.5, bus = musicBus) => wide({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -6, 0.6], ["sawtooth", 1, 6, 0.6], ["square", 0.5, 0, 0.25]], peak: 0.07 * v, a: 0.04, dec: 0.25, sus: 0.75, rel: 0.3, cut: 700, cutEnv: 2200, q: 1.2, bus, rev: 0.35 }),
  // a string section: bowed saws, slow to speak, warm on top
  strings: (t, m, d, v = 0.5, bus = musicBus) => wide({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -5, 0.55], ["sawtooth", 1, 5, 0.55], ["triangle", 2, 0, 0.1]], peak: 0.055 * v, a: Math.min(0.25, d * 0.3), dec: 0.4, sus: 0.85, rel: 0.5, cut: 2400, q: 0.6, bus, rev: 0.45, vib: 9, vibRate: 5.5 }),
  // the hook lead: a thick detuned saw stack over a sine an octave down, with a filter that opens on each note
  lead: (t, m, d, v = 0.5, bus = musicBus) => { wide({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -14, 0.45], ["sawtooth", 1, 0, 0.45], ["sawtooth", 1, 14, 0.45], ["sine", 0.5, 0, 0.5]], peak: 0.06 * v, a: 0.008, dec: 0.3, sus: 0.75, rel: 0.25, cut: 1300, cutEnv: 2600, q: 1.4, bus, rev: 0.35, vib: 6, vibRate: 5.5 }); },
  // bells: warmer, quieter, only for sparkle now
  bell: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sine", 1, 0, 1], ["sine", 3.01, 0, 0.18], ["sine", 4.2, 0, 0.06]], peak: 0.075 * v, a: 0.004, dec: 1.0, sus: 0.15, rel: 1.4, cut: 3200, bus, rev: 0.6 }),
});
// A deep, clean 808 under the fight score: sine, a touch of warmth, optional slide up into the note.
let warm = null;
function sub808(t, m, d, v = 1, bus = musicBus, from = 0) {
  if (!warm) { warm = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; warm[i] = Math.tanh(x * 1.6); } }
  const o = ac.createOscillator(), g = ac.createGain(), ws = ac.createWaveShaper(); o.type = "sine"; ws.curve = warm;
  o.frequency.setValueAtTime(mtof(from || m), t); if (from) o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.12);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32 * v, t + 0.008); g.gain.setTargetAtTime(0.0001, t + d, 0.09);
  o.connect(ws); ws.connect(g); send(g, bus, 0); o.start(t); o.stop(t + d + 0.6);
}
// Steady background sounds that go with a place (waves, water drips, wind).
function bed(kind, out) {
  const nodes = [];
  if (kind === "waves" || kind === "deepwaves") {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = kind === "deepwaves" ? 420 : 650;
    const g = ac.createGain(); g.gain.value = 0.0; const lfo = ac.createOscillator(); lfo.frequency.value = kind === "deepwaves" ? 0.11 : 0.15; const lg = ac.createGain(); lg.gain.value = 0.05;
    lfo.connect(lg); lg.connect(g.gain); const base = ac.createConstantSource(); base.offset.value = kind === "deepwaves" ? 0.08 : 0.06; base.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(out); s.start(); lfo.start(); base.start(); nodes.push(s, lfo, base);
  }
  if (kind === "murk") { // under black water: a muffled rumble that swells very slowly, and a low drone that beats
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 210; f.Q.value = 0.9;
    const g = ac.createGain(); g.gain.value = 0; const lfo = ac.createOscillator(); lfo.frequency.value = 0.07; const lg = ac.createGain(); lg.gain.value = 0.06;
    lfo.connect(lg); lg.connect(g.gain); const base = ac.createConstantSource(); base.offset.value = 0.1; base.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(out);
    const dg = ac.createGain(); dg.gain.value = 0.034; dg.connect(out);
    const d1 = ac.createOscillator(), d2 = ac.createOscillator(); d1.frequency.value = 41.2; d2.frequency.value = 41.7; d1.connect(dg); d2.connect(dg); // E1, a slow beat between them
    s.start(); lfo.start(); base.start(); d1.start(); d2.start(); nodes.push(s, lfo, base, d1, d2);
  }
  if (kind === "wind") {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 500; f.Q.value = 0.8;
    const g = ac.createGain(); g.gain.value = 0.025; s.connect(f); f.connect(g); g.connect(out); s.start(); nodes.push(s);
  }
  return () => { for (const n of nodes) try { n.stop(ac.currentTime + 2); } catch {} };
}

// ---------------------------------------------------------------- the music
// Each track: step length (seconds), steps per bar, swing, a background bed, and play(step, time, sd, bus, lvl).
const rnd = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const PENTA_C = [72, 74, 76, 79, 81, 84];
const NULL_HOOK = [[69, 0, 0, 72, 0, 0, 76, 0, 74, 0, 0, 0, 72, 0, 0, 0], [69, 0, 0, 72, 0, 0, 77, 0, 76, 0, 0, 0, 0, 0, 0, 0], [71, 0, 0, 74, 0, 0, 79, 0, 77, 0, 76, 0, 74, 0, 0, 0], [76, 0, 0, 0, 0, 0, 75, 0, 76, 0, 0, 0, 0, 0, 0, 0]];
const LAND_CHORDS = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]]; // Fmaj7 Em7 Dm7 Cmaj7
const LAND_TUNE = [
  [[0, 69, 6], [6, 67, 2], [8, 69, 4], [12, 72, 4]], [[0, 71, 8], [8, 67, 4], [12, 64, 4]],
  [[0, 65, 4], [4, 69, 4], [8, 72, 4], [12, 74, 4]], [[0, 76, 6], [6, 74, 2], [8, 71, 4], [12, 67, 4]],
  [[0, 72, 6], [6, 69, 2], [8, 72, 4], [12, 76, 4]], [[0, 74, 8], [8, 71, 4], [12, 67, 4]],
  [[0, 69, 4], [4, 65, 4], [8, 69, 4], [12, 72, 4]], [[0, 71, 10], [12, 67, 4]],
];
const LAND_LOW = [[[0, 72, 8], [8, 69, 8]], [[0, 71, 8], [8, 67, 8]], [[0, 69, 6], [6, 72, 2], [8, 74, 8]], [[0, 76, 12]]];
let landPrev = 0;
const sd4 = (bpm) => 60 / bpm / 4;
const TRACKS = {
  // Land: slow lo-fi, built round one long singing tune that slides from note to note, with an electric piano
  // rolling underneath, held pads and soft drums. 16 bars: the tune, its answer, then a quieter half.
  land: { sd: sd4(76), spb: 16, swing: 0.14, bed: "wind", play(i, t, sd, bus) {
    const s = i % 16, bar = (i / 16) | 0, b16 = bar % 16, ch = LAND_CHORDS[bar % 4];
    if (s === 0) { ch.forEach((m) => I.pad(t, m, sd * 16, 0.55, bus)); I.bass(t, ch[0] - 12, sd * 9, 0.5, bus); }
    if (s === 10) I.bass(t, ch[0] - 12 + 7, sd * 5, 0.4, bus);
    // the piano rolls up and down the chord, every other step, quietly
    if (s % 2 === 0) { const roll = [0, 1, 2, 3, 4, 3, 2, 1][(s / 2) % 8]; const m = [ch[0], ch[1], ch[2], ch[3], ch[1] + 12][roll]; I.ep(t, m, sd * 3.5, (s % 8 === 0 ? 0.75 : 0.5) * (b16 >= 8 ? 0.85 : 1), bus); }
    // the tune: [step, note, length in steps] for each bar; it slides from one note into the next
    const tune = (b16 < 8 ? LAND_TUNE[b16] : b16 >= 12 ? LAND_LOW[b16 - 12] : null);
    if (tune) for (const [st, m, len] of tune) if (st === s) { I.sing(t, m - (b16 >= 12 ? 12 : 0), sd * len * 1.05, b16 >= 12 ? 0.7 : 1, bus, landPrev); landPrev = m - (b16 >= 12 ? 12 : 0); }
    if (s === 0 || s === 9) kick(t, bus, 0.4);
    if (s === 4 || s === 12) snare(t, bus, 0.16);
    if (s % 2 === 0) hat(t, bus, s % 4 === 2 ? 0.45 : 0.22);
    if (b16 === 7 && s === 8) swell(t, bus, 0.35, sd * 8);
  } },
  // Shallow sea: a slow sea shanty in 6/8. Accordion off-beats, plucked tune, waves.
  shallow: { sd: 0.1, spb: 12, swing: 0, bed: "waves", play(i, t, sd, bus) {
    const s = i % 12, bar = (i / 12) | 0, chords = [[50, 53, 57], [48, 52, 55], [50, 53, 57], [45, 48, 52]], ch = chords[bar % 4];
    if (s === 0 || s === 6) I.bass(t, (s === 0 ? ch[0] : ch[0] + 7) - 12, sd * 4, 0.55, bus);
    if (s === 2 || s === 4 || s === 8 || s === 10) ch.forEach((m) => I.accordion(t, m + 12, sd * 1.4, 0.55, bus));
    const tune = [[74, 0, 77, 0, 76, 74, 72, 0, 69, 0, 72, 0], [72, 0, 76, 0, 74, 72, 71, 0, 67, 0, 0, 0], [74, 0, 77, 0, 79, 77, 76, 0, 74, 0, 72, 0], [69, 0, 72, 0, 71, 69, 67, 0, 69, 0, 0, 0]];
    const n = tune[bar % 4][s]; if (n && !(bar % 8 >= 4 && rnd(bar, s) < 0.3)) { I.fiddle(t, n, sd * 2.2, 1.3, bus); I.pluck(t, n - 12, sd * 2, 0.35, bus); }
    if (s === 0) I.strings(t, ch[0], sd * 12, 0.5, bus);
    if (s % 2 === 0) shaker(t, bus, s % 6 === 0 ? 0.8 : 0.45);
  } },
  // Deep sea: the same tune, minor and heavier; more drums the deeper you go.
  deep: { sd: 0.088, spb: 12, swing: 0, bed: "deepwaves", play(i, t, sd, bus, lvl) {
    const s = i % 12, bar = (i / 12) | 0, chords = [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]], ch = chords[bar % 4];
    if (s === 0) I.pad(t, ch[0] - 12, sd * 12, 0.9, bus);
    if (s === 0 || s === 6 || s === 9) I.bass(t, ch[0] - 12 + (s === 9 ? 7 : 0), sd * 3, 0.7, bus);
    if (s === 2 || s === 4 || s === 8 || s === 10) ch.forEach((m) => I.accordion(t, m + 12, sd * 1.3, 0.6, bus));
    const tune = [[74, 0, 77, 0, 76, 74, 73, 0, 74, 0, 76, 0], [77, 0, 74, 0, 70, 0, 69, 0, 70, 72, 74, 0], [72, 0, 76, 0, 79, 76, 77, 0, 76, 0, 74, 0], [73, 0, 76, 0, 79, 0, 81, 0, 79, 77, 76, 73]];
    const n = tune[bar % 4][s]; if (n) { I.fiddle(t, n - (bar % 8 >= 4 ? 12 : 0), sd * 2.2, 1.3, bus); I.pluck(t, n - 12, sd * 2, 0.3, bus); }
    if (s === 0 || (lvl >= 2 && s === 6)) kick(t, bus, 0.55, 40);
    if (s === 6 && lvl >= 1) snare(t, bus, 0.3);
    if (lvl >= 1 && bar % 2 === 1 && (s === 8 || s === 10)) tom(t, bus, 0.45, s === 8 ? 130 : 100);
    if (s % 2 === 0) shaker(t, bus, 0.5);
    if (bar % 4 === 3 && s === 6) swell(t, bus, 0.6, sd * 6);
  } },
  // The Murk: slow and heavy, under black water. A heartbeat in the sub, a sonar ping that comes back to you, a
  // low call that slides like something big breathing, and one tune: a half-step up that never quite settles.
  // lvl 1 is the deep murk: low voices, a drum you feel more than hear, a faster heartbeat and the tune down low.
  murk: { sd: sd4(54), spb: 16, swing: 0, bed: "murk", play(i, t, sd, bus, lvl) {
    const s = i % 16, bar = (i / 16) | 0, ch = [[40, 47, 54, 55], [41, 48, 52, 57], [40, 47, 55, 59], [35, 42, 50, 54]][bar % 4]; // Em(add9), Fmaj7#11, Em, Bm
    if (s === 0) { ch.forEach((m) => I.pad(t, m + 12, sd * 16, 0.55, bus)); I.bass(t, ch[0], sd * 15, 0.45, bus); }
    // the heartbeat: lub-dub
    if (s === 0 || s === 3 || (lvl >= 1 && (s === 8 || s === 11))) kick(t, bus, s % 8 === 0 ? 0.42 : 0.28, 34, 0.55);
    // sonar: a ping, and a quieter one coming back off something
    if (s === 8 && bar % 2 === 0) { I.bell(t, 83, 1.2, 0.5, bus); I.bell(t + sd * 3, 83, 1.0, 0.18, bus); }
    // something big breathing: a low call that slides up and falls back
    if (s === 4 && bar % 4 === 1) voice({ t, f: mtof(43), glide: mtof(48), slide: sd * 6, dur: sd * 7, waves: [["sine", 1, 0, 1], ["triangle", 2, 0, 0.25]], peak: 0.09, a: 0.5, dec: 0.6, sus: 0.8, rel: 1.2, vib: 6, vibRate: 3.2, cut: 700, bus, rev: 0.75 });
    // the tune (comes in on the second pass so it doesn't start on you straight away)
    const tune = [[[0, 71, 6], [6, 72, 2], [8, 71, 4], [12, 64, 4]], [[0, 67, 12], [12, 66, 4]], [[0, 71, 6], [6, 72, 2], [8, 76, 4], [12, 74, 4]], [[0, 72, 8], [8, 71, 8]]][bar % 4];
    if (bar % 8 >= 4 || lvl >= 1) for (const [at, m, len] of tune) if (at === s) {
      if (lvl >= 1) { I.strings(t, m - 12, sd * len, 0.8, bus); I.flute(t, m, sd * len, 0.35, bus); }
      else I.flute(t, m, sd * len, 0.55, bus);
    }
    // hull creaks now and then
    if (rnd(bar, s) < 0.03) noiseHit({ t, dur: 0.5, peak: 0.05, cut: 260, sweepTo: 420, q: 9, bus, rev: 0.4 });
    if (lvl >= 1) {
      if (s === 0) { ch.slice(0, 3).forEach((m) => I.choir(t, m, sd * 16, 0.55, bus)); taiko(t, bus, 0.4); }
      if (s === 10) taiko(t, bus, 0.25);
      if (s === 0 && bar % 4 === 3) { I.strings(t, 52, sd * 14, 0.6, bus); I.strings(t, 53, sd * 14, 0.45, bus); } // a half-step rub that tightens before the loop comes round
    }
  } },
  // v53 Heaven: slow and bright. Choir chords, a harp climbing up through them, bells now and then, a flute tune.
  heaven: { sd: sd4(64), spb: 16, swing: 0, bed: "wind", play(i, t, sd, bus) {
    const s = i % 16, bar = (i / 16) | 0, ch = [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 69]][bar % 4]; // Dmaj7 Bm7 Gmaj7 A
    if (s === 0) { ch.forEach((m) => I.choir(t, m, sd * 16, 0.5, bus)); I.pad(t, ch[0] - 12, sd * 16, 0.6, bus); I.bass(t, ch[0] - 24, sd * 14, 0.3, bus); }
    if (s % 2 === 0) I.harp(t, ch[(s / 2) % 4] + 12 + (s >= 8 ? 12 : 0), sd * 3, 0.45, bus);
    const tune = [[[0, 78, 6], [6, 76, 2], [8, 74, 8]], [[0, 73, 4], [4, 74, 4], [8, 76, 8]], [[0, 78, 4], [4, 81, 4], [8, 79, 4], [12, 78, 4]], [[0, 76, 12]]][bar % 4];
    if (bar % 8 >= 2) for (const [at, m, len] of tune) if (at === s) I.flute(t, m, sd * len, 0.4, bus);
    if (rnd(bar, s) < 0.05) I.bell(t, 86 + ((rnd(s, bar) * 4) | 0) * 2, 0.8, 0.22, bus);
  } },
  // ---- the Caverns, one for each part
  grotto: { sd: sd4(70), spb: 16, swing: 0, bed: null, play(i, t, sd, bus) { // the healing spring: harp and soft pads
    const s = i % 16, bar = (i / 16) | 0, ch = [[57, 60, 64, 71], [53, 57, 60, 64], [48, 52, 55, 62], [55, 59, 62, 66]][bar % 4];
    if (s === 0) ch.forEach((m) => I.pad(t, m, sd * 16, 0.6, bus));
    if (s % 2 === 0) I.harp(t, ch[(s / 2) % 4] + 12 + (s >= 8 ? 12 : 0), sd * 2, 0.55, bus);
    if (rnd(bar, s) < 0.06) I.bell(t, 96 - ((rnd(s, bar) * 5) | 0) * 2, 0.4, 0.25, bus);
  } },
  keeper: { sd: sd4(66), spb: 16, swing: 0.1, bed: null, play(i, t, sd, bus) { // safe: warm and slow
    const s = i % 16, bar = (i / 16) | 0, ch = [[48, 52, 55, 59, 62], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 57]][bar % 4];
    if (s === 0) { ch.forEach((m) => I.pad(t, m, sd * 16, 0.5, bus)); I.bass(t, ch[0] - 12, sd * 12, 0.4, bus); }
    if ((s === 0 || s === 6 || s === 10) && rnd(bar, s) < 0.7) I.keys(t, ch[(rnd(s, bar) * ch.length) | 0] + 12, sd * 4, 0.4, bus);
  } },
  crystal: { sd: sd4(96), spb: 16, swing: 0, bed: null, play(i, t, sd, bus) { // glassy bells over a soft pulse
    const s = i % 16, bar = (i / 16) | 0, arp = [[64, 68, 71, 75, 78], [61, 64, 68, 71, 76], [57, 61, 64, 68, 73], [59, 63, 66, 71, 75]][bar % 4];
    I.harp(t, arp[s % 5] + 12, sd * 2, s % 4 === 0 ? 0.6 : 0.4, bus); if (s % 2 === 0) I.ep(t, arp[(s / 2) % 5], sd * 3, 0.5, bus);
    if (s % 8 === 0) I.bell(t, arp[2] + 24, sd * 6, 0.35, bus);
    if (s % 4 === 0) I.bass(t, arp[0] - 24, sd * 3, 0.4, bus);
    if (s === 0) I.pad(t, arp[0], sd * 16, 0.5, bus);
    if (s === 8) hat(t, bus, 0.3, true);
  } },
  fungal: { sd: sd4(104), spb: 16, swing: 0.12, bed: null, play(i, t, sd, bus) { // bouncy and a bit odd
    const s = i % 16, bar = (i / 16) | 0, sc = [60, 62, 64, 66, 68, 70, 72];
    if (s % 4 === 2) I.squelch(t, (bar % 2 ? 41 : 43) + (s === 14 ? 6 : 0), sd * 1.5, 0.7, bus);
    if (rnd(bar, s) < 0.45 && s % 2 === 0) I.marimba(t, sc[(rnd(s, bar * 3) * 7) | 0] + (s % 8 === 0 ? 12 : 0), sd, 0.6, bus);
    if (s === 0 || s === 8) kick(t, bus, 0.35, 55, 0.25);
    if (s % 4 === 3) noiseHit({ t, dur: 0.03, peak: 0.06, cut: 2500, q: 6, bus, rev: 0.1 });
  } },
  lake: { sd: sd4(62), spb: 16, swing: 0, bed: "waves", play(i, t, sd, bus) { // slow and watery
    const s = i % 16, bar = (i / 16) | 0, ch = [[50, 53, 57, 64], [46, 50, 53, 57], [43, 46, 50, 57], [45, 50, 52, 55]][bar % 4];
    if (s === 0) { ch.forEach((m) => I.pad(t, m, sd * 16, 0.7, bus)); I.bass(t, ch[0] - 12, sd * 14, 0.35, bus); }
    if ((s === 4 || s === 12) && rnd(bar, s) < 0.6) I.bell(t, ch[(rnd(s, bar) * 4) | 0] + 24, sd * 6, 0.35, bus);
  } },
  ossuary: { sd: sd4(70), spb: 16, swing: 0, bed: "wind", play(i, t, sd, bus) { // dread: low voices, slow drums, a bell toll
    const s = i % 16, bar = (i / 16) | 0, ch = [[48, 51, 55], [49, 52, 56], [48, 51, 55], [46, 50, 53]][bar % 4];
    if (s === 0) ch.forEach((m) => I.choir(t, m, sd * 16, 0.6, bus));
    if (s === 0 || s === 10) taiko(t, bus, 0.55);
    if (s === 0 && bar % 2 === 0) I.bell(t, 36, 2.5, 0.7, bus);
  } },
  warden: { sd: sd4(150), spb: 16, swing: 0, bed: null, play(i, t, sd, bus) { // the Warden fight: driving and loud
    const s = i % 16, bar = (i / 16) | 0, root = [40, 40, 43, 38][bar % 4];
    if (s % 2 === 0) I.bass(t, root + (s === 14 ? 3 : 0), sd * 1.6, 0.75, bus);
    if (s % 4 === 0) kick(t, bus, 0.7);
    if (s === 4 || s === 12) snare(t, bus, 0.55);
    if (s % 2 === 1) hat(t, bus, 0.5);
    if (s === 0) { [52, 55, 59].forEach((m) => I.brass(t, m + (root - 40), sd * 3, 0.9, bus)); if (bar % 4 === 0) crash(t, bus, 0.7); I.choir(t, root + 24, sd * 16, 0.5, bus); }
    if (bar % 4 === 3 && s >= 12) tom(t, bus, 0.6, 160 - (s - 12) * 20);
  } },
  tunnel: { sd: sd4(60), spb: 16, swing: 0, bed: "wind", play(i, t, sd, bus) { // between places: a low hum and drips
    const s = i % 16, bar = (i / 16) | 0;
    if (s === 0 && bar % 2 === 0) I.pad(t, 38 + (bar % 4 ? 0 : 1), sd * 32, 0.7, bus);
    if (rnd(bar, s) < 0.05) I.bell(t, 88 + ((rnd(s, bar) * 6) | 0), 0.3, 0.3, bus);
  } },
  // Null Isle, where You lives: glitchy chip music.
  null: { sd: sd4(128), spb: 16, swing: 0, bed: null, play(i, t, sd, bus) {
    const s = i % 16, bar = (i / 16) | 0, arp = [[57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67], [52, 56, 59, 64]][bar % 4];
    const glitch = bar % 4 === 3 && s >= 12;
    I.synth(t, arp[(glitch ? 0 : s) % 4], sd * 0.9, 0.45, bus);
    if (s === 0) { I.pad(t, arp[0] - 12, sd * 16, 0.8, bus); }
    const hook = NULL_HOOK[bar % 4][s]; if (hook && bar % 8 >= 4) I.lead(t, hook, sd * 2.5, 0.7, bus);
    if (s === 4 || s === 12) clap(t, bus, 0.35);
    if (s % 4 === 0) I.bass(t, arp[0] - 12, sd * 2, 0.6, bus);
    if (s % 8 === 0) kick(t, bus, 0.55);
    if (s % 8 === 4) noiseHit({ t, dur: 0.08, peak: 0.18, cut: 3000, q: 0.5, bus, rev: 0.1 });
    if (glitch) noiseHit({ t, dur: 0.02, peak: 0.08, cut: 7000, ftype: "highpass", bus, rev: 0 });
  } },
  // ---- the films
  // The fight score: strings driving underneath, war drums, then rock drums, brass and choir when the beat drops,
  // a heroic brass line on top. lvl 0 = build-up, 1 = full fight, 2 = the win (major key, big held chords).
  fight: { sd: sd4(140), spb: 16, swing: 0, bed: null, play(i, t, sd, bus, lvl, key = 0) {
    const s = i % 16, bar = (i / 16) | 0;
    const prog = lvl >= 2 ? [[57, 61, 64], [62, 66, 69], [64, 68, 71], [57, 61, 64]] : [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    const ch = prog[bar % 4].map((m) => m + key), root = ch[0] - 24;
    const pat = [0, 12, 7, 12, 0, 12, 7, 12, 0, 12, 7, 12, 0, 12, 10, 12];
    I.stac(t, root + 12 + pat[s], sd, s % 4 === 0 ? 1 : 0.65, bus);
    if (s === 0) { I.pad(t, ch[0] - 12, sd * 16, 0.8, bus); taiko(t, bus, 0.8); }
    if (lvl === 0) { if (s === 8 || s === 14) taiko(t, bus, 0.45); if (bar % 2 === 1 && s === 0) swell(t, bus, 0.5, sd * 16); return; }
    if (lvl === 1) {
      // a little phonk under the orchestra: sliding 808, hat rolls at the end of a phrase, a quiet bell
      if (s === 0) sub808(t, root, sd * 6, 0.9, bus, bar % 2 ? root - 5 : 0);
      if (s === 10) sub808(t, root + (bar % 2 ? 3 : 0), sd * 5, 0.75, bus);
      if (s === 0 || s === 6 || s === 8 || s === 11) kick(t, bus, 0.7);
      if (s === 4 || s === 12) snare(t, bus, 0.6);
      if (s % 2 === 0) hat(t, bus, s % 4 === 0 ? 0.5 : 0.35);
      if (bar % 2 === 1 && s >= 12) { hat(t + sd / 3, bus, 0.3); hat(t + (sd * 2) / 3, bus, 0.3); }
      if (s === 0) I.strings(t, ch[2] + 12, sd * 14, 0.6, bus);
      if (s === 0) ch.forEach((m) => { I.brass(t, m, sd * 3, 1, bus); I.choir(t, m + 12, sd * 16, 0.55, bus); });
      if (s === 10) ch.forEach((m) => I.brass(t, m, sd * 2, 0.7, bus));
      const tune = [[76, 0, 0, 0, 0, 0, 74, 0, 76, 0, 0, 0, 79, 0, 0, 0], [77, 0, 0, 0, 0, 0, 76, 0, 74, 0, 0, 0, 72, 0, 0, 0], [72, 0, 0, 0, 0, 0, 74, 0, 76, 0, 0, 0, 79, 0, 0, 0], [79, 0, 0, 0, 0, 0, 81, 0, 83, 0, 0, 0, 0, 0, 0, 0]][bar % 4];
      if (tune[s]) I.brass(t, tune[s] + key, sd * 4, 1.1, bus);
      if (bar % 4 === 3 && s >= 12) tom(t, bus, 0.6, 170 - (s - 12) * 25);
      if (bar % 4 === 0 && s === 0) crash(t, bus, 0.55);
      return;
    }
    if (s === 0) { ch.forEach((m) => { I.brass(t, m, sd * 14, 1.1, bus); I.choir(t, m + 12, sd * 16, 0.8, bus); }); crash(t, bus, 0.6); kick(t, bus, 0.8, 34, 0.9); }
    if (s === 8) taiko(t, bus, 0.7);
  } },
  // The release film: an adventure theme. Strings pulse, brass tune, big drums, choir at the top.
  epic: { sd: sd4(112), spb: 16, swing: 0, bed: null, play(i, t, sd, bus, lvl) {
    const s = i % 16, bar = (i / 16) | 0, ch = [[50, 54, 57], [47, 50, 54], [43, 47, 50], [45, 49, 52]][bar % 4];
    if (s % 2 === 0) I.harp(t, ch[(s / 2) % 3] + 12, sd, 0.5, bus); if (s % 4 === 0) ch.forEach((m) => I.stac(t, m, sd, 0.6, bus));
    if (s === 0) { I.bass(t, ch[0] - 12, sd * 14, 0.7, bus); ch.forEach((m) => I.pad(t, m, sd * 16, 0.7, bus)); }
    if (s === 0 || s === 6 || s === 8 || s === 14) taiko(t, bus, s === 0 ? 0.8 : 0.5);
    const tune = [[74, 0, 0, 0, 0, 0, 76, 0, 78, 0, 0, 0, 81, 0, 0, 0], [79, 0, 0, 0, 78, 0, 76, 0, 74, 0, 0, 0, 0, 0, 71, 0], [74, 0, 0, 0, 79, 0, 0, 0, 78, 0, 76, 0, 74, 0, 0, 0], [76, 0, 0, 0, 0, 0, 73, 0, 76, 0, 0, 0, 0, 0, 0, 0]][bar % 4];
    if (lvl >= 1 && tune[s]) I.brass(t, tune[s], sd * 3, 0.9, bus);
    if (lvl >= 2 && s === 0) ch.forEach((m) => I.choir(t, m + 12, sd * 16, 0.6, bus));
    if (s === 0 && bar % 4 === 0) crash(t, bus, 0.5);
  } },
};

let cur = null, nextT = 0, step = 0, zoneName = null, zoneLvl = 0, film = null;
// Evens the tracks out so moving between places doesn't jump in volume (measured, see t_audio.py).
const TRACK_GAIN = { heaven: 1.4, murk: 1.1, land: 0.85, shallow: 1, deep: 0.65, grotto: 2.6, keeper: 1.5, crystal: 1.3, fungal: 2.0, lake: 1.7, ossuary: 0.7, warden: 0.5, tunnel: 3.5, null: 0.6, fight: 0.45, epic: 0.6 };

// ---------------------------------------------------------------- one score per film
// More instruments for the scores.
Object.assign(I, {
  organ: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sine", 1, 0, 1], ["sine", 2, 0, 0.6], ["sine", 3, 0, 0.35], ["sine", 4, 0, 0.25], ["sine", 8, 0, 0.08]], peak: 0.05 * v, a: 0.03, dec: 0.2, sus: 0.95, rel: 0.4, bus, rev: 0.55, vib: 3, vibRate: 6 }),
  flute: (t, m, d, v = 0.5, bus = musicBus) => { voice({ t, f: mtof(m), dur: d, waves: [["sine", 1, 0, 1], ["sine", 2, 0, 0.12]], peak: 0.1 * v, a: 0.06, dec: 0.2, sus: 0.85, rel: 0.25, bus, rev: 0.45, vib: 12, vibRate: 5.2 }); noiseHit({ t, dur: Math.min(d, 0.3), peak: 0.015 * v, cut: mtof(m) * 2, q: 4, bus, rev: 0.3, a: 0.04 }); },
  harp: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: 0.5, waves: [["triangle", 1, 0, 1], ["sine", 2, 0, 0.3]], peak: 0.13 * v, a: 0.002, dec: 0.6, sus: 0.1, rel: 0.8, cut: 2500, bus, rev: 0.5 }),
  fiddle: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: d, waves: [["sawtooth", 1, -5, 0.6], ["sawtooth", 1, 5, 0.6]], peak: 0.06 * v, a: 0.03, dec: 0.2, sus: 0.8, rel: 0.15, cut: 2800, q: 1, bus, rev: 0.3, vib: 14, vibRate: 6 }),
  harpsi: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: 0.15, waves: [["sawtooth", 1, 0, 0.7], ["square", 2, 0, 0.2]], peak: 0.06 * v, a: 0.001, dec: 0.18, sus: 0.05, rel: 0.25, cut: 3500, cutEnv: 3000, bus, rev: 0.35 }),
  pizz: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: 0.08, waves: [["triangle", 1, 0, 1], ["sine", 2, 0, 0.3]], peak: 0.16 * v, a: 0.002, dec: 0.1, sus: 0.05, rel: 0.12, cut: 1800, bus, rev: 0.25 }),
  bassoon: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, 0, 0.6], ["square", 1, 0, 0.3]], peak: 0.07 * v, a: 0.02, dec: 0.1, sus: 0.7, rel: 0.1, cut: 900, q: 2, bus, rev: 0.25 }),
  synth: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), pan: PAN(m), dur: d, waves: [["sawtooth", 1, -12, 0.5], ["sawtooth", 1, 12, 0.5], ["square", 0.5, 0, 0.3]], peak: 0.06 * v, a: 0.005, dec: 0.15, sus: 0.6, rel: 0.12, cut: 1400, cutEnv: 2600, q: 3, bus, rev: 0.25 }),
});
function timpani(t, bus, v = 1, f = 70) { voice({ t, f, glide: f * 0.92, dur: 0.6, waves: [["sine", 1, 0, 1], ["sine", 1.5, 0, 0.3]], peak: 0.6 * v, a: 0.003, dec: 0.7, sus: 0.15, rel: 0.6, bus, rev: 0.4 }); noiseHit({ t, dur: 0.06, peak: 0.08 * v, cut: 700, bus, rev: 0.2 }); }
function roll(t, sd, bus, v = 0.4, n = 4) { for (let k = 0; k < n; k++) noiseHit({ t: t + (k * sd) / n, dur: 0.06, peak: (0.12 + 0.06 * k / n) * v, cut: 2000, q: 0.8, bus, rev: 0.25 }); }
// Phonk, kept tasteful: a pitched cowbell riff, a sliding 808, a hard clap on 3 and triplet hat rolls.
// riff: 16 steps of semitone offsets from the chord root (null = rest). Used in a few of the scores.
// A driven 808: the sine pushed into a hard clip so it growls and you hear it on small speakers, with a click on top.
let drive = null;
function dist808(t, m, d, v = 1, bus = musicBus, from = 0) {
  if (!drive) { drive = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; drive[i] = Math.tanh(x * 7) * 0.92; } }
  const o = ac.createOscillator(), g = ac.createGain(), ws = ac.createWaveShaper(), lp = ac.createBiquadFilter(); o.type = "sine"; ws.curve = drive; lp.type = "lowpass"; lp.frequency.value = 2200;
  o.frequency.setValueAtTime(mtof(from || m), t); if (from) o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.14);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.24 * v, t + 0.006); g.gain.setTargetAtTime(0.0001, t + d, 0.1);
  o.connect(ws); ws.connect(lp); lp.connect(g); send(g, bus, 0); o.start(t); o.stop(t + d + 0.5);
  noiseHit({ t, dur: 0.02, peak: 0.12 * v, cut: 3000, q: 0.7, bus, rev: 0 });
}
// Phonk, up front: a pitched cowbell riff (the hook), a growling 808 that slides, hard kicks, a clap on 3,
// triplet hat rolls. `light` = the build-up (no kick or clap yet). Works in 16 steps a bar, or 12 (6/8).
function phonk(x, riff, o = {}) {
  const { s, t, sd, ch, root, bus, bar } = x, spb = x.spb || 16, v = o.v ?? 1, lo = root + (o.low ?? 0), h = spb / 2;
  const n = riff[s % riff.length]; if (n != null) { I.cowbell(t, ch[0] + 12 + n, sd, 1.25 * v, bus); if (!o.light && bar % 4 === 3 && s % 2 === 0) I.cowbell(t + sd / 2, ch[0] + 12 + n, sd, 0.8 * v, bus); }
  if (s === 0) dist808(t, lo, sd * (h - 1), 1.0 * v, bus, bar % 2 ? lo + 7 : 0);
  if (s === h + (spb === 16 ? 2 : 1)) dist808(t, lo + (bar % 2 ? 3 : -2), sd * (h - 3), 0.85 * v, bus, lo);
  if (o.light) { if (s % 2 === 0) hat(t, bus, 0.3 * v); return; }
  const kicks = spb === 16 ? [0, 7, 10, ...(bar % 2 ? [14] : [])] : [0, 5, 8];
  if (kicks.includes(s)) kick(t, bus, 1.0 * v, 36, 0.35);
  if (s === h) { clap(t, bus, 1.0 * v); snare(t, bus, 0.6 * v); }
  if (s % 2 === 0) hat(t, bus, (s % 4 === 0 ? 0.5 : 0.35) * v);
  if (bar % 2 === 1 && s >= spb - 4) for (let k = 1; k < 3; k++) hat(t + (sd * k) / 3, bus, 0.32 * v);
  if (bar % 4 === 0 && s === 0) crash(t, bus, 0.45 * v);
}
// A score: build-up (lvl 0), the drop (1) and the win (2), each a function of (step in bar, time, bar, chord).
function score(cfg) {
  return { sd: cfg.sd, spb: cfg.spb || 16, swing: cfg.swing || 0, bed: cfg.bed || null, play(i, t, sd, bus, lvl) {
    const spb = cfg.spb || 16, s = i % spb, bar = (i / spb) | 0, prog = lvl >= 2 && cfg.win ? cfg.win : cfg.prog, ch = prog[bar % prog.length];
    const x = { s, t, sd, bar, ch, root: ch[0] - 24, bus, lvl, spb };
    cfg.always?.(x);
    if (lvl === 0) { cfg.build?.(x); if (cfg.phonk) phonk(x, cfg.phonk[0], { ...cfg.phonk[1], light: true, v: (cfg.phonk[1].v ?? 1) * 0.75 }); }
    else if (lvl === 1) { cfg.full?.(x); if (cfg.phonk) phonk(x, cfg.phonk[0], cfg.phonk[1]); }
    else { (cfg.winPart || cfg.full)?.(x); if (cfg.phonk) phonk(x, cfg.phonk[0], { ...cfg.phonk[1], v: (cfg.phonk[1].v ?? 1) * 0.85 }); }
    if ((lvl >= 1 || cfg.phonk) && cfg.tune) { const n = cfg.tune[bar % cfg.tune.length][s]; if (n) { const m = n + (lvl >= 2 && cfg.winShift ? cfg.winShift : 0); I[cfg.lead](t, m, sd * (cfg.leadLen || 3), (cfg.leadV || 1) * (lvl === 0 ? 0.7 : 1), bus); if (cfg.lead !== "strings") I.strings(t, m - 12, sd * (cfg.leadLen || 3) * 1.1, 0.7, bus); } }
  } };
}
const SCORES = {
  // v53 Ascension: a sea shanty swell for the waves, war drums and brass for rebirth, then choir and bells for Heaven.
  film_ascension: score({ sd: sd4(132), prog: [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]], win: [[62, 66, 69], [67, 71, 74], [69, 73, 76], [62, 66, 69]],
    always: ({ s, t, sd, ch, bus, lvl }) => { if (lvl < 2 && s % 2 === 0) I.harp(t, ch[(s / 2) % 3] + 12, sd * 2, 0.7, bus); },
    build: ({ s, t, sd, ch, bus, bar }) => { if (s === 0) { I.pad(t, ch[0] - 12, sd * 16, 0.9, bus); ch.forEach((m) => I.strings(t, m, sd * 16, 0.6, bus)); } if (s === 0 || s === 10) taiko(t, bus, 0.6); if (bar % 2 === 1 && s >= 8) roll(t, sd, bus, 0.25 + (s - 8) * 0.05, 2); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if (s % 2 === 0) I.bass(t, root, sd * 1.5, 0.8, bus); if ([0, 6, 8, 14].includes(s)) kick(t, bus, 0.75); if (s === 4 || s === 12) snare(t, bus, 0.6); hat(t, bus, s % 2 ? 0.25 : 0.45);
      if (s === 0) { ch.forEach((m) => { I.brass(t, m, sd * 4, 1, bus); I.choir(t, m + 12, sd * 16, 0.55, bus); }); if (bar % 2 === 0) crash(t, bus, 0.5); } },
    winPart: ({ s, t, sd, ch, bus }) => { if (s === 0) { ch.forEach((m) => { I.choir(t, m + 12, sd * 16, 0.8, bus); I.strings(t, m + 12, sd * 16, 0.7, bus); I.brass(t, m, sd * 12, 0.7, bus); }); crash(t, bus, 0.5); timpani(t, bus, 0.8, 55); } if (s % 4 === 2) I.bell(t, ch[(s / 4 | 0) % 3] + 24, 1.2, 0.4, bus); if (s % 2 === 0) I.harp(t, ch[(s / 2) % 3] + 24, sd, 0.5, bus); },
    lead: "brass", leadLen: 2, tune: [[78, 0, 0, 76, 0, 0, 74, 0, 76, 0, 78, 0, 81, 0, 0, 0], [78, 0, 0, 76, 0, 0, 74, 0, 71, 0, 0, 0, 74, 0, 0, 0], [79, 0, 0, 78, 0, 0, 76, 0, 74, 0, 76, 0, 79, 0, 0, 0], [81, 0, 0, 0, 85, 0, 0, 0, 86, 0, 0, 0, 0, 0, 0, 0]] }),
  // Taking the crown: a battle. Hard 16th strings and war drums from the start, the full fight when the duel
  // begins (pounding drums, brass stabs, choir, a fast heroic line); only the win turns royal (coronation).
  film_king: score({ sd: sd4(160), prog: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]], win: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]],
    always: ({ s, t, sd, root, bus, lvl }) => { if (lvl < 2) I.stac(t, root + 24 + [0, 12, 7, 12, 0, 12, 7, 12, 0, 12, 7, 12, 0, 12, 10, 12][s], sd, s % 4 === 0 ? 1.2 : 0.8, bus); },
    build: ({ s, t, sd, ch, bus, bar }) => { if (s === 0 || s === 6 || s === 10) taiko(t, bus, s === 0 ? 0.9 : 0.6); if (s === 0) { I.pad(t, ch[0] - 12, sd * 16, 0.9, bus); ch.forEach((m) => I.brass(t, m, sd * 2, 0.9, bus)); } if (bar % 2 === 1 && s >= 8) roll(t, sd, bus, 0.3 + (s - 8) * 0.06, 2); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if (s % 2 === 0) I.bass(t, root + 12, sd * 1.5, 0.85, bus); if ([0, 3, 6, 8, 11].includes(s)) kick(t, bus, 0.8); if (s === 4 || s === 12) snare(t, bus, 0.7); hat(t, bus, s % 2 ? 0.3 : 0.5);
      if (s === 0 || s === 10) ch.forEach((m) => I.brass(t, m, sd * 2, 1.1, bus)); if (s === 0) { ch.forEach((m) => I.choir(t, m + 12, sd * 16, 0.6, bus)); if (bar % 2 === 0) crash(t, bus, 0.55); taiko(t, bus, 0.8); } if (bar % 2 === 1 && s >= 12) tom(t, bus, 0.65, 180 - (s - 12) * 25); },
    winPart: ({ s, t, sd, ch, bus }) => { if (s === 0) { ch.forEach((m) => { I.brass(t, m, sd * 14, 0.75, bus); I.choir(t, m + 12, sd * 16, 0.6, bus); I.strings(t, m + 12, sd * 16, 0.6, bus); }); crash(t, bus, 0.5); timpani(t, bus, 0.7, 55); } if (s === 8) timpani(t, bus, 0.45, 70); if (s % 2 === 0) I.harp(t, ch[(s / 2) % 3] + 12, sd, 0.5, bus); },
    lead: "brass", leadLen: 2, tune: [[76, 0, 76, 79, 0, 0, 76, 0, 74, 0, 72, 0, 74, 0, 76, 0], [77, 0, 77, 81, 0, 0, 77, 0, 76, 0, 74, 0, 72, 0, 0, 0], [79, 0, 79, 83, 0, 0, 79, 0, 81, 0, 79, 0, 77, 0, 79, 0], [80, 0, 0, 0, 83, 0, 0, 0, 86, 0, 0, 0, 88, 0, 0, 0]] }),
  // The sleeping King: tiptoeing pizzicato and a bassoon, until the crown goes on.
  film_kingAsleep: score({ sd: sd4(112), swing: 0.12, prog: [[57, 60, 64], [52, 55, 59], [53, 57, 60], [52, 56, 59]], win: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]],
    always: ({ s, t, sd, ch, bus, lvl }) => { if (lvl < 2 && s % 4 === 0) I.pizz(t, ch[0] - 12, sd, 2, bus); if (lvl < 2 && s % 4 === 2) I.pizz(t, ch[(s / 2) % 3], sd, 1.6, bus); },
    build: ({ s, t, sd, bus, bar }) => { const tune = [[69, 0, 0, 72, 0, 0, 76, 0, 75, 0, 0, 0, 0, 0, 0, 0], [71, 0, 0, 74, 0, 0, 77, 0, 76, 0, 0, 0, 0, 0, 0, 0]][bar % 2]; if (tune[s]) I.bassoon(t, tune[s] - 12, sd * 2, 1.8, bus); if (s === 12) noiseHit({ t, dur: 0.03, peak: 0.08, cut: 3000, q: 5, bus, rev: 0.1 }); },
    full: ({ s, t, sd, bus, bar }) => { const tune = [[69, 0, 0, 72, 0, 0, 76, 0, 75, 0, 76, 0, 79, 0, 0, 0], [71, 0, 0, 74, 0, 0, 77, 0, 76, 0, 74, 0, 72, 0, 0, 0]][bar % 2]; if (tune[s]) I.bassoon(t, tune[s] - 12, sd * 2, 1.8, bus); if (s === 4 || s === 12) snare(t, bus, 0.25); },
    winPart: ({ s, t, sd, ch, bus }) => { if (s === 0) { ch.forEach((m) => { I.brass(t, m, sd * 14, 1, bus); I.choir(t, m + 12, sd * 16, 0.7, bus); }); crash(t, bus, 0.5); timpani(t, bus, 0.8, 55); } } }),
  // Sword of Life: fast, bright and heroic. Driving strings and harp runs from the start, four-on-the-floor drums
  // and brass stabs on the drop, a soaring brass tune on top.
  film_swordOfLife: score({ sd: sd4(150), prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], win: [[60, 64, 67, 71], [65, 69, 72, 76], [67, 71, 74], [60, 64, 67, 72]],
    always: ({ s, t, sd, ch, root, bus }) => { I.stac(t, root + 24 + [0, 12, 7, 12, 0, 12, 7, 12, 0, 12, 7, 12, 0, 12, 7, 14][s], sd, s % 4 === 0 ? 1.2 : 0.8, bus); I.harp(t, ch[[0, 1, 2, 1][s % 4]] + (s >= 8 ? 24 : 12), sd, s % 4 === 0 ? 0.8 : 0.55, bus); },
    build: ({ s, t, sd, ch, bus, bar }) => { if (s % 4 === 0) kick(t, bus, 0.35 + 0.1 * (bar % 4), 46, 0.3); if (s === 0) { ch.forEach((m) => I.brass(t, m, sd * 6, 0.7, bus)); timpani(t, bus, 0.6, 65); } if (bar % 2 === 1 && s >= 8) roll(t, sd, bus, 0.25 + (s - 8) * 0.05, 2); if (bar % 2 === 1 && s === 0) swell(t, bus, 0.6, sd * 16); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if (s % 4 === 0) kick(t, bus, 0.85, 40, 0.35); if (s === 4 || s === 12) { clap(t, bus, 0.7); snare(t, bus, 0.45); } if (s % 4 === 2) hat(t, bus, 0.5, true); else hat(t, bus, 0.25); if (s % 2 === 0) I.bass(t, root + 12 + (s % 4 === 2 ? 12 : 0), sd * 1.5, 0.8, bus);
      if (s === 0 || s === 6 || s === 10) ch.forEach((m) => I.brass(t, m, sd * 2, 1, bus)); if (s === 0) { ch.forEach((m) => I.choir(t, m + 12, sd * 16, 0.55, bus)); if (bar % 2 === 0) crash(t, bus, 0.55); } if (bar % 4 === 3 && s >= 12) tom(t, bus, 0.6, 180 - (s - 12) * 25); },
    winPart: ({ s, t, sd, ch, bus }) => { if (s === 0) { ch.forEach((m) => { I.brass(t, m, sd * 14, 1.1, bus); I.choir(t, m + 12, sd * 16, 0.8, bus); }); crash(t, bus, 0.6); timpani(t, bus, 0.8, 60); } if (s % 4 === 0) kick(t, bus, 0.6, 40, 0.3); if (s % 2 === 0) I.harp(t, ch[(s / 2) % ch.length] + 24, sd, 0.6, bus); },
    lead: "brass", leadLen: 2.5, tune: [[79, 0, 0, 0, 76, 0, 79, 0, 84, 0, 0, 0, 83, 0, 81, 0], [79, 0, 0, 0, 0, 0, 76, 0, 77, 0, 79, 0, 81, 0, 0, 0], [84, 0, 0, 0, 83, 0, 81, 0, 79, 0, 81, 0, 83, 0, 84, 0], [86, 0, 0, 0, 0, 0, 84, 0, 0, 0, 0, 0, 0, 0, 0, 0]] }),
};
// ---- the boss fights, the titles and the Sword of Death: one phonk track each, written as a single song.
// One hook (the melody you remember), one beat, one 808 bass line that follows the chords, and one quiet held
// texture under it, all in the same key. Nothing else plays a melody at the same time.
//   hook: [bar A, bar B] of notes per step (0 = rest);  chords: one per bar;  inst: what plays the hook.
// Phonk-edit sound: everything goes through a muffling filter (shut in the build-up, wide open on the drop),
// then a drive and a hard compressor so the whole thing is loud and in your face. The melodic parts pump:
// they duck on every kick (sidechain), the drums don't.
let crunch = null;
function phonkChain(out) {
  if (!crunch) { crunch = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; crunch[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); } }
  const drums = ac.createGain(), duck = ac.createGain(), lp = ac.createBiquadFilter(), sh = ac.createWaveShaper(), cp = ac.createDynamicsCompressor(), mk = ac.createGain();
  lp.type = "lowpass"; lp.frequency.value = 900; lp.Q.value = 0.9; sh.curve = crunch; sh.oversample = "2x";
  cp.threshold.value = -18; cp.knee.value = 4; cp.ratio.value = 8; cp.attack.value = 0.003; cp.release.value = 0.12; mk.gain.value = 0.5;
  duck.connect(drums); drums.connect(lp); lp.connect(sh); sh.connect(cp); cp.connect(mk); mk.connect(out);
  return { input: drums, duck, lp, mk };
}
// A short vocal "ah" chop, the way phonk edits use them: a buzzy voice through two vowel formants.
function vox(t, m, d, v = 1, bus) {
  const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), mix = ac.createGain();
  o.type = "sawtooth"; o2.type = "sawtooth"; o.frequency.value = mtof(m); o2.frequency.value = mtof(m); o2.detune.value = 9;
  o.frequency.setValueAtTime(mtof(m) * 1.04, t); o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.05);
  f1.type = "bandpass"; f1.frequency.value = 780; f1.Q.value = 6; f2.type = "bandpass"; f2.frequency.value = 1180; f2.Q.value = 7;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5 * v, t + 0.008); g.gain.setTargetAtTime(0.0001, t + d, 0.04);
  o.connect(f1); o.connect(f2); o2.connect(f1); o2.connect(f2); f1.connect(mix); f2.connect(mix); mix.gain.value = 0.6; mix.connect(g); send(g, bus, 0.25);
  o.start(t); o2.start(t); o.stop(t + d + 0.3); o2.stop(t + d + 0.3);
}
function phonkTrack(c) {
  const spb = c.spb || 16, h = spb / 2, q = spb / 4;
  return { sd: c.sd, spb, swing: c.swing || 0, bed: c.bed || null, phonk: true,
    chain(out) { this.fx = phonkChain(out); this.fx.ctx = ac; return this.fx.input; },
    play(i, t, sd, bus, lvl) {
    const fx = this.fx && this.fx.ctx === ac ? this.fx : null, mel = fx ? fx.duck : bus;
    if (fx) { fx.lp.frequency.setTargetAtTime(lvl === 0 ? 900 : 18000, t, lvl === 0 ? 0.05 : 0.01); fx.mk.gain.setTargetAtTime(lvl === 0 ? 0.36 : 0.62, t, 0.01); } // the drop is a lot louder than the build
    const s = i % spb, bar = (i / spb) | 0, ch = c.chords[bar % c.chords.length], hook = c.hook[bar % c.hook.length];
    let root = ch[0] - 24; if (root < 31) root += 12;
    // the hook never stops: every rest gets a quieter repeat of the last note (the drift-phonk cowbell roll)
    let n = hook[s]; if (n) this.last = n;
    if (n) I[c.inst](t, n, sd * (c.len || 1.4), (c.hookV || 1) * 1.15, mel);
    else if (this.last && c.drive !== false && (lvl >= 1 || s % 2 === 1)) I[c.inst](t, this.last, sd * 0.8, (c.hookV || 1) * (s % 2 ? 0.6 : 0.45), mel);
    if (c.stutter && lvl >= 1 && bar % 4 === 3 && s >= spb - 4 && n) for (let k = 1; k < 3; k++) I[c.inst](t + (sd * k) / 3, n, sd * 0.3, 0.6, mel);
    if (s === 0) ch.forEach((m) => I[c.pad || "pad"](t, m, sd * spb, (c.padV || 0.4) * (lvl === 2 ? 1.4 : 1), mel));
    // vocal chops on the drop
    if (lvl >= 1 && c.vox !== false && bar % 2 === 1 && (s === 3 || s === spb - 5)) vox(t, ch[0] + 12, sd * 1.2, 0.9, mel);
    // the 808: big, distorted, hits with the kick and slides between chords
    const k808 = spb === 16 ? [0, 6, 8, 14] : [0, 6];
    if (k808.includes(s) && (lvl >= 1 || s === 0)) dist808(t, root + (s === 6 || s === 14 ? 12 : 0), sd * (s === 0 || s === 8 ? 5 : 2), s === 0 ? 1.4 : 1.05, bus, s === 0 && bar % 2 ? root + 7 : 0);
    // drums: four on the floor (everything else pumps around it), clap on 2 and 4, sixteenth hats
    const kickNow = s % q === 0 || (lvl >= 1 && spb === 16 && bar % 2 === 1 && s === 10);
    if (kickNow) { kick(t, bus, lvl === 0 ? 0.6 : 1.15, 34, 0.32); if (fx && lvl >= 1) { const gg = fx.duck.gain; gg.cancelScheduledValues(t); gg.setValueAtTime(gg.value, t); gg.linearRampToValueAtTime(0.35, t + 0.012); gg.setTargetAtTime(1, t + 0.04, 0.07); } }
    hat(t, bus, lvl === 0 ? 0.25 : s % 2 ? 0.35 : 0.5);
    if (lvl === 0) { if (bar % 2 === 1 && s >= spb - 4) roll(t, sd, bus, 0.25 + (s - spb + 4) * 0.1, 2); return; }
    if (s % q === q / 2) hat(t, bus, 0.5, true);
    if (s === q || s === 3 * q) { clap(t, bus, 1.15); snare(t, bus, 0.65); }
    if (bar % 4 === 3 && s >= spb - 4) clap(t, bus, 0.6);
    if (s === 0 && bar % 4 === 0) crash(t, bus, 0.55);
    c.extra?.({ s, t, sd, bus, bar, lvl, ch, root, spb });
    if (lvl === 2 && s === 0 && bar % 2 === 0) ch.forEach((m) => { I.brass(t, m, sd * 10, 0.9, mel); I.choir(t, m + 12, sd * 16, 0.6, mel); });
  } };
}
const _ = 0;
Object.assign(SCORES, {
  // Elder Worldbreaker: heavy and slow-feeling at 128, A minor, a big drum on every bar
  film_worldbreaker: phonkTrack({ sd: sd4(140), inst: "cowbell", hookV: 1.3, chords: [[57, 60, 64], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
    hook: [[69, _, _, 72, _, _, 76, _, 74, _, 72, _, 69, _, 67, _], [69, _, _, 72, _, _, 76, _, 77, _, 76, _, 72, _, _, _]],
    extra: ({ s, t, bus }) => { if (s === 0) taiko(t, bus, 0.9); } }),
  // Cavern Warden: E minor at 140, an eerie choir under the cowbell
  film_warden: phonkTrack({ sd: sd4(150), inst: "cowbell", hookV: 1.25, pad: "choir", padV: 0.4, chords: [[52, 55, 59], [48, 52, 55], [50, 54, 57], [47, 50, 54]],
    hook: [[76, _, 74, _, 71, _, 74, _, 76, _, _, 79, _, 78, _, 76], [76, _, 74, _, 71, _, 67, _, 69, _, _, 71, _, _, _, _]] }),
  // Blackbeard: 6/8 at sea. The fiddle shanty is the hook; the phonk drums and 808 drive it.
  film_blackbeard: phonkTrack({ sd: 0.092, spb: 12, bed: "deepwaves", inst: "fiddle", hookV: 1.5, len: 1.8, drive: false, pad: "accordion", padV: 0.35, chords: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]],
    hook: [[74, _, 77, 76, 74, _, 72, 74, 76, _, 77, 79], [77, _, 74, _, 70, 72, 74, _, 72, 70, 69, _]] }),
  // You: A minor at 140, the hook on the big synth lead, stuttering at the end of every fourth bar
  film_you: phonkTrack({ sd: sd4(150), inst: "lead", hookV: 1.2, len: 1.5, stutter: true, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [52, 55, 59]],
    hook: [[76, _, 76, _, 79, _, 76, _, 74, _, 72, _, 74, _, _, _], [72, _, 72, _, 76, _, 72, _, 71, _, 69, _, 67, _, _, _]],
    extra: ({ s, t, bus, bar }) => { if (bar % 4 === 3 && s === 12) noiseHit({ t, dur: 0.15, peak: 0.08, cut: 6000, ftype: "highpass", bus, rev: 0 }); } }),
  // God Complex: C major at 130, angel choir held under a bright cowbell hook
  film_godComplex: phonkTrack({ sd: sd4(142), inst: "cowbell", hookV: 1.25, pad: "choir", padV: 0.55, chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
    hook: [[72, _, 76, _, 79, _, 76, _, 83, _, 79, _, 76, _, 74, _], [72, _, 76, _, 79, _, 81, _, 79, _, _, 76, _, 74, _, _]] }),
  // The Dictator: D minor at 122, the hook is a brass stab riff, a snare roll every fourth bar
  film_dictator: phonkTrack({ sd: sd4(138), inst: "brass", hookV: 1.5, len: 1.2, drive: false, chords: [[50, 53, 57], [46, 50, 53], [50, 53, 57], [45, 49, 52]],
    hook: [[62, _, 62, 62, _, 62, _, _, 62, _, 62, 62, 65, _, 64, _], [62, _, 62, 62, _, 62, _, _, 69, _, 67, _, 65, _, 64, _]],
    extra: ({ s, t, sd, bus, bar }) => { if (bar % 4 === 3 && s === 12) roll(t, sd * 4, bus, 0.6, 8); } }),
  // The One: D major at 138, wide cowbell hook, everything bright
  film_theOne: phonkTrack({ sd: sd4(150), inst: "cowbell", hookV: 1.2, chords: [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]],
    hook: [[62, _, 69, _, 74, _, 69, _, 62, _, 69, _, 76, _, 74, _], [61, _, 66, _, 69, _, 66, _, 64, _, _, 62, _, 61, _, _]],
    extra: ({ s, t, sd, bus, bar }) => { if (bar % 4 === 3 && s === 0) swell(t, bus, 0.5, sd * 16); } }),
  // Sword of Death: C minor with the dark flat second, 132, low choir, a bell tolls every four bars
  film_swordOfDeath: phonkTrack({ sd: sd4(145), bed: "wind", inst: "cowbell", hookV: 1.3, pad: "choir", padV: 0.45, chords: [[48, 51, 55], [49, 53, 56], [44, 48, 51], [43, 47, 50]],
    hook: [[72, _, _, 73, _, _, 72, _, 67, _, 68, _, 67, _, 63, _], [72, _, _, 73, _, _, 75, _, 73, _, 72, _, 68, _, 67, _]],
    extra: ({ s, t, bus, bar }) => { if (s === 0 && bar % 4 === 0) I.bell(t, 36, 2.5, 0.8, bus); } }),
});

Object.assign(TRACKS, SCORES);
Object.assign(TRACK_GAIN, { film_king: 0.55, film_kingAsleep: 0.9, film_worldbreaker: 0.5, film_warden: 0.62, film_blackbeard: 0.62, film_you: 0.6, film_swordOfLife: 0.66, film_swordOfDeath: 0.6, film_godComplex: 0.7, film_dictator: 0.62, film_theOne: 0.64 });
function startTrack(name, lvl = 0, key = 0, fade = 1.6) {
  if (!ac) return;
  if (cur && cur.name === name) { cur.lvl = lvl; cur.key = key; return; }
  const t = ac.currentTime;
  if (cur) { const old = cur; old.gain.gain.setTargetAtTime(0.0001, t, fade / 3); old.stopBed?.(); setTimeout(() => { try { old.gain.disconnect(); } catch {} }, fade * 1000 + 2500); }
  const tr = TRACKS[name]; if (!tr) { cur = null; return; }
  const gain = ac.createGain(); gain.gain.setValueAtTime(0.0001, t); gain.gain.setTargetAtTime(1, t, fade / 3); gain.connect(musicBus);
  const g2 = ac.createGain(); g2.gain.value = TRACK_GAIN[name] ?? 1; g2.connect(tr.chain ? tr.chain(gain) : gain); // notes go here; the bed goes straight into `gain`
  cur = { name, tr, gain, bus: g2, lvl, key, stopBed: tr.bed ? bed(tr.bed, gain) : null };
  nextT = t + 0.08; step = 0;
}
function tick() {
  if (!ac || !cur || ac.state !== "running") return;
  const now = ac.currentTime;
  if (nextT < now - 0.25) nextT = now + 0.05; // the tab was asleep: pick up from here instead of catching up
  while (nextT < now + 0.14) {
    const tr = cur.tr, sd = tr.sd, swing = tr.swing && step % 4 === 2 ? tr.swing * sd : 0;
    try { tr.play(step, nextT + swing, sd, cur.bus, cur.lvl, cur.key); } catch (e) { console.warn("music:", e); }
    step++; nextT += sd;
  }
}
// Where you are decides the music (game.js works this out each frame; nothing happens if it's the same).
let forced = null;
export function _force(name, lvl = 0) { forced = name; if (name) startTrack(name, lvl, 0, 0.2); } // tests only
export function setZone(name, lvl = 0) {
  zoneName = name; zoneLvl = lvl;
  if (!ac || film || forced) return;
  startTrack(name, lvl);
}

// ---------------------------------------------------------------- sound effects
// All short. `vol` 0..1 (distance), `pan` -1..1.
const SFX = {
  click: (t) => voice({ t, f: 1500, dur: 0.03, waves: [["sine", 1, 0, 1], ["triangle", 2, 0, 0.4]], peak: 0.14, dec: 0.02, sus: 0.01, rel: 0.03, bus: sfxBus, rev: 0 }),
  open: (t) => { noiseHit({ t, dur: 0.18, peak: 0.08, cut: 900, sweepTo: 3000, q: 1 }); voice({ t: t + 0.04, f: 880, dur: 0.1, peak: 0.07, dec: 0.1, sus: 0.1, rel: 0.15, bus: sfxBus, rev: 0.2 }); },
  coin: (t) => { voice({ t, f: 1320, dur: 0.06, waves: [["square", 1, 0, 0.5], ["sine", 1, 0, 1]], peak: 0.09, dec: 0.08, sus: 0.2, rel: 0.1, bus: sfxBus, rev: 0.15 }); voice({ t: t + 0.07, f: 1760, dur: 0.18, waves: [["square", 1, 0, 0.5], ["sine", 1, 0, 1]], peak: 0.09, dec: 0.2, sus: 0.2, rel: 0.25, bus: sfxBus, rev: 0.2 }); },
  buy: (t) => { SFX.coin(t); [76, 79, 84].forEach((m, i) => I.bell(t + 0.12 + i * 0.07, m, 0.3, 0.9, sfxBus)); },
  error: (t) => voice({ t, f: 140, dur: 0.18, waves: [["square", 1, 0, 1]], peak: 0.06, dec: 0.1, sus: 0.6, rel: 0.08, cut: 900, bus: sfxBus, rev: 0 }),
  levelUp: (t) => { [72, 76, 79, 84, 88].forEach((m, i) => I.bell(t + i * 0.08, m, 0.5, 1.2, sfxBus)); swell(t, sfxBus, 0.8, 0.5); [60, 64, 67].forEach((m) => I.pad(t + 0.4, m, 1.2, 2.5, sfxBus)); },
  notify: (t) => { I.bell(t, 84, 0.3, 0.9, sfxBus); I.bell(t + 0.1, 88, 0.4, 0.8, sfxBus); },
  swing: (t, p) => swish(t, p, 1),
  jab: (t, p) => noiseHit({ t, dur: 0.09, peak: 0.24, cut: 1400, sweepTo: 4200, q: 1.6, pan: p, rev: 0.02 }),
  hit: (t, p) => { kick(t, sfxBus, 0.5, 70, 0.15); noiseHit({ t, dur: 0.08, peak: 0.3, cut: 2200, q: 0.8, pan: p, rev: 0.05 }); },
  hurt: (t) => { kick(t, sfxBus, 0.55, 55, 0.25); voice({ t, f: 300, glide: 140, dur: 0.12, waves: [["sawtooth", 1, 0, 1]], peak: 0.06, dec: 0.1, sus: 0.3, rel: 0.1, cut: 1200, bus: sfxBus, rev: 0.05 }); },
  block: (t, p) => metal(t, p, 0.8),
  parry: (t, p) => { metal(t, p, 1.2); voice({ t, f: 2600, dur: 0.3, peak: 0.05, dec: 0.3, sus: 0.2, rel: 0.4, bus: sfxBus, rev: 0.4, pan: p }); },
  death: (t) => { voice({ t, f: 330, glide: 80, dur: 0.9, waves: [["sawtooth", 1, 0, 1], ["sawtooth", 1.01, 0, 1]], peak: 0.07, dec: 0.6, sus: 0.6, rel: 0.4, cut: 900, bus: sfxBus, rev: 0.4 }); kick(t, sfxBus, 0.7, 35, 0.8); },
  respawn: (t) => { swell(t, sfxBus, 0.6, 0.45); [67, 71, 74, 79].forEach((m, i) => I.bell(t + 0.3 + i * 0.05, m, 0.4, 0.9, sfxBus)); },
  kill: (t) => { noiseHit({ t, dur: 0.12, peak: 0.18, cut: 3000, q: 0.6 }); voice({ t, f: 660, glide: 990, dur: 0.12, peak: 0.07, dec: 0.1, sus: 0.3, rel: 0.1, bus: sfxBus, rev: 0.2 }); },
  fireball: (t, p) => { noiseHit({ t, dur: 0.45, peak: 0.15, cut: 300, sweepTo: 1800, q: 0.7, pan: p, rev: 0.2 }); for (let i = 0; i < 6; i++) noiseHit({ t: t + 0.05 + Math.random() * 0.3, dur: 0.03, peak: 0.07, cut: 3500, q: 2, pan: p, rev: 0 }); },
  throw: (t, p) => { noiseHit({ t, dur: 0.3, peak: 0.12, cut: 2000, sweepTo: 700, q: 2, pan: p }); metal(t + 0.02, p, 0.3); },
  lightning: (t, p) => { noiseHit({ t, dur: 0.25, peak: 0.35, cut: 4000, ftype: "highpass", q: 0.5, pan: p, rev: 0.3 }); voice({ t, f: 90, waves: [["sawtooth", 1, 0, 1]], glide: 40, dur: 0.6, peak: 0.12, dec: 0.5, sus: 0.2, rel: 0.5, cut: 600, bus: sfxBus, rev: 0.4, pan: p }); },
  thunder: (t) => { SFX.lightning(t, 0); noiseHit({ t: t + 0.1, dur: 2.2, peak: 0.25, cut: 180, ftype: "lowpass", q: 0.5, rev: 0.4 }); },
  shield: (t, p) => voice({ t, f: 520, glide: 780, dur: 0.4, waves: [["sine", 1, 0, 1], ["sine", 1.5, 0, 0.5]], peak: 0.08, dec: 0.3, sus: 0.4, rel: 0.3, bus: sfxBus, rev: 0.4, pan: p, vib: 15, vibRate: 9 }),
  flame: (t, p) => noiseHit({ t, dur: 0.5, peak: 0.16, cut: 500, sweepTo: 1300, q: 0.6, pan: p, rev: 0.15 }),
  meteor: (t, p) => { voice({ t, f: 1800, glide: 200, dur: 0.5, peak: 0.06, dec: 0.5, sus: 0.8, rel: 0.1, bus: sfxBus, rev: 0.2, pan: p }); SFX.boom(t + 0.5, p, 0.8); },
  dash: (t, p) => noiseHit({ t, dur: 0.22, peak: 0.16, cut: 800, sweepTo: 5000, q: 1.2, pan: p, rev: 0.1 }),
  snare: (t, p) => { metal(t, p, 0.4); noiseHit({ t, dur: 0.3, peak: 0.08, cut: 1200, q: 3, pan: p }); },
  static: (t, p) => { for (let i = 0; i < 10; i++) noiseHit({ t: t + i * 0.03, dur: 0.02, peak: 0.1, cut: 5000, ftype: "highpass", pan: p, rev: 0 }); },
  gale: (t, p) => noiseHit({ t, dur: 0.7, peak: 0.14, cut: 400, sweepTo: 1600, q: 3, pan: p, rev: 0.2, a: 0.15 }),
  gravity: (t, p) => voice({ t, f: 90, glide: 45, dur: 0.8, waves: [["sine", 1, 0, 1], ["sawtooth", 1, 0, 0.3]], peak: 0.22, dec: 0.6, sus: 0.4, rel: 0.4, cut: 500, bus: sfxBus, rev: 0.3, pan: p, vib: 60, vibRate: 7 }),
  rift: (t, p) => voice({ t, f: 400, glide: 1400, dur: 0.35, waves: [["sawtooth", 1, 0, 1]], peak: 0.07, dec: 0.3, sus: 0.3, rel: 0.2, cut: 2500, q: 6, bus: sfxBus, rev: 0.3, pan: p }),
  sanctuary: (t, p) => [60, 64, 67, 72].forEach((m, i) => I.bell(t + i * 0.05, m, 0.6, 0.8, sfxBus)),
  heal: (t, p) => { I.bell(t, 79, 0.3, 0.7, sfxBus); I.bell(t + 0.08, 84, 0.4, 0.6, sfxBus); },
  zap: (t, p) => voice({ t, f: 1200, glide: 300, dur: 0.15, waves: [["square", 1, 0, 1]], peak: 0.04, dec: 0.1, sus: 0.3, rel: 0.05, bus: sfxBus, rev: 0.05, pan: p }),
  eliteCast: (t, p) => voice({ t, f: 200, glide: 600, dur: 0.6, waves: [["sawtooth", 1, -10, 0.6], ["sawtooth", 1, 10, 0.6]], peak: 0.06, dec: 0.4, sus: 0.6, rel: 0.2, cut: 1500, q: 4, bus: sfxBus, rev: 0.3, pan: p }),
  summon: (t, p) => { swell(t, sfxBus, 0.5, 0.4); I.bell(t + 0.4, 60, 0.6, 0.9, sfxBus); },
  roar: (t, p, v = 1) => { voice({ t, f: 70, glide: 55, dur: 1.0, waves: [["sawtooth", 1, -15, 1], ["sawtooth", 1.5, 15, 0.6]], peak: 0.13 * v, a: 0.08, dec: 0.5, sus: 0.7, rel: 0.4, cut: 500, q: 2, bus: sfxBus, rev: 0.4, pan: p, vib: 40, vibRate: 11 }); noiseHit({ t, dur: 1.0, peak: 0.08 * v, cut: 400, q: 1, pan: p, rev: 0.3, a: 0.1 }); },
  boom: (t, p, v = 0.75) => { kick(t, sfxBus, 0.9 * v, 26 + Math.random() * 10, 1.0); noiseHit({ t, dur: 0.9, peak: 0.3 * v, cut: 400, ftype: "lowpass", q: 0.4, pan: p, rev: 0.5 }); noiseHit({ t, dur: 0.15, peak: 0.2 * v, cut: 2500, q: 0.5, pan: p, rev: 0.2 }); },
  slash: (t, p) => { swish(t - 0.03, p, 1.5); kick(t + 0.02, sfxBus, 0.45, 60 + Math.random() * 40, 0.16); noiseHit({ t: t + 0.02, dur: 0.12, peak: 0.25, cut: 1800 + Math.random() * 1500, q: 0.8, pan: p, rev: 0.2 }); metal(t + 0.03, p, 0.7); },
  clash: (t, p) => { metal(t, p, 1.4); noiseHit({ t, dur: 0.1, peak: 0.24, cut: 2400 + Math.random() * 1800, q: 0.6, pan: p, rev: 0.35 }); kick(t, sfxBus, 0.3, 90, 0.08); },
  // blades locked: a grinding scrape under the sparks
  grind: (t, p) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ac.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 9; f.frequency.setValueAtTime(2600, t); f.frequency.linearRampToValueAtTime(3400, t + 0.5); f.frequency.linearRampToValueAtTime(2300, t + 1.0); const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.08); g.gain.setValueAtTime(0.09, t + 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); s.connect(f); f.connect(g); send(g, sfxBus, 0.3); s.start(t, Math.random()); s.stop(t + 1.2); },
  // everyone getting out of the way: a few quick feet and swishes
  dodge: (t, p) => { for (let k = 0; k < 3; k++) { swish(t + k * 0.05 + Math.random() * 0.03, (Math.random() * 2 - 1) * 0.6, 0.55); noiseHit({ t: t + k * 0.06, dur: 0.05, peak: 0.08, cut: 500 + Math.random() * 300, q: 1, pan: p, rev: 0.05 }); } },
  // a finishing hit: everything at once, with the floor dropping out under it
  heavy: (t, p) => { SFX.slash(t, p); subdrop(t, 0.9); kick(t, sfxBus, 0.9, 32, 0.6); crash(t, sfxBus, 0.5); },
  dropHit: (t) => { kick(t, sfxBus, 1, 30, 0.9); subdrop(t, 1, 1.2); crash(t, sfxBus, 0.7); noiseHit({ t, dur: 0.4, peak: 0.2, cut: 400, ftype: "lowpass", rev: 0.5 }); },
  quake: (t) => { noiseHit({ t, dur: 1.4, peak: 0.2, cut: 120, ftype: "lowpass", q: 0.7, rev: 0.3, a: 0.3 }); subdrop(t, 0.6, 1.4); },
  shing: (t, p) => { for (const [r, l] of [[1, 1], [2.02, 0.5], [3.1, 0.25]]) voice({ t, f: 2100 * r, dur: 0.6, waves: [["sine", 1, 0, 1]], peak: 0.05 * l, a: 0.002, dec: 0.6, sus: 0.2, rel: 0.6, bus: sfxBus, rev: 0.5, pan: p }); noiseHit({ t, dur: 0.25, peak: 0.08, cut: 6000, sweepTo: 9000, ftype: "highpass", pan: p, rev: 0.3 }); },
  clatter: (t, p) => { for (let k = 0; k < 4; k++) metal(t + k * 0.09 + Math.random() * 0.03, p, 0.6 - k * 0.12, 420 + Math.random() * 200); kick(t, sfxBus, 0.25, 110, 0.06); },
  clink: (t, p) => { metal(t, p, 0.8, 900); metal(t + 0.16, p, 0.45, 950); kick(t, sfxBus, 0.35, 70, 0.2); },
  vs: (t) => { kick(t, sfxBus, 1, 34, 0.7); noiseHit({ t, dur: 0.5, peak: 0.25, cut: 900, ftype: "lowpass", rev: 0.4 }); metal(t, 0, 1.1, 480); crash(t, sfxBus, 0.5); },
  lock: (t, p) => voice({ t, f: 1760, dur: 0.05, waves: [["square", 1, 0, 1]], peak: 0.035, dec: 0.04, sus: 0.4, rel: 0.03, bus: sfxBus, rev: 0.1, pan: p }),
  whoosh: (t, p) => noiseHit({ t, dur: 0.35, peak: 0.14, cut: 500, sweepTo: 3000, q: 1, pan: p, rev: 0.2, a: 0.12 }),
  riser: (t) => { swell(t, sfxBus, 1, 0.9); voice({ t, f: 200, glide: 1200, dur: 0.9, waves: [["sawtooth", 1, -10, 0.5], ["sawtooth", 1, 10, 0.5]], peak: 0.04, a: 0.5, dec: 0.4, sus: 1, rel: 0.05, cut: 3000, bus: sfxBus, rev: 0.3 }); },
  stab: (t) => { swish(t - 0.05, 0, 1.4); SFX.boom(t, 0, 1.2); metal(t, 0, 1.5); crash(t, sfxBus, 0.8); subdrop(t, 0.9); },
  impact: (t) => { SFX.boom(t, 0, 1.4); crash(t, sfxBus, 1); noiseHit({ t, dur: 0.05, peak: 0.4, cut: 5000, ftype: "highpass" }); subdrop(t, 1, 1.1); },
  shatter: (t) => { for (let i = 0; i < 14; i++) noiseHit({ t: t + i * 0.025 + Math.random() * 0.03, dur: 0.12, peak: 0.08, cut: 3000 + Math.random() * 5000, q: 8, rev: 0.4 }); SFX.boom(t, 0, 0.6); },
  crownOn: (t) => { [72, 76, 79, 84].forEach((m, i) => I.bell(t + i * 0.06, m, 0.7, 1, sfxBus)); [60, 64, 67, 72].forEach((m) => I.choir(t + 0.1, m, 1.6, 1.4, sfxBus)); crash(t, sfxBus, 0.6); },
  title: (t) => { [48, 55, 60, 64, 67].forEach((m) => I.brass(t, m, 1.0, 1.4, sfxBus)); kick(t, sfxBus, 0.9, 32, 1.2); crash(t, sfxBus, 0.8); },
  victory: (t) => { [60, 64, 67, 72, 76].forEach((m) => I.brass(t, m, 1.6, 1.2, sfxBus)); [48, 55, 60].forEach((m) => I.choir(t, m + 12, 2.2, 1.2, sfxBus)); crash(t, sfxBus, 1); kick(t, sfxBus, 1, 30, 1.2); },
  cannon: (t, p, v = 1) => { kick(t, sfxBus, 0.8 * v, 35, 0.6); noiseHit({ t, dur: 0.6, peak: 0.25 * v, cut: 700, ftype: "lowpass", q: 0.5, pan: p, rev: 0.4 }); noiseHit({ t, dur: 0.08, peak: 0.25 * v, cut: 3000, q: 0.5, pan: p }); },
  splash: (t, p, v = 1) => { noiseHit({ t, dur: 0.5, peak: 0.2 * v, cut: 1500, sweepTo: 400, q: 0.5, pan: p, rev: 0.2, a: 0.01 }); for (let i = 0; i < 4; i++) voice({ t: t + 0.05 + i * 0.05, f: 900 + Math.random() * 900, glide: 1500, dur: 0.04, peak: 0.03 * v, dec: 0.04, sus: 0.1, rel: 0.04, bus: sfxBus, rev: 0.2, pan: p }); },
  shipHit: (t, p, v = 1) => { kick(t, sfxBus, 0.5 * v, 60, 0.3); for (let i = 0; i < 5; i++) noiseHit({ t: t + i * 0.02, dur: 0.06, peak: 0.12 * v, cut: 900 + i * 300, q: 4, pan: p, rev: 0.2 }); },
  sink: (t, p) => { voice({ t, f: 140, glide: 50, dur: 1.5, waves: [["sawtooth", 1, 0, 1]], peak: 0.06, dec: 1, sus: 0.6, rel: 0.5, cut: 400, bus: sfxBus, rev: 0.4, pan: p }); SFX.splash(t + 0.3, p, 1.5); },
  fishCatch: (t) => { voice({ t, f: 300, glide: 900, dur: 0.12, peak: 0.1, dec: 0.1, sus: 0.3, rel: 0.1, bus: sfxBus, rev: 0.2 }); [79, 84, 88].forEach((m, i) => I.bell(t + 0.1 + i * 0.06, m, 0.3, 0.8, sfxBus)); },
  chest: (t) => { voice({ t, f: 180, glide: 120, dur: 0.3, waves: [["sawtooth", 1, 0, 1]], peak: 0.04, dec: 0.2, sus: 0.5, rel: 0.1, cut: 800, q: 6, bus: sfxBus, rev: 0.1 }); SFX.buy(t + 0.25); },
  glitch: (t, p) => { for (let i = 0; i < 6; i++) voice({ t: t + i * 0.035, f: 200 + Math.random() * 1600, dur: 0.025, waves: [["square", 1, 0, 1]], peak: 0.05, dec: 0.02, sus: 0.5, rel: 0.01, bus: sfxBus, rev: 0, pan: p }); },
  // enemies: the red wind-up before a hit, and the bigger casts
  windup: (t, p) => voice({ t, f: 520, glide: 760, dur: 0.12, waves: [["triangle", 1, 0, 1]], peak: 0.11, dec: 0.1, sus: 0.4, rel: 0.06, bus: sfxBus, rev: 0.05, pan: p }),
  bossCast: (t, p) => { voice({ t, f: 110, glide: 220, dur: 0.7, waves: [["sawtooth", 1, -12, 0.6], ["sawtooth", 1, 12, 0.6]], peak: 0.15, a: 0.2, dec: 0.4, sus: 0.7, rel: 0.2, cut: 900, q: 3, bus: sfxBus, rev: 0.3, pan: p }); swell(t, sfxBus, 0.4, 0.6); },
  // the one-time abilities
  domain: (t) => { SFX.boom(t, 0, 1.2); voice({ t, f: 55, dur: 3.0, waves: [["sine", 1, 0, 1], ["sine", 1.5, 0, 0.4], ["sine", 2.01, 0, 0.2]], peak: 0.22, a: 0.6, dec: 1, sus: 0.9, rel: 0.6, bus: sfxBus, rev: 0.6 }); [84, 88, 91, 96].forEach((m, i) => I.bell(t + 0.3 + i * 0.12, m, 1.2, 0.6, sfxBus)); [48, 55, 63].forEach((m) => I.choir(t + 0.2, m, 2.6, 1, sfxBus)); },
  petrify: (t, p) => { for (let i = 0; i < 8; i++) noiseHit({ t: t + i * 0.03, dur: 0.05, peak: 0.12, cut: 600 + i * 120, q: 6, pan: p, rev: 0.2 }); kick(t, sfxBus, 0.5, 50, 0.3); },
  elites: (t, p) => [8, 270, 38, 188, 25].forEach((_, i) => { voice({ t: t + i * 0.11, f: 200 + i * 60, glide: 800 + i * 160, dur: 0.5, waves: [["sawtooth", 1, -8, 0.5], ["sawtooth", 1, 8, 0.5]], peak: 0.04, dec: 0.3, sus: 0.6, rel: 0.3, cut: 2500, bus: sfxBus, rev: 0.5, pan: p }); I.bell(t + i * 0.11 + 0.45, 72 + i * 3, 0.5, 0.6, sfxBus); }),
  soul: (t, p) => { SFX.slash(t, p); voice({ t: t + 0.2, f: 600, glide: 300, dur: 1.6, waves: [["sine", 1, 0, 1], ["sine", 1.5, 0, 0.5]], peak: 0.07, a: 0.3, dec: 0.5, sus: 0.8, rel: 0.5, bus: sfxBus, rev: 0.6, pan: p, vib: 30, vibRate: 6 }); },
  theOne: (t) => { SFX.boom(t, 0, 1.5); crash(t, sfxBus, 1); [48, 55, 60, 64, 67].forEach((m) => I.choir(t, m + 12, 1.8, 1.4, sfxBus)); },
};
// Metal on metal. The pitch and the overtones move a little every time, so no two clangs are the same.
function metal(t, p = 0, v = 1, base = 0) {
  const f0 = base || 560 + Math.random() * 300;
  for (const [r, l] of [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.9, 0.2]]) voice({ t, f: f0 * r * (1 + (Math.random() - 0.5) * 0.06), dur: 0.05, waves: [["sine", 1, 0, 1]], peak: 0.05 * v * l, a: 0.001, dec: 0.2 + Math.random() * 0.12, sus: 0.05, rel: 0.3 + Math.random() * 0.15, bus: sfxBus, rev: 0.3, pan: p });
}
// A blade through the air. Every one is different: length, pitch, which way the pitch moves, and now and then
// a thin whistle off the edge.
function swish(t, p = 0, v = 1) {
  const up = Math.random() < 0.7, lo = 350 + Math.random() * 600, hi = 2200 + Math.random() * 3600, dur = 0.11 + Math.random() * 0.15;
  noiseHit({ t, dur, peak: (0.2 + Math.random() * 0.1) * v, cut: up ? lo : hi, sweepTo: up ? hi : lo, q: 0.7 + Math.random() * 1.6, pan: p + (Math.random() - 0.5) * 0.3, rev: 0.05 + Math.random() * 0.1, a: 0.01 + Math.random() * 0.03 });
  noiseHit({ t: t + dur * 0.3, dur: dur * 0.6, peak: 0.07 * v, cut: 5000 + Math.random() * 3000, ftype: "highpass", q: 0.5, pan: p, rev: 0.05 });
  if (Math.random() < 0.35) { const f = 900 + Math.random() * 900; voice({ t, f, glide: f * (up ? 1.6 : 0.6), dur: dur * 0.8, waves: [["sine", 1, 0, 1]], peak: 0.025 * v, a: 0.02, dec: dur, sus: 0.5, rel: 0.05, bus: sfxBus, rev: 0.15, pan: p }); }
}
// The floor dropping out: a deep falling sine under the big hits.
function subdrop(t, v = 1, len = 0.9) { const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.45 * v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); send(g, sfxBus, 0); o.start(t); o.stop(t + len + 0.05); }
let lastPlay = new Map();
export function sfx(name, o = {}) {
  if (!ac || ac.state !== "running" || settings.muted) return;
  const fn = SFX[name]; if (!fn) return;
  const vol = o.vol ?? 1; if (vol < 0.04) return;
  const now = ac.currentTime, last = lastPlay.get(name) || 0;
  if (now - last < (o.gap ?? 0.035)) return; // the same sound piling up on one frame just gets louder, not better
  lastPlay.set(name, now);
  // distance: play through a gain set to `vol`
  if (Math.abs(vol - 1) > 0.02) { const g = ac.createGain(); g.gain.value = vol; g.connect(sfxBusReal); const saved = sfxBus; try { swapBus(g); fn(now + (o.delay || 0), o.pan || 0, o.v); } finally { swapBus(saved); } return; }
  fn(now + (o.delay || 0), o.pan || 0, o.v);
}
// Effects are written against sfxBus; to play one quieter we point that name at a quieter gain for the call.
function swapBus(g) { sfxBus = g; }
export function _sfxNames() { return Object.keys(SFX); }

// ---------------------------------------------------------------- the films
// Each film has its own score (SCORES above): a build-up, the full band on the first big moment ("drop"), and the
// win. The release has the adventure theme. World music fades out underneath and comes back after.
const FILM_KEY = { king: 0, kingAsleep: 5, worldbreaker: -2, warden: 1, blackbeard: -4, you: 3, swordOfLife: 2, swordOfDeath: -1, godComplex: 4, dictator: -3, theOne: 5 };
export function filmStart(kind) {
  unlock(); if (!ac) return;
  film = { kind };
  if (kind === "release") startTrack("epic", 0, 0, 0.6);
  else if (TRACKS[`film_${kind}`]) startTrack(`film_${kind}`, 0, 0, 0.6); // every film has its own score
  else startTrack("fight", 0, FILM_KEY[kind] || 0, 0.6);
  if (kind === "kingAsleep") { if (cur) cur.lvl = 0; }
}
export function filmCue(name) {
  if (!ac || !film) return;
  if (name === "drop" && cur) { cur.lvl = 1; if (cur.tr.phonk) { step = 0; nextT = ac.currentTime + 0.01; sfx("dropHit", { gap: 0 }); } return; } // phonk edit: the beat drops on the frame
  if (name === "climax" && cur && (film.kind === "release" || film.kind === "ascension")) { cur.lvl = 2; return; }
  if (name === "victory") { sfx("victory", { gap: 0, vol: filmVol("victory") }); if (cur) cur.lvl = 2; return; }
  sfx(name, { gap: 0.02, vol: filmVol(name) });
  // the music ducks under every hit so the hit cuts through (deeper and longer for the big ones)
  if (cur) { const big = name in FILM_HIT_VOL || name === "boom" || name === "shatter", g = cur.gain.gain, t = ac.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t); g.linearRampToValueAtTime(big ? 0.3 : 0.45, t + 0.015); g.setTargetAtTime(1, t + (big ? 0.2 : 0.09), big ? 0.18 : 0.09); }
}
const FILM_HIT_VOL = { victory: 1.1, title: 1.1, crownOn: 1.1, impact: 1.3, stab: 1.3, heavy: 1.6, vs: 1.3, theOne: 1.2 };
const filmVol = (name) => FILM_HIT_VOL[name] ?? (SWORDY.has(name) ? 2.8 : 1.7); // swings, clashes and the rest: well above the music in a film
const SWORDY = new Set(["swing", "slash", "clash", "parry", "dodge", "whoosh", "block", "grind", "clatter", "clink", "shing"]);
export function filmEnd() {
  if (!film) return; film = null;
  if (ac && zoneName) startTrack(zoneName, zoneLvl, 0, 2.4);
}
// Tools only (not used by the game): render a track to sound offline, faster than real time, for previews.
// cues: [[seconds, sfxName]] to drop effects in on top (e.g. a film's hits).
export async function _render(name, lvl = 1, seconds = 12, cues = [], sr = 44100, film = null) {
  const keep = { ac, master, comp, musicBus, sfxBus, sfxBusReal, musicRev, sfxRev, noiseBuf };
  ac = new OfflineAudioContext(2, Math.ceil(sr * seconds), sr); graph();
  musicBus.gain.value = 0.6 * 0.8 * LOUDER; sfxBusReal.gain.value = 0.6 * 0.45 * LOUDER;
  const tr = TRACKS[name], g = ac.createGain(); g.connect(musicBus); const g2 = ac.createGain(); g2.gain.value = TRACK_GAIN[name] ?? 1; g2.connect(tr.chain ? tr.chain(g) : g);
  if (tr.bed) bed(tr.bed, g);
  if (film) {
    // play it the way a film does: the cues set the level, the drop restarts the bar on a phonk track, the hits
    // play at their film volume and the music ducks under each one
    const lv = (t) => { let L = 0; for (const [ct, nm] of film) { if (ct > t) break; if (nm === "drop") L = Math.max(L, 1); if (nm === "climax" && name === "epic") L = 2; if (nm === "victory") L = 2; } return L; };
    const drop = film.find((q) => q[1] === "drop")?.[0] ?? Infinity;
    for (let i = 0, t = 0.05; t < seconds - 0.2; i++, t += tr.sd) {
      if (tr.phonk && t < drop && t + tr.sd > drop) { t = drop + 0.01; i = 0; }
      const sw = tr.swing && i % 4 === 2 ? tr.swing * tr.sd : 0; tr.play(i, t + sw, tr.sd, g2, lv(t), 0);
    }
    for (const [ct, nm] of film) {
      if (nm === "drop" || nm === "climax") { if (nm === "drop" && tr.phonk) SFX.dropHit(ct, 0); continue; }
      const v = filmVol(nm), sg = ac.createGain(); sg.gain.value = v; sg.connect(sfxBusReal);
      const saved = sfxBus; sfxBus = sg; try { if (!globalThis.__noFilmSfx) SFX[nm]?.(ct, 0); } finally { sfxBus = saved; }
      const big = nm in FILM_HIT_VOL || nm === "boom" || nm === "shatter" || nm === "victory";
      g.gain.setValueAtTime(1, ct); g.gain.linearRampToValueAtTime(big ? 0.3 : 0.45, ct + 0.015); g.gain.setTargetAtTime(1, ct + (big ? 0.2 : 0.09), big ? 0.18 : 0.09);
    }
  } else {
    const lvlAt = typeof lvl === "function" ? lvl : () => lvl;
    for (let i = 0, t = 0.05; t < seconds - 0.2; i++, t += tr.sd) { const sw = tr.swing && i % 4 === 2 ? tr.swing * tr.sd : 0; tr.play(i, t + sw, tr.sd, g2, lvlAt(t), 0); }
    for (const [t, nm] of cues) if (SFX[nm] && t < seconds) SFX[nm](t, 0);
  }
  const buf = await ac.startRendering();
  ({ ac, master, comp, musicBus, sfxBus, sfxBusReal, musicRev, sfxRev, noiseBuf } = keep);
  return [buf.getChannelData(0), buf.getChannelData(1)];
}
export const _test = { TRACKS: Object.keys(TRACKS), SFX: Object.keys(SFX) };
// For tests: loudness of the music and of the effects right now (RMS after their volume settings).
let meters = null;
export function _meter() {
  if (!ac) return null;
  if (!meters) { meters = {}; for (const [k, bus] of [["music", musicBus], ["sfx", sfxBusReal]]) { const an = ac.createAnalyser(); an.fftSize = 2048; bus.connect(an); meters[k] = an; } }
  const out = {}; for (const [k, an] of Object.entries(meters)) { const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let sum = 0, pk = 0; for (const v of d) { sum += v * v; pk = Math.max(pk, Math.abs(v)); } out[k] = { rms: Math.sqrt(sum / d.length), peak: pk }; }
  out.track = cur?.name || null; out.state = ac.state; return out;
}
