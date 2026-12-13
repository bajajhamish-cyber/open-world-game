// Open World sound. Every note and every sound effect is made here in the browser with Web Audio:
// nothing to download, nothing on the server. Music changes with where you are (land, shallow sea, deep sea,
// each part of the Caverns, Null Isle); the films get their own music; effects follow what happens in the game.
const LS = "ow_audio_v1";
const DEFAULTS = { music: 0.6, sfx: 0.6, muted: false };
let ac = null, master, comp, musicBus, sfxBus, sfxBusReal, musicRev, sfxRev, noiseBuf;
const settings = (() => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(LS) || "{}") }; } catch { return { ...DEFAULTS }; } })();

export function getSettings() { return { ...settings }; }
export function setSettings(p) { Object.assign(settings, p); try { localStorage.setItem(LS, JSON.stringify(settings)); } catch {} applyVolumes(); }
function applyVolumes() {
  if (!ac) return; const t = ac.currentTime;
  master.gain.setTargetAtTime(settings.muted ? 0 : 1, t, 0.05);
  musicBus.gain.setTargetAtTime(settings.music * 0.8, t, 0.1);
  sfxBusReal.gain.setTargetAtTime(settings.sfx * 0.45, t, 0.05); // effects sit under the music, not on top of it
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
  comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(ac.destination);
  master = ac.createGain(); master.connect(comp);
  musicBus = ac.createGain(); musicBus.connect(master);
  sfxBus = sfxBusReal = ac.createGain(); sfxBus.connect(master);
  musicRev = ac.createConvolver(); musicRev.buffer = impulse(2.8, 2.4); musicRev.connect(musicBus);
  sfxRev = ac.createConvolver(); sfxRev.buffer = impulse(1.8, 2.6); sfxRev.connect(sfxBus);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  applyVolumes();
  setInterval(tick, 25);
}

