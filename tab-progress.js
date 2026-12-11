/**
 * tab-progress.js — Модуль «Прогресс-бар» (Email Studio)
 * Подтипы (20 FPS, delayCs = 5):
 *   1. wave    — «Бегущий импульс» (320×12 → 6px, мягкая волна + живой поток + микроспарклы)
 *   2. tip     — «Свечение острия» (320×12 → 6px, дыхание острия + живой поток + микроспарклы)
 *   3. festive — «Festive» (бесшовный тайл 112×16 → 56×8 repeat-x, 3 узора + 4 варианта атрибута 44×44 → 22×22px на острие)
 * Экспорт: progressTab (контракт вкладки для index.html)
 */

import {
  PureGifEncoder,
  encodeRgbaFramesToGif,
  hexToRgb,
  rgbToCss,
  clamp01,
  lerpColor,
  deriveUnifiedBarColors,
  buildGradientPalette,
  createManagedGifAsset,
  clearManagedBlobs,
  formatAssetSizeHtml,
  updateAssetSummary,
  readSectionState,
  writeSectionState,
  sanitizeHex,
  sanitizeInt,
  sanitizeEnum,
  sanitizeStr,
  sanitizeUrl,
  copyTextToClipboard,
  debounce,
  escapeHtmlText,
  indentBlock,
  syncCopyUrlWarning,
  setRenderStatus,
  syncSegmentedGroup,
  highlightBgGroup,
  activatePresetChip,
  bindColorPair
} from './core.js';

import {
  PROGRESS_PRESETS,
  SUBTYPE_TITLES,
  applyPresetCdnUrls,
  seedDefaultCdnUrls
} from './presets.js';

const VALID_ANIM_STYLES = ['wave', 'tip', 'festive'];
const VALID_PATTERNS = ['garland_snow', 'candy_gold', 'snow_sparkle'];
const VALID_TIPS = ['gift', 'star', 'snowflake', 'none'];
const VALID_WRAPS = ['table', 'trtd'];
const VALID_FRAMES = [84, 60, 42];

const MICRO_SPARKS = [
  { x0: 0.07, y0: 0.32, drift: 1.0, phase: 0.05, sizeX: 0.018 },
  { x0: 0.16, y0: 0.66, drift: 1.0, phase: 0.22, sizeX: 0.015 },
  { x0: 0.27, y0: 0.38, drift: 1.0, phase: 0.41, sizeX: 0.020 },
  { x0: 0.36, y0: 0.72, drift: 1.0, phase: 0.58, sizeX: 0.016 },
  { x0: 0.47, y0: 0.30, drift: 1.0, phase: 0.74, sizeX: 0.019 },
  { x0: 0.56, y0: 0.62, drift: 1.0, phase: 0.13, sizeX: 0.015 },
  { x0: 0.65, y0: 0.42, drift: 1.0, phase: 0.34, sizeX: 0.018 },
  { x0: 0.75, y0: 0.70, drift: 1.0, phase: 0.67, sizeX: 0.016 },
  { x0: 0.84, y0: 0.35, drift: 1.0, phase: 0.86, sizeX: 0.019 },
  { x0: 0.93, y0: 0.58, drift: 1.0, phase: 0.49, sizeX: 0.015 }
];

const stateProgress = {
  animStyle: 'wave',
  festivePattern: 'garland_snow',
  festiveTip: 'gift',
  wrapMode: 'table',
  labelText: 'Mission',
  currentMission: 2,
  maxMissions: 7,
  textColor: '#FF3324',
  barColor: '#FF3324',
  bottomPadding: 12,
  includeDemoCopy: false,
  frameCount: 84,
  speedName: 'Спокойно',
  previewEmailBg: '#1A1A22',
  cdnUrls: {
    wave: '',
    tip: '',
    festiveBar: '',
    festiveTip: ''
  },
  assets: {
    bar: null,
    tip: null
  }
};

let listenersBound = false;

/* =========================================================================
   1. GIF89a ГЕНЕРАТОРЫ ПРОГРЕСС-БАРА (20 FPS: WAVE, TIP, FESTIVE)
   ========================================================================= */

function evalLivingBarEnergy(nx, ny, phase) {
  const stream1 = 0.5 + 0.5 * Math.sin((nx * 2 - phase * 2) * Math.PI * 2 + ny * 1.1);
  const stream2 = 0.5 + 0.5 * Math.sin((nx * 3 - phase * 4) * Math.PI * 2 - ny * 1.4);
  const flow = stream1 * 0.09 + stream2 * 0.06;

  let sparkSum = 0;
  for (let s = 0; s < MICRO_SPARKS.length; s++) {
    const sp = MICRO_SPARKS[s];
    const life = (phase + sp.phase) % 1;
    const env = Math.sin(life * Math.PI);
    if (env < 0.05) continue;
    const sx = (sp.x0 + life * 0.16 * sp.drift) % 1;
    let dx = Math.abs(nx - sx);
    if (dx > 0.5) dx = 1 - dx;
    if (dx > 0.055) continue;
    const dy = ny - sp.y0;
    const g = Math.exp(-(dx * dx) / (sp.sizeX * sp.sizeX) - (dy * dy) / 0.055);
    sparkSum += g * env * env;
  }

  return { flow, spark: Math.min(0.45, sparkSum * 0.34) };
}

