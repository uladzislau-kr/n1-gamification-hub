/**
 * tab-progress.js — Модуль «Статус-бар» (Gamification Hub — Email & Inbox)
 * Универсальный VIP-блок статуса миссий, рангов, турниров и прогресса:
 *   - Единая спокойная векторная HTML/CSS-шкала (утопленный капсульный трек + мягкий сатиновый градиент
 *     + деликатная светящаяся точка на границе прогресса — 0 КБ, без искажений на любом проценте 0–100%)
 *   - Три подтипа фоновой атмосферы второго плана (20 FPS, delayCs = 5, < 100 КБ, палитра от нейтрального
 *     якоря #808080 + background-blend-mode: hard-light для сохранения тёплого цвета при светлой инверсии Gmail Dark Mode):
 *       1. bokeh  — «Мягкое боке» (плавное дыхание градиента + расфокусированные оптические круги боке)
 *       2. sparks — «Звёздная пыль» (невесомые парящие золотистые пылинки и ювелирные 4-лучевые микро-искры)
 *       3. aura   — «Сатиновая аура» (минималистичные диагональные световые волны «жидкий шёлк» без частиц)
 *   - Опциональная иллюстративная 2.5D GIF-иконка слева (Retina 2x 112×112 → 56×56px в Email / 48×48px в Inbox,
 *     4×4 SSAA, чистая прозрачность без тёмного ободка: Кубок, Молния, Корона, Щит) + режим «Нет» (всего 1 GIF)
 *   - Режимы компоновки «Карточка» / «Открытый», гибкий правый капсульный бейдж (%, 5 / 7, Свой, Скрыть)
 *     и умная синхронизация чисел в текстах статуса
 *
 * Экспорт: progressTab (контракт вкладки для index.html)
 */

import {
  PureGifEncoder,
  hexToRgb,
  rgbToHex,
  clamp,
  clamp01,
  lerpColor,
  rgbaString,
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
  formatHtmlForInbox,
  syncCodePreWrapping,
  setRenderStatus,
  syncSegmentedGroup,
  highlightBgGroup,
  bindColorPair
} from './core.js';

import {
  PROGRESS_PRESETS,
  SUBTYPE_TITLES,
  PROJECT_PRESET_KEYS,
  ALL_PRESET_KEYS,
  deriveSolidTintHex,
  surfaceBgStyle,
  adaptAccentForLightBg,
  syncPreviewOuterDemoText,
  inferProjectKeyByBg,
  resolvePresetTheme,
  applyPresetCdnUrls,
  seedDefaultCdnUrls,
  mountPresetDropdown
} from './presets.js';

const PROGRESS_FRAME_DELAY_CS = 5; // Честные 20 FPS (50 мс/кадр)
const VALID_SUBTYPES = ['bokeh', 'sparks', 'aura'];
const VALID_ICONS = ['trophy', 'bolt', 'crown', 'shield', 'none'];
const VALID_LAYOUTS = ['card', 'open'];
const VALID_MOTIONS = ['soft', 'normal', 'lively'];
const VALID_BADGE_MODES = ['percent', 'fraction', 'custom', 'none'];
const VALID_BAR_HEIGHTS = [6, 8, 10];
const VALID_SPEED_KEYS = ['calm', 'mid', 'fast'];
const VALID_WRAPS = ['table', 'trtd'];
const VALID_CHANNELS = ['email', 'inbox'];
const VALID_PREVIEW_THEMES = ['base', 'dark'];
const REMOVED_LEGACY_BAR_HEXES = new Set(['#E11D48', '#10B981', '#A855F7']);

const SPEED_PROFILES = {
  calm: { iconFrames: 72, bgFrames: 96, cycleSec: '4.8с · 20 FPS', label: 'Спокойно' },
  mid:  { iconFrames: 56, bgFrames: 72, cycleSec: '3.6с · 20 FPS', label: 'Умеренно' },
  fast: { iconFrames: 40, bgFrames: 52, cycleSec: '2.6с · 20 FPS', label: 'Динамично' }
};

const MOTION_PROFILES = {
  soft:   { floatPx: 1.2, label: 'Мягко' },
  normal: { floatPx: 2.0, label: 'Стандарт' },
  lively: { floatPx: 3.0, label: 'Бодро' }
};

const ICON_META = {
  trophy: { title: 'Кубок',      filename: 'status-icon-trophy-112x112.gif', alt: '🏆' },
  bolt:   { title: 'Молния',     filename: 'status-icon-bolt-112x112.gif',   alt: '⚡' },
  crown:  { title: 'Корона',     filename: 'status-icon-crown-112x112.gif',  alt: '👑' },
  shield: { title: 'Щит',        filename: 'status-icon-shield-112x112.gif', alt: '🛡️' },
  none:   { title: 'Без иконки', filename: '',                               alt: '' }
};

const BG_DIM_LADDER = [
  { w: 288, h: 96 },
  { w: 252, h: 84 },
  { w: 222, h: 74 },
  { w: 192, h: 64 }
];

function getProgressBgMeta(subtype) {
  if (subtype === 'sparks') {
    return {
      width: 288,
      height: 96,
      dimsLabel: '288×96 (20 FPS UI)',
      filename: 'status-bg-sparks-288x96.gif',
      placeholder: 'URL_GIF_STATUS_BG_SPARKS_288X96',
      cdnKey: 'bgSparks',
      cssRepeat: 'no-repeat',
      cssPos: 'center center',
      cssSize: '100% 100%'
    };
  }
  if (subtype === 'aura') {
    return {
      width: 288,
      height: 96,
      dimsLabel: '288×96 (20 FPS UI)',
      filename: 'status-bg-aura-288x96.gif',
      placeholder: 'URL_GIF_STATUS_BG_AURA_288X96',
      cdnKey: 'bgAura',
      cssRepeat: 'no-repeat',
      cssPos: 'center center',
      cssSize: '100% 100%'
    };
  }
  return {
    width: 288,
    height: 96,
    dimsLabel: '288×96 (20 FPS UI)',
    filename: 'status-bg-bokeh-288x96.gif',
    placeholder: 'URL_GIF_STATUS_BG_BOKEH_288X96',
    cdnKey: 'bgBokeh',
    cssRepeat: 'no-repeat',
    cssPos: 'center center',
    cssSize: '100% 100%'
  };
}

const stateProgress = {
  subtype: 'bokeh',
  iconKind: 'trophy',
  layoutMode: 'card',
  motionMode: 'normal',
  badgeMode: 'fraction',
  customBadgeText: 'GOLD',
  barHeight: 8,
  bgIntensity: 100,
  wrapMode: 'table',
  channelMode: 'email',
  presetKey: 'n1bet',
  baseProjectKey: 'n1bet',
  previewTheme: 'base',
  currentStage: 5,
  maxStages: 7,
  kickerText: 'MISSION PROGRESS',
  headlineText: 'Stage 5 of 7',
  subText: '2 stages left to unlock VIP Reward',
  actionHref: '',
  includeDemoCopy: false,
  accentColor: '#FF230A',
  shimmerColor: '#FFD2CC',
  borderDarkColor: '#7A0B00',
  cardBgColor: '#22242E',
  titleColor: '#FFFFFF',
  highlightColor: '#FFC857',
  previewEmailBg: '#1A1A22',
  bottomPadding: 16,
  speedKey: 'calm',
  cdnUrls: {
    icon: '',
    bgBokeh: '',
    bgSparks: '',
    bgAura: ''
  },
  assets: {
    icon: null,
    bg: null
  }
};

let listenersBound = false;
let presetDropdownInstance = null;
let activeCycleBadgeText = '';
let activeIconCycleSec = '3.60';

function getSpeedProfile(speedKey) {
  return SPEED_PROFILES[speedKey] || SPEED_PROFILES.calm;
}

function getMotionProfile(motionMode) {
  return MOTION_PROFILES[motionMode] || MOTION_PROFILES.normal;
}

function getResolvedProgressTheme() {
  return resolvePresetTheme(
    PROGRESS_PRESETS,
    stateProgress.presetKey,
    stateProgress.baseProjectKey,
    'n1bet'
  );
}

function getSmartProgressHighlightHex(resolved) {
  const accRgb = hexToRgb(resolved.accentColor || resolved.barColor);
  const hiRgb = hexToRgb(resolved.highlightColor || resolved.textColor);
  const dr = accRgb[0] - hiRgb[0];
  const dg = accRgb[1] - hiRgb[1];
  const db = accRgb[2] - hiRgb[2];
  const distSq = dr * dr + dg * dg + db * db;

  if (distSq < 4600) {
    const isAlreadyWarmGold = accRgb[0] > 170 && accRgb[1] > 140 && accRgb[2] < 130;
    if (isAlreadyWarmGold) {
      return rgbToHex(lerpColor(hiRgb, [255, 248, 220], 0.46));
    }
    return '#FFC857';
  }
  return String(resolved.highlightColor || resolved.textColor || '#FFC857').toUpperCase();
}

function isProgressPaletteCustom(resolved = getResolvedProgressTheme()) {
  const expectedGold = getSmartProgressHighlightHex(resolved);
  return (
    stateProgress.accentColor.toUpperCase() !== resolved.accentColor.toUpperCase() ||
    stateProgress.shimmerColor.toUpperCase() !== resolved.shimmerColor.toUpperCase() ||
    stateProgress.borderDarkColor.toUpperCase() !== resolved.borderDarkColor.toUpperCase() ||
    stateProgress.titleColor.toUpperCase() !== resolved.titleColor.toUpperCase() ||
    stateProgress.highlightColor.toUpperCase() !== expectedGold.toUpperCase()
  );
}

/* =========================================================================
   1A. ФОНОВЫЕ АНИМАЦИИ КАРТОЧКИ (20 FPS, HARD-LIGHT ПАЛИТРА ОТ #808080, < 96 КБ)
   ========================================================================= */

const PB_BG_HUE_LANES = 7;
const PB_BG_BRIGHT_STEPS = 36; // 7 × 36 = 252 плавных гамма-шага без дизеринга и полос
const PB_BG_GAMMA = 1.15;
const PB_BG_INV_GAMMA = 1 / PB_BG_GAMMA;

/**
 * 256-цветная палитра от нейтрального якоря #808080 для CSS background-blend-mode: hard-light:
 *   - index 0: 100% прозрачный (чистый базовый тон карточки/письма без свечения)
 *   - 1..252: 7 цветовых дорожек (шампань/золото -> янтарь -> мягкий брендовый свет) × 36 гамма-уровней.
 *   Сохраняет мягкий тёплый оттенок как на тёмных карточках, так и при светлой инверсии Gmail Dark Mode.
 */
function buildProgressHardLightBgPalette(colors, subtype, intensityScale = 1.0) {
  const palette = new Array(256);
  const neutral = [128, 128, 128];
  palette[0] = [0, 0, 0];
  for (let i = 1; i < 256; i++) palette[i] = [128, 128, 128];

  const goldTint = lerpColor(colors.highlightRgb, [255, 236, 184], 0.32);
  const accentLifted = lerpColor(colors.accentRgb, colors.shimmerRgb, 0.28);
  const midAmber = lerpColor(goldTint, accentLifted, 0.46);

  let baseCap0 = 0.40;
  let baseCap1 = 0.34;
  if (subtype === 'sparks') {
    baseCap0 = 0.56;
    baseCap1 = 0.46;
  } else if (subtype === 'aura') {
    baseCap0 = 0.34;
    baseCap1 = 0.30;
  }

  const maxCap0 = clamp(baseCap0 * intensityScale, 0.14, 0.72);
  const maxCap1 = clamp(baseCap1 * intensityScale, 0.12, 0.64);

  for (let m = 0; m < PB_BG_HUE_LANES; m++) {
    const mix = m / (PB_BG_HUE_LANES - 1);
    const tint = mix <= 0.5
      ? lerpColor(goldTint, midAmber, mix / 0.5)
      : lerpColor(midAmber, accentLifted, (mix - 0.5) / 0.5);
    const maxCap = maxCap0 * (1 - mix) + maxCap1 * mix;

    for (let e = 0; e < PB_BG_BRIGHT_STEPS; e++) {
      const level = Math.pow((e + 1) / PB_BG_BRIGHT_STEPS, PB_BG_GAMMA);
      palette[1 + m * PB_BG_BRIGHT_STEPS + e] = lerpColor(neutral, tint, level * maxCap);
    }
  }

  return palette;
}

function flushProgressBgToPixels(bufGold, bufAccent, W, H, pixels, gain = 1.22, minThreshold = 0.008) {
  const total = W * H;
  for (let i = 0; i < total; i++) {
    const g = bufGold[i];
    const a = bufAccent[i];
    const sum = g + a;

    if (sum <= minThreshold) {
      pixels[i] = 0;
      continue;
    }

    const energy = clamp01(1 - Math.exp(-gain * sum));
    const eLinear = Math.pow(energy, PB_BG_INV_GAMMA) * PB_BG_BRIGHT_STEPS;
    if (eLinear < 0.46) {
      pixels[i] = 0;
      continue;
    }

    const mix = clamp01(a / sum);
    const eIdx = clamp(Math.round(eLinear) - 1, 0, PB_BG_BRIGHT_STEPS - 1);
    const mIdx = clamp(Math.round(mix * (PB_BG_HUE_LANES - 1)), 0, PB_BG_HUE_LANES - 1);
    pixels[i] = 1 + mIdx * PB_BG_BRIGHT_STEPS + eIdx;
  }
}

function fillProgressAmbientVeil(bufGold, bufAccent, W, H, theta, strengthScale = 1.0) {
  const g1x = W * (0.18 + 0.06 * Math.sin(theta));
  const g1y = H * (0.42 + 0.16 * Math.cos(theta));
  const g2x = W * (0.52 - 0.05 * Math.cos(theta));
  const g2y = H * (0.76 - 0.14 * Math.sin(theta));

  const a1x = W * (0.84 + 0.05 * Math.cos(theta));
  const a1y = H * (0.52 + 0.16 * Math.sin(theta));
  const a2x = W * (0.64 - 0.05 * Math.sin(theta));
  const a2y = H * (0.24 + 0.12 * Math.cos(theta));

  const gAmp1 = (0.19 + 0.04 * Math.sin(theta + 0.4)) * strengthScale;
  const gAmp2 = (0.12 + 0.03 * Math.cos(theta - 0.8)) * strengthScale;
  const aAmp1 = (0.21 + 0.04 * Math.cos(theta)) * strengthScale;
  const aAmp2 = (0.11 + 0.03 * Math.sin(theta + 1.2)) * strengthScale;

  const invSigX1 = 1 / (W * 0.27);
  const invSigY1 = 1 / (H * 0.72);
  const invSigX2 = 1 / (W * 0.23);
  const invSigY2 = 1 / (H * 0.64);

  for (let y = 0; y < H; y++) {
    const row = y * W;
    const gy1Sq = ((y - g1y) * invSigY1) ** 2;
    const gy2Sq = ((y - g2y) * invSigY2) ** 2;
    const ay1Sq = ((y - a1y) * invSigY1) ** 2;
    const ay2Sq = ((y - a2y) * invSigY2) ** 2;

    for (let x = 0; x < W; x++) {
      const dG1 = ((x - g1x) * invSigX1) ** 2 + gy1Sq;
      const dG2 = ((x - g2x) * invSigX2) ** 2 + gy2Sq;
      const dA1 = ((x - a1x) * invSigX1) ** 2 + ay1Sq;
      const dA2 = ((x - a2x) * invSigX2) ** 2 + ay2Sq;

      bufGold[row + x] = (dG1 < 4.5 ? Math.exp(-dG1) * gAmp1 : 0) + (dG2 < 4.5 ? Math.exp(-dG2) * gAmp2 : 0);
      bufAccent[row + x] = (dA1 < 4.5 ? Math.exp(-dA1) * aAmp1 : 0) + (dA2 < 4.5 ? Math.exp(-dA2) * aAmp2 : 0);
    }
  }
}

