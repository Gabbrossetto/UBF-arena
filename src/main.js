import { ROSTER, DUMMY_FIGHTER, DEMON_BOSS, FIGHTER_CLASSES, FIGHTER_CLASS_ORDER, getFighterClass, getFighterRatings } from './roster.js?v=119';
import { STAGES, TRAINING_STAGE } from './stage.js?v=91';
import { ArcadeAudio } from './audio.js?v=120';
import { ChiptuneBGM } from './bgm.js?v=92';
import { GameEngine } from './engine.js?v=120';
import { getAIArchetypeProfile } from './ai.js?v=102';
import { getAltPaletteInfo } from './palette.js?v=99';
import { TutorialController, getTutorialLessons, loadCompletedLessons } from './tutorial.js?v=119';
import { OnlineClient } from './net.js?v=36';
import { createTouchController } from './touch.js?v=88';
import { initPWA } from './pwa.js?v=45';
import {
  UNLOCK_ORDER,
  ACHIEVEMENTS,
  isFighterUnlocked,
  isCheatAllActive,
  getNextStoryBossId,
  unlockFighterById,
  trySecretUnlockCode,
  disableSecretUnlockMode,
  unlockAchievement,
  isAchievementUnlocked,
  getAchievementStats,
  unlockAllAchievementsForTest,
  onProgressionToast,
} from './progression.js?v=1';

const STORY_COMICS = [
  'comic_01', 'comic_02', 'comic_03', 'comic_04',
  'comic_05', 'comic_06', 'comic_07', 'comic_08',
];
// Vertical % positions for STAGE 01 (bottom) -> STAGE 06 (top boss) inside arcade_tower.jpg
const TOWER_SLOT_TOPS = [78.2, 67.8, 57.5, 47.2, 36.8, 26.2];
const ARCADE_TOWER_STAGES = TOWER_SLOT_TOPS.length; // 6 stone niches (5 challengers + Final Boss)

function getTowerSlotTop(idx, total = ARCADE_TOWER_STAGES) {
  if (total <= TOWER_SLOT_TOPS.length && TOWER_SLOT_TOPS[idx] !== undefined) {
    return TOWER_SLOT_TOPS[idx];
  }
  const t = total > 1 ? Math.max(0, Math.min(1, idx / (total - 1))) : 0;
  return +(78.2 + (26.2 - 78.2) * t).toFixed(2);
}

const audio = new ArcadeAudio();
const bgm = new ChiptuneBGM(audio);
const state = {
  screen: 'intro',     // 'intro' | 'menu' | 'story' | 'select' | 'tower' | 'arena'
  mode: 'cpu',         // 'cpu' | 'pvp' | 'team3v3' | 'arcade' | 'training' | 'online'
  onlineFormat: '1v1', // '1v1' | 'team3v3'
  teamOpponent: 'cpu', // 'cpu' | 'pvp'
  difficulty: 'normal',
  stageIndex: 'random',
  p1Index: 0,
  p2Index: 1,
  p1Team: [0, 1, 2],
  p2Team: [3, 4, 5],
  pickTarget: 1, // 1 or 2
  classFilter: 'all', // 'all' | 'light' | 'medium' | 'heavy'
  brutalEnabled: true,
  showHitboxes: false,
  dummyMode: 'stand', // 'stand' | 'block' | 'cpu'
  arcadeLadder: [],
  arcadeStep: 0,
  arcadeTookDamage: false,
  arcadeLostRound: false,
  storyPage: 0,
  storyTransitioning: false,
};

const assets = { sprites: {}, portraits: {}, stages: {}, hitFx: null, goreFx: null, clashFx: null, subFx: null, rpsFx: null, supremeSky: null, supremeAtlases: {}, chessSeq: [] };
let engine = null;
let net = null;
let touchController = null;
let touchMode = 'auto'; // 'auto' | 'on' | 'off'
try {
  const savedTouch = localStorage.getItem('kof_touch_mode');
  if (savedTouch === 'auto' || savedTouch === 'on' || savedTouch === 'off') touchMode = savedTouch;
} catch (_) {}

// DOM refs
const introScreen = document.getElementById('intro-screen');
const introWallWrap = document.getElementById('intro-wall-wrap');
const introLogoImg = document.getElementById('intro-logo-img');
const introSlashFlash = document.getElementById('intro-slash-flash');
const introPressStart = document.getElementById('intro-press-start');
const menuScreen = document.getElementById('menu-screen');
const storyIntroScreen = document.getElementById('story-intro-screen');
const storyStage = document.getElementById('story-stage');
const storyComicImg = document.getElementById('story-comic-img');
const storyPageBadge = document.getElementById('story-page-badge');
const btnStoryMenu = document.getElementById('btn-story-menu');
const btnStorySkip = document.getElementById('btn-story-skip');
const storySkipFill = document.getElementById('story-skip-fill');
const storySkipLabel = document.getElementById('story-skip-label');
const selectScreen = document.getElementById('select-screen');
const btnMainMenu = document.getElementById('btn-main-menu');
const versusModeGroup = document.getElementById('versus-mode-group');
const matchupPreview = document.getElementById('matchup-preview');
const storyHeroShowcase = document.getElementById('story-hero-showcase');
const towerScreen = document.getElementById('tower-screen');
const towerTrack = document.getElementById('tower-track');
const towerBgImg = document.getElementById('tower-bg-img');
const towerSlots = document.getElementById('tower-slots');
const towerPlayerMarker = document.getElementById('tower-player-marker');
const towerStageBadge = document.getElementById('tower-stage-badge');
const towerHeading = document.getElementById('tower-heading');
const towerMatchup = document.getElementById('tower-matchup');
const towerScalingBox = document.getElementById('tower-scaling-box');
const btnTowerFight = document.getElementById('btn-tower-fight');
const btnTowerBack = document.getElementById('btn-tower-back');
const arenaScreen = document.getElementById('arena-screen');
const rosterGrid = document.getElementById('roster-grid');
const classFilterRow = document.getElementById('class-filter-row');
const classInfoBanner = document.getElementById('class-info-banner');
const p1Preview = document.getElementById('p1-preview');
const p2Preview = document.getElementById('p2-preview');
const pickHint = document.getElementById('pick-hint');
const pickTargetRow = document.getElementById('pick-target-row');
const targetP1Btn = document.getElementById('target-p1');
const targetP2Btn = document.getElementById('target-p2');
const teamOppGroup = document.getElementById('team-opp-group');
const diffGroup = document.getElementById('diff-group');
const stageGroup = document.getElementById('stage-group');
const onlinePanel = document.getElementById('online-panel');
const onlineFmtGroup = document.getElementById('online-fmt-group');
const btnCreateRoom = document.getElementById('btn-create-room');
const roomCodeBadge = document.getElementById('room-code-badge');
const btnCopyLink = document.getElementById('btn-copy-link');
const joinBox = document.getElementById('join-box');
const inputRoomCode = document.getElementById('input-room-code');
const btnJoinRoom = document.getElementById('btn-join-room');
const btnLeaveRoom = document.getElementById('btn-leave-room');
const onlineStatus = document.getElementById('online-status');
const btnFight = document.getElementById('btn-fight');
const btnBack = document.getElementById('btn-back');
const btnTouchToggle = document.getElementById('btn-touch-toggle');
const btnTouchConfig = document.getElementById('btn-touch-config');
const btnOrientation = document.getElementById('btn-orientation');
const btnSettings = document.getElementById('btn-settings');
const settingsDialog = document.getElementById('settings-dialog');
const btnCloseSettings = document.getElementById('btn-close-settings');
const btnCrt = document.getElementById('btn-crt');
const btnResize = document.getElementById('btn-resize');
const resizeBar = document.getElementById('resize-bar');
const btnResizeDown = document.getElementById('btn-resize-down');
const btnResizeUp = document.getElementById('btn-resize-up');
const resizeSlider = document.getElementById('resize-slider');
const resizePct = document.getElementById('resize-pct');
const btnResizeReset = document.getElementById('btn-resize-reset');
const btnResizeClose = document.getElementById('btn-resize-close');
const btnFullscreen = document.getElementById('btn-fullscreen');
let appScalePct = 90;
try {
  const savedScale = Number(localStorage.getItem('kof_app_scale'));
  if (Number.isFinite(savedScale) && savedScale >= 60 && savedScale <= 100) {
    appScalePct = Math.round(savedScale / 5) * 5;
  }
} catch (_) {}
let crtMode = 'arcade'; // 'arcade' | 'soft' | 'off'
try {
  const savedCrt = localStorage.getItem('kof_crt_mode');
  if (savedCrt === 'arcade' || savedCrt === 'soft' || savedCrt === 'off') {
    crtMode = savedCrt;
  }
} catch (_) {}
const rotateBanner = document.getElementById('rotate-banner');
const btnRotateNow = document.getElementById('btn-rotate-now');
const btnUsePortrait = document.getElementById('btn-use-portrait');
const btnDismissRotate = document.getElementById('btn-dismiss-rotate');
let orientationMode = 'landscape'; // 'landscape' | 'auto' | 'portrait'
let rotateBannerDismissed = false;
try {
  const savedOri = localStorage.getItem('kof_orientation_mode');
  if (savedOri === 'landscape' || savedOri === 'auto' || savedOri === 'portrait') {
    orientationMode = savedOri;
  }
} catch (_) {}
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
const btnTutorial = document.getElementById('btn-tutorial');
const btnMenuTutorial = document.getElementById('btn-menu-tutorial');
const menuTutorialProgress = document.getElementById('menu-tutorial-progress');
const tutorialBar = document.getElementById('tutorial-bar');
const tutorialLessonBadge = document.getElementById('tutorial-lesson-badge');
const tutorialLessonTitle = document.getElementById('tutorial-lesson-title');
const tutorialObjectiveText = document.getElementById('tutorial-objective-text');
const tutorialProgressPill = document.getElementById('tutorial-progress-pill');
const btnTutLessons = document.getElementById('btn-tut-lessons');
const btnTutReset = document.getElementById('btn-tut-reset');
const btnTutNext = document.getElementById('btn-tut-next');
const tutorialDialog = document.getElementById('tutorial-dialog');
const tutorialDialogSub = document.getElementById('tutorial-dialog-sub');
const btnCloseTutorial = document.getElementById('btn-close-tutorial');
const tutTabCore = document.getElementById('tut-tab-core');
const tutTabChar = document.getElementById('tut-tab-char');
const tutorialFighterPicker = document.getElementById('tutorial-fighter-picker');
const tutorialFighterChips = document.getElementById('tutorial-fighter-chips');
const tutorialLessonList = document.getElementById('tutorial-lesson-list');
let currentTutorialLessonId = 'basics_dash';
let activeTutorialTab = 'core';
const canvas = document.getElementById('game-canvas');
const touchControlsEl = document.getElementById('touch-controls');
const touchDpadEl = document.getElementById('touch-dpad');
const touchDpadNubEl = document.getElementById('touch-dpad-nub');
const touchButtonsEl = document.getElementById('touch-buttons');
const touchMenuBtnEl = document.getElementById('touch-menu-btn');
const touchPauseBtnEl = document.getElementById('touch-pause-btn');
const touchConfigBtnEl = document.getElementById('touch-config-btn');
const clashMashOverlayEl = document.getElementById('clash-mash-overlay');
const btnClashMash = document.getElementById('btn-clash-mash');
const touchEditorBarEl = document.getElementById('touch-editor-bar');
const touchEditorSelectedEl = document.getElementById('touch-editor-selected');
const touchEditorLiveEl = document.getElementById('touch-editor-live');
const btnTeSmaller = document.getElementById('btn-te-smaller');
const btnTeBigger = document.getElementById('btn-te-bigger');
const btnTeAllSmaller = document.getElementById('btn-te-all-smaller');
const btnTeAllBigger = document.getElementById('btn-te-all-bigger');
const btnTeReset = document.getElementById('btn-te-reset');
const btnTeCancel = document.getElementById('btn-te-cancel');
const btnTeSave = document.getElementById('btn-te-save');

