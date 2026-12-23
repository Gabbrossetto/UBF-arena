// Progression System: Unlockable Secret Fighters, Story Boss Order, Secret Code ('Gabbro'), & Achievements

const UNLOCKS_KEY = 'ubf98_unlocks_v1';
const ACHIEVEMENTS_KEY = 'ubf98_achievements_v1';

// Exact Story Mode Tower unlock sequence (each full Tower clear unlocks the next boss!)
export const UNLOCK_ORDER = ['trespernas', 'anaobombado', 'motohacker', 'bruxo'];

export const ACHIEVEMENTS = [
  // --- NORMAIS ---
  { id: 'first_win', icon: '🥊', title: 'Primeiro Sangue', desc: 'Vença sua primeira luta em qualquer modo.', secret: false },
  { id: 'perfect_round', icon: '✨', title: 'Perfeito!', desc: 'Vença um round com 100% da barra de vida.', secret: false },
  { id: 'combo_5', icon: '🔥', title: 'Mestre dos Combos', desc: 'Acerte um combo de 5 ou mais hits seguidos.', secret: false },
  { id: 'combo_8', icon: '⚡', title: 'Espancamento Brutal', desc: 'Acerte um combo de 8 ou mais hits seguidos.', secret: false },
  { id: 'supreme_exec', icon: '👑', title: 'Rei do Jo-Ken-Pô', desc: 'Vença o duelo e execute um Golpe Supremo com sucesso.', secret: false },
  { id: 'super_finish', icon: '💥', title: 'Finalização Cinematográfica', desc: 'Finalize um round derrotando o inimigo com Super ou Supremo.', secret: false },
  { id: 'guard_crush', icon: '🧱', title: 'Quebra-Guarda', desc: 'Quebre a defesa do adversário causando um Guard Crush.', secret: false },
  { id: 'parry_clash', icon: '⚔️', title: 'Reflexo de Aço', desc: 'Execute um Dash Parry ou um Clash de golpes/projéteis.', secret: false },
  { id: 'clutch_win', icon: '🫀', title: 'Por Um Fio', desc: 'Vença um round estando com menos de 10% de vida.', secret: false },
  { id: 'tower_clear', icon: '🏰', title: 'Conquistador da Torre', desc: 'Zere a Torre do Modo História pela primeira vez.', secret: false },
  { id: 'all_unlocked', icon: '🌟', title: 'Elenco Completo', desc: 'Desbloqueie todos os 4 lutadores secretos no Modo História.', secret: false },
  { id: 'demon_slayer', icon: '😈', title: 'Caçador de Demônios', desc: 'Derrote o Bruxo Illuminatti e sua Fase 2 (Demônio) no Modo História.', secret: false },
  { id: 'tower_flawless_rounds', icon: '🛡️', title: 'Imbatível na Torre', desc: 'Zere a Torre do Modo História inteira sem perder nenhum round.', secret: false },
  { id: 'tower_no_damage', icon: '💎', title: 'Lenda Intocável', desc: 'Zere a Torre do Modo História inteira sem tomar NENHUM dano!', secret: false },

  // --- SECRETAS ---
  { id: 'secret_fake_natty', icon: '💉', title: 'FAKE NATTY!', desc: 'Presencie o colapso de anabolizante do Anão Bombado em combate.', secret: true },
  { id: 'secret_burned', icon: '🔥', title: 'Churrasco Arcano', desc: 'Deixe um oponente permanentemente queimado com o Grimório do Bruxo.', secret: true },
  { id: 'secret_tooth', icon: '🦷', title: 'Sem Dente!', desc: 'Execute a Extração Explosiva do Carl Bighouse.', secret: true },
  { id: 'secret_stinky', icon: '☢️', title: 'Pano Radioativo', desc: 'Deixe o inimigo emanando fedor com a Bomba de Pano Atômica.', secret: true },
  { id: 'secret_chess', icon: '♟️', title: 'Xeque-Mate Dimensional', desc: 'Transforme a arena no Domínio do Xeque-Mate do Super Autista.', secret: true },
  { id: 'secret_stampede', icon: '🐂', title: 'Boiada no Pátio', desc: 'Atropele o adversário com o Estouro da Boiada do Refluxo-Man.', secret: true },
  { id: 'secret_light_boss', icon: '🪶', title: 'Davi contra Golias', desc: 'Derrote o Chefão Final da Torre usando um lutador da classe Leve.', secret: true },
  { id: 'secret_gabbro', icon: '🔑', title: 'Código do Criador', desc: 'Ative o modo de desbloqueio total com o código secreto.', secret: true },
];

