// 16-bit Arcade Chiptune / FM Music Sequencer (Web Audio API)
// Unique looping soundtrack for each stage + character select screen

const NOTE_FREQ = {};
(function initNotes() {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (let oct = 1; oct <= 7; oct++) {
    for (let i = 0; i < 12; i++) {
      const midi = (oct + 1) * 12 + i;
      NOTE_FREQ[names[i] + oct] = 440 * Math.pow(2, (midi - 69) / 12);
    }
  }
})();

const TRACKS = {
  // Character Select — Neo Geo arcade groove (Am, 124 BPM)
  select: {
    bpm: 124,
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.055,
    bassVol: 0.09,
    drumVol: 0.06,
    lead: [
      'A4', null, 'C5', null, 'E5', null, 'D5', 'C5',
      'B4', null, 'G4', null, 'A4', null, null, null,
      'A4', null, 'C5', 'E5', 'G5', null, 'E5', 'D5',
      'C5', null, 'B4', 'G4', 'A4', null, null, null,
    ],
    bass: [
      'A2', null, 'A2', null, 'A2', null, 'G2', null,
      'G2', null, 'G2', null, 'E2', null, 'G2', null,
      'F2', null, 'F2', null, 'G2', null, 'G2', null,
      'E2', null, 'E2', 'G2', 'A2', null, null, null,
    ],
    drums: [
      'K', null, 'H', null, 'S', null, 'H', null,
      'K', null, 'H', 'K',  'S', null, 'H', null,
    ],
  },

  // Story / Comic Intro — Dramatic 16-bit RPG Quest Theme (Dm, 98 BPM)
  // Customizable on GitHub via assets/music/story.m4a (or .mp3 / .ogg / .wav)
  story: {
    bpm: 98,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadVol: 0.068,
    bassVol: 0.085,
    drumVol: 0.035,
    lead: [
      'D4', null, 'F4', null, 'A4', null, 'G4', 'F4',
      'E4', null, 'C4', null, 'D4', null, null, null,
      'D4', null, 'F4', 'A4', 'C5', null, 'A#4', 'A4',
      'G4', null, 'F4', 'E4', 'D4', null, null, null,
    ],
    bass: [
      'D2', null, null, null, 'D2', null, 'A2', null,
      'C2', null, null, null, 'C2', null, 'G2', null,
      'A#1', null, null, null, 'C2', null, null, null,
      'A1', null, 'A1', null, 'D2', null, null, null,
    ],
    drums: [
      'K', null, null, null, 'H', null, null, null,
      'K', null, 'H', null, 'S', null, null, null,
    ],
  },

  // Oficina do Pano de Pia — 16-bit Garage Rock / Street Funk (Em, 134 BPM)
  garage: {
    bpm: 134,
    leadWave: 'sawtooth',
    bassWave: 'square',
    leadVol: 0.062,
    bassVol: 0.075,
    drumVol: 0.085,
    lead: [
      'E4', 'E4', 'G4', null, 'A4', null, 'B4', 'A4',
      'G4', 'E4', 'D4', null, 'E4', null, null, null,
      'E4', 'G4', 'A4', 'B4', 'D5', null, 'B4', 'A4',
      'G4', 'A4', 'G4', 'E4', 'D4', 'E4', null, null,
      'C5', null, 'C5', 'B4', 'A4', null, 'G4', null,
      'B4', null, 'A4', 'G4', 'E4', null, 'D4', null,
      'E4', 'G4', 'B4', 'E5', 'D5', 'B4', 'A4', 'G4',
      'A4', 'G4', 'E4', 'D4', 'E4', null, null, null,
    ],
    bass: [
      'E2', null, 'E2', 'E2', 'G2', null, 'A2', null,
      'E2', null, 'D2', null, 'E2', null, 'B1', null,
      'E2', null, 'E2', 'G2', 'A2', null, 'B2', null,
      'G2', null, 'A2', null, 'B2', 'A2', 'G2', 'D2',
      'C2', null, 'C2', null, 'D2', null, 'D2', null,
      'E2', null, 'E2', 'G2', 'E2', null, 'D2', null,
      'C2', null, 'D2', null, 'E2', null, 'G2', null,
      'A2', null, 'B2', null, 'E2', null, null, null,
    ],
    drums: [
      'K', 'H', 'H', 'K', 'S', 'H', 'K', 'H',
      'K', 'H', 'K', 'H', 'S', 'H', 'H', 'S',
    ],
  },

  // Dojo de Sumô do Kazan — 16-bit Japanese Taiko & Pentatonic In-Sen (Dm, 120 BPM)
  dojo: {
    bpm: 120,
    leadWave: 'triangle',
    bassWave: 'sawtooth',
    leadVol: 0.085,
    bassVol: 0.075,
    drumVol: 0.11,
    lead: [
      'D5', null, 'D5', 'D#5', 'G5', null, 'D#5', 'D5',
      'C5', null, 'A#4', null, 'A4', null, null, null,
      'D5', null, 'G5', null, 'A5', null, 'G5', 'D#5',
      'D5', 'C5', 'A4', 'C5', 'D5', null, null, null,
      'G5', null, 'G5', 'A5', 'A#5', null, 'A5', 'G5',
      'D#5', null, 'D5', null, 'C5', null, 'A4', null,
      'D5', 'D#5', 'G5', 'A5', 'G5', 'D#5', 'D5', 'C5',
      'A4', null, 'C5', null, 'D5', null, null, null,
    ],
    bass: [
      'D2', null, null, 'D2', 'D2', null, 'A1', null,
      'A#1', null, null, 'A#1', 'A1', null, 'D2', null,
      'D2', null, 'G2', null, 'A2', null, 'G2', null,
      'D2', null, 'C2', null, 'D2', null, 'A1', null,
      'G2', null, null, 'G2', 'D#2', null, 'D2', null,
      'C2', null, null, 'C2', 'A1', null, 'A1', null,
      'D2', null, 'D#2', null, 'G2', null, 'A2', null,
      'A1', null, 'C2', null, 'D2', null, null, null,
    ],
    drums: [
      'T', null, 'T', 'K', 'S', null, 'T', null,
      'T', 'K',  'T', null, 'S', 'T', 'K', null,
    ],
  },

  // Esgoto do Danilo Fim-do-Rato — 16-bit Dark Sewer Action (Cm Phrygian, 140 BPM)
  sewer: {
    bpm: 140,
    leadWave: 'square',
    bassWave: 'sawtooth',
    leadVol: 0.055,
    bassVol: 0.08,
    drumVol: 0.085,
    lead: [
      'C5', 'C#5', 'C5', 'G4', 'D#5', null, 'C#5', 'C5',
      'A#4', 'C5', 'G4', null, 'C5', null, null, null,
      'G4', 'C5', 'D#5', 'F5', 'F#5', 'F5', 'D#5', 'C5',
      'C#5', null, 'A#4', null, 'G4', null, null, null,
      'C5', 'G4', 'C#5', 'G4', 'D#5', 'G4', 'F5', 'D#5',
      'C#5', 'C5', 'A#4', 'G4', 'F4', 'G4', null, null,
      'G5', null, 'F#5', 'F5', 'D#5', 'C#5', 'C5', 'A#4',
      'C5', null, 'G4', 'A#4', 'C5', null, null, null,
    ],
    bass: [
      'C2', 'C2', 'C#2', 'C2', 'G2', null, 'F#2', 'F2',
      'C2', 'C2', 'A#1', 'G1', 'C2', null, 'G1', null,
      'C2', null, 'D#2', null, 'F2', null, 'F#2', null,
      'G2', null, 'F2', null, 'D#2', 'C#2', 'C2', 'G1',
      'C2', 'C2', 'C#2', 'C2', 'D#2', 'D#2', 'F2', 'D#2',
      'C#2', null, 'A#1', null, 'G1', null, 'G1', null,
      'C2', null, 'D#2', 'F2', 'F#2', 'F2', 'D#2', 'C#2',
      'C2', null, 'G1', null, 'C2', null, null, null,
    ],
    drums: [
      'K', 'H', 'S', 'H', 'K', 'K', 'S', 'H',
      'K', 'H', 'H', 'K', 'S', 'H', 'K', 'S',
    ],
  },

  // Fazenda de Soja do Secão — 16-bit Country-Rock / Interior Duel (G Mixolydian, 138 BPM)
  soybean: {
    bpm: 138,
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.06,
    bassVol: 0.095,
    drumVol: 0.08,
    lead: [
      'G4', 'B4', 'D5', 'E5', 'G5', 'E5', 'D5', 'B4',
      'C5', 'E5', 'G5', 'E5', 'D5', null, 'B4', null,
      'G4', 'B4', 'D5', 'F5', 'E5', 'D5', 'B4', 'A4',
      'G4', 'A4', 'B4', 'D5', 'G4', null, null, null,
      'C5', 'C5', 'E5', 'G5', 'A5', 'G5', 'E5', 'C5',
      'B4', 'B4', 'D5', 'G5', 'F5', 'D5', 'B4', 'G4',
      'A4', 'C5', 'E5', 'D5', 'C5', 'B4', 'A4', 'F#4',
      'G4', 'B4', 'D5', 'G5', 'G4', null, null, null,
    ],
    bass: [
      'G2', null, 'D3', null, 'G2', null, 'D3', null,
      'C2', null, 'G2', null, 'D2', null, 'A2', null,
      'G2', null, 'D3', null, 'F2', null, 'C3', null,
      'G2', null, 'D2', null, 'G2', null, 'D2', null,
      'C2', null, 'G2', null, 'C2', null, 'G2', null,
      'G2', null, 'D3', null, 'G2', null, 'D3', null,
      'A2', null, 'E3', null, 'D2', null, 'A2', null,
      'G2', null, 'D2', null, 'G2', null, null, null,
    ],
    drums: [
      'K', null, 'H', 'H', 'S', null, 'H', null,
      'K', 'K',  'H', null, 'S', null, 'H', 'H',
    ],
  },

  // Star Fit Academia do Jobson — 16-bit Workout Synth-Rock (Am, 142 BPM)
  gym: {
    bpm: 142,
    leadWave: 'sawtooth',
    bassWave: 'square',
    leadVol: 0.058,
    bassVol: 0.08,
    drumVol: 0.09,
    lead: [
      'A4', 'A4', 'C5', 'D5', 'E5', null, 'D5', 'C5',
      'A4', 'G4', 'A4', null, 'E4', null, null, null,
      'A4', 'C5', 'E5', 'G5', 'A5', null, 'G5', 'E5',
      'D5', 'C5', 'D5', 'E5', 'C5', 'A4', null, null,
      'F5', null, 'F5', 'E5', 'D5', null, 'C5', null,
      'E5', null, 'D5', 'C5', 'B4', null, 'G4', null,
      'A4', 'C5', 'E5', 'A5', 'G5', 'E5', 'D5', 'C5',
      'B4', 'C5', 'D5', 'E5', 'A4', null, null, null,
    ],
    bass: [
      'A2', 'A2', 'A2', 'G2', 'A2', 'A2', 'C3', 'G2',
      'F2', 'F2', 'F2', 'E2', 'G2', 'G2', 'E2', 'G2',
      'A2', 'A2', 'A2', 'G2', 'A2', 'A2', 'C3', 'D3',
      'F2', 'F2', 'G2', 'G2', 'A2', 'A2', 'E2', 'G2',
      'F2', null, 'F2', 'F2', 'G2', null, 'G2', 'G2',
      'E2', null, 'E2', 'G2', 'A2', null, 'G2', null,
      'F2', null, 'G2', null, 'A2', null, 'C3', null,
      'E2', null, 'G2', null, 'A2', null, null, null,
    ],
    drums: [
      'K', 'H', 'H', 'K', 'S', 'H', 'K', 'H',
      'K', 'K', 'H', 'H', 'S', 'H', 'K', 'S',
    ],
  },

  // Market do Super Autista — 16-bit Upbeat Street Groove (C Major / Funky Arcade, 132 BPM)
  market: {
    bpm: 132,
    leadWave: 'square',
    bassWave: 'triangle',
    leadVol: 0.058,
    bassVol: 0.09,
    drumVol: 0.08,
    lead: [
      'C5', null, 'E5', 'G5', 'A5', null, 'G5', 'E5',
      'D5', 'E5', 'C5', null, 'G4', null, null, null,
      'F5', null, 'E5', 'D5', 'C5', null, 'D5', 'E5',
      'G5', null, 'E5', 'D5', 'C5', null, null, null,
      'A5', null, 'G5', 'E5', 'F5', null, 'E5', 'D5',
      'E5', null, 'D5', 'C5', 'D5', null, 'G4', null,
      'C5', 'D5', 'E5', 'G5', 'A5', 'G5', 'E5', 'D5',
      'C5', null, 'E5', null, 'C5', null, null, null,
    ],
    bass: [
      'C2', null, 'C3', null, 'A2', null, 'G2', null,
      'F2', null, 'G2', null, 'C2', null, 'G2', null,
      'F2', null, 'F2', 'A2', 'G2', null, 'G2', 'B2',
      'C2', null, 'E2', 'G2', 'C2', null, 'G2', null,
      'F2', null, 'F2', null, 'D2', null, 'G2', null,
      'E2', null, 'A2', null, 'D2', null, 'G2', null,
      'C2', null, 'E2', null, 'F2', null, 'G2', null,
      'C2', null, 'G2', null, 'C2', null, null, null,
    ],
    drums: [
      'K', null, 'H', 'K', 'S', null, 'H', null,
      'K', 'H',  'H', 'K', 'S', null, 'H', 'H',
    ],
  },

  // RBS Tratores do Kadu — 16-bit Stressed Heavy Industrial Rock (Dm, 142 BPM)
  tratores: {
    bpm: 142,
    leadWave: 'sawtooth',
    bassWave: 'square',
    leadVol: 0.06,
    bassVol: 0.08,
    drumVol: 0.09,
    lead: [
      'D5', 'D5', 'F5', null, 'G5', 'F5', 'D5', 'C5',
      'D5', null, 'A4', null, 'D5', null, null, null,
      'D5', 'F5', 'G5', 'A5', 'G5', 'F5', 'D5', 'C5',
      'A#4', null, 'C5', null, 'D5', null, null, null,
      'A5', null, 'A5', 'G5', 'F5', null, 'E5', 'D5',
      'F5', null, 'E5', 'D5', 'C5', null, 'A4', null,
      'D5', 'E5', 'F5', 'G5', 'A5', 'G5', 'F5', 'E5',
      'D5', null, 'C5', 'A4', 'D5', null, null, null,
    ],
    bass: [
      'D2', 'D2', 'D2', null, 'F2', null, 'G2', null,
      'D2', 'D2', 'C2', null, 'D2', null, 'A1', null,
      'D2', null, 'F2', null, 'G2', null, 'A2', null,
      'A#1', null, 'C2', null, 'D2', null, 'A1', null,
      'F2', 'F2', 'G2', null, 'A2', null, 'G2', null,
      'F2', null, 'E2', null, 'C2', null, 'A1', null,
      'A#1', null, 'C2', null, 'D2', null, 'F2', null,
      'G2', null, 'A2', null, 'D2', null, null, null,
    ],
    drums: [
      'K', 'H', 'K', 'H', 'S', 'H', 'K', 'H',
      'K', 'K', 'H', 'K', 'S', 'H', 'S', 'H',
    ],
  },

  // Laboratório de Treino & Tutorial — Synthwave / Training Lab Groove (Cm, 114 BPM)
  // Customizable on GitHub via assets/music/training.m4a (or .mp3 / .ogg / .wav)
  training: {
    bpm: 114,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadVol: 0.058,
    bassVol: 0.088,
    drumVol: 0.048,
    lead: [
      'C5', null, 'D#5', null, 'G5', null, 'F5', 'D#5',
      'D5', null, 'A#4', null, 'C5', null, null, null,
      'C5', null, 'D#5', 'G5', 'A#5', null, 'G5', 'F5',
      'D#5', null, 'D5', 'A#4', 'C5', null, null, null,
    ],
    bass: [
      'C2', null, 'C2', null, 'G2', null, 'C2', null,
      'A#1', null, 'A#1', null, 'F2', null, 'A#1', null,
      'G#1', null, 'G#1', null, 'D#2', null, 'G#1', null,
      'G1', null, 'G1', 'A#1', 'C2', null, null, null,
    ],
    drums: [
      'K', null, 'H', null, 'S', null, 'H', null,
      'K', null, 'H', 'K',  'S', null, 'H', 'H',
    ],
  },
};