function getStoryAssetSrc(key) {
  return (window.__EMBEDDED_ASSETS__ && window.__EMBEDDED_ASSETS__.story && window.__EMBEDDED_ASSETS__.story[key])
    ? window.__EMBEDDED_ASSETS__.story[key]
    : `assets/story/${key}.jpg?v=34`;
}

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

  const allChars = [...ROSTER, DUMMY_FIGHTER];
  const charPromises = allChars.map(async (char) => {
    if (embedded && embedded.sprites && embedded.sprites[char.id]) {
      const [atlasImg, portraitImg] = await Promise.all([
        loadImage(embedded.sprites[char.id].png),
        loadImage(embedded.portraits[char.id]),
      ]);
      assets.sprites[char.id] = { data: embedded.sprites[char.id].json, img: atlasImg };
      assets.portraits[char.id] = portraitImg;
    } else {
      const [data, atlasImg, portraitImg] = await Promise.all([
        fetch(`assets/sprites/${char.id}.json?v=119`).then((r) => r.json()),
        loadImage(`assets/sprites/${char.id}.png?v=119`),
        loadImage(`assets/portraits/${char.id}.png?v=98`),
      ]);
      assets.sprites[char.id] = { data, img: atlasImg };
      assets.portraits[char.id] = portraitImg;
    }
  });

  const allStages = [...STAGES, TRAINING_STAGE];
  const stagePromises = allStages.map(async (st) => {
    const src = embedded && embedded.stages && embedded.stages[st.id] ? embedded.stages[st.id] : `${st.file}?v=91`;
    assets.stages[st.id] = await loadImage(src);
  });

  const fxPromise = (async () => {
    if (embedded && embedded.hitFx) {
      const img = await loadImage(embedded.hitFx.png);
      assets.hitFx = { data: embedded.hitFx.json, img };
    } else {
      const [data, img] = await Promise.all([
        fetch('assets/fx/hit_fx.json?v=29').then((r) => r.json()),
        loadImage('assets/fx/hit_fx.png?v=29'),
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
        fetch('assets/fx/gore_fx.json?v=29').then((r) => r.json()),
        loadImage('assets/fx/gore_fx.png?v=29'),
      ]);
      assets.goreFx = { data, img };
    }
  })();

  const clashPromise = (async () => {
    if (embedded && embedded.clashFx) {
      const img = await loadImage(embedded.clashFx.png);
      assets.clashFx = { data: embedded.clashFx.json, img };
    } else {
      const [data, img] = await Promise.all([
        fetch('assets/fx/clash_fx.json?v=70').then((r) => r.json()),
        loadImage('assets/fx/clash_fx.png?v=70'),
      ]);
      assets.clashFx = { data, img };
    }
  })();

  const subPromise = (async () => {
    if (embedded && embedded.subFx) {
      const img = await loadImage(embedded.subFx.png);
      assets.subFx = { data: embedded.subFx.json, img };
    } else {
      const [data, img] = await Promise.all([
        fetch('assets/fx/sub_fx.json?v=78').then((r) => r.json()),
        loadImage('assets/fx/sub_fx.png?v=78'),
      ]);
      assets.subFx = { data, img };
    }
  })();

  const rpsPromise = (async () => {
    if (embedded && embedded.rpsFx) {
      const img = await loadImage(embedded.rpsFx.png);
      assets.rpsFx = { data: embedded.rpsFx.json, img };
    } else {
      const [data, img] = await Promise.all([
        fetch('assets/fx/rps_fx.json?v=100').then((r) => r.json()),
        loadImage('assets/fx/rps_fx.png?v=100'),
      ]);
      assets.rpsFx = { data, img };
    }
  })();

  const skyPromise = (async () => {
    const src = embedded && embedded.supremeSky ? embedded.supremeSky : 'assets/supreme/sky_bg.jpg?v=100';
    assets.supremeSky = await loadImage(src);
  })();

  const supremeAtlasIds = ['jobson', 'ratmaster', 'longneck', 'superautista', 'kadu', 'kazan', 'stinky', 'trespernas', 'motohacker', 'anaobombado', 'bruxo'];
  const supremePromises = supremeAtlasIds.map(async (id) => {
    if (embedded && embedded.supremeAtlases && embedded.supremeAtlases[id]) {
      const img = await loadImage(embedded.supremeAtlases[id].png);
      assets.supremeAtlases[id] = { data: embedded.supremeAtlases[id].json, img };
    } else {
      const [data, img] = await Promise.all([
        fetch(`assets/supreme/${id}_supreme.json?v=119`).then((r) => r.json()),
        loadImage(`assets/supreme/${id}_supreme.png?v=119`),
      ]);
      assets.supremeAtlases[id] = { data, img };
    }
  });

  // NPC-only Phase 2 Demon boss sprite atlas (not in selectable ROSTER)
  const demonPromise = (async () => {
    if (embedded && embedded.sprites && embedded.sprites[DEMON_BOSS.id]) {
      const img = await loadImage(embedded.sprites[DEMON_BOSS.id].png);
      assets.sprites[DEMON_BOSS.id] = { data: embedded.sprites[DEMON_BOSS.id].json, img };
    } else {
      const [data, img] = await Promise.all([
        fetch(`assets/sprites/${DEMON_BOSS.id}.json?v=117`).then((r) => r.json()),
        loadImage(`assets/sprites/${DEMON_BOSS.id}.png?v=117`),
      ]);
      assets.sprites[DEMON_BOSS.id] = { data, img };
    }
  })();

  const bookStagePromise = (async () => {
    const src = embedded && embedded.stages && embedded.stages.illuminati_book
      ? embedded.stages.illuminati_book
      : 'assets/supreme/illuminati_book.jpg?v=117';
    assets.stages.illuminati_book = await loadImage(src);
  })();

  const chessStagePromise = (async () => {
    const src = embedded && embedded.stages && embedded.stages.chess_destroyed
      ? embedded.stages.chess_destroyed
      : 'assets/supreme/chess_destroyed.jpg?v=117';
    assets.stages.chess_destroyed = await loadImage(src);
  })();

  const meteorStagePromise = (async () => {
    const src = embedded && embedded.stages && embedded.stages.meteor_crater
      ? embedded.stages.meteor_crater
      : 'assets/supreme/meteor_crater.jpg?v=117';
    assets.stages.meteor_crater = await loadImage(src);
  })();

  const chessSeqPromise = (async () => {
    const list = [];
    for (let i = 0; i < 12; i++) {
      const src = embedded && embedded.chessSeq && embedded.chessSeq[i]
        ? embedded.chessSeq[i]
        : `assets/supreme/chess_seq_${String(i).padStart(2, '0')}.jpg?v=117`;
      list.push(loadImage(src));
    }
    assets.chessSeq = await Promise.all(list);
  })();

  await Promise.all([...charPromises, ...stagePromises, fxPromise, gorePromise, clashPromise, subPromise, rpsPromise, skyPromise, ...supremePromises, demonPromise, bookStagePromise, chessStagePromise, meteorStagePromise, chessSeqPromise]);
}

function getPortraitSrc(id) {
  return window.__EMBEDDED_ASSETS__
    ? window.__EMBEDDED_ASSETS__.portraits[id]
    : `assets/portraits/${id}.png?v=117`;
}

function renderClassBadge(char, compact = false) {
  const cls = getFighterClass(char);
  return `<span class="class-badge class-${cls.id}${compact ? ' compact' : ''}"><span aria-hidden="true">${cls.icon}</span> ${cls.label}</span>`;
}

function renderFighterStatBars(char) {
  const cls = getFighterClass(char);
  const r = getFighterRatings(char);
  return `
    <div class="fighter-stat-bars">
      <div class="stat-row">
        <span class="stat-label">VIDA</span>
        <div class="stat-track" role="meter" aria-label="Vida de ${char.name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.health}">
          <div class="stat-fill" style="width:${r.health}%; background:${cls.color}"></div>
        </div>
        <span class="stat-val">${char.maxHp}</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">DANO</span>
        <div class="stat-track" role="meter" aria-label="Dano de ${char.name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.damage}">
          <div class="stat-fill" style="width:${r.damage}%; background:#fb7185"></div>
        </div>
        <span class="stat-val">${char.damageMult.toFixed(2)}x</span>
      </div>
      <div class="stat-row">
        <span class="stat-label">VEL.</span>
        <div class="stat-track" role="meter" aria-label="Velocidade de ${char.name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.speed}">
          <div class="stat-fill" style="width:${r.speed}%; background:#38bdf8"></div>
        </div>
        <span class="stat-val">${r.speed}%</span>
      </div>
    </div>
  `;
}

function getUiSrc(filename) {
  if (window.__EMBEDDED_ASSETS__ && window.__EMBEDDED_ASSETS__.ui && window.__EMBEDDED_ASSETS__.ui[filename]) {
    return window.__EMBEDDED_ASSETS__.ui[filename];
  }
  return `assets/ui/${filename}?v=84`;
}

function hydrateEmbeddedUiAssets() {
  if (!window.__EMBEDDED_ASSETS__ || !window.__EMBEDDED_ASSETS__.ui) return;
  const uiMap = window.__EMBEDDED_ASSETS__.ui;
  document.querySelectorAll('img[src^="assets/ui/"]').forEach((img) => {
    const raw = img.getAttribute('src') || '';
    const fname = raw.replace(/^assets\/ui\//, '').split('?')[0];
    if (uiMap[fname]) img.src = uiMap[fname];
  });
  if (uiMap['wall_bg.jpg']) {
    document.documentElement.style.setProperty('--ui-wall-bg', `url("${uiMap['wall_bg.jpg']}")`);
  }
}

function setStoneToggleUI(btn, { ariaLabel, pillText = '', isOff = false }) {
  if (!btn) return;
  btn.setAttribute('aria-label', ariaLabel);
  btn.classList.toggle('is-off', Boolean(isOff));
  const pill = btn.querySelector('.stone-state-pill');
  if (pill) {
    if (pillText) {
      pill.textContent = pillText;
      pill.classList.remove('hidden');
    } else {
      pill.classList.add('hidden');
    }
  }
}

function renderClassFilterBar() {
  if (!classFilterRow) return;
  const counts = { light: 0, medium: 0, heavy: 0 };
  ROSTER.forEach((c) => { counts[c.weightClass] = (counts[c.weightClass] || 0) + 1; });

  const makeFilterBtn = (filterId, ariaLabel, extraClass = '') => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = state.classFilter === filterId;
    btn.className = `class-filter-btn stone-filter-btn ${extraClass}${isActive ? ' active' : ''}`.trim();
    btn.dataset.classFilter = filterId;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.setAttribute('aria-label', ariaLabel);
    const img = document.createElement('img');
    img.src = getUiSrc(`btn_class_${filterId}.png`);
    img.alt = ariaLabel;
    img.draggable = false;
    btn.appendChild(img);
    btn.addEventListener('click', () => {
      audio.init();
      audio.menuMove();
      state.classFilter = (filterId !== 'all' && state.classFilter === filterId) ? 'all' : filterId;
      updateSelectUI();
    });
    return btn;
  };

  classFilterRow.innerHTML = '';
  classFilterRow.appendChild(makeFilterBtn('all', `Todos (${ROSTER.length})`));
  FIGHTER_CLASS_ORDER.forEach((cid) => {
    const cls = FIGHTER_CLASSES[cid];
    classFilterRow.appendChild(
      makeFilterBtn(cid, `${cls.label} (${counts[cid] || 0})`, `class-${cid}`)
    );
  });

  if (!classInfoBanner) return;
  if (state.classFilter === 'all') {
    classInfoBanner.className = 'class-info-banner is-default';
    classInfoBanner.innerHTML = FIGHTER_CLASS_ORDER.map((cid) => {
      const cls = FIGHTER_CLASSES[cid];
      const d = cls.defaults;
      return `<span class="class-legend-item class-${cls.id}"><span aria-hidden="true">${cls.icon}</span> <b>${cls.label}</b> (${cls.styleLabel}): ${d.maxHp} HP · ${d.damageMult.toFixed(2)}x · Hop ${d.jumpStartupFrames}f</span>`;
    }).join('<span class="class-legend-dot" aria-hidden="true">·</span>');
  } else {
    const cls = getFighterClass(state.classFilter);
    const d = cls.defaults;
    classInfoBanner.className = 'class-info-banner is-filtered';
    classInfoBanner.innerHTML = `
      <span class="class-badge class-${cls.id} compact"><span aria-hidden="true">${cls.icon}</span> ${cls.label}</span>
      <span class="class-info-text">${cls.description}</span>
      <span class="class-info-nums">HP ${d.maxHp} · Dano ${d.damageMult.toFixed(2)}x · Pulo/Hop ${d.jumpStartupFrames}f · Hurtbox ${d.hurtboxW}×${d.hurtboxH}${d.powerGainMult > 1 ? ' · +15% Power' : ''}</span>
    `;
  }
}

function renderTeamPreview(el, teamIndices, slot) {
  const lead = ROSTER[teamIndices[0]];
  const slotLabel = slot === 1 ? 'TIME PLAYER 1 (3v3)' : (state.teamOpponent === 'cpu' ? 'TIME CPU (3v3)' : 'TIME PLAYER 2 (3v3)');
  const isMirrorLead = slot === 2 && state.p1Team[0] === teamIndices[0];
  const altInfo = isMirrorLead ? getAltPaletteInfo(lead.id) : null;
  const altBadge = altInfo
    ? `<span class="mirror-alt-badge" style="--alt-color:${altInfo.color}" title="Cor alternativa automática para diferenciar do P1"><span class="mirror-alt-dot"></span>COR P2 · ${altInfo.label}</span>`
    : '';
  const chips = teamIndices.map((rIdx, pos) => {
    const c = ROSTER[rIdx];
    const cls = getFighterClass(c);
    return `<span class="team-chip"><span class="ord">#${pos + 1}</span><img src="${getPortraitSrc(c.id)}" alt="${c.name}" />${c.name.split(' ')[0]}<span class="team-chip-cls class-${cls.id}" title="Categoria ${cls.label}">${cls.label[0]}</span></span>`;
  }).join('');
  el.innerHTML = `
    <img class="preview-portrait" src="${getPortraitSrc(lead.id)}" alt="${lead.name}" />
    <div class="preview-info">
      <div class="preview-slot-row">
        <div class="preview-slot ${slot === 1 ? 'p1' : 'p2'}">${slotLabel}</div>
        ${altBadge}
      </div>
      <div class="preview-head">
        <div class="preview-name" style="color:${lead.accent}">${lead.name}</div>
        ${renderClassBadge(lead, true)}
      </div>
      <div class="preview-sub">Ordem de entrada (vencedor recupera +30% HP)</div>
      <div class="team-strip">${chips}</div>
    </div>
  `;
}

function renderArcadeTowerPreview(el) {
  const bossId = getNextStoryBossId();
  const boss = ROSTER.find((c) => c.id === bossId) || ROSTER[ROSTER.length - 1];
  const bossUnlocked = isFighterUnlocked(boss.id);
  const stageCount = ARCADE_TOWER_STAGES;
  const unlockStep = UNLOCK_ORDER.indexOf(boss.id) + 1;
  const bossLabel = bossUnlocked ? boss.name : '??? (CHEFÃO SECRETO)';
  const subText = bossUnlocked
    ? (boss.id === 'bruxo' ? 'Chefão Final · Fase 2 secreta (Demônio)!' : 'IA evolutiva por arquétipo · 6 lutas na torre')
    : `Zere a Torre #${unlockStep} para desbloquear este lutador secreto!`;
  el.innerHTML = `
    <img class="preview-portrait${bossUnlocked ? '' : ' silhouette-img'}" src="${getPortraitSrc(boss.id)}" alt="${bossLabel}" />
    <div class="preview-info">
      <div class="preview-slot p2">TORRE ARCADE · ${stageCount} LUTAS</div>
      <div class="preview-name" style="color:#e879f9">${bossUnlocked ? '' : '🔒 '}CHEFÃO FINAL: ${bossLabel}</div>
      <div class="preview-sub">${subText}</div>
      <div class="preview-specials">
        <div>Enfrente ${stageCount} desafios em sequência até o Chefão Final!</div>
      </div>
    </div>
  `;
}