function splatProgressSoftBokehDisc(bufGold, bufAccent, W, H, cx, cy, radius, strength, accentMix) {
  if (strength <= 0.004 || radius <= 1.0) return;
  const x0 = Math.max(0, Math.floor(cx - radius - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + radius + 1));
  const y0 = Math.max(0, Math.floor(cy - radius - 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + radius + 1));
  if (x0 > x1 || y0 > y1) return;

  const invR = 1 / radius;
  const gMul = strength * (1 - accentMix);
  const aMul = strength * accentMix;

  for (let py = y0; py <= y1; py++) {
    const ny = (py - cy) * invR;
    const nySq = ny * ny;
    const row = py * W;

    for (let px = x0; px <= x1; px++) {
      const nx = (px - cx) * invR;
      const rSq = nx * nx + nySq;
      if (rSq >= 1.0) continue;

      const r = Math.sqrt(rSq);
      const edgeU = clamp01((1 - r) / 0.40);
      const lensRim = edgeU * edgeU * (3 - 2 * edgeU) * (0.68 + 0.32 * r);
      bufGold[row + px] += lensRim * gMul;
      bufAccent[row + px] += lensRim * aMul;
    }
  }
}

function splatProgressSparkMote(bufGold, bufAccent, W, H, cx, cy, radius, strength, accentMix, isStar) {
  if (strength <= 0.008 || radius <= 0.45) return;
  const reach = isStar ? radius * 2.5 : radius * 2.15;
  const x0 = Math.max(0, Math.floor(cx - reach - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + reach + 1));
  const y0 = Math.max(0, Math.floor(cy - reach - 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + reach + 1));
  if (x0 > x1 || y0 > y1) return;

  const invReach = 1 / reach;
  const invCoreSq = 1 / (radius * radius * 0.68);
  const gMul = strength * (1 - accentMix);
  const aMul = strength * accentMix;

  for (let py = y0; py <= y1; py++) {
    const dy = py - cy;
    const dySq = dy * dy;
    const row = py * W;

    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      const distSq = dx * dx + dySq;
      const dist = Math.sqrt(distSq);
      if (dist >= reach) continue;

      const hU = 1 - dist * invReach;
      const softHalo = hU * hU * 0.28;

      let core = 0;
      if (isStar) {
        const ax = Math.abs(dx) / (radius * 2.2);
        const ay = Math.abs(dy) / (radius * 2.2);
        const st = 1 - (Math.pow(ax, 0.54) + Math.pow(ay, 0.54));
        if (st > 0) core = clamp01(st / 0.50) * 0.92;
      } else if (distSq * invCoreSq < 4.5) {
        core = Math.exp(-distSq * invCoreSq) * 0.82;
      }

      const val = softHalo + core;
      bufGold[row + px] += val * gMul;
      bufAccent[row + px] += val * aMul;
    }
  }
}

// 1. Конфигурация «Мягкое боке» (плавные расфокусированные диски второго плана)
const STATUS_BOKEH_ORBS = [
  { x: 0.09, y: 0.66, r: 15.0, ox:  4.6, oy: -3.2, phase: 0.04, mix: 0.06, str: 0.32 },
  { x: 0.20, y: 0.26, r:  9.2, ox: -3.8, oy:  2.8, phase: 0.37, mix: 0.10, str: 0.35 },
  { x: 0.33, y: 0.58, r: 18.2, ox:  4.8, oy:  3.4, phase: 0.71, mix: 0.16, str: 0.27 },
  { x: 0.46, y: 0.24, r:  7.8, ox: -3.6, oy: -2.8, phase: 0.18, mix: 0.24, str: 0.34 },
  { x: 0.56, y: 0.76, r: 14.0, ox:  4.2, oy: -3.4, phase: 0.53, mix: 0.36, str: 0.30 },
  { x: 0.67, y: 0.32, r: 10.6, ox: -4.4, oy:  3.0, phase: 0.86, mix: 0.52, str: 0.33 },
  { x: 0.77, y: 0.74, r: 11.8, ox:  3.8, oy: -2.9, phase: 0.29, mix: 0.68, str: 0.31 },
  { x: 0.87, y: 0.28, r: 16.4, ox: -4.8, oy:  3.2, phase: 0.64, mix: 0.82, str: 0.29 },
  { x: 0.94, y: 0.68, r:  8.6, ox: -3.4, oy: -2.8, phase: 0.91, mix: 0.88, str: 0.33 }
];

// 2. Конфигурация «Звёздная пыль» (невесомые золотые пылинки и крошечные 4-лучевые искорки)
const STATUS_SPARK_MOTES = [
  { x0: 0.06, y0: 0.68, vx:  14, vy: -15, r: 1.45, sway: 2.8, freq: 1.5, seed: 0.03, mix: 0.06, star: false, str: 0.72 },
  { x0: 0.13, y0: 0.28, vx:  10, vy: -12, r: 2.05, sway: 2.4, freq: 1.2, seed: 0.48, mix: 0.08, star: true,  str: 0.86 },
  { x0: 0.19, y0: 0.80, vx:  16, vy: -18, r: 1.25, sway: 3.1, freq: 1.8, seed: 0.21, mix: 0.10, star: false, str: 0.68 },
  { x0: 0.26, y0: 0.42, vx: -11, vy: -14, r: 1.55, sway: 2.6, freq: 1.4, seed: 0.74, mix: 0.14, star: false, str: 0.74 },
  { x0: 0.32, y0: 0.22, vx:  13, vy:  11, r: 1.35, sway: 2.5, freq: 1.6, seed: 0.37, mix: 0.16, star: false, str: 0.66 },
  { x0: 0.38, y0: 0.74, vx:  15, vy: -16, r: 2.15, sway: 2.8, freq: 1.3, seed: 0.89, mix: 0.20, star: true,  str: 0.84 },
  { x0: 0.44, y0: 0.50, vx: -13, vy: -13, r: 1.30, sway: 2.4, freq: 1.9, seed: 0.14, mix: 0.24, star: false, str: 0.70 },
  { x0: 0.50, y0: 0.26, vx:  14, vy: -11, r: 1.60, sway: 3.0, freq: 1.5, seed: 0.62, mix: 0.32, star: false, str: 0.72 },
  { x0: 0.56, y0: 0.82, vx:  12, vy: -19, r: 1.40, sway: 2.7, freq: 1.7, seed: 0.31, mix: 0.38, star: false, str: 0.68 },
  { x0: 0.61, y0: 0.34, vx: -12, vy: -12, r: 2.25, sway: 2.5, freq: 1.2, seed: 0.82, mix: 0.44, star: true,  str: 0.88 },
  { x0: 0.67, y0: 0.64, vx:  16, vy: -15, r: 1.35, sway: 2.9, freq: 1.6, seed: 0.49, mix: 0.54, star: false, str: 0.70 },
  { x0: 0.72, y0: 0.20, vx:  11, vy:  13, r: 1.50, sway: 2.6, freq: 1.5, seed: 0.09, mix: 0.62, star: false, str: 0.72 },
  { x0: 0.77, y0: 0.78, vx: -14, vy: -17, r: 2.00, sway: 2.4, freq: 1.3, seed: 0.67, mix: 0.70, star: true,  str: 0.82 },
  { x0: 0.82, y0: 0.44, vx:  15, vy: -13, r: 1.30, sway: 2.8, freq: 1.8, seed: 0.26, mix: 0.76, star: false, str: 0.68 },
  { x0: 0.87, y0: 0.24, vx: -11, vy:  12, r: 1.95, sway: 2.3, freq: 1.2, seed: 0.77, mix: 0.82, star: true,  str: 0.80 },
  { x0: 0.91, y0: 0.68, vx:  13, vy: -16, r: 1.45, sway: 2.7, freq: 1.6, seed: 0.54, mix: 0.88, star: false, str: 0.72 },
  { x0: 0.95, y0: 0.38, vx: -13, vy: -11, r: 1.30, sway: 2.5, freq: 1.7, seed: 0.17, mix: 0.90, star: false, str: 0.66 },
  { x0: 0.23, y0: 0.16, vx:  12, vy:  12, r: 1.85, sway: 2.2, freq: 1.3, seed: 0.93, mix: 0.12, star: true,  str: 0.78 }
];

/**
 * 3. Аналитический рендер «Сатиновая аура» (гладкие диагональные волны света без единой частицы).
 */
function fillProgressSatinAura(bufGold, bufAccent, W, H, theta) {
  const invW = 1 / Math.max(1, W - 1);
  const invH = 1 / Math.max(1, H - 1);
  const breath = 0.5 - 0.5 * Math.cos(theta);

  for (let y = 0; y < H; y++) {
    const ny = y * invH;
    const vEnv = 0.55 + 0.45 * Math.sin(ny * Math.PI);
    const row = y * W;

    for (let x = 0; x < W; x++) {
      const nx = x * invW;

      // Диагональная шёлковая волна 1 (золотистое свечение слева-сверху к центру)
      const diag1 = nx * 0.78 + ny * 0.34 + 0.08 * Math.sin(ny * Math.PI * 2 + theta);
      const ribbon1 = Math.pow(0.5 + 0.5 * Math.cos((diag1 * 1.35 - theta / (Math.PI * 2)) * Math.PI * 2), 2.8);

      // Встречная мягкая каустика 2 (брендовый тёплый отсвет в правой части блока)
      const diag2 = nx * 0.85 - ny * 0.32 + 0.06 * Math.cos(nx * Math.PI * 2 - theta);
      const ribbon2 = Math.pow(0.5 + 0.5 * Math.sin((diag2 * 1.15 - theta / (Math.PI * 2)) * Math.PI * 2 + 1.1), 3.2);

      // Спокойное угловое свечение за зоной 2.5D-иконки и правого бейджа
      const leftCorner = Math.exp(-((nx - 0.12) ** 2 / 0.065 + (ny - 0.48) ** 2 / 0.36)) * (0.20 + 0.08 * breath);
      const rightCorner = Math.exp(-((nx - 0.88) ** 2 / 0.075 + (ny - 0.45) ** 2 / 0.38)) * (0.22 - 0.06 * breath);

      bufGold[row + x] = (ribbon1 * 0.36 * (1.05 - nx * 0.45) + leftCorner) * vEnv;
      bufAccent[row + x] = (ribbon2 * 0.34 * (0.35 + nx * 0.65) + rightCorner) * vEnv;
    }
  }
}

function generateProgressBgGif(subtype, colors, anim, customDims = null) {
  const meta = getProgressBgMeta(subtype);
  const W = customDims ? customDims.w : meta.width;
  const H = customDims ? customDims.h : meta.height;
  const sizeScale = W / meta.width;
  const total = W * H;
  const tau = Math.PI * 2;

  const frameCount = anim.bgFrames || 96;
  const delayCs = anim.bgDelayCs || PROGRESS_FRAME_DELAY_CS;
  const bFactor = clamp((anim.bgIntensity || 100) / 100, 0.4, 1.5);

  const palette = buildProgressHardLightBgPalette(colors, subtype, bFactor);
  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs,
    transparent: true,
    transparentIndex: 0
  });

  const bufGold = new Float32Array(total);
  const bufAccent = new Float32Array(total);
  const pixels = new Uint8Array(total);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;

    if (subtype === 'sparks') {
      fillProgressAmbientVeil(bufGold, bufAccent, W, H, theta, 0.38);

      for (let i = 0; i < STATUS_SPARK_MOTES.length; i++) {
        const mt = STATUS_SPARK_MOTES[i];
        const u = (phase + mt.seed) % 1;
        const env = Math.pow(Math.sin(u * Math.PI), 1.45);
        if (env <= 0.02) continue;

        const drift = u - 0.5;
        const waveAng = u * tau * mt.freq + mt.seed * tau;
        const swayX = Math.sin(waveAng) * mt.sway;
        const swayY = Math.cos(waveAng * 0.75) * (mt.sway * 0.55);

        const cx = mt.x0 * W + (mt.vx * drift + swayX) * sizeScale;
        const cy = mt.y0 * H + (mt.vy * drift + swayY) * sizeScale;
        const rad = mt.r * sizeScale * (0.84 + 0.16 * env);
        splatProgressSparkMote(bufGold, bufAccent, W, H, cx, cy, rad, mt.str * env, mt.mix, mt.star);
      }

      flushProgressBgToPixels(bufGold, bufAccent, W, H, pixels, 1.32, 0.010);
    } else if (subtype === 'aura') {
      fillProgressSatinAura(bufGold, bufAccent, W, H, theta);
      flushProgressBgToPixels(bufGold, bufAccent, W, H, pixels, 1.26, 0.007);
    } else {
      fillProgressAmbientVeil(bufGold, bufAccent, W, H, theta, 0.92);

      for (let i = 0; i < STATUS_BOKEH_ORBS.length; i++) {
        const orb = STATUS_BOKEH_ORBS[i];
        const breath = 0.5 - 0.5 * Math.cos(theta - orb.phase * tau);
        const env = 0.30 + 0.70 * breath;
        const cx = orb.x * W + Math.sin(theta + orb.phase * tau) * orb.ox * sizeScale;
        const cy = orb.y * H + Math.cos(theta + orb.phase * tau) * orb.oy * sizeScale;
        const rad = orb.r * sizeScale * (0.91 + 0.09 * breath);
        splatProgressSoftBokehDisc(bufGold, bufAccent, W, H, cx, cy, rad, orb.str * env, orb.mix);
      }

      flushProgressBgToPixels(bufGold, bufAccent, W, H, pixels, 1.20, 0.008);
    }

    encoder.addFrame(pixels, delayCs);
  }

  return encoder.finish();
}

/* =========================================================================
   1B. ИЛЛЮСТРАТИВНЫЕ 2.5D-ИКОНКИ СТАТУСА (112×112 → 56×56px, 4×4 SSAA, ЧИСТАЯ ПРОЗРАЧНОСТЬ)
   ========================================================================= */