function generateProgressWaveGif(unified, frameCount) {
  const W = 320;
  const H = 12;
  const palette = buildGradientPalette([
    { pos: 0.00, rgb: unified.deepRgb },
    { pos: 0.36, rgb: unified.baseRgb },
    { pos: 0.74, rgb: unified.midGlowRgb },
    { pos: 1.00, rgb: unified.softPeakRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, { delayCs: 5, transparent: false });
  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const sweepCenter = -0.28 + phase * 1.56;

    for (let y = 0; y < H; y++) {
      const ny = y / (H - 1);
      const topGlass = y <= 2 ? (2 - y) * 0.045 : 0;
      const bottomShade = y >= H - 2 ? 0.06 : 0;

      for (let x = 0; x < W; x++) {
        const nx = x / (W - 1);
        const slantedX = nx - (ny - 0.5) * 0.04;

        const baseProg = 0.24 + nx * 0.16;
        const living = evalLivingBarEnergy(nx, ny, phase);

        const d = slantedX - sweepCenter;
        const sigmaCore = 0.10;
        const sigmaHalo = 0.23;
        const waveCore = Math.exp(-(d * d) / (2 * sigmaCore * sigmaCore)) * 0.34;
        const waveHalo = Math.exp(-(d * d) / (2 * sigmaHalo * sigmaHalo)) * 0.18;

        const distTip = 1.0 - nx;
        const tipAccent = Math.exp(-(distTip * distTip) / 0.004) * 0.18;

        const intensity = clamp01(
          baseProg + living.flow + living.spark + waveHalo + waveCore + tipAccent + topGlass - bottomShade
        );
        pixels[y * W + x] = 1 + Math.min(254, Math.round(intensity * 254));
      }
    }
    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

function generateProgressTipGif(unified, frameCount) {
  const W = 320;
  const H = 12;
  const palette = buildGradientPalette([
    { pos: 0.00, rgb: unified.deepRgb },
    { pos: 0.36, rgb: unified.baseRgb },
    { pos: 0.72, rgb: unified.midGlowRgb },
    { pos: 1.00, rgb: unified.softPeakRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, { delayCs: 5, transparent: false });
  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const breath = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);

    for (let y = 0; y < H; y++) {
      const ny = y / (H - 1);
      const vy = ny - 0.5;
      const vCore = Math.exp(-(vy * vy) / 0.20);
      const topGlass = y <= 2 ? (2 - y) * 0.04 : 0;

      for (let x = 0; x < W; x++) {
        const nx = x / (W - 1);
        const baseProg = 0.22 + nx * 0.20;
        const living = evalLivingBarEnergy(nx, ny, phase);

        const distTip = 1.0 - nx;
        const tipSigma = 0.010 + breath * 0.022;
        const tipCharge = Math.exp(-(distTip * distTip) / tipSigma)
          * (0.38 + 0.36 * breath)
          * (0.72 + 0.28 * vCore);

        const intensity = clamp01(baseProg + living.flow + living.spark + tipCharge + topGlass);
        pixels[y * W + x] = 1 + Math.min(254, Math.round(intensity * 254));
      }
    }
    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

function generateFestiveBarTileGif(baseHex, patternType, frameCount) {
  const W = 112;
  const H = 16;
  const baseRgb = hexToRgb(baseHex);
  const isGoldish = baseRgb[0] > 195 && baseRgb[1] > 140 && baseRgb[2] < 130;

  const crimsonMain = isGoldish ? [217, 27, 46] : baseRgb;
  const crimsonDeep = lerpColor(crimsonMain, [18, 8, 18], 0.48);
  const snowWhite = [250, 253, 255];
  const iceBlue = [182, 224, 252];
  const pineGreen = [21, 143, 70];
  const pineDark = [11, 74, 38];
  const xmasGold = [255, 208, 67];

  const bulbPalette = [
    [255, 217, 90],
    [44, 232, 114],
    [255, 59, 48],
    [100, 228, 255]
  ];

  const tileSnow = [
    { x: 9,   y: 5,  vx: 1, vy: 1, ph: 0.10, gold: false },
    { x: 25,  y: 11, vx: 1, vy: 1, ph: 0.45, gold: true  },
    { x: 41,  y: 7,  vx: 1, vy: 1, ph: 0.75, gold: false },
    { x: 58,  y: 12, vx: 1, vy: 1, ph: 0.20, gold: false },
    { x: 74,  y: 6,  vx: 1, vy: 1, ph: 0.60, gold: true  },
    { x: 91,  y: 10, vx: 1, vy: 1, ph: 0.88, gold: false },
    { x: 104, y: 8,  vx: 1, vy: 1, ph: 0.33, gold: true  }
  ];

  const framesRgba = [];

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const rgba = new Uint8Array(W * H * 4);

    for (let y = 0; y < H; y++) {
      const ny = y / (H - 1);
      const cylNorm = (ny - 0.5) * 1.85;
      const cylCurve = Math.asin(Math.max(-0.98, Math.min(0.98, cylNorm))) * 4.2;
      const cylLight = Math.cos(cylNorm * 1.35);

      for (let x = 0; x < W; x++) {
        const p = (y * W + x) * 4;
        let rgb = crimsonMain;

        if (patternType === 'garland_snow') {
          const waveShift = 0.5 + 0.5 * Math.sin(((x / W) - phase) * Math.PI * 2);
          rgb = lerpColor(crimsonDeep, crimsonMain, 0.45 + 0.38 * cylLight + 0.15 * waveShift);

          const localSeg = (x % 28) / 28;
          const wireY = 6.2 + Math.sin(localSeg * Math.PI) * 3.1;
          const wireDist = Math.abs(y - wireY);
          if (wireDist < 1.15) {
            rgb = lerpColor(rgb, pineDark, (1.15 - wireDist) * 0.72);
          }

          for (let b = 0; b < 4; b++) {
            const bx = 14 + b * 28;
            const by = 9.0;
            let dx = Math.abs(x - bx);
            if (dx > W / 2) dx = W - dx;
            if (dx > 13) continue;
            const dy = y - by;
            const distSq = dx * dx + dy * dy;

            const bTheta = (phase * Math.PI * 2) - b * (Math.PI * 0.55);
            const twinkle = 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(bTheta), 1.4);
            const bColor = bulbPalette[b];

            const halo = Math.exp(-distSq / (18 + 14 * twinkle)) * (0.45 + 0.45 * twinkle);
            if (halo > 0.02) {
              rgb = lerpColor(rgb, bColor, Math.min(0.88, halo));
            }
            if (distSq <= 5.2) {
              const coreT = clamp01((1 - distSq / 5.2) * (0.65 + 0.35 * twinkle));
              const hotBulb = lerpColor(bColor, [255, 255, 245], 0.65 * twinkle);
              rgb = lerpColor(rgb, hotBulb, coreT);
            }
          }

          const snowDepth = 2.6
            + 1.05 * Math.sin((x / W) * Math.PI * 4)
            + 0.65 * Math.cos((x / W) * Math.PI * 6 + 0.8);
          if (y <= snowDepth + 0.9) {
            const edgeT = clamp01((snowDepth + 0.9 - y) / 1.2);
            const snowShade = y > snowDepth - 0.8 ? lerpColor(iceBlue, snowWhite, 0.45) : snowWhite;
            rgb = lerpColor(rgb, snowShade, edgeT);
          }

        } else if (patternType === 'candy_gold') {
          const period = 56;
          const scrollX = phase * period;
          const u = (((x - scrollX + cylCurve * 2.2) % period) + period) % period / period;

          const aa = 0.022;
          const bandMix = (pos, edge, cA, cB) => {
            const t = clamp01((pos - (edge - aa)) / (2 * aa));
            return lerpColor(cA, cB, t);
          };

          let caneColor = crimsonMain;
          if (u >= 0.36 && u < 0.56) {
            caneColor = bandMix(u, 0.38, crimsonMain, snowWhite);
          } else if (u >= 0.54 && u < 0.68) {
            caneColor = u < 0.61 ? bandMix(u, 0.56, snowWhite, pineGreen) : pineGreen;
          } else if (u >= 0.66 && u < 0.86) {
            caneColor = bandMix(u, 0.68, pineGreen, snowWhite);
          } else if (u >= 0.84 && u < 0.96) {
            caneColor = u < 0.90 ? bandMix(u, 0.86, snowWhite, xmasGold) : xmasGold;
          } else if (u >= 0.94) {
            caneColor = bandMix(u, 0.96, xmasGold, crimsonMain);
          }

          const shadowed = lerpColor(caneColor, [16, 10, 20], clamp01((1 - cylLight) * 0.45));
          const spec = Math.exp(-Math.pow((ny - 0.26) / 0.14, 2)) * 0.38;
          rgb = lerpColor(shadowed, [255, 255, 255], spec);

          const glazeH = 1.8 + 0.75 * Math.sin((x / W) * Math.PI * 6);
          if (y <= glazeH) {
            const gt = clamp01((glazeH + 0.5 - y) / 1.1);
            rgb = lerpColor(rgb, snowWhite, gt * 0.82);
          }

        } else {
          const shimmerWave = 0.5 + 0.5 * Math.sin(((x / W) * 2 - phase * 2) * Math.PI * 2);
          rgb = lerpColor(crimsonDeep, crimsonMain, 0.42 + 0.40 * cylLight + 0.18 * shimmerWave);

          const topFrost = 2.0 + 0.8 * Math.sin((x / W) * Math.PI * 8 + 0.4);
          const botFrost = (H - 1) - (1.4 + 0.6 * Math.cos((x / W) * Math.PI * 6));
          if (y <= topFrost) {
            rgb = lerpColor(rgb, lerpColor(iceBlue, snowWhite, 0.7), clamp01((topFrost + 0.6 - y) / 1.3) * 0.88);
          } else if (y >= botFrost) {
            rgb = lerpColor(rgb, iceBlue, clamp01((y - botFrost + 0.5) / 1.3) * 0.65);
          }
        }

        if (patternType !== 'candy_gold') {
          const count = patternType === 'snow_sparkle' ? tileSnow.length : 4;
          for (let s = 0; s < count; s++) {
            const fl = tileSnow[s];
            const life = (phase + fl.ph) % 1;
            const env = Math.sin(life * Math.PI);
            if (env < 0.08) continue;

            const fx = (fl.x + phase * W * (s % 2 === 0 ? 1 : 0)) % W;
            const fy = patternType === 'snow_sparkle'
              ? 2.5 + ((fl.y + life * 8.5) % (H - 4))
              : 4.5 + ((fl.y + life * 5.0) % (H - 5));

            let dx = Math.abs(x - fx);
            if (dx > W / 2) dx = W - dx;
            const dy = Math.abs(y - fy);

            if (patternType === 'snow_sparkle' && !fl.gold) {
              const cross = (dx < 0.75 && dy < 2.2) || (dy < 0.75 && dx < 2.2);
              const core = dx < 1.1 && dy < 1.1;
              if (cross || core) {
                rgb = lerpColor(rgb, snowWhite, env * (core ? 0.95 : 0.78));
              }
            } else {
              const dist2 = dx * dx + dy * dy;
              if (dist2 < 2.6) {
                const spCol = fl.gold ? [255, 228, 115] : snowWhite;
                rgb = lerpColor(rgb, spCol, clamp01((1 - dist2 / 2.6) * env * 0.92));
              }
            }
          }
        }

        rgba[p] = rgb[0];
        rgba[p + 1] = rgb[1];
        rgba[p + 2] = rgb[2];
        rgba[p + 3] = 255;
      }
    }
    framesRgba.push(rgba);
  }

  return encodeRgbaFramesToGif(framesRgba, W, H, 5, false);
}

function generateFestiveTipIconGif(baseHex, tipType, frameCount, matteHex = '#1A1A26') {
  const W = 44;
  const H = 44;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const baseRgb = hexToRgb(baseHex);
  const isGoldish = baseRgb[0] > 195 && baseRgb[1] > 140 && baseRgb[2] < 130;
  const boxMainCss = isGoldish ? '#D91B2E' : baseHex;
  const boxDarkCss = isGoldish ? '#8E0E1C' : rgbToCss(lerpColor(baseRgb, [15, 8, 18], 0.45));

  const drawFourRaySpark = (cx, cy, r, alpha) => {
    if (alpha <= 0.04 || r <= 0.4) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = `rgba(255, 244, 185, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
    ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
    ctx.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const drawRoundedRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  // Используем универсальный захват кадров с <canvas> через PureGifEncoder.addCanvasFrame
  const encoder = new PureGifEncoder(W, H, null, {
    delayCs: 5,
    transparent: true,
    transparentIndex: 0
  });

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * Math.PI * 2;
    ctx.clearRect(0, 0, W, H);

    if (tipType === 'gift') {
      const wiggle = Math.sin(theta * 2) * Math.pow(0.5 + 0.5 * Math.sin(theta), 1.6) * 0.15;
      const bounceY = -Math.abs(Math.sin(theta)) * 1.8;

      ctx.save();
      ctx.translate(22, 23 + bounceY * 0.4);
      const auraR = 16.5 + 1.5 * Math.sin(theta);
      ctx.fillStyle = '#2B2118';
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#F5B841';
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(22, 25 + bounceY);
      ctx.rotate(wiggle);

      ctx.strokeStyle = '#FFD55A';
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(-5.2, -13.2, 4.8, 2.8, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(5.2, -13.2, 4.8, 2.8, 0.35, 0, Math.PI * 2);
      ctx.stroke();

      const bodyGrad = ctx.createLinearGradient(0, -6, 0, 11);
      bodyGrad.addColorStop(0, boxMainCss);
      bodyGrad.addColorStop(1, boxDarkCss);
      ctx.fillStyle = bodyGrad;
      drawRoundedRect(-11, -5, 22, 15.5, 2.8);
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#FFE082';
      ctx.stroke();

      ctx.fillStyle = '#FFD55A';
      ctx.fillRect(-2.4, -5, 4.8, 15.5);
      ctx.fillRect(-11, 1.2, 22, 3.6);

      ctx.fillStyle = boxMainCss;
      drawRoundedRect(-12.8, -10.5, 25.6, 6.2, 2.2);
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#FFE89E';
      ctx.stroke();

      ctx.fillStyle = '#FFE37E';
      ctx.fillRect(-2.6, -10.5, 5.2, 6.2);
      ctx.beginPath();
      ctx.arc(0, -11.2, 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      drawFourRaySpark(7, 10, 4.4 * (0.5 + 0.5 * Math.sin(theta)), 0.95);
      drawFourRaySpark(37, 12, 4.0 * (0.5 + 0.5 * Math.cos(theta)), 0.95);

    } else if (tipType === 'star') {
      const pulse = 0.92 + 0.11 * Math.sin(theta);

      ctx.save();
      ctx.translate(22, 22);

      ctx.fillStyle = boxDarkCss;
      ctx.beginPath();
      ctx.arc(0, 0, 16.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#FFD35A';
      ctx.stroke();

      ctx.scale(pulse, pulse);
      ctx.rotate(Math.sin(theta) * 0.08);

      ctx.fillStyle = '#F5A623';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + Math.PI / 4;
        const r = i % 2 === 0 ? 13.5 : 4.6;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      const starGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, 17);
      starGrad.addColorStop(0, '#FFFFFF');
      starGrad.addColorStop(0.45, '#FFE885');
      starGrad.addColorStop(1, '#F59E0B');
      ctx.fillStyle = starGrad;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? 18.2 : 5.0;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.restore();
      drawFourRaySpark(9, 9, 3.8 * (0.5 + 0.5 * Math.cos(theta)), 0.92);
      drawFourRaySpark(35, 34, 3.8 * (0.5 + 0.5 * Math.sin(theta)), 0.92);

    } else {
      const rotAngle = phase * (Math.PI / 3);

      ctx.save();
      ctx.translate(22, 22);

      const medGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 17.5);
      medGrad.addColorStop(0, '#1B3556');
      medGrad.addColorStop(1, '#0F1B2E');
      ctx.fillStyle = medGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 17.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#7DD3FC';
      ctx.stroke();

      ctx.rotate(rotAngle);
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.2;

      for (let b = 0; b < 6; b++) {
        ctx.save();
        ctx.rotate((b * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -13.5);
        ctx.stroke();

        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(-3.4, -8.8);
        ctx.lineTo(0, -6.2);
        ctx.lineTo(3.4, -8.8);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-2.6, -12.0);
        ctx.lineTo(0, -9.8);
        ctx.lineTo(2.6, -12.0);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = '#FFE484';
      ctx.beginPath();
      ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    encoder.addCanvasFrame(ctx, 5, {
      matteHex,
      alphaThreshold: 85
    });
  }

  return encoder.finish();
}

/* =========================================================================
   2. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
   ========================================================================= */

function saveProgressState() {
  writeSectionState('progress', {
    animStyle: stateProgress.animStyle,
    festivePattern: stateProgress.festivePattern,
    festiveTip: stateProgress.festiveTip,
    wrapMode: stateProgress.wrapMode,
    labelText: stateProgress.labelText,
    currentMission: stateProgress.currentMission,
    maxMissions: stateProgress.maxMissions,
    textColor: stateProgress.textColor,
    barColor: stateProgress.barColor,
    bottomPadding: stateProgress.bottomPadding,
    includeDemoCopy: stateProgress.includeDemoCopy,
    frameCount: stateProgress.frameCount,
    speedName: stateProgress.speedName,
    previewEmailBg: stateProgress.previewEmailBg,
    cdnUrls: {
      wave: stateProgress.cdnUrls.wave,
      tip: stateProgress.cdnUrls.tip,
      festiveBar: stateProgress.cdnUrls.festiveBar,
      festiveTip: stateProgress.cdnUrls.festiveTip
    }
  });
}

function loadProgressState() {
  const saved = readSectionState('progress', null);
  if (saved && typeof saved === 'object') {
    const rawAnim = saved.animStyle === 'stripes' ? 'festive' : saved.animStyle;
    stateProgress.animStyle = sanitizeEnum(rawAnim, VALID_ANIM_STYLES, 'wave');
    stateProgress.festivePattern = sanitizeEnum(saved.festivePattern, VALID_PATTERNS, 'garland_snow');
    stateProgress.festiveTip = sanitizeEnum(saved.festiveTip, VALID_TIPS, 'gift');
    stateProgress.wrapMode = sanitizeEnum(saved.wrapMode, VALID_WRAPS, 'table');
    stateProgress.labelText = sanitizeStr(saved.labelText, 32, 'Mission');
    stateProgress.maxMissions = sanitizeInt(saved.maxMissions, 1, 30, 7);
    stateProgress.currentMission = sanitizeInt(saved.currentMission, 0, stateProgress.maxMissions, 2);
    stateProgress.textColor = sanitizeHex(saved.textColor, '#FF3324');
    stateProgress.barColor = sanitizeHex(saved.barColor, '#FF3324');
    stateProgress.bottomPadding = sanitizeInt(saved.bottomPadding, 0, 36, 12);
    stateProgress.includeDemoCopy = Boolean(saved.includeDemoCopy);
    stateProgress.frameCount = sanitizeEnum(parseInt(saved.frameCount, 10), VALID_FRAMES, 84);
    stateProgress.speedName = sanitizeStr(saved.speedName, 24, 'Спокойно');
    stateProgress.previewEmailBg = sanitizeHex(saved.previewEmailBg, '#1A1A22');

    if (saved.cdnUrls && typeof saved.cdnUrls === 'object') {
      stateProgress.cdnUrls.wave = sanitizeUrl(saved.cdnUrls.wave);
      stateProgress.cdnUrls.tip = sanitizeUrl(saved.cdnUrls.tip);
      stateProgress.cdnUrls.festiveBar = sanitizeUrl(saved.cdnUrls.festiveBar);
      stateProgress.cdnUrls.festiveTip = sanitizeUrl(saved.cdnUrls.festiveTip);
    }
  }

  seedDefaultCdnUrls(stateProgress.cdnUrls, PROGRESS_PRESETS.n1);
}

/* =========================================================================
   3. СБОРКА ТАБЛИЧНОГО EMAIL HTML (ФИКС 22×22PX ИКОНКИ + GMAIL DARK MODE)
   ========================================================================= */

function computeMissionPercentage() {
  const maxM = Math.max(1, parseInt(stateProgress.maxMissions, 10) || 7);
  const curM = Math.min(maxM, Math.max(0, parseInt(stateProgress.currentMission, 10) || 0));
  const pct = Math.round((curM / maxM) * 100);
  return { curM, maxM, pct };
}

function buildProgressEmailHtml(forPreview = false) {
  const { curM, maxM, pct } = computeMissionPercentage();
  const rawLabel = stateProgress.labelText.trim() || 'Mission';
  const safeLabel = escapeHtmlText(rawLabel);
  const textHex = stateProgress.textColor.toUpperCase();
  const barHex = stateProgress.barColor.toUpperCase();
  const trackHex = '#282A34';
  const bottomPad = Math.max(0, parseInt(stateProgress.bottomPadding, 10) || 0);
  const animStyle = stateProgress.animStyle;
  const isFestive = animStyle === 'festive';
  const hasTipIcon = isFestive && stateProgress.festiveTip !== 'none';

  const effectiveWrap = forPreview ? 'table' : stateProgress.wrapMode;

  const barGifUrl = forPreview
    ? (stateProgress.assets.bar ? stateProgress.assets.bar.dataUrl : '')
    : ((isFestive ? stateProgress.cdnUrls.festiveBar : stateProgress.cdnUrls[animStyle]).trim() || 'URL_GIF_PROGRESS_BAR');

  const tipGifUrl = forPreview
    ? (stateProgress.assets.tip ? stateProgress.assets.tip.dataUrl : '')
    : (stateProgress.cdnUrls.festiveTip.trim() || 'URL_GIF_FESTIVE_TIP_44x44');

  let barMarkup = '';

  if (isFestive && hasTipIcon) {
    // Фикс 3-ячеечной шкалы: border-collapse: separate; border-spacing: 0;
    // и жёсткие min-width: 22px; max-width: 22px; на <td> и <img> защищают иконку от схлопывания в Gmail / Apple Mail.
    const leftJoinColor = pct > 0 ? barHex : 'transparent';
    const rightJoinColor = pct < 100 ? trackHex : 'transparent';
    const tipAltMap = { gift: '🎁', star: '★', snowflake: '❄' };
    const tipAlt = tipAltMap[stateProgress.festiveTip] || '★';

    const leftCell = pct > 0
      ? `          <td width="${pct}%" valign="middle" style="width: ${pct}%; padding: 0; vertical-align: middle;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: separate; border-spacing: 0;">
              <tr>
                <td height="8" bgcolor="${barHex}" background="${barGifUrl}" style="height: 8px; line-height: 8px; font-size: 1px; background-color: ${barHex}; background-image: url('${barGifUrl}'); background-repeat: repeat-x; background-size: 56px 8px; background-position: left center; border-radius: 4px 0 0 4px;">&nbsp;</td>
              </tr>
            </table>
          </td>\n`
      : '';

    const centerTipCell = `          <td width="22" valign="middle" align="center" style="width: 22px; min-width: 22px; max-width: 22px; height: 22px; padding: 0; vertical-align: middle; font-size: 0; line-height: 0; background-image: linear-gradient(90deg, ${leftJoinColor} 0%, ${leftJoinColor} 50%, ${rightJoinColor} 50%, ${rightJoinColor} 100%); background-size: 100% 8px; background-repeat: no-repeat; background-position: center;">
            <img src="${tipGifUrl}" width="22" height="22" alt="${tipAlt}" style="display: block; width: 22px; min-width: 22px; max-width: 22px; height: 22px; border: 0;" />
          </td>`;

    const rightCell = pct < 100
      ? `\n          <td width="${100 - pct}%" valign="middle" style="width: ${100 - pct}%; padding: 0; vertical-align: middle;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: separate; border-spacing: 0;">
              <tr>
                <td height="8" bgcolor="${trackHex}" style="height: 8px; line-height: 8px; font-size: 1px; background-color: ${trackHex}; background-image: linear-gradient(${trackHex}, ${trackHex}); border-radius: 0 4px 4px 0;">&nbsp;</td>
              </tr>
            </table>
          </td>`
      : '';

    barMarkup = `      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: separate; border-spacing: 0;">
        <tr>
${leftCell}${centerTipCell}${rightCell}
        </tr>
      </table>`;

  } else if (isFestive && !hasTipIcon) {
    let cells = '';
    if (pct <= 0) {
      cells = `          <td width="100%" height="8" style="width: 100%; height: 8px; line-height: 8px; font-size: 1px;">&nbsp;</td>`;
    } else if (pct >= 100) {
      cells = `          <td width="100%" height="8" bgcolor="${barHex}" background="${barGifUrl}" style="width: 100%; height: 8px; line-height: 8px; font-size: 1px; background-color: ${barHex}; background-image: url('${barGifUrl}'); background-repeat: repeat-x; background-size: 56px 8px; background-position: left center; border-radius: 4px;">&nbsp;</td>`;
    } else {
      cells = `          <td width="${pct}%" height="8" bgcolor="${barHex}" background="${barGifUrl}" style="width: ${pct}%; height: 8px; line-height: 8px; font-size: 1px; background-color: ${barHex}; background-image: url('${barGifUrl}'); background-repeat: repeat-x; background-size: 56px 8px; background-position: left center; border-radius: 4px;">&nbsp;</td>
          <td width="${100 - pct}%" height="8" style="width: ${100 - pct}%; height: 8px; line-height: 8px; font-size: 1px;">&nbsp;</td>`;
    }

    barMarkup = `      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${trackHex}" style="width: 100%; border-collapse: separate; border-spacing: 0; background-color: ${trackHex}; background-image: linear-gradient(${trackHex}, ${trackHex}); border-radius: 4px; overflow: hidden;">
        <tr>
${cells}
        </tr>
      </table>`;

  } else {
    let cells = '';
    if (pct <= 0) {
      cells = `          <td width="100%" height="6" style="width: 100%; height: 6px; font-size: 0; line-height: 0;">&nbsp;</td>`;
    } else if (pct >= 100) {
      cells = `          <td width="100%" height="6" bgcolor="${barHex}" style="width: 100%; height: 6px; font-size: 0; line-height: 0; background-color: ${barHex}; border-radius: 4px; overflow: hidden;">
            <img src="${barGifUrl}" width="100%" height="6" alt="" style="display: block; width: 100%; max-width: 100%; height: 6px; border: 0; border-radius: 4px;" />
          </td>`;
    } else {
      cells = `          <td width="${pct}%" height="6" bgcolor="${barHex}" style="width: ${pct}%; height: 6px; font-size: 0; line-height: 0; background-color: ${barHex}; border-radius: 4px; overflow: hidden;">
            <img src="${barGifUrl}" width="100%" height="6" alt="" style="display: block; width: 100%; max-width: 100%; height: 6px; border: 0; border-radius: 4px;" />
          </td>
          <td width="${100 - pct}%" height="6" style="width: ${100 - pct}%; height: 6px; font-size: 0; line-height: 0;">&nbsp;</td>`;
    }

    barMarkup = `      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${trackHex}" style="width: 100%; border-collapse: separate; border-spacing: 0; background-color: ${trackHex}; background-image: linear-gradient(${trackHex}, ${trackHex}); border-radius: 4px; overflow: hidden;">
        <tr>
${cells}
        </tr>
      </table>`;
  }

  const labelMarginBottom = hasTipIcon ? '2px' : '5px';
  const demoCopyBlock = (!forPreview && stateProgress.includeDemoCopy)
    ? `\n  <tr>
    <td align="left" style="padding: 0; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; color: #b0b1ba; font-size: 13px; line-height: 1.55;">
      <div style="margin: 0 0 8px 0;">${safeLabel} ${curM} is calling, and another <span style="color: #ffffff; font-weight: 700;">Diamond Spin</span> is up for grabs!</div>
      <div style="margin: 0;">Make <span style="color: #ffffff; font-weight: 700;">5+ deposits of 80 &euro;/$ or more</span>, activate code <span style="color: ${barHex}; font-weight: 700;">DIAMONDWEEK</span>, and unlock your next shot at prizes worth up to <span style="color: #ffffff; font-weight: 700;">200,000 &euro;/$</span>!</div>
    </td>
  </tr>`
    : '';

  const innerPadBottom = (effectiveWrap === 'table' || (!forPreview && stateProgress.includeDemoCopy))
    ? `${bottomPad}px`
    : '0';

  const coreProgressTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
  <tr>
    <td align="left" style="padding: 0 0 ${innerPadBottom} 0;">
      <div style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 11px; line-height: 1.3; font-weight: 700; color: ${textHex}; text-transform: uppercase; letter-spacing: 0.6px; margin: 0 0 ${labelMarginBottom} 0;">
        ${safeLabel} ${curM} / ${maxM}
      </div>
${barMarkup}
    </td>
  </tr>${demoCopyBlock}
</table>`;

  if (forPreview) return coreProgressTable;

  const animTitleMap = {
    wave: 'БЕГУЩИЙ ИМПУЛЬС',
    tip: 'СВЕЧЕНИЕ ОСТРИЯ',
    festive: 'FESTIVE'
  };
  const commentTitle = animTitleMap[animStyle] || 'ПРОГРЕСС-БАР';

  if (effectiveWrap === 'trtd') {
    return `<!-- ПРОГРЕСС-БАР: ${commentTitle} (С <tr><td>) -->
<tr>
  <td align="left" style="padding: 0 5% ${bottomPad}px 5%;">
${indentBlock(coreProgressTable, 4)}
  </td>
</tr>`;
  }

  return `<!-- ПРОГРЕСС-БАР: ${commentTitle} (БЕЗ <tr><td>) -->
${coreProgressTable}`;
}

/* =========================================================================
   4. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (>100 КБ КОНТРОЛЬ) И HTML-КОДА
   ========================================================================= */

function syncAutoPaletteBarPreview() {
  const palBar = document.getElementById('pbAutoPaletteBar');
  if (!palBar) return;
  const unified = deriveUnifiedBarColors(stateProgress.barColor);
  if (stateProgress.animStyle === 'festive') {
    palBar.style.background = `linear-gradient(90deg, ${stateProgress.barColor} 0%, #FFFFFF 30%, #158F46 62%, #FFD043 100%)`;
  } else {
    palBar.style.background = `linear-gradient(90deg, ${rgbToCss(unified.deepRgb)} 0%, ${rgbToCss(unified.baseRgb)} 42%, ${rgbToCss(unified.midGlowRgb)} 76%, ${rgbToCss(unified.softPeakRgb)} 100%)`;
  }
}

function rebuildProgressGifAndRender() {
  setRenderStatus('Генерация...');
  try {
    clearManagedBlobs('progress');
    const unified = deriveUnifiedBarColors(stateProgress.barColor);
    const frames = stateProgress.frameCount || 84;

    syncAutoPaletteBarPreview();

    if (stateProgress.animStyle === 'wave') {
      const bytes = generateProgressWaveGif(unified, frames);
      stateProgress.assets.bar = createManagedGifAsset(
        bytes,
        'progress-wave-320x12.gif',
        '320×12 → 6px',
        'progress'
      );
      stateProgress.assets.tip = null;

    } else if (stateProgress.animStyle === 'tip') {
      const bytes = generateProgressTipGif(unified, frames);
      stateProgress.assets.bar = createManagedGifAsset(
        bytes,
        'progress-tip-320x12.gif',
        '320×12 → 6px',
        'progress'
      );
      stateProgress.assets.tip = null;

    } else {
      const pat = stateProgress.festivePattern || 'garland_snow';
      const barBytes = generateFestiveBarTileGif(stateProgress.barColor, pat, frames);
      stateProgress.assets.bar = createManagedGifAsset(
        barBytes,
        `festive-bar-${pat}-112x16.gif`,
        '112×16 → 56×8',
        'progress'
      );

      if (stateProgress.festiveTip !== 'none') {
        const tipKey = stateProgress.festiveTip;
        const tipBytes = generateFestiveTipIconGif(
          stateProgress.barColor,
          tipKey,
          frames,
          stateProgress.previewEmailBg || '#1A1A26'
        );
        stateProgress.assets.tip = createManagedGifAsset(
          tipBytes,
          `festive-tip-${tipKey}-44x44.gif`,
          '44×44 → 22×22',
          'progress'
        );
      } else {
        stateProgress.assets.tip = null;
      }
    }

    updateProgressUiViews(true);
    saveProgressState();
  } catch (err) {
    console.error('Ошибка генерации GIF прогресс-бара:', err);
  } finally {
    setRenderStatus('Готово');
  }
}

const debouncedRebuildProgressGif = debounce(() => {
  rebuildProgressGifAndRender();
}, 300);

function renderProgressAssetCards() {
  const barAsset = stateProgress.assets.bar;
  const tipAsset = stateProgress.assets.tip;
  const animStyle = stateProgress.animStyle;
  const area = document.getElementById('pbDownloadArea');
  const desc = document.getElementById('pbAssetDesc');
  if (!area || !barAsset) return;

  if (animStyle === 'festive') {
    const hasTip = Boolean(tipAsset);
    updateAssetSummary(desc, hasTip ? [barAsset, tipAsset] : [barAsset]);

    const barBorderCls = barAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
    const tipBorderCls = (tipAsset && tipAsset.isOverLimit) ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

    const tipRowHtml = hasTip ? `
      <div class="bg-[#090A0D] border ${tipBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex items-center gap-3 sm:w-60 shrink-0">
          <div class="w-10 h-10 rounded-lg checkerboard border border-[#242735] flex items-center justify-center shrink-0">
            <img src="${tipAsset.dataUrl}" alt="${escapeHtmlText(tipAsset.filename)}" class="w-6 h-6" />
          </div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(tipAsset.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(tipAsset.dims)} • ${formatAssetSizeHtml(tipAsset)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-pb-cdn="festiveTip" value="${escapeHtmlText(stateProgress.cdnUrls.festiveTip)}" placeholder="CDN URL атрибута острия (https://...gif)" class="pb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
        </div>
        <a href="${tipAsset.blobUrl}" download="${escapeHtmlText(tipAsset.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
          Скачать .gif
        </a>
      </div>` : '';

    area.innerHTML = `
      <div class="space-y-2.5">
        <div class="bg-[#090A0D] border ${barBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-60 shrink-0">
            <div class="w-16 h-10 rounded-lg checkerboard border border-[#242735] flex items-center justify-center px-2 shrink-0">
              <div class="w-full h-2.5 rounded-full" style="background-image: url('${barAsset.dataUrl}'); background-repeat: repeat-x; background-size: 56px 10px;"></div>
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(barAsset.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(barAsset.dims)} • ${formatAssetSizeHtml(barAsset)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-pb-cdn="festiveBar" value="${escapeHtmlText(stateProgress.cdnUrls.festiveBar)}" placeholder="CDN URL узора шкалы (https://...gif)" class="pb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${barAsset.blobUrl}" download="${escapeHtmlText(barAsset.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>
        ${tipRowHtml}
      </div>`;

  } else {
    const cdnKey = animStyle === 'tip' ? 'tip' : 'wave';
    updateAssetSummary(desc, [barAsset]);
    const barBorderCls = barAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

    area.innerHTML = `
      <div class="bg-[#090A0D] border ${barBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex items-center gap-3 sm:w-60 shrink-0">
          <div class="w-16 h-10 rounded-lg checkerboard border border-[#242735] flex items-center justify-center px-2 shrink-0">
            <img src="${barAsset.dataUrl}" alt="${escapeHtmlText(barAsset.filename)}" class="w-full h-2 rounded-full object-fill" />
          </div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(barAsset.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(barAsset.dims)} • ${formatAssetSizeHtml(barAsset)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-pb-cdn="${cdnKey}" value="${escapeHtmlText(stateProgress.cdnUrls[cdnKey])}" placeholder="CDN URL шкалы из Customer.io (https://...gif)" class="pb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
        </div>
        <a href="${barAsset.blobUrl}" download="${escapeHtmlText(barAsset.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
          Скачать .gif
        </a>
      </div>`;
  }

  area.querySelectorAll('.pb-cdn-input').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const k = e.target.getAttribute('data-pb-cdn');
      if (k && k in stateProgress.cdnUrls) {
        stateProgress.cdnUrls[k] = sanitizeUrl(e.target.value);
        updateProgressCodeOutput();
        saveProgressState();
      }
    });
  });
}

