// Archetype-Based Fighting Game CPU AI
// Features:
// 1. Per-character decision weights & fighting styles (aggressive rushdown, cautious zoner, reckless bruiser, etc.)
// 2. Human-like reaction windows (10 to 22 frames by skill) + guard/mixup/anti-air error chances
// 3. Limited pattern reading with attention decay & adaptation lag (rewards changing rhythm!)
// 4. Situational signature moves, whiff punishes, hit-confirm combos with human drop rates, and Risk Cancel

const ARCHETYPE_PROFILES = {
  // Pano de Pia — Light · Rushdown Agressivo (avança, pressiona no canto, combos rápidos)
  stinky: {
    id: 'rushdown',
    label: 'Agressivo / Rushdown',
    aggroBias: 1.24,
    retreatBias: 0.65,
    zoneBias: 0.72,
    riskBias: 1.08,
    cornerPressBias: 1.35,
    jumpBias: 1.22,
    preferredRange: 96,
    signatureClose: ['light', 'kick', 'special2', 'heavy'],
    signatureMid: ['special1', 'heavy', 'kick'],
  },
  // O Domador de Ratos — Light · Zoner Cauteloso (recua, controla espaço com rato, pune whiffs)
  ratmaster: {
    id: 'zoner',
    label: 'Cauteloso / Zoner',
    aggroBias: 0.80,
    retreatBias: 1.38,
    zoneBias: 1.45,
    riskBias: 0.75,
    cornerPressBias: 0.85,
    jumpBias: 0.82,
    preferredRange: 235,
    signatureClose: ['light', 'special2', 'kick'],
    signatureMid: ['special1', 'heavy', 'kick'],
  },
  // Refluxo-Man — Light · Footsie / Caçador de Whiffs (média distância, pescoçada punitiva, baixos)
  longneck: {
    id: 'footsie',
    label: 'Footsie / Pune Whiff',
    aggroBias: 0.96,
    retreatBias: 1.15,
    zoneBias: 1.28,
    riskBias: 0.88,
    cornerPressBias: 1.00,
    jumpBias: 0.90,
    preferredRange: 205,
    signatureClose: ['kick', 'light', 'special2'],
    signatureMid: ['special1', 'kick', 'heavy'],
  },
  // Super Autista — Medium · Tático / Anti-Air Confiável (equilibrado, controla pulos e espaço)
  superautista: {
    id: 'tactical',
    label: 'Equilibrado / Anti-Air',
    aggroBias: 1.02,
    retreatBias: 1.02,
    zoneBias: 1.10,
    riskBias: 0.85,
    cornerPressBias: 1.05,
    jumpBias: 0.95,
    preferredRange: 150,
    signatureClose: ['light', 'heavy', 'special2', 'kick'],
    signatureMid: ['special1', 'heavy', 'kick'],
  },
  // 3 Pernas — Medium · Chutador / Alcance da terceira perna (mantém média distância e chuta)
  trespernas: {
    id: 'kicker',
    label: 'Chutador / Alcance',
    aggroBias: 1.05,
    retreatBias: 1.0,
    zoneBias: 1.15,
    riskBias: 0.95,
    cornerPressBias: 1.05,
    jumpBias: 0.95,
    preferredRange: 150,
    signatureClose: ['kick', 'light', 'special2'],
    signatureMid: ['kick', 'special1', 'heavy'],
  },
  // O Motohacker — Medium · Mobilidade / Híbrido (alterna pizza de longe com grau e zerinho de perto)
  motohacker: {
    id: 'mobile',
    label: 'Agressivo / Mobilidade',
    aggroBias: 1.12,
    retreatBias: 0.92,
    zoneBias: 1.10,
    riskBias: 1.05,
    cornerPressBias: 1.15,
    jumpBias: 1.08,
    preferredRange: 145,
    signatureClose: ['kick', 'heavy', 'light', 'special2'],
    signatureMid: ['special1', 'heavy', 'kick'],
  },
  // Carl Bighouse — Medium · Imprudente / Pressão de Média Distância (arrisca golpes fortes na abertura)
  kadu: {
    id: 'reckless',
    label: 'Imprudente / Pressão',
    aggroBias: 1.20,
    retreatBias: 0.78,
    zoneBias: 0.95,
    riskBias: 1.35,
    cornerPressBias: 1.20,
    jumpBias: 1.12,
    preferredRange: 128,
    signatureClose: ['heavy', 'kick', 'light', 'special2'],
    signatureMid: ['special1', 'heavy', 'special2'],
  },
  // Kazan-Sama — Heavy · Tanque Imprudente com Armor (avança com armor, pune pesado no canto)
  kazan: {
    id: 'tank',
    label: 'Tanque / Armor Brutal',
    aggroBias: 1.14,
    retreatBias: 0.62,
    zoneBias: 0.65,
    riskBias: 1.28,
    cornerPressBias: 1.32,
    jumpBias: 0.72,
    preferredRange: 118,
    signatureClose: ['heavy', 'kick', 'special2', 'light'],
    signatureMid: ['special1', 'heavy', 'special2'],
  },
  // O Tricolor-Judaico — Heavy · Zoner Pesado (controla com basquete e pune com enterrada/armor)
  jobson: {
    id: 'heavy_zoner',
    label: 'Zoner Pesado / Controle',
    aggroBias: 0.90,
    retreatBias: 1.20,
    zoneBias: 1.40,
    riskBias: 0.95,
    cornerPressBias: 1.00,
    jumpBias: 0.76,
    preferredRange: 215,
    signatureClose: ['heavy', 'special2', 'light', 'kick'],
    signatureMid: ['special1', 'heavy', 'kick'],
  },
  // Anão Bombado — Heavy · Tanque de Academia (avança com armor, Leg Press anti-aéreo, seringa)
  anaobombado: {
    id: 'tank',
    label: 'Tanque / Academia',
    aggroBias: 1.18,
    retreatBias: 0.60,
    zoneBias: 0.72,
    riskBias: 1.24,
    cornerPressBias: 1.30,
    jumpBias: 0.78,
    preferredRange: 118,
    signatureClose: ['heavy', 'kick', 'light', 'special2'],
    signatureMid: ['special1', 'special2', 'heavy'],
  },
  // Bruxo Illuminatti — Light · Zoner / Mago Sombrio (mantém distância com bolas de fogo e cabra flamejante)
  bruxo: {
    id: 'zoner',
    label: 'Zoner / Mago Sombrio',
    aggroBias: 0.78,
    retreatBias: 1.38,
    zoneBias: 1.55,
    riskBias: 0.92,
    cornerPressBias: 0.90,
    jumpBias: 0.88,
    preferredRange: 290,
    signatureClose: ['kick', 'heavy', 'special2'],
    signatureMid: ['special1', 'light', 'special2'],
  },
  // Demônio (Fase 2 Boss) — Heavy · Brutamontes Físico (pressão total, garras, armor e uppercut)
  demonio: {
    id: 'bruiser',
    label: 'Chefão / Besta Física',
    aggroBias: 1.38,
    retreatBias: 0.48,
    zoneBias: 0.40,
    riskBias: 1.30,
    cornerPressBias: 1.40,
    jumpBias: 0.82,
    preferredRange: 112,
    signatureClose: ['heavy', 'kick', 'light', 'special2'],
    signatureMid: ['special1', 'special2', 'heavy'],
  },
};

