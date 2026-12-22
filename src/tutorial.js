// Interactive Tutorial System with Ragdoll Dummy Instructor & Undertale-Style Typewriter Dialogue
import { ROSTER, getFighterClass } from './roster.js?v=113';

const STORAGE_KEY = 'kof_tutorial_done_v1';

export function loadCompletedLessons() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch (_) {
    return new Set();
  }
}

export function saveCompletedLesson(id) {
  const set = loadCompletedLessons();
  set.add(id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  } catch (_) {}
  return set;
}

// Detailed tactical guides for each fighter's individual tutorial (per-step coaching!)
const CHAR_TUTORIAL_GUIDES = {
  stinky: {
    intro: '* PANO DE PIA (Leve · Rushdown)! Ele corre muito, faz chain rápido (J→L/K) e pressiona no canto. Passo 1: jogue a Bateria Aérea (U) — ela volta como bumerangue!',
    stepTips: {
      special1: '* Boa!! A Bateria (U) controla espaço e volta batendo. Passo 2: use Sobras do Almoço (I) — ótimo anti-aéreo que sobe lançando o rival pro ar!',
      special2: '* Mandou bem!! Agora feche com chave de ouro — Passo 3: acerte o SUPER "VAI UMA CHUPETA?" (O ou Espaço) para eletrocutar de longe!',
      super: '* ZZZAP!! Raio de bateria perfeito! Agora use J→L→I ou Bateria + Dash para sufocar os rivais!',
    },
  },
  kazan: {
    intro: '* KAZAN-SAMA (Pesado · Tanque)! Ele tem 🛡 SUPER ARMOR no Forte (K), Esp.1 (U) e Esp.2 (I), aguentando 1 golpe sem parar! Passo 1: acerte a Bola Giratória (U)!',
    stepTips: {
      special1: '* PESADO!! A Bola Giratória (U) atravessa a tela com Armor e quica no bloqueio. Passo 2: acerte o Salto Sísmico (I) para esmagar o chão e lançar o rival!',
      special2: '* TERREMOTO!! Agora o golpe final — Passo 3: solte o SUPER "BARRIGADA SUPREMA" (O ou Espaço) para atravessar tudo com impacto absurdo!',
      super: '* BOOOM!! Com Kazan, use o Armor no Forte/Especiais para atravessar ataques leves e punir pesado no canto!',
    },
  },
  ratmaster: {
    intro: '* O DOMADOR DE RATOS (Leve · Zoner)! Mantenha distância e controle a arena! Passo 1: lance o Rato Teleguiado (U) — ele vai e volta em arco pra travar o rival!',
    stepTips: {
      special1: '* Isso!! O Rato (U) força o rival a pular. Passo 2: quando ele chegar perto ou pular, corte com o Gancho (I) para jogar pro alto!',
      special2: '* Na mosca!! Agora Passo 3: invoque o SUPER "RATO ESPIRITUAL" (O ou Espaço) — ele perfura projéteis e atravessa a tela inteira!',
      super: '* ESPETACULAR!! Jogue de longe com o Rato (U), corte pulos com Gancho (I) e finalize com o Rato Espiritual!',
    },
  },
  longneck: {
    intro: '* REFLUXO-MAN / SECÃO (Leve · Footsie)! Rei do alcance! Use Chute (L) por baixo e puna de longe. Passo 1: estique o pescoço com Pescoçada Elástica (U)!',
    stepTips: {
      special1: '* QUE ALCANCE!! A Pescoçada (U) pune qualquer erro de longe (só cuidado com rivais agachados!). Passo 2: use Cabeçada Celeste (I) para derrubar quem pular!',
      special2: '* PERFEITO!! Agora Passo 3: libere o SUPER "FÚRIA DO PESCOÇO" (O ou Espaço) para explodir o rival com energia!',
      super: '* BRABO DEMAIS!! Mantenha média distância, misture o Chute baixo (L) com a Pescoçada (U) e puna pulos com (I)!',
    },
  },
  jobson: {
    intro: '* O TRICOLOR-JUDAICO (Pesado · Zoner)! Tem 🛡 SUPER ARMOR no Forte (K) e na Enterrada (I)! Passo 1: arremesse a Bola de Basquete (U) para controlar o chão!',
    stepTips: {
      special1: '* CESTA!! O Basquete (U) volta como bumerangue e força o rival a pular. Passo 2: acerte a Enterrada Ascendente (I) com Armor para punir de perto ou no ar!',
      special2: '* ENTERRADA MONSTRA!! Agora Passo 3: lance o SUPER "ESTRELA DE DAVI GIGANTE" (O ou Espaço) — gigante e perfurante!',
      super: '* IMORTAL!! Controle o neutro com a bola (U), use o Armor do Forte (K) / Enterrada (I) de perto e feche com a Estrela!',
    },
  },
  superautista: {
    intro: '* SUPER AUTISTA (Médio · Tático)! Tem Anti-Air reforçado (+12% dano no ar)! Passo 1: jogue o Cordão Bumerangue (U) — ele bate na ida E na volta!',
    stepTips: {
      special1: '* Hiperfoco total!! O Cordão (U) dá 2 hits se pegar voltando. Passo 2: acerte o Gancho Sensorial (I), seu anti-aéreo confiável!',
      special2: '* EXCELENTE!! Agora Passo 3: chegue perto e ative o SUPER "CONTATO VISUAL PROIBIDO" (O ou Espaço) para CONGELAR o rival e combar livre!',
      super: '* CONGELADO!! Quando o rival virar bloco de gelo no SUPER, você tem quase 3 segundos grátis pra encaixar seu maior combo!',
    },
  },
  kadu: {
    intro: '* CARL BIGHOUSE (Médio · Pressão)! Luta junto com a esposa em média distância! Passo 1: dispare o Xingo Explosivo (U) para abrir espaço!',
    stepTips: {
      special1: '* Que bronca!! O Xingo (U) é ótimo pra pressionar em média distância. Passo 2: acerte o Gancho da Lata (I) — seu anti-aéreo com bônus da classe Média!',
      special2: '* NO QUEIXO!! Agora Passo 3: solte o SUPER "VAI EMBORA DAQUI" (O ou Espaço) para avançar varrendo o rival até o canto!',
      super: '* MANDOU PRA FORA!! Use os golpes longos da Doutora (J/L) no neutro, pressione com Xingo (U) e puna com o SUPER!',
    },
  },
  trespernas: {
    intro: '* 3 PERNAS (Médio · Chutador)! Ele tem uma terceira perna que dá alcance extra no Chute (L)! Passo 1: lance o Saque Viagem (U) — uma bola de vôlei em linha reta!',
    stepTips: {
      special1: '* SAQUE!! A bola (U) controla o espaço. Passo 2: acerte a Cortada Ascendente (I), seu anti-aéreo confiável!',
      special2: '* CORTADA!! Agora Passo 3: solte o SUPER \"SAQUE DE FOGO\" (O ou Espaço) — uma bola flamejante gigante que atravessa tudo!',
      super: '* ACE!! Use o Chute da Terceira Perna (L) no meio, a bola (U) de longe e a Cortada (I) contra pulos!',
    },
  },
  motohacker: {
    intro: '* O MOTOHACKER (Médio · Mobilidade)! Acelera de moto, defende com a bag e arremessa pizza! Passo 1: jogue a Entrega Expressa (U)!',
    stepTips: {
      special1: '* PEDIDO ENTREGUE!! A caixa de pizza (U) pressiona de longe. Passo 2: suba no Grau Ascendente (I) para pegar quem pular!',
      special2: '* NO GRAU!! Agora Passo 3: execute o SUPER \"HACKEAMENTO FATAL\" (O ou Espaço) — abre o terminal, avança, teleporta atrás e dá o soco elétrico!',
      super: '* SISTEMA INVADIDO!! Use o Zerinho 360° (L) por baixo, a Entrega (U) no neutro e o Grau (I) como anti-aéreo!',
    },
  },
};