// ---------------------------------------------------------------- building blocks
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function send(node, bus, rev) {
  node.connect(bus);
  if (rev > 0) { const g = ac.createGain(); g.gain.value = rev; node.connect(g); g.connect(bus === sfxBus ? sfxRev : musicRev); }
}
// One note: oscillators -> amp envelope -> optional filter -> optional pan -> bus (+ reverb).
function voice(o) {
  const { t, f, dur = 0.3, waves = [["sine", 1, 0, 1]], peak = 0.3, a = 0.005, dec = 0.2, sus = 0.5, rel = 0.25, cut = 0, q = 0.7, cutEnv = 0, ftype = "lowpass",
    bus = musicBus, rev = 0.2, glide = 0, pan = 0, vib = 0, vibRate = 5 } = o;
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
    const os = ac.createOscillator(); os.type = w; os.frequency.setValueAtTime(f * mul, t); if (det) os.detune.value = det;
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
  pluck: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: Math.min(d, 0.3), waves: [["triangle", 1, 0, 1], ["sawtooth", 1, 5, 0.25]], peak: 0.16 * v, a: 0.002, dec: 0.25, sus: 0.08, rel: 0.35, cut: 900, cutEnv: 2600, bus, rev: 0.3 }),
  marimba: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: 0.12, waves: [["sine", 1, 0, 1], ["sine", 4, 0, 0.2]], peak: 0.17 * v, a: 0.001, dec: 0.15, sus: 0.02, rel: 0.2, bus, rev: 0.25 }),
  accordion: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["square", 1, 0, 0.5], ["sawtooth", 1, 9, 0.5], ["sawtooth", 2, -6, 0.15]], peak: 0.06 * v, a: 0.02, dec: 0.15, sus: 0.8, rel: 0.12, cut: 1700, q: 0.8, bus, rev: 0.25, vib: 7, vibRate: 5.5 }),
  pad: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -9, 0.5], ["sawtooth", 1, 9, 0.5], ["triangle", 0.5, 0, 0.4]], peak: 0.045 * v, a: Math.min(1.2, d * 0.3), dec: 0.5, sus: 0.9, rel: 1.2, cut: 900, q: 0.5, bus, rev: 0.6 }),
  choir: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -7, 0.5], ["sawtooth", 1, 7, 0.5]], peak: 0.07 * v, a: Math.min(0.8, d * 0.3), dec: 0.4, sus: 0.9, rel: 1.0, cut: 1100, q: 3, ftype: "bandpass", bus, rev: 0.6, vib: 6, vibRate: 5 }),
  bass: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["triangle", 1, 0, 1], ["sine", 0.5, 0, 0.5]], peak: 0.3 * v, a: 0.005, dec: 0.3, sus: 0.6, rel: 0.15, cut: 700, bus, rev: 0.05 }),
  squelch: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, 0, 1]], peak: 0.12 * v, a: 0.003, dec: 0.15, sus: 0.3, rel: 0.1, cut: 280, cutEnv: 1800, q: 9, bus, rev: 0.1 }),
  brass: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -6, 0.6], ["sawtooth", 1, 6, 0.6], ["square", 0.5, 0, 0.25]], peak: 0.07 * v, a: 0.04, dec: 0.25, sus: 0.75, rel: 0.3, cut: 700, cutEnv: 2200, q: 1.2, bus, rev: 0.35 }),
  square: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["square", 1, 0, 1]], peak: 0.05 * v, a: 0.002, dec: 0.08, sus: 0.6, rel: 0.05, bus, rev: 0.15 }),
  stac: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: Math.min(d * 0.8, 0.09), waves: [["sawtooth", 1, -8, 0.5], ["sawtooth", 1, 8, 0.5]], peak: 0.075 * v, a: 0.004, dec: 0.08, sus: 0.3, rel: 0.08, cut: 2200, q: 0.8, bus, rev: 0.3 }),
};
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
const sd4 = (bpm) => 60 / bpm / 4;
const TRACKS = {
  // Land: slow lo-fi. Soft keys, round bass, brushed drums, a few bell notes.
  land: { sd: sd4(78), spb: 16, swing: 0.17, bed: "wind", play(i, t, sd, bus) {
    const s = i % 16, bar = (i / 16) | 0, ch = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]][bar % 4];
    if (s === 0) ch.forEach((m, k) => I.keys(t + k * 0.015, m, sd * 13, 0.5, bus));
    if (s === 10 && bar % 2) ch.slice(1).forEach((m) => I.keys(t, m + 12, sd * 3, 0.25, bus));
    if (s === 0 || s === 7 || s === 10) I.bass(t, ch[0] - 12 + (s === 10 ? 7 : 0), sd * 3, 0.55, bus);
    if (s === 0 || s === 9) kick(t, bus, 0.45);
    if (s === 4 || s === 12) snare(t, bus, 0.22);
    if (s % 2 === 0) hat(t, bus, s % 4 === 2 ? 0.55 : 0.3);
    if (s % 2 === 0 && rnd(bar * 17 + 3, s) < 0.28) I.bell(t, PENTA_C[(rnd(bar, s * 7) * 6) | 0], sd * 4, 0.45, bus);
  } },
  // Shallow sea: a slow sea shanty in 6/8. Accordion off-beats, plucked tune, waves.
  shallow: { sd: 0.1, spb: 12, swing: 0, bed: "waves", play(i, t, sd, bus) {
    const s = i % 12, bar = (i / 12) | 0, chords = [[50, 53, 57], [48, 52, 55], [50, 53, 57], [45, 48, 52]], ch = chords[bar % 4];
    if (s === 0 || s === 6) I.bass(t, (s === 0 ? ch[0] : ch[0] + 7) - 12, sd * 4, 0.55, bus);
    if (s === 2 || s === 4 || s === 8 || s === 10) ch.forEach((m) => I.accordion(t, m + 12, sd * 1.4, 0.55, bus));
    const tune = [[74, 0, 77, 0, 76, 74, 72, 0, 69, 0, 72, 0], [72, 0, 76, 0, 74, 72, 71, 0, 67, 0, 0, 0], [74, 0, 77, 0, 79, 77, 76, 0, 74, 0, 72, 0], [69, 0, 72, 0, 71, 69, 67, 0, 69, 0, 0, 0]];
    const n = tune[bar % 4][s]; if (n && !(bar % 8 >= 4 && rnd(bar, s) < 0.3)) I.pluck(t, n, sd * 2, 0.6, bus);
    if (s % 2 === 0) shaker(t, bus, s % 6 === 0 ? 0.8 : 0.45);
  } },
  // Deep sea: the same tune, minor and heavier; more drums the deeper you go.
  deep: { sd: 0.088, spb: 12, swing: 0, bed: "deepwaves", play(i, t, sd, bus, lvl) {
    const s = i % 12, bar = (i / 12) | 0, chords = [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]], ch = chords[bar % 4];
    if (s === 0) I.pad(t, ch[0] - 12, sd * 12, 0.9, bus);
    if (s === 0 || s === 6 || s === 9) I.bass(t, ch[0] - 12 + (s === 9 ? 7 : 0), sd * 3, 0.7, bus);
    if (s === 2 || s === 4 || s === 8 || s === 10) ch.forEach((m) => I.accordion(t, m + 12, sd * 1.3, 0.6, bus));
    const tune = [[74, 0, 77, 0, 76, 74, 73, 0, 74, 0, 76, 0], [77, 0, 74, 0, 70, 0, 69, 0, 70, 72, 74, 0], [72, 0, 76, 0, 79, 76, 77, 0, 76, 0, 74, 0], [73, 0, 76, 0, 79, 0, 81, 0, 79, 77, 76, 73]];
    const n = tune[bar % 4][s]; if (n) I.pluck(t, n - (bar % 8 >= 4 ? 12 : 0), sd * 2, 0.65, bus);
    if (s === 0 || (lvl >= 2 && s === 6)) kick(t, bus, 0.55, 40);
    if (s === 6 && lvl >= 1) snare(t, bus, 0.3);
    if (lvl >= 1 && bar % 2 === 1 && (s === 8 || s === 10)) tom(t, bus, 0.45, s === 8 ? 130 : 100);
    if (s % 2 === 0) shaker(t, bus, 0.5);
    if (bar % 4 === 3 && s === 6) swell(t, bus, 0.6, sd * 6);
  } },
  // ---- the Caverns, one for each part
  grotto: { sd: sd4(70), spb: 16, swing: 0, bed: null, play(i, t, sd, bus) { // the healing spring: harp and soft pads
    const s = i % 16, bar = (i / 16) | 0, ch = [[57, 60, 64, 71], [53, 57, 60, 64], [48, 52, 55, 62], [55, 59, 62, 66]][bar % 4];
    if (s === 0) ch.forEach((m) => I.pad(t, m, sd * 16, 0.6, bus));
    if (s % 2 === 0) I.pluck(t, ch[(s / 2) % 4] + 12 + (s >= 8 ? 12 : 0), sd * 2, 0.4, bus);
    if (rnd(bar, s) < 0.06) I.bell(t, 96 - ((rnd(s, bar) * 5) | 0) * 2, 0.4, 0.25, bus);
  } },
  keeper: { sd: sd4(66), spb: 16, swing: 0.1, bed: null, play(i, t, sd, bus) { // safe: warm and slow
    const s = i % 16, bar = (i / 16) | 0, ch = [[48, 52, 55, 59, 62], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 57]][bar % 4];
    if (s === 0) { ch.forEach((m) => I.pad(t, m, sd * 16, 0.5, bus)); I.bass(t, ch[0] - 12, sd * 12, 0.4, bus); }
    if ((s === 0 || s === 6 || s === 10) && rnd(bar, s) < 0.7) I.keys(t, ch[(rnd(s, bar) * ch.length) | 0] + 12, sd * 4, 0.4, bus);
  } },
  crystal: { sd: sd4(96), spb: 16, swing: 0, bed: null, play(i, t, sd, bus) { // glassy bells over a soft pulse
    const s = i % 16, bar = (i / 16) | 0, arp = [[64, 68, 71, 75, 78], [61, 64, 68, 71, 76], [57, 61, 64, 68, 73], [59, 63, 66, 71, 75]][bar % 4];
    I.bell(t, arp[s % 5] + 12, sd * 2, s % 4 === 0 ? 0.55 : 0.35, bus);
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
    I.square(t, arp[(glitch ? 0 : s) % 4] + 12, sd * 0.9, 0.55, bus);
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
      if (bar % 2 === 0 && (s === 3 || s === 7)) I.bell(t, ch[2] + 24, sd * 2, 0.35, bus);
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
    if (s % 2 === 0) ch.forEach((m) => I.pluck(t, m + 12, sd, 0.4, bus));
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
const TRACK_GAIN = { land: 1, shallow: 1, deep: 0.65, grotto: 2.6, keeper: 1.5, crystal: 1.3, fungal: 2.0, lake: 1.7, ossuary: 0.7, warden: 0.5, tunnel: 3.5, null: 0.6, fight: 0.45, epic: 0.6 };

// ---------------------------------------------------------------- one score per film
// More instruments for the scores.
Object.assign(I, {
  organ: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sine", 1, 0, 1], ["sine", 2, 0, 0.6], ["sine", 3, 0, 0.35], ["sine", 4, 0, 0.25], ["sine", 8, 0, 0.08]], peak: 0.05 * v, a: 0.03, dec: 0.2, sus: 0.95, rel: 0.4, bus, rev: 0.55, vib: 3, vibRate: 6 }),
  flute: (t, m, d, v = 0.5, bus = musicBus) => { voice({ t, f: mtof(m), dur: d, waves: [["sine", 1, 0, 1], ["sine", 2, 0, 0.12]], peak: 0.1 * v, a: 0.06, dec: 0.2, sus: 0.85, rel: 0.25, bus, rev: 0.45, vib: 12, vibRate: 5.2 }); noiseHit({ t, dur: Math.min(d, 0.3), peak: 0.015 * v, cut: mtof(m) * 2, q: 4, bus, rev: 0.3, a: 0.04 }); },
  harp: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: 0.5, waves: [["triangle", 1, 0, 1], ["sine", 2, 0, 0.3]], peak: 0.13 * v, a: 0.002, dec: 0.6, sus: 0.1, rel: 0.8, cut: 2500, bus, rev: 0.5 }),
  fiddle: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -5, 0.6], ["sawtooth", 1, 5, 0.6]], peak: 0.06 * v, a: 0.03, dec: 0.2, sus: 0.8, rel: 0.15, cut: 2800, q: 1, bus, rev: 0.3, vib: 14, vibRate: 6 }),
  harpsi: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: 0.15, waves: [["sawtooth", 1, 0, 0.7], ["square", 2, 0, 0.2]], peak: 0.06 * v, a: 0.001, dec: 0.18, sus: 0.05, rel: 0.25, cut: 3500, cutEnv: 3000, bus, rev: 0.35 }),
  pizz: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: 0.08, waves: [["triangle", 1, 0, 1], ["sine", 2, 0, 0.3]], peak: 0.16 * v, a: 0.002, dec: 0.1, sus: 0.05, rel: 0.12, cut: 1800, bus, rev: 0.25 }),
  bassoon: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, 0, 0.6], ["square", 1, 0, 0.3]], peak: 0.07 * v, a: 0.02, dec: 0.1, sus: 0.7, rel: 0.1, cut: 900, q: 2, bus, rev: 0.25 }),
  synth: (t, m, d, v = 0.5, bus = musicBus) => voice({ t, f: mtof(m), dur: d, waves: [["sawtooth", 1, -12, 0.5], ["sawtooth", 1, 12, 0.5], ["square", 0.5, 0, 0.3]], peak: 0.06 * v, a: 0.005, dec: 0.15, sus: 0.6, rel: 0.12, cut: 1400, cutEnv: 2600, q: 3, bus, rev: 0.25 }),
});
function timpani(t, bus, v = 1, f = 70) { voice({ t, f, glide: f * 0.92, dur: 0.6, waves: [["sine", 1, 0, 1], ["sine", 1.5, 0, 0.3]], peak: 0.6 * v, a: 0.003, dec: 0.7, sus: 0.15, rel: 0.6, bus, rev: 0.4 }); noiseHit({ t, dur: 0.06, peak: 0.08 * v, cut: 700, bus, rev: 0.2 }); }
function roll(t, sd, bus, v = 0.4, n = 4) { for (let k = 0; k < n; k++) noiseHit({ t: t + (k * sd) / n, dur: 0.06, peak: (0.12 + 0.06 * k / n) * v, cut: 2000, q: 0.8, bus, rev: 0.25 }); }
// A score: build-up (lvl 0), the drop (1) and the win (2), each a function of (step in bar, time, bar, chord).
function score(cfg) {
  return { sd: cfg.sd, spb: cfg.spb || 16, swing: cfg.swing || 0, bed: cfg.bed || null, play(i, t, sd, bus, lvl) {
    const spb = cfg.spb || 16, s = i % spb, bar = (i / spb) | 0, prog = lvl >= 2 && cfg.win ? cfg.win : cfg.prog, ch = prog[bar % prog.length];
    const x = { s, t, sd, bar, ch, root: ch[0] - 24, bus, lvl };
    cfg.always?.(x);
    if (lvl === 0) cfg.build?.(x); else if (lvl === 1) cfg.full?.(x); else (cfg.winPart || cfg.full)?.(x);
    if (lvl >= 1 && cfg.tune) { const n = cfg.tune[bar % cfg.tune.length][s]; if (n) I[cfg.lead](t, n + (lvl >= 2 && cfg.winShift ? cfg.winShift : 0), sd * (cfg.leadLen || 3), 1, bus); }
  } };
}
const SCORES = {
  // Taking the crown: a battle. Hard 16th strings and war drums from the start, the full fight when the duel
  // begins (pounding drums, brass stabs, choir, a fast heroic line); only the win turns royal (coronation).
  film_king: score({ sd: sd4(160), prog: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]], win: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]],
    always: ({ s, t, sd, root, bus, lvl }) => { if (lvl < 2) I.stac(t, root + 24 + [0, 12, 7, 12, 0, 12, 7, 12, 0, 12, 7, 12, 0, 12, 10, 12][s], sd, s % 4 === 0 ? 1.2 : 0.8, bus); },
    build: ({ s, t, sd, ch, bus, bar }) => { if (s === 0 || s === 6 || s === 10) taiko(t, bus, s === 0 ? 0.9 : 0.6); if (s === 0) { I.pad(t, ch[0] - 12, sd * 16, 0.9, bus); ch.forEach((m) => I.brass(t, m, sd * 2, 0.9, bus)); } if (bar % 2 === 1 && s >= 8) roll(t, sd, bus, 0.3 + (s - 8) * 0.06, 2); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if (s % 2 === 0) I.bass(t, root + 12, sd * 1.5, 0.85, bus); if ([0, 3, 6, 8, 11].includes(s)) kick(t, bus, 0.8); if (s === 4 || s === 12) snare(t, bus, 0.7); hat(t, bus, s % 2 ? 0.3 : 0.5);
      if (s === 0 || s === 10) ch.forEach((m) => I.brass(t, m, sd * 2, 1.1, bus)); if (s === 0) { ch.forEach((m) => I.choir(t, m + 12, sd * 16, 0.6, bus)); if (bar % 2 === 0) crash(t, bus, 0.55); taiko(t, bus, 0.8); } if (bar % 2 === 1 && s >= 12) tom(t, bus, 0.65, 180 - (s - 12) * 25); },
    winPart: ({ s, t, sd, ch, bus }) => { if (s === 0) { ch.forEach((m) => { I.brass(t, m, sd * 14, 0.75, bus); I.choir(t, m + 12, sd * 16, 0.6, bus); }); crash(t, bus, 0.5); timpani(t, bus, 0.7, 55); } if (s === 8) timpani(t, bus, 0.45, 70); if (s % 4 === 2) I.bell(t, ch[2] + 24, sd * 3, 0.35, bus); if (s % 4 === 0) I.harpsi(t, ch[(s / 4) % 3] + 12, sd, 0.5, bus); },
    lead: "brass", leadLen: 2, tune: [[76, 0, 76, 79, 0, 0, 76, 0, 74, 0, 72, 0, 74, 0, 76, 0], [77, 0, 77, 81, 0, 0, 77, 0, 76, 0, 74, 0, 72, 0, 0, 0], [79, 0, 79, 83, 0, 0, 79, 0, 81, 0, 79, 0, 77, 0, 79, 0], [80, 0, 0, 0, 83, 0, 0, 0, 86, 0, 0, 0, 88, 0, 0, 0]] }),
  // The sleeping King: tiptoeing pizzicato and a bassoon, until the crown goes on.
  film_kingAsleep: score({ sd: sd4(112), swing: 0.12, prog: [[57, 60, 64], [52, 55, 59], [53, 57, 60], [52, 56, 59]], win: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]],
    always: ({ s, t, sd, ch, bus, lvl }) => { if (lvl < 2 && s % 4 === 0) I.pizz(t, ch[0] - 12, sd, 2, bus); if (lvl < 2 && s % 4 === 2) I.pizz(t, ch[(s / 2) % 3], sd, 1.6, bus); },
    build: ({ s, t, sd, bus, bar }) => { const tune = [[69, 0, 0, 72, 0, 0, 76, 0, 75, 0, 0, 0, 0, 0, 0, 0], [71, 0, 0, 74, 0, 0, 77, 0, 76, 0, 0, 0, 0, 0, 0, 0]][bar % 2]; if (tune[s]) I.bassoon(t, tune[s] - 12, sd * 2, 1.8, bus); if (s === 12) noiseHit({ t, dur: 0.03, peak: 0.08, cut: 3000, q: 5, bus, rev: 0.1 }); },
    full: ({ s, t, sd, bus, bar }) => { const tune = [[69, 0, 0, 72, 0, 0, 76, 0, 75, 0, 76, 0, 79, 0, 0, 0], [71, 0, 0, 74, 0, 0, 77, 0, 76, 0, 74, 0, 72, 0, 0, 0]][bar % 2]; if (tune[s]) I.bassoon(t, tune[s] - 12, sd * 2, 1.8, bus); if (s === 4 || s === 12) snare(t, bus, 0.25); },
    winPart: ({ s, t, sd, ch, bus }) => { if (s === 0) { ch.forEach((m) => { I.brass(t, m, sd * 14, 1, bus); I.choir(t, m + 12, sd * 16, 0.7, bus); }); crash(t, bus, 0.5); timpani(t, bus, 0.8, 55); } } }),
  // Elder Worldbreaker: slow and crushing. Huge drums, very low brass, the ground shaking.
  film_worldbreaker: score({ sd: sd4(96), bed: "wind", prog: [[45, 48, 52], [46, 50, 53], [43, 46, 50], [44, 48, 51]], win: [[45, 49, 52], [50, 54, 57], [52, 56, 59], [45, 49, 52]],
    always: ({ s, t, sd, ch, bus }) => { if (s === 0) { I.pad(t, ch[0] - 12, sd * 16, 1, bus); I.choir(t, ch[0], sd * 16, 0.5, bus); } },
    build: ({ s, t, sd, ch, bus, bar }) => { if (s === 0 || s === 6 || s === 10) taiko(t, bus, s === 0 ? 1 : 0.6); if (s === 0 && bar % 2 === 1) swell(t, bus, 0.6, sd * 16); if (s === 0) I.brass(t, ch[0] - 12, sd * 8, 1.2, bus); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if ([0, 3, 6, 10].includes(s)) taiko(t, bus, 0.9); if (s === 0 || s === 10) kick(t, bus, 0.9, 30, 0.7); if (s === 8) snare(t, bus, 0.7); if (s % 2 === 0) I.brass(t, root + 12 + (s === 14 ? 1 : 0), sd * 1.6, 0.9, bus); if (s === 0) { sub808(t, root, sd * 8, 1, bus); if (bar % 2 === 0) crash(t, bus, 0.6); } },
    winPart: ({ s, t, sd, ch, bus }) => { if (s === 0) { ch.forEach((m) => { I.brass(t, m, sd * 14, 1.2, bus); I.choir(t, m + 12, sd * 16, 0.8, bus); }); crash(t, bus, 0.7); taiko(t, bus, 1); } if (s === 8) taiko(t, bus, 0.7); },
    lead: "brass", leadLen: 4, tune: [[64, 0, 0, 0, 0, 0, 0, 0, 65, 0, 0, 0, 64, 0, 62, 0], [60, 0, 0, 0, 0, 0, 0, 0, 58, 0, 0, 0, 0, 0, 0, 0]] }),
  // Cavern Warden: an eerie choir, crystal bells running, toms in the dark.
  film_warden: score({ sd: sd4(132), prog: [[52, 55, 59], [48, 52, 55], [50, 53, 57], [47, 51, 54]], win: [[52, 56, 59], [57, 61, 64], [59, 63, 66], [52, 56, 59]],
    always: ({ s, t, sd, ch, bus, lvl }) => { I.bell(t, ch[[0, 1, 2, 1, 2, 0][s % 6]] + 24, sd, s % 4 === 0 ? 0.6 : 0.35, bus); if (s === 0) I.choir(t, ch[0], sd * 16, lvl ? 0.8 : 0.6, bus); },
    build: ({ s, t, sd, bus, bar }) => { if (s === 0 || s === 10) tom(t, bus, 0.6, 90); if (s === 0 && bar % 2) swell(t, bus, 0.5, sd * 16); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if (s % 2 === 0) I.bass(t, root + 12, sd * 1.5, 0.75, bus); if ([0, 6, 8, 11].includes(s)) kick(t, bus, 0.7); if (s === 4 || s === 12) snare(t, bus, 0.55); if (s % 4 === 2) tom(t, bus, 0.45, 120); if (s === 0) { ch.forEach((m) => I.choir(t, m + 12, sd * 16, 0.6, bus)); if (bar % 4 === 0) crash(t, bus, 0.5); } },
    lead: "choir", leadLen: 6, tune: [[71, 0, 0, 0, 0, 0, 0, 0, 72, 0, 0, 0, 71, 0, 0, 0], [67, 0, 0, 0, 0, 0, 0, 0, 69, 0, 0, 0, 66, 0, 0, 0]] }),
  // Blackbeard: a fast, stormy pirate battle in 6/8. Fiddle tune, accordion, cannons for drums.
  film_blackbeard: score({ sd: 0.085, spb: 12, bed: "deepwaves", prog: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]], win: [[50, 54, 57], [55, 59, 62], [57, 61, 64], [50, 54, 57]],
    always: ({ s, t, sd, ch, root, bus }) => { if (s === 0 || s === 6) I.bass(t, root + 12 + (s === 6 ? 7 : 0), sd * 4, 0.7, bus); if ([2, 4, 8, 10].includes(s)) ch.forEach((m) => I.accordion(t, m + 12, sd * 1.3, 0.6, bus)); },
    build: ({ s, t, sd, bus, bar }) => { if (s === 0) taiko(t, bus, 0.7); if (s === 6 && bar % 2) taiko(t, bus, 0.5); },
    full: ({ s, t, sd, bus, bar }) => { if (s === 0 || s === 6) kick(t, bus, 0.8, 34); if (s === 3 || s === 9) snare(t, bus, 0.5); if (s % 2 === 0) shaker(t, bus, 0.7); if (bar % 2 === 1 && s === 0) { kick(t, bus, 0.6, 28, 0.9); noiseHit({ t, dur: 0.5, peak: 0.12, cut: 500, ftype: "lowpass", bus, rev: 0.4 }); } },
    winPart: ({ s, t, sd, ch, bus }) => { if (s === 0) { ch.forEach((m) => { I.accordion(t, m + 12, sd * 11, 1, bus); I.choir(t, m + 12, sd * 12, 0.7, bus); }); crash(t, bus, 0.6); taiko(t, bus, 0.9); } },
    lead: "fiddle", leadLen: 1.8, tune: [[74, 0, 77, 76, 74, 0, 72, 74, 76, 0, 77, 79], [77, 0, 74, 0, 70, 72, 74, 0, 72, 70, 69, 0], [72, 0, 76, 74, 72, 0, 76, 77, 79, 0, 81, 79], [81, 0, 79, 77, 76, 0, 73, 0, 76, 0, 0, 0]] }),
  // You: a glitched-up synth boss theme.
  film_you: score({ sd: sd4(140), prog: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [56, 59, 64]], win: [[57, 61, 64], [62, 66, 69], [64, 68, 71], [57, 61, 64]],
    always: ({ s, t, sd, ch, bus, bar, lvl }) => { const glitch = bar % 4 === 3 && s >= 12 && lvl < 2; I.synth(t, ch[(glitch ? 0 : s) % 3] + 12 + (s % 8 >= 4 ? 12 : 0), sd * 0.9, 0.7, bus); if (glitch) noiseHit({ t, dur: 0.02, peak: 0.08, cut: 7000, ftype: "highpass", bus, rev: 0 }); },
    build: ({ s, t, sd, ch, bus }) => { if (s === 0) I.pad(t, ch[0] - 12, sd * 16, 1.6, bus); if (s % 8 === 0) kick(t, bus, 0.7, 45, 0.3); if (s % 4 === 2) hat(t, bus, 0.4); },
    full: ({ s, t, sd, ch, root, bus }) => { if (s % 2 === 0) I.synth(t, root, sd * 1.4, 1, bus); if (s % 4 === 0) kick(t, bus, 0.85, 36); if (s === 4 || s === 12) clap(t, bus, 0.7); if (s % 2 === 1) hat(t, bus, 0.5); if (s === 0) sub808(t, root, sd * 4, 0.7, bus); },
    winPart: ({ s, t, sd, ch, bus }) => { if (s === 0) { ch.forEach((m) => { I.pad(t, m, sd * 16, 2, bus); I.choir(t, m + 12, sd * 16, 1.1, bus); I.brass(t, m, sd * 10, 0.9, bus); }); crash(t, bus, 0.6); kick(t, bus, 0.9, 32, 0.9); } if (s === 8) kick(t, bus, 0.6, 36); },
    lead: "square", leadLen: 2, tune: [[76, 0, 76, 0, 79, 0, 76, 0, 74, 0, 72, 0, 74, 0, 0, 0], [72, 0, 72, 0, 76, 0, 72, 0, 71, 0, 69, 0, 67, 0, 0, 0]] }),
  // Sword of Life: harp and flute, light and hopeful, opening up into something heroic.
  film_swordOfLife: score({ sd: sd4(104), bed: "wind", prog: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], win: [[60, 64, 67, 71], [65, 69, 72], [67, 71, 74], [60, 64, 67]],
    always: ({ s, t, sd, ch, bus }) => { I.harp(t, ch[[0, 1, 2, 1][s % 4]] + (s >= 8 ? 24 : 12), sd, s % 4 === 0 ? 0.9 : 0.6, bus); if (s === 0) I.pad(t, ch[0], sd * 16, 0.8, bus); },
    build: ({ s, t, sd, bus, bar }) => { const tune = [[76, 0, 0, 0, 0, 0, 79, 0, 0, 0, 0, 0, 77, 0, 76, 0], [74, 0, 0, 0, 0, 0, 72, 0, 0, 0, 0, 0, 0, 0, 0, 0]][bar % 2]; if (tune[s]) I.flute(t, tune[s], sd * 4, 1, bus); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if (s === 0 || s === 10) timpani(t, bus, 0.6, 65); if (s === 4 || s === 12) snare(t, bus, 0.35); if (s % 4 === 2) shaker(t, bus, 0.8); if (s === 0) { ch.forEach((m) => I.brass(t, m, sd * 4, 0.8, bus)); I.bass(t, root + 12, sd * 12, 0.6, bus); if (bar % 4 === 0) crash(t, bus, 0.4); } },
    lead: "flute", leadLen: 3, tune: [[79, 0, 0, 0, 81, 0, 0, 0, 84, 0, 83, 0, 81, 0, 79, 0], [79, 0, 0, 0, 77, 0, 76, 0, 74, 0, 0, 0, 72, 0, 0, 0], [76, 0, 0, 0, 79, 0, 0, 0, 81, 0, 0, 0, 84, 0, 0, 0], [83, 0, 0, 0, 81, 0, 79, 0, 77, 0, 0, 0, 0, 0, 0, 0]] }),
  // Sword of Death: dark voices, a tolling bell, heavy slow drums, a sliding sub underneath.
  film_swordOfDeath: score({ sd: sd4(88), bed: "wind", prog: [[48, 51, 55], [49, 53, 56], [46, 49, 53], [47, 50, 55]], win: [[48, 51, 55], [44, 48, 51], [46, 50, 53], [48, 51, 55]],
    always: ({ s, t, sd, ch, bus, bar }) => { if (s === 0) { ch.forEach((m) => I.choir(t, m, sd * 16, 0.7, bus)); if (bar % 2 === 0) I.bell(t, ch[0] - 12, 2.5, 0.9, bus); } if (s % 4 === 2) I.pizz(t, ch[0] - 12 + (s === 14 ? 1 : 0), sd, 0.9, bus); },
    build: ({ s, t, sd, bus }) => { if (s === 0 || s === 11) taiko(t, bus, 0.8); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if (s === 0 || s === 11) taiko(t, bus, 1); if (s === 0 || s === 6) kick(t, bus, 0.85, 30, 0.8); if (s === 8) clap(t, bus, 0.6); if (s % 2 === 0) hat(t, bus, 0.3); if (s === 0) sub808(t, root, sd * 8, 1, bus, bar % 2 ? root + 7 : 0); if (s === 12 && bar % 2) I.brass(t, ch[0] + 1, sd * 3, 1, bus); },
    lead: "choir", leadLen: 6, tune: [[67, 0, 0, 0, 0, 0, 0, 0, 68, 0, 0, 0, 67, 0, 0, 0], [65, 0, 0, 0, 0, 0, 0, 0, 63, 0, 0, 0, 62, 0, 0, 0]] }),
  // God Complex: angelic. Choir and organ in a bright, floating key, bells everywhere; the strike opens the heavens.
  film_godComplex: score({ sd: sd4(92), prog: [[60, 64, 67, 71], [62, 66, 69], [64, 67, 71], [62, 66, 69, 72]], win: [[60, 64, 67, 72], [65, 69, 72, 76], [67, 71, 74, 79], [60, 64, 67, 72]],
    always: ({ s, t, sd, ch, bus }) => { if (s === 0) ch.forEach((m) => I.choir(t, m + 12, sd * 16, 0.75, bus)); if (s % 2 === 0) I.bell(t, ch[(s / 2) % ch.length] + 24, sd * 2, 0.4, bus); },
    build: ({ s, t, sd, ch, bus, bar }) => { if (s === 0) ch.forEach((m) => I.organ(t, m, sd * 16, 0.7, bus)); if (s === 0 && bar % 2) swell(t, bus, 0.5, sd * 16); I.harp(t, ch[s % ch.length] + 12, sd, 0.5, bus); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if (s === 0) { ch.forEach((m) => I.organ(t, m, sd * 16, 1, bus)); I.bass(t, root + 12, sd * 14, 0.6, bus); crash(t, bus, 0.4); } if (s === 0 || s === 8) timpani(t, bus, 0.8, 60); if (s === 12) timpani(t, bus, 0.5, 72); if (s % 4 === 2) I.harp(t, ch[2] + 24, sd, 0.6, bus); },
    lead: "choir", leadLen: 4, winShift: 12, tune: [[76, 0, 0, 0, 0, 0, 79, 0, 83, 0, 0, 0, 0, 0, 0, 0], [81, 0, 0, 0, 0, 0, 78, 0, 76, 0, 0, 0, 0, 0, 0, 0], [79, 0, 0, 0, 0, 0, 83, 0, 86, 0, 0, 0, 0, 0, 0, 0], [84, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]] }),
  // The Dictator: an imperial march. Low brass, military snare, timpani.
  film_dictator: score({ sd: sd4(104), prog: [[50, 53, 57], [46, 50, 53], [50, 53, 57], [45, 49, 52]], win: [[50, 53, 57], [55, 58, 62], [45, 49, 52], [50, 53, 57]],
    always: ({ s, t, sd, root, bus }) => { if (s % 4 === 0) timpani(t, bus, 0.6, 58); if (s % 2 === 0) noiseHit({ t, dur: 0.05, peak: 0.07, cut: 2200, q: 0.8, bus, rev: 0.2 }); },
    build: ({ s, t, sd, ch, bus, bar }) => { if (s === 12) roll(t, sd * 4, bus, 0.6, 8); if (s === 0) ch.forEach((m) => I.brass(t, m - 12, sd * 6, 0.9, bus)); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if (s === 0 || s === 8) kick(t, bus, 0.8, 34); if (s === 4 || s === 12) snare(t, bus, 0.7); if (s === 14) roll(t, sd, bus, 0.7, 3); if (s === 0) { ch.forEach((m) => { I.brass(t, m - 12, sd * 8, 1, bus); I.choir(t, m, sd * 16, 0.6, bus); }); sub808(t, root, sd * 6, 0.7, bus); if (bar % 4 === 0) crash(t, bus, 0.5); } },
    lead: "brass", leadLen: 2.5, tune: [[62, 0, 0, 0, 62, 0, 0, 0, 62, 0, 0, 0, 58, 0, 0, 65], [62, 0, 0, 0, 58, 0, 0, 65, 62, 0, 0, 0, 0, 0, 0, 0], [69, 0, 0, 0, 69, 0, 0, 0, 69, 0, 0, 0, 70, 0, 0, 65], [61, 0, 0, 0, 58, 0, 0, 65, 62, 0, 0, 0, 0, 0, 0, 0]] }),
  // The One: celestial. Shimmering arps and pads, rising into a huge, glowing anthem.
  film_theOne: score({ sd: sd4(120), prog: [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 69]], win: [[62, 66, 69, 74], [67, 71, 74, 78], [69, 73, 76, 81], [62, 66, 69, 74]],
    always: ({ s, t, sd, ch, bus }) => { I.bell(t, ch[s % ch.length] + (s % 8 >= 4 ? 24 : 12), sd, 0.45, bus); if (s === 0) ch.forEach((m) => I.pad(t, m, sd * 16, 0.6, bus)); },
    build: ({ s, t, sd, bus, bar }) => { if (s === 0 && bar % 2) swell(t, bus, 0.7, sd * 16); if (s === 0) timpani(t, bus, 0.4, 62); },
    full: ({ s, t, sd, ch, root, bus, bar }) => { if ([0, 6, 8, 11].includes(s)) kick(t, bus, 0.8); if (s === 4 || s === 12) snare(t, bus, 0.6); if (s % 2 === 0) hat(t, bus, 0.4); if (s === 0) { ch.forEach((m) => I.choir(t, m + 12, sd * 16, 0.7, bus)); I.bass(t, root + 12, sd * 14, 0.7, bus); if (bar % 2 === 0) crash(t, bus, 0.5); } if (s === 8) ch.forEach((m) => I.brass(t, m, sd * 6, 0.7, bus)); },
    lead: "brass", leadLen: 4, winShift: 12, tune: [[78, 0, 0, 0, 0, 0, 81, 0, 0, 0, 0, 0, 85, 0, 0, 0], [83, 0, 0, 0, 0, 0, 81, 0, 78, 0, 0, 0, 0, 0, 0, 0], [79, 0, 0, 0, 0, 0, 83, 0, 0, 0, 0, 0, 86, 0, 0, 0], [85, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]] }),
};
Object.assign(TRACKS, SCORES);
Object.assign(TRACK_GAIN, { film_king: 0.55, film_kingAsleep: 0.9, film_worldbreaker: 0.5, film_warden: 0.6, film_blackbeard: 0.55, film_you: 0.5, film_swordOfLife: 0.7, film_swordOfDeath: 0.55, film_godComplex: 0.65, film_dictator: 0.55, film_theOne: 0.55 });
function startTrack(name, lvl = 0, key = 0, fade = 1.6) {
  if (!ac) return;
  if (cur && cur.name === name) { cur.lvl = lvl; cur.key = key; return; }
  const t = ac.currentTime;
  if (cur) { const old = cur; old.gain.gain.setTargetAtTime(0.0001, t, fade / 3); old.stopBed?.(); setTimeout(() => { try { old.gain.disconnect(); } catch {} }, fade * 1000 + 2500); }
  const tr = TRACKS[name]; if (!tr) { cur = null; return; }
  const gain = ac.createGain(); gain.gain.setValueAtTime(0.0001, t); gain.gain.setTargetAtTime(1, t, fade / 3); gain.connect(musicBus);
  const g2 = ac.createGain(); g2.gain.value = TRACK_GAIN[name] ?? 1; g2.connect(gain); // notes go here; the bed goes straight into `gain`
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
  swing: (t, p) => noiseHit({ t, dur: 0.17, peak: 0.27, cut: 600, sweepTo: 3200, q: 1.2, pan: p, rev: 0.05 }),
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
  boom: (t, p, v = 0.75) => { kick(t, sfxBus, 0.9 * v, 30, 1.0); noiseHit({ t, dur: 0.9, peak: 0.3 * v, cut: 400, ftype: "lowpass", q: 0.4, pan: p, rev: 0.5 }); noiseHit({ t, dur: 0.15, peak: 0.2 * v, cut: 2500, q: 0.5, pan: p, rev: 0.2 }); },
  slash: (t, p) => { noiseHit({ t, dur: 0.16, peak: 0.5, cut: 1200, sweepTo: 6000, q: 0.9, pan: p, rev: 0.15 }); kick(t + 0.02, sfxBus, 0.35, 80, 0.12); metal(t + 0.03, p, 0.9); },
  clash: (t, p) => { metal(t, p, 1.3); noiseHit({ t, dur: 0.1, peak: 0.2, cut: 3000, q: 0.6, pan: p, rev: 0.3 }); },
  whoosh: (t, p) => noiseHit({ t, dur: 0.35, peak: 0.14, cut: 500, sweepTo: 3000, q: 1, pan: p, rev: 0.2, a: 0.12 }),
  riser: (t) => { swell(t, sfxBus, 1, 0.9); voice({ t, f: 200, glide: 1200, dur: 0.9, waves: [["sawtooth", 1, -10, 0.5], ["sawtooth", 1, 10, 0.5]], peak: 0.04, a: 0.5, dec: 0.4, sus: 1, rel: 0.05, cut: 3000, bus: sfxBus, rev: 0.3 }); },
  stab: (t) => { SFX.boom(t, 0, 1.2); metal(t, 0, 1.5); crash(t, sfxBus, 0.8); },
  impact: (t) => { SFX.boom(t, 0, 1.4); crash(t, sfxBus, 1); noiseHit({ t, dur: 0.05, peak: 0.4, cut: 5000, ftype: "highpass" }); },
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
function metal(t, p = 0, v = 1) { for (const [r, l] of [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.9, 0.2]]) voice({ t, f: 620 * r, dur: 0.05, waves: [["sine", 1, 0, 1]], peak: 0.05 * v * l, a: 0.001, dec: 0.25, sus: 0.05, rel: 0.35, bus: sfxBus, rev: 0.3, pan: p }); }
let lastPlay = new Map();
export function sfx(name, o = {}) {
  if (!ac || ac.state !== "running" || settings.muted) return;
  const fn = SFX[name]; if (!fn) return;
  const vol = o.vol ?? 1; if (vol < 0.04) return;
  const now = ac.currentTime, last = lastPlay.get(name) || 0;
  if (now - last < (o.gap ?? 0.035)) return; // the same sound piling up on one frame just gets louder, not better
  lastPlay.set(name, now);
  // distance: play through a gain set to `vol`
  if (vol < 0.98) { const g = ac.createGain(); g.gain.value = vol; g.connect(sfxBusReal); const saved = sfxBus; try { swapBus(g); fn(now + (o.delay || 0), o.pan || 0, o.v); } finally { swapBus(saved); } return; }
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
  if (name === "drop" && cur) { cur.lvl = film.kind === "release" ? 1 : 1; return; }
  if (name === "climax" && cur && film.kind === "release") { cur.lvl = 2; return; }
  if (name === "victory") { sfx("victory", { gap: 0 }); if (cur) cur.lvl = 2; return; }
  sfx(name, { gap: 0.02 });
}
export function filmEnd() {
  if (!film) return; film = null;
  if (ac && zoneName) startTrack(zoneName, zoneLvl, 0, 2.4);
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