const CUSTOM_AUDIO_EXTS = ['m4a', 'mp3', 'ogg', 'wav'];
const CUSTOM_AUDIO_VERSION = '92';
const MULTI_TRACK_STAGES = new Set(['garage', 'dojo', 'sewer', 'soybean', 'gym', 'market', 'tratores']);
const KNOWN_CUSTOM_TRACKS = {
  select:   `assets/music/select.m4a?v=${CUSTOM_AUDIO_VERSION}`,
  story:    `assets/music/story.ogg?v=${CUSTOM_AUDIO_VERSION}`,
  garage:   `assets/music/garage.m4a?v=${CUSTOM_AUDIO_VERSION}`,
  dojo:     `assets/music/dojo.m4a?v=${CUSTOM_AUDIO_VERSION}`,
  sewer:    `assets/music/sewer.m4a?v=${CUSTOM_AUDIO_VERSION}`,
  soybean:  `assets/music/soybean.m4a?v=${CUSTOM_AUDIO_VERSION}`,
  gym:      `assets/music/gym.m4a?v=${CUSTOM_AUDIO_VERSION}`,
  market:   `assets/music/market.m4a?v=${CUSTOM_AUDIO_VERSION}`,
  tratores: `assets/music/tratores.m4a?v=${CUSTOM_AUDIO_VERSION}`,
};