export function getTutorialLessons() {
  const core = [
    {
      id: 'basics_dash',
      category: 'core',
      badge: 'BÁSICO',
      title: 'Movimentação & Dash',
      shortDesc: 'Domine o avanço rápido e aproximação.',
      dummyBehavior: 'stand',
      goal: { type: 'dash', target: 2, label: 'Execute 2 Dashes (2x Frente ou 2x Trás)' },
      introText: '* Oi! Eu sou o Boneco de Treino! Aperte 2x Frente (D,D) ou 2x Trás (A,A) para dar um DASH rápido!',
      passText: '* Boa!! Dash é essencial para encurtar distância e pressionar no canto. Pode ir pra próxima!',
    },
    {
      id: 'basics_combo',
      category: 'core',
      badge: 'BÁSICO',
      title: 'Combo Básico (Cancel)',
      shortDesc: 'Conecte golpes normais em especiais.',
      dummyBehavior: 'stand',
      goal: { type: 'combo', target: 1, minHits: 2, label: 'Acerte um Combo de 2+ golpes (ex: J → U ou K → I)' },
      introText: '* Hora de bater em mim! Acerte um golpe normal (J/K/L) e cancele direto num Especial (U/I) para fazer um combo!',
      passText: '* AI! Esse combo doeu até no meu enchimento de algodão! Mandou muito bem!',
    },
    {
      id: 'basics_guard',
      category: 'core',
      badge: 'BÁSICO',
      title: 'Defesa Alta & Baixa',
      shortDesc: 'Bloqueie golpes segurando Trás ou ↓+Trás.',
      dummyBehavior: 'attack_mix',
      goal: { type: 'block', target: 2, label: 'Defenda 2 ataques do Boneco (Trás / ↓+Trás)' },
      introText: '* Vou te atacar! Segure TRÁS para defender em pé, ou ABAIXO+TRÁS para defender rasteiras!',
      passText: '* Defesa sólida! Lembre: agachado defende baixos, mas toma voadora (Overhead)!',
    },
    {
      id: 'adv_counter',
      category: 'core',
      badge: 'AVANÇADO',
      title: 'Contra-Ataque (Counter Hit)',
      shortDesc: 'Hitstop extra (+3f), faíscas e combo maior.',
      dummyBehavior: 'slow_heavy',
      goal: { type: 'counter', target: 1, label: 'Acerte 1 ★ COUNTER! no startup do golpe do Boneco' },
      introText: '* Vou preparar um golpe bem lento! Me acerte no meio do arranque para dar COUNTER (+25% dano e hitstop extra)!',
      passText: '* CRACK!! Sentiu esse congelamento? O Counter Hit dá tempo extra pra encaixar um combo maior!',
    },
    {
      id: 'adv_risk_cancel',
      category: 'core',
      badge: 'AVANÇADO',
      title: 'Risk Cancel & Drive Cancel',
      shortDesc: 'Cancele a recuperação de qualquer golpe por 50% barra (Q / J+K): neutro = seguro, Frente+Q = ataque!',
      dummyBehavior: 'block_all',
      goal: {
        type: 'riskCancel',
        target: 2,
        label: 'Faça 2 Cancelamentos (aperte Q ou J+K durante um golpe K/U — tente 1 neutro e 1 segurando Frente!)',
      },
      introText: '* RISK CANCEL gasta só 50% barra! Bata em mim com K ou U enquanto eu defendo e aperte Q (ou J+K) NO MEIO do golpe: neutro = RISK CANCEL (fica seguro); segurando FRENTE = DRIVE CANCEL (avança pra combar)!',
      progressText: '* ISSO!! Viu como o tempo travou e você cancelou o golpe na hora? Faça mais 1 vez (tente segurar FRENTE + Q pro DRIVE CANCEL ofensivo)!',
      passText: '* PERFEITO!! Use RISK CANCEL (Q neutro) quando errar ou o rival defender um Especial inseguro, e DRIVE CANCEL (Frente+Q) no acerto para estender combos!',
    },
    {
      id: 'adv_parry',
      category: 'core',
      badge: 'AVANÇADO',
      title: 'Dash Parry em Projétil',
      shortDesc: 'Atravesse projéteis com Dash para ganhar +18% dano.',
      dummyBehavior: 'shoot_proj',
      goal: { type: 'parry', target: 1, label: 'Ative 1 ★ PARRY dando Dash no botão do Boneco' },
      introText: '* Lá vai meu botão azul! Dê um DASH (2x Frente) atravessando o projétil bem na hora para ativar PARRY!',
      passText: '* INCRÍVEL!! Você absorveu o projétil, ganhou barra e +18% de dano por 5 segundos!',
    },
    {
      id: 'adv_antiair',
      category: 'core',
      badge: 'AVANÇADO',
      title: 'Anti-Aéreo (Especial 2)',
      shortDesc: 'Derrube adversários que pulam em você.',
      dummyBehavior: 'jump_in',
      goal: { type: 'antiAir', target: 1, label: 'Acerte 1 Anti-Aéreo com Esp.2 (I) no Boneco no ar' },
      introText: '* Vou pular pra cima de você! Espere eu sair do chão e solte seu Especial 2 (I) para me derrubar no ar!',
      passText: '* DIRETO NO QUEIXO! O Esp.2 tem invencibilidade contra ataques aéreos — perfeito contra quem só pula!',
    },
    {
      id: 'adv_max_super',
      category: 'core',
      badge: 'AVANÇADO',
      title: 'MAX Mode & SUPER',
      shortDesc: 'Ative a aura MAX e finalize com SUPER (O / Espaço).',
      dummyBehavior: 'stand',
      goal: { type: 'superHit', target: 1, label: 'Acerte seu golpe SUPER (O ou Espaço) no Boneco' },
      introText: '* Sua barra tá cheia! Aperte Q no neutro pro MAX Mode (+20% dano) e mande seu SUPER (O ou Espaço) em mim!',
      passText: '* KABOOOM!! Meus botões voaram longe! No MAX Mode você também pode cancelar Especiais direto no SUPER!',
    },
    {
      id: 'adv_sub',
      category: 'core',
      badge: 'DEFESA',
      title: 'Escape / Substituição (SUB)',
      shortDesc: 'Teleporte para trás do rival quando estiver apanhando.',
      dummyBehavior: 'attack_light',
      goal: { type: 'sub', target: 1, label: 'Use Escape (Shift / P / botão SUB) ao levar golpe' },
      introText: '* Deixe eu te acertar um tapinha e aperte SHIFT ou P (botão SUB) para teleportar atrás de mim numa nuvem!',
      passText: '* SUMIU! Cada lutador tem 3 cargas de Escape que recarregam devagar. Use para sair de combos no canto!',
    },
    {
      id: 'adv_weight',
      category: 'core',
      badge: 'CLASSES',
      title: 'Classes: Leve, Médio e Pesado',
      shortDesc: 'Teste Super Armor (Pesado), Anti-Air (Médio) ou Chain (Leve).',
      dummyBehavior: 'weight_dynamic',
      goal: { type: 'weightClass', target: 1, label: 'Ative a habilidade da classe do seu lutador!' },
      introText: '* Cada peso tem uma mecânica única! Pesados têm 🛡 ARMOR no Forte; Médios têm Anti-Air bônus no Esp.2; Leves têm Chain (J→L/K)!',
      passText: '* PERFEITO!! Dominar o peso do seu lutador muda totalmente o ritmo da luta!',
    },
  ];

  const charLessons = ROSTER.map((char) => {
    const cls = getFighterClass(char);
    const guide = CHAR_TUTORIAL_GUIDES[char.id];
    const hasArmor = Boolean(char.moves.heavy?.armor || char.moves.special1?.armor || char.moves.special2?.armor);
    const armorTip = hasArmor ? ' Ele tem 🛡 SUPER ARMOR em golpes pesados!' : '';
    return {
      id: `char_${char.id}`,
      category: 'character',
      charId: char.id,
      badge: cls.label,
      title: char.name,
      shortDesc: `${char.subtitle} · ${cls.tag}`,
      dummyBehavior: 'stand',
      goal: {
        type: 'charMoves',
        steps: [
          { key: 'special1', name: `Esp.1 (U): ${char.moves.special1.name}` },
          { key: 'special2', name: `Esp.2 (I): ${char.moves.special2.name}` },
          { key: 'super',    name: `SUPER (O): ${char.moves.super.name}` },
        ],
        label: `Acerte Esp.1 (${char.moves.special1.name}), Esp.2 (${char.moves.special2.name}) e SUPER!`,
      },
      introText: guide?.intro || `* Treino de ${char.name} (${cls.ptLabel})!${armorTip} Acerte em mim: Esp.1 (U), Esp.2 (I) e o SUPER (O/Espaço)!`,
      stepTips: guide?.stepTips || null,
      passText: guide?.stepTips?.super || `* EXCELENTE!! Você dominou o kit completo de ${char.name}! Pode escolher outro lutador ou lição!`,
    };
  });

  return [...core, ...charLessons];
}

