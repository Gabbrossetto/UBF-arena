// Custom Fighter Home Stages with smooth camera panning & subtle HUD legibility gradient
export const STAGES = [
  {
    id: 'garage',
    fighterId: 'stinky',
    name: 'OFICINA DO PANO DE PIA',
    shortName: 'Oficina',
    file: 'assets/stages/garage.jpg',
    floorY: 474,
  },
  {
    id: 'dojo',
    fighterId: 'kazan',
    name: 'PRIVE NIGHT CLUB DO KAZAN',
    shortName: 'Prive',
    file: 'assets/stages/dojo.jpg',
    floorY: 478,
  },
  {
    id: 'sewer',
    fighterId: 'ratmaster',
    name: 'ESGOTO DO DANILO FIM-DO-RATO',
    shortName: 'Esgoto',
    file: 'assets/stages/sewer.jpg',
    floorY: 476,
  },
  {
    id: 'soybean',
    fighterId: 'longneck',
    name: 'FAZENDA DE SOJA DO SECÃO',
    shortName: 'Fazenda',
    file: 'assets/stages/soybean.jpg',
    floorY: 474,
  },
  {
    id: 'gym',
    fighterId: 'jobson',
    name: 'STAR FIT ACADEMIA DO JOBSON',
    shortName: 'Academia',
    file: 'assets/stages/gym.jpg',
    floorY: 478,
  },
  {
    id: 'market',
    fighterId: 'superautista',
    name: 'MARKET DO SUPER AUTISTA',
    shortName: 'Market',
    file: 'assets/stages/market.jpg',
    floorY: 478,
  },
  {
    id: 'tratores',
    fighterId: 'kadu',
    name: 'RBS TRATORES DO KADU',
    shortName: 'RBS Tratores',
    file: 'assets/stages/tratores.jpg',
    floorY: 478,
  },
];

export const TRAINING_STAGE = {
  id: 'training',
  fighterId: 'dummy',
  name: 'LABORATÓRIO DE TREINO',
  shortName: 'Treino',
  file: 'assets/stages/training.jpg',
  floorY: 472,
};

export function drawStageBackground(ctx, stage, stageImg, w, h, camX, stageWidth) {
  if (stageImg) {
    // Slightly overscale width so the 1024x576 image pans smoothly with camX without black borders
    const maxCam = Math.max(1, stageWidth - w);
    const camRatio = Math.max(0, Math.min(1, camX / maxCam));
    const drawW = w + 140; // 1100px wide for smooth 140px parallax pan
    const drawH = h + 16;
    const drawX = -camRatio * (drawW - w);
    const drawY = -8;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(stageImg, drawX, drawY, drawW, drawH);

    // Subtle top/bottom vignette so the KOF HUD bars & power gauges stay crisp on bright stages (like Fazenda)
    const topGrad = ctx.createLinearGradient(0, 0, 0, 96);
    topGrad.addColorStop(0, 'rgba(6, 10, 18, 0.58)');
    topGrad.addColorStop(1, 'rgba(6, 10, 18, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, 96);

    const botGrad = ctx.createLinearGradient(0, h - 68, 0, h);
    botGrad.addColorStop(0, 'rgba(6, 10, 18, 0)');
    botGrad.addColorStop(1, 'rgba(6, 10, 18, 0.55)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h - 68, w, 68);
    ctx.restore();
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
  }
}
