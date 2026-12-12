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
    this.reset(startX, facing);
  }

  reset(x = this.startX, facing = this.startFacing) {
    this.x = x;
    this.y = 0; // height above floor (0 = grounded, negative = in air)
    this.vx = 0;
    this.vy = 0;
    this.facing = facing; // 1 = right, -1 = left

    this.hp = this.config.maxHp;
    this.displayHp = this.config.maxHp;
    this.power = 100; // start with 1 bar so player can test Supers quickly! (max 300)
    this.maxPower = 300;

    this.state = 'idle'; // idle, walk, retreat, dash, crouch, jump, attack, hit, block, ko, win
    this.anim = 'idle';
    this.animTime = 0;
    this.stateTimer = 0;

    this.currentMove = null;
    this.currentMoveKey = null;
    this.moveHasHit = false;
    this.moveSpawnedProj = false;

    this.comboCount = 0;
    this.comboTimer = 0;
    this.invulnTimer = 0;
    this.flashTimer = 0;
    this.dashTimer = 0;
    this.parryGraceTimer = 0;
    this.powerUpTimer = 0;
    this.exploded = false;
    this.afterimages = [];

    // Double-tap dash tracking
    this._lastDirTap = 0;
    this._lastDirTime = 0;
    this._prevLeft = false;
    this._prevRight = false;
    this._prevButtons = {};
  }

  get grounded() {
    return this.y >= 0;
  }

  get hurtbox() {
    const h = this.state === 'crouch' ? 105 : 155;
    const w = 66;
    return {
      x: this.x - w / 2,
      y: this.y - h,
      w,
      h,
    };
  }

  get activeHitbox() {
    if (this.state !== 'attack' || !this.currentMove || this.moveHasHit) return null;
    const m = this.currentMove;
    if (m.projectile) return null; // projectile handles its own hitbox
    if (this.stateTimer < m.startup || this.stateTimer > m.startup + m.active) return null;
    const hbW = m.range;
    const hbH = m.height;
    const offsetX = m.range >= 180 ? -16 : 6;
    const x = this.facing === 1 ? this.x + offsetX : this.x - offsetX - hbW;
    const y = this.y - (m.type === 'super' ? 12 : 30) - hbH;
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
    this.power = Math.min(this.maxPower, Math.max(0, this.power + amount));
  }

  startAttack(moveKey, engine) {
    const move = this.config.moves[moveKey];
    if (!move) return false;
    if (move.powerCost && this.power < move.powerCost) return false;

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
    this.moveHasSlammed = false;
    this.setAnim(moveKey, true);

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
    this.powerUpTimer = 8.0;
    this.addPower(45);
    engine.hitStop = 0.11;
    engine.shake = 6;
    engine.audio.parry();
    engine.spawnSparks(this.x + this.facing * 24, this.y - 88, '#fde047', 22, false);
    engine.spawnSparks(this.x + this.facing * 24, this.y - 88, '#38bdf8', 12, true);
    engine.spawnFloatingText(this.x, this.y - 158, '★ PARRY! POWER UP! ★', '#fde047');
  }

  takeHit(move, attacker, engine) {
    if (this.state === 'ko' || this.invulnTimer > 0) return false;

    const dmgMult = attacker.powerUpTimer > 0 ? 1.3 : 1.0;
    const scaledDamage = Math.round(move.damage * dmgMult);

    // Check guard: holding back while grounded and not attacking/hit
    const canGuard = this.grounded &&
      (this.state === 'idle' || this.state === 'walk' || this.state === 'retreat' || this.state === 'crouch' || this.state === 'block') &&
      this._holdingBack;

    if (canGuard) {
      const ratio = move.type === 'super' ? 0.25 : move.type === 'special' ? 0.22 : 0.15;
      const chip = Math.max(move.chip || 0, Math.max(8, Math.round(scaledDamage * ratio)));
      const canChipKO = move.type === 'special' || move.type === 'super';
      this.hp = canChipKO ? Math.max(0, this.hp - chip) : Math.max(1, this.hp - chip);
      this.state = 'block';
      this.stateTimer = 0.18;
      this.vx = -this.facing * (move.knockback * 0.55);
      this.setAnim('crouch');
      this.addPower(6);
      attacker.addPower((move.powerGain || 10) * 0.4);
      engine.audio.block();
      engine.spawnSparks(this.x + this.facing * 26, this.y - 95, '#93c5fd', 10, true);
      engine.spawnFloatingText(this.x, this.y - 145, `DEFESA -${chip}`, '#93c5fd');
      engine.hitStop = 0.04;
      if (this.hp <= 0) {
        this.state = 'ko';
        this.vy = -300;
        this.vx = attacker.facing * 220;
        this.setAnim('ko', true);
        engine.onKO(attacker, this, move.type === 'super');
      }
      return true;
    }

    // Direct hit!
    this.hp = Math.max(0, this.hp - scaledDamage);
    this.flashTimer = 0.14;
    this.vx = attacker.facing * move.knockback;
    if (move.launchY) {
      this.vy = move.launchY;
    } else if (!this.grounded) {
      this.vy = -260;
    }

    attacker.comboCount += 1;
    attacker.comboTimer = 1.15;
    attacker.addPower(move.powerGain || 12);
    this.addPower(Math.round(scaledDamage * 0.14));

    const isHeavy = scaledDamage >= 80 || move.type === 'special' || move.type === 'super';
    if (isHeavy) {
      engine.audio.hitHeavy();
      engine.shake = move.type === 'super' ? 16 : 9;
      engine.hitStop = move.type === 'super' ? 0.12 : 0.075;
    } else {
      engine.audio.hitLight();
      engine.shake = 4;
      engine.hitStop = 0.045;
    }

    const sparkColor = move.fxColor || (isHeavy ? '#fbbf24' : '#ffffff');
    engine.spawnSparks(this.x - attacker.facing * 18, this.y - 95, sparkColor, isHeavy ? 18 : 10, false);
    engine.spawnHitSplashes(this.x - attacker.facing * 10, this.y - 114, attacker.facing, scaledDamage);

    if (this.hp <= 0) {
      this.state = 'ko';
      this.vy = -340;
      this.vx = attacker.facing * 260;
      this.setAnim('ko', true);
      engine.onKO(attacker, this, move.type === 'super');
    } else {
      this.state = 'hit';
      this.stateTimer = move.hitstun || 0.25;
      this.setAnim('hit', true);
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

    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.flashTimer > 0) this.flashTimer -= dt;
    if (this.parryGraceTimer > 0) this.parryGraceTimer -= dt;
    if (this.powerUpTimer > 0) this.powerUpTimer = Math.max(0, this.powerUpTimer - dt);
    const spdMult = this.powerUpTimer > 0 ? 1.18 : 1.0;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    // Update afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= dt * 3.8;
      if (this.afterimages[i].alpha <= 0) this.afterimages.splice(i, 1);
    }

    // Advance animation clock
    this.animTime += dt;

    // Track newly pressed buttons
    const pressed = {};
    for (const k of ['light', 'heavy', 'kick', 'special1', 'special2', 'super', 'up']) {
      pressed[k] = Boolean(input[k] && !this._prevButtons[k]);
      this._prevButtons[k] = Boolean(input[k]);
    }

    // Holding back detection (relative to opponent)
    const movingBack = (this.facing === 1 && input.left) || (this.facing === -1 && input.right);
    const movingFwd = (this.facing === 1 && input.right) || (this.facing === -1 && input.left);
    this._holdingBack = movingBack;

    // Auto-face opponent when neutral on ground
    if (this.grounded && (this.state === 'idle' || this.state === 'walk' || this.state === 'retreat' || this.state === 'crouch')) {
      if (opponent.x > this.x + 8) this.facing = 1;
      else if (opponent.x < this.x - 8) this.facing = -1;
    }

    // Double-tap dash detection
    const now = performance.now();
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
      this.vx *= Math.pow(0.05, dt);
    } else if (this.state === 'hit' || this.state === 'block') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.02, dt);
      if (this.stateTimer <= 0 && this.grounded) {
        this.state = 'idle';
        this.setAnim('idle');
      }
    } else if (this.state === 'attack') {
      this.stateTimer += dt;
      const m = this.currentMove;
      const total = m.startup + m.active + m.recovery;
      const inActive = this.stateTimer >= m.startup && this.stateTimer <= m.startup + m.active;

      // Sustained rolling / flying charge velocity (e.g. Kazan Rolling Ball!)
      if (m.sustainDashX && inActive && !this.moveHasHit) {
        this.vx = this.facing * m.sustainDashX;
        if (this.grounded && Math.random() < 0.55) {
          engine.spawnDust(this.x - this.facing * 24, 0, -this.facing);
        }
      }

      // Spawn afterimages during specials/supers/rolls
      if ((m.type === 'super' || m.dashX || m.sustainDashX) && Math.random() < 0.48) {
        this._pushAfterimage(m.fxColor || this.config.accent);
      }

      // Spawn projectile at startup end
      if (m.projectile && !this.moveSpawnedProj && this.stateTimer >= m.startup) {
        this.moveSpawnedProj = true;
        engine.spawnProjectile(this, m.projectile);
      }

      // Friction during recovery (or after bounce)
      if ((!m.dashX && !m.sustainDashX) || !inActive || this.moveHasHit) {
        this.vx *= Math.pow(0.03, dt);
      }

      // Cancel light into special/super on hit (KOF cancel!)
      if (canAct && this.moveHasHit && m.type === 'mid' && this.grounded) {
        if (pressed.super && this.power >= 100) this.startAttack('super', engine);
        else if (pressed.special1) this.startAttack('special1', engine);
        else if (pressed.special2) this.startAttack('special2', engine);
      }

      if (this.stateTimer >= total && (this.grounded || this.currentMoveKey === 'jump_kick')) {
        this.state = this.grounded ? 'idle' : 'jump';
        this.currentMove = null;
        this.currentMoveKey = null;
        this.setAnim(this.grounded ? 'idle' : 'jump');
      }
    } else if (this.state === 'dash') {
      this.dashTimer -= dt;
      if (Math.random() < 0.5) this._pushAfterimage('#ffffff');
      if (canAct) {
        if (pressed.super && this.power >= 100) this.startAttack('super', engine);
        else if (pressed.special1) this.startAttack('special1', engine);
        else if (pressed.special2) this.startAttack('special2', engine);
        else if (pressed.heavy) this.startAttack('heavy', engine);
        else if (pressed.kick) this.startAttack('kick', engine);
        else if (pressed.light) this.startAttack('light', engine);
      }
      if (this.dashTimer <= 0) {
        this.state = 'idle';
        this.vx = 0;
        this.parryGraceTimer = 0.08;
        this.setAnim('idle');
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
        if (pressed.light || pressed.heavy || pressed.kick) {
          this.startAttack('jump_kick', engine);
        }
      } else {
        // Attack inputs take priority
        if (pressed.super && this.power >= 100) {
          this.startAttack('super', engine);
        } else if (pressed.special2) {
          this.startAttack('special2', engine);
        } else if (pressed.special1) {
          this.startAttack('special1', engine);
        } else if (pressed.heavy) {
          this.startAttack('heavy', engine);
        } else if (pressed.kick) {
          this.startAttack('kick', engine);
        } else if (pressed.light) {
          this.startAttack('light', engine);
        } else if (triggerDash !== 0) {
          this.state = 'dash';
          this.dashTimer = 0.24;
          this.vx = triggerDash * this.config.dashSpeed * spdMult;
          this.setAnim(triggerDash === this.facing ? 'dash' : 'retreat', true);
          engine.audio.dash();
          engine.spawnDust(this.x, 0, -triggerDash);
        } else if (pressed.up) {
          this.state = 'jump';
          this.vy = -this.config.jumpForce;
          this.vx = input.right ? this.config.walkSpeed * 1.15 * spdMult : input.left ? -this.config.walkSpeed * 1.15 * spdMult : 0;
          this.setAnim('jump', true);
          engine.audio.jump();
          engine.spawnDust(this.x, 0, 0);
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

    // Physics integration
    this.x += this.vx * dt;
    if (!this.grounded || this.vy < 0) {
      this.y += this.vy * dt;
      this.vy += GRAVITY * dt;
      if (this.y >= 0) {
        this.y = 0;
        this.vy = 0;
        if (this.state === 'attack' && this.currentMove && this.currentMove.slamOnLand && !this.moveHasSlammed) {
          this.moveHasSlammed = true;
          engine.spawnGroundSlam(this.x + this.facing * 16, this.currentMove.type === 'super');
        }
        if (this.state === 'jump' || (this.state === 'attack' && this.currentMoveKey === 'jump_kick')) {
          this.state = 'idle';
          this.currentMove = null;
          this.currentMoveKey = null;
          this.setAnim('idle');
          engine.spawnDust(this.x, 0, 0);
        }
      }
    }

    // Arena walls
    this.x = Math.max(70, Math.min(engine.stageWidth - 70, this.x));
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

    ctx.save();
    ctx.translate(this.x, floorY + this.y);
    ctx.scale(this.facing * scale, scale);
    ctx.imageSmoothingEnabled = false;

    if (this.flashTimer > 0) {
      ctx.filter = 'brightness(2.2) saturate(0.4)';
    }

    ctx.drawImage(
      this.atlasImg,
      frame.x, frame.y, frame.w, frame.h,
      -frame.ax, -frame.ay, frame.w, frame.h
    );
    ctx.restore();

    // Attack VFX overlays (punch smear arc, ground stomp wave, rolling spin ring)
    if (this.state === 'attack' && this.currentMove) {
      const m = this.currentMove;
      if (this.stateTimer >= m.startup && this.stateTimer <= m.startup + m.active) {
        const prog = (this.stateTimer - m.startup) / Math.max(0.01, m.active);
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
        ctx.restore();
      }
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