export class TutorialController {
  constructor(lesson, p1Config, onStateChange) {
    this.lesson = lesson;
    this.p1Config = p1Config;
    this.onStateChange = onStateChange;

    this.passed = false;
    this.progress = 0;
    this.target = lesson.goal.target || (lesson.goal.steps ? lesson.goal.steps.length : 1);
    this.stepsDone = new Set();

    // Dummy scripted behavior timer
    this._actionTimer = 0.85;
    this._phase = 0;
    this._holdAction = null;
    this._holdTimer = 0;

    // Undertale-style typewriter speech state
    this.fullText = '';
    this.shownChars = 0;
    this._charTimer = 0;
    this._charDelay = 0.028;
    this._voiceTick = 0;

    this.setDialogue(this._resolveIntroText());
  }

  _resolveIntroText() {
    if (this.lesson.id === 'adv_weight') {
      const wc = this.p1Config?.weightClass || 'medium';
      if (wc === 'heavy') {
        return '* Seu lutador é PESADO! Vou te atacar — solte FORTE (K) bem na hora para absorver meu golpe com 🛡 SUPER ARMOR!';
      }
      if (wc === 'light') {
        return '* Seu lutador é LEVE! Acerte um LEVE (J) e emende direto no CHUTE (L) ou FORTE (K) para fazer um Chain Rápido!';
      }
      return '* Seu lutador é MÉDIO! Vou pular em você — aperte Esp.2 (I) para acertar o Anti-Air reforçado (+12% dano)!';
    }
    return this.lesson.introText;
  }