export class ChiptuneBGM {
  constructor(audio) {
    this.audio = audio;
    this.enabled = true;
    this._variantPoolCache = {};
    this._lastVariantUrl = {};
    this.currentTrackId = null;
    this.step = 0;
    this._timer = null;
    this.ducked = false;
    this._customCache = {}; // trackId -> url string | false
    this._audioEl = null;
    this._sharedAudio = null;
    this._playToken = 0;
    this._fadeTimer = null;
    this._pausedForSfx = false;
    this._pendingUnlock = false;
    this._unlockArmed = false;
    this._boundUnlockRetry = () => this.unlock();
  }

  _getAudioEl() {
    if (!this._sharedAudio) {
      this._sharedAudio = new Audio();
      this._sharedAudio.loop = true;
      this._sharedAudio.preload = 'auto';
    }
    return this._sharedAudio;
  }

  _armUnlockRetry() {
    if (this._unlockArmed || typeof document === 'undefined') return;
    this._unlockArmed = true;
    document.addEventListener('click', this._boundUnlockRetry, true);
    document.addEventListener('touchend', this._boundUnlockRetry, true);
    document.addEventListener('pointerdown', this._boundUnlockRetry, true);
    document.addEventListener('keydown', this._boundUnlockRetry, true);
    document.addEventListener('touchstart', this._boundUnlockRetry, true);
  }

