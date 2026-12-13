import { ROSTER } from './roster.js?v=23';
import { STAGES } from './stage.js?v=23';
import { ArcadeAudio } from './audio.js?v=23';
import { ChiptuneBGM } from './bgm.js?v=23';
import { GameEngine } from './engine.js?v=23';

const audio = new ArcadeAudio();
const bgm = new ChiptuneBGM(audio);
const state = {
  mode: 'cpu',
  difficulty: 'normal',
  stageIndex: 'auto',
  p1Index: 0,
  p2Index: 1,
  pickTarget: 1, // 1 or 2
  brutalEnabled: true,
};

const assets = { sprites: {}, portraits: {}, stages: {}, hitFx: null, goreFx: null };
let engine = null;

// DOM refs
const selectScreen = document.getElementById('select-screen');
const arenaScreen = document.getElementById('arena-screen');
const rosterGrid = document.getElementById('roster-grid');
const p1Preview = document.getElementById('p1-preview');
const p2Preview = document.getElementById('p2-preview');
const targetP1Btn = document.getElementById('target-p1');
const targetP2Btn = document.getElementById('target-p2');
const diffGroup = document.getElementById('diff-group');
const btnFight = document.getElementById('btn-fight');
const btnBack = document.getElementById('btn-back');
const btnBrutal = document.getElementById('btn-brutal');
const btnBgm = document.getElementById('btn-bgm');
const btnMute = document.getElementById('btn-mute');
const btnMoves = document.getElementById('btn-moves');
const movesDialog = document.getElementById('moves-dialog');
const btnCloseMoves = document.getElementById('btn-close-moves');
const movesContent = document.getElementById('moves-content');
const matchOverBar = document.getElementById('match-over-bar');
const btnRematch = document.getElementById('btn-rematch');
const btnSelectAgain = document.getElementById('btn-select-again');
const canvas = document.getElementById('game-canvas');

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function loadAllAssets() {
  // Support both modular file fetch and embedded inline bundle (window.__EMBEDDED_ASSETS__)
  const embedded = window.__EMBEDDED_ASSETS__ || null;

  const charPromises = ROSTER.map(async (char) => {
    if (embedded) {
      const [atlasImg, portraitImg] = await Promise.all([
        loadImage(embedded.sprites[char.id].png),
        loadImage(embedded.portraits[char.id]),
      ]);
      assets.sprites[char.id] = { data: embedded.sprites[char.id].json, img: atlasImg };
      assets.portraits[char.id] = portraitImg;
    } else {
      const [data, atlasImg, portraitImg] = await Promise.all([
        fetch(`assets/sprites/${char.id}.json?v=23`).then((r) => r.json()),
        loadImage(`assets/sprites/${char.id}.png?v=23`),
        loadImage(`assets/portraits/${char.id}.png?v=23`),
      ]);
      assets.sprites[char.id] = { data, img: atlasImg };
      assets.portraits[char.id] = portraitImg;
    }
  });

  const stagePromises = STAGES.map(async (st) => {
    const src = embedded && embedded.stages ? embedded.stages[st.id] : `${st.file}?v=23`;
    assets.stages[st.id] = await loadImage(src);
  });

  const fxPromise = (async () => {
    if (embedded && embedded.hitFx) {
      const img = await loadImage(embedded.hitFx.png);
      assets.hitFx = { data: embedded.hitFx.json, img };
    } else {
      const [data, img] = await Promise.all([
        fetch('assets/fx/hit_fx.json?v=23').then((r) => r.json()),
        loadImage('assets/fx/hit_fx.png?v=23'),
      ]);
      assets.hitFx = { data, img };
    }
  })();

  const gorePromise = (async () => {
    if (embedded && embedded.goreFx) {
      const img = await loadImage(embedded.goreFx.png);
      assets.goreFx = { data: embedded.goreFx.json, img };
    } else {
      const [data, img] = await Promise.all([
        fetch('assets/fx/gore_fx.json?v=23').then((r) => r.json()),
        loadImage('assets/fx/gore_fx.png?v=23'),
      ]);
      assets.goreFx = { data, img };
    }
  })();

  await Promise.all([...charPromises, ...stagePromises, fxPromise, gorePromise]);
}

function getPortraitSrc(id) {
  return window.__EMBEDDED_ASSETS__
    ? window.__EMBEDDED_ASSETS__.portraits[id]
    : `assets/portraits/${id}.png`;
}