  getDynamicObjectiveLabel() {
    if (this.lesson.id === 'adv_weight') {
      const wc = this.p1Config?.weightClass || 'medium';
      if (wc === 'heavy') return 'Absorva 1 golpe com 🛡 SUPER ARMOR (aperte K quando o Boneco atacar)';
      if (wc === 'light') return 'Faça 1 Chain Rápido de Leve (acerte J e cancele direto em L ou K)';
      return 'Acerte 1 ★ ANTI-AIR! com Esp.2 (I) no Boneco no ar';
    }
    return this.lesson.goal.label;
  }

  setDialogue(text) {
    this.fullText = text || '';
    this.shownChars = 0;
    this._charTimer = 0;
    this._voiceTick = 0;
  }

  getVisibleText() {
    return this.fullText.slice(0, this.shownChars);
  }

  isTypingDone() {
    return this.shownChars >= this.fullText.length;
  }

  getStatusSnapshot() {
    return {
      lesson: this.lesson,
      passed: this.passed,
      progress: this.progress,
      target: this.target,
      objectiveLabel: this.getDynamicObjectiveLabel(),
      steps: this.lesson.goal.steps
        ? this.lesson.goal.steps.map((s) => ({ ...s, done: this.stepsDone.has(s.key) }))
        : null,
    };
  }