function renderPreview(el, char, slot) {
  const cls = getFighterClass(char);
  const slotLabel = slot === 1
    ? 'PLAYER 1'
    : (state.mode === 'training' ? 'BONECO DE TREINO' : (state.mode === 'cpu' ? 'CPU' : 'PLAYER 2'));
  const isMirror = slot === 2 && state.p1Index === state.p2Index;
  const altInfo = isMirror ? getAltPaletteInfo(char.id) : null;
  const altBadge = altInfo
    ? `<span class="mirror-alt-badge" style="--alt-color:${altInfo.color}" title="Cor alternativa automática para diferenciar do P1"><span class="mirror-alt-dot"></span>COR P2 · ${altInfo.label}</span>`
    : '';
  el.innerHTML = `
    <img class="preview-portrait" src="${getPortraitSrc(char.id)}" alt="${char.name}" />
    <div class="preview-info">
      <div class="preview-slot-row">
        <div class="preview-slot ${slot === 1 ? 'p1' : 'p2'}">${slotLabel}</div>
        ${altBadge}
      </div>
      <div class="preview-head">
        <div class="preview-name" style="color:${char.accent}">${char.name}</div>
        ${renderClassBadge(char)}
      </div>
      <div class="preview-sub">${char.subtitle} · ${cls.tag}</div>
      ${renderFighterStatBars(char)}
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

function syncOnlineLobby() {
  if (!net || !net.connected) return;
  if (net.role === 'host') {
    net.send({
      type: 'lobby',
      p1Index: state.p1Index,
      p1Team: state.p1Team,
      stageIndex: state.stageIndex,
      onlineFormat: state.onlineFormat,
      brutalEnabled: state.brutalEnabled,
    });
  } else if (net.role === 'guest') {
    net.send({
      type: 'guestPick',
      p2Index: state.p2Index,
      p2Team: state.p2Team,
    });
  }
}

function ensureUnlockedPicks() {
  const firstUnlocked = Math.max(0, ROSTER.findIndex((c) => isFighterUnlocked(c.id)));
  const secondUnlocked = Math.max(0, ROSTER.findIndex((c, i) => i !== firstUnlocked && isFighterUnlocked(c.id)));
  if (!isFighterUnlocked(ROSTER[state.p1Index]?.id)) state.p1Index = firstUnlocked;
  if (!isFighterUnlocked(ROSTER[state.p2Index]?.id)) state.p2Index = secondUnlocked;
  const unlockedIndices = ROSTER.map((c, i) => (isFighterUnlocked(c.id) ? i : -1)).filter((i) => i >= 0);
  state.p1Team = state.p1Team.map((idx, k) => (isFighterUnlocked(ROSTER[idx]?.id) ? idx : unlockedIndices[k % unlockedIndices.length]));
  state.p2Team = state.p2Team.map((idx, k) => (isFighterUnlocked(ROSTER[idx]?.id) ? idx : unlockedIndices[(k + 3) % unlockedIndices.length]));
}

function renderRoster() {
  ensureUnlockedPicks();
  rosterGrid.innerHTML = '';
  const isOnline = state.mode === 'online';
  const is3v3 = state.mode === 'team3v3' || (isOnline && state.onlineFormat === 'team3v3');
  const isArcade = state.mode === 'arcade';

  ROSTER.forEach((char, idx) => {
    const unlocked = isFighterUnlocked(char.id);
    const p1Pos = unlocked ? (is3v3 ? state.p1Team.indexOf(idx) : (idx === state.p1Index ? 0 : -1)) : -1;
    const p2Pos = unlocked ? (isArcade ? -1 : (is3v3 ? state.p2Team.indexOf(idx) : (idx === state.p2Index ? 0 : -1))) : -1;
    const isP1 = p1Pos !== -1;
    const isP2 = p2Pos !== -1;

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'roster-card' + (unlocked ? '' : ' locked');
    card.dataset.weightClass = char.weightClass;
    if (isP1 && isP2) card.classList.add('selected-both');
    else if (isP1) card.classList.add('selected-p1');
    else if (isP2) card.classList.add('selected-p2');

    if (state.classFilter !== 'all') {
      if (unlocked && char.weightClass === state.classFilter) card.classList.add('class-match');
      else card.classList.add('class-dimmed');
    }

    if (!unlocked) {
      const orderNum = UNLOCK_ORDER.indexOf(char.id) + 1;
      card.title = `Bloqueado! Zere a Torre do Modo História (${orderNum}ª vitória) ou use o código secreto.`;
      card.innerHTML = `
        <div class="card-badges">
          <span class="badge-lock">🔒 #${orderNum}</span>
        </div>
        <img class="silhouette-img" src="${getPortraitSrc(char.id)}" alt="Lutador Bloqueado" />
        <span class="card-name locked-name">???</span>
        <span class="class-badge compact locked-tag">HISTÓRIA #${orderNum}</span>
      `;
      card.addEventListener('click', () => {
        audio.init();
        audio.block?.();
        showProgressionToast({
          kind: 'hint',
          icon: '🔒',
          title: `LUTADOR SECRETO #${orderNum}`,
          desc: `Zere a Torre do Modo História (${orderNum}ª vez) como Chefão para desbloquear!`,
        });
      });
      rosterGrid.appendChild(card);
      return;
    }

    const p1Tag = isP1 ? `<span class="badge-p1">${is3v3 ? `P1 #${p1Pos + 1}` : 'P1'}</span>` : '';
    const p2Label = is3v3
      ? ((isOnline || state.teamOpponent === 'pvp') ? `P2 #${p2Pos + 1}` : `C #${p2Pos + 1}`)
      : (state.mode === 'cpu' ? 'CPU' : (state.mode === 'training' ? 'BOT' : 'P2'));
    const p2Tag = isP2 ? `<span class="badge-p2">${p2Label}</span>` : '';

    card.innerHTML = `
      <div class="card-badges">
        <span>${p1Tag}</span>
        <span>${p2Tag}</span>
      </div>
      <img src="${getPortraitSrc(char.id)}" alt="${char.name}" />
      <span class="card-name">${char.name}</span>
      ${renderClassBadge(char, true)}
    `;

    card.addEventListener('click', () => {
      audio.init();
      audio.menuSelect();
      if (isOnline && net && net.role === 'guest') {
        if (is3v3) addFighterToTeam('p2Team', idx);
        else state.p2Index = idx;
      } else if (isOnline && net && net.role === 'host') {
        if (is3v3) addFighterToTeam('p1Team', idx);
        else state.p1Index = idx;
      } else if (is3v3) {
        addFighterToTeam(state.pickTarget === 1 ? 'p1Team' : 'p2Team', idx);
      } else if (isArcade || state.pickTarget === 1) {
        state.p1Index = idx;
      } else {
        state.p2Index = idx;
      }
      syncOnlineLobby();
      updateSelectUI();
    });

    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (isArcade || isOnline) return;
      audio.init();
      audio.menuSelect();
      if (is3v3) addFighterToTeam('p2Team', idx);
      else state.p2Index = idx;
      updateSelectUI();
    });

    rosterGrid.appendChild(card);
  });
}

function updateOnlinePanelUI() {
  const isOnline = state.mode === 'online';
  onlinePanel.classList.toggle('hidden', !isOnline);
  if (!isOnline) return;

  const hasRoom = Boolean(net && net.role);
  const isHost = Boolean(net && net.role === 'host');
  const isGuest = Boolean(net && net.role === 'guest');
  const connected = Boolean(net && net.connected);

  btnCreateRoom.classList.toggle('hidden', hasRoom);
  joinBox.classList.toggle('hidden', hasRoom);
  btnLeaveRoom.classList.toggle('hidden', !hasRoom);
  roomCodeBadge.classList.toggle('hidden', !hasRoom);
  btnCopyLink.classList.toggle('hidden', !isHost);
  onlineFmtGroup.classList.toggle('hidden', isGuest);

  if (hasRoom) {
    roomCodeBadge.textContent = `SALA: ${net.roomCode}`;
  }
  btnFight.disabled = isOnline && (!connected || isGuest);
}

function isTouchDevice() {
  return window.matchMedia('(pointer: coarse)').matches
    || window.matchMedia('(any-pointer: coarse)').matches
    || window.matchMedia('(hover: none) and (max-width: 1024px)').matches
    || 'ontouchstart' in window
    || (navigator.maxTouchPoints || 0) > 0;
}

function isTouchControlsVisible() {
  if (touchMode === 'on') return true;
  if (touchMode === 'off') return false;
  return isTouchDevice();
}

let editorPrevPaused = false;

function updateSuperClashOverlay(active) {
  const isClash = Boolean(engine && engine.superClash) && state.screen === 'arena';
  const isSupreme = Boolean(engine && engine.supreme) && state.screen === 'arena';
  const hideTouch = Boolean(active) || isClash || isSupreme;
  document.body.classList.toggle('super-clash-active', hideTouch);
  if (clashMashOverlayEl) {
    const showMobileBtn = isClash && isTouchControlsVisible();
    clashMashOverlayEl.classList.toggle('hidden', !showMobileBtn);
  }
}

function updateTouchControlsVisibility() {
  if (!touchControlsEl) return;
  const activeTouch = isTouchControlsVisible();
  const visible = state.screen === 'arena' && activeTouch;
  touchControlsEl.classList.toggle('hidden', !visible);
  if (!visible && touchController) touchController.reset();
  if (visible && touchController) {
    requestAnimationFrame(() => touchController.applySavedLayout());
  }
  if (engine) {
    engine.setTouchActive(activeTouch);
  }
  updateSuperClashOverlay(Boolean(engine && engine.superClash));
  if (btnTouchToggle) {
    const labels = { auto: 'Touch: Auto', on: 'Touch: ON', off: 'Touch: OFF' };
    const pills = { auto: 'AUTO', on: 'ON', off: '' };
    setStoneToggleUI(btnTouchToggle, {
      ariaLabel: labels[touchMode] || 'Touch: Auto',
      pillText: pills[touchMode] ?? 'AUTO',
      isOff: touchMode === 'off',
    });
  }
}

function openTouchLayoutEditor() {
  if (!touchController || touchController.isEditing()) return;
  if (!isTouchControlsVisible()) {
    touchMode = 'on';
    try { localStorage.setItem('kof_touch_mode', touchMode); } catch (_) {}
    setStoneToggleUI(btnTouchToggle, { ariaLabel: 'Touch: ON', pillText: 'ON', isOff: false });
  }
  if (state.screen === 'arena') {
    editorPrevPaused = Boolean(engine && engine.paused);
    if (engine) engine.paused = true;
  } else if (arenaScreen && touchControlsEl) {
    arenaScreen.classList.add('layout-preview-mode');
    arenaScreen.classList.remove('hidden');
    touchControlsEl.classList.remove('hidden');
  }
  document.body.classList.add('editing-touch-layout');
  touchController.enterEditMode();
}

function updateOrientationUI() {
  const touch = isTouchDevice();
  if (btnOrientation) {
    btnOrientation.classList.toggle('hidden', !touch);
    const labels = {
      landscape: 'Tela: Paisagem',
      auto: 'Tela: Livre',
      portrait: 'Tela: Retrato',
    };
    btnOrientation.textContent = labels[orientationMode] || 'Tela: Paisagem';
  }
  if (rotateBanner) {
    const isPortrait = window.innerHeight > window.innerWidth;
    const showBanner = touch && orientationMode === 'landscape' && isPortrait && !rotateBannerDismissed;
    rotateBanner.classList.toggle('hidden', !showBanner);
  }
}

async function applyOrientationPreference({ allowFullscreen = false } = {}) {
  updateOrientationUI();
  if (!isTouchDevice()) return;
  const ori = window.screen && window.screen.orientation;

  if (orientationMode === 'auto') {
    if (ori && typeof ori.unlock === 'function') {
      try { ori.unlock(); } catch (_) {}
    }
    return;
  }

  const target = orientationMode === 'portrait' ? 'portrait' : 'landscape';
  if (ori && typeof ori.lock === 'function') {
    try {
      await ori.lock(target);
      updateOrientationUI();
      return;
    } catch (_) {
      // Browser tab often requires fullscreen before orientation.lock
    }
  }

  if (allowFullscreen) {
    const root = document.documentElement;
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (!isFs) {
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (req) {
        try { await Promise.resolve(req.call(root)); } catch (_) {}
      }
    }
    if (ori && typeof ori.lock === 'function') {
      try { await ori.lock(target); } catch (_) {}
    }
    updateOrientationUI();
  }
}

// --- CLASSIC ARCADE INTRO / TITLE SCREEN ---
let introDropTimer = null;
let introReadyTimer = null;
let introReady = false;
let introSlashPlayed = false;
let introDismissing = false;

function startIntroSequence() {
  if (!introScreen || !introWallWrap) {
    showScreen('menu');
    return;
  }
  clearTimeout(introDropTimer);
  clearTimeout(introReadyTimer);
  introReady = false;
  introSlashPlayed = false;
  introDismissing = false;
  introWallWrap.classList.remove('logo-dropped', 'intro-ready', 'intro-exit');
  showScreen('intro');
  try { introScreen.focus({ preventScroll: true }); } catch (_) {}

  // Empty brick wall first (~460ms), then logo slices down with sharp cutting + stone slam SFX!
  introDropTimer = setTimeout(() => {
    if (state.screen !== 'intro') return;
    introWallWrap.classList.add('logo-dropped');
    // Try playing the sharp cutting/impact sound immediately if audio is unlocked
    try {
      audio.init();
      if (audio.ctx && audio.ctx.state === 'running') {
        audio.logoSlashImpact();
        introSlashPlayed = true;
      }
    } catch (_) {}
    introReadyTimer = setTimeout(() => {
      if (state.screen !== 'intro') return;
      introReady = true;
      introWallWrap.classList.add('intro-ready');
    }, 420);
  }, 460);
}