const ACHIEVEMENT_MAP = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

let unlockState = loadUnlocks();
let achState = loadAchievements();
let toastListeners = [];

function loadUnlocks() {
  try {
    const raw = JSON.parse(localStorage.getItem(UNLOCKS_KEY) || '{}');
    return {
      unlocked: Array.isArray(raw.unlocked) ? raw.unlocked.filter((id) => UNLOCK_ORDER.includes(id)) : [],
      cheatAll: Boolean(raw.cheatAll),
    };
  } catch {
    return { unlocked: [], cheatAll: false };
  }
}

function saveUnlocks() {
  try {
    localStorage.setItem(UNLOCKS_KEY, JSON.stringify(unlockState));
  } catch { /* ignore storage quota */ }
}

function loadAchievements() {
  try {
    const raw = JSON.parse(localStorage.getItem(ACHIEVEMENTS_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function saveAchievements() {
  try {
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(achState));
  } catch { /* ignore */ }
}

export function onProgressionToast(fn) {
  toastListeners.push(fn);
}

function emitToast(payload) {
  for (const fn of toastListeners) {
    try { fn(payload); } catch { /* ignore */ }
  }
}

export function isFighterUnlocked(id) {
  if (!UNLOCK_ORDER.includes(id)) return true;
  return unlockState.cheatAll || unlockState.unlocked.includes(id);
}

export function isCheatAllActive() {
  return unlockState.cheatAll;
}

export function getUnlockedSecretCount() {
  if (unlockState.cheatAll) return UNLOCK_ORDER.length;
  return unlockState.unlocked.length;
}

// Returns the Stage 6 Boss ID for the player's current Story Tower run:
// Follows exact order: trespernas -> anaobombado -> motohacker -> bruxo (stays bruxo once all 4 are unlocked!)
export function getNextStoryBossId() {
  if (unlockState.cheatAll) return 'bruxo';
  for (const id of UNLOCK_ORDER) {
    if (!unlockState.unlocked.includes(id)) return id;
  }
  return 'bruxo';
}

export function unlockFighterById(id, fighterName = id) {
  if (!UNLOCK_ORDER.includes(id)) return false;
  if (unlockState.unlocked.includes(id)) return false;
  unlockState.unlocked.push(id);
  saveUnlocks();
  emitToast({
    kind: 'unlock',
    icon: '🔓',
    title: `LUTADOR DESBLOQUEADO!`,
    desc: `${fighterName} agora está disponível na seleção!`,
  });
  if (UNLOCK_ORDER.every((fid) => unlockState.unlocked.includes(fid))) {
    unlockAchievement('all_unlocked');
  }
  return true;
}

export function trySecretUnlockCode(rawCode) {
  const cleaned = String(rawCode || '').trim().toLowerCase();
  if (cleaned !== 'gabbro') return false;
  unlockState.cheatAll = true;
  saveUnlocks();
  unlockAchievement('secret_gabbro');
  emitToast({
    kind: 'unlock',
    icon: '🔑',
    title: 'MODO DESBLOQUEIO TOTAL ATIVO!',
    desc: 'Todos os lutadores secretos foram liberados para testes!',
  });
  return true;
}

export function disableSecretUnlockMode() {
  unlockState.cheatAll = false;
  saveUnlocks();
}

export function unlockAchievement(id) {
  const def = ACHIEVEMENT_MAP.get(id);
  if (!def) return false;
  if (achState[id]) return false;
  achState[id] = Date.now();
  saveAchievements();
  emitToast({
    kind: 'achievement',
    icon: def.icon,
    title: def.secret ? `CONQUISTA SECRETA: ${def.title}` : `CONQUISTA: ${def.title}`,
    desc: def.desc,
  });
  return true;
}

export function isAchievementUnlocked(id) {
  return Boolean(achState[id]);
}

export function getAchievementStats() {
  const total = ACHIEVEMENTS.length;
  const done = ACHIEVEMENTS.filter((a) => Boolean(achState[a.id])).length;
  return { done, total };
}

export function unlockAllAchievementsForTest() {
  let added = 0;
  for (const a of ACHIEVEMENTS) {
    if (!achState[a.id]) {
      achState[a.id] = Date.now();
      added++;
    }
  }
  saveAchievements();
  return added;
}
