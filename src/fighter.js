// Fighter State Machine, Physics, Hitboxes & Sprite Renderer
const GRAVITY = 1850;

export class Fighter {
  constructor(slot, config, spriteData, atlasImg, startX, facing) {
    this.slot = slot; // 1 or 2
    this.config = config;
    this.spriteData = spriteData;
    this.atlasImg = atlasImg;

    this.startX = startX;
    this.startFacing = facing;
    this.wins = 0;
    this.isBoss = false;
    this.hpMult = 1.0;
    this.dmgMult = 1.0;
    this.reset(startX, facing);
  }

  get maxHp() {
    return Math.round(this.config.maxHp * (this.hpMult || 1.0));
  }

  reset(x = this.startX, facing = this.startFacing) {
    this.x = x;
    this.y = 0; // height above floor (0 = grounded, negative = in air)
    this.vx = 0;
    this.vy = 0;
    this.facing = facing; // 1 = right, -1 = left

    this.hp = this.maxHp;
    this.displayHp = this.maxHp;
    this.power = 100; // start with 1 bar so player can test Supers quickly! (max 300)
    this.maxPower = 300;
    this.sinceHitTimer = 99;

    this.state = 'idle'; // idle, walk, retreat, dash, crouch, jumpsquat, jump, attack, hit, block, ko, win
    this.anim = 'idle';
    this.animTime = 0;
    this.stateTimer = 0;
    this.jumpDir = 0;
    this.jumpHeldUp = false;
    this.isShortHop = false;
    this.jumpAirTime = 0;

    this.currentMove = null;
    this.currentMoveKey = null;
    this.moveHasHit = false;
    this.moveSpawnedProj = false;
    this.movePlayedElectric = false;
    this.movePlayedFreeze = false;
    this.moveTeleported = false;

    this.comboCount = 0;
    this.comboTimer = 0;
    this.invulnTimer = 0;
    this.flashTimer = 0;
    this.shockTimer = 0;
    this.freezeTimer = 0;
    this._netFreezeAuraProg = -1;
    this._netOverheadText = false;
    this.koWalkDir = 0;
    this.maxSubCharges = 3;
    this.subCharges = 3.0;
    this.subCooldown = 0;
    this.dashTimer = 0;
    this.special1Cooldown = 0;
    this.parryGraceTimer = 0;
    this.powerUpTimer = 0;
    this.maxModeTimer = 0;
    this.steroidBuffTimer = 0;
    this.steroidDebuffTimer = 0;
    this.fakeNattyBannerTimer = 0;
    this.burned = false;
    this.portalFistTargetX = null;
    this.guardMeter = 0;
    this.maxGuard = 100;
    this.guardCrushStun = false;
    this.juggleCount = 0;
    this.wallBounced = false;
    this.canWallBounce = false;
    this.exploded = false;
    this.afterimages = [];
    this.antiAirInvulnTimer = 0;
    this.moveArmorUsed = false;
    this.armorFlashTimer = 0;
    this.riskCancelFlashTimer = 0;
    this.riskCancelCooldown = 0;
    this.throwInvulnTimer = 0;
    this.throwCooldown = 0;
    this.recentThrowInputTimer = 0;
    this.cornerHitCount = 0;
    this.cornerHitWindow = 0;
    this.rollCooldown = 0;
    this.rollDir = 1;
    this.throwPending = null;
    this._holdingBack = false;
    this._holdingDown = false;

    // Double-tap dash tracking
    this._lastDirTap = 0;
    this._lastDirTime = 0;
    this._prevLeft = false;
    this._prevRight = false;
    this._prevButtons = {};
    this._dirHistory = [];
    this._lastDirState = '';
  }

  get grounded() {
    return this.y >= 0;
  }

  get hurtbox() {
    const standH = this.config.hurtboxH ?? 156;
    const standW = this.config.hurtboxW ?? 68;
    if (!this.grounded && this.state !== 'hit' && this.state !== 'ko') {
      const isJumpKicking = this.state === 'attack' && this.currentMoveKey === 'jump_kick';
      const bottomTrim = isJumpKicking ? 18 : 30;
      const airH = Math.round(standH * (isJumpKicking ? 0.78 : 0.70));
      const airW = Math.round(standW * (isJumpKicking ? 0.94 : 0.88));
      return {
        x: this.x - airW / 2,
        y: this.y - bottomTrim - airH,
        w: airW,
        h: airH,
      };
    }
    const h = this.state === 'crouch'
      ? (this.config.crouchHurtboxH ?? 92)
      : standH;
    return {
      x: this.x - standW / 2,
      y: this.y - h,
      w: standW,
      h,
    };
  }

  get activeHitbox() {
    if (this.state !== 'attack' || !this.currentMove || this.moveHasHit) return null;
    const m = this.currentMove;
    if (m.projectile) return null; // projectile handles its own hitbox
    if (this.stateTimer < m.startup || this.stateTimer > m.startup + m.active) return null;
    if (m.freezeAura) {
      const prog = Math.min(1, Math.max(0, (this.stateTimer - m.startup) / Math.max(0.01, m.active)));
      const maxR = m.auraMaxRadius || m.range || 235;
      const r = 48 + (maxR - 48) * Math.min(1, prog * 1.15);
      const halfH = Math.max(36, r * Math.sin(0.54));
      const x = this.facing === 1 ? this.x : this.x - r;
      return { x, y: this.y - 104 - halfH, w: r, h: halfH * 2 };
    }
    if (m.portalFist && this.portalFistTargetX !== null) {
      const hbW = m.range || 118;
      const hbH = m.height || 180;
      return { x: this.portalFistTargetX - hbW / 2, y: -hbH, w: hbW, h: hbH };
    }
    const hbW = m.range;
    const hbH = m.height;
    const offsetX = m.hitboxOffsetX !== undefined ? m.hitboxOffsetX : (m.range >= 180 ? -16 : 6);
    const offsetY = m.hitboxOffsetY !== undefined ? m.hitboxOffsetY : (m.type === 'super' ? 12 : 30);
    const x = this.facing === 1 ? this.x + offsetX : this.x - offsetX - hbW;
    const y = this.y - offsetY - hbH;
    return { x, y, w: hbW, h: hbH };
  }

  setAnim(name, reset = false) {
    const validName = this.spriteData.animations[name] ? name : 'idle';
    if (this.anim !== validName || reset) {
      this.anim = validName;
      this.animTime = 0;
    }
  }

  addPower(amount) {
    const baseMult = amount > 0 ? (this.config.powerGainMult || 1.0) : 1.0;
    const rageMult = (amount > 0 && this.hp > 0 && (this.hp / this.maxHp) <= 0.45) ? 1.35 : 1.0;
    this.power = Math.min(this.maxPower, Math.max(0, this.power + amount * baseMult * rageMult));
  }

  _hasSupremeMotion(holdingFwd, now) {
    const hist = this._dirHistory || [];
    let stage = 0; // 0: need first fwd, 1: need down, 2: need second fwd
    let secondFwdTime = 0;
    for (let i = 0; i < hist.length; i++) {
      const { dir, t } = hist[i];
      if (stage === 0) {
        if (dir === 'fwd' || dir === 'down_fwd') stage = 1;
      } else if (stage === 1) {
        if (dir === 'down' || dir === 'down_fwd') {
          if (i > 0 && hist[i - 1].dir !== dir) {
            stage = 2;
          }
        }
      } else if (stage === 2) {
        if (dir === 'fwd' || dir === 'down_fwd') {
          secondFwdTime = t;
          stage = 3;
        }
      }
    }
    if (stage === 3 && now - secondFwdTime <= 360) return true;
    if (stage === 2 && holdingFwd) return true;
    return false;
  }

  startAttack(moveKey, engine) {
    const move = this.config.moves[moveKey];
    if (!move) return false;
    if (move.powerCost && this.power < move.powerCost) return false;

    const isRangedSpecial = moveKey === 'special1' && (Boolean(move.projectile) || move.range >= 250 || Boolean(move.hasCooldown));
    if (isRangedSpecial) {
      if (this.special1Cooldown > 0) return false;
      if (move.projectile && engine.projectiles.some((p) => p.owner === this && !p.spec.isSuper && !p.spec.piercing)) {
        return false;
      }
      this.special1Cooldown = move.cooldown ?? 1.25;
    }

    if (move.powerCost) {
      this.power -= move.powerCost;
      engine.triggerSuperFlash(this, move.name);
      this.invulnTimer = 0.28;
    } else if (move.type === 'special') {
      engine.audio.special();
    } else {
      engine.audio.whoosh();
    }

    this.state = 'attack';
    this.currentMove = move;
    this.currentMoveKey = moveKey;
    this.stateTimer = 0;
    this.moveHasHit = false;
    this.moveSpawnedProj = false;
    this.movePlayedElectric = false;
    this.movePlayedFreeze = false;
    this.moveTeleported = false;
    this.moveHasSlammed = false;
    this.moveArmorUsed = false;
    this.portalFistTargetX = move.portalFist
      ? (engine.p1 === this ? engine.p2.x : engine.p1.x)
      : null;
    this.setAnim(moveKey, true);
    if (moveKey === 'special2') {
      const isMedium = this.config.weightClass === 'medium';
      this.antiAirInvulnTimer = isMedium
        ? Math.max((move.startup || 0.08) + 0.12, 0.24)
        : Math.max((move.startup || 0.08) + 0.05, 0.14);
    } else {
      this.antiAirInvulnTimer = 0;
    }

    if (move.dashX) this.vx = this.facing * move.dashX;
    else if (this.grounded) this.vx *= 0.25;

    if (move.dashY) {
      this.vy = move.dashY;
    }
    return true;
  }

  get canDashParry() {
    return this.state === 'dash' || this.parryGraceTimer > 0;
  }

  triggerParry(engine) {
    this.invulnTimer = 0.24;
    this.flashTimer = 0.16;
    this.powerUpTimer = 5.0;
    this.addPower(35);
    if (this.slot === 1) engine.unlockAchievement?.('parry_clash');
    engine.hitStop = 0.11;
    engine.shake = 6;
    engine.audio.parry();
    engine.spawnSparks(this.x + this.facing * 24, this.y - 88, '#fde047', 22, false);
    engine.spawnSparks(this.x + this.facing * 24, this.y - 88, '#38bdf8', 12, true);
    engine.spawnFloatingText(this.x, this.y - 158, '★ PARRY! +18% DMG ★', '#fde047');
    if (this.slot === 1) engine.emitTutorialEvent?.('parry');
  }

  _getBuffDmgMult() {
    const parryMult = this.powerUpTimer > 0 ? 1.18 : 1.0;
    const maxMult = this.maxModeTimer > 0 ? 1.20 : 1.0;
    const steroidMult = this.steroidBuffTimer > 0 ? 1.25 : (this.steroidDebuffTimer > 0 ? 0.70 : 1.0);
    return Math.min(1.55, parryMult * maxMult * steroidMult);
  }

  activateMaxMode(engine) {
    if (this.power < 100 || this.maxModeTimer > 0) return false;
    this.power -= 100;
    this.maxModeTimer = 8.0;
    this.invulnTimer = Math.max(this.invulnTimer, 0.16);
    this.flashTimer = 0.18;
    engine.hitStop = 0.08;
    engine.shake = Math.max(engine.shake, 8);
    engine.audio.maxMode();
    engine.spawnSparks(this.x, this.y - 84, '#f97316', 24, false);
    engine.spawnSparks(this.x, this.y - 84, '#ef4444', 14, true);
    engine.groundWaves.push({
      x: this.x,
      y: engine.stage.floorY + 2,
      r: 18,
      maxR: 155,
      color: '#ef4444',
      life: 0.36,
      maxLife: 0.36,
    });
    engine.spawnFloatingText(this.x, this.y - 166, '★ MAX MODE! +20% DMG ★', '#fb923c');
    return true;
  }

