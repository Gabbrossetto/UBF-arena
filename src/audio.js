// Lightweight procedural Arcade / Neo Geo SFX synthesizer using Web Audio API
export class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.volume = 0.6;
    this._customBuffers = new Map();
    this._customManifestLoaded = false;
    this._customManifestLoading = false;
    this._customManifest = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this._customManifestLoaded && !this._customManifestLoading) {
      this.preloadCustomSfx();
    }
  }

  async preloadCustomSfx() {
    if (this._customManifestLoaded || this._customManifestLoading) return;
    if (typeof window === 'undefined' || window.location.protocol === 'file:') return;
    this._customManifestLoading = true;
    try {
      const res = await fetch(`assets/sfx/manifest.json?v=${Date.now()}`, { cache: 'no-cache' });
      if (!res.ok) {
        this._customManifestLoading = false;
        return;
      }
      const manifest = await res.json();
      this._customManifest = manifest;
      const entries = [];
      if (manifest.hit && typeof manifest.hit === 'object') {
        for (const [k, file] of Object.entries(manifest.hit)) {
          if (file && typeof file === 'string') entries.push([`hit:${k}`, file]);
        }
      }
      if (manifest.supers && typeof manifest.supers === 'object') {
        for (const [k, file] of Object.entries(manifest.supers)) {
          if (file && typeof file === 'string') entries.push([`super:${k}`, file]);
        }
      }
      if (manifest.supremes && typeof manifest.supremes === 'object') {
        for (const [k, file] of Object.entries(manifest.supremes)) {
          if (file && typeof file === 'string') entries.push([`supreme:${k}`, file]);
        }
      }
      if (manifest.super_ko && typeof manifest.super_ko === 'string') {
        this._superKoCache = `assets/sfx/${manifest.super_ko.replace(/^\/+/, '')}`;
      }
      await Promise.all(entries.map(async ([key, relPath]) => {
        try {
          const clean = relPath.replace(/^\/+/, '');
          const r = await fetch(`assets/sfx/${clean}`);
          if (!r.ok) return;
          const arr = await r.arrayBuffer();
          if (this.ctx) {
            const buf = await this.ctx.decodeAudioData(arr);
            this._customBuffers.set(key, buf);
          }
        } catch (_) {}
      }));
      this._customManifestLoaded = true;
    } catch (_) {
    } finally {
      this._customManifestLoading = false;
    }
  }

  _playCustom(key, vol = 1.0, rate = 1.0) {
    if (this.muted || !this.ctx || this.volume <= 0) return false;
    const buf = this._customBuffers.get(key);
    if (!buf) return false;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const gain = this.ctx.createGain();
      gain.gain.value = vol;
      src.connect(gain);
      gain.connect(this.output);
      src.start(0);
      return true;
    } catch (_) {
      return false;
    }
  }

  get output() {
    return this.masterGain || (this.ctx ? this.ctx.destination : null);
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v)));
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
    return this.muted;
  }

  _tone(freq, endFreq, dur, type = 'square', vol = 0.14, delay = 0) {
    if (this.muted || !this.ctx || this.volume <= 0) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.output);
    osc.start(now);
    osc.stop(now + dur);
  }

  _noise(dur, vol = 0.16, filterFreq = 1200, delay = 0) {
    if (this.muted || !this.ctx || this.volume <= 0) return;
    const now = this.ctx.currentTime + delay;
    const bufSize = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.output);
    src.start(now);
    src.stop(now + dur);
  }

  menuMove() { if (this._playCustom('hit:menu_move', 0.65)) return; this._tone(520, 660, 0.055, 'square', 0.08); }
  menuSelect() {
    if (this._playCustom('hit:menu_select', 0.75)) return;
    this._tone(440, 880, 0.08, 'square', 0.11);
    this._tone(660, 1100, 0.12, 'triangle', 0.11, 0.06);
  }
  whoosh() { if (this._playCustom('hit:whoosh', 0.75)) return; this._noise(0.09, 0.1, 1800); }
  jump() { if (this._playCustom('hit:jump', 0.7)) return; this._tone(180, 420, 0.12, 'triangle', 0.1); }
  dash() { if (this._playCustom('hit:dash', 0.75)) return; this._noise(0.11, 0.12, 900); this._tone(260, 120, 0.1, 'sawtooth', 0.07); }
  hitLight() {
    if (this._playCustom('hit:hit_light', 0.9)) return;
    this._noise(0.08, 0.22, 1400);
    this._tone(210, 70, 0.08, 'square', 0.16);
  }
  hitHeavy() {
    if (this._playCustom('hit:hit_heavy', 1.0)) return;
    this._noise(0.16, 0.3, 850);
    this._tone(150, 40, 0.16, 'sawtooth', 0.22);
    this._tone(95, 32, 0.18, 'triangle', 0.22);
  }
  block() {
    if (this._playCustom('hit:block', 0.85)) return;
    this._tone(880, 440, 0.07, 'square', 0.12);
    this._noise(0.06, 0.14, 2800);
  }
  parry() {
    if (this._playCustom('hit:parry', 0.95)) return;
    this._tone(1046, 1568, 0.12, 'triangle', 0.20);
    this._tone(1568, 2093, 0.18, 'sine', 0.18, 0.04);
    this._tone(784, 1568, 0.16, 'square', 0.09, 0.02);
  }
  special() {
    if (this._playCustom('hit:special', 0.9)) return;
    this._tone(280, 740, 0.18, 'sawtooth', 0.14);
    this._noise(0.16, 0.15, 1600, 0.04);
  }
  superFlash(fighterId) {
    if (fighterId && this._playCustom(`super:${fighterId}`, 1.0)) return;
    if (this._playCustom('hit:super_flash', 1.0)) return;
    this._tone(330, 1320, 0.22, 'sawtooth', 0.18);
    this._tone(660, 1760, 0.26, 'square', 0.14, 0.08);
    this._noise(0.28, 0.2, 2200, 0.05);
  }
  supremeFlash(fighterId) {
    if (fighterId && this._playCustom(`supreme:${fighterId}`, 1.0)) return;
    if (this._playCustom('hit:supreme_flash', 1.0)) return;
    this.superFlash(fighterId);
  }
  supremeExec(fighterId) {
    if (fighterId && this._playCustom(`supreme:${fighterId}_exec`, 1.0)) return;
    if (this._playCustom('hit:supreme_flash', 1.0)) return;
    this.superFlash(fighterId);
  }
  roundStart() {
    if (this._playCustom('hit:round_start', 0.9)) return;
    this._tone(440, 440, 0.1, 'square', 0.12, 0);
    this._tone(554, 554, 0.1, 'square', 0.12, 0.14);
    this._tone(880, 880, 0.22, 'square', 0.15, 0.28);
  }
  ko() {
    if (this._playCustom('hit:ko', 1.0)) return;
    this._noise(0.45, 0.32, 500);
    this._tone(180, 32, 0.48, 'sawtooth', 0.24);
    this._tone(120, 28, 0.52, 'square', 0.18, 0.06);
  }
  visceralExplosion() {
    if (this._playCustom('hit:visceral_explosion', 1.0)) return;
    // Deep meaty splat + wet crunch + bone crackle (+50% louder!)
    this._noise(0.55, 0.57, 360);
    this._noise(0.28, 0.45, 1450, 0.03);
    this._noise(0.20, 0.39, 2600, 0.09);
    this._tone(140, 26, 0.50, 'sawtooth', 0.42);
    this._tone(95, 22, 0.58, 'triangle', 0.39, 0.04);
    this._tone(340, 85, 0.14, 'square', 0.23, 0.07);
    this._tone(260, 60, 0.18, 'square', 0.20, 0.15);
  }
  async playCustomSuperKO(onStart, onEnd) {
    if (this.muted) return;
    const embedded = window.__EMBEDDED_ASSETS__ && window.__EMBEDDED_ASSETS__.sfx;
    let url = embedded && embedded.super_ko ? embedded.super_ko : null;

    if (!url && window.location.protocol !== 'file:') {
      if (this._superKoCache === undefined) {
        this._superKoCache = false;
        for (const ext of ['m4a', 'mp3', 'ogg', 'wav']) {
          const candidate = `assets/sfx/super_ko.${ext}`;
          try {
            const res = await fetch(candidate, { method: 'HEAD' });
            if (res.ok) {
              this._superKoCache = candidate;
              break;
            }
          } catch (_) {}
        }
      }
      url = this._superKoCache || null;
    }

    if (onStart) onStart();

    if (url) {
      const el = new Audio(url);
      el.volume = Math.min(1, 0.85 * this.volume);
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        if (onEnd) onEnd();
      };
      el.addEventListener('ended', done, { once: true });
      el.addEventListener('error', done, { once: true });
      el.play().catch(done);
    } else {
      // Dramatic arcade Brutality/Fatality synth sting fallback
      this._tone(220, 110, 0.35, 'sawtooth', 0.18, 0.18);
      this._tone(164, 82, 0.45, 'square', 0.16, 0.32);
      this._tone(110, 55, 0.60, 'sawtooth', 0.20, 0.46);
      if (onEnd) setTimeout(onEnd, 1150);
    }
  }
  win() {
    if (this._playCustom('hit:win', 0.9)) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this._tone(n, n, 0.14, 'square', 0.11, i * 0.11));
  }
  maxMode() {
    if (this._playCustom('hit:max_mode', 0.9)) return;
    this._noise(0.18, 0.16, 1200);
    this._tone(240, 880, 0.24, 'sawtooth', 0.16, 0);
    this._tone(480, 1240, 0.22, 'square', 0.12, 0.06);
  }
  guardCrush() {
    if (this._playCustom('hit:guard_crush', 0.95)) return;
    this._noise(0.28, 0.24, 1800);
    this._tone(620, 110, 0.28, 'sawtooth', 0.18, 0);
    this._tone(980, 260, 0.16, 'square', 0.12, 0.04);
  }
  guardCancel() {
    if (this._playCustom('hit:guard_cancel', 0.9)) return;
    this._noise(0.14, 0.18, 1600);
    this._tone(360, 1080, 0.18, 'triangle', 0.16, 0);
    this._tone(720, 420, 0.16, 'square', 0.11, 0.05);
  }
  clash() {
    if (this._playCustom('hit:clash', 0.95)) return;
    this._noise(0.10, 0.20, 2800);
    this._tone(1480, 920, 0.14, 'square', 0.15, 0);
    this._tone(2120, 1340, 0.11, 'triangle', 0.13, 0.02);
  }
  throwImpact() {
    if (this._playCustom('hit:throw_impact', 0.95)) return;
    this._noise(0.16, 0.20, 650);
    this._tone(180, 48, 0.22, 'sawtooth', 0.18, 0);
  }
  wallBounce() {
    if (this._playCustom('hit:wall_bounce', 0.95)) return;
    this._noise(0.18, 0.22, 520);
    this._tone(140, 42, 0.24, 'triangle', 0.20, 0);
  }
  counterHit() {
    if (this._playCustom('hit:counter_hit', 1.0)) return;
    // Crisp high-impact counter crack + sub-bass thump so counter hits sound unmistakable
    this._noise(0.08, 0.24, 3200);
    this._tone(1040, 1680, 0.09, 'square', 0.16, 0);
    this._tone(520, 1280, 0.08, 'triangle', 0.14, 0.015);
    this._tone(190, 52, 0.22, 'sawtooth', 0.22, 0.02);
  }
  riskCancel() {
    if (this._playCustom('hit:risk_cancel', 0.9)) return;
    // Simplified Roman Cancel / Drive Rush time-ripple chime + air burst
    this._noise(0.11, 0.16, 2600);
    this._tone(520, 1420, 0.14, 'triangle', 0.16, 0);
    this._tone(780, 1860, 0.12, 'sine', 0.14, 0.03);
    this._tone(260, 640, 0.11, 'square', 0.08, 0.01);
  }
  armorClang() {
    if (this._playCustom('hit:armor_clang', 0.95)) return;
    // Heavy metallic clang when a Heavy fighter absorbs a hit with Super Armor
    this._noise(0.09, 0.20, 1900);
    this._tone(680, 420, 0.14, 'square', 0.16, 0);
    this._tone(1120, 740, 0.11, 'triangle', 0.13, 0.015);
    this._tone(140, 65, 0.16, 'sawtooth', 0.17, 0);
  }
  dummyVoiceBlip(charCode = 65) {
    // Undertale-style crisp retro vocal blip per printed letter!
    const jitter = ((charCode * 17) % 7 - 3) * 18;
    const baseFreq = 355 + jitter;
    this._tone(baseFreq, baseFreq * 0.92, 0.042, 'square', 0.065, 0);
  }
  tutorialPass() {
    // Cheerful arcade level-clear jingle when passing a tutorial objective!
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._tone(n, n * 1.01, 0.11, 'triangle', 0.13, i * 0.075);
      this._tone(n * 0.5, n * 0.5, 0.09, 'square', 0.05, i * 0.075);
    });
  }
  superClashFinish() {
    if (this._playCustom('hit:super_clash_finish', 1.0)) return;
    // Massive cinematic anime/KOF shockwave + sub-bass boom + roaring blast
    this._noise(0.14, 0.34, 2400);
    this._tone(190, 28, 0.72, 'sine', 0.36, 0);
    this._tone(320, 44, 0.55, 'sawtooth', 0.24, 0.02);
    this._noise(0.58, 0.30, 420);
    this._tone(1320, 380, 0.32, 'triangle', 0.16, 0.04);
    this._tone(95, 24, 0.65, 'sawtooth', 0.22, 0.16);
  }
  electricShock() {
    if (this._playCustom('hit:electric_shock', 0.95)) return;
    // High-voltage arcade electrocution buzz + crackling arc bursts
    this._noise(0.12, 0.22, 3400);
    this._tone(120, 95, 0.42, 'sawtooth', 0.16, 0);
    this._tone(60, 54, 0.46, 'square', 0.14, 0.01);
    for (let i = 0; i < 6; i++) {
      const t = i * 0.065;
      this._tone(1600 + (i % 2) * 750, 420 + (i % 3) * 260, 0.048, 'square', 0.11, t);
      this._noise(0.045, 0.16, 4200 - i * 280);
    }
  }
  iceFreeze() {
    // Crystalline freezing chime sweep + icy frost wind + cold lock thud
    this._noise(0.28, 0.16, 4800);
    this._tone(160, 52, 0.26, 'sine', 0.18, 0);
    const notes = [1318, 1760, 2093, 2637, 3136, 3520];
    notes.forEach((f, i) => {
      const t = i * 0.048;
      this._tone(f, f * 1.12, 0.22, 'triangle', 0.10, t);
      this._tone(f * 1.5, f * 1.45, 0.14, 'sine', 0.06, t + 0.015);
    });
  }
  iceShatter() {
    // Crisp shattering ice shards burst
    this._noise(0.16, 0.22, 5200);
    for (let i = 0; i < 5; i++) {
      const t = i * 0.028;
      this._tone(2400 - i * 280, 900 - i * 110, 0.08, 'triangle', 0.11, t);
    }
  }
  subPoof() {
    // Classic substitution jutsu "POOF!" + crisp wooden pop + airy smoke burst
    this._tone(420, 140, 0.09, 'triangle', 0.22, 0);
    this._tone(780, 310, 0.06, 'sine', 0.14, 0.015);
    this._noise(0.18, 0.24, 1650);
    this._noise(0.12, 0.14, 3200);
  }
  logoSlashImpact() {
    // Sharp anime/arcade cutting slash as the stone logo slices down, followed by heavy stone slam
    this._noise(0.16, 0.28, 3600, 0);
    this._tone(2400, 460, 0.15, 'sawtooth', 0.14, 0);
    this._tone(1680, 320, 0.14, 'triangle', 0.12, 0.02);
    // Heavy stone impact thud right as it locks onto the brick wall
    this._tone(165, 34, 0.42, 'sine', 0.34, 0.12);
    this._tone(230, 48, 0.30, 'sawtooth', 0.20, 0.12);
    this._noise(0.28, 0.30, 620, 0.12);
    this._tone(920, 1380, 0.18, 'triangle', 0.09, 0.14);
  }
  whistle() {
    if (this._playCustom('hit:whistle', 0.9)) return;
    // Two-tone cowboy whistle to summon the cattle stampede
    this._tone(1550, 2400, 0.22, 'sine', 0.18, 0);
    this._tone(1550, 2400, 0.22, 'triangle', 0.08, 0);
    this._tone(2400, 1950, 0.30, 'sine', 0.16, 0.20);
    this._tone(2400, 1950, 0.30, 'triangle', 0.07, 0.20);
    this._noise(0.18, 0.06, 2600, 0.06);
  }
  stampedeHoof() {
    if (this._playCustom('hit:stampede_hoof', 0.9)) return;
    // Randomized low percussive hoof thud + dirt scuff noise burst
    const f0 = 85 + Math.random() * 30;
    const f1 = 32 + Math.random() * 12;
    this._tone(f0, f1, 0.09, 'triangle', 0.22, 0);
    this._noise(0.08, 0.18, 450 + Math.random() * 250, 0);
  }
  motoHorn() {
    if (this._playCustom('hit:moto_horn', 0.95)) return;
    // Classic Brazilian motoboy double-beep "BIP! BIP!" horn
    const base = 420 + Math.random() * 55;
    this._tone(base, base * 0.99, 0.09, 'sawtooth', 0.13, 0);
    this._tone(base * 1.24, base * 1.22, 0.09, 'square', 0.08, 0);
    this._tone(base, base * 0.99, 0.11, 'sawtooth', 0.14, 0.12);
    this._tone(base * 1.24, base * 1.22, 0.11, 'square', 0.08, 0.12);
  }
  motoRev() {
    if (this._playCustom('hit:moto_rev', 0.95)) return;
    // Quick motorcycle engine rev "VRRUUUM!"
    this._tone(95, 210, 0.16, 'sawtooth', 0.11, 0);
    this._tone(210, 125, 0.14, 'sawtooth', 0.09, 0.16);
    this._noise(0.24, 0.08, 680, 0);
  }
  fakeNattyCrash() {
    if (this._playCustom('hit:fake_natty_crash', 1.0)) return;
    // Funny deflating balloon + sad trombone "womp womp womp womppp!" for FAKE NATTY crash
    this._noise(0.28, 0.14, 1800, 0);
    this._tone(311, 293, 0.24, 'sawtooth', 0.18, 0.02);
    this._tone(293, 277, 0.24, 'sawtooth', 0.18, 0.28);
    this._tone(277, 261, 0.24, 'sawtooth', 0.18, 0.54);
    this._tone(261, 142, 0.62, 'sawtooth', 0.20, 0.80);
    this._tone(261, 142, 0.62, 'triangle', 0.14, 0.80);
  }
}
