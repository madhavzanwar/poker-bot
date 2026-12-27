// Every sound is made live in the browser, so there are no audio files to load or license.
// To use recordings instead, drop them in /sounds and call them from the same names.
globalThis.PUF = globalThis.PUF || {};
(() => {
  let ctx, master, sfx, room, noiseBuf, ambience;
  const S = { on: true, vol: .8, sea: .35 };

  function boot() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return true; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return false;
    try {
      ctx = new AC(); master = ctx.createGain(); master.gain.value = S.on ? S.vol : 0;
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -10; master.connect(lim).connect(ctx.destination);
      sfx = ctx.createGain(); sfx.connect(master);
      // a short, dark echo so everything sounds like it is in one room
      const len = ctx.sampleRate * .7, ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
      room = ctx.createConvolver(); room.buffer = ir; const wet = ctx.createGain(); wet.gain.value = .16; room.connect(wet).connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const n = noiseBuf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
      startSea();
    } catch { return false; }
    return true;
  }
  function out(pan) { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = Math.max(-.8, Math.min(.8, pan || 0)); p.connect(sfx); p.connect(room); return p; }
  function tone(o, f, t, d, v = .2, type = 'sine', to) {
    const a = ctx.createOscillator(), g = ctx.createGain(); a.type = type; a.frequency.setValueAtTime(f, t); if (to) a.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(.008, d / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + d); a.connect(g).connect(o); a.start(t); a.stop(t + d + .02);
  }
  function hiss(o, t, d, v, f, q = 1, to, type = 'bandpass') {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * .18); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(g).connect(o); s.start(t, Math.random()); s.stop(t + d + .02);
  }
  const clink = (o, t, v = .1) => { const f = 2300 + Math.random() * 900; tone(o, f, t, .07, v, 'triangle'); tone(o, f * 1.52, t, .05, v * .6); tone(o, f * 2.27, t, .035, v * .35); hiss(o, t, .02, v * .8, 5200, 2); };
  const wood = (o, t, v = .5) => { tone(o, 170, t, .11, v, 'sine', 78); hiss(o, t, .035, v * .35, 700, 1); };
  const mallet = (o, f, t, v = .18, d = .5) => { tone(o, f, t, d, v); tone(o, f * 4, t, d * .22, v * .3); };
  const bub = (o, t, v = .1, f = 380) => tone(o, f * (.8 + Math.random() * .5), t, .11, v, 'sine', f * 2.4);

  const LIB = {
    deal: (o, t) => { hiss(o, t, .1, .3, 2600, .8, 5200); hiss(o, t + .085, .03, .22, 1500, 1.2); },
    flip: (o, t) => { hiss(o, t, .05, .25, 3400, 1.4); hiss(o, t + .05, .04, .34, 1900, 1.2); tone(o, 260, t + .05, .04, .06, 'triangle'); },
    board: (o, t) => { hiss(o, t, .12, .3, 1800, .7, 4200); hiss(o, t + .1, .045, .42, 1500, 1.2); tone(o, 200, t + .1, .07, .12, 'sine', 120); },
    chip: (o, t) => { clink(o, t, .13); clink(o, t + .045, .08); },
    bet: (o, t) => { [0, .04, .075, .12, .15].forEach((d, i) => clink(o, t + d, .13 - i * .015)); },
    raise: (o, t) => { for (let i = 0; i < 8; i++) clink(o, t + i * .036, .13); tone(o, 220, t, .24, .08, 'triangle', 440); },
    allin: (o, t) => { tone(o, 70, t, .9, .5, 'sine', 42); hiss(o, t, .7, .22, 300, .6, 2600); for (let i = 0; i < 20; i++) clink(o, t + .1 + i * .033 + Math.random() * .02, .12); [196, 247, 294].forEach((f, i) => tone(o, f, t + .12 + i * .07, .8, .07, 'triangle')); },
    check: (o, t) => { wood(o, t, .5); wood(o, t + .13, .42); },
    fold: (o, t) => { hiss(o, t, .2, .24, 2400, .7, 700); hiss(o, t + .16, .05, .14, 900, 1); },
    collect: (o, t) => { hiss(o, t, .3, .1, 1200, .6, 2400); for (let i = 0; i < 9; i++) clink(o, t + .05 + i * .03, .07); },
    turn: (o, t) => { mallet(o, 587, t, .17, .35); mallet(o, 880, t + .12, .19, .5); },
    tick: (o, t) => { tone(o, 1100, t, .04, .1, 'square'); wood(o, t, .16); },
    puff: (o, t) => { tone(o, 130, t, .34, .16, 'triangle', 390); hiss(o, t, .3, .12, 500, .7, 1900); bub(o, t + .3, .08, 500); },
    deflate: (o, t) => { hiss(o, t, .4, .12, 2200, .8, 500); tone(o, 340, t, .36, .07, 'triangle', 120); },
    win: (o, t) => { [523, 659, 784, 1047].forEach((f, i) => mallet(o, f, t + i * .09, .18, .7)); for (let i = 0; i < 12; i++) clink(o, t + .3 + i * .045, .08); },
    bigwin: (o, t) => { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => mallet(o, f, t + i * .085, .19, .9)); [523, 659, 784, 1047].forEach(f => tone(o, f, t + .62, 1.4, .06, 'triangle')); for (let i = 0; i < 26; i++) clink(o, t + .35 + i * .04, .09); for (let i = 0; i < 8; i++) bub(o, t + .7 + i * .09, .07, 420 + i * 50); },
    lose: (o, t) => { mallet(o, 392, t, .13, .5); mallet(o, 330, t + .16, .13, .5); mallet(o, 262, t + .34, .13, .8); },
    seat: (o, t) => { bub(o, t, .14, 300); bub(o, t + .08, .12, 420); mallet(o, 523, t + .14, .1, .3); },
    click: (o, t) => { tone(o, 620, t, .045, .09, 'triangle', 420); },
    say: (o, t) => { bub(o, t, .13, 520); },
  };
  function startSea() {
    ambience = ctx.createGain(); ambience.gain.value = S.sea * .16; ambience.connect(master);
    const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; lp.type = 'lowpass'; lp.frequency.value = 230; lfo.frequency.value = .09; lg.gain.value = 90; lfo.connect(lg).connect(lp.frequency); s.connect(lp).connect(ambience); s.start(); lfo.start();
    setInterval(() => { if (S.on && S.sea && ctx.state === 'running' && !document.hidden && Math.random() < .5) { const o = out(Math.random() * 1.6 - .8), t = ctx.currentTime; for (let i = 0; i < 2 + Math.random() * 4; i++) bub(o, t + i * .09, .025 * S.sea * 2, 300 + i * 40); } }, 4200);
  }
  const play = (name, pan = 0, delay = 0) => { if (!S.on || !ctx || ctx.state !== 'running' || !LIB[name]) return; try { LIB[name](out(pan), ctx.currentTime + delay + .005); } catch { /* sound is never worth breaking a hand for */ } };
  const set = o => { Object.assign(S, o); if (master) master.gain.setTargetAtTime(S.on ? S.vol : 0, ctx.currentTime, .03); if (ambience) ambience.gain.setTargetAtTime(S.sea * .16, ctx.currentTime, .1); };
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, boot, { capture: true });

  PUF.sound = { play, set, state: S, boot, list: [['deal', 'Card dealt'], ['flip', 'Card turned'], ['board', 'Board card'], ['check', 'Check'], ['chip', 'Call'], ['bet', 'Bet'], ['raise', 'Raise'], ['allin', 'All-in'], ['fold', 'Fold'], ['collect', 'Pot collected'], ['turn', 'Your turn'], ['tick', 'Time running out'], ['puff', 'Puffer puffs'], ['win', 'Win'], ['bigwin', 'Big win'], ['lose', 'Lose']] };
})();