function dismissIntro() {
  if (state.screen !== 'intro' || introDismissing) return;
  introDismissing = true;
  clearTimeout(introDropTimer);
  clearTimeout(introReadyTimer);
  audio.init();
  if (!introSlashPlayed) {
    // If browser blocked autoplay during initial drop, play the signature sharp slash impact on start!
    audio.logoSlashImpact();
    introSlashPlayed = true;
  } else {
    audio.menuSelect();
  }
  bgm.play('select');
  if (introWallWrap) {
    introWallWrap.classList.add('logo-dropped', 'intro-exit');
  }
  setTimeout(() => {
    if (state.screen === 'intro') {
      showScreen('menu');
    }
  }, 240);
}

function showScreen(name) {
  if (touchController && touchController.isEditing()) {
    touchController.exitEditMode({ save: false });
  }
  state.screen = name;
  if (introScreen) introScreen.classList.toggle('hidden', name !== 'intro');
  menuScreen.classList.toggle('hidden', name !== 'menu');
  storyIntroScreen.classList.toggle('hidden', name !== 'story');
  selectScreen.classList.toggle('hidden', name !== 'select');
  towerScreen.classList.toggle('hidden', name !== 'tower');
  arenaScreen.classList.toggle('hidden', name !== 'arena');
  arenaScreen.classList.remove('layout-preview-mode');
  btnBack.classList.toggle('hidden', name !== 'arena');
  document.body.classList.toggle('in-arena', name === 'arena');
  updateTouchControlsVisibility();
  updateSuperClashOverlay(Boolean(engine && engine.superClash));
  if (name === 'arena' && orientationMode === 'landscape') {
    applyOrientationPreference({ allowFullscreen: false });
  } else {
    updateOrientationUI();
  }
}

// --- STORY COMIC INTRO (fade transitions + hold SPACE 3s to skip) ---
let storySkipHolding = false;
let storySkipStartTs = 0;
let storySkipRaf = null;
let storySpaceJustSkipped = false;

function resetStorySkipBar() {
  storySkipHolding = false;
  if (storySkipRaf) {
    cancelAnimationFrame(storySkipRaf);
    storySkipRaf = null;
  }
  if (storySkipFill) storySkipFill.style.width = '0%';
  if (storySkipLabel) storySkipLabel.innerHTML = 'Segure <b>ESPAÇO</b> (1s) para pular tudo';
}

function tickStorySkip() {
  if (!storySkipHolding || state.screen !== 'story') {
    resetStorySkipBar();
    return;
  }
  const elapsed = (performance.now() - storySkipStartTs) / 1000;
  const pct = Math.min(100, (elapsed / 1.0) * 100);
  if (storySkipFill) storySkipFill.style.width = `${pct}%`;
  const rem = Math.max(0, 1.0 - elapsed);
  if (storySkipLabel) storySkipLabel.innerHTML = `Pulando em <b>${rem.toFixed(1)}s</b>...`;
  if (elapsed >= 1.0) {
    storySpaceJustSkipped = true;
    resetStorySkipBar();
    finishStoryIntro();
    return;
  }
  storySkipRaf = requestAnimationFrame(tickStorySkip);
}

function renderStoryPage(pageIdx, animateFade = true) {
  const key = STORY_COMICS[pageIdx];
  const src = getStoryAssetSrc(key);
  if (storyPageBadge) storyPageBadge.textContent = `QUADRINHO ${pageIdx + 1} / ${STORY_COMICS.length}`;

  if (!animateFade) {
    storyComicImg.classList.remove('visible');
    storyComicImg.src = src;
    requestAnimationFrame(() => requestAnimationFrame(() => storyComicImg.classList.add('visible')));
    return;
  }

  state.storyTransitioning = true;
  storyComicImg.classList.remove('visible');
  setTimeout(() => {
    if (state.screen !== 'story') {
      state.storyTransitioning = false;
      return;
    }
    const onLoad = () => {
      requestAnimationFrame(() => storyComicImg.classList.add('visible'));
      state.storyTransitioning = false;
    };
    storyComicImg.onload = onLoad;
    storyComicImg.src = src;
    if (storyComicImg.complete) onLoad();
  }, 360);
}

function startStoryIntro() {
  audio.init();
  audio.menuSelect();
  state.mode = 'arcade';
  state.storyPage = 0;
  state.storyTransitioning = false;
  resetStorySkipBar();
  showScreen('story');
  renderStoryPage(0, false);
  bgm.setDucked(false);
  bgm.play('story');
}

function advanceStoryPage() {
  if (state.screen !== 'story' || state.storyTransitioning) return;
  audio.init();
  audio.menuMove();
  if (state.storyPage + 1 < STORY_COMICS.length) {
    state.storyPage += 1;
    renderStoryPage(state.storyPage, true);
  } else {
    finishStoryIntro();
  }
}

function finishStoryIntro() {
  resetStorySkipBar();
  state.mode = 'arcade';
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'arcade'));
  showScreen('select');
  updateSelectUI();
  bgm.setDucked(false);
  bgm.play('select');
}

function renderStoryHeroShowcase(char) {
  const cls = getFighterClass(char);
  storyHeroShowcase.innerHTML = `
    <div class="story-hero-portrait-wrap" style="border-color:${char.accent}; box-shadow: 0 0 34px ${char.accent}66">
      <img src="${getPortraitSrc(char.id)}" alt="${char.name}" />
    </div>
    <div class="story-hero-head">
      <div class="story-hero-name">${char.name}</div>
      ${renderClassBadge(char)}
    </div>
    <div class="story-hero-sub">${char.subtitle} · ${cls.tag}</div>
    ${renderFighterStatBars(char)}
    <div class="story-hero-stats">
      <span>❤️ HP: ${char.maxHp}</span>
      <span>⚡ SUPER: ${char.moves.super.name}</span>
    </div>
  `;
}

// --- ARCADE TOWER LADDER ANIMATION ---
const ARCADE_AI_TIERS = [
  { label: 'Iniciante',  skill: 0.20, desc: 'Reação lenta (~21f), poucas punições e combos básicos.' },
  { label: 'Aprendiz',   skill: 0.36, desc: 'Começa a punir erros claros e tentar anti-air.' },
  { label: 'Tático',     skill: 0.52, desc: 'Lê padrões repetidos, encaixa combos e usa Risk Cancel.' },
  { label: 'Avançado',   skill: 0.68, desc: 'Punições rápidas, anti-air firme e pressão no canto.' },
  { label: 'Mestre',     skill: 0.84, desc: 'Reação afiada, combos consistentes e bom controle de espaço.' },
  { label: 'CHEFÃO SNK', skill: 0.98, desc: 'Reação de ~10f, punições cirúrgicas, anti-air forte e Risk Cancel!' },
];

function getArcadeEnemyScaling(stepIdx, total) {
  const isBoss = stepIdx === total - 1;
  const tierIdx = isBoss
    ? ARCADE_AI_TIERS.length - 1
    : Math.min(ARCADE_AI_TIERS.length - 2, Math.max(0, stepIdx));
  const tier = ARCADE_AI_TIERS[tierIdx];
  return {
    hpMult: 1.0,
    dmgMult: 1.0,
    boostPct: 0,
    isBoss,
    aiLevel: stepIdx + 1,
    aiSkill: tier.skill,
    aiLabel: tier.label,
    aiDesc: tier.desc,
  };
}

function showArcadeTower() {
  const total = state.arcadeLadder.length;
  const step = state.arcadeStep;
  const oppIdx = state.arcadeLadder[step];
  const p1 = ROSTER[state.p1Index];
  const opp = ROSTER[oppIdx];
  const sc = getArcadeEnemyScaling(step, total);
  const oppArch = getAIArchetypeProfile(opp.id, opp.weightClass);

  showScreen('tower');
  towerBgImg.src = getStoryAssetSrc('arcade_tower');

  // Render all 6 opponents inside the stone niches (STAGE 01 bottom -> STAGE 06 top)
  towerSlots.innerHTML = '';
  state.arcadeLadder.forEach((fighterIdx, idx) => {
    const f = ROSTER[fighterIdx];
    const slotSc = getArcadeEnemyScaling(idx, total);
    const masked = slotSc.isBoss && !isFighterUnlocked(f.id);
    const slot = document.createElement('div');
    slot.className = 'tower-slot';
    if (idx < step) slot.classList.add('defeated');
    if (idx === step) slot.classList.add('current');
    if (slotSc.isBoss) slot.classList.add('boss');
    slot.style.top = `${getTowerSlotTop(idx, total)}%`;
    slot.innerHTML = `
      <img class="${masked ? 'silhouette-img' : ''}" src="${getPortraitSrc(f.id)}" alt="${masked ? 'Chefão Secreto' : f.name}" />
      <span class="tower-slot-boost">${slotSc.isBoss ? (masked ? '🔒 BOSS' : 'BOSS') : `IA ${slotSc.aiLevel}`}</span>
    `;
    towerSlots.appendChild(slot);
  });

  // Animate player marker climbing from previous floor (or bottom) to current floor
  const prevTop = step === 0 ? 90.5 : (getTowerSlotTop(step - 1, total) + 4.3);
  const targetTop = getTowerSlotTop(step, total) + 4.3;
  towerPlayerMarker.innerHTML = `<img src="${getPortraitSrc(p1.id)}" alt="${p1.name}" /><span class="tower-player-arrow">▶</span>`;
  towerPlayerMarker.style.transition = 'none';
  towerPlayerMarker.style.top = `${prevTop}%`;

  // Smooth vertical camera pan along the tower inside towerViewport (adapts to mobile & desktop heights)
  const computeTowerPanY = (stepIdx) => {
    const vp = towerTrack.parentElement;
    const vpH = (vp && vp.clientHeight) ? vp.clientHeight : 620;
    const trackW = towerTrack.offsetWidth || 430;
    const trackH = towerTrack.offsetHeight || Math.round(trackW * (760 / 430));
    const maxPan = Math.max(0, trackH - vpH);
    const slotCenterPct = getTowerSlotTop(stepIdx, total) + 4.3;
    const slotCenterPx = (slotCenterPct / 100) * trackH;
    const desiredPan = (vpH * 0.5) - slotCenterPx;
    return Math.round(Math.max(-maxPan, Math.min(0, desiredPan)));
  };

  const startPanY = step === 0 ? -Math.max(0, (towerTrack.offsetHeight || 760) - ((towerTrack.parentElement && towerTrack.parentElement.clientHeight) || 620)) : computeTowerPanY(step - 1);
  towerTrack.style.transition = 'none';
  towerTrack.style.transform = `translateY(${startPanY}px)`;

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const targetPanY = computeTowerPanY(step);
      towerPlayerMarker.style.transition = 'top 1.15s cubic-bezier(0.22, 1, 0.36, 1)';
      towerPlayerMarker.style.top = `${targetTop}%`;
      towerTrack.style.transition = 'transform 1.15s cubic-bezier(0.22, 1, 0.36, 1)';
      towerTrack.style.transform = `translateY(${targetPanY}px)`;
    });
  });

  // Right-side matchup card
  const oppMasked = sc.isBoss && !isFighterUnlocked(opp.id);
  const oppDisplayName = oppMasked ? '??? (LUTADOR SECRETO)' : opp.name;
  towerStageBadge.textContent = sc.isBoss
    ? `★ TORRE ARCADE · CHEFÃO FINAL (${step + 1} / ${total}) ★`
    : `TORRE ARCADE · FASE ${step + 1} / ${total}`;
  towerHeading.textContent = sc.isBoss ? `CHEFÃO FINAL: ${oppDisplayName}` : `PRÓXIMO DESAFIANTE: ${opp.name}`;
  towerMatchup.innerHTML = `
    <div class="tower-fighter-card">
      <img src="${getPortraitSrc(p1.id)}" alt="${p1.name}" />
      <span class="tower-fighter-name">${p1.name}</span>
      ${renderClassBadge(p1, true)}
    </div>
    <div class="tower-vs">VS</div>
    <div class="tower-fighter-card ${sc.isBoss ? 'boss' : 'enemy'}">
      <img class="${oppMasked ? 'silhouette-img' : ''}" src="${getPortraitSrc(opp.id)}" alt="${oppDisplayName}" />
      <span class="tower-fighter-name">${sc.isBoss ? '👑 ' : ''}${oppDisplayName}</span>
      ${renderClassBadge(opp, true)}
    </div>
  `;
  towerScalingBox.className = `tower-scaling-box ${sc.isBoss ? 'boss' : ''}`;
  towerScalingBox.innerHTML = sc.isBoss
    ? `<b>👑 IA ${sc.aiLabel} · ${oppArch.label}:</b> Vida e dano justos (${opp.maxHp} HP · 100%). ${sc.aiDesc}`
    : `<b>🧠 IA Nv.${sc.aiLevel} (${sc.aiLabel}) · ${oppArch.label}:</b> Vida e dano normais (${opp.maxHp} HP). ${sc.aiDesc}`;

  bgm.setDucked(false);
  bgm.play('select');
}