function buildProgressIcon256Palette(colors) {
  const palette = new Array(256);
  palette[0] = [0, 0, 0];

  const pureWhite = [255, 255, 255];

  // 1..80: Иллюстративный 2.5D брендовый корпус / эмаль
  const deepBody = lerpColor(colors.borderDarkRgb, [22, 10, 18], 0.36);
  const warmAccent = lerpColor(colors.accentRgb, [255, 96, 68], 0.22);
  const brightAccent = lerpColor(warmAccent, colors.shimmerRgb, 0.56);
  for (let i = 0; i < 80; i++) {
    const t = i / 79;
    let rgb;
    if (t <= 0.30) {
      rgb = lerpColor(deepBody, colors.borderDarkRgb, t / 0.30);
    } else if (t <= 0.66) {
      rgb = lerpColor(colors.borderDarkRgb, warmAccent, (t - 0.30) / 0.36);
    } else if (t <= 0.90) {
      rgb = lerpColor(warmAccent, brightAccent, (t - 0.66) / 0.24);
    } else {
      rgb = lerpColor(brightAccent, [255, 244, 236], (t - 0.90) / 0.10);
    }
    palette[1 + i] = rgb;
  }

  // 81..160: Иллюстративное 24K золото (кубок, молния, корона, оправа щита)
  const goldDeep = lerpColor(colors.highlightRgb, [62, 30, 6], 0.70);
  const goldMid = lerpColor(colors.highlightRgb, [246, 174, 36], 0.46);
  const goldBright = lerpColor(goldMid, [255, 236, 168], 0.62);
  for (let i = 0; i < 80; i++) {
    const t = i / 79;
    let rgb;
    if (t <= 0.30) {
      rgb = lerpColor(goldDeep, goldMid, t / 0.30);
    } else if (t <= 0.74) {
      rgb = lerpColor(goldMid, goldBright, (t - 0.30) / 0.44);
    } else {
      rgb = lerpColor(goldBright, pureWhite, (t - 0.74) / 0.26);
    }
    palette[81 + i] = rgb;
  }

  // 161..208: Тёпло-золотые полутона сглаживания контура без тёмных пикселей фона
  const rimGlowGold = lerpColor(colors.highlightRgb, [255, 226, 148], 0.44);
  for (let i = 0; i < 18; i++) {
    const mix = (i + 1) / 19;
    const bodyRef = lerpColor(colors.borderDarkRgb, brightAccent, (i % 6) / 5);
    palette[161 + i] = lerpColor(bodyRef, rimGlowGold, 0.22 + mix * 0.54);
  }
  for (let i = 0; i < 14; i++) {
    const mix = (i + 1) / 15;
    palette[179 + i] = lerpColor(goldMid, [255, 244, 204], mix * 0.76);
  }
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 2) / 7;
    const mix = (i % 2 === 0) ? 0.35 : 0.68;
    palette[193 + i] = lerpColor(
      lerpColor(colors.borderDarkRgb, brightAccent, row),
      lerpColor(goldDeep, goldBright, row),
      mix
    );
  }

  // 209..232: Чистые золотисто-кремовые микро-искры вокруг иконки
  const sparkStart = lerpColor(colors.highlightRgb, [244, 168, 52], 0.42);
  const sparkMid = lerpColor(colors.highlightRgb, [255, 232, 162], 0.58);
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    palette[209 + i] = t < 0.55
      ? lerpColor(sparkStart, sparkMid, t / 0.55)
      : lerpColor(sparkMid, [255, 252, 238], (t - 0.55) / 0.45);
  }

  // 233..255: Сапфировые и изумрудные акценты для инкрустации короны
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    palette[233 + i] = t < 0.5
      ? lerpColor([14, 78, 128], [44, 188, 242], t / 0.5)
      : lerpColor([44, 188, 242], [234, 252, 255], (t - 0.5) / 0.5);
  }
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    palette[245 + i] = t < 0.5
      ? lerpColor([12, 72, 46], [32, 192, 118], t / 0.5)
      : lerpColor([32, 192, 118], [232, 255, 242], (t - 0.5) / 0.5);
  }

  return palette;
}

function createExactRgb24Mapper(palette) {
  const cache = new Map();
  return (r, g, b) => {
    const key = (r << 16) | (g << 8) | b;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;

    let bestIdx = 1;
    let bestDist = 1e9;
    for (let i = 1; i < 256; i++) {
      const p = palette[i];
      const dr = r - p[0];
      const dg = g - p[1];
      const db = b - p[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
        if (d === 0) break;
      }
    }
    cache.set(key, bestIdx);
    return bestIdx;
  };
}

function sampleIconRamp(palette, kind, t) {
  let start = 1;
  let count = 80;
  if (kind === 'gold') { start = 81; count = 80; }
  else if (kind === 'cyan') { start = 233; count = 12; }
  else if (kind === 'emerald') { start = 245; count = 11; }

  const pos = clamp01(t) * (count - 1);
  const i0 = Math.floor(pos);
  const i1 = Math.min(count - 1, i0 + 1);
  const frac = pos - i0;
  return frac <= 0.001 ? palette[start + i0] : lerpColor(palette[start + i0], palette[start + i1], frac);
}

