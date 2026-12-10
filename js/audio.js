'use strict';
/* =========================================================
   Logistické impérium – zvuk a hudba
   Všetko sa syntetizuje cez Web Audio API (žiadne zvukové súbory),
   takže hra zostáva jedným súborom a funguje aj offline.
   Hlasitosť: SETTINGS.sfxVol a SETTINGS.musicVol (0 – 100).
   ========================================================= */

const SND = (() => {
  let ac = null, sfxBus = null, musBus = null, noiseBuf = null;
  let engOsc = null, engGain = null, engFilter = null, engPing = 0;

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    sfxBus = ac.createGain(); musBus = ac.createGain();
    const comp = ac.createDynamicsCompressor(); // zabráni prebudeniu pri viacerých zvukoch naraz
    sfxBus.connect(comp); musBus.connect(comp); comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    setVolumes();
    setInterval(schedule, 40);
  }
  // kvadratická krivka – posuvník pôsobí prirodzenejšie
  function setVolumes() {
    if (!ac) return;
    const sv = (SETTINGS.sfxVol ?? 70) / 100, mv = (SETTINGS.musicVol ?? 40) / 100;
    sfxBus.gain.setTargetAtTime(sv * sv * 0.9, ac.currentTime, 0.02);
    musBus.gain.setTargetAtTime(mv * mv * 0.45, ac.currentTime, 0.05);
  }

  // jeden tón s obálkou (attack / decay) a voliteľným posunom výšky
  function tone(f, dur, { type = 'sine', vol = 0.3, to = null, at = 0, bus = sfxBus, attack = 0.005 } = {}) {
    const t = ac.currentTime + at;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // šum cez filter (náraz, syčanie, hi-hat)
  function noise(dur, { vol = 0.3, freq = 1200, type = 'lowpass', at = 0, bus = sfxBus, q = 0.7 } = {}) {
    const t = ac.currentTime + at;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  /* ---------- zvukové efekty ---------- */
  const FX = {
    click:   () => { tone(1500, 0.05, { type: 'triangle', vol: 0.12 }); noise(0.03, { vol: 0.05, freq: 4000, type: 'highpass' }); },
    good:    () => { tone(880, 0.12, { type: 'triangle', vol: 0.22 }); tone(1320, 0.16, { type: 'triangle', vol: 0.18, at: 0.07 }); },
    bad:     () => { tone(220, 0.25, { type: 'sawtooth', vol: 0.16, to: 140 }); noise(0.15, { vol: 0.12, freq: 600 }); },
    warn:    () => { tone(660, 0.09, { type: 'square', vol: 0.08 }); tone(520, 0.12, { type: 'square', vol: 0.08, at: 0.1 }); },
    success: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.2, at: i * 0.09 })),
    fail:    () => [392, 330, 262].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.18, at: i * 0.12 })),
    beep:    () => tone(660, 0.15, { type: 'square', vol: 0.12 }),
    go:      () => tone(1320, 0.4, { type: 'square', vol: 0.12 }),
    press:   () => { tone(120, 0.18, { type: 'sine', vol: 0.4, to: 50 }); noise(0.12, { vol: 0.15, freq: 2500, type: 'bandpass' }); },
    drop:    () => { noise(0.25, { vol: 0.25, freq: 300 }); tone(90, 0.2, { vol: 0.3, to: 45 }); },
    whoosh:  () => noise(0.25, { vol: 0.2, freq: 1800, type: 'bandpass', q: 1.5 }),
    crash:   () => { noise(0.45, { vol: 0.45, freq: 900 }); tone(70, 0.3, { vol: 0.35, to: 35 }); },
    notify:  () => { tone(988, 0.12, { type: 'sine', vol: 0.15 }); tone(1319, 0.2, { type: 'sine', vol: 0.15, at: 0.1 }); },
    alarm:   () => { tone(440, 0.14, { type: 'square', vol: 0.09 }); tone(440, 0.14, { type: 'square', vol: 0.09, at: 0.2 }); },
    coin:    () => { tone(1568, 0.08, { type: 'square', vol: 0.1 }); tone(2093, 0.25, { type: 'square', vol: 0.1, at: 0.07 }); }
  };
  function play(name) {
    if (!ac || !FX[name] || !(SETTINGS.sfxVol ?? 70)) return;
    try { FX[name](); } catch (e) { /* zvuk nie je kritický */ }
  }

  /* ---------- motor pri jazde: výška podľa rýchlosti ---------- */
  function engine(kmh, truck) {
    if (!ac) return;
    if (!engOsc) {
      engOsc = ac.createOscillator(); engOsc.type = 'sawtooth';
      engFilter = ac.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 500;
      engGain = ac.createGain(); engGain.gain.value = 0;
      engOsc.connect(engFilter); engFilter.connect(engGain); engGain.connect(sfxBus); engOsc.start();
    }
    const base = truck ? 38 : 55;
    engOsc.frequency.setTargetAtTime(base + kmh * (truck ? 0.9 : 1.2), ac.currentTime, 0.08);
    engFilter.frequency.setTargetAtTime(350 + kmh * 6, ac.currentTime, 0.1);
    engGain.gain.setTargetAtTime(0.06 + Math.min(kmh, 120) / 120 * 0.06, ac.currentTime, 0.1);
    engPing = performance.now();
  }

  /* ---------- hudba: 3 nálady podľa obrazovky ---------- */
  // A mol: Am – F – C – G (poltóny od A3 = 220 Hz)
  const PROG = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]];
  const MODES = {
    menu: { bpm: 80,  pad: 0.05, arpEvery: 4, arpType: 'sine',     bassEvery: 16, hats: false },
    map:  { bpm: 96,  pad: 0.04, arpEvery: 2, arpType: 'triangle', bassEvery: 8,  hats: false },
    mini: { bpm: 124, pad: 0.03, arpEvery: 1, arpType: 'triangle', bassEvery: 4,  hats: true }
  };
  const hz = s => 220 * Math.pow(2, s / 12);
  let step = 0, bar = 0, nextT = 0, mode = null;
  function currentMode() {
    if (typeof MG !== 'undefined' && MG.active) return 'mini';
    const game = document.getElementById('game');
    return game && !game.classList.contains('hidden') ? 'map' : 'menu';
  }
  function schedule() {
    if (!ac) return;
    // motor stíchne, keď ho jazda prestane „pingovať“ (pauza, koniec mini-hry)
    if (engGain && performance.now() - engPing > 150) engGain.gain.setTargetAtTime(0, ac.currentTime, 0.05);
    if (!(SETTINGS.musicVol ?? 40) || document.hidden) { nextT = 0; return; }
    if (!nextT || nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.15) {
      if (step === 0) mode = currentMode(); // nálada sa mení len na začiatku taktu
      const M = MODES[mode], at = nextT - ac.currentTime, ch = PROG[bar % 4], len = 60 / M.bpm / 4;
      if (step === 0) ch.forEach(s => tone(hz(s), len * 16, { type: 'triangle', vol: M.pad, at, bus: musBus, attack: 0.4 }));
      if (step % M.bassEvery === 0) tone(hz(ch[0] - 12), len * Math.min(M.bassEvery, 6), { type: 'square', vol: 0.05, at, bus: musBus, attack: 0.01 });
      if (step % M.arpEvery === 0) {
        const k = (step / M.arpEvery) % 4;
        tone(hz((k === 3 ? ch[1] : ch[k]) + 12), len * 1.6, { type: M.arpType, vol: 0.045, at, bus: musBus });
      }
      if (M.hats && step % 2 === 1) noise(0.05, { vol: 0.04, freq: 7000, type: 'highpass', at, bus: musBus });
      if (M.hats && step % 8 === 4) noise(0.12, { vol: 0.06, freq: 1800, type: 'bandpass', at, bus: musBus }); // „snare“
      nextT += len;
      if (++step === 16) { step = 0; bar++; }
    }
  }

  // prehliadač povolí zvuk až po prvej interakcii používateľa
  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, init, { capture: true }));
  // klik na ľubovoľné tlačidlo
  document.addEventListener('pointerdown', e => {
    if (e.target.closest('button, .btn, [data-act], [data-lang]')) { init(); play('click'); }
  });
  // posuvníky hlasitosti (nastavenia aj pauza mini-hry)
  document.addEventListener('input', e => {
    const k = e.target.dataset && e.target.dataset.vol;
    if (!k) return;
    SETTINGS[k] = +e.target.value; saveSettings(); init(); setVolumes();
    const out = e.target.parentElement.querySelector('output'); if (out) out.textContent = e.target.value + ' %';
  });
  document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.vol === 'sfxVol') play('good'); });

  return { play, engine, setVolumes };
})();