function updateSelectUI() {
  const isOnline = state.mode === 'online';
  const is3v3 = state.mode === 'team3v3' || (isOnline && state.onlineFormat === 'team3v3');
  const isArcade = state.mode === 'arcade';
  const isTraining = state.mode === 'training';

  matchupPreview.classList.toggle('hidden', isArcade);
  storyHeroShowcase.classList.toggle('hidden', !isArcade);

  if (is3v3) {
    renderTeamPreview(p1Preview, state.p1Team, 1);
    renderTeamPreview(p2Preview, state.p2Team, 2);
  } else if (isArcade) {
    renderStoryHeroShowcase(ROSTER[state.p1Index]);
  } else {
    renderPreview(p1Preview, ROSTER[state.p1Index], 1);
    renderPreview(p2Preview, ROSTER[state.p2Index], 2);
  }
  renderClassFilterBar();
  renderRoster();

  versusModeGroup.classList.toggle('hidden', isArcade || isOnline || isTraining);
  teamOppGroup.classList.toggle('hidden', state.mode !== 'team3v3');
  const showDiff = state.mode === 'cpu' || (state.mode === 'team3v3' && state.teamOpponent === 'cpu');
  diffGroup.classList.toggle('hidden', !showDiff);
  stageGroup.classList.toggle('hidden', isArcade || (isOnline && net && net.role === 'guest'));
  pickTargetRow.classList.toggle('hidden', isArcade || isOnline);

  if (isOnline) {
    if (net && net.connected) {
      pickHint.textContent = net.role === 'host'
        ? 'ONLINE (HOST — P1): Escolha seu lutador e clique em LUTAR ONLINE! Ambos usam W A S D + J K L U I O Q.'
        : 'ONLINE (CONVIDADO — P2): Escolha seu lutador e aguarde o Host iniciar a luta! Use W A S D + J K L U I O Q.';
    } else {
      pickHint.textContent = 'MODO ONLINE P2P: Crie uma sala e envie o código/link para seu amigo entrar!';
    }
  } else if (is3v3) {
    pickHint.textContent = 'TIME 3v3: Clique para montar seu trio (clique num escolhido para colocá-lo como #1). Botão direito monta o Time 2.';
  } else if (isArcade) {
    pickHint.textContent = 'MODO HISTÓRIA / ARCADE: Clique no seu lutador e suba a Torre até o Chefão Final!';
  } else if (isTraining) {
    pickHint.textContent = 'MODO TREINO: Power infinito, vida regenerando e Hitboxes/Hurtboxes opcionais na tela!';
  } else {
    pickHint.textContent = 'Escolha P1 (clique esquerdo) e P2 (clique direito ou alterne abaixo)';
  }

  targetP1Btn.className = `target-pill stone-target ${state.pickTarget === 1 ? 'active-p1' : ''}`;
  targetP2Btn.className = `target-pill stone-target ${state.pickTarget === 2 ? 'active-p2' : ''}`;
  const p1Label = state.pickTarget === 1 ? (is3v3 ? 'Montando: Time P1' : 'Selecionando: P1') : (is3v3 ? 'Montar Time P1' : 'Escolher P1');
  const p2Name = isTraining ? 'Boneco' : ((state.mode === 'cpu' || (state.mode === 'team3v3' && state.teamOpponent === 'cpu')) ? 'CPU' : 'P2');
  const p2Label = state.pickTarget === 2
    ? (is3v3 ? `Montando: Time ${p2Name}` : `Selecionando: ${p2Name}`)
    : (is3v3 ? `Montar Time ${p2Name}` : `Escolher ${p2Name}`);
  targetP1Btn.setAttribute('aria-label', p1Label);
  targetP1Btn.title = p1Label;
  targetP2Btn.setAttribute('aria-label', p2Label);
  targetP2Btn.title = p2Label;

  let fightLabel = 'LUTAR! (ENTER)';
  if (isOnline) {
    fightLabel = (net && net.connected)
      ? (net.role === 'host' ? 'LUTAR ONLINE! (ENTER)' : 'AGUARDANDO HOST INICIAR...')
      : 'CONECTE NUMA SALA PARA LUTAR';
  } else {
    btnFight.disabled = false;
    fightLabel = isArcade ? 'SUBIR A TORRE ARCADE! (ENTER)' : (isTraining ? 'ENTRAR NO TREINO! (ENTER)' : (is3v3 ? 'INICIAR TIME 3v3! (ENTER)' : 'LUTAR! (ENTER)'));
  }
  btnFight.setAttribute('aria-label', fightLabel);
  btnFight.title = fightLabel;
  updateOnlinePanelUI();
}

function buildMovesDialog() {
  const mechanicsCard = `
    <div class="move-card" style="grid-column: 1 / -1; border-color: #f97316;">
      <h3 style="color:#fb923c">🔥 SISTEMAS DE COMBATE KOF</h3>
      <ul>
        <li><b>Pulo / Short Hop (W / ↑):</b> Toque rápido = <b>Short Hop</b> baixo estilo KOF; segure = pulo completo. Startup por classe: <b>3f</b> (Light), <b>4f</b> (Medium), <b>5f</b> (Heavy). No ar as pernas encolhem (<b>hurtbox reduzida</b>) para pular por cima de golpes baixos e projéteis; errar voadora no vento tem 4f de pouso.</li>
        <li><b>Rolamento de Esquiva (J+L / 1+3):</b> Rola atravessando o rival e projéteis/golpes (vulnerável no final do giro). Segure Trás para rolar para trás!</li>
        <li><b>Defesa Alta / Baixa &amp; Cross-up (Trás / ↓+Trás):</b> Defender em pé bloqueia <b>Overhead (Aéreo)</b> mas sofre <b>Baixos</b>; agachado bloqueia <b>Baixos</b>, passa por baixo da <b>Pescoçada Elástica</b>, mas sofre <b>Overhead!</b> Normais não tiram vida na defesa.</li>
        <li><b>Cancelamento de Risco / Drive Cancel (Q ou J+K / 7 ou 1+2 durante golpe — 50% Barra):</b> Gasta meia barra para cancelar a recuperação de qualquer normal ou especial (no acerto, defesa ou whiff!). Segure <b>Frente</b> para disparar um <b>DRIVE CANCEL</b> ofensivo ou neutro para ficar seguro!</li>
        <li><b>MAX Mode (Q ou J+K / 7 ou 1+2 no neutro — 1 Barra):</b> 8s de aura flamejante, +20% de dano e permite <b>Super Cancel</b> (cancelar Especial direto em SUPER!).</li>
        <li><b>Contra-Ataque / Counter Hit:</b> Acertar o rival durante o startup do golpe dele dá <b>+25% de dano</b>, <b>hitstop estendido (+3f)</b>, faíscas e som exclusivos, além de <b>hitstun extra</b> abrindo espaço para combos maiores!</li>
        <li><b>Mecânicas de Peso:</b> <b>Leves</b> têm dash curto super ágil e chain rápido (Leve→Chute/Forte); <b>Médios</b> têm Anti-Air confiável no Esp.2 (+12% dano aéreo e invuln. estendida); <b>Pesados</b> têm <b>🛡 SUPER ARMOR (1 golpe)</b> em ataques de arranque (Forte / especiais pesados) e knockback forte!</li>
        <li><b>Anti-Aéreo &amp; Dash Parry (Esp.2 / Dash):</b> Esp.2 tem invencibilidade anti-aérea no início; dar Dash atravessando projétil ativa <b>PARRY (+18% dano / +12% vel. por 5s)</b>.</li>
        <li><b>Guard Crush &amp; Guard Cancel:</b> Defender golpes seguidos enche a barra de guarda (1.1s atordoado); defendendo com 1 Barra aperte Q/U/I (7/4/5) para repelir!</li>
        <li><b>SUPER CLASH (Roleta de Reflexo):</b> Quando dois SUPERs se chocam, o ponteiro gira acelerando a cada volta! Clique ou aperte SUPER na zona colorida (<b>Vermelho 4pt &gt; Amarelo 3pt &gt; Verde 2pt &gt; Azul 1pt</b>; errar marca <b>✕</b>) — quem perder toma SUPER +50% de dano!</li>
        <li><b>Escape / Substituição (Shift / P · 9 / Shift Dir. · Botão SUB):</b> Teleporta para trás do rival a distância segura com breve invencibilidade, deixando fumaça e um item/boneco aleatório no lugar! Cada lutador tem <b>3 cargas</b> (ícones de fumaça abaixo da vida) que recarregam devagar com o tempo e ao sofrer golpes.</li>
        <li><b>Combo Scaling / Air Juggle / Wakeup:</b> Combos reduzem dano gradualmente (piso 50% / 60% SUPER) e há proteção limpa ao cair no chão.</li>
      </ul>
    </div>
  `;
  const classesCard = `
    <div class="move-card" style="grid-column: 1 / -1; border-color: rgba(250, 204, 21, 0.45);">
      <h3 style="color:#fde047">📊 CATEGORIAS DE LUTADORES (PADRÃO OFICIAL)</h3>
      <ul class="classes-overview-list">
        ${FIGHTER_CLASS_ORDER.map((cid) => {
          const cls = FIGHTER_CLASSES[cid];
          const d = cls.defaults;
          const names = ROSTER.filter((r) => r.weightClass === cid).map((r) => r.name).join(', ');
          return `<li><span class="class-badge class-${cls.id} compact"><span aria-hidden="true">${cls.icon}</span> ${cls.label}</span> <b>${cls.tag}</b> — HP <b>${d.maxHp}</b> · Dano <b>${d.damageMult.toFixed(2)}x</b> · Vel <b>${d.speedLabel}</b> · Pulo/Hop <b>${d.jumpStartupFrames}f</b> · Hurtbox <b>${d.hurtboxLabel}</b> (${d.hurtboxW}×${d.hurtboxH})${d.powerGainMult > 1 ? ' · <b>+15% Power</b>' : ''} <span class="classes-roster-names">(${names})</span></li>`;
        }).join('')}
      </ul>
    </div>
  `;
  const sortedRoster = FIGHTER_CLASS_ORDER.flatMap((cid) => ROSTER.filter((c) => c.weightClass === cid));
  movesContent.innerHTML = mechanicsCard + classesCard + sortedRoster.map((c) => `
    <div class="move-card">
      <div class="move-card-head">
        <h3 style="color:${c.accent}">${c.name}</h3>
        ${renderClassBadge(c, true)}
      </div>
      <div class="move-card-meta">${c.subtitle} · ❤️ HP ${c.maxHp} · ⚔️ ${c.damageMult.toFixed(2)}x · ⚡ Vel ${c.walkSpeed} · 🪽 Hop ${c.jumpStartupFrames}f · 📦 ${c.hurtboxW}×${c.hurtboxH}</div>
      <ul>
        <li><b>J / 1:</b> ${c.moves.light.name} (${c.moves.light.damage} dano)</li>
        <li><b>K / 2:</b> ${c.moves.heavy.name} (${c.moves.heavy.damage} dano)${c.moves.heavy.armor ? ' · <b>🛡 Armor</b>' : ''}</li>
        <li><b>L / 3:</b> ${c.moves.kick.name} (${c.moves.kick.damage} dano)</li>
        <li><b>U / 4 (Especial 1):</b> ${c.moves.special1.name} (${c.moves.special1.damage} dano)${c.moves.special1.armor ? ' · <b>🛡 Armor</b>' : ''}</li>
        <li><b>I / 5 (Especial 2):</b> ${c.moves.special2.name} (${c.moves.special2.damage} dano)${c.moves.special2.armor ? ' · <b>🛡 Armor</b>' : ''}</li>
        <li><b>O / Espaço / 6 (SUPER — 1 Barra):</b> ${c.moves.super.name} (${c.moves.super.damage} dano)</li>
        ${c.moves.supreme ? `<li style="color:#38bdf8;"><b>→ ↓ → + K (SUPREMO — 3 Barras):</b> ${c.moves.supreme.name} (${c.moves.supreme.damage} dano · Jo-Ken-Pô MD3)</li>` : ''}
      </ul>
    </div>
  `).join('');
}

function launchCurrentArcadeMatch() {
  const oppIdx = state.arcadeLadder[state.arcadeStep];
  const total = state.arcadeLadder.length;
  const stageNum = state.arcadeStep + 1;
  const sc = getArcadeEnemyScaling(state.arcadeStep, total);
  const diff = stageNum <= 2 ? 'easy' : (stageNum <= 4 ? 'normal' : 'snk');

  ensureEngine();
  showScreen('arena');
  matchOverBar.classList.add('hidden');
  btnNextArcade.classList.add('hidden');
  trainingBar.classList.add('hidden');

  engine.startMatch({
    p1Config: ROSTER[state.p1Index],
    p2Config: ROSTER[oppIdx],
    mode: 'arcade',
    difficulty: diff,
    aiSkill: sc.aiSkill,
    stageIndex: 'auto',
    brutalEnabled: state.brutalEnabled,
    arcadeStage: stageNum,
    arcadeTotal: total,
    isBoss: sc.isBoss,
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
  });
  bgm.setDucked(false);
  bgm.play(engine.stage.id);
  canvas.focus();
}

function setOnlineStatus(msg, cls = '') {
  if (!onlineStatus) return;
  onlineStatus.textContent = msg;
  onlineStatus.className = `online-status ${cls}`;
}

function ensureEngine() {
  if (!engine) {
    engine = new GameEngine(canvas, audio, assets, (winner, meta = {}) => {
      if (touchController) touchController.reset();
      matchOverBar.classList.remove('hidden');
      const isArcade = meta.mode === 'arcade';
      if (isArcade) {
        if (meta.p1TookDamage) state.arcadeTookDamage = true;
        if (meta.p1LostRound) state.arcadeLostRound = true;
        if (meta.p1Won && meta.isBossMatch) {
          const bossIdx = state.arcadeLadder[state.arcadeStep];
          const bossCfg = ROSTER[bossIdx];
          if (bossCfg) unlockFighterById(bossCfg.id, bossCfg.name);
          unlockAchievement('tower_clear');
          if (meta.bossTransformed) unlockAchievement('demon_slayer');
          if (meta.p1WeightClass === 'light') unlockAchievement('secret_light_boss');
          if (!state.arcadeLostRound) unlockAchievement('tower_flawless_rounds');
          if (!state.arcadeTookDamage) unlockAchievement('tower_no_damage');
          updateSelectUI();
        }
      }
      const canAdvanceArcade = isArcade && meta.p1Won && !meta.isBossMatch && (state.arcadeStep + 1 < state.arcadeLadder.length);
      btnNextArcade.classList.toggle('hidden', !canAdvanceArcade);
      // No Rematch in Arcade/Story mode: advancing hides it, losing/finishing restarts from Stage 1!
      const hideRematch = Boolean(meta.isGuest) || canAdvanceArcade;
      btnRematch.classList.toggle('hidden', hideRematch);
      btnRematch.textContent = isArcade ? 'Recomeçar do Início' : 'Revanche';
    }, bgm);
  }
  engine.setTouchActive(isTouchControlsVisible());
  engine.onSuperClashChange = (active) => updateSuperClashOverlay(active);
}