  triggerGuardCancel(opponent, engine) {
    if (this.power < 100) return false;
    this.power -= 100;
    this.state = 'idle';
    this.stateTimer = 0;
    this.invulnTimer = 0.28;
    this.flashTimer = 0.18;
    this.guardMeter = Math.max(0, this.guardMeter - 35);
    this.setAnim('heavy', true);
    engine.hitStop = 0.10;
    engine.shake = Math.max(engine.shake, 10);
    engine.audio.guardCancel();
    engine.spawnSparks(this.x + this.facing * 26, this.y - 88, '#38bdf8', 24, false);
    engine.spawnSparks(this.x + this.facing * 26, this.y - 88, '#fde047', 14, true);
    engine.groundWaves.push({
      x: this.x,
      y: engine.stage.floorY + 2,
      r: 20,
      maxR: 195,
      color: '#38bdf8',
      life: 0.34,
      maxLife: 0.34,
    });
    engine.spawnFloatingText(this.x, this.y - 160, '★ GUARD CANCEL! ★', '#38bdf8');
    if (opponent && opponent.state !== 'ko' && Math.abs(opponent.x - this.x) < 235) {
      opponent.hp = Math.max(1, opponent.hp - 35);
      opponent.vx = this.facing * 520;
      opponent.vy = -240;
      opponent.state = 'hit';
      opponent.stateTimer = 0.40;
      opponent.flashTimer = 0.14;
      opponent.setAnim('hit', true);
      engine.spawnSparks(opponent.x, opponent.y - 90, '#38bdf8', 16, false);
    }
    return true;
  }

  triggerRiskCancel(input, engine) {
    if (this.power < 50 || this.riskCancelCooldown > 0) return false;
    this.power -= 50;
    this.riskCancelCooldown = 0.45;
    this.riskCancelFlashTimer = 0.24;
    this.flashTimer = 0.14;
    this.currentMove = null;
    this.currentMoveKey = null;
    this.moveHasHit = false;
    this.moveArmorUsed = false;

    const holdingForward = (this.facing === 1 && input.right) || (this.facing === -1 && input.left);
    if (this.grounded && holdingForward) {
      // Drive Rush style forward cancel burst for combo extensions & pressure
      this.state = 'dash';
      this.dashTimer = this.config.weightClass === 'light' ? 0.14 : 0.17;
      this.vx = this.facing * this.config.dashSpeed * 1.15;
      this.setAnim('dash', true);
      this._pushAfterimage('#38bdf8');
      engine.spawnFloatingText(this.x, this.y - 164, '⚡ DRIVE CANCEL!', '#38bdf8');
    } else {
      // Roman Cancel style neutral safety reset (cancels unsafe block/whiff recovery)
      this.state = this.grounded ? 'idle' : 'jump';
      this.stateTimer = 0;
      this.vx *= 0.2;
      this.setAnim(this.grounded ? 'idle' : 'jump', true);
      this._pushAfterimage('#facc15');
      engine.spawnFloatingText(this.x, this.y - 164, '⚡ RISK CANCEL!', '#facc15');
    }

    engine.hitStop = Math.max(engine.hitStop, 0.048); // ~3f crisp cancel freeze
    engine.shake = Math.max(engine.shake, 5);
    engine.audio.riskCancel?.();
    engine.spawnSparks(this.x, this.y - 88, '#38bdf8', 18, false);
    engine.spawnSparks(this.x, this.y - 88, '#fde047', 12, true);
    engine.groundWaves.push({
      x: this.x,
      y: engine.stage.floorY + 2,
      r: 14,
      maxR: 138,
      color: holdingForward ? '#38bdf8' : '#facc15',
      life: 0.28,
      maxLife: 0.28,
    });
    if (this.slot === 1) engine.emitTutorialEvent?.('riskCancel');
    return true;
  }

  tryThrow(opponent, engine, allowWhiff = false) {
    return false;
    if (!this.grounded || this.throwCooldown > 0) return false;
    const myHurt = this.hurtbox;
    const oppHurt = opponent ? opponent.hurtbox : null;
    const hurtGap = oppHurt
      ? Math.max(0, Math.max(oppHurt.x - (myHurt.x + myHurt.w), myHurt.x - (oppHurt.x + oppHurt.w)))
      : Infinity;
    const inFrontOrOverlap = opponent
      ? (opponent.x - this.x) * this.facing >= -Math.min(18, myHurt.w * 0.3)
      : false;
    const canGrab = Boolean(
      opponent
      && opponent.grounded
      && opponent.state !== 'ko'
      && opponent.state !== 'grabbed'
      && opponent.state !== 'hit'
      && opponent.state !== 'block'
      && opponent.invulnTimer <= 0
      && opponent.throwInvulnTimer <= 0
      && inFrontOrOverlap
      && hurtGap <= 6
    );
    if (!canGrab) {
      if (allowWhiff) {
        this.state = 'attack';
        this.currentMove = {
          name: 'Agarrão',
          damage: 0,
          startup: 0.06,
          active: 0.04,
          recovery: 0.34,
          range: 0,
          height: 0,
          type: 'throw',
        };
        this.currentMoveKey = 'throw';
        this.stateTimer = 0;
        this.moveHasHit = true;
        this.throwCooldown = 0.65;
        this.vx *= 0.2;
        this.setAnim('throw', true);
        engine.audio.whoosh();
        return true;
      }
      return false;
    }

    if (opponent.recentThrowInputTimer > 0) {
      return this._resolveThrowTech(opponent, engine);
    }

    this.state = 'attack';
    this.currentMove = {
      name: 'Agarrão',
      damage: 0,
      startup: 0.14,
      active: 0.06,
      recovery: 0.34,
      range: 0,
      height: 0,
      type: 'throw',
      isGrabHold: true,
    };
    this.currentMoveKey = 'throw';
    this.stateTimer = 0;
    this.moveHasHit = true;
    this.vx = 0;
    this.setAnim('throw', true);
    engine.audio.whoosh();

    opponent.state = 'grabbed';
    opponent.vx = 0;
    opponent.vy = 0;
    opponent.currentMove = null;
    opponent.currentMoveKey = null;
    opponent.throwPending = { attacker: this, engine, timer: 0.12 };
    opponent.setAnim('hit');
    return true;
  }

  _resolveThrowTech(defender, engine) {
    const midX = defender ? (this.x + defender.x) * 0.5 : this.x;
    const baseY = defender ? Math.min(this.y, defender.y) : this.y;
    const pushPair = [this, defender].filter(Boolean);
    for (const f of pushPair) {
      f.state = 'hit';
      f.stateTimer = 0.20;
      f.currentMove = null;
      f.currentMoveKey = null;
      f.throwPending = null;
      f.recentThrowInputTimer = 0;
      f.invulnTimer = 0.22;
      f.throwInvulnTimer = 0.45;
      f.throwCooldown = 0.45;
      f.flashTimer = 0.12;
      f.guardCrushStun = false;
      f.vx = -f.facing * 420;
      f.vy = 0;
      f.setAnim('retreat', true);
    }
    if (engine) {
      engine.hitStop = 0.08;
      engine.shake = Math.max(engine.shake || 0, 7);
      engine.audio?.parry?.();
      engine.spawnSparks?.(midX, baseY - 96, '#38bdf8', 18, false);
      engine.spawnFloatingText?.(midX, baseY - 155, '★ TECH! ★', '#38bdf8');
    }
    return true;
  }

  _completeThrow(attacker, engine) {
    this.throwPending = null;
    this.recentThrowInputTimer = 0;
    attacker.recentThrowInputTimer = 0;
    const buffMult = typeof attacker._getBuffDmgMult === 'function' ? attacker._getBuffDmgMult() : 1.0;
    const dmgMult = (attacker.dmgMult || 1.0) * buffMult;
    const baseThrow = attacker.config.throwDamage ?? 10;
    const dmg = Math.round(baseThrow * dmgMult);

    attacker.state = 'attack';
    attacker.currentMove = {
      name: 'Agarrão',
      damage: dmg,
      startup: 0.04,
      active: 0.08,
      recovery: 0.36,
      range: 0,
      height: 0,
      type: 'throw',
    };
    attacker.currentMoveKey = 'throw';
    attacker.stateTimer = 0.04;
    attacker.moveHasHit = true;
    attacker.throwCooldown = 1.05;
    attacker.vx = 0;
    attacker.setAnim('throw', true);

    this.hp = Math.max(0, this.hp - dmg);
    this.sinceHitTimer = 0;
    this.flashTimer = 0.16;
    this.throwInvulnTimer = 1.25;
    this.vx = attacker.facing * 620;
    this.vy = -440;
    this.canWallBounce = false;
    this.wallBounced = false;
    this.guardCrushStun = false;

    const leftWall = 70;
    const rightWall = engine.stageWidth - 70;
    const cornerThrowIntoLeft = this.x <= leftWall + 110 && attacker.facing < 0;
    const cornerThrowIntoRight = this.x >= rightWall - 110 && attacker.facing > 0;
    if (cornerThrowIntoLeft || cornerThrowIntoRight) {
      attacker.vx = -attacker.facing * 280;
      this.cornerHitCount += 1;
      this.cornerHitWindow = 1.8;
    }

    attacker.comboCount += 1;
    attacker.comboTimer = 1.15;
    attacker.addPower(14);
    this.addPower(12);

    engine.hitStop = 0.09;
    engine.shake = Math.max(engine.shake, 11);
    engine.audio.throwImpact();
    engine.spawnSparks(this.x, this.y - 96, '#facc15', 20, false);
    engine.spawnHitSplashes(this.x, this.y - 110, attacker.facing, dmg);
    engine.spawnFloatingText(this.x, this.y - 155, 'AGARRÃO!', '#facc15');

    if (this.hp <= 0) {
      this.state = 'ko';
      this.vy = -450;
      this.vx = attacker.facing * 560;
      this.setAnim('ko', true);
      engine.onKO(attacker, this, false);
    } else {
      this.state = 'hit';
      this.stateTimer = 0.62;
      this.setAnim('hit', true);
    }
  }

  _triggerSubstitution(opponent, engine) {
    if (this.subCharges < 1 || this.subCooldown > 0 || this.freezeTimer > 0) return false;
    this.subCharges = Math.max(0, this.subCharges - 1);
    this.subCooldown = 0.45;

    const oldX = this.x;
    const oldY = this.y;
    const leftWall = 70;
    const rightWall = engine.stageWidth - 70;

    // Teleport behind the opponent at a safe distance; if opponent is pinned against a wall,
    // teleport to the open side at a safe distance instead of squeezing into the corner!
    const behindDir = opponent ? (opponent.x >= this.x ? 1 : -1) : -this.facing;
    const safeDist = 185;
    let destX = opponent ? (opponent.x + behindDir * safeDist) : (this.x - this.facing * safeDist);
    destX = Math.max(leftWall + 24, Math.min(rightWall - 24, destX));
    if (opponent && Math.abs(destX - opponent.x) < 115) {
      destX = Math.max(leftWall + 24, Math.min(rightWall - 24, opponent.x - behindDir * 195));
    }

    // Clear hitstun, freeze, shock, guard crush, and active attack cleanly
    this.freezeTimer = 0;
    this.shockTimer = 0;
    this.guardCrushStun = false;
    this.cornerHitCount = 0;
    this.cornerHitWindow = 0;
    this.juggleCount = 0;
    this.canWallBounce = false;
    this.wallBounced = false;
    this.currentMove = null;
    this.currentMoveKey = null;
    this.moveHasHit = false;
    this.vx = 0;
    this.vy = 0;
    this.y = 0;
    this.x = destX;
    if (opponent) {
      this.facing = opponent.x >= this.x ? 1 : -1;
    }
    this.state = 'idle';
    this.stateTimer = 0;
    this.setAnim('idle', true);

    // Brief invulnerability window right after teleporting
    this.invulnTimer = Math.max(this.invulnTimer, 0.36);
    this.throwInvulnTimer = Math.max(this.throwInvulnTimer, 0.42);

    engine.spawnSubstitutionFX?.(oldX, oldY, this.x, this.y, this.facing);
    engine.audio.subPoof?.();
    engine.shake = Math.max(engine.shake, 5);
    if (this.slot === 1) engine.emitTutorialEvent?.('sub');
    return true;
  }