  _notify() {
    if (this.onStateChange) this.onStateChange(this.getStatusSnapshot());
  }

  _markPass(engine) {
    if (this.passed) return;
    this.passed = true;
    this.progress = this.target;
    saveCompletedLesson(this.lesson.id);
    if (engine?.audio?.tutorialPass) engine.audio.tutorialPass();
    this.setDialogue(this.lesson.passText);
    this._notify();
  }

  onEvent(type, payload = {}, engine = null) {
    if (this.passed) return;
    const g = this.lesson.goal;

    if (g.type === 'dash' && type === 'dash') {
      this.progress = Math.min(this.target, this.progress + 1);
      if (this.progress >= this.target) this._markPass(engine);
      else this._notify();
    } else if (g.type === 'combo' && type === 'combo' && (payload.hits || 0) >= (g.minHits || 2)) {
      this._markPass(engine);
    } else if (g.type === 'block' && type === 'block') {
      this.progress = Math.min(this.target, this.progress + 1);
      if (this.progress >= this.target) this._markPass(engine);
      else this._notify();
    } else if (g.type === 'counter' && type === 'counter') {
      this._markPass(engine);
    } else if (g.type === 'riskCancel' && type === 'riskCancel') {
      this.progress = Math.min(this.target, this.progress + 1);
      if (this.progress >= this.target) {
        this._markPass(engine);
      } else {
        if (this.lesson.progressText) this.setDialogue(this.lesson.progressText);
        if (engine?.audio?.menuConfirm) engine.audio.menuConfirm();
        this._notify();
      }
    } else if (g.type === 'parry' && type === 'parry') {
      this._markPass(engine);
    } else if (g.type === 'antiAir' && type === 'antiAir') {
      this._markPass(engine);
    } else if (g.type === 'superHit' && type === 'moveHit' && payload.moveKey === 'super') {
      this._markPass(engine);
    } else if (g.type === 'sub' && type === 'sub') {
      this._markPass(engine);
    } else if (g.type === 'weightClass') {
      const wc = this.p1Config?.weightClass || 'medium';
      if ((wc === 'heavy' && type === 'armor')
          || (wc === 'light' && type === 'lightChain')
          || (wc === 'medium' && type === 'antiAir')) {
        this._markPass(engine);
      }
    } else if (g.type === 'charMoves' && type === 'moveHit' && payload.moveKey) {
      const match = g.steps.find((s) => s.key === payload.moveKey);
      if (match && !this.stepsDone.has(match.key)) {
        this.stepsDone.add(match.key);
        this.progress = this.stepsDone.size;
        if (this.progress >= this.target) {
          this._markPass(engine);
        } else {
          if (engine?.audio?.menuConfirm) engine.audio.menuConfirm();
          // Give live tactical coaching for the next remaining move!
          if (this.lesson.stepTips && this.lesson.stepTips[match.key]) {
            this.setDialogue(this.lesson.stepTips[match.key]);
          }
          this._notify();
        }
      }
    }
  }