function startOnlineMatch(cfg, role) {
  audio.init();
  audio.menuSelect();
  showScreen('arena');
  matchOverBar.classList.add('hidden');
  btnNextArcade.classList.add('hidden');
  trainingBar.classList.add('hidden');
  btnRematch.classList.remove('hidden');

  ensureEngine();
  const is3v3 = cfg.onlineFormat === 'team3v3';
  engine.netPingMs = net ? net.pingMs : 0;
  engine.startMatch({
    p1Config: ROSTER[cfg.p1Index],
    p2Config: ROSTER[cfg.p2Index],
    p1TeamConfigs: is3v3 ? cfg.p1Team.map((i) => ROSTER[i]) : null,
    p2TeamConfigs: is3v3 ? cfg.p2Team.map((i) => ROSTER[i]) : null,
    mode: is3v3 ? 'team3v3' : 'pvp',
    stageIndex: cfg.stageIndex,
    brutalEnabled: cfg.brutalEnabled,
    netRole: role,
    netSend: (payload) => net && net.send(payload),
  });
  bgm.setDucked(false);
  bgm.play(engine.stage.id);
  canvas.focus();
}

function initOnlineClient() {
  net = new OnlineClient({
    onStatus: (msg, cls) => {
      setOnlineStatus(msg, cls);
      updateOnlinePanelUI();
    },
    onPing: (ms) => {
      if (engine) engine.netPingMs = ms;
      if (net && net.connected && !selectScreen.classList.contains('hidden')) {
        setOnlineStatus(`● Conectado na sala ${net.roomCode}! (PING ${ms}ms)`, 'ok');
      }
    },
    onPeerConnected: (role) => {
      audio.init();
      audio.menuSelect();
      if (role === 'host') {
        syncOnlineLobby();
      } else {
        syncOnlineLobby();
      }
      updateSelectUI();
    },
    onPeerDisconnected: () => {
      if (engine && engine.netRole) {
        returnToSelect(false);
      }
      updateSelectUI();
    },
    onMessage: (msg) => {
      if (msg.type === 'lobby') {
        state.p1Index = msg.p1Index;
        if (Array.isArray(msg.p1Team)) state.p1Team = msg.p1Team;
        state.stageIndex = msg.stageIndex;
        state.onlineFormat = msg.onlineFormat || '1v1';
        state.brutalEnabled = Boolean(msg.brutalEnabled);
        updateSelectUI();
      } else if (msg.type === 'guestPick') {
        state.p2Index = msg.p2Index;
        if (Array.isArray(msg.p2Team)) state.p2Team = msg.p2Team;
        updateSelectUI();
      } else if (msg.type === 'start') {
        state.p1Index = msg.p1Index;
        state.p2Index = msg.p2Index;
        if (Array.isArray(msg.p1Team)) state.p1Team = msg.p1Team;
        if (Array.isArray(msg.p2Team)) state.p2Team = msg.p2Team;
        state.stageIndex = msg.stageIndex;
        state.onlineFormat = msg.onlineFormat || '1v1';
        state.brutalEnabled = Boolean(msg.brutalEnabled);
        startOnlineMatch(msg, 'guest');
      } else if (msg.type === 'input') {
        if (engine && engine.netRole === 'host') {
          engine.remoteInput = msg.keys || {};
        }
      } else if (msg.type === 'state') {
        if (engine && engine.netRole === 'guest') {
          engine.applyNetSnapshot(msg);
        }
      } else if (msg.type === 'backToSelect') {
        returnToSelect(false);
      }
    },
  });
}

function startFight() {
  if (state.mode === 'online') {
    if (!net || !net.connected || net.role !== 'host') return;
    const resolvedStage = state.stageIndex === 'random'
      ? Math.floor(Math.random() * STAGES.length)
      : state.stageIndex;
    const cfg = {
      type: 'start',
      p1Index: state.p1Index,
      p2Index: state.p2Index,
      p1Team: state.p1Team,
      p2Team: state.p2Team,
      stageIndex: resolvedStage,
      onlineFormat: state.onlineFormat,
      brutalEnabled: state.brutalEnabled,
    };
    net.send(cfg);
    startOnlineMatch(cfg, 'host');
    return;
  }

  audio.init();
  audio.menuSelect();

  if (state.mode === 'arcade') {
    const bossId = getNextStoryBossId();
    const bossIdx = ROSTER.findIndex((c) => c.id === bossId);
    // Regular challengers (Stages 1..5): prefer unlocked fighters other than P1 and current Boss
    let others = ROSTER.map((_, i) => i).filter((i) => i !== state.p1Index && i !== bossIdx && isFighterUnlocked(ROSTER[i].id));
    if (others.length < ARCADE_TOWER_STAGES - 1) {
      others = ROSTER.map((_, i) => i).filter((i) => i !== state.p1Index && i !== bossIdx);
    }
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    const hasBoss = bossIdx >= 0 && bossIdx !== state.p1Index;
    const ladder = others.slice(0, hasBoss ? ARCADE_TOWER_STAGES - 1 : ARCADE_TOWER_STAGES);
    if (hasBoss) ladder.push(bossIdx);
    state.arcadeLadder = ladder;
    state.arcadeStep = 0;
    state.arcadeTookDamage = false;
    state.arcadeLostRound = false;
    showArcadeTower();
    return;
  }

  showScreen('arena');
  matchOverBar.classList.add('hidden');
  btnNextArcade.classList.add('hidden');
  btnRematch.classList.remove('hidden');
  if (tutorialBar) tutorialBar.classList.add('hidden');
  ensureEngine();
  trainingBar.classList.toggle('hidden', state.mode !== 'training');

  engine.startMatch({
    p1Config: ROSTER[state.p1Index],
    p2Config: state.mode === 'training' ? DUMMY_FIGHTER : ROSTER[state.p2Index],
    p1TeamConfigs: state.mode === 'team3v3' ? state.p1Team.map((i) => ROSTER[i]) : null,
    p2TeamConfigs: state.mode === 'team3v3' ? state.p2Team.map((i) => ROSTER[i]) : null,
    teamOpponent: state.teamOpponent,
    mode: state.mode,
    difficulty: state.difficulty,
    stageIndex: state.mode === 'training' ? 'training' : state.stageIndex,
    brutalEnabled: state.brutalEnabled,
    showHitboxes: state.mode === 'training' ? state.showHitboxes : false,
    dummyMode: state.dummyMode,
  });
  bgm.setDucked(false);
  bgm.play(engine.stage.id);
  canvas.focus();
}

function updateTutorialProgressBadges() {
  const lessons = getTutorialLessons();
  const done = loadCompletedLessons();
  const count = lessons.filter((l) => done.has(l.id)).length;
  if (menuTutorialProgress) {
    menuTutorialProgress.textContent = count > 0
      ? `Progresso: ${count} / ${lessons.length} lições concluídas · Treine mecânicas e golpes de cada personagem`
      : `Aprenda mecânicas básicas, avançadas e os golpes de cada personagem (${lessons.length} lições)`;
  }
  if (tutorialDialogSub) {
    tutorialDialogSub.textContent = `Progresso: ${count} / ${lessons.length} concluídas · Escolha o que quer treinar com o Boneco Instrutor`;
  }
}

function updateTutorialBarUI(snap) {
  if (!snap || !tutorialBar) return;
  tutorialLessonBadge.textContent = snap.lesson.badge || 'TUTORIAL';
  tutorialLessonTitle.textContent = snap.lesson.title;
  if (snap.steps) {
    const stepSummary = snap.steps
      .map((s) => `${s.done ? '✓' : '○'} ${s.name.split(':')[0]}`)
      .join(' · ');
    tutorialObjectiveText.textContent = stepSummary;
  } else {
    tutorialObjectiveText.textContent = snap.objectiveLabel;
  }
  tutorialProgressPill.textContent = snap.passed ? '✓ PASSOU!' : `${snap.progress} / ${snap.target}`;
  tutorialProgressPill.classList.toggle('done', snap.passed);
  tutorialBar.classList.toggle('passed', snap.passed);
  if (btnTutNext) {
    btnTutNext.classList.toggle('primary', snap.passed);
    btnTutNext.classList.toggle('ghost', !snap.passed);
  }
  updateTutorialProgressBadges();
}

function startTutorialLesson(lessonId) {
  const lessons = getTutorialLessons();
  const lesson = lessons.find((l) => l.id === lessonId) || lessons[0];
  if (!lesson) return;
  currentTutorialLessonId = lesson.id;

  if (lesson.charId) {
    const idx = ROSTER.findIndex((c) => c.id === lesson.charId);
    if (idx !== -1) state.p1Index = idx;
  }
  const p1Cfg = ROSTER[state.p1Index] || ROSTER[0];

  audio.init();
  audio.menuSelect();
  if (tutorialDialog && tutorialDialog.open) tutorialDialog.close();

  showScreen('arena');
  matchOverBar.classList.add('hidden');
  btnNextArcade.classList.add('hidden');
  trainingBar.classList.add('hidden');
  if (tutorialBar) tutorialBar.classList.remove('hidden');

  ensureEngine();
  const tutorial = new TutorialController(lesson, p1Cfg, updateTutorialBarUI);
  updateTutorialBarUI(tutorial.getStatusSnapshot());

  engine.startMatch({
    p1Config: p1Cfg,
    p2Config: DUMMY_FIGHTER,
    mode: 'tutorial',
    stageIndex: 'training',
    brutalEnabled: false,
    showHitboxes: false,
    tutorial,
  });
  bgm.setDucked(false);
  bgm.play('training');
  canvas.focus();
}

function renderTutorialDialog() {
  if (!tutorialLessonList) return;
  const lessons = getTutorialLessons();
  const done = loadCompletedLessons();
  updateTutorialProgressBadges();

  if (tutTabCore && tutTabChar) {
    tutTabCore.classList.toggle('active', activeTutorialTab === 'core');
    tutTabCore.setAttribute('aria-selected', String(activeTutorialTab === 'core'));
    tutTabChar.classList.toggle('active', activeTutorialTab === 'character');
    tutTabChar.setAttribute('aria-selected', String(activeTutorialTab === 'character'));
  }

  if (tutorialFighterPicker && tutorialFighterChips) {
    tutorialFighterPicker.classList.toggle('hidden', activeTutorialTab !== 'core');
    tutorialFighterChips.innerHTML = '';
    ROSTER.forEach((c, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `tfp-chip${idx === state.p1Index ? ' active' : ''}`;
      chip.innerHTML = `<img src="${getPortraitSrc(c.id)}" alt="${c.name}" /><span>${c.name.split(' ')[0]}</span>`;
      chip.addEventListener('click', () => {
        audio.init(); audio.menuMove();
        state.p1Index = idx;
        renderTutorialDialog();
      });
      tutorialFighterChips.appendChild(chip);
    });
  }

  const filtered = lessons.filter((l) => l.category === activeTutorialTab);
  tutorialLessonList.innerHTML = '';
  filtered.forEach((lesson) => {
    const isDone = done.has(lesson.id);
    const isActive = lesson.id === currentTutorialLessonId && state.screen === 'arena' && engine?.mode === 'tutorial';
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `tutorial-lesson-card${isDone ? ' done' : ''}${isActive ? ' active-lesson' : ''}`;
    const portraitHtml = lesson.charId
      ? `<img class="tlc-portrait" src="${getPortraitSrc(lesson.charId)}" alt="${lesson.title}" />`
      : '';
    card.innerHTML = `
      <div class="tlc-head">
        <span class="tutorial-badge">${lesson.badge}</span>
        <span class="tlc-status${isDone ? ' done' : ''}">${isDone ? '✓ PASSOU' : 'TESTAR ▸'}</span>
      </div>
      <div class="tlc-portrait-row">
        ${portraitHtml}
        <span class="tlc-title">${lesson.title}</span>
      </div>
      <div class="tlc-desc">${lesson.shortDesc}</div>
    `;
    card.addEventListener('click', () => startTutorialLesson(lesson.id));
    tutorialLessonList.appendChild(card);
  });
}

function openTutorialDialog() {
  if (!tutorialDialog) return;
  audio.init();
  audio.menuMove();
  if (engine && engine.running) engine.paused = true;
  renderTutorialDialog();
  if (!tutorialDialog.open) tutorialDialog.showModal();
}

function returnToSelect(notifyPeer = true) {
  if (notifyPeer && net && net.connected && engine && engine.netRole) {
    net.send({ type: 'backToSelect' });
  }
  if (engine) engine.stop();
  showScreen('select');
  matchOverBar.classList.add('hidden');
  btnNextArcade.classList.add('hidden');
  trainingBar.classList.add('hidden');
  if (tutorialBar) tutorialBar.classList.add('hidden');
  bgm.setDucked(false);
  bgm.play('select');
  updateSelectUI();
}

function returnToMenu() {
  resetStorySkipBar();
  if (net && net.role) net.disconnect();
  if (engine) engine.stop();
  showScreen('menu');
  matchOverBar.classList.add('hidden');
  btnNextArcade.classList.add('hidden');
  trainingBar.classList.add('hidden');
  if (tutorialBar) tutorialBar.classList.add('hidden');
  updateTutorialProgressBadges();
  bgm.setDucked(false);
  bgm.play('select');
}

