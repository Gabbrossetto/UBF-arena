import { ROSTER } from './roster.js?v=28';
import { STAGES } from './stage.js?v=28';
import { ArcadeAudio } from './audio.js?v=28';
import { ChiptuneBGM } from './bgm.js?v=28';
import { GameEngine } from './engine.js?v=28';

const audio = new ArcadeAudio();
const bgm = new ChiptuneBGM(audio);
const state = {
  mode: 'cpu',         // 'cpu' | 'pvp' | 'team3v3' | 'arcade' | 'training'
  teamOpponent: 'cpu', // 'cpu' | 'pvp'
  difficulty: 'normal',
  stageIndex: 'auto',
  p1Index: 0,
  p2Index: 1,
  p1Team: [0, 1, 2],
  p2Team: [3, 4, 5],
  pickTarget: 1, // 1 or 2
  brutalEnabled: true,
  showHitboxes: false,
  dummyMode: 'stand', // 'stand' | 'block' | 'cpu'
  arcadeLadder: [],
  arcadeStep: 0,
};

const assets = { sprites: {}, portraits: {}, stages: {}, hitFx: null, goreFx: null };
let engine = null;

// DOM refs
const selectScreen = document.getElementById('select-screen');
const arenaScreen = document.getElementById('arena-screen');
const rosterGrid = document.getElementById('roster-grid');
const p1Preview = document.getElementById('p1-preview');
const p2Preview = document.getElementById('p2-preview');
const pickHint = document.getElementById('pick-hint');
const pickTargetRow = document.getElementById('pick-target-row');
const targetP1Btn = document.getElementById('target-p1');
const targetP2Btn = document.getElementById('target-p2');
const teamOppGroup = document.getElementById('team-opp-group');
const diffGroup = document.getElementById('diff-group');
const stageGroup = document.getElementById('stage-group');
const btnFight = document.getElementById('btn-fight');
const btnBack = document.getElementById('btn-back');
const btnBrutal = document.getElementById('btn-brutal');
const btnBgm = document.getElementById('btn-bgm');
const btnMute = document.getElementById('btn-mute');
const volSlider = document.getElementById('vol-slider');
const volPct = document.getElementById('vol-pct');
const volIcon = document.getElementById('vol-icon');
const btnMoves = document.getElementById('btn-moves');
const movesDialog = document.getElementById('moves-dialog');
const btnCloseMoves = document.getElementById('btn-close-moves');
const movesContent = document.getElementById('moves-content');
const matchOverBar = document.getElementById('match-over-bar');
const btnNextArcade = document.getElementById('btn-next-arcade');
const btnRematch = document.getElementById('btn-rematch');
const btnSelectAgain = document.getElementById('btn-select-again');
const trainingBar = document.getElementById('training-bar');
const btnHitboxes = document.getElementById('btn-hitboxes');
const btnDummy = document.getElementById('btn-dummy');
const btnResetPos = document.getElementById('btn-reset-pos');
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
        fetch(`assets/sprites/${char.id}.json?v=28`).then((r) => r.json()),
        loadImage(`assets/sprites/${char.id}.png?v=28`),
        loadImage(`assets/portraits/${char.id}.png?v=28`),
      ]);
      assets.sprites[char.id] = { data, img: atlasImg };
      assets.portraits[char.id] = portraitImg;
    }
  });

  const stagePromises = STAGES.map(async (st) => {
    const src = embedded && embedded.stages ? embedded.stages[st.id] : `${st.file}?v=28`;
    assets.stages[st.id] = await loadImage(src);
  });

  const fxPromise = (async () => {
    if (embedded && embedded.hitFx) {
      const img = await loadImage(embedded.hitFx.png);
      assets.hitFx = { data: embedded.hitFx.json, img };
    } else {
      const [data, img] = await Promise.all([
        fetch('assets/fx/hit_fx.json?v=28').then((r) => r.json()),
        loadImage('assets/fx/hit_fx.png?v=28'),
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
        fetch('assets/fx/gore_fx.json?v=28').then((r) => r.json()),
        loadImage('assets/fx/gore_fx.png?v=28'),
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

function renderTeamPreview(el, teamIndices, slot) {
  const lead = ROSTER[teamIndices[0]];
  const slotLabel = slot === 1 ? 'TIME PLAYER 1 (3v3)' : (state.teamOpponent === 'cpu' ? 'TIME CPU (3v3)' : 'TIME PLAYER 2 (3v3)');
  const chips = teamIndices.map((rIdx, pos) => {
    const c = ROSTER[rIdx];
    return `<span class="team-chip"><span class="ord">#${pos + 1}</span><img src="${getPortraitSrc(c.id)}" alt="${c.name}" />${c.name.split(' ')[0]}</span>`;
  }).join('');
  el.innerHTML = `
    <img class="preview-portrait" src="${getPortraitSrc(lead.id)}" alt="${lead.name}" />
    <div class="preview-info">
      <div class="preview-slot ${slot === 1 ? 'p1' : 'p2'}">${slotLabel}</div>
      <div class="preview-name" style="color:${lead.accent}">${lead.name}</div>
      <div class="preview-sub">Ordem de entrada (vencedor recupera +30% HP)</div>
      <div class="team-strip">${chips}</div>
    </div>
  `;
}

function renderArcadeTowerPreview(el) {
  const opponents = ROSTER.filter((_, idx) => idx !== state.p1Index);
  const boss = opponents[opponents.length - 1];
  el.innerHTML = `
    <img class="preview-portrait" src="${getPortraitSrc(boss.id)}" alt="${boss.name}" />
    <div class="preview-info">
      <div class="preview-slot p2">TORRE ARCADE · ${opponents.length} LUTAS</div>
      <div class="preview-name" style="color:#e879f9">CHEFÃO FINAL</div>
      <div class="preview-sub">Dificuldade crescente · Boss com +35% HP &amp; Aura</div>
      <div class="preview-specials">
        <div>Enfrente os outros ${opponents.length} lutadores em sequência até zerar o torneio!</div>
      </div>
    </div>
  `;
}

function renderPreview(el, char, slot) {
  const slotLabel = slot === 1
    ? 'PLAYER 1'
    : (state.mode === 'training' ? 'BONECO DE TREINO' : (state.mode === 'cpu' ? 'CPU' : 'PLAYER 2'));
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

function addFighterToTeam(teamKey, idx) {
  const team = state[teamKey];
  const existing = team.indexOf(idx);
  if (existing !== -1) {
    // Move clicked fighter to #1 lead slot so player can reorder easily!
    team.splice(existing, 1);
    team.unshift(idx);
  } else {
    team.shift();
    team.push(idx);
  }
}

function renderRoster() {
  rosterGrid.innerHTML = '';
  ROSTER.forEach((char, idx) => {
    const is3v3 = state.mode === 'team3v3';
    const isArcade = state.mode === 'arcade';
    const p1Pos = is3v3 ? state.p1Team.indexOf(idx) : (idx === state.p1Index ? 0 : -1);
    const p2Pos = isArcade ? -1 : (is3v3 ? state.p2Team.indexOf(idx) : (idx === state.p2Index ? 0 : -1));
    const isP1 = p1Pos !== -1;
    const isP2 = p2Pos !== -1;

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'roster-card';
    if (isP1 && isP2) card.classList.add('selected-both');
    else if (isP1) card.classList.add('selected-p1');
    else if (isP2) card.classList.add('selected-p2');

    const p1Tag = isP1 ? `<span class="badge-p1">${is3v3 ? `P1 #${p1Pos + 1}` : 'P1'}</span>` : '';
    const p2Label = is3v3 ? (state.teamOpponent === 'cpu' ? `C #${p2Pos + 1}` : `P2 #${p2Pos + 1}`) : (state.mode === 'cpu' ? 'CPU' : (state.mode === 'training' ? 'BOT' : 'P2'));
    const p2Tag = isP2 ? `<span class="badge-p2">${p2Label}</span>` : '';

    card.innerHTML = `
      <div class="card-badges">
        <span>${p1Tag}</span>
        <span>${p2Tag}</span>
      </div>
      <img src="${getPortraitSrc(char.id)}" alt="${char.name}" />
      <span class="card-name">${char.name}</span>
    `;

    card.addEventListener('click', () => {
      audio.init();
      audio.menuSelect();
      if (is3v3) {
        addFighterToTeam(state.pickTarget === 1 ? 'p1Team' : 'p2Team', idx);
      } else if (isArcade || state.pickTarget === 1) {
        state.p1Index = idx;
      } else {
        state.p2Index = idx;
      }
      updateSelectUI();
    });

    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (isArcade) return;
      audio.init();
      audio.menuSelect();
      if (is3v3) addFighterToTeam('p2Team', idx);
      else state.p2Index = idx;
      updateSelectUI();
    });

    rosterGrid.appendChild(card);
  });
}

function updateSelectUI() {
  const is3v3 = state.mode === 'team3v3';
  const isArcade = state.mode === 'arcade';
  const isTraining = state.mode === 'training';

  if (is3v3) {
    renderTeamPreview(p1Preview, state.p1Team, 1);
    renderTeamPreview(p2Preview, state.p2Team, 2);
  } else if (isArcade) {
    renderPreview(p1Preview, ROSTER[state.p1Index], 1);
    renderArcadeTowerPreview(p2Preview);
  } else {
    renderPreview(p1Preview, ROSTER[state.p1Index], 1);
    renderPreview(p2Preview, ROSTER[state.p2Index], 2);
  }
  renderRoster();

  teamOppGroup.classList.toggle('hidden', !is3v3);
  const showDiff = state.mode === 'cpu' || (is3v3 && state.teamOpponent === 'cpu');
  diffGroup.classList.toggle('hidden', !showDiff);
  stageGroup.classList.toggle('hidden', isArcade);
  pickTargetRow.classList.toggle('hidden', isArcade);

  if (is3v3) {
    pickHint.textContent = 'TIME 3v3: Clique para montar seu trio (clique num escolhido para colocá-lo como #1). Botão direito monta o Time 2.';
  } else if (isArcade) {
    pickHint.textContent = 'MODO ARCADE: Escolha seu lutador e enfrente toda a torre até o Chefão Final!';
  } else if (isTraining) {
    pickHint.textContent = 'MODO TREINO: Power infinito, vida regenerando e Hitboxes/Hurtboxes opcionais na tela!';
  } else {
    pickHint.textContent = 'Escolha P1 (clique esquerdo) e P2 (clique direito ou alterne abaixo)';
  }

  targetP1Btn.className = `target-pill ${state.pickTarget === 1 ? 'active-p1' : ''}`;
  targetP2Btn.className = `target-pill ${state.pickTarget === 2 ? 'active-p2' : ''}`;
  targetP1Btn.textContent = state.pickTarget === 1 ? (is3v3 ? 'Montando: Time P1' : 'Selecionando: P1') : (is3v3 ? 'Montar Time P1' : 'Escolher P1');
  const p2Name = isTraining ? 'Boneco' : ((state.mode === 'cpu' || (is3v3 && state.teamOpponent === 'cpu')) ? 'CPU' : 'P2');
  targetP2Btn.textContent = state.pickTarget === 2
    ? (is3v3 ? `Montando: Time ${p2Name}` : `Selecionando: ${p2Name}`)
    : (is3v3 ? `Montar Time ${p2Name}` : `Escolher ${p2Name}`);

  btnFight.textContent = isArcade ? 'INICIAR TORRE ARCADE! (ENTER)' : (isTraining ? 'ENTRAR NO TREINO! (ENTER)' : (is3v3 ? 'INICIAR TIME 3v3! (ENTER)' : 'LUTAR! (ENTER)'));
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

function launchCurrentArcadeMatch() {
  const oppIdx = state.arcadeLadder[state.arcadeStep];
  const total = state.arcadeLadder.length;
  const stageNum = state.arcadeStep + 1;
  const isBoss = stageNum === total;
  const diff = stageNum <= 2 ? 'easy' : (stageNum <= 4 ? 'normal' : 'snk');

  matchOverBar.classList.add('hidden');
  btnNextArcade.classList.add('hidden');
  trainingBar.classList.add('hidden');

  engine.startMatch({
    p1Config: ROSTER[state.p1Index],
    p2Config: ROSTER[oppIdx],
    mode: 'arcade',
    difficulty: diff,
    stageIndex: 'auto',
    brutalEnabled: state.brutalEnabled,
    arcadeStage: stageNum,
    arcadeTotal: total,
    isBoss,
  });
  bgm.setDucked(false);
  bgm.play(engine.stage.id);
  canvas.focus();
}

function startFight() {
  audio.init();
  audio.menuSelect();
  selectScreen.classList.add('hidden');
  arenaScreen.classList.remove('hidden');
  btnBack.classList.remove('hidden');
  matchOverBar.classList.add('hidden');
  btnNextArcade.classList.add('hidden');

  if (!engine) {
    engine = new GameEngine(canvas, audio, assets, (winner, meta = {}) => {
      matchOverBar.classList.remove('hidden');
      const canAdvanceArcade = meta.mode === 'arcade' && meta.p1Won && !meta.isBossMatch && (state.arcadeStep + 1 < state.arcadeLadder.length);
      btnNextArcade.classList.toggle('hidden', !canAdvanceArcade);
      btnRematch.textContent = meta.mode === 'arcade' && !meta.p1Won ? 'Continuar (Revanche)' : 'Revanche';
    }, bgm);
  }

  if (state.mode === 'arcade') {
    const others = ROSTER.map((_, i) => i).filter((i) => i !== state.p1Index);
    // Shuffle opponents so every Arcade run feels fresh!
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    state.arcadeLadder = others;
    state.arcadeStep = 0;
    launchCurrentArcadeMatch();
    return;
  }

  trainingBar.classList.toggle('hidden', state.mode !== 'training');

  engine.startMatch({
    p1Config: ROSTER[state.p1Index],
    p2Config: ROSTER[state.p2Index],
    p1TeamConfigs: state.mode === 'team3v3' ? state.p1Team.map((i) => ROSTER[i]) : null,
    p2TeamConfigs: state.mode === 'team3v3' ? state.p2Team.map((i) => ROSTER[i]) : null,
    teamOpponent: state.teamOpponent,
    mode: state.mode,
    difficulty: state.difficulty,
    stageIndex: state.stageIndex,
    brutalEnabled: state.brutalEnabled,
    showHitboxes: state.mode === 'training' ? state.showHitboxes : false,
    dummyMode: state.dummyMode,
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
  btnNextArcade.classList.add('hidden');
  trainingBar.classList.add('hidden');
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

  document.querySelectorAll('[data-team-opp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      state.teamOpponent = btn.dataset.teamOpp;
      document.querySelectorAll('[data-team-opp]').forEach((b) => b.classList.toggle('active', b === btn));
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
  btnNextArcade.addEventListener('click', () => {
    audio.init(); audio.menuSelect();
    if (state.arcadeStep + 1 < state.arcadeLadder.length) {
      state.arcadeStep += 1;
      launchCurrentArcadeMatch();
    }
  });
  btnRematch.addEventListener('click', () => {
    if (state.mode === 'arcade') {
      audio.init(); audio.menuSelect();
      launchCurrentArcadeMatch();
    } else {
      startFight();
    }
  });
  btnBack.addEventListener('click', returnToSelect);
  btnSelectAgain.addEventListener('click', returnToSelect);

  // Training Mode live overlay buttons
  btnHitboxes.addEventListener('click', () => {
    audio.init(); audio.menuMove();
    state.showHitboxes = !state.showHitboxes;
    if (engine) engine.showHitboxes = state.showHitboxes;
    btnHitboxes.textContent = state.showHitboxes ? 'Hitboxes: ON' : 'Hitboxes: OFF';
    btnHitboxes.classList.toggle('active-toggle', state.showHitboxes);
    canvas.focus();
  });

  const DUMMY_CYCLE = ['stand', 'block', 'cpu'];
  const DUMMY_LABELS = { stand: 'Boneco: Parado', block: 'Boneco: Defesa', cpu: 'Boneco: Ataca' };
  btnDummy.addEventListener('click', () => {
    audio.init(); audio.menuMove();
    const next = DUMMY_CYCLE[(DUMMY_CYCLE.indexOf(state.dummyMode) + 1) % DUMMY_CYCLE.length];
    state.dummyMode = next;
    if (engine) engine.dummyMode = next;
    btnDummy.textContent = DUMMY_LABELS[next];
    btnDummy.classList.toggle('active-toggle', next !== 'stand');
    canvas.focus();
  });

  btnResetPos.addEventListener('click', () => {
    audio.init(); audio.menuMove();
    if (engine) engine.resetTrainingPositions();
    canvas.focus();
  });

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

  const applyVolumeUI = (pctVal) => {
    const pct = Math.max(0, Math.min(100, Math.round(pctVal)));
    audio.setVolume(pct / 100);
    bgm.syncVolume();
    if (volSlider) volSlider.value = String(pct);
    if (volPct) volPct.textContent = `${pct}%`;
    if (volIcon) volIcon.textContent = (audio.muted || pct === 0) ? '🔇' : (pct < 45 ? '🔉' : '🔊');
  };

  try {
    const savedVol = localStorage.getItem('kof_volume');
    applyVolumeUI(savedVol !== null ? Number(savedVol) : 80);
  } catch (_) {
    applyVolumeUI(80);
  }

  if (volSlider) {
    volSlider.addEventListener('input', () => {
      audio.init();
      const val = Number(volSlider.value);
      if (val > 0 && audio.muted) {
        audio.toggleMute();
        bgm.syncMute();
        btnMute.textContent = 'Som: ON';
      }
      applyVolumeUI(val);
      try { localStorage.setItem('kof_volume', String(val)); } catch (_) {}
    });
  }

  btnMute.addEventListener('click', () => {
    audio.init();
    const muted = audio.toggleMute();
    bgm.syncMute();
    btnMute.textContent = muted ? 'Som: OFF' : 'Som: ON';
    if (volIcon) volIcon.textContent = (muted || audio.volume === 0) ? '🔇' : (audio.volume < 0.45 ? '🔉' : '🔊');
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