  _clearUnlockRetry() {
    if (!this._unlockArmed || typeof document === 'undefined') return;
    this._unlockArmed = false;
    document.removeEventListener('click', this._boundUnlockRetry, true);
    document.removeEventListener('touchend', this._boundUnlockRetry, true);
    document.removeEventListener('pointerdown', this._boundUnlockRetry, true);
    document.removeEventListener('keydown', this._boundUnlockRetry, true);
    document.removeEventListener('touchstart', this._boundUnlockRetry, true);
  }

  _clearFade() {
    if (this._fadeTimer) {
      clearInterval(this._fadeTimer);
      this._fadeTimer = null;
    }
  }

  _targetVol() {
    if (this.audio && this.audio.muted) return 0;
    const master = this.audio ? Math.max(0, Math.min(1, this.audio.volume)) : 1;
    return Math.max(0, Math.min(1, (this.ducked ? 0.16 : 0.48) * master));
  }

  syncVolume() {
    if (this._audioEl && !this._pausedForSfx && !this._fadeTimer) {
      this._audioEl.volume = this._targetVol();
    }
  }

  fadeOutAndPause(durationMs = 450) {
    this._clearFade();
    this._pausedForSfx = true;
    if (this._audioEl) {
      const el = this._audioEl;
      const startVol = el.volume;
      const steps = 15;
      const stepMs = Math.max(15, durationMs / steps);
      let i = 0;
      this._fadeTimer = setInterval(() => {
        i += 1;
        el.volume = Math.max(0, startVol * (1 - i / steps));
        if (i >= steps) {
          this._clearFade();
          if (this._pausedForSfx) el.pause();
        }
      }, stepMs);
    } else if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  resumeWithFadeIn(durationMs = 650) {
    if (!this._pausedForSfx) return;
    this._pausedForSfx = false;
    this._clearFade();
    if (!this.enabled || !this.currentTrackId) return;

    if (this._audioEl) {
      const el = this._audioEl;
      const token = this._playToken;
      const trackId = this.currentTrackId;
      el.volume = 0;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          if (token !== this._playToken || !this.enabled || this.currentTrackId !== trackId) return;
          if (err && err.name === 'AbortError') return;
          this._pendingUnlock = true;
          this._armUnlockRetry();
        });
      }
      const steps = 20;
      const stepMs = Math.max(15, durationMs / steps);
      let i = 0;
      this._fadeTimer = setInterval(() => {
        i += 1;
        const target = this._targetVol();
        el.volume = Math.min(target, target * (i / steps));
        if (i >= steps) {
          this._clearFade();
          el.volume = this._targetVol();
        }
      }, stepMs);
    } else if (this._getSyncCustomUrl(this.currentTrackId)) {
      this._startTrack(this.currentTrackId);
    } else {
      this._startLoop();
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) {
      this._stopAll();
    } else if (this.currentTrackId) {
      this._startTrack(this.currentTrackId);
    }
    return this.enabled;
  }

  syncMute() {
    if (this._audioEl) {
      this._audioEl.muted = Boolean(this.audio.muted);
    }
  }

  play(trackId) {
    if (!TRACKS[trackId]) return;
    const hasCustom = Boolean(this._getSyncCustomUrl(trackId));
    const playingCustom = Boolean(this._audioEl && !this._audioEl.paused && !this._audioEl.error && !this._pendingUnlock && !this._timer);
    const playingSynth = Boolean(!hasCustom && this._timer);
    if (this.currentTrackId === trackId && !this._pausedForSfx && (playingCustom || playingSynth)) {
      return;
    }
    this.currentTrackId = trackId;
    this.step = 0;
    this._stopAll();
    if (this.enabled) this._startTrack(trackId);
  }

  unlock() {
    if (!this.enabled || !this.currentTrackId || this._pausedForSfx) return;
    const syncUrl = this._getSyncCustomUrl(this.currentTrackId);
    if (this._audioEl) {
      if (!this._audioEl.paused && !this._pendingUnlock && !this._audioEl.error) {
        this._clearUnlockRetry();
        return;
      }
      if (this._audioEl.error) {
        this._startTrack(this.currentTrackId);
        return;
      }
      const trackId = this.currentTrackId;
      const token = this._playToken;
      this._audioEl.volume = this._targetVol();
      this._audioEl.muted = Boolean(this.audio && this.audio.muted);
      const p = this._audioEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (token === this._playToken && this.currentTrackId === trackId) {
            this._pendingUnlock = false;
            this._clearUnlockRetry();
            if (this._timer) {
              clearInterval(this._timer);
              this._timer = null;
            }
          }
        }).catch((err) => {
          if (token !== this._playToken || !this.enabled || this.currentTrackId !== trackId) return;
          if (err && err.name === 'AbortError') return;
          if (err && err.name === 'NotSupportedError' && !syncUrl) {
            this._audioEl = null;
            this._startLoop();
            return;
          }
          this._pendingUnlock = true;
          this._armUnlockRetry();
        });
      } else {
        this._pendingUnlock = false;
        this._clearUnlockRetry();
      }
      return;
    }
    if (syncUrl || this._pendingUnlock) {
      this._pendingUnlock = false;
      this._startTrack(this.currentTrackId);
    }
  }

  stop() {
    this.currentTrackId = null;
    this._stopAll();
  }

  setDucked(val) {
    this.ducked = val;
    if (this._audioEl && !this._pausedForSfx) {
      this._audioEl.volume = this._targetVol();
    }
  }

  _stopAll() {
    this._playToken += 1;
    this._pausedForSfx = false;
    this._pendingUnlock = false;
    this._clearUnlockRetry();
    this._clearFade();
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    if (this._audioEl) {
      try {
        this._audioEl.onended = null;
        this._audioEl.onerror = null;
        this._audioEl.pause();
        if (this._audioEl.readyState >= 1) {
          this._audioEl.currentTime = 0;
        }
      } catch (_) {}
      this._audioEl = null;
    }
  }

  _getSyncCustomUrl(trackId) {
    // Embedded standalone audio support
    const embedded = typeof window !== 'undefined' && window.__EMBEDDED_ASSETS__ && window.__EMBEDDED_ASSETS__.music;
    if (embedded && embedded[trackId]) return embedded[trackId];

    // On file:// without embedded music, skip fetch probes and use 16-bit synth
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
      return null;
    }

    const known = KNOWN_CUSTOM_TRACKS[trackId];
    if (known) {
      if (known.includes('.ogg')) {
        const el = this._getAudioEl();
        if (typeof el.canPlayType === 'function' && el.canPlayType('audio/ogg') === '') {
          return undefined;
        }
      }
      return known;
    }

    const cached = this._customCache[trackId];
    if (typeof cached === 'string' && cached) return cached;
    if (cached === false) return null;
    return undefined;
  }

  async _resolveCustomUrl(trackId) {
    const syncUrl = this._getSyncCustomUrl(trackId);
    if (syncUrl !== undefined) return syncUrl;

    let hadNetworkError = false;
    for (const ext of CUSTOM_AUDIO_EXTS) {
      const url = `assets/music/${trackId}.${ext}?v=${CUSTOM_AUDIO_VERSION}`;
      try {
        const res = await fetch(url, { method: 'HEAD' });
        if (res.ok) {
          this._customCache[trackId] = url;
          return url;
        }
      } catch (_) {
        hadNetworkError = true;
      }
    }
    if (!hadNetworkError) {
      this._customCache[trackId] = false;
    }
    return false;
  }

  _playCustomAudio(trackId, customUrl, token, isKnownCustom) {
    if (token !== this._playToken || !this.enabled || this.currentTrackId !== trackId) return;
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }

    const el = this._getAudioEl();
    el.loop = true;
    el.volume = this._targetVol();
    el.muted = Boolean(this.audio && this.audio.muted);
    const sameSrc = typeof el.getAttribute === 'function'
      ? el.getAttribute('src') === customUrl
      : el.src === customUrl;
    if (!sameSrc || el.error) {
      el.src = customUrl;
      if (typeof el.load === 'function') {
        try { el.load(); } catch (_) {}
      }
    } else if (el.readyState >= 1) {
      try {
        el.currentTime = 0;
      } catch (_) {}
    }
    el.onerror = () => {
      if (token !== this._playToken || !this.enabled || this.currentTrackId !== trackId) return;
      this._audioEl = null;
      this._pendingUnlock = false;
      this._clearUnlockRetry();
      this._startLoop();
    };
    this._audioEl = el;
    this._pendingUnlock = false;

    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (token === this._playToken && this.enabled && this.currentTrackId === trackId) {
          this._pendingUnlock = false;
          this._clearUnlockRetry();
          if (this._timer) {
            clearInterval(this._timer);
            this._timer = null;
          }
        }
      }).catch((err) => {
        if (token !== this._playToken || !this.enabled || this.currentTrackId !== trackId) return;
        if (err && err.name === 'AbortError') return;
        if (err && err.name === 'NotSupportedError') {
          this._audioEl = null;
          this._clearUnlockRetry();
          this._startLoop();
          return;
        }
        if (isKnownCustom || !err || err.name === 'NotAllowedError') {
          this._pendingUnlock = true;
          this._armUnlockRetry();
        } else {
          this._audioEl = null;
          this._startLoop();
        }
      });
    } else {
      this._clearUnlockRetry();
    }
  }

  async _resolveStagePool(trackId) {
    if (Array.isArray(this._variantPoolCache[trackId])) {
      return this._variantPoolCache[trackId];
    }
    const slots = [trackId, `${trackId}2`, `${trackId}3`];
    const resolved = await Promise.all(slots.map((slot) => this._resolveCustomUrl(slot)));
    const pool = resolved.filter((u) => typeof u === 'string' && u.length > 0);
    this._variantPoolCache[trackId] = pool;
    return pool;
  }

  _pickRandomStageUrl(trackId, pool) {
    if (!pool || pool.length === 0) return null;
    if (pool.length === 1) return pool[0];
    const last = this._lastVariantUrl[trackId];
    const candidates = pool.filter((u) => u !== last);
    const list = candidates.length > 0 ? candidates : pool;
    const chosen = list[Math.floor(Math.random() * list.length)];
    this._lastVariantUrl[trackId] = chosen;
    return chosen;
  }

  async _startTrack(trackId) {
    const token = ++this._playToken;

    // Fight stages support up to 3 random tracks (e.g. dojo, dojo2, dojo3)
    if (MULTI_TRACK_STAGES.has(trackId)) {
      const cachedPool = this._variantPoolCache[trackId];
      if (Array.isArray(cachedPool)) {
        const picked = this._pickRandomStageUrl(trackId, cachedPool);
        if (picked) {
          this._playCustomAudio(trackId, picked, token, true);
        } else {
          this._startLoop();
        }
        return;
      }
      const pool = await this._resolveStagePool(trackId);
      if (token !== this._playToken || !this.enabled || this.currentTrackId !== trackId) return;
      const picked = this._pickRandomStageUrl(trackId, pool);
      if (picked) {
        this._playCustomAudio(trackId, picked, token, true);
        return;
      }
      this._startLoop();
      return;
    }

    const syncUrl = this._getSyncCustomUrl(trackId);
    if (syncUrl) {
      this._playCustomAudio(trackId, syncUrl, token, Boolean(KNOWN_CUSTOM_TRACKS[trackId]));
      return;
    }
    if (syncUrl === null) {
      this._startLoop();
      return;
    }

    const customUrl = await this._resolveCustomUrl(trackId);
    if (token !== this._playToken || !this.enabled || this.currentTrackId !== trackId) return;

    if (customUrl) {
      this._playCustomAudio(trackId, customUrl, token, false);
      return;
    }

    this._startLoop();
  }

  _startLoop() {
    const track = TRACKS[this.currentTrackId];
    if (!track) return;
    const stepMs = (60 / track.bpm / 4) * 1000; // 16th-note arcade sequencer
    if (this._timer) clearInterval(this._timer);
    this._timer = setInterval(() => this._tick(), stepMs);
  }

  _tick() {
    if (!this.enabled || this.audio.muted || !this.audio.ctx) return;
    if (this.audio.ctx.state !== 'running') return;
    const track = TRACKS[this.currentTrackId];
    if (!track) return;

    const volScale = this.ducked ? 0.3 : 1.0;
    const stepDur = 60 / track.bpm / 4;

    const leadNote = track.lead[this.step % track.lead.length];
    if (leadNote && NOTE_FREQ[leadNote]) {
      this._playNote(NOTE_FREQ[leadNote], stepDur * 0.88, track.leadWave, track.leadVol * volScale, 2600);
    }

    const bassNote = track.bass[this.step % track.bass.length];
    if (bassNote && NOTE_FREQ[bassNote]) {
      this._playNote(NOTE_FREQ[bassNote], stepDur * 0.92, track.bassWave, track.bassVol * volScale, 900);
    }

    const drum = track.drums[this.step % track.drums.length];
    if (drum) {
      this._playDrum(drum, track.drumVol * volScale);
    }

    this.step += 1;
  }

  _playNote(freq, dur, wave, vol, cutoff) {
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.audio.output);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  _playDrum(type, vol) {
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;
    if (type === 'K' || type === 'T') {
      // Kick or deep Japanese Taiko
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(type === 'T' ? 125 : 155, now);
      osc.frequency.exponentialRampToValueAtTime(type === 'T' ? 42 : 36, now + (type === 'T' ? 0.16 : 0.10));
      gain.gain.setValueAtTime(vol * (type === 'T' ? 1.35 : 1.1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (type === 'T' ? 0.18 : 0.11));
      osc.connect(gain);
      gain.connect(this.audio.output);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (type === 'S' || type === 'H') {
      // Snare or Hi-hat noise burst
      const dur = type === 'S' ? 0.09 : 0.035;
      const bufSize = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = type === 'S' ? 'bandpass' : 'highpass';
      filter.frequency.setValueAtTime(type === 'S' ? 1800 : 6500, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol * (type === 'S' ? 0.8 : 0.45), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.audio.output);
      src.start(now);
      src.stop(now + dur);
    }
  }
}