function sdRoundedBox2D(px, py, hw, hh, r) {
  const qx = Math.abs(px) - (hw - r);
  const qy = Math.abs(py) - (hh - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdPolygon2D(px, py, verts) {
  let dSq = 1e9;
  let s = 1;
  const n = verts.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const vx = verts[i][0];
    const vy = verts[i][1];
    const wx = verts[j][0];
    const wy = verts[j][1];
    const ex = wx - vx;
    const ey = wy - vy;
    const pxv = px - vx;
    const pyv = py - vy;
    const h = clamp01((pxv * ex + pyv * ey) / (ex * ex + ey * ey));
    const bx = pxv - ex * h;
    const by = pyv - ey * h;
    const distSq = bx * bx + by * by;
    if (distSq < dSq) dSq = distSq;

    const c1 = py >= vy;
    const c2 = py < wy;
    const c3 = ex * pyv > ey * pxv;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(dSq);
}

function evalFivePointStarFacet(px, py, rOut, rIn) {
  const r = Math.sqrt(px * px + py * py);
  if (r > rOut + 0.5) return null;
  const tau = Math.PI * 2;
  let ang = Math.atan2(py, px) + Math.PI * 0.5;
  if (ang < 0) ang += tau;
  const sector = tau / 5;
  const halfSec = sector * 0.5;
  const sectorIdx = Math.floor(ang / sector);
  const localA = ang % sector;
  const signedA = localA <= halfSec ? localA : localA - sector;
  const absA = Math.abs(signedA);

  const xVal = rIn * Math.sin(halfSec);
  const yVal = -rIn * Math.cos(halfSec);
  const dirX = Math.sin(absA);
  const dirY = -Math.cos(absA);
  const edgeDx = xVal;
  const edgeDy = yVal + rOut;
  const denom = dirX * edgeDy - dirY * edgeDx;
  const tRay = Math.abs(denom) > 1e-5 ? ((-rOut * edgeDx) / denom) : rIn;

  if (r > tRay) return null;
  return { r, tRay, sectorIdx, signedA, absA };
}

/**
 * 1. Иллюстративный 2.5D Кубок (Trophy): объёмная золотая чаша с эллиптическим устьем,
 *    фигурными боковыми ручками, точёной ножкой и постаментом с золотым шильдиком.
 */
function eval25DTrophyIconRgb(x, y, sheenPos, breath01, palette) {
  const diag = (x * 0.72 + y * 0.44 - sheenPos) / 21.0;
  const sheen = Math.exp(-(diag * diag)) * 0.22;
  const rimBoost = breath01 * 0.10;
  const absX = Math.abs(x);

  // A. Устье и верхний обод чаши (y: -31.8 .. -25.8)
  const mouthOuter = (x / 21.8) ** 2 + ((y + 28.6) / 3.4) ** 2;
  if (mouthOuter <= 1.0) {
    const mouthInner = (x / 18.2) ** 2 + ((y + 28.8) / 2.1) ** 2;
    if (mouthInner <= 1.0) {
      const innerGrad = clamp01(0.16 + (x / 36.0) * 0.22 + ((y + 30.8) / 4.2) * 0.16);
      return sampleIconRamp(palette, 'gold', innerGrad);
    }
    const rimLit = clamp01(0.56 - x / 44.0 - (y + 28.6) / 8.0);
    return sampleIconRamp(palette, 'gold', 0.42 + rimLit * 0.48 + sheen * 0.6 + rimBoost * 0.6);
  }

  // Профиль ширины чаши по высоте
  const uBowl = clamp01((y + 28.0) / 31.0);
  const bowlW = (y >= -28.2 && y <= 3.2)
    ? (3.8 + 17.2 * Math.cos(uBowl * Math.PI * 0.46))
    : -1;

  // B. Основная золотая чаша (перед ручками)
  if (bowlW > 0 && absX <= bowlW) {
    const nx = x / Math.max(1, bowlW);
    const cyl = Math.sqrt(Math.max(0.04, 1 - nx * nx));
    const sideLight = clamp01(0.56 - nx * 0.42);
    const specStripe = Math.exp(-((nx + 0.36) * (nx + 0.36)) * 13.0) * 0.30;
    const lowerCurveShade = uBowl > 0.72 ? (uBowl - 0.72) * 0.42 : 0;
    const underLipHighlight = uBowl < 0.08 ? (1 - uBowl / 0.08) * 0.12 : 0;
    const val = 0.18 + cyl * 0.24 + sideLight * 0.38 + specStripe + underLipHighlight - lowerCurveShade + sheen + rimBoost * 0.5;
    return sampleIconRamp(palette, 'gold', val);
  }

  // C. Парные изогнутые ручки кубка (y: -26.5 .. -2.5)
  if (y >= -26.5 && y <= -2.5 && absX <= 33.0) {
    const side = x >= 0 ? 1 : -1;
    const lx = x - side * 19.6;
    const ly = y + 15.2;
    const ang = -side * 0.24;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const rx = lx * ca + ly * sa;
    const ry = -lx * sa + ly * ca;

    const rOuter = Math.sqrt((rx / 11.4) ** 2 + (ry / 10.6) ** 2);
    const rInner = Math.sqrt((rx / 7.3) ** 2 + (ry / 6.7) ** 2);
    if (rOuter <= 1.0 && rInner >= 1.0) {
      const tubeT = (rOuter - 0.64) / 0.36;
      const tubeDome = Math.sin(clamp01((rOuter - 0.64) / 0.36) * Math.PI);
      const topLight = clamp01(0.55 - ry / 22.0 - side * 0.10);
      return sampleIconRamp(palette, 'gold', 0.24 + topLight * 0.42 + tubeDome * 0.22 - tubeT * 0.04 + sheen * 0.7 + rimBoost * 0.5);
    }
  }

  // D. Кольцо-перехват и точёная ножка кубка (y: +2.6 .. +19.2)
  if (sdRoundedBox2D(x, y - 4.2, 7.2, 2.2, 1.1) <= 0) {
    const ringLit = clamp01(0.62 - x / 16.0);
    return sampleIconRamp(palette, 'gold', 0.34 + ringLit * 0.50 + sheen + rimBoost * 0.5);
  }

  if (y >= 5.6 && y <= 17.6) {
    const vStem = (y - 5.6) / 12.0;
    const stemW = 3.9 + 5.8 * (vStem * vStem);
    if (absX <= stemW) {
      const nx = x / stemW;
      const spec = Math.exp(-((nx + 0.32) ** 2) * 10.0) * 0.26;
      const lit = clamp01(0.54 - nx * 0.40);
      return sampleIconRamp(palette, 'gold', 0.22 + lit * 0.46 + spec + sheen * 0.8);
    }
  }

  if (sdRoundedBox2D(x, y - 18.2, 12.6, 2.2, 1.1) <= 0) {
    const stepLit = clamp01(0.60 - x / 26.0);
    return sampleIconRamp(palette, 'gold', 0.32 + stepLit * 0.48 + sheen);
  }

  // E. Двухъярусный постамент с брендовой базой и золотым шильдиком (y: +19.8 .. +33.4)
  if (sdRoundedBox2D(x, y - 25.4, 16.4, 5.6, 2.0) <= 0) {
    if (sdRoundedBox2D(x, y - 25.4, 10.4, 2.8, 1.0) <= 0) {
      const plaqueLit = clamp01(0.64 - x / 24.0 - (y - 25.4) / 8.0);
      return sampleIconRamp(palette, 'gold', 0.42 + plaqueLit * 0.46 + sheen + rimBoost * 0.6);
    }
    const baseTilt = clamp01(0.56 - x / 36.0 - (y - 25.4) / 16.0);
    return sampleIconRamp(palette, 'body', 0.18 + baseTilt * 0.50 + sheen * 0.35 + rimBoost * 0.4);
  }

  if (sdRoundedBox2D(x, y - 31.4, 19.2, 2.2, 1.1) <= 0) {
    const footLit = clamp01(0.58 - x / 40.0);
    return sampleIconRamp(palette, 'gold', 0.28 + footLit * 0.48 + sheen * 0.6);
  }

  return null;
}

const BOLT_POLYGON_VERTS = [
  [10.5, -34.0],
  [-20.5, 2.2],
  [-2.6, 2.2],
  [-11.8, 34.5],
  [20.8, -3.6],
  [2.6, -3.6]
];

/**
 * 2. Иллюстративная 2.5D Молния (Lightning Bolt): гранёный золотой корпус с фаской и тёплым 3D-объёмом.
 */
function eval25DBoltIconRgb(x, y, sheenPos, breath01, palette) {
  if (Math.abs(x) > 26.0 || Math.abs(y) > 38.0) return null;

  const diag = (x * 0.70 + y * 0.48 - sheenPos) / 20.0;
  const sheen = Math.exp(-(diag * diag)) * 0.24;
  const rimBoost = breath01 * 0.12;

  const dFront = sdPolygon2D(x + 1.2, y + 1.0, BOLT_POLYGON_VERTS) - 1.35;
  if (dFront <= 0) {
    if (dFront > -2.9) {
      const bevelLit = clamp01(0.66 - x / 52.0 - y / 76.0);
      return sampleIconRamp(palette, 'gold', 0.46 + bevelLit * 0.46 + sheen * 0.7 + rimBoost * 0.7);
    }

    const spineX = -0.24 * y;
    const isLeftPlane = (x + 1.2) <= spineX;
    const ridgeGlow = Math.exp(-(((x + 1.2) - spineX) ** 2) / 3.6) * 0.20;
    const vGrad = clamp01(0.55 - y / 82.0);
    const baseGold = isLeftPlane ? (0.48 + vGrad * 0.30) : (0.28 + vGrad * 0.24);
    return sampleIconRamp(palette, 'gold', clamp01(baseGold + ridgeGlow + sheen + rimBoost * 0.6));
  }

  const dExtrude = sdPolygon2D(x - 2.3, y - 2.5, BOLT_POLYGON_VERTS) - 1.45;
  if (dExtrude <= 0) {
    const extLit = clamp01(0.54 - y / 76.0);
    return sampleIconRamp(palette, 'body', 0.24 + extLit * 0.46 + rimBoost * 0.5);
  }

  return null;
}

/**
 * 3. Иллюстративная 2.5D Корона (Crown): фронтальный VIP-значок с золотыми зубцами, бархатным куполом и самоцветами.
 */
function eval25DCrownIconRgb(x, y, sheenPos, breath01, palette) {
  const diag = (x * 0.76 + y * 0.36 - sheenPos) / 22.0;
  const sheen = Math.exp(-(diag * diag)) * 0.22;
  const absX = Math.abs(x);
  const rimBoost = breath01 * 0.10;

  const tips = [
    { cx: 0, cy: -26.5, r: 4.8 },
    { cx: -27.5, cy: -17.5, r: 4.2 },
    { cx: 27.5, cy: -17.5, r: 4.2 }
  ];
  for (let i = 0; i < 3; i++) {
    const tp = tips[i];
    const dx = (x - tp.cx) / tp.r;
    const dy = (y - tp.cy) / tp.r;
    if (dx * dx + dy * dy <= 1.0) {
      const dome = clamp01(0.62 - dx * 0.28 - dy * 0.36);
      return sampleIconRamp(palette, 'gold', 0.38 + dome * 0.50 + sheen * 0.5 + rimBoost * 0.6);
    }
  }

  const dBand = sdRoundedBox2D(x, y - 19.5, 29.5, 7.2, 3.6);
  if (dBand <= 0) {
    if (sdRoundedBox2D(x, y - 19.5, 4.4, 4.4, 2.0) <= 0) {
      return sampleIconRamp(palette, 'body', 0.45 + 0.36 * breath01);
    }
    if (sdRoundedBox2D(x + 16.5, y - 19.5, 3.5, 3.5, 1.7) <= 0) {
      return sampleIconRamp(palette, 'emerald', 0.42 + 0.36 * breath01);
    }
    if (sdRoundedBox2D(x - 16.5, y - 19.5, 3.5, 3.5, 1.7) <= 0) {
      return sampleIconRamp(palette, 'cyan', 0.42 + 0.36 * breath01);
    }
    const cyl = clamp01(0.58 - x / 68.0);
    const rim = Math.abs(y - 19.5) > 4.8 ? 0.12 : 0;
    return sampleIconRamp(palette, 'gold', clamp01(0.30 + cyl * 0.38 + rim + sheen + rimBoost * 0.5));
  }

  if (y <= 14.5 && y >= -23.5) {
    const prog = clamp01((14.5 - y) / 38.0);
    const maxW = 28.0 + prog * 5.2;
    if (absX <= maxW) {
      const u = x / maxW;
      const centerPeak = -23.0 + Math.abs(u) * 52.0;
      const sidePeak = -14.5 + Math.abs(Math.abs(u) - 0.86) * 54.0;
      const crownTopY = Math.min(centerPeak, sidePeak, 6.5);

      if (y >= crownTopY) {
        const cyl = clamp01(0.56 - x / 72.0);
        const ridge = absX < 1.6 ? 0.14 : 0;
        const bevel = (y - crownTopY) < 2.2 ? 0.14 : 0;
        return sampleIconRamp(palette, 'gold', clamp01(0.28 + cyl * 0.40 + ridge + bevel + sheen + rimBoost * 0.6));
      }

      const velvetDomeY = -12.5 + (x * x) / 62.0;
      if (y >= velvetDomeY && absX <= 25.0) {
        const vLit = clamp01(0.55 - x / 60.0 - (y + 6.0) / 36.0);
        return sampleIconRamp(palette, 'body', clamp01(0.24 + vLit * 0.44 + rimBoost * 0.4));
      }
    }
  }

  return null;
}

/**
 * 4. Иллюстративный 2.5D Щит (Shield): геральдический щит в массивной золотой оправе,
 *    двухскатная брендовая эмаль и рельефная 5-конечная золотая звезда в центре.
 */
function eval25DShieldIconRgb(x, y, sheenPos, breath01, palette) {
  const absX = Math.abs(x);
  if (absX > 29.0 || y < -32.0 || y > 35.0) return null;

  const topArchY = -30.4 + 2.6 * Math.sin(clamp01(absX / 27.2) * Math.PI);
  if (y < topArchY) return null;

  const u = clamp01((y + 30.4) / 64.2);
  const outerHw = 27.4 * Math.pow(Math.max(0, 1 - Math.pow(u, 1.84)), 0.56);
  if (absX > outerHw) return null;

  const diag = (x * 0.72 + y * 0.46 - sheenPos) / 22.0;
  const sheen = Math.exp(-(diag * diag)) * 0.22;
  const rimBoost = breath01 * 0.10;

  // Рельефная центральная золотая звезда
  const starHit = evalFivePointStarFacet(x, y + 1.8, 13.6, 5.7);
  if (starHit) {
    const rayAng = (starHit.sectorIdx * (Math.PI * 2 / 5)) - Math.PI * 0.5;
    const bevelSide = starHit.signedA >= 0 ? 1 : -1;
    const normAng = rayAng + bevelSide * (Math.PI * 0.36);
    const facet = clamp01(0.52 + (-Math.cos(normAng) * 0.34 - Math.sin(normAng) * 0.38));
    const ridge = Math.exp(-(starHit.absA * starHit.absA) / 0.012) * 0.24;
    return sampleIconRamp(palette, 'gold', clamp01(0.32 + facet * 0.48 + ridge + sheen + rimBoost * 0.6));
  }

  // Золотая оправа щита vs внутреннее эмалированное поле
  const uInner = clamp01((y + 25.0) / 53.2);
  const innerTopY = topArchY + 5.0;
  const innerHw = (y >= innerTopY && y <= 28.2)
    ? (22.0 * Math.pow(Math.max(0, 1 - Math.pow(uInner, 1.82)), 0.58))
    : -1;

  if (innerHw > 0 && absX <= innerHw) {
    const isLeft = x < 0;
    const ridgeBevel = absX < 1.3 ? (1 - absX / 1.3) * 0.14 : 0;
    const topInnerAO = (y - innerTopY) < 3.2 ? (1 - (y - innerTopY) / 3.2) * 0.18 : 0;
    const starDropAO = Math.exp(-((x * x + (y + 0.6) * (y + 0.6)) / 155.0)) * 0.18;
    const vLight = clamp01(1 - uInner * 0.55);
    const baseEnamel = isLeft ? (0.36 + vLight * 0.28) : (0.18 + vLight * 0.22);
    return sampleIconRamp(palette, 'body', clamp01(baseEnamel + ridgeBevel - topInnerAO - starDropAO + sheen * 0.45 + rimBoost * 0.4));
  }

  // Внешняя скульптурная золотая рама щита
  const frameTilt = clamp01(0.60 - x / 54.0 - y / 72.0);
  const outerBevel = (outerHw - absX < 1.8 || y - topArchY < 1.6) ? 0.12 : 0;
  const centerCrest = absX < 1.4 ? 0.12 : 0;
  return sampleIconRamp(palette, 'gold', clamp01(0.26 + frameTilt * 0.50 + outerBevel + centerCrest + sheen + rimBoost * 0.6));
}

const PROGRESS_ICON_SPARKS = [
  { x: 26.5, y: 21.5, r: 3.3, phase: 0.06, star: true,  str: 0.95 },
  { x: 18.5, y: 55.0, r: 2.3, phase: 0.52, star: true,  str: 0.85 },
  { x: 84.0, y: 23.0, r: 1.5, phase: 0.32, star: false, str: 0.78 },
  { x: 90.0, y: 50.0, r: 1.4, phase: 0.76, star: false, str: 0.74 },
  { x: 82.0, y: 82.0, r: 1.9, phase: 0.22, star: true,  str: 0.76 },
  { x: 26.5, y: 82.5, r: 1.4, phase: 0.68, star: false, str: 0.72 }
];

function generateProgressIcon112x112Gif(colors, anim) {
  const W = 112;
  const H = 112;
  const ICON_SCALE = 0.86;
  const invIconScale = 1 / ICON_SCALE;
  const tau = Math.PI * 2;
  const frameCount = anim.iconFrames || 72;
  const delayCs = anim.iconDelayCs || PROGRESS_FRAME_DELAY_CS;
  const iconKind = anim.iconKind || 'trophy';
  const floatAmp = typeof anim.floatPx === 'number' ? anim.floatPx : 2.0;

  const palette = buildProgressIcon256Palette(colors);
  const mapExactRgb = createExactRgb24Mapper(palette);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);
  const sparkBuf = new Float32Array(W * H);
  const subGrid = [-0.375, -0.125, 0.125, 0.375];

  const evalShapeFn = iconKind === 'bolt'
    ? eval25DBoltIconRgb
    : (iconKind === 'crown'
      ? eval25DCrownIconRgb
      : (iconKind === 'shield' ? eval25DShieldIconRgb : eval25DTrophyIconRgb));

  const baseRimGold = lerpColor(colors.highlightRgb, [255, 224, 146], 0.42);
  const peakRimGold = lerpColor(colors.highlightRgb, [255, 244, 196], 0.66);

  for (let f = 0; f < frameCount; f++) {
    const theta = (f / frameCount) * tau;
    const breath01 = 0.5 - 0.5 * Math.cos(theta);
    const floatY = (0.5 - breath01) * (floatAmp * 2.0);
    const sheenPos = -44 + Math.sin(theta) * 44;
    const rimGoldRgb = lerpColor(baseRimGold, peakRimGold, breath01);

    const cx = 56.0;
    const iconCy = 56.5 + floatY;

    pixels.fill(0);
    sparkBuf.fill(0);

    for (let p = 0; p < PROGRESS_ICON_SPARKS.length; p++) {
      const pt = PROGRESS_ICON_SPARKS[p];
      const wave = 0.5 - 0.5 * Math.cos(theta - pt.phase * tau);
      const env = 0.28 + 0.72 * Math.pow(wave, 1.35);
      const pxCenter = pt.x + Math.sin(theta + pt.phase * tau) * 0.75;
      const pyCenter = pt.y + floatY * 0.35 + Math.cos(theta + pt.phase * tau) * 0.75;
      const curR = pt.r * (0.82 + 0.18 * wave);

      const x0 = Math.max(0, Math.floor(pxCenter - curR - 1));
      const x1 = Math.min(W - 1, Math.ceil(pxCenter + curR + 1));
      const y0 = Math.max(0, Math.floor(pyCenter - curR - 1));
      const y1 = Math.min(H - 1, Math.ceil(pyCenter + curR + 1));

      for (let py = y0; py <= y1; py++) {
        const fdy = py - pyCenter;
        const row = py * W;
        for (let px = x0; px <= x1; px++) {
          const fdx = px - pxCenter;
          let core = 0;

          if (pt.star) {
            const ax = Math.abs(fdx) / curR;
            const ay = Math.abs(fdy) / (curR * 1.08);
            const st = 1 - (Math.pow(ax, 0.50) + Math.pow(ay, 0.50));
            if (st > 0) core = clamp01(st / 0.54) * env * pt.str;
          } else {
            const dist = Math.sqrt(fdx * fdx + fdy * fdy);
            if (dist < curR) {
              const cU = 1 - dist / curR;
              core = cU * (1.25 - 0.25 * cU) * env * pt.str;
            }
          }

          if (core > sparkBuf[row + px]) {
            sparkBuf[row + px] = core;
          }
        }
      }
    }

    for (let y = 0; y < H; y++) {
      const row = y * W;
      const inIconBoxY = y >= 16 && y <= 98;

      for (let x = 0; x < W; x++) {
        const idx = row + x;
        const sVal = sparkBuf[idx];

        let hits = 0;
        let rAcc = 0;
        let gAcc = 0;
        let bAcc = 0;

        if (inIconBoxY && x >= 18 && x <= 94) {
          for (let syi = 0; syi < 4; syi++) {
            const ly = ((y + subGrid[syi]) - iconCy) * invIconScale;
            for (let sxi = 0; sxi < 4; sxi++) {
              const lx = ((x + subGrid[sxi]) - cx) * invIconScale;
              const rgb = evalShapeFn(lx, ly, sheenPos, breath01, palette);
              if (rgb) {
                hits++;
                rAcc += rgb[0];
                gAcc += rgb[1];
                bAcc += rgb[2];
              }
            }
          }
        }

        if (hits < 6) {
          if (sVal >= 0.28) {
            const spT = clamp01((sVal - 0.28) / 0.72);
            pixels[idx] = 209 + Math.min(23, Math.round(spT * 23));
          } else {
            pixels[idx] = 0;
          }
          continue;
        }

        const iconR = rAcc / hits;
        const iconG = gAcc / hits;
        const iconB = bAcc / hits;

        if (hits === 16) {
          pixels[idx] = mapExactRgb(Math.round(iconR), Math.round(iconG), Math.round(iconB));
        } else {
          const cov = hits / 16;
          const rimMix = (1 - cov) * (0.42 + 0.30 * breath01);
          const outR = Math.round(iconR * (1 - rimMix) + rimGoldRgb[0] * rimMix);
          const outG = Math.round(iconG * (1 - rimMix) + rimGoldRgb[1] * rimMix);
          const outB = Math.round(iconB * (1 - rimMix) + rimGoldRgb[2] * rimMix);
          pixels[idx] = mapExactRgb(outR, outG, outB);
        }
      }
    }

    encoder.addFrame(pixels, delayCs);
  }

  return encoder.finish();
}
/* =========================================================================
   2. АВТО-СИНХРОНИЗАЦИЯ ТЕКСТОВ, СОХРАНЕНИЕ И МИГРАЦИЯ СОСТОЯНИЯ
   ========================================================================= */

function computeProgressMetrics() {
  const maxS = clamp(parseInt(stateProgress.maxStages, 10) || 7, 1, 100);
  const curS = clamp(parseInt(stateProgress.currentStage, 10) || 0, 0, maxS);
  const leftS = Math.max(0, maxS - curS);
  const pct = Math.round((curS / maxS) * 100);
  return { curS, maxS, leftS, pct };
}

function resolveProgressTemplateTokens(rawText, metrics = computeProgressMetrics()) {
  return String(rawText || '')
    .replace(/\{cur\}/gi, String(metrics.curS))
    .replace(/\{max\}/gi, String(metrics.maxS))
    .replace(/\{left\}/gi, String(metrics.leftS))
    .replace(/\{pct\}/gi, String(metrics.pct));
}

function formatEnglishUnitWord(rawWord, count) {
  const base = rawWord.replace(/s$/i, '');
  return count === 1 ? base : `${base}s`;
}

/**
 * Автоматически обновляет числа в стандартных фразах заголовка («Stage 5 of 7») и подписи
 * («2 stages left to unlock VIP Reward»), когда пользователь двигает ползунки этапов.
 */
function autoSyncStageNumbersInTexts(nextCur, nextMax) {
  const nextLeft = Math.max(0, nextMax - nextCur);

  const headRe = /^((?:Stage|Mission|Step|Level|Day|Task|Tier|Этап|Миссия|Шаг|Уровень|День)\s+)\d+(\s*(?:of|\/|из)\s*)\d+(.*)$/i;
  const headMatch = stateProgress.headlineText.match(headRe);
  if (headMatch) {
    stateProgress.headlineText = `${headMatch[1]}${nextCur}${headMatch[2]}${nextMax}${headMatch[3]}`;
    const headEl = document.getElementById('pbHeadlineInput');
    if (headEl) headEl.value = stateProgress.headlineText;
  }

  const subEnRe = /^\d+(\s+)(stages?|missions?|steps?|tasks?|days?|levels?)(\s+left\b.*)$/i;
  const subEnMatch = stateProgress.subText.match(subEnRe);
  if (subEnMatch) {
    const unitWord = formatEnglishUnitWord(subEnMatch[2], nextLeft);
    stateProgress.subText = `${nextLeft}${subEnMatch[1]}${unitWord}${subEnMatch[3]}`;
    const subEl = document.getElementById('pbSubInput');
    if (subEl) subEl.value = stateProgress.subText;
  }
}

function normalizeProgressSubtype(rawSub) {
  if (rawSub === 'wave') return 'bokeh';
  if (rawSub === 'tip') return 'sparks';
  if (rawSub === 'plasma' || rawSub === 'festive' || rawSub === 'stripes') return 'aura';
  return sanitizeEnum(rawSub, VALID_SUBTYPES, 'bokeh');
}

function mapLegacyFramesToSpeed(rawFrames) {
  const parsed = parseInt(rawFrames, 10);
  if (parsed === 42) return 'fast';
  if (parsed === 60) return 'mid';
  return 'calm';
}

function saveProgressState() {
  writeSectionState('progress', {
    schemaVer: 2,
    subtype: stateProgress.subtype,
    iconKind: stateProgress.iconKind,
    layoutMode: stateProgress.layoutMode,
    motionMode: stateProgress.motionMode,
    badgeMode: stateProgress.badgeMode,
    customBadgeText: stateProgress.customBadgeText,
    barHeight: stateProgress.barHeight,
    bgIntensity: stateProgress.bgIntensity,
    wrapMode: stateProgress.wrapMode,
    channelMode: stateProgress.channelMode,
    presetKey: stateProgress.presetKey,
    baseProjectKey: stateProgress.baseProjectKey,
    previewTheme: stateProgress.previewTheme,
    currentStage: stateProgress.currentStage,
    maxStages: stateProgress.maxStages,
    kickerText: stateProgress.kickerText,
    headlineText: stateProgress.headlineText,
    subText: stateProgress.subText,
    actionHref: stateProgress.actionHref,
    includeDemoCopy: stateProgress.includeDemoCopy,
    accentColor: stateProgress.accentColor,
    shimmerColor: stateProgress.shimmerColor,
    borderDarkColor: stateProgress.borderDarkColor,
    cardBgColor: stateProgress.cardBgColor,
    titleColor: stateProgress.titleColor,
    highlightColor: stateProgress.highlightColor,
    previewEmailBg: stateProgress.previewEmailBg,
    bottomPadding: stateProgress.bottomPadding,
    speedKey: stateProgress.speedKey,
    cdnUrls: {
      icon: stateProgress.cdnUrls.icon,
      bgBokeh: stateProgress.cdnUrls.bgBokeh,
      bgSparks: stateProgress.cdnUrls.bgSparks,
      bgAura: stateProgress.cdnUrls.bgAura
    }
  });
}

function loadProgressState() {
  const saved = readSectionState('progress', null);
  if (saved && typeof saved === 'object') {
    const isModernSchema = saved.schemaVer >= 2;

    stateProgress.subtype = normalizeProgressSubtype(isModernSchema ? saved.subtype : saved.animStyle);
    stateProgress.iconKind = sanitizeEnum(saved.iconKind, VALID_ICONS, 'trophy');
    stateProgress.layoutMode = sanitizeEnum(saved.layoutMode, VALID_LAYOUTS, 'card');
    stateProgress.motionMode = sanitizeEnum(saved.motionMode, VALID_MOTIONS, 'normal');
    stateProgress.badgeMode = sanitizeEnum(saved.badgeMode, VALID_BADGE_MODES, 'fraction');
    stateProgress.customBadgeText = sanitizeStr(saved.customBadgeText, 14, 'GOLD');
    stateProgress.barHeight = sanitizeEnum(parseInt(saved.barHeight, 10), VALID_BAR_HEIGHTS, 8);
    stateProgress.bgIntensity = sanitizeInt(saved.bgIntensity, 40, 150, 100);
    stateProgress.wrapMode = sanitizeEnum(saved.wrapMode, VALID_WRAPS, 'table');
    stateProgress.channelMode = sanitizeEnum(saved.channelMode, VALID_CHANNELS, 'email');
    stateProgress.previewTheme = sanitizeEnum(saved.previewTheme, VALID_PREVIEW_THEMES, 'base');
    stateProgress.includeDemoCopy = Boolean(saved.includeDemoCopy);

    if (isModernSchema) {
      stateProgress.maxStages = sanitizeInt(saved.maxStages, 1, 100, 7);
      stateProgress.currentStage = sanitizeInt(saved.currentStage, 0, stateProgress.maxStages, 5);
      stateProgress.kickerText = sanitizeStr(saved.kickerText, 36, stateProgress.kickerText);
      stateProgress.headlineText = sanitizeStr(saved.headlineText, 64, stateProgress.headlineText);
      stateProgress.subText = sanitizeStr(saved.subText, 100, stateProgress.subText);
      stateProgress.actionHref = sanitizeUrl(saved.actionHref || '', 240);
      stateProgress.bottomPadding = sanitizeInt(saved.bottomPadding, 0, 48, 16);
      stateProgress.speedKey = sanitizeEnum(saved.speedKey, VALID_SPEED_KEYS, 'calm');
    } else {
      // Мягкая миграция со старой схемы прогресс-бара (v1)
      const legacyLabel = sanitizeStr(saved.labelText, 32, 'Mission').trim() || 'Mission';
      const legacyMax = sanitizeInt(saved.maxMissions, 1, 100, 7);
      const legacyCur = sanitizeInt(saved.currentMission, 0, legacyMax, 2);
      const isUntouchedLegacyDefault = legacyLabel === 'Mission' && legacyCur === 2 && legacyMax === 7;

      if (isUntouchedLegacyDefault) {
        stateProgress.maxStages = 7;
        stateProgress.currentStage = 5;
        stateProgress.kickerText = 'MISSION PROGRESS';
        stateProgress.headlineText = 'Stage 5 of 7';
        stateProgress.subText = '2 stages left to unlock VIP Reward';
      } else {
        const left = Math.max(0, legacyMax - legacyCur);
        stateProgress.maxStages = legacyMax;
        stateProgress.currentStage = legacyCur;
        stateProgress.kickerText = `${legacyLabel.toUpperCase()} PROGRESS`.slice(0, 36);
        stateProgress.headlineText = `${legacyLabel} ${legacyCur} of ${legacyMax}`.slice(0, 64);
        stateProgress.subText = `${left} ${formatEnglishUnitWord('stage', left)} left to unlock VIP Reward`;
      }

      stateProgress.bottomPadding = sanitizeInt(saved.bottomPadding, 0, 48, 16);
      stateProgress.speedKey = mapLegacyFramesToSpeed(saved.frameCount);
    }

    const rawAccent = sanitizeHex(isModernSchema ? saved.accentColor : saved.barColor, '#FF230A');
    const rawCardBg = sanitizeHex(saved.cardBgColor, '#22242E');
    const rawEmailBg = sanitizeHex(saved.previewEmailBg, '#1A1A22');

    const migratedPresetKey = (saved.presetKey === 'n1' && !saved.baseProjectKey && (rawAccent === '#FF3324' || rawCardBg === '#20202A'))
      ? 'n1bet'
      : saved.presetKey;

    const wasRemovedLegacyPreset =
      (migratedPresetKey && !ALL_PRESET_KEYS.includes(migratedPresetKey)) ||
      (!migratedPresetKey && REMOVED_LEGACY_BAR_HEXES.has(rawAccent));

    if (wasRemovedLegacyPreset) {
      stateProgress.presetKey = 'n1bet';
      stateProgress.baseProjectKey = 'n1bet';
      const resolved = getResolvedProgressTheme();
      stateProgress.accentColor = resolved.accentColor;
      stateProgress.shimmerColor = resolved.shimmerColor;
      stateProgress.borderDarkColor = resolved.borderDarkColor;
      stateProgress.cardBgColor = resolved.cardBgColor;
      stateProgress.titleColor = resolved.titleColor;
      stateProgress.highlightColor = getSmartProgressHighlightHex(resolved);
      stateProgress.previewEmailBg = resolved.previewEmailBg;
    } else {
      const inferredProject = PROJECT_PRESET_KEYS.includes(saved.baseProjectKey)
        ? saved.baseProjectKey
        : inferProjectKeyByBg(PROGRESS_PRESETS, isModernSchema ? rawCardBg : '', rawEmailBg, 'n1bet');

      const activeKey = ALL_PRESET_KEYS.includes(migratedPresetKey)
        ? migratedPresetKey
        : inferredProject;

      stateProgress.baseProjectKey = inferredProject;
      stateProgress.presetKey = activeKey;

      const resolved = getResolvedProgressTheme();
      const smartGoldHex = getSmartProgressHighlightHex(resolved);

      if (isModernSchema) {
        stateProgress.accentColor = sanitizeHex(saved.accentColor, resolved.accentColor);
        stateProgress.shimmerColor = sanitizeHex(saved.shimmerColor, resolved.shimmerColor);
        stateProgress.borderDarkColor = sanitizeHex(saved.borderDarkColor, resolved.borderDarkColor);
        stateProgress.titleColor = sanitizeHex(saved.titleColor, resolved.titleColor);
        stateProgress.highlightColor = sanitizeHex(saved.highlightColor, smartGoldHex);
      } else {
        stateProgress.accentColor = (inferredProject === 'n1bet' && rawAccent === '#FF3324')
          ? resolved.accentColor
          : rawAccent;
        stateProgress.shimmerColor = resolved.shimmerColor;
        stateProgress.borderDarkColor = resolved.borderDarkColor;
        stateProgress.titleColor = resolved.titleColor;
        stateProgress.highlightColor = smartGoldHex;
      }

      stateProgress.cardBgColor = resolved.cardBgColor;
      stateProgress.previewEmailBg = rawEmailBg;
    }

    if (saved.cdnUrls && typeof saved.cdnUrls === 'object') {
      stateProgress.cdnUrls.icon = sanitizeUrl(saved.cdnUrls.icon || '');
      stateProgress.cdnUrls.bgBokeh = sanitizeUrl(saved.cdnUrls.bgBokeh || '');
      stateProgress.cdnUrls.bgSparks = sanitizeUrl(saved.cdnUrls.bgSparks || '');
      stateProgress.cdnUrls.bgAura = sanitizeUrl(saved.cdnUrls.bgAura || '');
    }
  } else {
    const resolved = getResolvedProgressTheme();
    stateProgress.cardBgColor = resolved.cardBgColor;
    stateProgress.previewEmailBg = resolved.previewEmailBg;
    stateProgress.highlightColor = getSmartProgressHighlightHex(resolved);
  }

  const activePreset = PROGRESS_PRESETS[stateProgress.presetKey] || PROGRESS_PRESETS.n1bet;
  seedDefaultCdnUrls(stateProgress.cdnUrls, activePreset);
}

/* =========================================================================
   3. ПАЛИТРА БЛОКА (BASE + DARK MODE) И СБОРКА ТАБЛИЧНОГО EMAIL / INBOX HTML
   ========================================================================= */

function buildSingleProgressSurfacePalette(params) {
  const {
    hostBgHex,
    cardBgHex,
    presetPillHex,
    dividerHex,
    trackHex,
    mutedHex,
    subtitleHex,
    titleHex,
    rawAccentHex,
    highlightHex,
    isCustomHighlight,
    isCardMode,
    isLightSurface
  } = params;

  const anchorHex = isCardMode ? cardBgHex : hostBgHex;

  const cardBorderHex = isLightSurface
    ? deriveSolidTintHex(cardBgHex, rawAccentHex, 0.28)
    : deriveSolidTintHex(cardBgHex, highlightHex, 0.24);

  const openRuleHex = isLightSurface
    ? deriveSolidTintHex(hostBgHex, dividerHex, 0.82)
    : deriveSolidTintHex(hostBgHex, highlightHex, 0.24);

  const trackRecessHex = isLightSurface
    ? deriveSolidTintHex(anchorHex, '#62687D', 0.20)
    : (isCardMode
        ? deriveSolidTintHex(trackHex || cardBgHex, '#08090E', 0.34)
        : deriveSolidTintHex(hostBgHex, '#07080C', 0.38));

  const trackBorderHex = isLightSurface
    ? deriveSolidTintHex(trackRecessHex, '#3E4357', 0.16)
    : deriveSolidTintHex(trackRecessHex, '#FFFFFF', 0.09);

  const pillBgHex = isCustomHighlight
    ? deriveSolidTintHex(anchorHex, highlightHex, isLightSurface ? 0.14 : 0.15)
    : (isCardMode && presetPillHex
        ? presetPillHex.toUpperCase()
        : deriveSolidTintHex(anchorHex, highlightHex, isLightSurface ? 0.14 : 0.15));

  const pillBorderHex = deriveSolidTintHex(anchorHex, highlightHex, isLightSurface ? 0.52 : 0.50);

  const badgeTextHex = isLightSurface
    ? adaptAccentForLightBg(highlightHex)
    : deriveSolidTintHex(highlightHex, '#FFF7DE', 0.22);

  const kickerHex = isLightSurface
    ? adaptAccentForLightBg(highlightHex)
    : highlightHex;

  const accentRgb = hexToRgb(rawAccentHex);
  const highlightRgb = hexToRgb(highlightHex);

  const barStartRgb = lerpColor(accentRgb, [22, 10, 18], isLightSurface ? 0.04 : 0.08);
  const barMidRgb = lerpColor(accentRgb, highlightRgb, 0.48);
  const barEndRgb = lerpColor(highlightRgb, [255, 236, 178], 0.36);

  const tipDotHex = rgbToHex(lerpColor(barEndRgb, [255, 255, 255], 0.68));

  const glowCoreRgb = lerpColor(highlightRgb, [255, 236, 178], 0.34);
  const glowMidRgb = lerpColor(highlightRgb, accentRgb, 0.36);
  const glowOuterRgb = lerpColor(highlightRgb, accentRgb, 0.68);
  const iconGlowGradient = isLightSurface
    ? `radial-gradient(circle at 50% 52%, ${rgbaString(glowCoreRgb, 0.32)} 0%, ${rgbaString(glowMidRgb, 0.17)} 38%, ${rgbaString(glowOuterRgb, 0.06)} 58%, ${rgbaString(glowOuterRgb, 0)} 76%)`
    : `radial-gradient(circle at 50% 52%, ${rgbaString(glowCoreRgb, 0.50)} 0%, ${rgbaString(glowMidRgb, 0.28)} 38%, ${rgbaString(glowOuterRgb, 0.12)} 58%, ${rgbaString(glowOuterRgb, 0)} 76%)`;

  return {
    hostBgHex,
    cardBgHex,
    cardBorderHex,
    openRuleHex,
    trackRecessHex,
    trackBorderHex,
    pillBgHex,
    pillBorderHex,
    badgeTextHex,
    kickerHex,
    titleHex,
    subtitleHex,
    mutedHex,
    promoTextHex: isLightSurface ? adaptAccentForLightBg(rawAccentHex) : rawAccentHex,
    barStartHex: rgbToHex(barStartRgb),
    barMidHex: rgbToHex(barMidRgb),
    barEndHex: rgbToHex(barEndRgb),
    tipDotHex,
    barGlowRgba: rgbaString(barMidRgb, isLightSurface ? 0.22 : 0.34),
    tipDotGlowRgba: rgbaString(barEndRgb, isLightSurface ? 0.55 : 0.85),
    iconGlowGradient,
    cardInsetShadow: isLightSurface
      ? 'inset 0 1px 0 rgba(255, 255, 255, 0.60)'
      : 'inset 0 1px 0 rgba(255, 255, 255, 0.05)',
    glowShadow: rgbaString(accentRgb, 0.18)
  };
}

function computeProgressColorTokens(forPreview = false) {
  const resolved = getResolvedProgressTheme();
  const accentHex = stateProgress.accentColor.toUpperCase();
  const highlightHex = stateProgress.highlightColor.toUpperCase();
  const userTitleHex = stateProgress.titleColor.toUpperCase();
  const smartDefaultGold = getSmartProgressHighlightHex(resolved).toUpperCase();
  const isCustomHighlight = highlightHex !== smartDefaultGold && highlightHex !== resolved.highlightColor.toUpperCase();
  const isDefaultTitle = userTitleHex === resolved.titleColor.toUpperCase();
  const isCardMode = stateProgress.layoutMode === 'card';
  const lockSurface = Boolean(resolved.lockDarkSurface);

  const baseCardBgHex = resolved.cardBgColor.toUpperCase();
  const baseHostBgHex = forPreview
    ? stateProgress.previewEmailBg.toUpperCase()
    : (resolved.previewEmailBg || baseCardBgHex).toUpperCase();

  const basePalette = buildSingleProgressSurfacePalette({
    hostBgHex: baseHostBgHex,
    cardBgHex: baseCardBgHex,
    presetPillHex: resolved.pillBgColor,
    dividerHex: (resolved.dividerColor || '#35363E').toUpperCase(),
    trackHex: (resolved.trackColor || '#282A36').toUpperCase(),
    mutedHex: (resolved.mutedTextColor || '#9496A3').toUpperCase(),
    subtitleHex: (resolved.subtitleColor || '#C2C4D2').toUpperCase(),
    titleHex: userTitleHex,
    rawAccentHex: accentHex,
    highlightHex,
    isCustomHighlight,
    isCardMode,
    isLightSurface: false
  });

  let nativeDark = null;
  if (resolved.nativeDarkOverride) {
    const nd = resolved.nativeDarkOverride;
    const ndCardBg = (nd.cardBgColor || baseCardBgHex).toUpperCase();
    nativeDark = buildSingleProgressSurfacePalette({
      hostBgHex: ndCardBg,
      cardBgHex: ndCardBg,
      presetPillHex: nd.pillBgColor,
      dividerHex: (nd.dividerColor || '#252C3D').toUpperCase(),
      trackHex: (nd.trackColor || '#1A2030').toUpperCase(),
      mutedHex: (nd.mutedTextColor || basePalette.mutedHex).toUpperCase(),
      subtitleHex: (nd.subtitleColor || basePalette.subtitleHex).toUpperCase(),
      titleHex: isDefaultTitle ? (nd.mainTextColor || '#FFFFFF').toUpperCase() : userTitleHex,
      rawAccentHex: accentHex,
      highlightHex,
      isCustomHighlight,
      isCardMode,
      isLightSurface: false
    });
    nativeDark.cardClass = nd.cardClass ? String(nd.cardClass).trim() : '';
  }

  const dt = resolved.darkTheme || {};
  const isLightInv = Boolean(dt.isLightInverted) && !lockSurface;
  const pvCardBgHex = (dt.cardBgColor || baseCardBgHex).toUpperCase();
  const pvEmailBgHex = (dt.emailBg || resolved.previewEmailBg).toUpperCase();
  const pvTitleHex = isLightInv
    ? (isDefaultTitle ? (dt.mainTextColor || '#1C1D24').toUpperCase() : adaptAccentForLightBg(userTitleHex))
    : userTitleHex;

  const previewDarkPalette = buildSingleProgressSurfacePalette({
    hostBgHex: pvEmailBgHex,
    cardBgHex: pvCardBgHex,
    presetPillHex: dt.pillBgColor,
    dividerHex: (dt.dividerColor || '#CCCED8').toUpperCase(),
    trackHex: (dt.trackColor || '#D5D8E2').toUpperCase(),
    mutedHex: (dt.mutedTextColor || basePalette.mutedHex).toUpperCase(),
    subtitleHex: (dt.subtitleColor || basePalette.subtitleHex).toUpperCase(),
    titleHex: pvTitleHex,
    rawAccentHex: accentHex,
    highlightHex,
    isCustomHighlight,
    isCardMode,
    isLightSurface: isLightInv
  });

  previewDarkPalette.isLightInverted = isLightInv;
  previewDarkPalette.emailBg = pvEmailBgHex;

  return {
    resolved,
    isCardMode,
    lockSurface,
    base: basePalette,
    nativeDark,
    previewDark: previewDarkPalette
  };
}

function buildProgressStyleBlock(nativeDark, isCardMode, hasIcon, includeNativeDark = true) {
  const glowSwingPct = stateProgress.motionMode === 'soft'
    ? '78%'
    : (stateProgress.motionMode === 'lively' ? '66%' : '72%');

  const keyframesCss = hasIcon
    ? `  @keyframes ghPbGlow {\n    0%, 100% { background-size: ${glowSwingPct} ${glowSwingPct}; }\n    50% { background-size: 100% 100%; }\n  }`
    : '';

  let mediaCss = '';
  if (includeNativeDark && nativeDark) {
    const surfaceRule = isCardMode
      ? `\n    .gh-pb-surf { background-color: ${nativeDark.cardBgHex} !important; border-color: ${nativeDark.cardBorderHex} !important; }`
      : `\n    .gh-pb-open { background-color: ${nativeDark.hostBgHex} !important; border-color: ${nativeDark.openRuleHex} !important; }`;

    mediaCss = `  @media (prefers-color-scheme: dark) {${surfaceRule}
    .gh-pb-title { color: ${nativeDark.titleHex} !important; }
    .gh-pb-copy { color: ${nativeDark.subtitleHex} !important; }
    .gh-pb-muted { color: ${nativeDark.mutedHex} !important; }
    .gh-pb-kicker { color: ${nativeDark.kickerHex} !important; }
    .gh-pb-pill { background-color: ${nativeDark.pillBgHex} !important; border-color: ${nativeDark.pillBorderHex} !important; color: ${nativeDark.badgeTextHex} !important; }
    .gh-pb-track { background-color: ${nativeDark.trackRecessHex} !important; border-color: ${nativeDark.trackBorderHex} !important; }
  }`;
  }

  if (!keyframesCss && !mediaCss) return '';
  const combined = [keyframesCss, mediaCss].filter(Boolean).join('\n');
  return `<style>\n${combined}\n</style>`;
}

/**
 * Спокойная векторная капсульная шкала (чистый HTML/CSS без GIF):
 * утопленный трек + сатиновый 3-точечный градиент + светящаяся точка на границе заполнения.
 */
function buildCalmProgressBarHtml(pct, pal, lockSurface, hasNativeDark, isCompactInbox) {
  const rawBarH = sanitizeEnum(parseInt(stateProgress.barHeight, 10), VALID_BAR_HEIGHTS, 8);
  const trackH = isCompactInbox ? Math.max(5, rawBarH - 2) : rawBarH;
  const dotPx = Math.max(3, trackH - 2);
  const trackBgCss = surfaceBgStyle(pal.trackRecessHex, lockSurface);
  const trackClsAttr = hasNativeDark ? ' class="gh-pb-track"' : '';

  let innerCellsHtml = '';

  if (pct <= 0) {
    innerCellsHtml = `            <td width="100%" height="${trackH}" style="width: 100%; height: ${trackH}px; font-size: 0; line-height: 0;">&nbsp;</td>`;
  } else {
    // linear-gradient на самой точке удерживает её светлой при авто-инверсии Gmail iOS Dark Mode
    const tipDotHtml = `<span style="display: inline-block; width: ${dotPx}px; height: ${dotPx}px; border-radius: 999px; background-color: ${pal.tipDotHex}; background-image: linear-gradient(${pal.tipDotHex}, ${pal.tipDotHex}); box-shadow: 0 0 6px ${pal.tipDotGlowRgba}; font-size: 0; line-height: 0;">&nbsp;</span>`;
    const fillDivHtml = `<div style="box-sizing: border-box; width: 100%; min-width: ${trackH}px; height: ${trackH}px; padding: 1px; border-radius: 999px; background-color: ${pal.barMidHex}; background-image: linear-gradient(90deg, ${pal.barStartHex} 0%, ${pal.barMidHex} 60%, ${pal.barEndHex} 100%); box-shadow: 0 0 10px ${pal.barGlowRgba}; text-align: right; font-size: 0; line-height: 0;">${tipDotHtml}</div>`;

    if (pct >= 100) {
      innerCellsHtml = `            <td width="100%" height="${trackH}" valign="middle" style="width: 100%; height: ${trackH}px; padding: 0; font-size: 0; line-height: 0;">${fillDivHtml}</td>`;
    } else {
      innerCellsHtml = `            <td width="${pct}%" height="${trackH}" valign="middle" style="width: ${pct}%; height: ${trackH}px; padding: 0; font-size: 0; line-height: 0;">${fillDivHtml}</td>
            <td width="${100 - pct}%" height="${trackH}" style="width: ${100 - pct}%; height: ${trackH}px; padding: 0; font-size: 0; line-height: 0;">&nbsp;</td>`;
    }
  }

  return `<table${trackClsAttr} role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${pal.trackRecessHex}" style="width: 100%; border-collapse: separate !important; border-spacing: 0; ${trackBgCss} border: 1px solid ${pal.trackBorderHex}; border-radius: 999px; overflow: hidden;">
          <tr>
${innerCellsHtml}
          </tr>
        </table>`;
}

function resolveBadgeDisplayString(metrics) {
  if (stateProgress.badgeMode === 'none') return '';
  if (stateProgress.badgeMode === 'fraction') return `${metrics.curS} / ${metrics.maxS}`;
  if (stateProgress.badgeMode === 'custom') {
    return resolveProgressTemplateTokens(stateProgress.customBadgeText.trim(), metrics);
  }
  return `${metrics.pct}%`;
}

function buildProgressEmailHtml(forPreview = false) {
  const metrics = computeProgressMetrics();
  const tokens = computeProgressColorTokens(forPreview);
  const isCardMode = tokens.isCardMode;
  const usePreviewDark = forPreview && stateProgress.previewTheme === 'dark';
  const pal = usePreviewDark ? tokens.previewDark : tokens.base;
  const lockSurface = forPreview ? false : tokens.lockSurface;
  const isCompactInbox = stateProgress.channelMode === 'inbox';
  const isInboxExport = !forPreview && isCompactInbox;
  const hasNativeDark = !forPreview && !isInboxExport && Boolean(tokens.nativeDark);

  const hasIcon = stateProgress.iconKind !== 'none';
  const iconMeta = ICON_META[stateProgress.iconKind] || ICON_META.trophy;
  const bgMeta = getProgressBgMeta(stateProgress.subtype);

  const iconGifUrl = hasIcon
    ? (forPreview
        ? (stateProgress.assets.icon ? stateProgress.assets.icon.dataUrl : '')
        : (stateProgress.cdnUrls.icon.trim() || 'URL_GIF_STATUS_ICON_112X112'))
    : '';

  const bgGifUrl = forPreview
    ? (stateProgress.assets.bg ? stateProgress.assets.bg.dataUrl : '')
    : ((stateProgress.cdnUrls[bgMeta.cdnKey] || '').trim() || bgMeta.placeholder);

  const resolvedKicker = resolveProgressTemplateTokens(stateProgress.kickerText.trim(), metrics);
  const resolvedHeadline = resolveProgressTemplateTokens(stateProgress.headlineText.trim() || `Stage ${metrics.curS} of ${metrics.maxS}`, metrics);
  const resolvedSub = resolveProgressTemplateTokens(stateProgress.subText.trim(), metrics);
  const resolvedBadge = resolveBadgeDisplayString(metrics);

  const safeKicker = escapeHtmlText(resolvedKicker);
  const safeHeadline = escapeHtmlText(resolvedHeadline);
  const safeSub = escapeHtmlText(resolvedSub);
  const safeBadge = escapeHtmlText(resolvedBadge);
  const rawHref = stateProgress.actionHref.trim();
  const safeHref = escapeHtmlText(rawHref);

  const bottomPad = Math.max(0, parseInt(stateProgress.bottomPadding, 10) || 0);
  const effectiveWrap = (forPreview || isInboxExport) ? 'table' : stateProgress.wrapMode;

  const surfClassValue = (hasNativeDark && isCardMode)
    ? (tokens.nativeDark.cardClass ? `gh-pb-surf ${tokens.nativeDark.cardClass}` : 'gh-pb-surf')
    : '';
  const surfClsAttr = surfClassValue ? ` class="${surfClassValue}"` : '';
  const openClsAttr = (hasNativeDark && !isCardMode) ? ' class="gh-pb-open"' : '';
  const titleClsAttr = hasNativeDark ? ' class="gh-pb-title"' : '';
  const copyClsAttr = hasNativeDark ? ' class="gh-pb-copy"' : '';
  const kickerClsAttr = hasNativeDark ? ' class="gh-pb-kicker"' : '';
  const pillClsAttr = hasNativeDark ? ' class="gh-pb-pill"' : '';

  const kickerHtml = safeKicker
    ? `<div${kickerClsAttr} style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: ${isCompactInbox ? '9.5px' : '10.5px'}; line-height: 1.2; font-weight: 700; text-transform: uppercase; letter-spacing: 0.9px; color: ${pal.kickerHex}; margin-bottom: ${isCompactInbox ? '2px' : '3px'};">${safeKicker}</div>`
    : '';

  const headlineSize = isCompactInbox ? '16px' : '18.5px';
  const headlineHtml = `<div${titleClsAttr} style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: ${headlineSize}; line-height: 1.22; font-weight: 800; letter-spacing: -0.1px; color: ${pal.titleHex};">${safeHeadline}</div>`;

  let badgeCellHtml = '';
  if (safeBadge) {
    const pillBgCss = surfaceBgStyle(pal.pillBgHex, lockSurface);
    const pillPad = isCompactInbox ? '3px 9px' : '4px 11px';
    const pillFontSize = isCompactInbox ? '11.5px' : '12.5px';
    const pillStyle = `display: inline-block; ${pillBgCss} border: 1px solid ${pal.pillBorderHex}; border-radius: 999px; padding: ${pillPad}; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: ${pillFontSize}; line-height: 1.2; font-weight: 800; color: ${pal.badgeTextHex}; white-space: nowrap; text-decoration: none;`;
    const previewGuard = forPreview ? ' onclick="return false;"' : '';

    const badgeInner = safeHref
      ? `<a${pillClsAttr} href="${safeHref}"${previewGuard} style="${pillStyle}">${safeBadge}</a>`
      : `<span${pillClsAttr} style="${pillStyle}">${safeBadge}</span>`;

    badgeCellHtml = `\n            <td align="right" valign="middle" style="padding-left: 10px; vertical-align: middle; white-space: nowrap;">${badgeInner}</td>`;
  }

  const headerRowTable = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse; margin-bottom: ${isCompactInbox ? '7px' : '9px'};">
          <tr>
            <td align="left" valign="middle" style="vertical-align: middle;">
              ${kickerHtml}${headlineHtml}
            </td>${badgeCellHtml}
          </tr>
        </table>`;

  const barHtml = buildCalmProgressBarHtml(metrics.pct, pal, lockSurface, hasNativeDark, isCompactInbox);

  const subHtml = safeSub
    ? `\n        <div${copyClsAttr} style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: ${isCompactInbox ? '11.5px' : '12.5px'}; line-height: 1.4; color: ${pal.subtitleHex}; margin-top: ${isCompactInbox ? '6px' : '8px'};">${safeSub}</div>`
    : '';

  const statusContentStack = `${headerRowTable}\n        ${barHtml}${subHtml}`;

  let contentLayoutHtml = statusContentStack;
  if (hasIcon) {
    const iconPx = isCompactInbox ? 48 : 56;
    const iconGapPx = isCompactInbox ? 10 : 12;
    const glowAnimRule = isInboxExport
      ? ''
      : ` animation: ghPbGlow ${activeIconCycleSec}s ease-in-out infinite;`;
    const iconGlowOpen = `<div style="display: block; width: ${iconPx}px; min-width: ${iconPx}px; max-width: ${iconPx}px; height: ${iconPx}px; border-radius: 999px; background-image: ${pal.iconGlowGradient}; background-repeat: no-repeat; background-position: center center; background-size: 100% 100%;${glowAnimRule}">`;
    const iconGlowClose = '</div>';

    const previewGuard = forPreview ? ' onclick="return false;"' : '';
    const linkOpen = safeHref
      ? `<a href="${safeHref}"${previewGuard} style="display: inline-block; text-decoration: none; border: 0;">`
      : '';
    const linkClose = safeHref ? '</a>' : '';

    contentLayoutHtml = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse;">
        <tr>
          <td width="${iconPx}" valign="middle" style="width: ${iconPx}px; box-sizing: content-box; padding: 0 ${iconGapPx}px 0 0; vertical-align: middle; font-size: 0; line-height: 0;">
            ${iconGlowOpen}${linkOpen}<img src="${iconGifUrl}" alt="${iconMeta.alt}" width="${iconPx}" height="${iconPx}" style="display: block; width: ${iconPx}px; min-width: ${iconPx}px; max-width: ${iconPx}px; height: ${iconPx}px; border: 0;" />${linkClose}${iconGlowClose}
          </td>
          <td valign="middle" style="width: 100%; vertical-align: middle; text-align: left;">
${indentBlock(statusContentStack, 12)}
          </td>
        </tr>
      </table>`;
  }

  // Композитинг фоновой атмосферы через hard-light с поддержкой градиентного лока (RollXO / Jet4bet)
  const buildHardLightSurfaceCss = (surfaceHex) => {
    if (lockSurface) {
      return `background-color: ${surfaceHex}; background-image: url('${bgGifUrl}'), linear-gradient(${surfaceHex}, ${surfaceHex}); background-repeat: ${bgMeta.cssRepeat}, repeat; background-position: ${bgMeta.cssPos}, center; background-size: ${bgMeta.cssSize}, auto; background-blend-mode: hard-light, normal;`;
    }
    return `background-color: ${surfaceHex}; background-image: url('${bgGifUrl}'); background-repeat: ${bgMeta.cssRepeat}; background-position: ${bgMeta.cssPos}; background-size: ${bgMeta.cssSize}; background-blend-mode: hard-light;`;
  };

  const demoCopyRowHtml = (!forPreview && stateProgress.includeDemoCopy)
    ? `\n  <tr>
    <td${copyClsAttr} align="left" style="padding: ${bottomPad > 0 ? Math.max(10, bottomPad) : 12}px 2px 0 2px; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; color: ${pal.subtitleHex}; font-size: 13px; line-height: 1.55;">
      <div style="margin: 0 0 8px 0;"><span${titleClsAttr} style="color: ${pal.titleHex}; font-weight: 700;">${safeHeadline}</span> is active, and another <span${titleClsAttr} style="color: ${pal.titleHex}; font-weight: 700;">Diamond Spin</span> is up for grabs!</div>
      <div style="margin: 0;">Make <span${titleClsAttr} style="color: ${pal.titleHex}; font-weight: 700;">5+ deposits of 80 &euro;/$ or more</span>, activate code <span style="color: ${pal.promoTextHex}; font-weight: 700;">DIAMONDWEEK</span>, and unlock your next shot at prizes worth up to <span${titleClsAttr} style="color: ${pal.titleHex}; font-weight: 700;">200,000 &euro;/$</span>!</div>
    </td>
  </tr>`
    : '';

  const spacerRowHtml = (effectiveWrap === 'table' && bottomPad > 0)
    ? `\n  <tr>\n    <td height="${bottomPad}" style="height: ${bottomPad}px; font-size: 0; line-height: 0;">&nbsp;</td>\n  </tr>`
    : '';

  let coreTable = '';
  if (isCardMode) {
    const cardPad = isCompactInbox ? '12px 13px' : '15px 16px';
    const cardSurfaceCss = buildHardLightSurfaceCss(pal.cardBgHex);

    coreTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 520px; margin: 0 auto; border-collapse: separate !important; border-spacing: 0;">
  <tr>
    <td${surfClsAttr} bgcolor="${pal.cardBgHex}" background="${bgGifUrl}" style="padding: ${cardPad}; ${cardSurfaceCss} border: 1px solid ${pal.cardBorderHex}; border-radius: 16px; box-shadow: ${pal.cardInsetShadow}, 0 0 22px ${pal.glowShadow}; text-align: left;">
${indentBlock(contentLayoutHtml, 6)}
    </td>
  </tr>${demoCopyRowHtml}${spacerRowHtml}
</table>`;
  } else {
    const openPad = isCompactInbox ? '11px 4px' : '13px 6px';
    const openSurfaceCss = buildHardLightSurfaceCss(pal.hostBgHex);

    coreTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 520px; margin: 0 auto; border-collapse: collapse;">
  <tr>
    <td${openClsAttr} bgcolor="${pal.hostBgHex}" background="${bgGifUrl}" style="padding: ${openPad}; ${openSurfaceCss} border-top: 1px solid ${pal.openRuleHex}; border-bottom: 1px solid ${pal.openRuleHex}; text-align: left;">
${indentBlock(contentLayoutHtml, 6)}
    </td>
  </tr>${demoCopyRowHtml}${spacerRowHtml}
</table>`;
  }

  if (forPreview) {
    const previewStyle = buildProgressStyleBlock(null, isCardMode, hasIcon, false);
    return previewStyle ? `${previewStyle}\n${coreTable}` : coreTable;
  }

  if (isInboxExport) {
    return formatHtmlForInbox(coreTable);
  }

  const subtypeCommentMap = {
    bokeh: 'МЯГКОЕ БОКЕ',
    sparks: 'ЗВЁЗДНАЯ ПЫЛЬ',
    aura: 'САТИНОВАЯ АУРА'
  };
  const commentTitle = subtypeCommentMap[stateProgress.subtype] || 'СТАТУС-БАР';
  const emailStyleBlock = buildProgressStyleBlock(tokens.nativeDark, isCardMode, hasIcon, hasNativeDark);
  const innerPayload = emailStyleBlock ? `${emailStyleBlock}\n${coreTable}` : coreTable;

  if (effectiveWrap === 'trtd') {
    return `<!-- СТАТУС-БАР: ${commentTitle} (С <tr><td>) -->
<tr>
  <td align="center" style="padding: 0 5% ${bottomPad}px 5%;">
${indentBlock(innerPayload, 4)}
  </td>
</tr>`;
  }

  return `<!-- СТАТУС-БАР: ${commentTitle} (БЕЗ <tr><td>) -->
${innerPayload}`;
}

/* =========================================================================
   4. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (< 100 КБ КОНТРОЛЬ) И HTML-КОДА
   ========================================================================= */

function rebuildProgressGifsAndRender() {
  setRenderStatus('Генерация...');
  try {
    clearManagedBlobs('progress');
    const resolved = getResolvedProgressTheme();
    stateProgress.cardBgColor = resolved.cardBgColor;

    const colors = {
      accentRgb: hexToRgb(stateProgress.accentColor),
      shimmerRgb: hexToRgb(stateProgress.shimmerColor),
      borderDarkRgb: hexToRgb(stateProgress.borderDarkColor),
      highlightRgb: hexToRgb(stateProgress.highlightColor)
    };

    const profile = getSpeedProfile(stateProgress.speedKey);
    const motion = getMotionProfile(stateProgress.motionMode);
    const hasIcon = stateProgress.iconKind !== 'none';

    const anim = {
      iconFrames: profile.iconFrames,
      iconDelayCs: PROGRESS_FRAME_DELAY_CS,
      bgFrames: profile.bgFrames,
      bgDelayCs: PROGRESS_FRAME_DELAY_CS,
      iconKind: stateProgress.iconKind,
      floatPx: motion.floatPx,
      bgIntensity: stateProgress.bgIntensity
    };

    if (hasIcon) {
      const iconMeta = ICON_META[stateProgress.iconKind] || ICON_META.trophy;
      let iconBytes = generateProgressIcon112x112Gif(colors, anim);

      while (iconBytes.byteLength > 96 * 1024 && anim.iconFrames > 28) {
        const ratio = Math.min(0.85, (90 * 1024) / iconBytes.byteLength);
        anim.iconFrames = Math.max(28, Math.floor(anim.iconFrames * ratio));
        anim.iconDelayCs = 6;
        iconBytes = generateProgressIcon112x112Gif(colors, anim);
      }

      const iconCssDims = stateProgress.channelMode === 'inbox' ? '112×112 → 48×48' : '112×112 → 56×56';
      stateProgress.assets.icon = createManagedGifAsset(
        iconBytes,
        iconMeta.filename,
        iconCssDims,
        'progress'
      );
    } else {
      stateProgress.assets.icon = null;
    }

    const bgMeta = getProgressBgMeta(stateProgress.subtype);
    let chosenBgDims = BG_DIM_LADDER[0];
    let bgBytes = generateProgressBgGif(stateProgress.subtype, colors, anim, chosenBgDims);

    for (let dIdx = 1; dIdx < BG_DIM_LADDER.length && bgBytes.byteLength > 96 * 1024; dIdx++) {
      chosenBgDims = BG_DIM_LADDER[dIdx];
      bgBytes = generateProgressBgGif(stateProgress.subtype, colors, anim, chosenBgDims);
    }

    while (bgBytes.byteLength > 96 * 1024 && anim.bgFrames > 36) {
      const ratio = Math.min(0.85, (90 * 1024) / bgBytes.byteLength);
      anim.bgFrames = Math.max(36, Math.floor(anim.bgFrames * ratio));
      anim.bgDelayCs = 6;
      bgBytes = generateProgressBgGif(stateProgress.subtype, colors, anim, chosenBgDims);
    }

    const actualFps = Math.round(100 / anim.bgDelayCs);
    const actualBgSec = ((anim.bgFrames * anim.bgDelayCs) / 100).toFixed(1);
    activeIconCycleSec = ((anim.iconFrames * anim.iconDelayCs) / 100).toFixed(2);
    activeCycleBadgeText = `${actualBgSec}с · ${actualFps} FPS`;

    stateProgress.assets.bg = createManagedGifAsset(
      bgBytes,
      bgMeta.filename,
      `${chosenBgDims.w}×${chosenBgDims.h} (${actualFps} FPS UI)`,
      'progress'
    );

    updateProgressUiViews(true);
    saveProgressState();
  } catch (err) {
    console.error('Ошибка генерации GIF статус-бара:', err);
  } finally {
    setRenderStatus('Готово');
  }
}

const debouncedRebuildProgressGifs = debounce(() => {
  rebuildProgressGifsAndRender();
}, 300);

function renderProgressAssetCards() {
  const dlArea = document.getElementById('pbDownloadArea');
  const descEl = document.getElementById('pbAssetDesc');
  const bgAsset = stateProgress.assets.bg;
  const iconAsset = stateProgress.iconKind !== 'none' ? stateProgress.assets.icon : null;
  if (!dlArea || !bgAsset) return;

  const activeList = iconAsset ? [iconAsset, bgAsset] : [bgAsset];
  updateAssetSummary(descEl, activeList);

  const tokens = computeProgressColorTokens(false);
  const bgMeta = getProgressBgMeta(stateProgress.subtype);
  const thumbSurfaceHex = tokens.isCardMode ? tokens.base.cardBgHex : tokens.base.hostBgHex;

  let cardsHtml = '';

  if (iconAsset) {
    const iconMeta = ICON_META[stateProgress.iconKind] || ICON_META.trophy;
    const iconBorderCls = iconAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
    cardsHtml += `
      <div class="bg-[#090A0D] border ${iconBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex items-center gap-3 sm:w-64 shrink-0">
          <div class="checkerboard w-11 h-11 rounded-lg border border-[#242735] flex items-center justify-center shrink-0 overflow-hidden" style="background-image: ${escapeHtmlText(tokens.base.iconGlowGradient)}; background-repeat: no-repeat; background-position: center center; background-size: 100% 100%;">
            <img src="${iconAsset.dataUrl}" alt="${escapeHtmlText(iconAsset.filename)}" class="w-10 h-10 object-contain" />
          </div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(iconAsset.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(iconAsset.dims)} • ${formatAssetSizeHtml(iconAsset)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-pb-cdn="icon" value="${escapeHtmlText(stateProgress.cdnUrls.icon)}" placeholder="CDN URL иконки «${escapeHtmlText(iconMeta.title)}» (https://...gif)" class="pb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
        </div>
        <a href="${iconAsset.blobUrl}" download="${escapeHtmlText(iconAsset.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
          Скачать .gif
        </a>
      </div>`;
  }

  const bgBorderCls = bgAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
  cardsHtml += `
      <div class="bg-[#090A0D] border ${bgBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex items-center gap-3 sm:w-64 shrink-0">
          <div class="w-11 h-11 rounded-lg border border-[#242735] shrink-0 overflow-hidden" style="background-color: ${escapeHtmlText(thumbSurfaceHex)}; background-image: url('${bgAsset.dataUrl}'); background-size: 100% 100%; background-repeat: no-repeat; background-position: center center; background-blend-mode: hard-light;"></div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(bgAsset.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(bgAsset.dims)} • ${formatAssetSizeHtml(bgAsset)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-pb-cdn="${escapeHtmlText(bgMeta.cdnKey)}" value="${escapeHtmlText(stateProgress.cdnUrls[bgMeta.cdnKey] || '')}" placeholder="CDN URL фоновой атмосферы (https://...gif)" class="pb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
        </div>
        <a href="${bgAsset.blobUrl}" download="${escapeHtmlText(bgAsset.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
          Скачать .gif
        </a>
      </div>`;

  dlArea.innerHTML = `<div class="space-y-2.5">${cardsHtml}</div>`;

  dlArea.querySelectorAll('.pb-cdn-input').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const key = e.target.getAttribute('data-pb-cdn');
      if (key && key in stateProgress.cdnUrls) {
        stateProgress.cdnUrls[key] = sanitizeUrl(e.target.value);
        updateProgressCodeOutput();
        saveProgressState();
      }
    });
  });
}

function updateProgressCodeOutput() {
  const isInbox = stateProgress.channelMode === 'inbox';
  const code = buildProgressEmailHtml(false);
  const codeEl = document.getElementById('pbHtmlCodeOutput');
  if (codeEl) {
    codeEl.textContent = code;
    syncCodePreWrapping(codeEl, isInbox);
  }
  const wrapGroupEl = document.getElementById('pbWrapGroup');
  if (wrapGroupEl) {
    wrapGroupEl.classList.toggle('hidden', isInbox);
    wrapGroupEl.classList.toggle('inline-grid', !isInbox);
  }
  syncCopyUrlWarning(code, document.getElementById('pbUrlWarning'));
}

function updateProgressUiViews(rebuildAssetCards = false) {
  const metrics = computeProgressMetrics();
  const tokens = computeProgressColorTokens(true);
  const isDarkPreview = stateProgress.previewTheme === 'dark';
  const isLightInv = isDarkPreview && tokens.previewDark.isLightInverted;
  const activePalette = isDarkPreview ? tokens.previewDark : tokens.base;
  const effectiveOuterBg = isDarkPreview
    ? tokens.previewDark.emailBg
    : stateProgress.previewEmailBg;
  const displaySurfaceBg = isDarkPreview
    ? tokens.previewDark.cardBgHex
    : stateProgress.cardBgColor;

  const titleEl = document.getElementById('progressPageTitle');
  if (titleEl) {
    titleEl.textContent = (SUBTYPE_TITLES.progress && SUBTYPE_TITLES.progress[stateProgress.subtype]) || 'Мягкое боке';
  }

  const iconBadge = document.getElementById('pbIconBadge');
  if (iconBadge) {
    iconBadge.textContent = (ICON_META[stateProgress.iconKind] || ICON_META.trophy).title;
  }

  const pctBadge = document.getElementById('pbPercentBadge');
  if (pctBadge) {
    pctBadge.textContent = `${metrics.curS}/${metrics.maxS} · ${metrics.pct}%`;
  }

  const durLabel = document.getElementById('pbDurationLabel');
  if (durLabel) {
    durLabel.textContent = activeCycleBadgeText || getSpeedProfile(stateProgress.speedKey).cycleSec;
  }

  const cardBgPickerEl = document.getElementById('pbCardBgPicker');
  const cardBgHexEl = document.getElementById('pbCardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const outerBgEl = document.getElementById('pbEmailOuterBg');
  if (outerBgEl) {
    outerBgEl.style.backgroundColor = effectiveOuterBg;
    syncPreviewOuterDemoText(outerBgEl, 'pbPreviewSlot', isLightInv);
  }
  highlightBgGroup('.pb-testbg-btn', 'data-pb-testbg', effectiveOuterBg);

  const contextCopyTd = document.querySelector('#pbContextCopyRow td');
  if (contextCopyTd) {
    contextCopyTd.style.color = activePalette.subtitleHex;
  }

  const demoTitle = document.getElementById('pbDemoMissionTitle');
  if (demoTitle) {
    demoTitle.textContent = resolveProgressTemplateTokens(
      stateProgress.headlineText.trim() || `Stage ${metrics.curS}`,
      metrics
    );
  }

  const demoPromo = document.getElementById('pbDemoPromoHighlight');
  if (demoPromo) {
    demoPromo.style.color = activePalette.promoTextHex;
  }

  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }

  const hasReadyAssets = Boolean(
    stateProgress.assets.bg &&
    (stateProgress.iconKind === 'none' || stateProgress.assets.icon)
  );
  const slot = document.getElementById('pbPreviewSlot');
  if (slot && hasReadyAssets) {
    slot.innerHTML = buildProgressEmailHtml(true);
  }

  if (rebuildAssetCards && hasReadyAssets) {
    renderProgressAssetCards();
  }

  updateProgressCodeOutput();
  saveProgressState();
}

/* =========================================================================
   5. СИНХРОНИЗАЦИЯ КОНТРОЛОВ, ВЫПАДАЮЩЕГО МЕНЮ ПРЕСЕТОВ И СОБЫТИЙ
   ========================================================================= */

function applyProgressPresetSelection(selectedKey) {
  if (!PROGRESS_PRESETS[selectedKey]) return;
  debouncedRebuildProgressGifs.cancel();

  stateProgress.presetKey = selectedKey;
  if (PROJECT_PRESET_KEYS.includes(selectedKey)) {
    stateProgress.baseProjectKey = selectedKey;
  }

  const resolved = getResolvedProgressTheme();
  stateProgress.accentColor = resolved.accentColor;
  stateProgress.shimmerColor = resolved.shimmerColor;
  stateProgress.borderDarkColor = resolved.borderDarkColor;
  stateProgress.cardBgColor = resolved.cardBgColor;
  stateProgress.titleColor = resolved.titleColor;
  stateProgress.highlightColor = getSmartProgressHighlightHex(resolved);
  stateProgress.previewEmailBg = resolved.previewEmailBg;

  applyPresetCdnUrls(stateProgress.cdnUrls, resolved.cdnUrls, PROGRESS_PRESETS);

  syncProgressControlsFromState();
  rebuildProgressGifsAndRender();
}

function initProgressPresetDropdown() {
  if (presetDropdownInstance) return;
  presetDropdownInstance = mountPresetDropdown({
    containerId: 'pbPresetMount',
    presetsMap: PROGRESS_PRESETS,
    getState: () => {
      const resolved = getResolvedProgressTheme();
      const surfaceHex = stateProgress.previewTheme === 'dark'
        ? (resolved.darkTheme.cardBgColor || resolved.cardBgColor)
        : resolved.cardBgColor;
      return {
        presetKey: stateProgress.presetKey,
        baseProjectKey: stateProgress.baseProjectKey,
        isCustom: isProgressPaletteCustom(resolved),
        accentHex: stateProgress.accentColor,
        surfaceHex
      };
    },
    onSelect: (chosenKey) => {
      applyProgressPresetSelection(chosenKey);
    }
  });
}

function syncProgressControlsFromState() {
  const resolved = getResolvedProgressTheme();
  stateProgress.cardBgColor = resolved.cardBgColor;

  const colorPairs = [
    ['pbAccentPicker', 'pbAccentHex', 'accentColor'],
    ['pbShimmerPicker', 'pbShimmerHex', 'shimmerColor'],
    ['pbDarkPicker', 'pbDarkHex', 'borderDarkColor'],
    ['pbTitleColorPicker', 'pbTitleColorHex', 'titleColor'],
    ['pbHighlightPicker', 'pbHighlightHex', 'highlightColor']
  ];

  colorPairs.forEach(([pId, hId, key]) => {
    const pEl = document.getElementById(pId);
    const hEl = document.getElementById(hId);
    if (pEl) pEl.value = stateProgress[key];
    if (hEl) hEl.value = stateProgress[key];
  });

  const displaySurfaceBg = stateProgress.previewTheme === 'dark'
    ? (resolved.darkTheme.cardBgColor || stateProgress.cardBgColor)
    : stateProgress.cardBgColor;
  const cardBgPickerEl = document.getElementById('pbCardBgPicker');
  const cardBgHexEl = document.getElementById('pbCardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const pbMaxRange = document.getElementById('pbMaxRange');
  const pbMaxNum = document.getElementById('pbMaxNum');
  const pbCurRange = document.getElementById('pbCurrentRange');
  const pbCurNum = document.getElementById('pbCurrentNum');

  if (pbMaxRange) pbMaxRange.value = stateProgress.maxStages;
  if (pbMaxNum) pbMaxNum.value = stateProgress.maxStages;
  if (pbCurRange) {
    pbCurRange.max = stateProgress.maxStages;
    pbCurRange.value = stateProgress.currentStage;
  }
  if (pbCurNum) {
    pbCurNum.max = stateProgress.maxStages;
    pbCurNum.value = stateProgress.currentStage;
  }

  const textInputs = [
    ['pbBadgeTextInput', 'customBadgeText'],
    ['pbKickerInput', 'kickerText'],
    ['pbHeadlineInput', 'headlineText'],
    ['pbSubInput', 'subText'],
    ['pbHrefInput', 'actionHref']
  ];

  textInputs.forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) el.value = stateProgress[key];
  });

  const badgeTextInp = document.getElementById('pbBadgeTextInput');
  const customBadgeWrap = document.getElementById('pbCustomBadgeWrap');
  const isCustomBadge = stateProgress.badgeMode === 'custom';
  if (badgeTextInp) badgeTextInp.disabled = !isCustomBadge;
  if (customBadgeWrap) {
    customBadgeWrap.classList.toggle('opacity-45', !isCustomBadge);
  }

  const motionCol = document.getElementById('pbMotionCol');
  const isNoIcon = stateProgress.iconKind === 'none';
  if (motionCol) {
    motionCol.classList.toggle('opacity-40', isNoIcon);
    motionCol.classList.toggle('pointer-events-none', isNoIcon);
  }

  const bgIntRange = document.getElementById('pbBgIntensityRange');
  const bgIntLabel = document.getElementById('pbBgIntensityLabel');
  if (bgIntRange) bgIntRange.value = stateProgress.bgIntensity;
  if (bgIntLabel) bgIntLabel.textContent = `${stateProgress.bgIntensity}%`;

  const padRange = document.getElementById('pbBottomPadRange');
  const padNum = document.getElementById('pbBottomPadNum');
  if (padRange) padRange.value = stateProgress.bottomPadding;
  if (padNum) padNum.value = stateProgress.bottomPadding;

  const demoChk = document.getElementById('pbIncludeDemoCopyChk');
  if (demoChk) demoChk.checked = Boolean(stateProgress.includeDemoCopy);

  const effectiveOuterBg = stateProgress.previewTheme === 'dark'
    ? (resolved.darkTheme.emailBg || stateProgress.previewEmailBg)
    : stateProgress.previewEmailBg;
  const testBgCustom = document.getElementById('pbTestBgCustom');
  if (testBgCustom) testBgCustom.value = effectiveOuterBg;

  syncSegmentedGroup('.pb-icon-btn', 'data-pb-icon', stateProgress.iconKind, 'pb-icon-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-layout-btn', 'data-pb-layout', stateProgress.layoutMode, 'pb-layout-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-motion-btn', 'data-pb-motion', stateProgress.motionMode, 'pb-motion-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-badge-btn', 'data-pb-badge', stateProgress.badgeMode, 'pb-badge-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-barh-btn', 'data-pb-barh', stateProgress.barHeight, 'pb-barh-btn rounded-[6px] text-[11px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-dur-btn', 'data-pb-speed', stateProgress.speedKey, 'pb-dur-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-wrap-btn', 'data-pb-wrap', stateProgress.wrapMode, 'pb-wrap-btn px-3 py-1.5 rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-channel-btn', 'data-pb-channel', stateProgress.channelMode, 'pb-channel-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-prevtheme-btn', 'data-pb-prevtheme', stateProgress.previewTheme, 'pb-prevtheme-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');

  highlightBgGroup('.pb-testbg-btn', 'data-pb-testbg', effectiveOuterBg);
  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }
}

function bindProgressEvents() {
  if (listenersBound) return;
  listenersBound = true;

  const onGifColorChange = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateProgressUiViews(false);
    debouncedRebuildProgressGifs();
  };

  const onHtmlOnlyColorChange = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateProgressUiViews(false);
  };

  bindColorPair('pbAccentPicker', 'pbAccentHex', stateProgress, 'accentColor', onGifColorChange);
  bindColorPair('pbShimmerPicker', 'pbShimmerHex', stateProgress, 'shimmerColor', onGifColorChange);
  bindColorPair('pbDarkPicker', 'pbDarkHex', stateProgress, 'borderDarkColor', () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateProgressUiViews(false);
    if (stateProgress.iconKind !== 'none') {
      debouncedRebuildProgressGifs();
    }
  });
  bindColorPair('pbHighlightPicker', 'pbHighlightHex', stateProgress, 'highlightColor', onGifColorChange);
  bindColorPair('pbTitleColorPicker', 'pbTitleColorHex', stateProgress, 'titleColor', onHtmlOnlyColorChange);

  document.querySelectorAll('.pb-icon-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildProgressGifs.cancel();
      stateProgress.iconKind = sanitizeEnum(btn.getAttribute('data-pb-icon'), VALID_ICONS, 'trophy');
      syncProgressControlsFromState();
      rebuildProgressGifsAndRender();
    });
  });

  document.querySelectorAll('.pb-layout-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.layoutMode = sanitizeEnum(btn.getAttribute('data-pb-layout'), VALID_LAYOUTS, 'card');
      syncProgressControlsFromState();
      updateProgressUiViews(true);
    });
  });

  document.querySelectorAll('.pb-motion-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildProgressGifs.cancel();
      stateProgress.motionMode = sanitizeEnum(btn.getAttribute('data-pb-motion'), VALID_MOTIONS, 'normal');
      syncProgressControlsFromState();
      if (stateProgress.iconKind !== 'none') {
        rebuildProgressGifsAndRender();
      } else {
        updateProgressUiViews(false);
      }
    });
  });

  const pbCurRange = document.getElementById('pbCurrentRange');
  const pbCurNum = document.getElementById('pbCurrentNum');
  const pbMaxRange = document.getElementById('pbMaxRange');
  const pbMaxNum = document.getElementById('pbMaxNum');

  const syncStageBounds = (rawCur, rawMax) => {
    const clampedMax = sanitizeInt(rawMax, 1, 100, 7);
    const clampedCur = sanitizeInt(rawCur, 0, clampedMax, 0);
    stateProgress.maxStages = clampedMax;
    stateProgress.currentStage = clampedCur;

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

    autoSyncStageNumbersInTexts(clampedCur, clampedMax);
    updateProgressUiViews(false);
  };

  if (pbCurRange) {
    pbCurRange.addEventListener('input', (e) => {
      syncStageBounds(parseInt(e.target.value, 10), stateProgress.maxStages);
    });
  }
  if (pbCurNum) {
    pbCurNum.addEventListener('input', (e) => {
      syncStageBounds(parseInt(e.target.value, 10), stateProgress.maxStages);
    });
  }
  if (pbMaxRange) {
    pbMaxRange.addEventListener('input', (e) => {
      syncStageBounds(stateProgress.currentStage, parseInt(e.target.value, 10));
    });
  }
  if (pbMaxNum) {
    pbMaxNum.addEventListener('input', (e) => {
      syncStageBounds(stateProgress.currentStage, parseInt(e.target.value, 10));
    });
  }

  document.querySelectorAll('.pb-badge-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.badgeMode = sanitizeEnum(btn.getAttribute('data-pb-badge'), VALID_BADGE_MODES, 'fraction');
      syncProgressControlsFromState();
      updateProgressUiViews(false);
    });
  });

  const bindText = (id, key, maxLen, isUrl = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', (e) => {
      stateProgress[key] = isUrl
        ? sanitizeUrl(e.target.value, maxLen)
        : sanitizeStr(e.target.value, maxLen, '');
      updateProgressUiViews(false);
    });
  };

  bindText('pbBadgeTextInput', 'customBadgeText', 14, false);
  bindText('pbKickerInput', 'kickerText', 36, false);
  bindText('pbHeadlineInput', 'headlineText', 64, false);
  bindText('pbSubInput', 'subText', 100, false);
  bindText('pbHrefInput', 'actionHref', 240, true);

  const bgIntRange = document.getElementById('pbBgIntensityRange');
  if (bgIntRange) {
    bgIntRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 40, 150, 100);
      stateProgress.bgIntensity = val;
      const lbl = document.getElementById('pbBgIntensityLabel');
      if (lbl) lbl.textContent = `${val}%`;
      saveProgressState();
      debouncedRebuildProgressGifs();
    });
  }

  document.querySelectorAll('.pb-barh-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.barHeight = sanitizeEnum(parseInt(btn.getAttribute('data-pb-barh'), 10), VALID_BAR_HEIGHTS, 8);
      syncProgressControlsFromState();
      updateProgressUiViews(false);
    });
  });

  document.querySelectorAll('.pb-dur-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildProgressGifs.cancel();
      stateProgress.speedKey = sanitizeEnum(btn.getAttribute('data-pb-speed'), VALID_SPEED_KEYS, 'calm');
      syncProgressControlsFromState();
      rebuildProgressGifsAndRender();
    });
  });

  const padRange = document.getElementById('pbBottomPadRange');
  const padNum = document.getElementById('pbBottomPadNum');
  if (padRange && padNum) {
    padRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateProgress.bottomPadding = val;
      padNum.value = val;
      updateProgressUiViews(false);
    });
    padNum.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateProgress.bottomPadding = val;
      padRange.value = val;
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

  document.querySelectorAll('.pb-prevtheme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.previewTheme = sanitizeEnum(btn.getAttribute('data-pb-prevtheme'), VALID_PREVIEW_THEMES, 'base');
      syncProgressControlsFromState();
      updateProgressUiViews(false);
    });
  });

  document.querySelectorAll('.pb-testbg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.previewTheme = 'base';
      stateProgress.previewEmailBg = sanitizeHex(btn.getAttribute('data-pb-testbg'), '#1A1A22');
      syncProgressControlsFromState();
      updateProgressUiViews(false);
    });
  });

  const testBgCustom = document.getElementById('pbTestBgCustom');
  if (testBgCustom) {
    testBgCustom.addEventListener('input', (e) => {
      stateProgress.previewTheme = 'base';
      stateProgress.previewEmailBg = sanitizeHex(e.target.value, '#1A1A22');
      syncProgressControlsFromState();
      updateProgressUiViews(false);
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

  document.querySelectorAll('.pb-channel-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.channelMode = sanitizeEnum(btn.getAttribute('data-pb-channel'), VALID_CHANNELS, 'email');
      syncProgressControlsFromState();
      updateProgressUiViews(true);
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
    return stateProgress.subtype;
  },

  init() {
    loadProgressState();
    initProgressPresetDropdown();
    syncProgressControlsFromState();
    bindProgressEvents();
    rebuildProgressGifsAndRender();
  },

  activate(sub) {
    debouncedRebuildProgressGifs.cancel();
    const nextSub = normalizeProgressSubtype(sub);
    const missingAssets = !stateProgress.assets.bg || (stateProgress.iconKind !== 'none' && !stateProgress.assets.icon);
    const changed = stateProgress.subtype !== nextSub || missingAssets;

    stateProgress.subtype = nextSub;
    syncProgressControlsFromState();

    if (changed) {
      rebuildProgressGifsAndRender();
    } else {
      updateProgressUiViews(true);
    }
    saveProgressState();
  }
};