  update(dt, p1, p2, engine) {
    // Keep both players alive & topped up on power so player can practice freely
    if (p1.hp < p1.maxHp * 0.45) p1.hp = p1.maxHp;
    if (p2.hp < p2.maxHp * 0.35) p2.hp = p2.maxHp;
    if (p1.power < 150) p1.power = Math.min(300, p1.power + 120 * dt);
    if (p1.subCharges < 1.5) p1.subCharges = 3.0;

    // Advance Undertale-style typewriter text + play letter voice blips!
    if (this.shownChars < this.fullText.length) {
      this._charTimer += dt;
      while (this._charTimer >= this._charDelay && this.shownChars < this.fullText.length) {
        const ch = this.fullText[this.shownChars];
        this.shownChars += 1;
        const punctPause = (ch === '.' || ch === '!' || ch === '?') ? 0.085 : (ch === ',' ? 0.045 : 0);
        this._charTimer -= (this._charDelay + punctPause);
        if (ch && !/\s/.test(ch) && ch !== '*') {
          this._voiceTick += 1;
          if (this._voiceTick % 2 === 1 && engine?.audio?.dummyVoiceBlip) {
            engine.audio.dummyVoiceBlip(ch.charCodeAt(0));
          }
        }
      }
    }
  }

  getDummyInput(dt, dummy, p1) {
    const input = {
      left: false, right: false, up: false, down: false,
      light: false, heavy: false, kick: false,
      special1: false, special2: false, super: false,
      throw: false, sub: false, maxMode: false,
    };

    const dist = Math.abs(p1.x - dummy.x);
    const dirToP1 = p1.x >= dummy.x ? 1 : -1;
    let beh = this.lesson.dummyBehavior || 'stand';
    if (beh === 'weight_dynamic') {
      const wc = this.p1Config?.weightClass || 'medium';
      beh = wc === 'heavy' ? 'attack_light' : (wc === 'medium' ? 'jump_in' : 'stand');
    }

    if (beh === 'stand') return input;

    if (beh === 'block_all') {
      if (p1.state === 'attack' || dist < 175) {
        if (dirToP1 === 1) input.left = true; else input.right = true;
      }
      return input;
    }

    if (this._holdTimer > 0) {
      this._holdTimer -= dt;
      if (this._holdAction === 'approach') {
        if (dirToP1 === 1) input.right = true; else input.left = true;
      } else if (this._holdAction === 'retreat') {
        if (dirToP1 === 1) input.left = true; else input.right = true;
      } else if (this._holdAction === 'jump_in') {
        input.up = true;
        if (dirToP1 === 1) input.right = true; else input.left = true;
      }
      return input;
    }

    this._actionTimer -= dt;
    if (this._actionTimer > 0) return input;

    if (beh === 'attack_mix') {
      if (dist > 115) {
        this._holdAction = 'approach';
        this._holdTimer = 0.25;
        return input;
      }
      this._phase = (this._phase + 1) % 2;
      input[this._phase === 0 ? 'light' : 'kick'] = true;
      this._actionTimer = 1.25;
      return input;
    }

    if (beh === 'attack_light') {
      if (dist > 105) {
        this._holdAction = 'approach';
        this._holdTimer = 0.24;
        return input;
      }
      input.light = true;
      this._actionTimer = 1.15;
      return input;
    }

    if (beh === 'slow_heavy') {
      if (dist > 125) {
        this._holdAction = 'approach';
        this._holdTimer = 0.26;
        return input;
      }
      input.heavy = true;
      this._actionTimer = 1.55;
      return input;
    }

    if (beh === 'shoot_proj') {
      if (dist < 280) {
        this._holdAction = 'retreat';
        this._holdTimer = 0.30;
        return input;
      }
      input.special1 = true;
      this._actionTimer = 1.85;
      return input;
    }

    if (beh === 'jump_in') {
      if (dist > 220) {
        this._holdAction = 'approach';
        this._holdTimer = 0.26;
        return input;
      }
      if (dist < 110) {
        this._holdAction = 'retreat';
        this._holdTimer = 0.22;
        return input;
      }
      this._holdAction = 'jump_in';
      this._holdTimer = 0.16;
      this._actionTimer = 1.65;
      input.up = true;
      if (dirToP1 === 1) input.right = true; else input.left = true;
      return input;
    }

    return input;
  }