  takeHit(move, attacker, engine) {
    if (this.state === 'ko' || this.state === 'grabbed' || this.invulnTimer > 0) return false;
    if (this.state === 'roll' && this.stateTimer > 0.08 && move.type !== 'throw') return false;
    const isAirAttack = move.type === 'high' || (attacker && !attacker.grounded && move.type !== 'super');
    if (this.antiAirInvulnTimer > 0 && isAirAttack) return false;
    const prevSinceHit = this.sinceHitTimer;
    this.sinceHitTimer = 0;

    const atkFacing = attacker ? attacker.facing : -this.facing;
    const leftWall = 70;
    const rightWall = engine.stageWidth - 70;
    const isBackedLeft = this.x <= leftWall + 110 && (!attacker || attacker.x >= this.x - 10);
    const isBackedRight = this.x >= rightWall - 110 && (!attacker || attacker.x <= this.x + 10);
    const inCornerZone = isBackedLeft || isBackedRight;
    const escapeDir = isBackedLeft ? 1 : -1;
    const isPinnedAtWall = (this.x <= leftWall + 45 && atkFacing < 0) || (this.x >= rightWall - 45 && atkFacing > 0);
    const baseDmgMult = attacker ? (attacker.dmgMult || 1.0) : 1.0;
    const buffMult = attacker && typeof attacker._getBuffDmgMult === 'function'
      ? attacker._getBuffDmgMult()
      : ((attacker?.powerUpTimer > 0 ? 1.18 : 1.0) * (attacker?.maxModeTimer > 0 ? 1.20 : 1.0));
    const isHeavyNormal = Boolean(attacker && attacker.currentMove === move && attacker.currentMoveKey === 'heavy') || move.damage >= 70;

    // Check guard: holding back while grounded and not attacking/hit/guard-crushed
    const canGuard = this.grounded && !this.guardCrushStun &&
      (this.state === 'idle' || this.state === 'walk' || this.state === 'retreat' || this.state === 'crouch' || this.state === 'block') &&
      this._holdingBack;

    let guardBrokenReason = null;
    let guardBlocked = false;
    const isCrouching = Boolean(this._holdingDown || this.state === 'crouch');
    if (canGuard) {
      if (move.type === 'high' && isCrouching) {
        guardBrokenReason = 'OVERHEAD';
      } else if (move.type === 'low' && !isCrouching) {
        guardBrokenReason = 'BAIXO';
      } else {
        guardBlocked = true;
      }
    }

    if (guardBlocked) {
      const scaledDamage = Math.round(move.damage * baseDmgMult * buffMult);
      const isChipMove = move.type === 'special' || move.type === 'super';
      const chip = isChipMove
        ? Math.max(move.chip || 0, Math.max(6, Math.round(scaledDamage * (move.type === 'super' ? 0.24 : 0.20))))
        : 0;
      if (chip > 0) {
        this.hp = Math.max(0, this.hp - chip);
      }
      const blockstun = move.type === 'super' ? 0.23
        : move.type === 'special' ? 0.21
        : (isHeavyNormal || move.type === 'low' || move.type === 'high') ? 0.18
        : 0.12;
      this.state = 'block';
      this.stateTimer = blockstun;
      this.vx = -this.facing * (move.knockback * 0.55);
      if (isPinnedAtWall && attacker && attacker.grounded && !move.isProjectile) {
        attacker.vx = -atkFacing * Math.max(195, (move.knockback || 130) * 1.05);
      }
      this.setAnim(isCrouching ? 'crouch' : 'retreat');
      this.addPower(6);
      if (attacker) attacker.addPower((move.powerGain || 10) * 0.4);
      if (move.electricShock) {
        engine.audio.electricShock?.();
        engine.spawnSparks(this.x + this.facing * 24, this.y - 95, '#38bdf8', 16, false);
        engine.spawnSparks(this.x + this.facing * 24, this.y - 95, '#fde047', 10, true);
      } else {
        engine.audio.block();
        engine.spawnSparks(this.x + this.facing * 26, this.y - 95, '#93c5fd', 10, true);
      }
      engine.spawnFloatingText(this.x, this.y - 145, chip > 0 ? `DEFESA -${chip}` : 'DEFESA!', '#93c5fd');
      engine.hitStop = 0.04;

      // Guard Crush meter buildup
      const gDmg = move.type === 'super' ? 38 : move.type === 'special' ? 28 : isHeavyNormal ? 22 : 14;
      this.guardMeter = Math.min(this.maxGuard, this.guardMeter + gDmg);

      if (this.hp <= 0) {
        this.state = 'ko';
        this.vy = -300;
        this.vx = atkFacing * 220;
        this.setAnim('ko', true);
        engine.onKO(attacker, this, move.type === 'super');
      } else if (this.guardMeter >= this.maxGuard) {
        this.guardMeter = 0;
        this.state = 'hit';
        this.stateTimer = 1.1;
        this.guardCrushStun = true;
        this.flashTimer = 0.22;
        this.setAnim('hit', true);
        engine.audio.guardCrush();
        engine.hitStop = 0.12;
        engine.shake = Math.max(engine.shake, 11);
        engine.spawnSparks(this.x, this.y - 95, '#38bdf8', 26, false);
        engine.spawnSparks(this.x, this.y - 95, '#ffffff', 14, true);
        engine.spawnFloatingText(this.x, this.y - 168, '★ GUARD CRUSH! ★', '#f43f5e');
        if (attacker?.slot === 1) engine.unlockAchievement?.('guard_crush');
      }
      if (this.slot === 1 && chip > 0) engine.p1TookDamageThisMatch = true;
      if (this.slot === 1) engine.emitTutorialEvent?.('block');
      return true;
    }

    // Heavy Weight Class Super Armor (absorbs 1 non-super hit during startup/early active of armored moves)
    const hasActiveArmor = Boolean(
      this.state === 'attack'
      && this.currentMove
      && this.currentMove.armor
      && !this.moveArmorUsed
      && move.type !== 'super'
      && move.type !== 'throw'
      && this.stateTimer < this.currentMove.startup + (this.currentMove.active || 0.12) * 0.55
    );
    if (hasActiveArmor) {
      const armorDmg = Math.max(1, Math.round(move.damage * baseDmgMult * buffMult * 0.50));
      this.hp = Math.max(1, this.hp - armorDmg);
      this.moveArmorUsed = true;
      this.armorFlashTimer = 0.24;
      this.flashTimer = 0.12;
      this.addPower(Math.round(armorDmg * 0.18));
      if (attacker) attacker.addPower((move.powerGain || 10) * 0.5);
      engine.audio.armorClang?.();
      engine.hitStop = Math.max(engine.hitStop, 0.055);
      engine.shake = Math.max(engine.shake, 6);
      engine.spawnSparks(this.x - atkFacing * 16, this.y - 96, '#f59e0b', 20, false);
      engine.spawnSparks(this.x - atkFacing * 16, this.y - 96, '#fef08a', 12, true);
      engine.spawnFloatingText(this.x, this.y - 160, '🛡 ARMOR!', '#fbbf24');
      if (this.slot === 1) engine.emitTutorialEvent?.('armor');
      return true;
    }

    // Counter Hit detection (hitting opponent during startup / early active of their attack)
    const isCounter = this.state === 'attack' && this.currentMove &&
      this.stateTimer < this.currentMove.startup + (this.currentMove.active || 0.1) * 0.55;
    const isMediumAntiAir = Boolean(
      attacker && attacker.config?.weightClass === 'medium'
      && attacker.currentMoveKey === 'special2'
      && !this.grounded
    );
    const counterMult = (isCounter ? 1.25 : 1.0) * (isMediumAntiAir ? 1.12 : 1.0);

    // Unified Combo Scaling (ground + air juggle)
    const isJuggle = !this.grounded;
    if (isJuggle) {
      this.juggleCount += 1;
    }
    const comboFloor = move.type === 'super' ? 0.60 : 0.50;
    const comboSteps = attacker ? attacker.comboCount : 0;
    const rawScale = 1 - comboSteps * 0.10 - (isJuggle ? Math.max(0, this.juggleCount - 1) * 0.05 : 0);
    const comboScale = move.ignoreComboScaling ? 1.0 : Math.max(comboFloor, rawScale);

    const debuffTakenMult = this.steroidDebuffTimer > 0 ? 1.20 : 1.0;
    const scaledDamage = Math.round(move.damage * baseDmgMult * buffMult * counterMult * comboScale * debuffTakenMult);

    // Direct hit!
    this.hp = Math.max(0, this.hp - scaledDamage);
    this.guardCrushStun = false;
    this.flashTimer = 0.14;
    this.vx = atkFacing * move.knockback;
    if (isPinnedAtWall && attacker && attacker.grounded && !move.isProjectile && move.type !== 'super') {
      attacker.vx = -atkFacing * Math.max(210, (move.knockback || 130) * 1.15);
    }
    if (move.launchY) {
      this.vy = isMediumAntiAir ? Math.min(move.launchY, -530) : move.launchY;
    } else if (isJuggle) {
      this.vy = -310;
    } else if (!this.grounded) {
      this.vy = -260;
    }

    // Enable Wall Bounce on heavy, special, or super hits
    if (isHeavyNormal || move.type === 'special' || move.type === 'super') {
      this.canWallBounce = true;
    }

    if (attacker) {
      attacker.comboCount += 1;
      attacker.comboTimer = 1.32;
      if (this.freezeTimer <= 0 && !move.freezeDuration) {
        attacker.addPower(move.powerGain || 12);
      }
      if (attacker.slot === 1) {
        if (isCounter) engine.emitTutorialEvent?.('counter');
        if (attacker.comboCount >= 2) engine.emitTutorialEvent?.('combo', { hits: attacker.comboCount });
        if (attacker.comboCount >= 5) engine.unlockAchievement?.('combo_5');
        if (attacker.comboCount >= 8) engine.unlockAchievement?.('combo_8');
        if (attacker.currentMoveKey === 'special2' && !this.grounded) engine.emitTutorialEvent?.('antiAir');
        const hitKey = move.type === 'super'
          ? 'super'
          : (move.isProjectile ? 'special1' : attacker.currentMoveKey);
        if (hitKey) engine.emitTutorialEvent?.('moveHit', { moveKey: hitKey });
      }
    }
    if (this.slot === 1 && scaledDamage > 0) engine.p1TookDamageThisMatch = true;
    this.addPower(Math.round(scaledDamage * 0.18));
    if (this.subCharges < this.maxSubCharges) {
      this.subCharges = Math.min(this.maxSubCharges, this.subCharges + 0.13);
    }

    const isHeavy = isHeavyNormal || scaledDamage >= 80 || move.type === 'special' || move.type === 'super' || isCounter;
    if (isCounter) {
      // Counter Hit: +3 extra frames (+0.05s) of hitstop, punchy counter SFX, dual sparks & shockwave!
      const baseStop = move.type === 'super' ? 0.14 : (isHeavyNormal || move.type === 'special' ? 0.095 : 0.065);
      engine.audio.counterHit();
      engine.shake = Math.max(engine.shake, move.type === 'super' ? 19 : 13);
      engine.hitStop = Math.max(engine.hitStop, baseStop + 0.055);
      engine.counterFlash = 0.24;
      engine.spawnSparks(this.x - atkFacing * 18, this.y - 98, '#ef4444', 26, false);
      engine.spawnSparks(this.x - atkFacing * 18, this.y - 98, '#fde047', 16, true);
      engine.groundWaves.push({
        x: this.x - atkFacing * 10,
        y: engine.stage.floorY + 2,
        r: 12,
        maxR: 128,
        color: '#ef4444',
        life: 0.26,
        maxLife: 0.26,
      });
      engine.spawnFloatingText(this.x, this.y - 168, '★ COUNTER! +25% ★', '#ef4444');
    } else if (isHeavy) {
      engine.audio.hitHeavy();
      engine.shake = Math.max(engine.shake, move.type === 'super' ? 16 : 9);
      engine.hitStop = Math.max(engine.hitStop, move.type === 'super' ? 0.12 : 0.075);
    } else {
      engine.audio.hitLight();
      engine.shake = Math.max(engine.shake, 4);
      engine.hitStop = Math.max(engine.hitStop, 0.045);
    }

    if (isMediumAntiAir && !isCounter) {
      engine.spawnFloatingText(this.x, this.y - 168, '★ ANTI-AIR! +12% ★', '#facc15');
    } else if (guardBrokenReason === 'OVERHEAD') {
      engine.spawnFloatingText(this.x, this.y - 162, 'OVERHEAD!', '#fb923c');
    } else if (guardBrokenReason === 'BAIXO') {
      engine.spawnFloatingText(this.x, this.y - 162, 'BAIXO!', '#facc15');
    } else if (isJuggle && attacker && attacker.comboCount >= 2 && !isCounter) {
      engine.spawnFloatingText(this.x, this.y - 156, `JUGGLE x${this.juggleCount}!`, '#38bdf8');
    }

    const sparkColor = move.fxColor || (isHeavy ? '#fbbf24' : '#ffffff');
    engine.spawnSparks(this.x - atkFacing * 18, this.y - 95, sparkColor, isHeavy ? 18 : 10, false);
    if (move.electricShock) {
      this.shockTimer = 0.85;
      engine.audio.electricShock?.();
      engine.spawnSparks(this.x, this.y - 92, '#38bdf8', 22, false);
      engine.spawnSparks(this.x, this.y - 92, '#fde047', 16, true);
    }
    engine.spawnHitSplashes(this.x - atkFacing * 10, this.y - 114, atkFacing, scaledDamage);

    if (this.hp <= 0) {
      if (this.freezeTimer > 0) {
        this.freezeTimer = 0;
        engine.audio.iceShatter?.();
        engine.spawnSparks(this.x, this.y - 86, '#67e8f9', 26, false);
        engine.spawnSparks(this.x, this.y - 86, '#ffffff', 16, true);
      }
      this.state = 'ko';
      this.stateTimer = 0;
      if (this.config.koWalkOff) {
        this.y = 0;
        this.vy = 0;
        this.vx = 0;
        this.koWalkDir = (attacker && attacker.x >= this.x) ? -1 : 1;
        this.facing = this.koWalkDir;
      } else {
        this.vy = -340;
        this.vx = atkFacing * 260;
      }
      this.setAnim('ko', true);
      engine.onKO(attacker, this, move.type === 'super');
    } else if (move.freezeDuration) {
      this.freezeTimer = Math.max(this.freezeTimer, move.freezeDuration);
      this.vx = 0;
      this.vy = 0;
      this.canWallBounce = false;
      this.state = 'hit';
      this.stateTimer = this.freezeTimer;
      this.setAnim('hit', true);
      engine.audio.iceFreeze?.();
      engine.spawnSparks(this.x, this.y - 86, '#67e8f9', 28, false);
      engine.spawnSparks(this.x, this.y - 86, '#e0f2fe', 16, true);
      engine.spawnFloatingText(this.x, this.y - 166, '❄ CONGELADO! ❄', '#67e8f9');
    } else if (this.freezeTimer > 0) {
      // Follow-up combo hit while frozen: keep locked in ice block for clean comboing!
      this.vx = 0;
      this.vy = 0;
      this.canWallBounce = false;
      this.state = 'hit';
      this.stateTimer = Math.max(this.stateTimer, this.freezeTimer);
      engine.spawnSparks(this.x, this.y - 86, '#bae6fd', 12, false);
    } else {
      this.state = 'hit';
      if (inCornerZone && !move.ignoreComboScaling) {
        if (!move.isVolley || prevSinceHit > 0.12) {
          this.cornerHitCount += 1;
        }
        this.cornerHitWindow = 1.8;
      }
      const cornerDecay = (inCornerZone && this.cornerHitCount >= 2)
        ? Math.max(0.55, 1 - (this.cornerHitCount - 1) * 0.14)
        : 1.0;
      this.stateTimer = ((move.hitstun || 0.25) * cornerDecay) + (isCounter ? 0.12 : 0) + (isJuggle ? 0.14 : 0);
      this.setAnim('hit', true);
      if (inCornerZone && this.cornerHitCount >= 2 && !move.ignoreComboScaling) {
        this.canWallBounce = false;
      }
      // Cap air juggle at 3 hits so infinite air loops can't lock the defender forever
      if (this.juggleCount >= 3) {
        this.invulnTimer = 0.48;
      }
    }
    return true;
  }