function renderPreview(el, char, slot) {
  const slotLabel = slot === 1 ? 'PLAYER 1' : (state.mode === 'cpu' ? 'CPU' : 'PLAYER 2');
  el.innerHTML = `
    <img class="preview-portrait" src="${getPortraitSrc(char.id)}" alt="${char.name}" />
    <div class="preview-info">
      <div class="preview-slot ${slot === 1 ? 'p1' : 'p2'}">${slotLabel}</div>
      <div class="preview-name" style="color:${char.accent}">${char.name}</div>
      <div class="preview-sub">${char.subtitle} · HP ${char.maxHp}</div>
      <div class="preview-specials">
        <div><b>Esp.1:</b> ${char.moves.special1.name} · <b>Esp.2:</b> ${char.moves.special2.name}</div>
        <div><b>SUPER:</b> ${char.moves.super.name}</div>
      </div>
    </div>
  `;
}

function renderRoster() {
  rosterGrid.innerHTML = '';
  ROSTER.forEach((char, idx) => {
    const isP1 = idx === state.p1Index;
    const isP2 = idx === state.p2Index;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'roster-card';
    if (isP1 && isP2) card.classList.add('selected-both');
    else if (isP1) card.classList.add('selected-p1');
    else if (isP2) card.classList.add('selected-p2');

    card.innerHTML = `
      <div class="card-badges">
        <span>${isP1 ? '<span class="badge-p1">P1</span>' : ''}</span>
        <span>${isP2 ? `<span class="badge-p2">${state.mode === 'cpu' ? 'CPU' : 'P2'}</span>` : ''}</span>
      </div>
      <img src="${getPortraitSrc(char.id)}" alt="${char.name}" />
      <span class="card-name">${char.name}</span>
    `;

    card.addEventListener('click', () => {
      audio.init();
      audio.menuSelect();
      if (state.pickTarget === 1) {
        state.p1Index = idx;
      } else {
        state.p2Index = idx;
      }
      updateSelectUI();
    });

    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      audio.init();
      audio.menuSelect();
      state.p2Index = idx;
      updateSelectUI();
    });

    rosterGrid.appendChild(card);
  });
}

function updateSelectUI() {
  renderPreview(p1Preview, ROSTER[state.p1Index], 1);
  renderPreview(p2Preview, ROSTER[state.p2Index], 2);
  renderRoster();

  targetP1Btn.className = `target-pill ${state.pickTarget === 1 ? 'active-p1' : ''}`;
  targetP2Btn.className = `target-pill ${state.pickTarget === 2 ? 'active-p2' : ''}`;
  targetP1Btn.textContent = state.pickTarget === 1 ? 'Selecionando: P1' : 'Escolher P1';
  targetP2Btn.textContent = state.pickTarget === 2
    ? `Selecionando: ${state.mode === 'cpu' ? 'CPU' : 'P2'}`
    : `Escolher ${state.mode === 'cpu' ? 'CPU' : 'P2'}`;

  diffGroup.classList.toggle('hidden', state.mode !== 'cpu');
}

function buildMovesDialog() {
  const mechanicsCard = `
    <div class="move-card" style="grid-column: 1 / -1; border-color: #f97316;">
      <h3 style="color:#fb923c">🔥 SISTEMAS DE COMBATE KOF</h3>
      <ul>
        <li><b>MAX Mode (Q ou J+K / 7 ou 1+2 — 1 Barra):</b> 8s de aura flamejante, +20% de dano e permite <b>Super Cancel</b> (cancelar Especial direto em SUPER!).</li>
        <li><b>Agarrão (Frente + K / Frente + 2 de perto):</b> Quebra a defesa do oponente e arremessa com possibilidade de Wall Bounce.</li>
        <li><b>Guard Crush (Barra abaixo da vida):</b> Defender golpes seguidos enche a barra; ao estourar, o defensor fica atordoado por 1.1s!</li>
        <li><b>Guard Cancel (Q, U ou I / 7, 4 ou 5 defendendo — 1 Barra):</b> Onda de choque que empurra o rival para longe e alivia pressão.</li>
        <li><b>Air Juggle / Wall Bounce / Counter Hit / Clash:</b> Continue combos no ar após Uppercuts, quique o rival na parede, puna startups com <b>COUNTER! (+25%)</b> e choque ataques simultâneos com <b>CLASH!</b></li>
      </ul>
    </div>
  `;
  movesContent.innerHTML = mechanicsCard + ROSTER.map((c) => `
    <div class="move-card">
      <h3 style="color:${c.accent}">${c.name} — ${c.subtitle}</h3>
      <ul>
        <li><b>J / 1:</b> ${c.moves.light.name} (${c.moves.light.damage} dano)</li>
        <li><b>K / 2:</b> ${c.moves.heavy.name} (${c.moves.heavy.damage} dano)</li>
        <li><b>L / 3:</b> ${c.moves.kick.name} (${c.moves.kick.damage} dano)</li>
        <li><b>U / 4 (Especial 1):</b> ${c.moves.special1.name} (${c.moves.special1.damage} dano)</li>
        <li><b>I / 5 (Especial 2):</b> ${c.moves.special2.name} (${c.moves.special2.damage} dano)</li>
        <li><b>O / Espaço / 6 (SUPER — 1 Barra):</b> ${c.moves.super.name} (${c.moves.super.damage} dano)</li>
      </ul>
    </div>
  `).join('');
}