// HTML posuvníkov hlasitosti (používa sa v nastaveniach aj v pauze mini-hry)
function volumeRowsHtml() {
  const row = (k, icon, label, hint) => `<div class="set-row vol-row"><span><b>${icon} ${label}</b><small>${hint}</small></span>
    <span class="vol"><input type="range" min="0" max="100" step="5" value="${SETTINGS[k]}" data-vol="${k}"><output>${SETTINGS[k]} %</output></span></div>`;
  return row('musicVol', '🎵', L('Hudba', 'Музыка', 'Music'), L('Hudba v menu, na mape a v mini-hrách.', 'Музыка в меню, на карте и в мини-играх.', 'Music in the menu, on the map and in mini-games.'))
    + row('sfxVol', '🔊', L('Zvukové efekty', 'Звуковые эффекты', 'Sound effects'), L('Kliknutia, motor, nárazy, úspech a chyby.', 'Клики, мотор, удары, успех и ошибки.', 'Clicks, engine, crashes, success and mistakes.'));
}

// zvuky udalostí v hre: nová objednávka, prepadnutá úloha, platba
(function hookLog() {
  const orig = addLog;
  addLog = function (msg, type) {
    if (type === 'order') SND.play('notify');
    else if (type === 'bad') SND.play('alarm');
    else if (type === 'good' && msg.startsWith('🚐')) SND.play('coin');
    return orig(msg, type);
  };
})();