  update(dt, input, opponent, engine, canAct) {
    // Smooth red-bar health drain
    if (this.displayHp > this.hp) {
      this.displayHp = Math.max(this.hp, this.displayHp - 360 * dt);
    } else {
      this.displayHp = this.hp;
    }

    this.sinceHitTimer += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.antiAirInvulnTimer > 0) this.antiAirInvulnTimer = Math.max(0, this.antiAirInvulnTimer - dt);
    if (this.armorFlashTimer > 0) this.armorFlashTimer = Math.max(0, this.armorFlashTimer - dt);
    if (this.riskCancelFlashTimer > 0) this.riskCancelFlashTimer = Math.max(0, this.riskCancelFlashTimer - dt);
    if (this.riskCancelCooldown > 0) this.riskCancelCooldown = Math.max(0, this.riskCancelCooldown - dt);
    if (this.throwInvulnTimer > 0) this.throwInvulnTimer = Math.max(0, this.throwInvulnTimer - dt);
    if (this.throwCooldown > 0) this.throwCooldown = Math.max(0, this.throwCooldown - dt);
    if (this.recentThrowInputTimer > 0) this.recentThrowInputTimer = Math.max(0, this.recentThrowInputTimer - dt);
    const stageLeftWall = 70;
    const stageRightWall = engine.stageWidth - 70;
    if (this.x > stageLeftWall + 175 && this.x < stageRightWall - 175) {
      this.cornerHitCount = 0;
      this.cornerHitWindow = 0;
    } else if (this.cornerHitWindow > 0 && this.state !== 'hit' && this.state !== 'block' && this.state !== 'grabbed') {
      this.cornerHitWindow = Math.max(0, this.cornerHitWindow - dt);
      if (this.cornerHitWindow <= 0) this.cornerHitCount = 0;
    }
    if (this.rollCooldown > 0) this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    if (this.flashTimer > 0) this.flashTimer -= dt;
    if (this.shockTimer > 0) this.shockTimer = Math.max(0, this.shockTimer - dt);
    if (this.freezeTimer > 0) {
      this.freezeTimer = Math.max(0, this.freezeTimer - dt);
      this.vx = 0;
      this.vy = 0;
      if (this.freezeTimer <= 0) {
        engine.audio.iceShatter?.();
        engine.spawnSparks(this.x, this.y - 86, '#67e8f9', 22, false);
        engine.spawnSparks(this.x, this.y - 86, '#ffffff', 12, true);
        if (this.state === 'hit') {
          this.stateTimer = Math.min(this.stateTimer, 0.05);
        }
      }
    }
    if (this.special1Cooldown > 0) this.special1Cooldown = Math.max(0, this.special1Cooldown - dt);
    if (this.subCooldown > 0) this.subCooldown = Math.max(0, this.subCooldown - dt);
    if (canAct && this.state !== 'ko' && this.state !== 'win' && this.subCharges < this.maxSubCharges) {
      this.subCharges = Math.min(this.maxSubCharges, this.subCharges + 0.068 * dt);
    }
    if (this.parryGraceTimer > 0) this.parryGraceTimer -= dt;
    if (this.powerUpTimer > 0) this.powerUpTimer = Math.max(0, this.powerUpTimer - dt);
    if (this.maxModeTimer > 0) this.maxModeTimer = Math.max(0, this.maxModeTimer - dt);
    if (this.steroidBuffTimer > 0) {
      this.steroidBuffTimer = Math.max(0, this.steroidBuffTimer - dt);
      if (this.steroidBuffTimer === 0) {
        // Crash hormonal! Trigger 20s FAKE NATTY debuff + funny deflating/sad-trombone SFX!
        this.steroidDebuffTimer = 20.0;
        this.fakeNattyBannerTimer = 2.6;
        engine.shake = Math.max(engine.shake, 16);
        engine.audio.fakeNattyCrash?.();
        engine.spawnSparks(this.x, this.y - 88, '#a855f7', 22, false);
        engine.spawnDust(this.x, 0, 0);
        engine.unlockAchievement?.('secret_fake_natty');
      }
    }
    if (this.steroidDebuffTimer > 0) this.steroidDebuffTimer = Math.max(0, this.steroidDebuffTimer - dt);
    if (this.fakeNattyBannerTimer > 0) this.fakeNattyBannerTimer = Math.max(0, this.fakeNattyBannerTimer - dt);
    if (this.state !== 'block' && this.guardMeter > 0) {
      this.guardMeter = Math.max(0, this.guardMeter - 12 * dt);
    }
    const steroidSpd = this.steroidBuffTimer > 0 ? 1.15 : (this.steroidDebuffTimer > 0 ? 0.75 : 1.0);
    const spdMult = (this.powerUpTimer > 0 ? 1.12 : 1.0) * (this.maxModeTimer > 0 ? 1.08 : 1.0) * steroidSpd;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    // Update afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= dt * 3.8;
      if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
    }

    // Advance animation clock (pause while frozen in ice!)
    if (this.freezeTimer <= 0) {
      this.animTime += dt;
    }

    // Track newly pressed buttons
    const pressed = {};
    for (const k of ['light', 'heavy', 'kick', 'special1', 'special2', 'super', 'maxMode', 'throw', 'up', 'sub']) {
      pressed[k] = Boolean(input[k] && !this._prevButtons[k]);
      this._prevButtons[k] = Boolean(input[k]);
    }
    // Substitution Escape Teleport — usable anytime (except while frozen/KO/grabbed) if 1+ charge is ready!
    if (canAct && pressed.sub && this.subCharges >= 1 && this.subCooldown <= 0 && this.freezeTimer <= 0
        && this.state !== 'ko' && this.state !== 'win' && this.state !== 'grabbed' && this.state !== 'grabbing') {
      if (this._triggerSubstitution(opponent, engine)) {
        return;
      }
    }
    // Also allow Light + Heavy pressed together to trigger MAX Mode (classic KOF BC!)
    const maxModeTrig = pressed.maxMode || (input.light && input.heavy && (pressed.light || pressed.heavy));
    // Light + Kick pressed together triggers Emergency Dodge Roll (classic KOF A+B!)
    const rollTrig = canAct && this.grounded && this.rollCooldown <= 0
      && input.light && input.kick && (pressed.light || pressed.kick);

    // Auto-face opponent BEFORE guard direction check so cross-ups update on the exact crossover frame
    if (this.grounded && (this.state === 'idle' || this.state === 'walk' || this.state === 'retreat' || this.state === 'crouch')) {
      if (opponent.x > this.x + 8) this.facing = 1;
      else if (opponent.x < this.x - 8) this.facing = -1;
    }

    // Holding back / down detection (relative to opponent)
    const movingBack = (this.facing === 1 && input.left) || (this.facing === -1 && input.right);
    const movingFwd = (this.facing === 1 && input.right) || (this.facing === -1 && input.left);
    this._holdingBack = movingBack;
    this._holdingDown = Boolean(input.down);
    if (canAct && this.grounded && pressed.throw) {
      this.recentThrowInputTimer = 0.12;
    }

    // Track directional motion history for SUPREMO (→, ↓, → + K)
    const now = performance.now();
    const dirState = movingFwd
      ? (input.down ? 'down_fwd' : 'fwd')
      : movingBack
        ? (input.down ? 'down_back' : 'back')
        : (input.down ? 'down' : 'neutral');
    if (dirState !== this._lastDirState) {
      this._lastDirState = dirState;
      this._dirHistory.push({ dir: dirState, t: now });
    }
    while (this._dirHistory.length > 0 && now - this._dirHistory[0].t > 850) {
      this._dirHistory.shift();
    }

    // SUPREMO trigger: →, ↓, → + K (unconditional, costs 300 Power)
    if (
      canAct
      && pressed.heavy
      && this.power >= 300
      && this.config.moves.supreme
      && this.freezeTimer <= 0
      && this.state !== 'ko'
      && this.state !== 'win'
      && opponent
      && opponent.state !== 'ko'
      && !engine.supreme
      && !engine.superClash
      && this._hasSupremeMotion(movingFwd, now)
    ) {
      this._dirHistory = [];
      this.power = Math.max(0, this.power - 300);
      engine.startSupremeSequence(this, opponent, this.config.moves.supreme);
      return;
    }

    // Double-tap dash detection
    let triggerDash = 0;
    if (canAct && this.grounded) {
      if (input.right && !this._prevRight) {
        if (this._lastDirTap === 1 && now - this._lastDirTime < 260) triggerDash = 1;
        this._lastDirTap = 1;
        this._lastDirTime = now;
      }
      if (input.left && !this._prevLeft) {
        if (this._lastDirTap === -1 && now - this._lastDirTime < 260) triggerDash = -1;
        this._lastDirTap = -1;
        this._lastDirTime = now;
      }
    }
    this._prevLeft = Boolean(input.left);
    this._prevRight = Boolean(input.right);

    // State machine
    if (this.state === 'ko' || this.state === 'win') {
      if (this.state === 'ko' && this.config.koWalkOff) {
        this.stateTimer += dt;
        const dir = this.koWalkDir || this.facing || -1;
        this.facing = dir;
        if (this.stateTimer >= 0.36) {
          this.vx = dir * 245;
          // Loop the 3 consistent ear-drag walking frames (frames 3..5) as she walks him straight off-screen!
          const koAnim = this.spriteData.animations.ko;
          if (koAnim && koAnim.frames.length >= 6) {
            const fps = koAnim.fps || 8;
            const loopStart = 3 / fps;
            const loopEnd = koAnim.frames.length / fps;
            if (this.animTime >= loopEnd) {
              this.animTime = loopStart + ((this.animTime - loopStart) % (loopEnd - loopStart));
            }
          }
        } else {
          this.vx = 0;
        }
      } else {
        this.vx *= Math.pow(0.05, dt);
      }
    } else if (this.state === 'hit' || this.state === 'block') {
      this.stateTimer -= dt;
      // Guard Cancel (CD Blowback) while blocking!
      if (canAct && this.state === 'block' && this.power >= 100 && (maxModeTrig || pressed.special1 || pressed.special2)) {
        this.triggerGuardCancel(opponent, engine);
      } else {
        // Keep horizontal momentum in mid-air so Wall Bounce can trigger cleanly!
        if (this.grounded) {
          this.vx *= Math.pow(0.02, dt);
        } else {
          this.vx *= Math.pow(0.45, dt);
        }
        if (this.stateTimer <= 0 && this.grounded) {
          this.state = 'idle';
          this.guardCrushStun = false;
          this.wallBounced = false;
          this.canWallBounce = false;
          this.throwInvulnTimer = 0.12;
          this.setAnim('idle');
        }
      }
    } else if (this.state === 'grabbed') {
      const pending = this.throwPending;
      const attacker = pending?.attacker;
      const grabEngine = pending?.engine || engine;
      if (!canAct || !pending || !attacker || attacker.state !== 'attack' || attacker.currentMoveKey !== 'throw') {
        this.state = 'idle';
        this.throwPending = null;
        this.setAnim('idle');
      } else if (pressed.throw) {
        attacker._resolveThrowTech(this, grabEngine);
      } else {
        pending.timer -= dt;
        this.vx = 0;
        if (pending.timer <= 0) {
          this._completeThrow(attacker, grabEngine);
        }
      }
    } else if (this.state === 'attack') {
      this.stateTimer += dt;
      const m = this.currentMove;
      if (!m) {
        this.state = this.grounded ? 'idle' : 'jump';
        this.setAnim(this.state);
        return;
      }
      const total = m.startup + m.active + m.recovery;
      const inActive = this.stateTimer >= m.startup && this.stateTimer <= m.startup + m.active;

      // Pre-teleport forward glide while opening/glitching through terminal (e.g. O Motohacker Super)
      const inPreTeleportDash = Boolean(
        m.teleportBehindDash
        && !this.moveTeleported
        && this.stateTimer >= (m.preTeleportStart ?? 0.14)
        && this.stateTimer < m.startup
      );
      if (inPreTeleportDash) {
        this.vx = this.facing * (m.preTeleportDashX || 320);
        if (Math.random() < 0.65) {
          this._pushAfterimage(m.fxColor || '#22d3ee');
        }
      }

      // Teleport behind opponent at startup end, flip facing toward their back, then rush with electric punch
      if (m.teleportBehindDash && !this.moveTeleported && this.stateTimer >= m.startup) {
        this.moveTeleported = true;
        const oldX = this.x;
        const oldY = this.y;
        const leftWall = 70;
        const rightWall = engine.stageWidth - 70;
        const safeDist = m.teleportBehindDist ?? 215;

        // Glitch departure FX
        this._pushAfterimage('#22d3ee');
        engine.spawnSparks(oldX, oldY - 84, '#22d3ee', 20, false);
        engine.spawnSparks(oldX, oldY - 84, '#f43f5e', 14, true);
        engine.groundWaves.push({
          x: oldX,
          y: engine.stage.floorY + 2,
          r: 12,
          maxR: 118,
          color: '#22d3ee',
          life: 0.28,
          maxLife: 0.28,
        });

        if (opponent) {
          const behindDir = -opponent.facing;
          let destX = Math.max(leftWall + 24, Math.min(rightWall - 24, opponent.x + behindDir * safeDist));
          if (Math.abs(destX - opponent.x) < 100) {
            destX = Math.max(leftWall + 24, Math.min(rightWall - 24, opponent.x - behindDir * safeDist));
          }
          this.x = destX;
          this.y = 0;
          this.vy = 0;
          this.facing = opponent.x >= this.x ? 1 : -1;
        }
        this.invulnTimer = Math.max(this.invulnTimer, 0.28);
        this.vx = this.facing * (m.sustainDashX || 660);

        // Glitch arrival FX
        engine.audio.subPoof?.();
        engine.audio.electricShock?.();
        engine.shake = Math.max(engine.shake, 7);
        engine.spawnSparks(this.x, this.y - 84, '#22d3ee', 22, false);
        engine.spawnSparks(this.x, this.y - 84, '#f43f5e', 14, true);
        engine.groundWaves.push({
          x: this.x,
          y: engine.stage.floorY + 2,
          r: 14,
          maxR: 132,
          color: '#22d3ee',
          life: 0.30,
          maxLife: 0.30,
        });
      }

      // Sustained rolling / flying charge velocity (e.g. Kazan Rolling Ball, Motohacker Super!)
      if (m.sustainDashX && inActive && !this.moveHasHit) {
        this.vx = this.facing * m.sustainDashX;
        if (this.grounded && Math.random() < 0.55) {
          engine.spawnDust(this.x - this.facing * 24, 0, -this.facing);
        }
      }

      // Spawn afterimages during specials/supers/rolls/MAX Mode
      if ((m.type === 'super' || m.dashX || m.sustainDashX || this.maxModeTimer > 0) && Math.random() < 0.48) {
        this._pushAfterimage(this.maxModeTimer > 0 ? '#f97316' : (m.fxColor || this.config.accent));
      }

      // Spawn projectile at startup end
      if (m.projectile && !this.moveSpawnedProj && this.stateTimer >= m.startup) {
        this.moveSpawnedProj = true;
        engine.spawnProjectile(this, m.projectile);
      }

      // Electric beam discharge audio + muzzle sparks on activation
      if (m.electricBeam && !this.movePlayedElectric && this.stateTimer >= m.startup) {
        this.movePlayedElectric = true;
        engine.audio.electricShock?.();
        engine.spawnSparks(this.x + this.facing * 72, this.y - 92, '#38bdf8', 18, false);
        engine.spawnSparks(this.x + this.facing * 72, this.y - 92, '#fde047', 12, true);
      }

      // Freeze aura activation audio + frost burst (CONTATO VISUAL PROIBIDO!)
      if (m.freezeAura && !this.movePlayedFreeze && this.stateTimer >= m.startup) {
        this.movePlayedFreeze = true;
        engine.audio.iceFreeze?.();
        engine.shake = Math.max(engine.shake, 11);
        engine.spawnSparks(this.x, this.y - 96, '#67e8f9', 26, false);
        engine.spawnSparks(this.x, this.y - 96, '#ffffff', 16, true);
      }

      // Friction during recovery (or after bounce)
      if (!inPreTeleportDash && ((!m.dashX && !m.sustainDashX) || !inActive || this.moveHasHit)) {
        this.vx *= Math.pow(0.03, dt);
      }

      // Risk Cancel (Roman Cancel / Drive Rush simplificado): spend 50 Power to cancel any normal/special on hit, block, or whiff!
      if (canAct && maxModeTrig && this.power >= 50 && this.riskCancelCooldown <= 0 && m.type !== 'super' && this.stateTimer >= 0.04) {
        if (this.triggerRiskCancel(input, engine)) {
          // Canceled cleanly out of attack state
        }
      } else {
        // KOF Cancel! Normals -> Special/Super, Light fast gatling chain (light -> kick/heavy), and MAX Mode Special -> Super
        if (canAct && this.moveHasHit && this.grounded) {
          if (m.type === 'special' && this.maxModeTimer > 0 && pressed.super && this.power >= 100) {
            engine.spawnFloatingText(this.x, this.y - 165, '★ SUPER CANCEL! ★', '#facc15');
            this.startAttack('super', engine);
          } else if (m.type === 'mid' || m.type === 'low') {
            if (pressed.super && this.power >= 100) this.startAttack('super', engine);
            else if (pressed.special1) this.startAttack('special1', engine);
            else if (pressed.special2) this.startAttack('special2', engine);
            else if (this.config.weightClass === 'light' && this.currentMoveKey === 'light') {
              if (pressed.kick) {
                this.startAttack('kick', engine);
                if (this.slot === 1) engine.emitTutorialEvent?.('lightChain');
              } else if (pressed.heavy) {
                this.startAttack('heavy', engine);
                if (this.slot === 1) engine.emitTutorialEvent?.('lightChain');
              }
            }
          }
        }

        if (this.state === 'attack' && this.stateTimer >= total && (this.grounded || this.currentMoveKey === 'jump_kick')) {
          this.state = this.grounded ? 'idle' : 'jump';
          this.currentMove = null;
          this.currentMoveKey = null;
          this.setAnim(this.grounded ? 'idle' : 'jump');
        }
      }
    } else if (this.state === 'roll') {
      this.stateTimer -= dt;
      if (this.stateTimer > 0.08) {
        this.vx = this.rollDir * Math.max(this.config.dashSpeed * 1.15, 520);
        if (Math.random() < 0.65) this._pushAfterimage('#38bdf8');
      } else {
        this.vx *= Math.pow(0.02, dt);
      }
      if (this.stateTimer <= 0) {
        this.state = 'idle';
        this.vx = 0;
        this.setAnim('idle');
      }
    } else if (this.state === 'landing') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.02, dt);
      if (this.stateTimer <= 0) {
        this.state = 'idle';
        this.vx = 0;
        this.setAnim('idle');
      }
    } else if (this.state === 'dash') {
      this.dashTimer -= dt;
      if (Math.random() < 0.5) this._pushAfterimage(this.maxModeTimer > 0 ? '#f97316' : '#ffffff');
      if (canAct) {
        if (rollTrig) {
          this.rollDir = movingBack ? -this.facing : this.facing;
          this.state = 'roll';
          this.stateTimer = 0.34;
          this.rollCooldown = 0.45;
          this.vx = this.rollDir * Math.max(this.config.dashSpeed * 1.15, 520);
          this.setAnim(this.rollDir === this.facing ? 'dash' : 'retreat', true);
          engine.audio.dash();
          engine.spawnDust(this.x, 0, -this.rollDir);
          engine.spawnFloatingText(this.x, this.y - 148, 'ESQUIVA!', '#38bdf8');
        }
        else if (maxModeTrig && this.power >= 100 && this.maxModeTimer <= 0) this.activateMaxMode(engine);
        else if (pressed.super && this.power >= 100) this.startAttack('super', engine);
        else if (pressed.special1) this.startAttack('special1', engine);
        else if (pressed.special2) this.startAttack('special2', engine);
        else if (pressed.throw) this.tryThrow(opponent, engine, true);
        else if (pressed.heavy) this.startAttack('heavy', engine);
        else if (pressed.kick) this.startAttack('kick', engine);
        else if (pressed.light) this.startAttack('light', engine);
      }
      if (this.state === 'dash' && this.dashTimer <= 0) {
        this.state = 'idle';
        this.vx = 0;
        this.parryGraceTimer = 0.08;
        this.setAnim('idle');
      }
    } else if (this.state === 'jumpsquat') {
      if (!canAct) {
        this.state = 'idle';
        this.stateTimer = 0;
        this.vx = 0;
        this.setAnim('idle');
      } else {
        if (!input.up) this.jumpHeldUp = false;
        if (input.right) this.jumpDir = 1;
        else if (input.left) this.jumpDir = -1;
        this.vx = 0;
        this.stateTimer -= dt;
        if (this.stateTimer <= 0.0001) {
          const isHop = !this.jumpHeldUp || !input.up;
          const jumpForce = this.config.jumpForce ?? 690;
          const hopForce = this.config.hopForce ?? Math.round(jumpForce * 0.71);
          this.state = 'jump';
          this.stateTimer = 0;
          this.isShortHop = isHop;
          this.jumpAirTime = 0;
          this.vy = isHop ? -hopForce : -jumpForce;
          this.vx = this.jumpDir * this.config.walkSpeed * (isHop ? 1.24 : 1.15) * spdMult;
          this.setAnim('jump', true);
          engine.audio.jump();
          engine.spawnDust(this.x, 0, isHop ? -this.jumpDir : 0);
        }
      }
    } else if (!canAct) {
      this.vx = 0;
      if (this.grounded) {
        this.state = 'idle';
        this.setAnim('idle');
      }
    } else {
      // Actionable neutral / jump / crouch
      if (!this.grounded) {
        this.jumpAirTime += dt;
        if (!this.isShortHop && this.vy < 0 && this.jumpAirTime <= 0.065 && !input.up) {
          const hopForce = this.config.hopForce ?? Math.round((this.config.jumpForce ?? 690) * 0.71);
          const hopHeight = (hopForce * hopForce) / (2 * GRAVITY);
          const remainingH = Math.max(8, hopHeight + this.y);
          const capVy = -Math.sqrt(2 * GRAVITY * remainingH);
          if (this.vy < capVy) {
            this.vy = capVy;
            this.vx *= 1.08;
            this.isShortHop = true;
          }
        }
        if (pressed.light || pressed.heavy || pressed.kick) {
          this.startAttack('jump_kick', engine);
        }
      } else {
        // Attack & mechanic inputs take priority
        if (rollTrig) {
          this.rollDir = movingBack ? -this.facing : this.facing;
          this.state = 'roll';
          this.stateTimer = 0.34;
          this.rollCooldown = 0.45;
          this.vx = this.rollDir * Math.max(this.config.dashSpeed * 1.15, 520);
          this.setAnim(this.rollDir === this.facing ? 'dash' : 'retreat', true);
          engine.audio.dash();
          engine.spawnDust(this.x, 0, -this.rollDir);
          engine.spawnFloatingText(this.x, this.y - 148, 'ESQUIVA!', '#38bdf8');
        } else if (maxModeTrig && this.power >= 100 && this.maxModeTimer <= 0) {
          this.activateMaxMode(engine);
        } else if (pressed.super && this.power >= 100) {
          this.startAttack('super', engine);
        } else if (pressed.special2) {
          this.startAttack('special2', engine);
        } else if (pressed.special1) {
          this.startAttack('special1', engine);
        } else if (pressed.throw) {
          this.tryThrow(opponent, engine, true);
        } else if (pressed.heavy) {
          this.startAttack('heavy', engine);
        } else if (pressed.kick) {
          this.startAttack('kick', engine);
        } else if (pressed.light) {
          this.startAttack('light', engine);
        } else if (triggerDash !== 0) {
          const isLight = this.config.weightClass === 'light';
          this.state = 'dash';
          this.dashTimer = isLight ? 0.15 : 0.24;
          this.vx = triggerDash * this.config.dashSpeed * spdMult * (isLight ? 1.08 : 1.0);
          this.setAnim(triggerDash === this.facing ? 'dash' : 'retreat', true);
          engine.audio.dash();
          engine.spawnDust(this.x, 0, -triggerDash);
          if (this.slot === 1) engine.emitTutorialEvent?.('dash');
        } else if (pressed.up) {
          this.state = 'jumpsquat';
          this.stateTimer = this.config.jumpStartup ?? ((this.config.jumpStartupFrames ?? 4) / 60);
          this.jumpDir = input.right ? 1 : (input.left ? -1 : 0);
          this.jumpHeldUp = true;
          this.isShortHop = false;
          this.jumpAirTime = 0;
          this.vx = 0;
          this.setAnim('crouch', true);
        } else if (input.down) {
          this.state = 'crouch';
          this.vx = 0;
          this.setAnim('crouch');
        } else if (movingFwd) {
          this.state = 'walk';
          this.vx = this.facing * this.config.walkSpeed * spdMult;
          this.setAnim('walk');
        } else if (movingBack) {
          this.state = 'retreat';
          this.vx = -this.facing * (this.config.walkSpeed * 0.78 * spdMult);
          this.setAnim('retreat');
        } else {
          this.state = 'idle';
          this.vx = 0;
          this.setAnim('idle');
        }
      }
    }

    // Physics integration (locked in place while frozen in ice)
    if (this.freezeTimer <= 0) {
      this.x += this.vx * dt;
    }
    if (this.freezeTimer <= 0 && (!this.grounded || this.vy < 0)) {
      this.y += this.vy * dt;
      this.vy += GRAVITY * dt;
      if (this.y >= 0) {
        this.y = 0;
        this.vy = 0;
        this.juggleCount = 0;
        this.isShortHop = false;
        this.jumpAirTime = 0;
        if (this.state !== 'hit') {
          this.wallBounced = false;
          this.canWallBounce = false;
        } else {
          // Clean wakeup grace upon knockdown landing
          this.invulnTimer = Math.max(this.invulnTimer, 0.10);
          this.throwInvulnTimer = Math.max(this.throwInvulnTimer, 0.30);
          this.stateTimer = Math.min(this.stateTimer, 0.16);
        }
        if (this.state === 'attack' && this.currentMove && this.currentMove.slamOnLand && !this.moveHasSlammed) {
          this.moveHasSlammed = true;
          engine.spawnGroundSlam(this.x + this.facing * 16, this.currentMove.type === 'super');
        }
        if (this.state === 'jump' || (this.state === 'attack' && this.currentMoveKey === 'jump_kick')) {
          const whiffedJumpKick = this.state === 'attack' && this.currentMoveKey === 'jump_kick' && !this.moveHasHit;
          this.currentMove = null;
          this.currentMoveKey = null;
          engine.spawnDust(this.x, 0, 0);
          if (whiffedJumpKick) {
            this.state = 'landing';
            this.stateTimer = 0.065;
            this.vx *= 0.25;
            this.setAnim('crouch', true);
          } else {
            this.state = 'idle';
            this.setAnim('idle');
          }
        }
      }
    }

    // Arena walls + Wall Bounce! (Skip wall clamp during Kadu's KO ear-drag off-screen exit)
    const leftWall = 70;
    const rightWall = engine.stageWidth - 70;
    if (!(this.state === 'ko' && this.config.koWalkOff) && (this.x <= leftWall || this.x >= rightWall)) {
      const hitLeft = this.x <= leftWall;
      this.x = hitLeft ? leftWall : rightWall;
      if (this.state === 'hit' && this.canWallBounce && !this.wallBounced && Math.abs(this.vx) >= 195) {
        this.wallBounced = true;
        this.canWallBounce = false;
        const bounceDir = hitLeft ? 1 : -1;
        this.vx = bounceDir * 235;
        this.vy = -440;
        this.stateTimer = Math.max(this.stateTimer, 0.65);
        this.juggleCount = Math.min(this.juggleCount, 1);
        engine.audio.wallBounce();
        engine.shake = Math.max(engine.shake, 11);
        engine.hitStop = Math.max(engine.hitStop, 0.06);
        engine.spawnSparks(this.x, this.y - 90, '#f97316', 18, false);
        engine.spawnDust(this.x, this.y - 40, bounceDir);
        engine.spawnFloatingText(this.x + bounceDir * 35, this.y - 155, 'WALL BOUNCE!', '#fb923c');
      }
    }
  }

  _pushAfterimage(color) {
    const f = this.getCurrentFrame();
    if (!f) return;
    this.afterimages.push({
      x: this.x,
      y: this.y,
      facing: this.facing,
      frame: f,
      color,
      alpha: 0.45,
    });
    if (this.afterimages.length > 5) this.afterimages.shift();
  }

  getCurrentFrame() {
    const animObj = this.spriteData.animations[this.anim] || this.spriteData.animations.idle;
    if (!animObj || !animObj.frames.length) return null;
    const rawIdx = Math.floor(this.animTime * (animObj.fps || 10));
    const idx = animObj.loop
      ? rawIdx % animObj.frames.length
      : Math.min(animObj.frames.length - 1, rawIdx);
    const key = animObj.frames[idx];
    return this.spriteData.frames[key] || null;
  }

  draw(ctx, floorY) {
    if (this.exploded) return;
    const scale = this.config.scale;

    // Ground shadow
    const shadowScale = Math.max(0.35, 1 + this.y / 380);
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(this.x, floorY + 4, 42 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Arcade Final Boss pulsing purple-gold aura!
    if (this.isBoss && this.state !== 'ko') {
      const pulse = 1 + Math.sin(performance.now() * 0.015) * 0.14;
      ctx.save();
      const grad = ctx.createRadialGradient(this.x, floorY + this.y - 84, 14, this.x, floorY + this.y - 84, 102 * pulse);
      grad.addColorStop(0, 'rgba(192, 132, 252, 0.48)');
      grad.addColorStop(0.5, 'rgba(126, 34, 206, 0.30)');
      grad.addColorStop(0.8, 'rgba(250, 204, 21, 0.14)');
      grad.addColorStop(1, 'rgba(126, 34, 206, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.x, floorY + this.y - 84, 102 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // MAX Mode fiery crimson-orange aura!
    if (this.maxModeTimer > 0 && this.state !== 'ko') {
      const pulse = 1 + Math.sin(performance.now() * 0.024) * 0.12;
      ctx.save();
      const grad = ctx.createRadialGradient(this.x, floorY + this.y - 82, 10, this.x, floorY + this.y - 82, 92 * pulse);
      grad.addColorStop(0, 'rgba(251, 146, 60, 0.50)');
      grad.addColorStop(0.55, 'rgba(239, 68, 68, 0.28)');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.x, floorY + this.y - 82, 92 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Power-Up glowing golden aura!
    if (this.powerUpTimer > 0 && this.state !== 'ko') {
      const pulse = 1 + Math.sin(performance.now() * 0.018) * 0.1;
      ctx.save();
      const grad = ctx.createRadialGradient(this.x, floorY + this.y - 78, 12, this.x, floorY + this.y - 78, 86 * pulse);
      grad.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
      grad.addColorStop(0.6, 'rgba(245, 158, 11, 0.20)');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.x, floorY + this.y - 78, 86 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Steroid Rage Buff (10s red pulsing aura)
    if (this.steroidBuffTimer > 0 && this.state !== 'ko') {
      const pulse = 1 + Math.sin(performance.now() * 0.024) * 0.12;
      ctx.save();
      const grad = ctx.createRadialGradient(this.x, floorY + this.y - 76, 10, this.x, floorY + this.y - 76, 92 * pulse);
      grad.addColorStop(0, 'rgba(239, 68, 68, 0.45)');
      grad.addColorStop(0.55, 'rgba(220, 38, 38, 0.24)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.x, floorY + this.y - 76, 92 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // FAKE NATTY! Crash Debuff (20s purple weakness haze + giant shaking text)
    if (this.steroidDebuffTimer > 0 && this.state !== 'ko') {
      const nowMs = performance.now();
      const pulse = 1 + Math.sin(nowMs * 0.008) * 0.08;
      ctx.save();
      const grad = ctx.createRadialGradient(this.x, floorY + this.y - 70, 10, this.x, floorY + this.y - 70, 74 * pulse);
      grad.addColorStop(0, 'rgba(168, 85, 247, 0.34)');
      grad.addColorStop(0.6, 'rgba(88, 28, 135, 0.16)');
      grad.addColorStop(1, 'rgba(88, 28, 135, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.x, floorY + this.y - 70, 74 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (this.fakeNattyBannerTimer > 0) {
      const nowMs = performance.now();
      const shakeX = Math.sin(nowMs * 0.085) * 6.5;
      const shakeY = Math.cos(nowMs * 0.072) * 4.5;
      const alpha = Math.min(1, this.fakeNattyBannerTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(this.x + shakeX, floorY + this.y - 196 + shakeY);
      ctx.rotate(Math.sin(nowMs * 0.05) * 0.06);
      ctx.textAlign = 'center';
      ctx.font = 'italic 900 34px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText('FAKE NATTY!', 0, 0);
      ctx.fillStyle = '#e879f9';
      ctx.fillText('FAKE NATTY!', 0, 0);
      ctx.restore();
    }

    // Afterimages
    for (const img of this.afterimages) {
      ctx.save();
      ctx.globalAlpha = img.alpha * 0.55;
      ctx.translate(img.x, floorY + img.y);
      ctx.scale(img.facing * scale, scale);
      ctx.drawImage(
        this.atlasImg,
        img.frame.x, img.frame.y, img.frame.w, img.frame.h,
        -img.frame.ax, -img.frame.ay, img.frame.w, img.frame.h
      );
      ctx.restore();
    }

    const frame = this.getCurrentFrame();
    if (!frame) return;

    const animMove = this.config.moves && this.config.moves[this.anim];
    const scaleX = scale * (animMove && animMove.drawScaleX ? animMove.drawScaleX : 1);
    const scaleY = scale * (animMove && animMove.drawScaleY ? animMove.drawScaleY : 1);

    ctx.save();
    const isShocked = this.shockTimer > 0 && this.state !== 'ko';
    const isFrozen = this.freezeTimer > 0 && this.state !== 'ko';
    const shockJx = isShocked ? (Math.random() - 0.5) * 10 : (isFrozen && this.flashTimer > 0 ? (Math.random() - 0.5) * 6 : 0);
    const shockJy = isShocked ? (Math.random() - 0.5) * 7 : 0;
    ctx.translate(this.x + shockJx, floorY + this.y + shockJy);
    ctx.scale(this.facing * scaleX, scaleY);
    ctx.imageSmoothingEnabled = false;

    const isArmoredNow = Boolean(
      this.armorFlashTimer > 0
      || (this.state === 'attack' && this.currentMove?.armor && !this.moveArmorUsed
        && this.stateTimer < this.currentMove.startup + (this.currentMove.active || 0.12) * 0.55)
    );
    if (isShocked) {
      const flick = Math.floor(performance.now() / 42) % 3;
      if (flick === 0) {
        ctx.filter = 'brightness(2.5) saturate(0.2) drop-shadow(0 0 6px #38bdf8)';
      } else if (flick === 1) {
        ctx.filter = 'brightness(1.4) hue-rotate(175deg) saturate(3.2) contrast(1.4)';
      } else {
        ctx.filter = 'brightness(1.8) saturate(1.8) drop-shadow(0 0 5px #fde047)';
      }
    } else if (isFrozen) {
      ctx.filter = this.flashTimer > 0
        ? 'brightness(2.1) saturate(1.5) drop-shadow(0 0 8px #e0f2fe)'
        : 'brightness(1.22) saturate(1.35) hue-rotate(165deg) drop-shadow(0 0 6px #38bdf8)';
    } else if (this.armorFlashTimer > 0) {
      ctx.filter = 'brightness(1.55) saturate(1.4) drop-shadow(0 0 8px #f59e0b)';
    } else if (this.riskCancelFlashTimer > 0) {
      ctx.filter = 'brightness(1.4) saturate(1.25) drop-shadow(0 0 8px #38bdf8)';
    } else if (this.flashTimer > 0) {
      ctx.filter = 'brightness(2.2) saturate(0.4)';
    } else if (isArmoredNow) {
      ctx.filter = 'brightness(1.12) drop-shadow(0 0 5px #f59e0b)';
    } else if (this.burned && this.state !== 'ko') {
      ctx.filter = 'brightness(0.48) contrast(1.25) saturate(0.35) drop-shadow(0 0 5px rgba(234, 88, 12, 0.7))';
    } else if (this.invulnTimer > 0 && this.state !== 'attack' && Math.floor(performance.now() / 55) % 2 === 0) {
      ctx.globalAlpha = 0.58;
    }

    ctx.drawImage(
      this.atlasImg,
      frame.x, frame.y, frame.w, frame.h,
      -frame.ax, -frame.ay, frame.w, frame.h
    );
    ctx.restore();

    // Permanent cosmetic Burned effect (after Bruxo's Supreme)
    if (this.burned) {
      const nowMs = performance.now();
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const phase = ((nowMs * 0.0014) + i * 0.17) % 1;
        const sx = this.x + Math.sin(nowMs * 0.004 + i * 1.9) * 26;
        const sy = floorY + this.y - 26 - phase * 115;
        ctx.fillStyle = i % 2 === 0
          ? `rgba(28, 25, 23, ${(1 - phase) * 0.45})`
          : `rgba(249, 115, 22, ${(1 - phase) * 0.65})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 2 === 0 ? 7 + phase * 11 : 3.2 - phase * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Reactable Portal Fist (Bruxo special2): glowing blue warning rune during startup, giant rising fist on active
    if (this.state === 'attack' && this.currentMove?.portalFist && this.portalFistTargetX !== null) {
      const px = this.portalFistTargetX;
      const st = this.currentMove.startup || 0.56;
      const act = this.currentMove.active || 0.24;
      const nowMs = performance.now();
      ctx.save();
      if (this.stateTimer < st) {
        const prog = Math.min(1, this.stateTimer / st);
        const r = 34 + prog * 34;
        const pulse = 0.65 + 0.35 * Math.sin(nowMs * 0.032);
        const g = ctx.createRadialGradient(px, floorY - 4, 4, px, floorY - 4, r);
        g.addColorStop(0, `rgba(14, 165, 233, ${0.72 * pulse})`);
        g.addColorStop(0.6, `rgba(56, 189, 248, ${0.35 * prog})`);
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(px, floorY - 2, r, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(186, 230, 253, ${0.75 + 0.25 * prog})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px, floorY - 2, r * 0.92, r * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Rising danger pillar shimmer so players can react cleanly
        ctx.fillStyle = `rgba(56, 189, 248, ${0.12 + 0.20 * prog})`;
        ctx.fillRect(px - r * 0.45, floorY - 140 * prog, r * 0.9, 140 * prog);
      } else {
        const pAnim = this.spriteData.animations.portal_fist;
        if (pAnim && pAnim.frames.length) {
          const elapsed = this.stateTimer - st;
          const idx = Math.min(pAnim.frames.length - 1, Math.floor((elapsed / (act + 0.22)) * pAnim.frames.length));
          const pFrame = this.spriteData.frames[pAnim.frames[idx]];
          if (pFrame) {
            ctx.translate(px, floorY + 6);
            ctx.scale(this.facing * 1.15, 1.15);
            ctx.drawImage(
              this.atlasImg,
              pFrame.x, pFrame.y, pFrame.w, pFrame.h,
              -pFrame.ax, -pFrame.ay, pFrame.w, pFrame.h
            );
          }
        }
      }
      ctx.restore();
    }

    // Translucent faceted ice crystal block encasing frozen fighter!
    if (isFrozen) {
      ctx.save();
      const bx = this.x;
      const by = floorY + this.y;
      const bw = Math.max(76, (this.config.hurtboxW || 68) + 28);
      const bh = Math.max(168, (this.config.hurtboxH || 156) + 26);
      const pulse = 0.92 + 0.08 * Math.sin(performance.now() * 0.012);

      // Faceted hexagonal/crystalline ice prism polygon
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.44, by + 2);
      ctx.lineTo(bx - bw * 0.56, by - bh * 0.35);
      ctx.lineTo(bx - bw * 0.48, by - bh * 0.88);
      ctx.lineTo(bx - bw * 0.12, by - bh * 1.03);
      ctx.lineTo(bx + bw * 0.32, by - bh * 0.98);
      ctx.lineTo(bx + bw * 0.56, by - bh * 0.62);
      ctx.lineTo(bx + bw * 0.46, by + 2);
      ctx.closePath();

      const iceGrad = ctx.createLinearGradient(bx - bw * 0.5, by - bh, bx + bw * 0.5, by);
      iceGrad.addColorStop(0, 'rgba(224, 242, 254, 0.58)');
      iceGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.36)');
      iceGrad.addColorStop(1, 'rgba(14, 116, 144, 0.46)');
      ctx.fillStyle = iceGrad;
      ctx.fill();

      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 16 * pulse;
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Diagonal specular ice shine streaks
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.32, by - bh * 0.84);
      ctx.lineTo(bx + bw * 0.08, by - bh * 0.48);
      ctx.moveTo(bx - bw * 0.18, by - bh * 0.52);
      ctx.lineTo(bx + bw * 0.24, by - bh * 0.16);
      ctx.stroke();

      // Cracks appearing right before ice shatters!
      if (this.freezeTimer < 0.75) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.2, by - bh * 0.75);
        ctx.lineTo(bx + bw * 0.05, by - bh * 0.55);
        ctx.lineTo(bx - bw * 0.12, by - bh * 0.32);
        ctx.moveTo(bx + bw * 0.05, by - bh * 0.55);
        ctx.lineTo(bx + bw * 0.32, by - bh * 0.42);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Electrocution arcs crackling around shocked fighter!
    if (this.shockTimer > 0) {
      ctx.save();
      const cx = this.x;
      const cy = floorY + this.y - 86;
      const alpha = Math.min(1, this.shockTimer * 2.2);
      ctx.globalAlpha = alpha;
      for (let b = 0; b < 4; b++) {
        const ang0 = (b / 4) * Math.PI * 2 + performance.now() * 0.025;
        let px = cx + Math.cos(ang0) * (18 + Math.random() * 24);
        let py = cy + Math.sin(ang0) * (34 + Math.random() * 44);
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let s = 1; s <= 4; s++) {
          const a = ang0 + s * 0.75 + (Math.random() - 0.5) * 0.6;
          px = cx + Math.cos(a) * (20 + Math.random() * 34);
          py = cy + Math.sin(a) * (36 + Math.random() * 48);
          ctx.lineTo(px, py);
        }
        ctx.strokeStyle = b % 2 === 0 ? '#38bdf8' : '#fde047';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Attack VFX overlays (punch smear arc, ground stomp wave, rolling spin ring, electric beam, freeze aura, overhead text)
    const hasNetFreezeAura = typeof this._netFreezeAuraProg === 'number' && this._netFreezeAuraProg >= 0;
    const activeMove = (this.state === 'attack' && this.currentMove)
      ? this.currentMove
      : ((this._netElectricBeam || hasNetFreezeAura || this._netOverheadText) ? this.config.moves?.super : null);
    const inActiveVfx = Boolean(
      (this.state === 'attack' && this.currentMove && this.stateTimer >= this.currentMove.startup && this.stateTimer <= this.currentMove.startup + this.currentMove.active)
      || this._netElectricBeam
      || hasNetFreezeAura
      || this._netOverheadText
    );
    if (activeMove && inActiveVfx) {
      const m = activeMove;
      const prog = (this.currentMove && this.state === 'attack')
        ? (this.stateTimer - m.startup) / Math.max(0.01, m.active)
        : (hasNetFreezeAura ? this._netFreezeAuraProg : 0.45);
      const col = m.fxColor || this.config.accent;
      ctx.save();
      if (m.swingArc) {
        ctx.translate(this.x + this.facing * 52, floorY + this.y - 86);
        ctx.scale(this.facing, 1);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.85 * (1 - prog * 0.5);
        ctx.lineWidth = 7 * (1 - prog * 0.4);
        ctx.beginPath();
        ctx.arc(0, 0, 34 + prog * 18, -0.9, 0.85);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(4, 0, 28 + prog * 16, -0.7, 0.7);
        ctx.stroke();
      }
      if (m.groundWave && this.grounded) {
        const r = 36 + prog * 88;
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.9 * (1 - prog);
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(this.x + this.facing * 24, floorY - 2, r, 14, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (m.bounceOnHit) {
        ctx.translate(this.x, floorY + this.y - 56);
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 4;
        const rot = this.stateTimer * 24;
        ctx.beginPath();
        ctx.arc(0, 0, 56, rot, rot + Math.PI * 1.25);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 48, rot + Math.PI, rot + Math.PI * 2.1);
        ctx.stroke();
      }
      if (m.electricBeam) {
        const startX = this.x + this.facing * 72;
        const beamLen = (m.range || 350) - 24;
        const endX = startX + this.facing * beamLen;
        const beamY = floorY + this.y - 96;
        const fade = Math.min(1, (1 - prog) * 3.2 + 0.35);
        ctx.globalAlpha = fade;

        // Soft glowing plasma core along the discharge
        const grad = ctx.createLinearGradient(startX, beamY, endX, beamY);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
        grad.addColorStop(0.55, 'rgba(253, 224, 71, 0.36)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse((startX + endX) * 0.5, beamY, Math.abs(beamLen) * 0.52, 42 + Math.random() * 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // 4 crackling high-voltage jagged lightning bolts
        const segs = 11;
        for (let b = 0; b < 4; b++) {
          ctx.beginPath();
          ctx.moveTo(startX, beamY + (b - 1.5) * 9);
          for (let s = 1; s <= segs; s++) {
            const t = s / segs;
            const bx = startX + (endX - startX) * t;
            const spread = Math.sin(t * Math.PI) * (34 + b * 6);
            const by = beamY + (Math.random() - 0.5) * 2 * spread;
            ctx.lineTo(bx, by);
          }
          ctx.shadowColor = b % 2 === 0 ? '#38bdf8' : '#fde047';
          ctx.shadowBlur = 16;
          ctx.strokeStyle = b % 2 === 0 ? '#38bdf8' : '#fde047';
          ctx.lineWidth = b === 0 ? 6.5 : 4.2;
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = b === 0 ? 2.6 : 1.5;
          ctx.stroke();
        }

        // Trembling electric move name inside the lightning beam ("VAI UMA CHUPETA?")
        const label = m.shockText || m.name;
        if (label) {
          const midX = (startX + endX) * 0.5;
          const midY = beamY - 2;
          ctx.font = 'italic 900 22px Impact, "Arial Black", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const chars = Array.from(label);
          const widths = chars.map((ch) => ctx.measureText(ch).width);
          const totalW = widths.reduce((a, b) => a + b, 0);
          let cursorX = midX - totalW * 0.5;
          for (let i = 0; i < chars.length; i++) {
            const ch = chars[i];
            const cw = widths[i];
            const jx = (Math.random() - 0.5) * 5.5;
            const jy = (Math.random() - 0.5) * 7.5;
            const rot = (Math.random() - 0.5) * 0.22;
            ctx.save();
            ctx.translate(cursorX + cw * 0.5 + jx, midY + jy);
            ctx.rotate(rot);
            ctx.shadowColor = i % 2 === 0 ? '#38bdf8' : '#fde047';
            ctx.shadowBlur = 14;
            ctx.lineWidth = 5;
            ctx.strokeStyle = '#082f49';
            ctx.strokeText(ch, 0, 0);
            ctx.fillStyle = (Math.floor(performance.now() / 45) + i) % 3 === 0 ? '#ffffff' : '#fde047';
            ctx.fillText(ch, 0, 0);
            ctx.restore();
            cursorX += cw;
          }
        }
      }
      if (m.freezeAura) {
        const cx = this.x;
        const ox = this.x + this.facing * 8;
        const oy = floorY + this.y - 104;
        const maxR = m.auraMaxRadius || m.range || 235;
        const r = 48 + (maxR - 48) * Math.min(1, prog * 1.15);
        const fade = Math.min(1, (1 - prog) * 3.4 + 0.35);
        const now = performance.now() * 0.004;
        const baseAngle = this.facing === 1 ? 0 : Math.PI;
        const halfAngle = 0.54;
        const startAng = baseAngle - halfAngle;
        const endAng = baseAngle + halfAngle;

        ctx.globalAlpha = fade;
        // Expanding forward glacial cone mist
        const coneGrad = ctx.createRadialGradient(ox, oy, 10, ox, oy, r);
        coneGrad.addColorStop(0, 'rgba(224, 242, 254, 0.52)');
        coneGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.32)');
        coneGrad.addColorStop(0.86, 'rgba(186, 230, 253, 0.64)');
        coneGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.arc(ox, oy, r, startAng, endAng);
        ctx.closePath();
        ctx.fill();

        // Glowing cone side beams + leading crystalline shockwave arc
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 18;
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(ox, oy, r, startAng, endAng);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + Math.cos(startAng) * r, oy + Math.sin(startAng) * r);
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + Math.cos(endAng) * r, oy + Math.sin(endAng) * r);
        ctx.stroke();

        // Inner pulsing wave arcs inside the forward cone
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(ox, oy, r * 0.72, startAng * 0.98 + baseAngle * 0.02, endAng * 0.98 + baseAngle * 0.02);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ox, oy, r * 0.44, startAng, endAng);
        ctx.stroke();

        // Sweeping frost diamond crystals along the leading cone arc (forward only)
        const crystalCount = 7;
        for (let k = 0; k < crystalCount; k++) {
          const t = crystalCount === 1 ? 0.5 : k / (crystalCount - 1);
          const wobble = Math.sin(now * 2.2 + k * 1.3) * 0.04;
          const ang = startAng + (endAng - startAng) * t + wobble;
          const dist = r * (0.86 + 0.14 * Math.sin(now * 3 + k));
          const sx = ox + Math.cos(ang) * dist;
          const sy = oy + Math.sin(ang) * dist;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang + now * 2);
          ctx.fillStyle = k % 2 === 0 ? '#ffffff' : '#67e8f9';
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(5, 0);
          ctx.lineTo(0, 10);
          ctx.lineTo(-5, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Giant trembling letters ABOVE the character (2 clean spaced lines for crisp readability)
        const label = m.auraText || m.name;
        if (label) {
          const words = label.trim().split(/\s+/);
          const lines = words.length >= 3
            ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
            : [label];
          const baseTextY = Math.max(92, floorY + this.y - 262);
          const lineGap = 32;
          const letterGap = 4.2;

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          lines.forEach((line, li) => {
            const fontSize = li === 0 ? 24 : 28;
            ctx.font = `italic 900 ${fontSize}px "Arial Black", Impact, sans-serif`;
            const chars = Array.from(line);
            const widths = chars.map((ch) => (ch === ' ' ? fontSize * 0.42 : ctx.measureText(ch).width + letterGap));
            const totalW = widths.reduce((a, b) => a + b, 0) - letterGap;
            const lineY = baseTextY + li * lineGap;
            let cursorX = cx - totalW * 0.5;

            for (let i = 0; i < chars.length; i++) {
              const ch = chars[i];
              const cw = widths[i];
              if (ch !== ' ') {
                const jx = (Math.random() - 0.5) * 3.0;
                const jy = (Math.random() - 0.5) * 5.2;
                const rot = (Math.random() - 0.5) * 0.11;
                ctx.save();
                ctx.translate(cursorX + (cw - letterGap) * 0.5 + jx, lineY + jy);
                ctx.rotate(rot);
                ctx.lineJoin = 'round';
                ctx.shadowColor = '#0284c7';
                ctx.shadowBlur = 12;
                ctx.lineWidth = 6;
                ctx.strokeStyle = '#041826';
                ctx.strokeText(ch, 0, 0);
                ctx.shadowBlur = 0;
                ctx.fillStyle = (Math.floor(performance.now() / 65) + i + li) % 4 === 0 ? '#7dd3fc' : '#ffffff';
                ctx.fillText(ch, 0, 0);
                ctx.restore();
              }
              cursorX += cw;
            }
          });
        }
      }
      if (m.overheadText) {
        const cx = this.x;
        const words = m.overheadText.trim().split(/\s+/);
        const lines = words.length >= 3
          ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
          : [m.overheadText];
        const baseTextY = Math.max(92, floorY + this.y - 252);
        const lineGap = 32;
        const letterGap = 4.2;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        lines.forEach((line, li) => {
          const fontSize = li === 0 ? 25 : 29;
          ctx.font = `italic 900 ${fontSize}px "Arial Black", Impact, sans-serif`;
          const chars = Array.from(line);
          const widths = chars.map((ch) => (ch === ' ' ? fontSize * 0.42 : ctx.measureText(ch).width + letterGap));
          const totalW = widths.reduce((a, b) => a + b, 0) - letterGap;
          const lineY = baseTextY + li * lineGap;
          let cursorX = cx - totalW * 0.5;

          for (let i = 0; i < chars.length; i++) {
            const ch = chars[i];
            const cw = widths[i];
            if (ch !== ' ') {
              const jx = (Math.random() - 0.5) * 3.4;
              const jy = (Math.random() - 0.5) * 5.8;
              const rot = (Math.random() - 0.5) * 0.13;
              ctx.save();
              ctx.translate(cursorX + (cw - letterGap) * 0.5 + jx, lineY + jy);
              ctx.rotate(rot);
              ctx.lineJoin = 'round';
              ctx.shadowColor = '#ef4444';
              ctx.shadowBlur = 14;
              ctx.lineWidth = 6;
              ctx.strokeStyle = '#3b0707';
              ctx.strokeText(ch, 0, 0);
              ctx.shadowBlur = 0;
              ctx.fillStyle = (Math.floor(performance.now() / 55) + i + li) % 3 === 0 ? '#ffffff' : '#fde047';
              ctx.fillText(ch, 0, 0);
              ctx.restore();
            }
            cursorX += cw;
          }
        });
      }
      ctx.restore();
    }

    // P1 / P2 subtle foot indicator
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = this.slot === 1 ? '#38bdf8' : '#f43f5e';
    ctx.fillText(this.slot === 1 ? 'P1' : 'P2', this.x, floorY + 20);
    ctx.restore();
  }
}