function startFight() {
  audio.init();
  audio.menuSelect();
  selectScreen.classList.add('hidden');
  arenaScreen.classList.remove('hidden');
  btnBack.classList.remove('hidden');
  matchOverBar.classList.add('hidden');

  if (!engine) {
    engine = new GameEngine(canvas, audio, assets, () => {
      matchOverBar.classList.remove('hidden');
    }, bgm);
  }

  engine.startMatch({
    p1Config: ROSTER[state.p1Index],
    p2Config: ROSTER[state.p2Index],
    mode: state.mode,
    difficulty: state.difficulty,
    stageIndex: state.stageIndex,
    brutalEnabled: state.brutalEnabled,
  });
  bgm.setDucked(false);
  bgm.play(engine.stage.id);
  canvas.focus();
}

function returnToSelect() {
  if (engine) engine.stop();
  arenaScreen.classList.add('hidden');
  selectScreen.classList.remove('hidden');
  btnBack.classList.add('hidden');
  matchOverBar.classList.add('hidden');
  bgm.setDucked(false);
  bgm.play('select');
}

function bindUI() {
  const unlockSelectBgm = () => {
    audio.init();
    if (!selectScreen.classList.contains('hidden')) {
      bgm.play('select');
    }
  };
  document.addEventListener('pointerdown', unlockSelectBgm, { once: true });

  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      state.mode = btn.dataset.mode;
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      updateSelectUI();
    });
  });

  document.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      state.difficulty = btn.dataset.diff;
      document.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.querySelectorAll('[data-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      state.stageIndex = btn.dataset.stage === 'auto' ? 'auto' : Number(btn.dataset.stage);
      document.querySelectorAll('[data-stage]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  targetP1Btn.addEventListener('click', () => { audio.init(); audio.menuMove(); state.pickTarget = 1; updateSelectUI(); });
  targetP2Btn.addEventListener('click', () => { audio.init(); audio.menuMove(); state.pickTarget = 2; updateSelectUI(); });

  btnFight.addEventListener('click', startFight);
  btnRematch.addEventListener('click', startFight);
  btnBack.addEventListener('click', returnToSelect);
  btnSelectAgain.addEventListener('click', returnToSelect);

  btnBrutal.addEventListener('click', () => {
    audio.init(); audio.menuMove();
    state.brutalEnabled = !state.brutalEnabled;
    if (engine) engine.brutalEnabled = state.brutalEnabled;
    btnBrutal.textContent = state.brutalEnabled ? 'Brutal: ON' : 'Brutal: OFF';
  });

  btnBgm.addEventListener('click', () => {
    audio.init();
    const on = bgm.toggle();
    btnBgm.textContent = on ? 'Música: ON' : 'Música: OFF';
  });

  btnMute.addEventListener('click', () => {
    audio.init();
    const muted = audio.toggleMute();
    bgm.syncMute();
    btnMute.textContent = muted ? 'Som: OFF' : 'Som: ON';
  });

  btnMoves.addEventListener('click', () => {
    if (typeof movesDialog.showModal === 'function') movesDialog.showModal();
  });
  btnCloseMoves.addEventListener('click', () => movesDialog.close());

  window.addEventListener('keydown', (e) => {
    if (!selectScreen.classList.contains('hidden') && !movesDialog.open) {
      if (e.code === 'Enter') {
        e.preventDefault();
        startFight();
      }
    }
  });
}

async function boot() {
  bindUI();
  buildMovesDialog();
  try {
    await loadAllAssets();
    updateSelectUI();
  } catch (err) {
    console.error('Erro ao carregar sprites:', err);
    p1Preview.innerHTML = `<div style="color:#f87171;padding:12px">Erro ao carregar sprites. Execute via servidor local ou abra a versão standalone.</div>`;
  }
}

boot();
