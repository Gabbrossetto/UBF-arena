// Arcade CPU AI with 3 difficulty tiers: 'easy', 'normal', 'snk'
export class FighterAI {
  constructor(difficulty = 'normal') {
    this.difficulty = difficulty;
    this.decisionTimer = 0;
    this.currentAction = null;
    this.actionHold = 0;
    this._techRolled = false;
  }

  getInput(dt, self, opp) {
    const input = {
      left: false, right: false, up: false, down: false,
      light: false, heavy: false, kick: false,
      special1: false, special2: false, super: false,
      throw: false, sub: false,
    };

    const dist = Math.abs(opp.x - self.x);
    const dirToOpp = opp.x >= self.x ? 1 : -1;

    const cfg = {
      easy:   { react: 0.34, blockChance: 0.22, aggro: 0.38, superChance: 0.25, subChance: 0.08 },
      normal: { react: 0.20, blockChance: 0.48, aggro: 0.62, superChance: 0.55, subChance: 0.22 },
      snk:    { react: 0.11, blockChance: 0.72, aggro: 0.82, superChance: 0.85, subChance: 0.42 },
    }[this.difficulty] || { react: 0.20, blockChance: 0.48, aggro: 0.62, superChance: 0.55, subChance: 0.22 };

    if (self.state === 'grabbed') {
      this.actionHold = 0;
      if (!this._techRolled) {
        this._techRolled = true;
        const techProb = this.difficulty === 'snk' ? 0.28 : (this.difficulty === 'normal' ? 0.12 : 0);
        if (Math.random() < techProb) {
          input.throw = true;
        }
      }
      return input;
    }
    this._techRolled = false;

    // Tactical Substitution Escape when caught in a multi-hit combo (cannot escape while frozen!)
    if (self.subCharges >= 1 && self.subCooldown <= 0 && self.freezeTimer <= 0
        && self.state === 'hit' && opp.comboCount >= 2) {
      this.decisionTimer -= dt;
      if (this.decisionTimer <= 0) {
        this.decisionTimer = cfg.react * 1.1;
        if (Math.random() < cfg.subChance) {
          input.sub = true;
          this.actionHold = 0;
          return input;
        }
      }
    }

    // Hold ongoing movement/guard action
    if (this.actionHold > 0) {
      this.actionHold -= dt;
      if (this.currentAction === 'approach') {
        if (dirToOpp === 1) input.right = true; else input.left = true;
      } else if (this.currentAction === 'jump_approach') {
        input.up = true;
        if (dirToOpp === 1) input.right = true; else input.left = true;
      } else if (this.currentAction === 'retreat' || this.currentAction === 'block') {
        if (dirToOpp === 1) input.left = true; else input.right = true;
      } else if (this.currentAction === 'crouch_block') {
        input.down = true;
        if (dirToOpp === 1) input.left = true; else input.right = true;
      }
      return input;
    }

    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) return input;
    this.decisionTimer = cfg.react * (0.7 + Math.random() * 0.6);

    // Defensive reaction if opponent is attacking nearby (Overhead / Low aware)
    if (opp.state === 'attack' && dist < 210 && Math.random() < cfg.blockChance) {
      if (!opp.grounded) {
        this.currentAction = 'block';
      } else if (opp.currentMove && opp.currentMove.type === 'low') {
        const lowReact = this.difficulty === 'snk' ? 0.88 : (this.difficulty === 'normal' ? 0.65 : 0.35);
        this.currentAction = Math.random() < lowReact ? 'crouch_block' : 'block';
      } else {
        this.currentAction = Math.random() < 0.35 ? 'crouch_block' : 'block';
      }
      this.actionHold = 0.28;
      return input;
    }

    // Anti-air if opponent jumps in close
    if (!opp.grounded && dist < 135 && Math.random() < cfg.aggro * 0.7) {
      input.special2 = true;
      return input;
    }

    // Unleash Desperation Move when power is available!
    if (self.power >= 100 && dist < 240 && Math.random() < cfg.superChance * 0.35) {
      input.super = true;
      return input;
    }

    // Close range combat
    if (dist < 115) {
      const r = Math.random();
      if (r < cfg.aggro) {
        const pick = Math.random();
        if (pick < 0.30) input.light = true;
        else if (pick < 0.56) input.kick = true;
        else if (pick < 0.78) input.heavy = true;
        else if (pick < 0.90) input.special2 = true;
        else input.special1 = true;
      } else {
        this.currentAction = 'retreat';
        this.actionHold = 0.25;
      }
      return input;
    }

    // Mid range (115 - 260)
    if (dist < 260) {
      const r = Math.random();
      if (r < 0.36 * cfg.aggro) {
        input.special1 = true;
      } else if (r < 0.52 * cfg.aggro) {
        input.up = true;
        if (dirToOpp === 1) input.right = true; else input.left = true;
        const wc = self.config.weightClass;
        const hopProb = wc === 'light' ? 0.65 : (wc === 'heavy' ? 0.30 : 0.50);
        if (Math.random() >= hopProb) {
          this.currentAction = 'jump_approach';
          this.actionHold = 0.16;
        }
      } else if (r < 0.85) {
        this.currentAction = 'approach';
        this.actionHold = 0.28;
      } else {
        this.currentAction = 'retreat';
        this.actionHold = 0.22;
      }
      return input;
    }

    // Far range: zone with special1 or close distance
    if (self.config.archetype === 'zoner' && Math.random() < 0.45) {
      input.special1 = true;
    } else {
      this.currentAction = 'approach';
      this.actionHold = 0.38;
    }
    return input;
  }
}