function updateProgressCodeOutput() {
  const code = buildProgressEmailHtml(false);
  const codeEl = document.getElementById('pbHtmlCodeOutput');
  if (codeEl) {
    codeEl.textContent = code;
  }
  syncCopyUrlWarning(code, document.getElementById('pbUrlWarning'));
}

function updateProgressUiViews(rebuildAssetCard = false) {
  const { curM, maxM, pct } = computeMissionPercentage();
  const isFestive = stateProgress.animStyle === 'festive';

  const titleEl = document.getElementById('progressPageTitle');
  if (titleEl) {
    titleEl.textContent = SUBTYPE_TITLES.progress[stateProgress.animStyle] || 'Бегущий импульс';
  }

  const badge = document.getElementById('pbPercentBadge');
  if (badge) {
    badge.textContent = `${curM}/${maxM} · ${pct}%`;
  }

  const heightBadge = document.getElementById('pbAutoHeightInfo');
  if (heightBadge) {
    heightBadge.textContent = isFestive ? '8px' : '6px';
  }

  const festivePanel = document.getElementById('festiveSubPanel');
  if (festivePanel) {
    festivePanel.classList.toggle('hidden', !isFestive);
  }

  const outerBg = document.getElementById('pbEmailOuterBg');
  if (outerBg) {
    outerBg.style.backgroundColor = stateProgress.previewEmailBg;
  }

  const demoTitle = document.getElementById('pbDemoMissionTitle');
  if (demoTitle) {
    const lbl = stateProgress.labelText.trim() || 'Mission';
    demoTitle.textContent = `${lbl} ${curM}`;
  }

  const demoPromo = document.getElementById('pbDemoPromoHighlight');
  if (demoPromo) {
    demoPromo.style.color = stateProgress.barColor;
  }

  syncAutoPaletteBarPreview();

  const slot = document.getElementById('pbPreviewSlot');
  if (slot && stateProgress.assets.bar) {
    slot.innerHTML = buildProgressEmailHtml(true);
  }

  if (rebuildAssetCard && stateProgress.assets.bar) {
    renderProgressAssetCards();
  }

  updateProgressCodeOutput();
  saveProgressState();
}