function bindUI() {
  const unlockSelectBgm = () => {
    audio.init();
    if (state.screen === 'menu' || state.screen === 'select' || state.screen === 'tower') {
      bgm.play('select');
    } else if (state.screen === 'story') {
      bgm.play('story');
    }
    bgm.unlock();
  };
  document.addEventListener('click', unlockSelectBgm, { once: true });
  document.addEventListener('touchend', unlockSelectBgm, { once: true });
  document.addEventListener('keydown', unlockSelectBgm, { once: true });

  // Prevent accidental browser pinch-zoom, double-tap zoom, and Ctrl+wheel zoom
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
    document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
  });
  const blockMultiTouchZoom = (e) => {
    if (e.touches && e.touches.length > 1) e.preventDefault();
  };
  document.addEventListener('touchstart', blockMultiTouchZoom, { passive: false });
  document.addEventListener('touchmove', blockMultiTouchZoom, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey) e.preventDefault();
  }, { passive: false });

  // Initial Main Menu 4 mode cards
  document.querySelectorAll('[data-menu-mode]').forEach((card) => {
    card.addEventListener('click', () => {
      audio.init();
      audio.menuSelect();
      const target = card.dataset.menuMode;
      if (target === 'arcade') {
        state.mode = 'arcade';
        document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'arcade'));
        showScreen('select');
        updateSelectUI();
        bgm.setDucked(false);
        bgm.play('select');
        return;
      }
      state.mode = target === 'versus' ? 'cpu' : target;
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mode));
      showScreen('select');
      updateSelectUI();
      bgm.setDucked(false);
      bgm.play('select');
    });
  });

  if (btnMainMenu) {
    btnMainMenu.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      returnToMenu();
    });
  }

  // Interactive Tutorial bindings
  updateTutorialProgressBadges();
  if (btnTutorial) {
    btnTutorial.addEventListener('click', () => openTutorialDialog());
  }
  if (btnMenuTutorial) {
    btnMenuTutorial.addEventListener('click', () => openTutorialDialog());
  }
  if (btnCloseTutorial && tutorialDialog) {
    btnCloseTutorial.addEventListener('click', () => {
      tutorialDialog.close();
      if (engine && engine.running) engine.paused = false;
      if (state.screen === 'arena') canvas.focus();
    });
    tutorialDialog.addEventListener('cancel', () => {
      if (engine && engine.running) engine.paused = false;
      if (state.screen === 'arena') canvas.focus();
    });
  }
  if (tutTabCore) {
    tutTabCore.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      activeTutorialTab = 'core';
      renderTutorialDialog();
    });
  }
  if (tutTabChar) {
    tutTabChar.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      activeTutorialTab = 'character';
      renderTutorialDialog();
    });
  }
  if (btnTutLessons) {
    btnTutLessons.addEventListener('click', () => openTutorialDialog());
  }
  if (btnTutReset) {
    btnTutReset.addEventListener('click', () => startTutorialLesson(currentTutorialLessonId));
  }
  if (btnTutNext) {
    btnTutNext.addEventListener('click', () => {
      const lessons = getTutorialLessons();
      const idx = lessons.findIndex((l) => l.id === currentTutorialLessonId);
      const next = lessons[(idx + 1) % lessons.length];
      if (next) startTutorialLesson(next.id);
    });
  }

  if (btnStoryMenu) {
    btnStoryMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.init(); audio.menuMove();
      returnToMenu();
    });
  }

  if (btnStorySkip) {
    btnStorySkip.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.init(); audio.menuSelect();
      finishStoryIntro();
    });
  }

  // Virtual touch gamepad controller + interactive pinch/drag layout editor
  touchController = createTouchController({
    rootEl: touchControlsEl,
    dpadEl: touchDpadEl,
    nubEl: touchDpadNubEl,
    buttonsRootEl: touchButtonsEl,
    menuBtnEl: touchMenuBtnEl,
    pauseBtnEl: touchPauseBtnEl,
    configBtnEl: touchConfigBtnEl,
    editorBarEl: touchEditorBarEl,
    editorSelectedEl: touchEditorSelectedEl,
    editorLiveEl: touchEditorLiveEl,
    editorButtons: {
      smaller: btnTeSmaller,
      bigger: btnTeBigger,
      allSmaller: btnTeAllSmaller,
      allBigger: btnTeAllBigger,
      reset: btnTeReset,
      cancel: btnTeCancel,
      save: btnTeSave,
    },
    onFirstTouch: () => {
      audio.init();
      bgm.unlock();
    },
    onInputChange: (nextInput) => {
      if (engine) engine.setTouchInput(nextInput);
    },
    onReturnMenu: () => {
      audio.init();
      audio.menuMove();
      returnToMenu();
    },
    onPauseToggle: () => {
      if (engine && engine.running) {
        engine.paused = !engine.paused;
      }
    },
    onOpenConfig: () => openTouchLayoutEditor(),
    onEditModeChange: (isEditing) => {
      if (isEditing) return;
      document.body.classList.remove('editing-touch-layout');
      if (arenaScreen && arenaScreen.classList.contains('layout-preview-mode')) {
        arenaScreen.classList.remove('layout-preview-mode');
        if (state.screen !== 'arena') arenaScreen.classList.add('hidden');
      }
      if (state.screen === 'arena' && engine) {
        engine.paused = editorPrevPaused;
      }
      updateTouchControlsVisibility();
      if (btnTouchToggle) {
        const labels = { auto: 'Touch: Auto', on: 'Touch: ON', off: 'Touch: OFF' };
        const pills = { auto: 'AUTO', on: 'ON', off: '' };
        setStoneToggleUI(btnTouchToggle, {
          ariaLabel: labels[touchMode] || 'Touch: Auto',
          pillText: pills[touchMode] ?? 'AUTO',
          isOff: touchMode === 'off',
        });
      }
    },
  });

  if (btnTouchConfig) {
    btnTouchConfig.addEventListener('click', () => {
      audio.init(); audio.menuSelect();
      if (settingsDialog && settingsDialog.open) settingsDialog.close();
      openTouchLayoutEditor();
    });
  }

  if (btnClashMash) {
    let popTimer = null;
    btnClashMash.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.init();
      if (engine) engine.triggerSuperClashMash();
      btnClashMash.classList.remove('hit-pop');
      void btnClashMash.offsetWidth;
      btnClashMash.classList.add('hit-pop');
      if (popTimer) clearTimeout(popTimer);
      popTimer = setTimeout(() => {
        btnClashMash.classList.remove('hit-pop');
        popTimer = null;
      }, 95);
      if (navigator.vibrate) {
        try { navigator.vibrate(12); } catch (_) {}
      }
    });
  }
  if (clashMashOverlayEl) {
    clashMashOverlayEl.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  if (canvas) {
    canvas.addEventListener('pointerdown', (e) => {
      if (!engine) return;
      if (engine.supreme && engine.supreme.phase === 'rps') {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
          const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
          if (engine.handleSupremePointer(cx, cy)) {
            e.preventDefault();
            audio.init();
          }
        }
        return;
      }
      if (!engine.superClash) return;
      e.preventDefault();
      audio.init();
      engine.triggerSuperClashMash();
    });
  }

  if (btnTouchToggle) {
    btnTouchToggle.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      const order = ['auto', 'on', 'off'];
      touchMode = order[(order.indexOf(touchMode) + 1) % order.length];
      try { localStorage.setItem('kof_touch_mode', touchMode); } catch (_) {}
      updateTouchControlsVisibility();
    });
    updateTouchControlsVisibility();
  }

  if (btnOrientation) {
    btnOrientation.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      const order = ['landscape', 'auto', 'portrait'];
      orientationMode = order[(order.indexOf(orientationMode) + 1) % order.length];
      rotateBannerDismissed = false;
      try { localStorage.setItem('kof_orientation_mode', orientationMode); } catch (_) {}
      applyOrientationPreference({ allowFullscreen: orientationMode !== 'auto' });
    });
  }

  if (btnRotateNow) {
    btnRotateNow.addEventListener('click', () => {
      audio.init(); audio.menuSelect();
      orientationMode = 'landscape';
      try { localStorage.setItem('kof_orientation_mode', orientationMode); } catch (_) {}
      applyOrientationPreference({ allowFullscreen: true });
    });
  }

  if (btnUsePortrait) {
    btnUsePortrait.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      orientationMode = 'auto';
      try { localStorage.setItem('kof_orientation_mode', orientationMode); } catch (_) {}
      applyOrientationPreference({ allowFullscreen: false });
    });
  }

  if (btnDismissRotate) {
    btnDismissRotate.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      rotateBannerDismissed = true;
      updateOrientationUI();
    });
  }

  window.addEventListener('resize', updateOrientationUI);
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.addEventListener === 'function') {
    window.screen.orientation.addEventListener('change', updateOrientationUI);
  }
  applyOrientationPreference({ allowFullscreen: false });

  const applyAppScale = (pct, persist = true) => {
    const clamped = Math.max(60, Math.min(100, Math.round(Number(pct) / 5) * 5 || 100));
    appScalePct = clamped;
    document.documentElement.style.setProperty('--app-scale', (clamped / 100).toFixed(2));
    document.body.classList.toggle('has-custom-size', clamped < 100);
    if (btnResize) {
      btnResize.textContent = `⤢ ${clamped}%`;
      btnResize.classList.toggle('active-toggle', clamped < 100);
    }
    if (resizeSlider) resizeSlider.value = String(clamped);
    if (resizePct) resizePct.textContent = `${clamped}%`;
    if (persist) {
      try { localStorage.setItem('kof_app_scale', String(clamped)); } catch (_) {}
    }
    if (touchController && isTouchControlsVisible()) {
      requestAnimationFrame(() => touchController.applySavedLayout());
    }
  };
  applyAppScale(appScalePct, false);

  const CRT_MODES = ['arcade', 'soft', 'off'];
  const CRT_LABELS = { arcade: '📺 CRT: ON', soft: '📺 CRT: SUAVE', off: '📺 CRT: OFF' };
  const applyCrtMode = (mode, persist = true) => {
    crtMode = CRT_MODES.includes(mode) ? mode : 'arcade';
    document.body.classList.remove('crt-arcade', 'crt-soft', 'crt-off');
    document.body.classList.add(`crt-${crtMode}`);
    if (btnCrt) {
      btnCrt.textContent = CRT_LABELS[crtMode];
      btnCrt.classList.toggle('active-toggle', crtMode !== 'off');
      btnCrt.setAttribute('aria-label', `Filtro ${CRT_LABELS[crtMode]}`);
    }
    if (persist) {
      try { localStorage.setItem('kof_crt_mode', crtMode); } catch (_) {}
    }
  };
  applyCrtMode(crtMode, false);
  if (btnCrt) {
    btnCrt.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      const next = CRT_MODES[(CRT_MODES.indexOf(crtMode) + 1) % CRT_MODES.length];
      applyCrtMode(next, true);
    });
  }

  if (btnResizeDown) {
    btnResizeDown.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      applyAppScale(appScalePct - 5);
    });
  }
  if (btnResizeUp) {
    btnResizeUp.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      applyAppScale(appScalePct + 5);
    });
  }
  if (resizeSlider) {
    resizeSlider.addEventListener('input', () => applyAppScale(resizeSlider.value));
    resizeSlider.addEventListener('change', () => applyAppScale(resizeSlider.value));
  }
  if (btnResizeReset) {
    btnResizeReset.addEventListener('click', () => {
      audio.init(); audio.menuSelect();
      applyAppScale(100);
    });
  }

  if (btnSettings && settingsDialog) {
    btnSettings.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      if (typeof settingsDialog.showModal === 'function') settingsDialog.showModal();
    });
    if (btnCloseSettings) {
      btnCloseSettings.addEventListener('click', () => {
        audio.init(); audio.menuMove();
        settingsDialog.close();
      });
    }
    settingsDialog.addEventListener('click', (e) => {
      if (e.target === settingsDialog) settingsDialog.close();
    });
  }

  if (btnFullscreen) {
    const syncFsLabel = () => {
      const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      btnFullscreen.textContent = isFs ? '🗗 Sair da Tela Cheia' : '⛶ Tela Cheia';
      btnFullscreen.title = isFs ? 'Sair da tela cheia' : 'Tela cheia';
    };
    btnFullscreen.addEventListener('click', () => {
      audio.init();
      const root = document.documentElement;
      const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      if (!isFs) {
        const req = root.requestFullscreen || root.webkitRequestFullscreen;
        if (req) Promise.resolve(req.call(root)).catch(() => {});
      } else {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) Promise.resolve(exit.call(document)).catch(() => {});
      }
    });
    document.addEventListener('fullscreenchange', syncFsLabel);
    document.addEventListener('webkitfullscreenchange', syncFsLabel);
  }

  // Story comic click to advance
  if (storyStage) {
    storyStage.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      advanceStoryPage();
    });
  }

  // Tower action buttons
  if (btnTowerFight) {
    btnTowerFight.addEventListener('click', () => {
      audio.init(); audio.menuSelect();
      launchCurrentArcadeMatch();
    });
  }
  if (btnTowerBack) {
    btnTowerBack.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      showScreen('select');
      updateSelectUI();
    });
  }

  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      state.mode = btn.dataset.mode;
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      updateSelectUI();
    });
  });

  document.querySelectorAll('[data-online-fmt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      state.onlineFormat = btn.dataset.onlineFmt;
      document.querySelectorAll('[data-online-fmt]').forEach((b) => b.classList.toggle('active', b === btn));
      syncOnlineLobby();
      updateSelectUI();
    });
  });

  btnCreateRoom.addEventListener('click', () => {
    audio.init(); audio.menuSelect();
    net.createRoom();
    updateSelectUI();
  });

  btnJoinRoom.addEventListener('click', () => {
    audio.init(); audio.menuSelect();
    net.joinRoom(inputRoomCode.value);
    updateSelectUI();
  });

  inputRoomCode.addEventListener('keydown', (e) => {
    if (e.code === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      btnJoinRoom.click();
    }
  });

  btnCopyLink.addEventListener('click', () => {
    if (!net || !net.roomCode) return;
    const url = `${location.origin}${location.pathname}?room=${net.roomCode}`;
    navigator.clipboard?.writeText(url).then(() => {
      btnCopyLink.textContent = 'Link Copiado!';
      setTimeout(() => { btnCopyLink.textContent = 'Copiar Link'; }, 1800);
    }).catch(() => {
      setOnlineStatus(`Envie este link: ${url}`, 'wait');
    });
  });

  btnLeaveRoom.addEventListener('click', () => {
    audio.init(); audio.menuMove();
    net.disconnect();
    setOnlineStatus('Desconectado. Crie ou entre em uma sala.', '');
    updateSelectUI();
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
      const rawStage = btn.dataset.stage;
      state.stageIndex = (rawStage === 'random' || rawStage === 'auto') ? rawStage : Number(rawStage);
      document.querySelectorAll('[data-stage]').forEach((b) => b.classList.toggle('active', b === btn));
      syncOnlineLobby();
    });
  });

  targetP1Btn.addEventListener('click', () => { audio.init(); audio.menuMove(); state.pickTarget = 1; updateSelectUI(); });
  targetP2Btn.addEventListener('click', () => { audio.init(); audio.menuMove(); state.pickTarget = 2; updateSelectUI(); });

  btnFight.addEventListener('click', startFight);
  btnNextArcade.addEventListener('click', () => {
    audio.init(); audio.menuSelect();
    if (state.arcadeStep + 1 < state.arcadeLadder.length) {
      if (engine) engine.stop();
      state.arcadeStep += 1;
      showArcadeTower();
    }
  });
  btnRematch.addEventListener('click', () => {
    if (state.mode === 'arcade') {
      if (engine) engine.stop();
      startFight();
    } else {
      startFight();
    }
  });
  btnBack.addEventListener('click', () => returnToSelect(true));
  btnSelectAgain.addEventListener('click', () => returnToSelect(true));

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

  const syncBrutalBtn = () => setStoneToggleUI(btnBrutal, {
    ariaLabel: state.brutalEnabled ? 'Brutal: ON' : 'Brutal: OFF',
    pillText: state.brutalEnabled ? '' : 'OFF',
    isOff: !state.brutalEnabled,
  });
  try {
    const savedBrutal = localStorage.getItem('kof_brutal');
    if (savedBrutal === '0' || savedBrutal === '1') {
      state.brutalEnabled = savedBrutal === '1';
      if (engine) engine.brutalEnabled = state.brutalEnabled;
    }
  } catch (_) {}
  syncBrutalBtn();

  btnBrutal.addEventListener('click', () => {
    audio.init(); audio.menuMove();
    state.brutalEnabled = !state.brutalEnabled;
    if (engine) engine.brutalEnabled = state.brutalEnabled;
    syncBrutalBtn();
    try { localStorage.setItem('kof_brutal', state.brutalEnabled ? '1' : '0'); } catch (_) {}
    syncOnlineLobby();
  });

  const syncBgmBtn = () => setStoneToggleUI(btnBgm, {
    ariaLabel: bgm.enabled ? 'Música: ON' : 'Música: OFF',
    pillText: bgm.enabled ? '' : 'OFF',
    isOff: !bgm.enabled,
  });
  try {
    const savedBgm = localStorage.getItem('kof_bgm');
    if (savedBgm === '0') {
      bgm.enabled = false;
    }
  } catch (_) {}
  syncBgmBtn();

  btnBgm.addEventListener('click', () => {
    audio.init();
    const on = bgm.toggle();
    syncBgmBtn();
    try { localStorage.setItem('kof_bgm', on ? '1' : '0'); } catch (_) {}
  });

  const syncMuteBtn = () => setStoneToggleUI(btnMute, {
    ariaLabel: audio.muted ? 'Som: OFF' : 'Som: ON',
    pillText: audio.muted ? 'OFF' : '',
    isOff: audio.muted,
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
    const savedMuted = localStorage.getItem('kof_muted');
    if (savedMuted === '1' && !audio.muted) {
      audio.toggleMute();
      bgm.syncMute();
    }
    const savedVol = localStorage.getItem('kof_volume');
    const parsed = (savedVol !== null && savedVol !== '') ? Number(savedVol) : NaN;
    applyVolumeUI(Number.isFinite(parsed) ? parsed : 60);
  } catch (_) {
    applyVolumeUI(60);
  }
  syncMuteBtn();

  if (volSlider) {
    const onVolumeChange = () => {
      audio.init();
      const val = Number(volSlider.value);
      if (val > 0 && audio.muted) {
        audio.toggleMute();
        bgm.syncMute();
        syncMuteBtn();
        try { localStorage.setItem('kof_muted', '0'); } catch (_) {}
      }
      applyVolumeUI(val);
      try { localStorage.setItem('kof_volume', String(val)); } catch (_) {}
    };
    volSlider.addEventListener('input', onVolumeChange);
    volSlider.addEventListener('change', onVolumeChange);
  }

  btnMute.addEventListener('click', () => {
    audio.init();
    const muted = audio.toggleMute();
    bgm.syncMute();
    syncMuteBtn();
    try { localStorage.setItem('kof_muted', muted ? '1' : '0'); } catch (_) {}
    if (volIcon) volIcon.textContent = (muted || audio.volume === 0) ? '🔇' : (audio.volume < 0.45 ? '🔉' : '🔊');
  });

  btnMoves.addEventListener('click', () => {
    if (typeof movesDialog.showModal === 'function') movesDialog.showModal();
  });
  btnCloseMoves.addEventListener('click', () => movesDialog.close());

  if (introScreen) {
    introScreen.addEventListener('pointerdown', (e) => {
      if (state.screen !== 'intro') return;
      e.preventDefault();
      dismissIntro();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (movesDialog.open || (settingsDialog && settingsDialog.open)) return;

    // Classic Arcade Title / Intro Screen: press ANY key to enter the game!
    if (state.screen === 'intro') {
      if (!e.repeat && !['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(e.code)) {
        e.preventDefault();
        dismissIntro();
      }
      return;
    }

    // Story Comic Intro: hold Space 1s to skip all, or press any other key to advance!
    if (state.screen === 'story') {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!storySkipHolding && !e.repeat) {
          storySpaceJustSkipped = false;
          storySkipHolding = true;
          storySkipStartTs = performance.now();
          storySkipRaf = requestAnimationFrame(tickStorySkip);
        }
        return;
      }
      if (!e.repeat && !['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(e.code)) {
        e.preventDefault();
        advanceStoryPage();
      }
      return;
    }

    const activeTag = document.activeElement?.tagName;
    const inTextInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
    if (inTextInput) return;

    if (state.screen === 'tower' && e.code === 'Enter') {
      e.preventDefault();
      audio.init(); audio.menuSelect();
      launchCurrentArcadeMatch();
      return;
    }

    if (state.screen === 'select' && document.activeElement !== inputRoomCode) {
      if (e.code === 'Enter') {
        e.preventDefault();
        startFight();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (state.screen === 'story' && e.code === 'Space') {
      const heldSec = storySkipHolding ? (performance.now() - storySkipStartTs) / 1000 : 0;
      resetStorySkipBar();
      // Quick tap of Space (< 0.30s) still advances to the next comic panel!
      if (!storySpaceJustSkipped && heldSec > 0 && heldSec < 0.30) {
        advanceStoryPage();
      }
      storySpaceJustSkipped = false;
    }
  });
}

function showProgressionToast({ kind = 'achievement', icon = '🏆', title = '', desc = '' }) {
  const stack = document.getElementById('achievement-toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `ach-toast ${kind}`;
  el.innerHTML = `
    <span class="ach-toast-icon">${icon}</span>
    <div class="ach-toast-copy">
      <strong>${title}</strong>
      <small>${desc}</small>
    </div>
  `;
  stack.appendChild(el);
  if (kind !== 'hint') {
    try { audio.init(); audio.win?.(); } catch { /* ignore */ }
  }
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 350);
  }, kind === 'hint' ? 2800 : 4400);
}

function renderAchievementsModal() {
  const grid = document.getElementById('achievements-grid');
  const summary = document.getElementById('achievements-summary');
  const btnTop = document.getElementById('btn-achievements');
  const stats = getAchievementStats();
  if (summary) summary.textContent = `${stats.done} / ${stats.total} conquistas desbloqueadas`;
  if (btnTop) btnTop.textContent = `🏆 Conquistas (${stats.done}/${stats.total})`;
  if (!grid) return;

  grid.innerHTML = ACHIEVEMENTS.map((a) => {
    const done = isAchievementUnlocked(a.id);
    const masked = a.secret && !done;
    return `
      <div class="ach-card ${done ? 'done' : 'locked'} ${a.secret ? 'secret' : ''}">
        <div class="ach-icon">${masked ? '🔒' : a.icon}</div>
        <div class="ach-body">
          <div class="ach-title-row">
            <strong>${masked ? '??? · Conquista Secreta' : a.title}</strong>
            <span class="ach-pill ${done ? 'done' : ''}">${done ? '✓ FEITA' : (a.secret ? 'SECRETA' : 'BLOQ.')}</span>
          </div>
          <p>${masked ? 'Descubra jogando para revelar este segredo!' : a.desc}</p>
        </div>
      </div>
    `;
  }).join('');
}

function initProgressionUI() {
  onProgressionToast((payload) => {
    showProgressionToast(payload);
    renderAchievementsModal();
  });

  const btnAch = document.getElementById('btn-achievements');
  const achDialog = document.getElementById('achievements-dialog');
  const btnCloseAch = document.getElementById('btn-close-achievements');
  if (btnAch && achDialog) {
    btnAch.addEventListener('click', () => {
      audio.init(); audio.menuSelect();
      renderAchievementsModal();
      achDialog.showModal();
    });
  }
  if (btnCloseAch && achDialog) {
    btnCloseAch.addEventListener('click', () => { audio.menuMove(); achDialog.close(); });
  }

  const btnCode = document.getElementById('btn-unlock-code');
  const codeDialog = document.getElementById('unlock-code-dialog');
  const btnCloseCode = document.getElementById('btn-close-unlock-code');
  const inputCode = document.getElementById('input-unlock-code');
  const btnSubmitCode = document.getElementById('btn-submit-unlock-code');
  const statusEl = document.getElementById('unlock-code-status');
  const adminRow = document.getElementById('unlock-code-admin-row');
  const btnUnlockAllAch = document.getElementById('btn-unlock-all-ach');
  const btnRelock = document.getElementById('btn-relock-progress');

  const refreshCodeUI = () => {
    const active = isCheatAllActive();
    if (adminRow) adminRow.classList.toggle('hidden', !active);
    if (btnCode) btnCode.textContent = active ? '🔓 Tudo Liberado' : '🔑 Código';
    if (statusEl && active && !statusEl.textContent) {
      statusEl.textContent = '✅ Modo Desbloqueio Total ativo! Todos os lutadores estão liberados.';
      statusEl.className = 'unlock-code-status ok';
    }
  };

  if (btnCode && codeDialog) {
    btnCode.addEventListener('click', () => {
      audio.init(); audio.menuSelect();
      if (inputCode) inputCode.value = '';
      if (statusEl) { statusEl.textContent = ''; statusEl.className = 'unlock-code-status'; }
      refreshCodeUI();
      codeDialog.showModal();
      setTimeout(() => inputCode?.focus(), 60);
    });
  }
  if (btnCloseCode && codeDialog) {
    btnCloseCode.addEventListener('click', () => { audio.menuMove(); codeDialog.close(); });
  }

  const handleCodeSubmit = () => {
    audio.init();
    const ok = trySecretUnlockCode(inputCode?.value || '');
    if (ok) {
      audio.win?.();
      if (statusEl) {
        statusEl.textContent = '✅ Código aceito! Todos os 4 lutadores secretos foram desbloqueados!';
        statusEl.className = 'unlock-code-status ok';
      }
      refreshCodeUI();
      updateSelectUI();
      renderAchievementsModal();
    } else {
      audio.block?.();
      if (statusEl) {
        statusEl.textContent = '❌ Código inválido.';
        statusEl.className = 'unlock-code-status err';
      }
    }
  };

  if (btnSubmitCode) btnSubmitCode.addEventListener('click', handleCodeSubmit);
  if (inputCode) {
    inputCode.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleCodeSubmit();
      }
    });
  }
  if (btnUnlockAllAch) {
    btnUnlockAllAch.addEventListener('click', () => {
      audio.init(); audio.win?.();
      unlockAllAchievementsForTest();
      renderAchievementsModal();
      if (statusEl) {
        statusEl.textContent = '🏆 Todas as conquistas foram liberadas para visualização!';
        statusEl.className = 'unlock-code-status ok';
      }
    });
  }
  if (btnRelock) {
    btnRelock.addEventListener('click', () => {
      audio.init(); audio.menuMove();
      disableSecretUnlockMode();
      refreshCodeUI();
      updateSelectUI();
      if (statusEl) {
        statusEl.textContent = '🔒 Modo normal restaurado (progresso da torre mantido).';
        statusEl.className = 'unlock-code-status';
      }
    });
  }

  refreshCodeUI();
  renderAchievementsModal();
}

async function boot() {
  hydrateEmbeddedUiAssets();
  initPWA({
    installBtnEl: document.getElementById('btn-install'),
    iosDialogEl: document.getElementById('ios-install-dialog'),
    iosCloseBtnEl: document.getElementById('btn-close-ios-install'),
    onInteract: () => { audio.init(); audio.menuSelect(); },
  });
  initOnlineClient();
  bindUI();
  initProgressionUI();
  buildMovesDialog();
  try {
    await loadAllAssets();
    updateSelectUI();
    // Auto-join room if opened via shared ?room=XXXX link!
    const roomParam = new URLSearchParams(location.search).get('room');
    if (roomParam) {
      state.mode = 'online';
      document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'online'));
      inputRoomCode.value = roomParam.toUpperCase();
      showScreen('select');
      updateSelectUI();
      setTimeout(() => net.joinRoom(roomParam), 350);
    } else {
      startIntroSequence();
    }
  } catch (err) {
    console.error('Erro ao carregar sprites:', err);
    p1Preview.innerHTML = `<div style="color:#f87171;padding:12px">Erro ao carregar sprites. Execute via servidor local ou abra a versão standalone.</div>`;
  }
}

boot();