  drawSpeechBubble(ctx, dummy, camX, floorY, canvasW) {
    const visible = this.getVisibleText();
    if (!visible) return;

    ctx.save();
    ctx.font = 'bold 12px monospace';

    const maxTextW = 340;
    const words = visible.split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxTextW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);

    const lineH = 15.5;
    const padX = 12;
    const padY = 8;
    const headerH = 15;
    let contentW = 160;
    for (const ln of lines) {
      contentW = Math.max(contentW, ctx.measureText(ln).width);
    }
    const boxW = Math.min(372, Math.ceil(contentW + padX * 2));
    const boxH = headerH + lines.length * lineH + padY * 2;

    const screenDummyX = dummy.x - camX;
    const screenHeadY = floorY + dummy.y - 186;
    const boxX = Math.max(16, Math.min(canvasW - boxW - 16, Math.round(screenDummyX - boxW / 2)));
    const boxY = Math.max(88, Math.min(255, Math.round(screenHeadY - boxH - 12)));
    const tailX = Math.max(boxX + 18, Math.min(boxX + boxW - 18, Math.round(screenDummyX)));

    ctx.fillStyle = 'rgba(7, 10, 18, 0.94)';
    ctx.fillRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = this.passed ? '#4ade80' : '#f8fafc';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = this.passed ? 'rgba(74, 222, 128, 0.4)' : 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 3, boxY + 3, boxW - 6, boxH - 6);

    ctx.beginPath();
    ctx.moveTo(tailX - 8, boxY + boxH - 1);
    ctx.lineTo(tailX + 8, boxY + boxH - 1);
    ctx.lineTo(tailX, boxY + boxH + 11);
    ctx.closePath();
    ctx.fillStyle = 'rgba(7, 10, 18, 0.94)';
    ctx.fill();
    ctx.strokeStyle = this.passed ? '#4ade80' : '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tailX - 8, boxY + boxH);
    ctx.lineTo(tailX, boxY + boxH + 11);
    ctx.lineTo(tailX + 8, boxY + boxH);
    ctx.stroke();

    ctx.font = '900 10.5px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = this.passed ? '#4ade80' : '#38bdf8';
    ctx.fillText(this.passed ? '✓ BONECO INSTRUTOR · PASSOU!' : '● BONECO INSTRUTOR', boxX + padX, boxY + 6);

    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = '#f8fafc';
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, boxX + padX, boxY + padY + headerH + idx * lineH);
    });

    if (this.isTypingDone() && Math.floor(performance.now() / 420) % 2 === 0) {
      ctx.fillStyle = this.passed ? '#4ade80' : '#facc15';
      ctx.fillText('▾', boxX + boxW - 16, boxY + boxH - 15);
    }

    ctx.restore();
  }
}