/* =========================================================================
   5. СИНХРОНИЗАЦИЯ КОНТРОЛОВ И ОБРАБОТЧИКИ СОБЫТИЙ
   ========================================================================= */

function syncMatchingProgressPresetChip() {
  let matchedBtn = null;
  document.querySelectorAll('.pb-preset-btn').forEach(btn => {
    const key = btn.getAttribute('data-pb-preset');
    const p = PROGRESS_PRESETS[key];
    if (!p) return;
    const isExact = p.textColor.toUpperCase() === stateProgress.textColor.toUpperCase()
      && p.barColor.toUpperCase() === stateProgress.barColor.toUpperCase();
    if (isExact) matchedBtn = btn;
  });
  activatePresetChip('.pb-preset-btn', matchedBtn);
}

function syncProgressControlsFromState() {
  const lblInp = document.getElementById('pbLabelInput');
  if (lblInp) lblInp.value = stateProgress.labelText;

  const pbMaxRange = document.getElementById('pbMaxRange');
  const pbMaxNum = document.getElementById('pbMaxNum');
  const pbCurRange = document.getElementById('pbCurrentRange');
  const pbCurNum = document.getElementById('pbCurrentNum');

  if (pbMaxRange) pbMaxRange.value = stateProgress.maxMissions;
  if (pbMaxNum) pbMaxNum.value = stateProgress.maxMissions;
  if (pbCurRange) {
    pbCurRange.max = stateProgress.maxMissions;
    pbCurRange.value = stateProgress.currentMission;
  }
  if (pbCurNum) {
    pbCurNum.max = stateProgress.maxMissions;
    pbCurNum.value = stateProgress.currentMission;
  }

  const textPicker = document.getElementById('pbTextPicker');
  const textHex = document.getElementById('pbTextHex');
  if (textPicker) textPicker.value = stateProgress.textColor;
  if (textHex) textHex.value = stateProgress.textColor;

  const barPicker = document.getElementById('pbBarPicker');
  const barHex = document.getElementById('pbBarHex');
  if (barPicker) barPicker.value = stateProgress.barColor;
  if (barHex) barHex.value = stateProgress.barColor;

  const padRange = document.getElementById('pbBottomPadRange');
  const padLabel = document.getElementById('pbBottomPadLabel');
  if (padRange) padRange.value = stateProgress.bottomPadding;
  if (padLabel) padLabel.textContent = `${stateProgress.bottomPadding}px`;

  const demoChk = document.getElementById('pbIncludeDemoCopyChk');
  if (demoChk) demoChk.checked = Boolean(stateProgress.includeDemoCopy);

  const testBgCustom = document.getElementById('pbTestBgCustom');
  if (testBgCustom) testBgCustom.value = stateProgress.previewEmailBg;

  const durLabel = document.getElementById('pbDurationLabel');
  if (durLabel) {
    durLabel.textContent = `${(stateProgress.frameCount * 0.05).toFixed(1)}с`;
  }

  syncSegmentedGroup('.pb-dur-btn', 'data-pb-frames', stateProgress.frameCount, 'pb-dur-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.fest-pat-btn', 'data-festive-pattern', stateProgress.festivePattern, 'fest-pat-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer truncate px-1.5');
  syncSegmentedGroup('.fest-tip-btn', 'data-festive-tip', stateProgress.festiveTip, 'fest-tip-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-wrap-btn', 'data-pb-wrap', stateProgress.wrapMode, 'pb-wrap-btn px-3 py-1.5 rounded-[6px] text-xs font-medium transition cursor-pointer');

  highlightBgGroup('.pb-testbg-btn', 'data-pb-testbg', stateProgress.previewEmailBg);
  syncMatchingProgressPresetChip();
}