export function getAIArchetypeProfile(charId, weightClass = 'medium') {
  if (ARCHETYPE_PROFILES[charId]) return ARCHETYPE_PROFILES[charId];
  if (weightClass === 'light') return ARCHETYPE_PROFILES.stinky;
  if (weightClass === 'heavy') return ARCHETYPE_PROFILES.kazan;
  return ARCHETYPE_PROFILES.superautista;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

export class FighterAI {
  constructor(difficulty = 'normal', skillOverride = null) {
    this.difficulty = difficulty;
    // Unified skill in [0.15 .. 1.0]: used in 1v1, 3v3, and Arcade Tower progression
    const baseByDiff = { easy: 0.34, normal: 0.72, snk: 0.94 };
    this.skill = skillOverride !== null && skillOverride !== undefined
      ? clamp(skillOverride, 0.15, 1.0)
      : (baseByDiff[difficulty] ?? 0.72);

    this.decisionTimer = 0.08;
    this.currentAction = null;
    this.actionHold = 0;

    // Reaction window tracking (prevents 1-frame robot reactions)
    this._oppAttackAge = 0;
    this._oppAirAge = 0;
    this._reactedAttackId = null;
    this._reactedAir = false;
    this._teleportPlan = null; // { move, mode: 'block' | 'jump', triggered: false }
    this._comboStepDone = false;
    this._lastAttackRef = null;
    this._riskCancelCooldown = 0;

    // Limited pattern reader with attention decay & adaptation lag
    this._habit = {
      jumps: 0,
      projectiles: 0,
      closeMash: 0,
      lows: 0,
      lastMoveKey: null,
      sameMoveStreak: 0,
    };
    this._activeFocus = null; // 'anti_air' | 'anti_zone' | 'anti_rush' | 'anti_low' | null
    this._focusTimer = 0;
    this._adaptCooldown = 0;
    this._prevOppGrounded = true;
    this._prevOppMove = null;
  }

  _getParams(profile) {
    const s = this.skill;
    // Reaction time: 18 frames (~0.30s) at low skill -> 7 frames (~0.116s) at Boss/SNK
    const reactSec = lerp(18 / 60, 7 / 60, s);
    return {
      reactSec,
      decisionInterval: lerp(0.24, 0.085, s),
      // Sharper defense, anti-air, and punish rates so default AI feels smart & engaging
      blockChance: lerp(0.32, 0.86, s),
      mixupReadChance: lerp(0.38, 0.86, s),
      antiAirChance: clamp(lerp(0.28, 0.88, s) * (profile.id === 'tactical' ? 1.16 : 1.0), 0.16, 0.92),
      whiffPunishChance: clamp(lerp(0.26, 0.90, s) * (profile.id === 'footsie' || profile.id === 'zoner' ? 1.14 : 1.0), 0.14, 0.94),
      comboConfirmChance: lerp(0.30, 0.90, s),
      comboDropChance: lerp(0.46, 0.08, s),
      riskCancelChance: s >= 0.40 ? lerp(0.14, 0.56, (s - 0.40) / 0.60) : 0,
      aggro: clamp(lerp(0.46, 0.84, s) * profile.aggroBias, 0.28, 0.94),
      superChance: lerp(0.28, 0.86, s),
      subChance: lerp(0.16, 0.56, s),
      throwChance: lerp(0.10, 0.30, s),
      // Attention limit: adapts faster when player repeats a habit
      adaptDelay: lerp(3.2, 1.5, s),
    };
  }

  _updatePatternMemory(dt, self, opp, dist, params) {
    // Decay habit counters over time (limited short-term memory)
    const decay = Math.pow(0.76, dt);
    this._habit.jumps *= decay;
    this._habit.projectiles *= decay;
    this._habit.closeMash *= decay;
    this._habit.lows *= decay;

    if (this._adaptCooldown > 0) this._adaptCooldown -= dt;
    if (this._focusTimer > 0) {
      this._focusTimer -= dt;
      if (this._focusTimer <= 0) this._activeFocus = null;
    }

    // Detect fresh opponent jump
    if (this._prevOppGrounded && !opp.grounded) {
      this._habit.jumps += 1.0;
    }
    this._prevOppGrounded = opp.grounded;

    // Detect fresh opponent attack
    const curMove = opp.state === 'attack' ? opp.currentMoveKey : null;
    if (curMove && curMove !== this._prevOppMove) {
      if (curMove === this._habit.lastMoveKey) {
        this._habit.sameMoveStreak = Math.min(5, this._habit.sameMoveStreak + 1);
      } else {
        this._habit.lastMoveKey = curMove;
        this._habit.sameMoveStreak = 1;
      }
      if (opp.currentMove?.projectile) {
        this._habit.projectiles += 1.1;
      }
      if (dist < 135 && (curMove === 'light' || curMove === 'kick' || curMove === 'heavy')) {
        this._habit.closeMash += 1.0;
      }
      if (opp.currentMove?.type === 'low') {
        this._habit.lows += 1.1;
      }
    }
    this._prevOppMove = curMove;

    // Switch attention focus only when adaptation cooldown has elapsed (creates readable CPU rhythm!)
    if (this._adaptCooldown <= 0) {
      let desired = null;
      if (this._habit.jumps >= 2.2) desired = 'anti_air';
      else if (this._habit.projectiles >= 2.2) desired = 'anti_zone';
      else if (this._habit.lows >= 2.0) desired = 'anti_low';
      else if (this._habit.closeMash >= 2.6) desired = 'anti_rush';

      if (desired && desired !== this._activeFocus) {
        this._activeFocus = desired;
        this._focusTimer = 5.5;
        this._adaptCooldown = params.adaptDelay;
      }
    }
  }

  getInput(dt, self, opp) {
    const input = {
      left: false, right: false, up: false, down: false,
      light: false, heavy: false, kick: false,
      special1: false, special2: false, super: false,
      throw: false, sub: false, maxMode: false,
    };

    const profile = getAIArchetypeProfile(self.config.id, self.config.weightClass);
    const p = this._getParams(profile);
    const dist = Math.abs(opp.x - self.x);
    const dirToOpp = opp.x >= self.x ? 1 : -1;
    const oppCornered = opp.x < 175 || opp.x > 1105;

    if (this._riskCancelCooldown > 0) this._riskCancelCooldown -= dt;
    this._updatePatternMemory(dt, self, opp, dist, p);

    // Track opponent attack / jump elapsed time for realistic reaction windows
    if (opp.state === 'attack' && opp.currentMove) {
      this._oppAttackAge += dt;
    } else {
      this._oppAttackAge = 0;
      this._reactedAttackId = null;
    }

    if (!opp.grounded) {
      this._oppAirAge += dt;
    } else {
      this._oppAirAge = 0;
      this._reactedAir = false;
    }

    // Track own attack to manage hit-confirm / combo drop / Risk Cancel
    if (self.state === 'attack' && self.currentMove) {
      if (self.currentMove !== this._lastAttackRef) {
        this._lastAttackRef = self.currentMove;
        this._comboStepDone = false;
      }

      const m = self.currentMove;
      const inRecovery = self.stateTimer > m.startup + m.active;

      // 1) Hit-confirm simple combos on clean hit (with human drop chance!)
      if (!this._comboStepDone && self.moveHasHit && self.grounded && opp.state === 'hit') {
        this._comboStepDone = true;
        if (Math.random() < p.comboConfirmChance && Math.random() >= p.comboDropChance) {
          if (m.type === 'special' && self.maxModeTimer > 0 && self.power >= 100 && Math.random() < p.superChance) {
            input.super = true;
            return input;
          }
          if (m.type === 'mid' || m.type === 'low') {
            if (self.config.weightClass === 'light' && self.currentMoveKey === 'light' && Math.random() < 0.55) {
              input.kick = true;
              return input;
            }
            if (self.power >= 100 && Math.random() < p.superChance * 0.45) {
              input.super = true;
              return input;
            }
            if (dist < 130 && Math.random() < 0.58) {
              input.special2 = true;
              return input;
            }
            input.special1 = true;
            return input;
          }
        }
      }

      // 2) Risk Cancel (spend 50 power) if an unsafe special was blocked or whiffed!
      if (inRecovery && this._riskCancelCooldown <= 0 && self.power >= 50 && self.grounded
          && (m.type === 'special' || self.currentMoveKey === 'heavy')
          && (opp.state === 'block' || (!self.moveHasHit && dist < 175))) {
        this._riskCancelCooldown = 2.4;
        if (Math.random() < p.riskCancelChance * (opp.state === 'block' ? 1.15 : 0.85)) {
          input.maxMode = true;
          // Aggressive archetypes dash-cancel forward; cautious ones reset safely
          if (profile.aggroBias >= 1.05 && opp.state === 'block') {
            if (dirToOpp === 1) input.right = true; else input.left = true;
          }
          return input;
        }
      }
    } else {
      this._lastAttackRef = null;
      this._comboStepDone = false;
    }

    // Tactical Substitution Escape when caught in a multi-hit combo
    if (self.subCharges >= 1 && self.subCooldown <= 0 && self.freezeTimer <= 0
        && self.state === 'hit' && opp.comboCount >= 2) {
      this.decisionTimer -= dt;
      if (this.decisionTimer <= 0) {
        this.decisionTimer = p.reactSec * 1.15;
        if (Math.random() < p.subChance) {
          input.sub = true;
          this.actionHold = 0;
          return input;
        }
      }
    }

    // Smart reaction to teleport-behind Supers (e.g. O Motohacker's HACKEAMENTO FATAL).
    // Splits between timed jump-evade (leaping over the rush) and live-facing guard (flipping cleanly after teleport).
    const oppMove = opp.state === 'attack' ? opp.currentMove : null;
    if (oppMove && oppMove.teleportBehindDash && dist < 960) {
      if (!this._teleportPlan || this._teleportPlan.move !== oppMove) {
        const reactChance = clamp(lerp(0.45, 0.96, this.skill), 0.40, 0.96);
        const willReact = Math.random() < reactChance;
        // 48% evade jump (dodge completely!) / 52% live auto-flip block
        const mode = willReact ? (Math.random() < 0.48 && self.grounded ? 'jump' : 'block') : 'none';
        this._teleportPlan = { move: oppMove, mode, triggered: false };
      }

      const plan = this._teleportPlan;
      if (plan.mode === 'jump' && self.grounded && this._oppAttackAge >= Math.min(p.reactSec, 0.12)) {
        const tpTime = oppMove.startup ?? 0.50;
        if (opp.stateTimer >= tpTime - 0.22 && opp.stateTimer < tpTime + 0.18) {
          // Jump straight up/back to completely clear the electric punch rush!
          this.currentAction = 'evade_jump';
          this.actionHold = 0.26;
          input.up = true;
          if (dirToOpp === 1) input.left = true; else input.right = true;
          plan.triggered = true;
          return input;
        }
        // Hold guard while waiting for the jump window so we never walk into the pre-teleport glide
        if (dirToOpp === 1) input.left = true; else input.right = true;
        return input;
      }

      if (plan.mode === 'block' && this._oppAttackAge >= Math.min(p.reactSec * 0.85, 0.10)) {
        this.currentAction = 'teleport_block';
        this.actionHold = 0.28; // refreshed while teleport super is active; drops immediately when it ends!
        if (dirToOpp === 1) input.left = true; else input.right = true;
        return input;
      }
    } else if (this._teleportPlan) {
      // Super ended or was interrupted — clear plan and allow instant whiff punish!
      this._teleportPlan = null;
      if (this.currentAction === 'teleport_block') {
        this.currentAction = null;
        this.actionHold = 0;
      }
    }

    // Hold ongoing action — defensive/air holds lock cleanly, while walk/retreat can be interrupted by reactions!
    const isLockedHold = (
      this.currentAction === 'block' ||
      this.currentAction === 'crouch_block' ||
      this.currentAction === 'teleport_block' ||
      this.currentAction === 'jump_approach' ||
      this.currentAction === 'evade_jump'
    );
    if (this.actionHold > 0) {
      this.actionHold -= dt;
      if (this.currentAction === 'approach') {
        if (dirToOpp === 1) input.right = true; else input.left = true;
      } else if (this.currentAction === 'jump_approach') {
        input.up = true;
        if (dirToOpp === 1) input.right = true; else input.left = true;
      } else if (this.currentAction === 'evade_jump') {
        input.up = true;
        if (dirToOpp === 1) input.left = true; else input.right = true;
      } else if (this.currentAction === 'retreat' || this.currentAction === 'block' || this.currentAction === 'teleport_block') {
        if (dirToOpp === 1) input.left = true; else input.right = true;
      } else if (this.currentAction === 'crouch_block') {
        input.down = true;
        if (dirToOpp === 1) input.left = true; else input.right = true;
      }
      if (isLockedHold) return input;
    }

    // Anti-air reaction (ONLY after reaction window elapses, never 1-frame!)
    if (!opp.grounded && !this._reactedAir && dist < 155 && this._oppAirAge >= p.reactSec * 0.85) {
      this._reactedAir = true;
      const focusBonus = this._activeFocus === 'anti_air' ? 0.22 : 0;
      const aaChance = clamp(p.antiAirChance + focusBonus, 0.12, 0.90);
      if (Math.random() < aaChance) {
        input.special2 = true;
        this.decisionTimer = p.decisionInterval;
        return input;
      }
    }

    // Defensive reaction to opponent's attack (ONLY after reaction window elapses!)
    const attackToken = opp.state === 'attack' ? opp.currentMove : null;
    if (attackToken && attackToken !== this._reactedAttackId && dist < 225 && this._oppAttackAge >= p.reactSec) {
      this._reactedAttackId = attackToken;
      const rushBonus = this._activeFocus === 'anti_rush' ? 0.14 : 0;
      const repeatBonus = this._habit.sameMoveStreak >= 3 ? 0.14 : 0;
      const guardChance = clamp(p.blockChance + rushBonus + repeatBonus, 0.18, 0.88);

      // Heavy armored characters sometimes challenge with armored Heavy instead of blocking!
      if (self.config.weightClass === 'heavy' && dist < 140 && Math.random() < 0.22 * profile.riskBias * this.skill) {
        input.heavy = true;
        this.decisionTimer = p.decisionInterval;
        return input;
      }

      if (Math.random() < guardChance) {
        if (!opp.grounded || attackToken.type === 'high') {
          // Overhead: can mistakenly crouch-block if mixup read fails
          this.currentAction = Math.random() < p.mixupReadChance ? 'block' : 'crouch_block';
        } else if (attackToken.type === 'low') {
          const lowBonus = this._activeFocus === 'anti_low' ? 0.18 : 0;
          this.currentAction = Math.random() < clamp(p.mixupReadChance + lowBonus, 0.2, 0.90) ? 'crouch_block' : 'block';
        } else {
          this.currentAction = Math.random() < 0.35 ? 'crouch_block' : 'block';
        }
        this.actionHold = 0.24 + Math.random() * 0.12;
        return input;
      }
    }

    // Whiff / unsafe recovery punish!
    if (opp.state === 'attack' && opp.currentMove && self.grounded) {
      const om = opp.currentMove;
      const oppInRecovery = opp.stateTimer > om.startup + om.active;
      const punishRange = self.config.id === 'longneck' ? 255 : (profile.zoneBias > 1.2 ? 230 : 165);
      if (oppInRecovery && dist < punishRange && this._oppAttackAge >= p.reactSec) {
        if (Math.random() < p.whiffPunishChance) {
          this.decisionTimer = p.decisionInterval;
          if (self.power >= 100 && dist < 210 && Math.random() < p.superChance * 0.40) {
            input.super = true;
            return input;
          }
          if (dist > 135) {
            input.special1 = true;
            return input;
          }
          input[Math.random() < 0.55 ? 'heavy' : 'kick'] = true;
          return input;
        }
      }
    }

    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) return input;
    this.decisionTimer = p.decisionInterval * (0.72 + Math.random() * 0.56);

    // Anti-zoning focus: jump over projectiles when player spams them
    if (this._activeFocus === 'anti_zone' && dist > 165 && dist < 340 && Math.random() < 0.42 * this.skill) {
      this.currentAction = 'jump_approach';
      this.actionHold = 0.18;
      input.up = true;
      if (dirToOpp === 1) input.right = true; else input.left = true;
      return input;
    }

    // Super Desperation Move when in range and power is ready
    if (self.power >= 100 && dist < 235 && Math.random() < p.superChance * 0.26 * profile.riskBias) {
      input.super = true;
      return input;
    }

    // Corner pressure multiplier for aggressive archetypes
    const cornerBoost = oppCornered ? profile.cornerPressBias : 1.0;

    // Close range combat (< 118px)
    if (dist < 118) {
      // Occasional throw when opponent is turtling/blocking
      if (opp.state === 'block' && dist < 88 && Math.random() < p.throwChance * cornerBoost) {
        input.throw = true;
        return input;
      }

      if (Math.random() < clamp(p.aggro * cornerBoost, 0.25, 0.94)) {
        const pool = profile.signatureClose;
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        input[chosen] = true;
      } else if (Math.random() < 0.55 * profile.retreatBias) {
        this.currentAction = 'retreat';
        this.actionHold = 0.22;
      } else {
        this.currentAction = 'block';
        this.actionHold = 0.18;
      }
      return input;
    }

    // Mid range (118 - 265px)
    if (dist < 265) {
      const r = Math.random();
      const midSpecialRate = clamp(0.30 * p.aggro * profile.zoneBias, 0.10, 0.58);
      const jumpRate = clamp(0.18 * p.aggro * profile.jumpBias, 0.05, 0.30);

      if (r < midSpecialRate) {
        const pool = profile.signatureMid;
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        input[chosen] = true;
      } else if (r < midSpecialRate + jumpRate) {
        input.up = true;
        if (dirToOpp === 1) input.right = true; else input.left = true;
        const wc = self.config.weightClass;
        const hopProb = wc === 'light' ? 0.68 : (wc === 'heavy' ? 0.28 : 0.48);
        if (Math.random() >= hopProb) {
          this.currentAction = 'jump_approach';
          this.actionHold = 0.15;
        }
      } else if (dist > profile.preferredRange && Math.random() < 0.78 * profile.aggroBias) {
        this.currentAction = 'approach';
        this.actionHold = 0.24;
      } else if (dist < profile.preferredRange && Math.random() < 0.55 * profile.retreatBias) {
        this.currentAction = 'retreat';
        this.actionHold = 0.20;
      } else {
        this.currentAction = 'approach';
        this.actionHold = 0.22;
      }
      return input;
    }

    // Far range (>= 265px): zoners control space, rushdown/tanks close in fast
    if (Math.random() < clamp(0.32 * profile.zoneBias, 0.12, 0.62)) {
      input.special1 = true;
    } else {
      this.currentAction = 'approach';
      this.actionHold = 0.34;
    }
    return input;
  }
}