function bindProgressEvents() {
  if (listenersBound) return;
  listenersBound = true;

  bindColorPair('pbTextPicker', 'pbTextHex', stateProgress, 'textColor', () => {
    syncMatchingProgressPresetChip();
    updateProgressUiViews(false);
  });

  bindColorPair('pbBarPicker', 'pbBarHex', stateProgress, 'barColor', () => {
    syncMatchingProgressPresetChip();
    updateProgressUiViews(false);
    debouncedRebuildProgressGif();
  });

  document.querySelectorAll('.pb-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-pb-preset');
      const p = PROGRESS_PRESETS[key];
      if (!p) return;

      debouncedRebuildProgressGif.cancel();

      stateProgress.textColor = p.textColor;
      stateProgress.barColor = p.barColor;
      stateProgress.previewEmailBg = p.previewEmailBg;

      applyPresetCdnUrls(stateProgress.cdnUrls, p.cdnUrls, PROGRESS_PRESETS);

      syncProgressControlsFromState();
      activatePresetChip('.pb-preset-btn', btn);
      rebuildProgressGifAndRender();
    });
  });

  const lblInp = document.getElementById('pbLabelInput');
  if (lblInp) {
    lblInp.addEventListener('input', (e) => {
      stateProgress.labelText = sanitizeStr(e.target.value, 32, '');
      updateProgressUiViews(false);
    });
  }

  const pbCurRange = document.getElementById('pbCurrentRange');
  const pbCurNum = document.getElementById('pbCurrentNum');
  const pbMaxRange = document.getElementById('pbMaxRange');
  const pbMaxNum = document.getElementById('pbMaxNum');

  const syncMissionBounds = (newCur, newMax) => {
    const clampedMax = sanitizeInt(newMax, 1, 30, 7);
    const clampedCur = sanitizeInt(newCur, 0, clampedMax, 0);
    stateProgress.maxMissions = clampedMax;
    stateProgress.currentMission = clampedCur;

    if (pbMaxRange) pbMaxRange.value = clampedMax;
    if (pbMaxNum) pbMaxNum.value = clampedMax;
    if (pbCurRange) {
      pbCurRange.max = clampedMax;
      pbCurRange.value = clampedCur;
    }
    if (pbCurNum) {
      pbCurNum.max = clampedMax;
      pbCurNum.value = clampedCur;
    }

    updateProgressUiViews(false);
  };

  if (pbCurRange) {
    pbCurRange.addEventListener('input', (e) => {
      syncMissionBounds(parseInt(e.target.value, 10), stateProgress.maxMissions);
    });
  }
  if (pbCurNum) {
    pbCurNum.addEventListener('input', (e) => {
      syncMissionBounds(parseInt(e.target.value, 10), stateProgress.maxMissions);
    });
  }
  if (pbMaxRange) {
    pbMaxRange.addEventListener('input', (e) => {
      syncMissionBounds(stateProgress.currentMission, parseInt(e.target.value, 10));
    });
  }
  if (pbMaxNum) {
    pbMaxNum.addEventListener('input', (e) => {
      syncMissionBounds(stateProgress.currentMission, parseInt(e.target.value, 10));
    });
  }

  const padRange = document.getElementById('pbBottomPadRange');
  if (padRange) {
    padRange.addEventListener('input', (e) => {
      stateProgress.bottomPadding = sanitizeInt(e.target.value, 0, 36, 0);
      const padLabel = document.getElementById('pbBottomPadLabel');
      if (padLabel) padLabel.textContent = `${stateProgress.bottomPadding}px`;
      updateProgressUiViews(false);
    });
  }

  const demoChk = document.getElementById('pbIncludeDemoCopyChk');
  if (demoChk) {
    demoChk.addEventListener('change', (e) => {
      stateProgress.includeDemoCopy = Boolean(e.target.checked);
      updateProgressCodeOutput();
      saveProgressState();
    });
  }

  document.querySelectorAll('.fest-pat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildProgressGif.cancel();
      stateProgress.festivePattern = sanitizeEnum(
        btn.getAttribute('data-festive-pattern'),
        VALID_PATTERNS,
        'garland_snow'
      );
      syncProgressControlsFromState();
      rebuildProgressGifAndRender();
    });
  });

  document.querySelectorAll('.fest-tip-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildProgressGif.cancel();
      stateProgress.festiveTip = sanitizeEnum(
        btn.getAttribute('data-festive-tip'),
        VALID_TIPS,
        'gift'
      );
      syncProgressControlsFromState();
      rebuildProgressGifAndRender();
    });
  });

  document.querySelectorAll('.pb-dur-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildProgressGif.cancel();
      stateProgress.frameCount = sanitizeEnum(
        parseInt(btn.getAttribute('data-pb-frames'), 10),
        VALID_FRAMES,
        84
      );
      stateProgress.speedName = sanitizeStr(btn.getAttribute('data-pb-speed'), 24, 'Спокойно');
      syncProgressControlsFromState();
      rebuildProgressGifAndRender();
    });
  });

  document.querySelectorAll('.pb-testbg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildProgressGif.cancel();
      stateProgress.previewEmailBg = sanitizeHex(btn.getAttribute('data-pb-testbg'), '#1A1A22');
      const customInp = document.getElementById('pbTestBgCustom');
      if (customInp) customInp.value = stateProgress.previewEmailBg;
      highlightBgGroup('.pb-testbg-btn', 'data-pb-testbg', stateProgress.previewEmailBg);

      if (stateProgress.animStyle === 'festive' && stateProgress.festiveTip !== 'none') {
        rebuildProgressGifAndRender();
      } else {
        updateProgressUiViews(false);
      }
    });
  });

  const testBgCustom = document.getElementById('pbTestBgCustom');
  if (testBgCustom) {
    testBgCustom.addEventListener('input', (e) => {
      stateProgress.previewEmailBg = sanitizeHex(e.target.value, '#1A1A22');
      highlightBgGroup('.pb-testbg-btn', 'data-pb-testbg', stateProgress.previewEmailBg);
      updateProgressUiViews(false);

      if (stateProgress.animStyle === 'festive' && stateProgress.festiveTip !== 'none') {
        debouncedRebuildProgressGif();
      }
    });
  }

  document.querySelectorAll('.pb-wrap-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.wrapMode = sanitizeEnum(btn.getAttribute('data-pb-wrap'), VALID_WRAPS, 'table');
      syncProgressControlsFromState();
      updateProgressCodeOutput();
      saveProgressState();
    });
  });

  const copyBtn = document.getElementById('pbCopyHtmlBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyTextToClipboard(
        buildProgressEmailHtml(false),
        document.getElementById('pbCopyBtnText')
      );
    });
  }
}

/* =========================================================================
   6. ПУБЛИЧНЫЙ КОНТРАКТ МОДУЛЯ ВКЛАДКИ (progressTab)
   ========================================================================= */

export const progressTab = {
  id: 'progress',
  workspaceId: 'workspaceProgress',

  getActiveSubtype() {
    return stateProgress.animStyle;
  },

  init() {
    loadProgressState();
    syncProgressControlsFromState();
    bindProgressEvents();
    rebuildProgressGifAndRender();
  },

  activate(sub) {
    debouncedRebuildProgressGif.cancel();
    const nextSub = sanitizeEnum(sub, VALID_ANIM_STYLES, 'wave');
    const missingTip = nextSub === 'festive' && stateProgress.festiveTip !== 'none' && !stateProgress.assets.tip;
    const changed = stateProgress.animStyle !== nextSub || !stateProgress.assets.bar || missingTip;

    stateProgress.animStyle = nextSub;
    syncProgressControlsFromState();

    if (changed) {
      rebuildProgressGifAndRender();
    } else {
      updateProgressUiViews(true);
    }
    saveProgressState();
  }
};
