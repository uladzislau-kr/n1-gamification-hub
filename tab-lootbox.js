/**
 * tab-lootbox.js — Модуль «Шкала наград» (Gamification Hub — Email & Inbox)
 * Анимированный VIP-блок ступенчатых наград / лутбоксов за депозиты или миссии:
 *   - Шапка с крупной пропорциональной 3D GIF-иконкой слева (Retina 2x 136×136 → 68×68px в Email / 58×58px в Inbox,
 *     7-бит студийная палитра + 2×2 SSAA, строгий вес < 95 КБ)
 *   - Стеклянная панель ступеней (4, 5 или 6 шагов: числа → непрерывная капсульная шкала со светящимися узлами → боксы)
 *     с полноширинным подстеклянным GIF-холстом 320×80 (background-size: 100% 100%), медленными плавающими
 *     жёлто-золотыми и красно-акцентными отливами (цикл 8.2с / 6.1с / 4.2с) и заблюренными частицами внутри стекла
 *   - Нижняя строка правил / сроков акции
 *
 * Экспорт: lootboxTab (контракт вкладки для index.html)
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
  LOOTBOX_PRESETS,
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

const VALID_SUBTYPES = ['bokeh', 'embers', 'prism'];
const VALID_ICONS = ['lootbox', 'chest', 'crown', 'diamond', 'coins'];
const VALID_LAYOUTS = ['open', 'card'];
const VALID_MOTIONS = ['soft', 'normal', 'lively'];
const VALID_STEP_COUNTS = [4, 5, 6];
const VALID_FOCUS_MODES = ['final', 'progress'];
const VALID_SPEED_KEYS = ['calm', 'mid', 'fast'];
const VALID_WRAPS = ['table', 'trtd'];
const VALID_CHANNELS = ['email', 'inbox'];
const VALID_PREVIEW_THEMES = ['base', 'dark'];

// Иконка: плавный цикл 2.3с / 1.8с / 1.3с; Фон под стеклом: медленный цикл 8.2с / 6.1с / 4.2с (в ~3 раза медленнее)
const SPEED_PROFILES = {
  calm: { iconFrames: 38, iconDelayCs: 6, bgFrames: 48, bgDelayCs: 17, cycleSec: '2.3с · фон 8.2с', label: 'Спокойно' },
  mid:  { iconFrames: 30, iconDelayCs: 6, bgFrames: 38, bgDelayCs: 16, cycleSec: '1.8с · фон 6.1с', label: 'Умеренно' },
  fast: { iconFrames: 22, iconDelayCs: 6, bgFrames: 28, bgDelayCs: 15, cycleSec: '1.3с · фон 4.2с', label: 'Динамично' }
};

const MOTION_PROFILES = {
  soft:   { scale: 0.62, label: 'Мягко' },
  normal: { scale: 1.00, label: 'Стандарт' },
  lively: { scale: 1.34, label: 'Бодро' }
};

const ICON_META = {
  lootbox: { title: 'Лутбокс',  filename: 'lootbox-icon-box-136x136.gif',     alt: '🎁' },
  chest:   { title: 'Сундук',   filename: 'lootbox-icon-chest-136x136.gif',   alt: '🧰' },
  crown:   { title: 'Корона',   filename: 'lootbox-icon-crown-136x136.gif',   alt: '👑' },
  diamond: { title: 'Кристалл', filename: 'lootbox-icon-diamond-136x136.gif', alt: '💎' },
  coins:   { title: 'Монеты',   filename: 'lootbox-icon-coins-136x136.gif',   alt: '🪙' }
};

const DEFAULT_STEPS = [
  { num: '3',  title: 'Epic',    sub: 'Box' },
  { num: '5',  title: 'Legend.', sub: 'Box' },
  { num: '8',  title: 'Grand',   sub: 'Box' },
  { num: '15', title: 'Royal',   sub: 'Box' },
  { num: '20', title: 'Crown',   sub: 'Box' },
  { num: '25', title: 'Boosted', sub: 'Box' }
];

function cloneDefaultSteps() {
  return DEFAULT_STEPS.map(s => ({ ...s }));
}

function getLootboxBgMeta(subtype) {
  if (subtype === 'embers') {
    return {
      width: 320,
      height: 80,
      dimsLabel: '320×80 (стекло)',
      filename: 'lootbox-bg-embers-320x80.gif',
      placeholder: 'URL_GIF_LOOTBOX_BG_EMBERS_320X80',
      cdnKey: 'bgEmbers',
      cssRepeat: 'no-repeat',
      cssPos: 'center center',
      cssSize: '100% 100%'
    };
  }
  if (subtype === 'prism') {
    return {
      width: 320,
      height: 80,
      dimsLabel: '320×80 (стекло)',
      filename: 'lootbox-bg-prism-320x80.gif',
      placeholder: 'URL_GIF_LOOTBOX_BG_PRISM_320X80',
      cdnKey: 'bgPrism',
      cssRepeat: 'no-repeat',
      cssPos: 'center center',
      cssSize: '100% 100%'
    };
  }
  return {
    width: 320,
    height: 80,
    dimsLabel: '320×80 (стекло)',
    filename: 'lootbox-bg-bokeh-320x80.gif',
    placeholder: 'URL_GIF_LOOTBOX_BG_BOKEH_320X80',
    cdnKey: 'bgBokeh',
    cssRepeat: 'no-repeat',
    cssPos: 'center center',
    cssSize: '100% 100%'
  };
}

const stateLootbox = {
  subtype: 'bokeh',
  iconKind: 'lootbox',
  layoutMode: 'open',
  motionMode: 'normal',
  bgIntensity: 100,
  wrapMode: 'table',
  channelMode: 'email',
  presetKey: 'n1bet',
  baseProjectKey: 'n1bet',
  previewTheme: 'base',
  headlineText: 'VIP Vault is overflowing with boxes!',
  subPrefixText: 'Each',
  subAmountText: '$70+',
  subSuffixText: 'deposit brings you closer to the next box:',
  iconHref: '?fast-deposit=modal',
  kickerText: 'Deposits',
  stepsCount: 6,
  focusMode: 'final',
  targetStep: 6,
  steps: cloneDefaultSteps(),
  footerText: 'Limited time offer • Each box can be claimed once',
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
    bgEmbers: '',
    bgPrism: ''
  },
  assets: {
    icon: null,
    bg: null
  }
};

let listenersBound = false;
let presetDropdownInstance = null;

function getSpeedProfile(speedKey) {
  return SPEED_PROFILES[speedKey] || SPEED_PROFILES.calm;
}

function getMotionScale(motionMode) {
  return (MOTION_PROFILES[motionMode] || MOTION_PROFILES.normal).scale;
}

function getResolvedLootboxTheme() {
  return resolvePresetTheme(
    LOOTBOX_PRESETS,
    stateLootbox.presetKey,
    stateLootbox.baseProjectKey,
    'n1bet'
  );
}

function isLootboxPaletteCustom(resolved = getResolvedLootboxTheme()) {
  return (
    stateLootbox.accentColor.toUpperCase() !== resolved.accentColor.toUpperCase() ||
    stateLootbox.shimmerColor.toUpperCase() !== resolved.shimmerColor.toUpperCase() ||
    stateLootbox.borderDarkColor.toUpperCase() !== resolved.borderDarkColor.toUpperCase() ||
    stateLootbox.titleColor.toUpperCase() !== resolved.titleColor.toUpperCase() ||
    stateLootbox.highlightColor.toUpperCase() !== resolved.highlightColor.toUpperCase()
  );
}

/* =========================================================================
   1A. ДВУМЕРНАЯ ПАЛИТРА «ВНУТРИ СТЕКЛА» (19×13) + МЕДЛЕННЫЕ ПЛАВАЮЩИЕ ОТЛИВЫ
   ========================================================================= */

const BG_BRIGHT_STEPS = 19;
const BG_HUE_STEPS = 13;

function buildUnderGlass2DPalette(panelBgRgb, colors, intensityScale = 1.0) {
  const palette = new Array(256);
  for (let i = 0; i < 256; i++) palette[i] = [0, 0, 0];

  const bg = panelBgRgb || [34, 36, 46];
  const goldCore = lerpColor(colors.highlightRgb, [255, 226, 156], 0.34);
  const amberMid = lerpColor(goldCore, colors.accentRgb, 0.46);
  const accentWarm = lerpColor(colors.accentRgb, colors.highlightRgb, 0.14);

  const maxGoldAlpha = clamp(0.25 * intensityScale, 0.09, 0.38);
  const maxAccentAlpha = clamp(0.22 * intensityScale, 0.08, 0.34);

  for (let m = 0; m < BG_HUE_STEPS; m++) {
    const mix = m / (BG_HUE_STEPS - 1);
    const tint = mix <= 0.5
      ? lerpColor(goldCore, amberMid, mix / 0.5)
      : lerpColor(amberMid, accentWarm, (mix - 0.5) / 0.5);
    const maxCap = maxGoldAlpha * (1 - mix) + maxAccentAlpha * mix;

    for (let e = 0; e < BG_BRIGHT_STEPS; e++) {
      const level = (e + 1) / BG_BRIGHT_STEPS;
      palette[1 + m * BG_BRIGHT_STEPS + e] = lerpColor(bg, tint, level * maxCap);
    }
  }

  return palette;
}

function flushDualLightToPixels(goldBuf, accentBuf, W, H, pixels) {
  for (let y = 0; y < H; y++) {
    const row = y * W;
    // Мягкий 4px-блочный микро-сдвиг (не дробит горизонтальные LZW-серии и сглаживает переходы)
    const yBit = (y >> 1) & 1;
    for (let x = 0; x < W; x++) {
      const i = row + x;
      const g = goldBuf[i];
      const a = accentBuf[i];
      const sum = g + a;
      if (sum <= 0.014) {
        pixels[i] = 0;
        continue;
      }

      const energy = 1 - Math.exp(-1.20 * sum);
      const blockDither = (((x >> 2) + yBit) & 1) ? 0.14 : -0.14;
      const eScaled = energy * BG_BRIGHT_STEPS + blockDither;
      if (eScaled < 0.55) {
        pixels[i] = 0;
        continue;
      }

      const mix = a / sum;
      const eIdx = clamp(Math.round(eScaled) - 1, 0, BG_BRIGHT_STEPS - 1);
      const mIdx = clamp(Math.round(mix * (BG_HUE_STEPS - 1)), 0, BG_HUE_STEPS - 1);
      pixels[i] = 1 + mIdx * BG_BRIGHT_STEPS + eIdx;
    }
  }
}

/**
 * Неспешно плавающие жёлто-золотые и красно-акцентные градиенты-отливы в фоне стекла панели
 * (снижена амплитуда смещения + удлинён цикл до 8.2с для спокойного «живого стекла»).
 */
function addFloatingUnderGlassWashes(goldBuf, accentBuf, W, H, theta) {
  const g1x = W * (0.22 + 0.055 * Math.sin(theta));
  const g1y = H * (0.28 + 0.12 * Math.cos(theta));
  const g2x = W * (0.53 - 0.05 * Math.cos(theta));
  const g2y = H * (0.80 - 0.10 * Math.sin(theta));

  const a1x = W * (0.84 + 0.048 * Math.cos(theta));
  const a1y = H * (0.64 + 0.12 * Math.sin(theta));
  const a2x = W * (0.69 - 0.045 * Math.sin(theta));
  const a2y = H * (0.24 + 0.10 * Math.cos(theta));

  const gPulse1 = 0.24 + 0.055 * Math.sin(theta + 0.4);
  const gPulse2 = 0.14 + 0.04 * Math.cos(theta - 0.8);
  const aPulse1 = 0.30 + 0.065 * Math.cos(theta);
  const aPulse2 = 0.13 + 0.04 * Math.sin(theta + 1.2);

  const invRx1 = 1 / (W * 0.34);
  const invRy1 = 1 / (H * 0.94);
  const invRx2 = 1 / (W * 0.28);
  const invRy2 = 1 / (H * 0.86);

  for (let y = 0; y < H; y++) {
    const row = y * W;
    const dg1y = (y - g1y) * invRy1;
    const dg2y = (y - g2y) * invRy2;
    const da1y = (y - a1y) * invRy1;
    const da2y = (y - a2y) * invRy2;

    for (let x = 0; x < W; x++) {
      const dg1x = (x - g1x) * invRx1;
      const rG1 = dg1x * dg1x + dg1y * dg1y;
      let wG = 0;
      if (rG1 < 1.0) {
        const t = 1 - rG1;
        wG += t * t * gPulse1;
      }

      const dg2x = (x - g2x) * invRx2;
      const rG2 = dg2x * dg2x + dg2y * dg2y;
      if (rG2 < 1.0) {
        const t = 1 - rG2;
        wG += t * t * gPulse2;
      }

      const da1x = (x - a1x) * invRx1;
      const rA1 = da1x * da1x + da1y * da1y;
      let wA = 0;
      if (rA1 < 1.0) {
        const t = 1 - rA1;
        wA += t * t * aPulse1;
      }

      const da2x = (x - a2x) * invRx2;
      const rA2 = da2x * da2x + da2y * da2y;
      if (rA2 < 1.0) {
        const t = 1 - rA2;
        wA += t * t * aPulse2;
      }

      goldBuf[row + x] = wG;
      accentBuf[row + x] = wA;
    }
  }
}

function splatUnderGlassParticle(goldBuf, accentBuf, W, H, cx, cy, rx, ry, strength, accentMix, isSoftBokehDisc = false) {
  if (strength <= 0.005 || rx <= 0.6 || ry <= 0.6) return;
  const x0 = Math.max(0, Math.floor(cx - rx - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx + 1));
  const y0 = Math.max(0, Math.floor(cy - ry - 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry + 1));
  const invRx = 1 / rx;
  const invRy = 1 / ry;
  const gMul = strength * (1 - accentMix);
  const aMul = strength * accentMix;

  for (let py = y0; py <= y1; py++) {
    const ny = (py - cy) * invRy;
    const nySq = ny * ny;
    const row = py * W;

    for (let px = x0; px <= x1; px++) {
      const nx = (px - cx) * invRx;
      const rSq = nx * nx + nySq;
      if (rSq >= 1.0) continue;

      let falloff;
      if (isSoftBokehDisc) {
        const r = Math.sqrt(rSq);
        const u = clamp01((1 - r) / 0.66);
        falloff = u * u * (3 - 2 * u) * (1 - 0.22 * rSq);
      } else {
        const t = 1 - rSq;
        falloff = t * t * t;
      }

      goldBuf[row + px] += falloff * gMul;
      accentBuf[row + px] += falloff * aMul;
    }
  }
}

function splatUnderGlassStarGlint(goldBuf, accentBuf, W, H, cx, cy, radius, strength, accentMix) {
  if (strength <= 0.006 || radius <= 1.0) return;
  const x0 = Math.max(0, Math.floor(cx - radius - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + radius + 1));
  const y0 = Math.max(0, Math.floor(cy - radius - 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + radius + 1));
  const invR = 1 / radius;
  const gMul = strength * (1 - accentMix);
  const aMul = strength * accentMix;

  for (let py = y0; py <= y1; py++) {
    const ady = Math.abs(py - cy) * invR;
    const row = py * W;

    for (let px = x0; px <= x1; px++) {
      const adx = Math.abs(px - cx) * invR;
      const rSq = adx * adx + ady * ady;
      if (rSq >= 1.0) continue;

      const t = 1 - rSq;
      const t2 = t * t;
      const softHalo = t2 * t * 0.68;
      const blurredRays = (Math.exp(-(adx * 6.4 + ady * 2.1)) + Math.exp(-(ady * 6.4 + adx * 2.1))) * t2 * 0.42;
      const w = Math.min(1.0, softHalo + blurredRays);

      goldBuf[row + px] += w * gMul;
      accentBuf[row + px] += w * aMul;
    }
  }
}

const BOKEH_FULL_PARTICLES = [
  { x: 0.09, y: 0.34, r: 10.5, ox:  3.6, oy:  2.4, phase: 0.05, mix: 0.08, str: 0.36, disc: true },
  { x: 0.27, y: 0.72, r: 12.2, ox: -3.2, oy: -2.2, phase: 0.41, mix: 0.12, str: 0.32, disc: true },
  { x: 0.46, y: 0.26, r:  9.8, ox:  3.0, oy:  2.2, phase: 0.74, mix: 0.18, str: 0.34, disc: true },
  { x: 0.64, y: 0.74, r: 11.4, ox: -3.4, oy: -2.0, phase: 0.22, mix: 0.38, str: 0.32, disc: true },
  { x: 0.86, y: 0.32, r: 11.8, ox:  3.0, oy:  2.4, phase: 0.59, mix: 0.72, str: 0.34, disc: true },
  { x: 0.05, y: 0.76, r:  5.4, ox:  2.4, oy: -2.0, phase: 0.31, mix: 0.05, str: 0.46, disc: true },
  { x: 0.18, y: 0.52, r:  4.8, ox: -2.2, oy:  2.0, phase: 0.82, mix: 0.10, str: 0.50, disc: true },
  { x: 0.36, y: 0.42, r:  6.0, ox:  2.6, oy: -1.8, phase: 0.14, mix: 0.15, str: 0.45, disc: true },
  { x: 0.54, y: 0.62, r:  5.3, ox: -2.4, oy:  2.2, phase: 0.51, mix: 0.28, str: 0.48, disc: true },
  { x: 0.74, y: 0.44, r:  5.6, ox:  2.4, oy: -2.0, phase: 0.88, mix: 0.54, str: 0.46, disc: true },
  { x: 0.93, y: 0.74, r:  6.1, ox: -2.6, oy: -1.8, phase: 0.37, mix: 0.82, str: 0.45, disc: true },
  { x: 0.13, y: 0.20, r:  2.6, ox:  1.6, oy:  1.5, phase: 0.18, mix: 0.00, str: 0.62, disc: false },
  { x: 0.23, y: 0.30, r:  2.3, ox: -1.5, oy:  1.5, phase: 0.63, mix: 0.05, str: 0.58, disc: false },
  { x: 0.32, y: 0.82, r:  2.5, ox:  1.5, oy: -1.4, phase: 0.92, mix: 0.10, str: 0.60, disc: false },
  { x: 0.42, y: 0.66, r:  2.2, ox: -1.6, oy:  1.3, phase: 0.27, mix: 0.16, str: 0.56, disc: false },
  { x: 0.50, y: 0.18, r:  2.7, ox:  1.5, oy:  1.5, phase: 0.69, mix: 0.22, str: 0.62, disc: false },
  { x: 0.60, y: 0.36, r:  2.4, ox: -1.5, oy: -1.5, phase: 0.09, mix: 0.35, str: 0.58, disc: false },
  { x: 0.70, y: 0.22, r:  2.5, ox:  1.6, oy:  1.4, phase: 0.46, mix: 0.48, str: 0.60, disc: false },
  { x: 0.79, y: 0.78, r:  2.6, ox: -1.4, oy: -1.5, phase: 0.77, mix: 0.65, str: 0.60, disc: false },
  { x: 0.89, y: 0.54, r:  2.3, ox:  1.5, oy:  1.4, phase: 0.12, mix: 0.78, str: 0.58, disc: false },
  { x: 0.96, y: 0.24, r:  2.4, ox: -1.5, oy:  1.5, phase: 0.54, mix: 0.85, str: 0.56, disc: false }
];

const ORGANIC_EMBERS = [
  { x0: 0.08, y0: 0.78, dx:  28, dy: -24, r:  8.8, wx:  6, wy: 3.5, phase: 0.04, mix: 0.10, str: 0.34 },
  { x0: 0.34, y0: 0.84, dx: -22, dy: -26, r:  9.6, wx: -7, wy: 4.0, phase: 0.52, mix: 0.22, str: 0.32 },
  { x0: 0.62, y0: 0.80, dx:  26, dy: -25, r:  9.0, wx:  5, wy: 3.5, phase: 0.27, mix: 0.55, str: 0.33 },
  { x0: 0.86, y0: 0.82, dx: -24, dy: -28, r:  9.4, wx: -6, wy: 4.0, phase: 0.76, mix: 0.82, str: 0.34 },
  { x0: 0.05, y0: 0.68, dx:  22, dy: -30, r:  4.8, wx:  7, wy: 3.2, phase: 0.19, mix: 0.06, str: 0.50 },
  { x0: 0.16, y0: 0.86, dx: -15, dy: -36, r:  3.9, wx: -6, wy: 2.6, phase: 0.63, mix: 0.12, str: 0.54 },
  { x0: 0.25, y0: 0.62, dx:  25, dy: -28, r:  5.4, wx:  7, wy: 4.0, phase: 0.88, mix: 0.16, str: 0.46 },
  { x0: 0.39, y0: 0.74, dx:  18, dy: -35, r:  4.1, wx: -7, wy: 3.2, phase: 0.35, mix: 0.25, str: 0.52 },
  { x0: 0.48, y0: 0.88, dx: -20, dy: -38, r:  4.6, wx:  6, wy: 2.6, phase: 0.71, mix: 0.34, str: 0.48 },
  { x0: 0.57, y0: 0.66, dx:  22, dy: -32, r:  3.8, wx: -5, wy: 3.2, phase: 0.11, mix: 0.46, str: 0.54 },
  { x0: 0.69, y0: 0.86, dx: -17, dy: -37, r:  5.0, wx:  7, wy: 3.2, phase: 0.46, mix: 0.62, str: 0.48 },
  { x0: 0.78, y0: 0.70, dx:  20, dy: -34, r:  4.0, wx: -7, wy: 2.6, phase: 0.83, mix: 0.74, str: 0.52 },
  { x0: 0.91, y0: 0.84, dx: -22, dy: -35, r:  4.5, wx:  6, wy: 3.2, phase: 0.29, mix: 0.88, str: 0.50 },
  { x0: 0.11, y0: 0.58, dx:  16, dy: -28, r:  2.3, wx:  5, wy: 2.4, phase: 0.42, mix: 0.00, str: 0.68 },
  { x0: 0.21, y0: 0.72, dx: -14, dy: -32, r:  2.0, wx: -4, wy: 2.0, phase: 0.08, mix: 0.08, str: 0.64 },
  { x0: 0.30, y0: 0.80, dx:  20, dy: -34, r:  2.5, wx:  6, wy: 2.4, phase: 0.56, mix: 0.14, str: 0.66 },
  { x0: 0.44, y0: 0.60, dx: -15, dy: -27, r:  2.1, wx: -5, wy: 2.4, phase: 0.94, mix: 0.24, str: 0.64 },
  { x0: 0.53, y0: 0.74, dx:  18, dy: -32, r:  2.4, wx:  4, wy: 2.0, phase: 0.23, mix: 0.38, str: 0.68 },
  { x0: 0.64, y0: 0.64, dx: -16, dy: -30, r:  2.0, wx: -5, wy: 2.4, phase: 0.67, mix: 0.52, str: 0.64 },
  { x0: 0.74, y0: 0.82, dx:  15, dy: -35, r:  2.4, wx:  5, wy: 2.4, phase: 0.15, mix: 0.68, str: 0.66 },
  { x0: 0.84, y0: 0.62, dx: -14, dy: -28, r:  2.2, wx: -4, wy: 2.0, phase: 0.59, mix: 0.80, str: 0.66 },
  { x0: 0.95, y0: 0.72, dx: -18, dy: -30, r:  2.3, wx:  4, wy: 2.4, phase: 0.91, mix: 0.90, str: 0.64 }
];

const UNDERGLASS_SHIMMER_NODES = [
  { x: 0.08, y: 0.32, r:  7.2, phase: 0.06, mix: 0.04, str: 0.62, star: true  },
  { x: 0.19, y: 0.72, r:  5.8, phase: 0.44, mix: 0.08, str: 0.54, star: true  },
  { x: 0.31, y: 0.24, r:  7.8, phase: 0.78, mix: 0.12, str: 0.64, star: true  },
  { x: 0.45, y: 0.68, r:  6.4, phase: 0.21, mix: 0.22, str: 0.56, star: true  },
  { x: 0.58, y: 0.30, r:  7.4, phase: 0.57, mix: 0.34, str: 0.62, star: true  },
  { x: 0.73, y: 0.74, r:  8.0, phase: 0.89, mix: 0.58, str: 0.64, star: true  },
  { x: 0.87, y: 0.34, r:  8.4, phase: 0.33, mix: 0.78, str: 0.66, star: true  },
  { x: 0.94, y: 0.68, r:  6.0, phase: 0.68, mix: 0.88, str: 0.56, star: true  },
  { x: 0.04, y: 0.64, r:  2.9, phase: 0.28, mix: 0.05, str: 0.52, star: false },
  { x: 0.14, y: 0.48, r:  2.3, phase: 0.71, mix: 0.06, str: 0.56, star: false },
  { x: 0.25, y: 0.42, r:  3.5, phase: 0.14, mix: 0.10, str: 0.48, star: false },
  { x: 0.38, y: 0.50, r:  2.4, phase: 0.52, mix: 0.18, str: 0.56, star: false },
  { x: 0.51, y: 0.20, r:  3.0, phase: 0.86, mix: 0.26, str: 0.50, star: false },
  { x: 0.53, y: 0.82, r:  2.2, phase: 0.39, mix: 0.30, str: 0.54, star: false },
  { x: 0.66, y: 0.52, r:  3.7, phase: 0.11, mix: 0.46, str: 0.48, star: false },
  { x: 0.79, y: 0.22, r:  2.6, phase: 0.62, mix: 0.64, str: 0.56, star: false },
  { x: 0.82, y: 0.54, r:  3.2, phase: 0.95, mix: 0.72, str: 0.50, star: false },
  { x: 0.91, y: 0.18, r:  2.3, phase: 0.47, mix: 0.84, str: 0.54, star: false }
];

function generateLootboxBgGif(subtype, panelBgRgb, colors, anim) {
  const meta = getLootboxBgMeta(subtype);
  const W = meta.width;   // 320
  const H = meta.height;  // 80
  const total = W * H;
  const tau = Math.PI * 2;
  const frameCount = anim.bgFrames || 48;
  const delayCs = anim.bgDelayCs || 17;
  const bFactor = clamp((anim.bgIntensity || 100) / 100, 0.4, 1.5);

  const palette = buildUnderGlass2DPalette(panelBgRgb, colors, bFactor);
  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs,
    transparent: true,
    transparentIndex: 0
  });

  const goldBuf = new Float32Array(total);
  const accentBuf = new Float32Array(total);
  const pixels = new Uint8Array(total);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;

    // 1. Медленные плавающие жёлто-золотые и красно-акцентные отливы внутри стекла
    addFloatingUnderGlassWashes(goldBuf, accentBuf, W, H, theta);

    // 2. Индивидуальные заблюренные частицы выбранного режима
    if (subtype === 'bokeh') {
      for (let i = 0; i < BOKEH_FULL_PARTICLES.length; i++) {
        const p = BOKEH_FULL_PARTICLES[i];
        const wave = 0.5 - 0.5 * Math.cos(theta * 2 - p.phase * tau);
        const env = 0.26 + 0.74 * Math.pow(wave, 1.25);
        const cx = p.x * W + Math.sin(theta + p.phase * tau) * p.ox;
        const cy = p.y * H + Math.cos(theta + p.phase * tau) * p.oy;
        const rad = p.r * (0.90 + 0.10 * wave);
        splatUnderGlassParticle(goldBuf, accentBuf, W, H, cx, cy, rad, rad, p.str * env, p.mix, p.disc);
      }
    } else if (subtype === 'embers') {
      for (let i = 0; i < ORGANIC_EMBERS.length; i++) {
        const em = ORGANIC_EMBERS[i];
        const life = (phase + em.phase) % 1;
        const fade = Math.pow(Math.sin(life * Math.PI), 1.45);
        if (fade <= 0.03) continue;

        const curlX = Math.sin(life * tau + em.phase * 7.0) * em.wx + Math.cos(life * tau * 2) * (em.wx * 0.35);
        const curlY = Math.cos(life * tau + em.phase * 5.0) * em.wy;
        const cx = em.x0 * W + em.dx * life + curlX;
        const cy = em.y0 * H + em.dy * life + curlY;
        const rad = em.r * (0.72 + 0.34 * Math.sin(life * Math.PI));
        const flicker = 0.80 + 0.20 * Math.sin(theta * 2 + em.phase * tau);

        splatUnderGlassParticle(goldBuf, accentBuf, W, H, cx, cy, rad, rad * 1.08, em.str * fade * flicker, em.mix, false);
      }
    } else {
      const sweepX = -0.18 + phase * 1.36;
      if (sweepX > -0.26 && sweepX < 1.26) {
        splatUnderGlassParticle(goldBuf, accentBuf, W, H, sweepX * W, H * 0.50, W * 0.28, H * 0.85, 0.18, clamp01(sweepX * 0.75), false);
      }

      for (let i = 0; i < UNDERGLASS_SHIMMER_NODES.length; i++) {
        const nd = UNDERGLASS_SHIMMER_NODES[i];
        const distWave = Math.abs(nd.x - sweepX);
        const waveIgnite = Math.exp(-(distWave * distWave) / 0.032) * 0.62;
        const localBreath = 0.5 - 0.5 * Math.cos(theta * 2 - nd.phase * tau);
        const env = clamp01(0.14 + 0.42 * Math.pow(localBreath, 1.5) + waveIgnite);
        const cx = nd.x * W + Math.sin(theta + nd.phase * tau) * 1.6;
        const cy = nd.y * H + Math.cos(theta + nd.phase * tau) * 1.4;
        const rad = nd.r * (0.78 + 0.26 * env);

        if (nd.star) {
          splatUnderGlassStarGlint(goldBuf, accentBuf, W, H, cx, cy, rad, nd.str * env, nd.mix);
        } else {
          splatUnderGlassParticle(goldBuf, accentBuf, W, H, cx, cy, rad, rad, nd.str * env, nd.mix, false);
        }
      }
    }

    flushDualLightToPixels(goldBuf, accentBuf, W, H, pixels);
    encoder.addFrame(pixels, delayCs);
  }

  return encoder.finish();
}

/* =========================================================================
   1B. 7-БИТНЫЕ КРУПНЫЕ 3D GIF-ИКОНКИ (136×136 → 68×68px, 2×2 SSAA, < 95 КБ)
   ========================================================================= */

/**
 * Компактная 128-цветная студийная палитра (7-бит LZW сжимает в ~1.8 раза плотнее 8-битной без потери качества):
 *   - 0:        прозрачный
 *   - 1..40:    брендовый корпус и бархат (40 сл.)
 *   - 41..82:   контрастное 24K золото (42 сл.)
 *   - 83..100:  переходные золото-корпусные полутона для 2×2 SSAA (18 сл.)
 *   - 101..116: тёплая шампань-платина граней кристалла (16 сл.)
 *   - 117..122: сапфировый самоцвет (6 сл.)
 *   - 123..127: изумрудный самоцвет (5 сл.)
 */
function buildLootboxStudio7BitPalette(colors) {
  const palette = new Array(128);
  palette[0] = [0, 0, 0];

  const pureWhite = [255, 255, 255];
  const deepBody = lerpColor(colors.borderDarkRgb, [12, 7, 16], 0.46);
  const brightBody = lerpColor(colors.accentRgb, colors.shimmerRgb, 0.54);

  for (let i = 0; i < 40; i++) {
    const t = i / 39;
    let rgb;
    if (t <= 0.28) {
      rgb = lerpColor(deepBody, colors.borderDarkRgb, t / 0.28);
    } else if (t <= 0.64) {
      rgb = lerpColor(colors.borderDarkRgb, colors.accentRgb, (t - 0.28) / 0.36);
    } else if (t <= 0.88) {
      rgb = lerpColor(colors.accentRgb, brightBody, (t - 0.64) / 0.24);
    } else {
      rgb = lerpColor(brightBody, pureWhite, (t - 0.88) / 0.12);
    }
    palette[1 + i] = rgb;
  }

  const goldDeep = lerpColor(colors.highlightRgb, [34, 17, 4], 0.78);
  const goldRich = lerpColor(colors.highlightRgb, [242, 172, 38], 0.48);
  const goldLight = lerpColor(goldRich, [255, 240, 186], 0.64);
  for (let i = 0; i < 42; i++) {
    const t = i / 41;
    let rgb;
    if (t <= 0.34) {
      rgb = lerpColor(goldDeep, goldRich, t / 0.34);
    } else if (t <= 0.78) {
      rgb = lerpColor(goldRich, goldLight, (t - 0.34) / 0.44);
    } else {
      rgb = lerpColor(goldLight, pureWhite, (t - 0.78) / 0.22);
    }
    palette[41 + i] = rgb;
  }

  for (let i = 0; i < 18; i++) {
    const row = Math.floor(i / 3) / 5;
    const mix = (i % 3 + 1) / 4;
    const cBody = lerpColor(colors.borderDarkRgb, brightBody, row);
    const cGold = lerpColor(goldDeep, goldLight, row);
    palette[83 + i] = lerpColor(cBody, cGold, mix);
  }

  const warmShadow = lerpColor([76, 62, 86], colors.borderDarkRgb, 0.28);
  const warmChampagne = lerpColor([238, 226, 218], colors.shimmerRgb, 0.45);
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    palette[101 + i] = t < 0.46
      ? lerpColor(warmShadow, warmChampagne, t / 0.46)
      : lerpColor(warmChampagne, pureWhite, (t - 0.46) / 0.54);
  }

  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    palette[117 + i] = t < 0.5
      ? lerpColor([14, 74, 116], [38, 184, 238], t / 0.5)
      : lerpColor([38, 184, 238], [232, 252, 255], (t - 0.5) / 0.5);
  }

  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    palette[123 + i] = t < 0.5
      ? lerpColor([10, 66, 42], [28, 188, 114], t / 0.5)
      : lerpColor([28, 188, 114], [228, 255, 240], (t - 0.5) / 0.5);
  }

  return palette;
}

function createStudio7BitLut(palette) {
  // 5-битный LUT (32×32×32) естественно стабилизирует соседние пиксели для LZW-сжатия
  const lut = new Uint8Array(32768);
  const ready = new Uint8Array(32768);

  return (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (ready[key]) return lut[key];

    const cr = (r & 0xF8) | 4;
    const cg = (g & 0xF8) | 4;
    const cb = (b & 0xF8) | 4;
    let bestIdx = 1;
    let bestDist = 1e9;

    for (let i = 1; i < 128; i++) {
      const p = palette[i];
      const dr = cr - p[0];
      const dg = cg - p[1];
      const db = cb - p[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
        if (d === 0) break;
      }
    }

    lut[key] = bestIdx;
    ready[key] = 1;
    return bestIdx;
  };
}

function sampleRamp7Bit(palette, kind, t) {
  let startIdx = 1;
  let count = 40;
  if (kind === 'gold') { startIdx = 41; count = 42; }
  else if (kind === 'plat') { startIdx = 101; count = 16; }
  else if (kind === 'cyan') { startIdx = 117; count = 6; }
  else if (kind === 'emerald') { startIdx = 123; count = 5; }

  const pos = clamp01(t) * (count - 1);
  const i0 = Math.floor(pos);
  const i1 = Math.min(count - 1, i0 + 1);
  const frac = pos - i0;
  return frac <= 0.001 ? palette[startIdx + i0] : lerpColor(palette[startIdx + i0], palette[startIdx + i1], frac);
}

function fourPointStarField(dx, dy, rx, ry) {
  const ax = Math.abs(dx) / Math.max(0.001, rx);
  const ay = Math.abs(dy) / Math.max(0.001, ry);
  return 1 - (Math.pow(ax, 0.56) + Math.pow(ay, 0.56));
}

function splatCrispStudioSparkle(pixels, W, H, cx, cy, radius, power, palette, mapRgb) {
  if (power <= 0.10) return;
  const span = Math.ceil(radius + 1);

  for (let dy = -span; dy <= span; dy++) {
    const py = Math.round(cy) + dy;
    if (py < 0 || py >= H) continue;
    const fdy = py - cy;

    for (let dx = -span; dx <= span; dx++) {
      const px = Math.round(cx) + dx;
      if (px < 0 || px >= W) continue;
      const fdx = px - cx;

      const st = fourPointStarField(fdx, fdy, radius, radius * 1.08);
      if (st > 0.14) {
        const lum = clamp01(0.46 + ((st - 0.14) / 0.44) * 0.54 * power);
        const rgb = sampleRamp7Bit(palette, 'gold', lum);
        pixels[py * W + px] = mapRgb(rgb[0], rgb[1], rgb[2]);
      }
    }
  }
}

function intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, x0, x1, y0, y1, z0, z1) {
  const tx0 = (x0 - Ox) * invVx;
  const tx1 = (x1 - Ox) * invVx;
  const ty0 = (y0 - Oy) * invVy;
  const ty1 = (y1 - Oy) * invVy;
  const tz0 = (z0 - Oz) * invVz;
  const tz1 = (z1 - Oz) * invVz;

  const tEnter = Math.max(tx0, ty0, tz0);
  const tExit = Math.min(tx1, ty1, tz1);
  if (tEnter > tExit) return null;

  const face = (tExit === ty1) ? 0 : ((tExit === tz1) ? 1 : 2);
  return {
    t: tExit,
    px: Ox + tExit * Vx,
    py: Oy + tExit * Vy,
    pz: Oz + tExit * Vz,
    face
  };
}

function intersectHingedBarrelLid(Ox, Oy, Oz, Vx, Vy, Vz, halfX, radiusY, halfZ, hingeY, openAngle) {
  const ca = Math.cos(openAngle);
  const sa = Math.sin(openAngle);

  const dOy = Oy - hingeY;
  const dOz = Oz + halfZ;

  const Olx = Ox;
  const Oly = dOy * ca - dOz * sa;
  const Olz = -halfZ + dOy * sa + dOz * ca;

  const Vlx = Vx;
  const Vly = Vy * ca - Vz * sa;
  const Vlz = Vy * sa + Vz * ca;

  let tMin = -1e9;
  let tMax = 1e9;
  let exitKind = 0;

  if (Math.abs(Vlx) < 1e-6) {
    if (Math.abs(Olx) > halfX) return null;
  } else {
    const txA = (-halfX - Olx) / Vlx;
    const txB = (halfX - Olx) / Vlx;
    tMin = Math.min(txA, txB);
    tMax = Math.max(txA, txB);
    exitKind = 1;
  }

  if (Math.abs(Vly) < 1e-6) {
    if (Oly < 0) return null;
  } else {
    const ty0 = -Oly / Vly;
    if (Vly > 0) {
      if (ty0 > tMin) tMin = ty0;
    } else if (ty0 < tMax) {
      tMax = ty0;
      exitKind = 2;
    }
  }
  if (tMin > tMax) return null;

  const invRy2 = 1 / (radiusY * radiusY);
  const invRz2 = 1 / (halfZ * halfZ);
  const A = Vly * Vly * invRy2 + Vlz * Vlz * invRz2;
  const B = Oly * Vly * invRy2 + Olz * Vlz * invRz2;
  const C = Oly * Oly * invRy2 + Olz * Olz * invRz2 - 1.0;

  const disc = B * B - A * C;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const tcEnter = (-B - sqrtD) / A;
  const tcExit = (-B + sqrtD) / A;

  if (tcEnter > tMin) tMin = tcEnter;
  if (tcExit < tMax) {
    tMax = tcExit;
    exitKind = 0;
  }
  if (tMin > tMax) return null;

  const lx = Olx + tMax * Vlx;
  const ly = Oly + tMax * Vly;
  const lz = Olz + tMax * Vlz;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  if (exitKind === 1) {
    nx = lx >= 0 ? 1 : -1;
  } else if (exitKind === 2) {
    ny = -ca;
    nz = -sa;
  } else {
    const lny = ly * invRy2;
    const lnz = lz * invRz2;
    const invLen = 1 / Math.max(1e-5, Math.sqrt(lny * lny + lnz * lnz));
    const nly = lny * invLen;
    const nlz = lnz * invLen;
    ny = nly * ca + nlz * sa;
    nz = -nly * sa + nlz * ca;
  }

  return { t: tMax, lx, ly, lz, nx, ny, nz, exitKind };
}

function intersectOrthoSphere(Ox, Oy, Oz, Vx, Vy, Vz, cx, cy, cz, R) {
  const dx = Ox - cx;
  const dy = Oy - cy;
  const dz = Oz - cz;
  const b = dx * Vx + dy * Vy + dz * Vz;
  const c = dx * dx + dy * dy + dz * dz - R * R;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b + Math.sqrt(disc);
  return {
    t,
    nx: (Ox + t * Vx - cx) / R,
    ny: (Oy + t * Vy - cy) / R,
    nz: (Oz + t * Vz - cz) / R
  };
}

function evalSculptedGoldBow(u, vTop, breath, sheenShift, palette) {
  const tailL = Math.abs((u + 10.5) * 0.62 + (vTop + 3.4) * 0.78) <= 3.1 && u >= -22.0 && u <= -2.5 && vTop >= -11.5 && vTop <= 1.6;
  const tailR = Math.abs((u - 10.5) * 0.62 - (vTop + 3.4) * 0.78) <= 3.1 && u >= 2.5 && u <= 22.0 && vTop >= -11.5 && vTop <= 1.6;

  const kx = u / 6.7;
  const ky = (vTop - 3.6) / 5.9;
  const knotSq = kx * kx + ky * ky;
  if (knotSq <= 1.0) {
    const kz = Math.sqrt(Math.max(0.05, 1 - knotSq));
    const diff = clamp01(-kx * 0.36 + ky * 0.44 + kz * 0.80);
    const spec = Math.exp(-((kx + 0.32) * (kx + 0.32) + (ky - 0.34) * (ky - 0.34)) * 7.5) * 0.56;
    return sampleRamp7Bit(palette, 'gold', 0.24 + diff * 0.52 + spec + 0.08 * breath);
  }

  for (let side = -1; side <= 1; side += 2) {
    const dx = u - side * 15.0;
    const dy = vTop - 7.3;
    const ang = side * 0.36;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const rx = (dx * ca + dy * sa) / 12.9;
    const ry = (-dx * sa + dy * ca) / 7.9;
    const r = Math.sqrt(rx * rx + ry * ry);

    if (r <= 1.04) {
      if (r < 0.40) {
        return sampleRamp7Bit(palette, 'gold', 0.08 + (r / 0.40) * 0.16);
      }
      const tubeU = (r - 0.72) / 0.32;
      const tubeNz = Math.sqrt(Math.max(0.05, 1 - Math.min(1, tubeU * tubeU)));
      const upperLight = clamp01(0.50 + ry * 0.42 - side * rx * 0.18);
      const diag = (u - sheenShift) / 15.0;
      const satinSweep = Math.exp(-(diag * diag)) * 0.30;
      const spec = Math.pow(tubeNz, 3.2) * upperLight * 0.44;
      return sampleRamp7Bit(palette, 'gold', 0.18 + tubeNz * 0.34 + upperLight * 0.26 + spec + satinSweep);
    }
  }

  if (tailL || tailR) {
    return sampleRamp7Bit(palette, 'gold', (tailL ? 0.46 : 0.32) + 0.10 * breath);
  }
  return null;
}

function evalCoin3DRgb(px, py, cx, cy, R, rimDepth, lightTiltX, sheenShift, occluderCoin, palette) {
  const dx = px - cx;
  const ry = R * 0.88;
  const dy = py - cy;

  // Глубокая контактная тень от передней монеты на задних монетах для чёткого разделения 3D-слоёв
  let occShadow = 0;
  if (occluderCoin) {
    const odx = (px - occluderCoin.cx) / (occluderCoin.R + 6.5);
    const ody = (py - (occluderCoin.cy + 1.5)) / (occluderCoin.R * 0.88 + 6.5);
    const odSq = odx * odx + ody * ody;
    if (odSq < 1.0) {
      occShadow = (1 - odSq) * 0.44;
    }
  }

  const faceNormSq = (dx * dx) / (R * R) + (dy * dy) / (ry * ry);
  if (faceNormSq <= 1.0) {
    const rNorm = Math.sqrt(faceNormSq);
    const nx = dx / R;
    const ny = dy / ry;
    const diag = (nx * 0.72 + ny * 0.52) - sheenShift;
    const metalSweep = Math.exp(-(diag * diag) / 0.11) * 0.36;
    const baseTilt = clamp01(0.48 + nx * lightTiltX * 0.78 - ny * 0.38);

    if (rNorm >= 0.76) {
      if (rNorm < 0.81) {
        return sampleRamp7Bit(palette, 'gold', Math.max(0.04, 0.14 + baseTilt * 0.22 - occShadow));
      }
      const bevel = Math.sin(((rNorm - 0.81) / 0.19) * Math.PI);
      const topGlint = (ny < -0.52 && rNorm > 0.86) ? 0.22 : 0;
      return sampleRamp7Bit(palette, 'gold', clamp01(0.24 + baseTilt * 0.40 + bevel * 0.20 + metalSweep + topGlint - occShadow));
    }

    const starShadow = fourPointStarField(dx - 1.4, dy - 1.5, R * 0.48, ry * 0.48);
    const starVal = fourPointStarField(dx, dy, R * 0.48, ry * 0.48);
    if (starVal > 0.08) {
      const emboss = clamp01(0.36 + (-nx * 0.34 - ny * 0.44) + starVal * 0.56);
      return sampleRamp7Bit(palette, 'gold', clamp01(0.28 + emboss * 0.44 + metalSweep * 0.88 - occShadow));
    }
    if (starShadow > 0.10) {
      return sampleRamp7Bit(palette, 'gold', Math.max(0.04, 0.11 + baseTilt * 0.22 - occShadow));
    }

    const recessShadow = (ny < 0 && rNorm > 0.62) ? 0.14 : 0;
    return sampleRamp7Bit(palette, 'gold', clamp01(0.16 + baseTilt * 0.38 + metalSweep * 0.82 - recessShadow - occShadow));
  }

  if (Math.abs(dx) <= R && dy > 0) {
    const edgeBottomY = Math.sqrt(Math.max(0, 1 - (dx * dx) / (R * R))) * ry;
    if (dy >= edgeBottomY && dy <= edgeBottomY + rimDepth) {
      const reed = 0.5 + 0.5 * Math.cos(dx * 1.35);
      const cylShade = clamp01(0.46 + (dx / R) * lightTiltX);
      return sampleRamp7Bit(palette, 'gold', Math.max(0.03, 0.06 + cylShade * 0.28 + reed * 0.16 - occShadow));
    }
  }

  return null;
}

function generateLootboxIcon136x136Gif(colors, anim) {
  const W = 136;
  const H = 136;
  const tau = Math.PI * 2;
  const frameCount = anim.iconFrames || 38;
  const delayCs = anim.iconDelayCs || 6;
  const iconKind = anim.iconKind || 'lootbox';
  const ampScale = anim.motionScale || 1.0;

  const studioPalette = buildLootboxStudio7BitPalette(colors);
  const mapRgb = createStudio7BitLut(studioPalette);

  const encoder = new PureGifEncoder(W, H, studioPalette, {
    delayCs,
    transparent: true,
    transparentIndex: 0,
    colorDepth: 7
  });

  const pixels = new Uint8Array(W * H);
  const subOffsets = [-0.25, 0.25];
  const Lx = -0.34;
  const Ly = 0.64;
  const Lz = 0.69;

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const breath = 0.5 - 0.5 * cosT;
    pixels.fill(0);

    const floatY = -2.8 * ampScale * sinT;
    const sheenShift = -48 + phase * 96;

    let sampleSubpixelRgb;

    if (iconKind === 'lootbox') {
      // 1. Крупный пропорциональный 3D Подарок, отцентрированный строго по (68, 68)
      const yaw = 0.69 + 0.068 * ampScale * sinT;
      const pitch = 0.43;
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
      const Vx = cosP * sinY, Vy = sinP, Vz = cosP * cosY;
      const invVx = 1 / Vx, invVy = 1 / Vy, invVz = 1 / Vz;
      const Ex_x = cosY, Ex_z = -sinY;
      const Ey_x = -sinP * sinY, Ey_y = cosP, Ey_z = -sinP * cosY;

      const cx = 68.0;
      const cy = 69.5 + floatY;
      const lidLift = 2.4 * ampScale * Math.pow(breath, 1.35);
      const bHalf = 30.0;
      const bY0 = -28.0;
      const bY1 = 11.5;
      const lHalf = 33.4;
      const lY0 = 11.5 + lidLift;
      const lY1 = 24.0 + lidLift;
      const ribHalf = 6.5;
      const bowScreenY = cy - (lY1 * Ey_y);

      sampleSubpixelRgb = (sx, sy) => {
        const u = sx - cx;
        const v = -(sy - cy);

        const vBow = -(sy - bowScreenY);
        if (vBow >= -10.5 && vBow <= 18.0 && Math.abs(u) <= 30.0) {
          const bowRgb = evalSculptedGoldBow(u, vBow, breath, sheenShift, studioPalette);
          if (bowRgb && vBow > -2.8) return bowRgb;
        }

        const Ox = u * Ex_x + v * Ey_x;
        const Oy = v * Ey_y;
        const Oz = u * Ex_z + v * Ey_z;

        const hitLid = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -lHalf, lHalf, lY0, lY1, -lHalf, lHalf);
        const hitBase = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -bHalf, bHalf, bY0, bY1, -bHalf, bHalf);

        if (hitLid && hitLid.face === 0 && vBow >= -12.0 && vBow <= 2.2 && Math.abs(u) <= 22.5) {
          const bowTailRgb = evalSculptedGoldBow(u, vBow, breath, sheenShift, studioPalette);
          if (bowTailRgb) return bowTailRgb;
        }

        let hit = null;
        let isLid = false;
        if (hitLid && (!hitBase || hitLid.t >= hitBase.t)) {
          hit = hitLid;
          isLid = true;
        } else if (hitBase) {
          hit = hitBase;
        }

        if (!hit && lidLift > 0.4) {
          const hitGlow = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -bHalf + 1.5, bHalf - 1.5, bY1, lY0, -bHalf + 1.5, bHalf - 1.5);
          if (hitGlow) return sampleRamp7Bit(studioPalette, 'gold', 0.78 + 0.20 * breath);
        }

        if (!hit) return null;

        const halfRef = isLid ? lHalf : bHalf;
        const onRibbon = (hit.face === 0)
          ? (Math.abs(hit.px) <= ribHalf || Math.abs(hit.pz) <= ribHalf)
          : (hit.face === 1 ? Math.abs(hit.px) <= ribHalf : Math.abs(hit.pz) <= ribHalf);

        let faceLit;
        if (hit.face === 0) {
          const topGrad = clamp01(0.55 + (hit.pz - hit.px) / (halfRef * 4.2));
          const bowAO = Math.exp(-((hit.px * hit.px + hit.pz * hit.pz) / 260.0)) * 0.20;
          faceLit = 0.56 + topGrad * 0.24 - bowAO;
        } else if (hit.face === 1) {
          const hGrad = clamp01(0.5 + hit.px / (halfRef * 2.2));
          const vGrad = isLid ? 0.12 : clamp01((hit.py - bY0) / (bY1 - bY0)) * 0.14;
          faceLit = 0.44 + hGrad * 0.16 + vGrad;
        } else {
          const hGrad = clamp01(0.5 + hit.pz / (halfRef * 2.2));
          faceLit = 0.20 + hGrad * 0.14;
        }

        if (!isLid && hit.face !== 0) {
          const distUnderLid = lY0 - hit.py;
          if (distUnderLid >= 0 && distUnderLid < 8.5) {
            faceLit -= (1 - distUnderLid / 8.5) * 0.22;
          }
        }

        const edgeDistXZ = Math.min(Math.abs(halfRef - hit.px), Math.abs(halfRef - hit.pz));
        const frontRidge = (hit.px > halfRef - 2.8 && hit.pz > halfRef - 2.8) ? 0.16 : 0;
        const topRimBevel = (isLid && hit.face !== 0 && hit.py > lY1 - 2.0) ? 0.14 : (edgeDistXZ < 1.3 && hit.face === 0 ? 0.10 : 0);

        const diagSweep = ((u * 0.72 + v * 0.45) - sheenShift) / 22.0;
        const sheen = Math.exp(-(diagSweep * diagSweep)) * (onRibbon ? 0.32 : 0.14);

        if (onRibbon) {
          const ribEdge = hit.face === 0
            ? Math.min(Math.abs(Math.abs(hit.px) - ribHalf), Math.abs(Math.abs(hit.pz) - ribHalf))
            : (hit.face === 1 ? Math.abs(Math.abs(hit.px) - ribHalf) : Math.abs(Math.abs(hit.pz) - ribHalf));
          return sampleRamp7Bit(studioPalette, 'gold', clamp01(faceLit * 0.92 + 0.10 + (ribEdge < 1.1 ? 0.12 : 0) + frontRidge * 0.6 + sheen));
        }

        return sampleRamp7Bit(studioPalette, 'body', clamp01(faceLit + frontRidge + topRimBevel + sheen));
      };
    } else if (iconKind === 'chest') {
      // 2. Крупный 3D Сундук, отцентрированный строго по (68, 68)
      const yaw = 0.60 + 0.065 * ampScale * sinT;
      const pitch = 0.40;
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
      const Vx = cosP * sinY, Vy = sinP, Vz = cosP * cosY;
      const invVx = 1 / Vx, invVy = 1 / Vy, invVz = 1 / Vz;
      const Ex_x = cosY, Ex_z = -sinY;
      const Ey_x = -sinP * sinY, Ey_y = cosP, Ey_z = -sinP * cosY;

      const cx = 68.0;
      const cy = 67.5 + floatY;
      const halfX = 33.5;
      const halfZ = 22.5;
      const baseY0 = -28.0;
      const baseY1 = 4.0;
      const openAngle = 0.15 + 0.13 * ampScale * Math.pow(breath, 1.3);

      sampleSubpixelRgb = (sx, sy) => {
        const u = sx - cx;
        const v = -(sy - cy);
        const Ox = u * Ex_x + v * Ey_x;
        const Oy = v * Ey_y;
        const Oz = u * Ex_z + v * Ey_z;

        const hitLid = intersectHingedBarrelLid(Ox, Oy, Oz, Vx, Vy, Vz, halfX + 1.2, 20.2, halfZ + 1.0, baseY1, openAngle);
        const hitBase = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -halfX, halfX, baseY0, baseY1, -halfZ, halfZ);
        const hitLock = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -6.2, 6.2, baseY1 - 9.2, baseY1 + 2.8, halfZ - 0.5, halfZ + 2.5);

        let bestT = -1e9;
        let part = 0;
        if (hitLid && hitLid.t > bestT) { bestT = hitLid.t; part = 1; }
        if (hitLock && hitLock.t > bestT) { bestT = hitLock.t; part = 2; }
        if (hitBase && hitBase.t > bestT) { bestT = hitBase.t; part = 3; }
        if (part === 0) return null;

        const diagSweep = ((u * 0.72 + v * 0.44) - sheenShift) / 23.0;
        const sheen = Math.exp(-(diagSweep * diagSweep)) * 0.28;

        if (part === 2) {
          const kx = hitLock.px;
          const ky = hitLock.py - (baseY1 - 2.4);
          const isKeyhole = (kx * kx + ky * ky <= 3.6) || (Math.abs(kx) <= 1.3 && ky <= 0 && ky >= -4.6);
          if (isKeyhole) return sampleRamp7Bit(studioPalette, 'body', 0.05);
          const lockLit = hitLock.face === 2 ? 0.34 : 0.62 + clamp01(1 - Math.abs(kx) / 6.5) * 0.18;
          return sampleRamp7Bit(studioPalette, 'gold', clamp01(lockLit + sheen));
        }

        if (part === 1) {
          if (hitLid.exitKind === 2) {
            return sampleRamp7Bit(studioPalette, 'gold', 0.22 + 0.16 * breath);
          }

          const absLx = Math.abs(hitLid.lx);
          const isStrap = Math.abs(absLx - 16.8) <= 3.3
            || absLx >= (halfX + 1.2) - 3.5
            || hitLid.ly <= 2.8
            || (hitLid.exitKind === 1 && Math.sqrt((hitLid.ly / 20.2) * (hitLid.ly / 20.2) + (hitLid.lz / (halfZ + 1.0)) * (hitLid.lz / (halfZ + 1.0))) >= 0.84);

          const ndotl = clamp01(hitLid.nx * Lx + hitLid.ny * Ly + hitLid.nz * Lz);
          const hx = Lx + Vx, hy = Ly + Vy, hz = Lz + Vz;
          const hLen = Math.sqrt(hx * hx + hy * hy + hz * hz);
          const spec = Math.pow(clamp01((hitLid.nx * hx + hitLid.ny * hy + hitLid.nz * hz) / hLen), 7.0) * 0.36;

          if (isStrap) {
            return sampleRamp7Bit(studioPalette, 'gold', clamp01(0.20 + ndotl * 0.56 + spec + sheen));
          }
          const lidPlank = Math.abs(Math.sin(hitLid.lz * 0.42)) < 0.09 ? 0.08 : 0;
          return sampleRamp7Bit(studioPalette, 'body', clamp01(0.16 + ndotl * 0.62 + spec * 0.5 - lidPlank + sheen * 0.5));
        }

        if (hitBase.face === 0) {
          const inCavity = Math.abs(hitBase.px) <= halfX - 3.4 && Math.abs(hitBase.pz) <= halfZ - 3.2;
          if (inCavity) {
            const coinBump = 0.5 + 0.5 * Math.sin(hitBase.px * 0.65) * Math.cos(hitBase.pz * 0.72);
            return sampleRamp7Bit(studioPalette, 'gold', clamp01(0.56 + coinBump * 0.36 + 0.10 * breath));
          }
          return sampleRamp7Bit(studioPalette, 'gold', 0.48 + sheen);
        }

        const absBx = Math.abs(hitBase.px);
        const absBz = Math.abs(hitBase.pz);
        const isBaseGold = (hitBase.face === 1 && (Math.abs(absBx - 16.8) <= 3.2 || absBx >= halfX - 3.5))
          || (hitBase.face === 2 && absBz >= halfZ - 3.5)
          || hitBase.py <= baseY0 + 3.4
          || hitBase.py >= baseY1 - 2.4;

        const baseLit = hitBase.face === 1
          ? 0.44 + clamp01(0.5 + hitBase.px / (halfX * 2.3)) * 0.16
          : 0.22 + clamp01(0.5 + hitBase.pz / (halfZ * 2.3)) * 0.14;

        if (isBaseGold) {
          return sampleRamp7Bit(studioPalette, 'gold', clamp01(baseLit * 0.94 + 0.12 + sheen));
        }
        const groove = (Math.abs(hitBase.py - (baseY0 + 11.0)) < 0.8 || Math.abs(hitBase.py - (baseY0 + 20.5)) < 0.8) ? 0.10 : 0;
        return sampleRamp7Bit(studioPalette, 'body', clamp01(baseLit - groove + sheen * 0.5));
      };
    } else if (iconKind === 'crown') {
      // 3. Крупная 3D Корона (бархат утоплен низко внутри обруча, высокие золотые зубцы, центр 68×68)
      const yaw = 0.22 * ampScale * sinT;
      const pitch = 0.32;
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
      const Vx = cosP * sinY, Vy = sinP, Vz = cosP * cosY;
      const Ex_x = cosY, Ex_z = -sinY;
      const Ey_x = -sinP * sinY, Ey_y = cosP, Ey_z = -sinP * cosY;

      const cx = 68.0;
      const cy = 69.5 + floatY;
      const R = 30.5;
      const yBot = -23.5;

      const pearls = [];
      const cabochons = [];
      for (let k = 0; k < 5; k++) {
        const phi = (k * tau) / 5;
        const rTip = R + 5.6;
        pearls.push({
          x: rTip * Math.sin(phi),
          y: 26.8,
          z: rTip * Math.cos(phi),
          r: k === 0 ? 5.2 : 4.4
        });
      }
      const gemAngles = [0, tau / 5, -tau / 5];
      const gemKinds = ['body', 'emerald', 'cyan'];
      for (let g = 0; g < 3; g++) {
        const phi = gemAngles[g];
        cabochons.push({
          x: (R + 1.8) * Math.sin(phi),
          y: -13.5,
          z: (R + 1.8) * Math.cos(phi),
          r: g === 0 ? 5.8 : 4.6,
          kind: gemKinds[g]
        });
      }

      const evalCrownShellHeight = (phi) => {
        let local = ((phi % (tau / 5)) + (tau / 5)) % (tau / 5);
        if (local > Math.PI / 5) local = (tau / 5) - local;
        const d = local / (Math.PI / 5);
        return -4.2 + 28.5 * Math.pow(1 - d, 1.38);
      };

      sampleSubpixelRgb = (sx, sy) => {
        const u = sx - cx;
        const v = -(sy - cy);
        const Ox = u * Ex_x + v * Ey_x;
        const Oy = v * Ey_y;
        const Oz = u * Ex_z + v * Ey_z;

        let bestT = -1e9;
        let bestRgb = null;

        const diagSweep = ((u * 0.75 + v * 0.35) - sheenShift) / 21.0;
        const sheen = Math.exp(-(diagSweep * diagSweep)) * 0.32;

        for (let p = 0; p < 5; p++) {
          const pr = pearls[p];
          const hitP = intersectOrthoSphere(Ox, Oy, Oz, Vx, Vy, Vz, pr.x, pr.y, pr.z, pr.r);
          if (hitP && hitP.t > bestT) {
            bestT = hitP.t;
            const diff = clamp01(hitP.nx * Lx + hitP.ny * Ly + hitP.nz * Lz);
            const spec = Math.pow(clamp01(hitP.nz * 0.7 + hitP.ny * 0.6 - hitP.nx * 0.3), 8.0) * 0.64;
            bestRgb = sampleRamp7Bit(studioPalette, 'gold', 0.22 + diff * 0.52 + spec);
          }
        }

        for (let g = 0; g < 3; g++) {
          const cb = cabochons[g];
          const hitG = intersectOrthoSphere(Ox, Oy, Oz, Vx, Vy, Vz, cb.x, cb.y, cb.z, cb.r);
          if (hitG && hitG.t > bestT) {
            bestT = hitG.t;
            const diff = clamp01(hitG.nx * Lx + hitG.ny * Ly + hitG.nz * Lz);
            const spec = Math.pow(clamp01(hitG.nz * 0.7 + hitG.ny * 0.6 - hitG.nx * 0.3), 10.0) * 0.76;
            bestRgb = sampleRamp7Bit(studioPalette, cb.kind, clamp01(0.18 + diff * 0.56 + spec));
          }
        }

        const aC = Vx * Vx + Vz * Vz;
        const bC = Ox * Vx + Oz * Vz;
        const cC = Ox * Ox + Oz * Oz - R * R;
        const discC = bC * bC - aC * cC;
        if (discC >= 0 && aC > 1e-6) {
          const sq = Math.sqrt(discC);
          const roots = [(-bC + sq) / aC, (-bC - sq) / aC];
          for (let rIdx = 0; rIdx < 2; rIdx++) {
            let tHit = roots[rIdx];
            const yEst = Oy + tHit * Vy;
            const rFlare = R + 0.18 * Math.max(0, yEst + 4.2);
            const discF = bC * bC - aC * (Ox * Ox + Oz * Oz - rFlare * rFlare);
            if (discF < 0) continue;
            tHit = (-bC + (rIdx === 0 ? 1 : -1) * Math.sqrt(discF)) / aC;
            if (tHit <= bestT) continue;

            const px = Ox + tHit * Vx;
            const py = Oy + tHit * Vy;
            const pz = Oz + tHit * Vz;
            const phi = Math.atan2(px, pz);
            const yTop = evalCrownShellHeight(phi);

            if (py >= yBot && py <= yTop) {
              bestT = tHit;
              const isFront = rIdx === 0;
              const nx = (px / rFlare) * (isFront ? 1 : -1);
              const nz = (pz / rFlare) * (isFront ? 1 : -1);
              const facetBoost = (py > -4.0 && isFront) ? Math.sin(phi * 5) * 0.17 : 0;
              const ndotl = clamp01(nx * Lx + 0.25 * Ly + nz * Lz + facetBoost);
              const isRim = py <= yBot + 3.6 || (py >= -7.5 && py <= -4.0) || py >= yTop - 2.0;

              if (!isFront) {
                bestRgb = sampleRamp7Bit(studioPalette, 'gold', clamp01(0.12 + ndotl * 0.30));
              } else {
                const bead = isRim ? 0.08 * Math.cos(phi * 28) : 0;
                bestRgb = sampleRamp7Bit(studioPalette, 'gold', clamp01((isRim ? 0.26 : 0.18) + ndotl * 0.54 + bead + sheen));
              }
            }
          }
        }

        // Низкая бархатная подушка внутри обруча (не торчит выше впадин короны!)
        const vRx = 27.5, vRy = 11.5;
        const vCy = -11.5;
        const dVy = Oy - vCy;
        const Av = (Vx * Vx + Vz * Vz) / (vRx * vRx) + (Vy * Vy) / (vRy * vRy);
        const Bv = (Ox * Vx + Oz * Vz) / (vRx * vRx) + (dVy * Vy) / (vRy * vRy);
        const Cv = (Ox * Ox + Oz * Oz) / (vRx * vRx) + (dVy * dVy) / (vRy * vRy) - 1.0;
        const discV = Bv * Bv - Av * Cv;
        if (discV >= 0) {
          const tV = (-Bv + Math.sqrt(discV)) / Av;
          const pyV = Oy + tV * Vy;
          if (tV > bestT && pyV >= yBot + 1.5) {
            const pxV = Ox + tV * Vx;
            const pzV = Oz + tV * Vz;
            const vnx = pxV / vRx, vny = (pyV - vCy) / vRy, vnz = pzV / vRx;
            const vDiff = clamp01(vnx * Lx + vny * Ly + vnz * Lz);
            bestRgb = sampleRamp7Bit(studioPalette, 'body', clamp01(0.15 + vDiff * 0.52));
          }
        }

        return bestRgb;
      };
    } else if (iconKind === 'diamond') {
      // 4. Крупный 3D Бриллиант (25 плоскостей, рубиново-золотое преломление, центр 68×68)
      const yaw = 0.22 + 0.34 * ampScale * sinT;
      const pitch = 0.42;
      const roll = 0.05 * ampScale * cosT;
      const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
      const cosR = Math.cos(roll), sinR = Math.sin(roll);

      const Vx = sinR * sinP, Vy = sinP * cosR, Vz = cosP;
      const Ex_x = cosR, Ex_y = -sinR;
      const Ey_x = -sinP * sinR, Ey_y = cosP * cosR, Ey_z = -sinP;

      const cx = 68.0;
      const cy = 63.5 + floatY;

      const planes = [{ nx: 0, ny: 1, nz: 0, d: 21.0, kind: 0 }];
      const sCrown = Math.sin(0.68), cCrown = Math.cos(0.68);
      const sStar = Math.sin(0.84), cStar = Math.cos(0.84);
      const sPav = Math.sin(0.86), cPav = -Math.cos(0.86);

      for (let k = 0; k < 8; k++) {
        const a1 = (k * Math.PI) / 4 + yaw;
        const a2 = ((k + 0.5) * Math.PI) / 4 + yaw;
        planes.push({ nx: sCrown * Math.sin(a1), ny: cCrown, nz: sCrown * Math.cos(a1), d: 33.2, kind: 1 + (k & 1) });
        planes.push({ nx: sStar * Math.sin(a2),  ny: cStar,  nz: sStar * Math.cos(a2),  d: 35.5, kind: 3 });
        planes.push({ nx: sPav * Math.sin(a1),   ny: cPav,   nz: sPav * Math.cos(a1),   d: 28.6, kind: 4 + (k & 1) });
      }

      sampleSubpixelRgb = (sx, sy) => {
        const u = sx - cx;
        const v = -(sy - cy);
        const Ox = u * Ex_x + v * Ey_x;
        const Oy = u * Ex_y + v * Ey_y;
        const Oz = v * Ey_z;

        let tEnter = -1e9;
        let tExit = 1e9;
        let frontPlane = null;
        let secondExitDiff = 1e9;
        let backPlane = null;

        for (let i = 0; i < planes.length; i++) {
          const pl = planes[i];
          const vn = pl.nx * Vx + pl.ny * Vy + pl.nz * Vz;
          const dist = pl.d - (pl.nx * Ox + pl.ny * Oy + pl.nz * Oz);

          if (Math.abs(vn) < 1e-6) {
            if (dist < 0) return null;
            continue;
          }

          const t = dist / vn;
          if (vn > 0) {
            const diff = Math.abs(t - tExit);
            if (t < tExit) {
              secondExitDiff = tExit - t;
              tExit = t;
              frontPlane = pl;
            } else if (diff < secondExitDiff) {
              secondExitDiff = diff;
            }
          } else if (t > tEnter) {
            tEnter = t;
            backPlane = pl;
          }
          if (tEnter > tExit) return null;
        }

        if (!frontPlane) return null;

        const edgeHighlight = secondExitDiff < 1.15 ? (1 - secondExitDiff / 1.15) * 0.30 : 0;
        const fDot = clamp01(frontPlane.nx * Lx + frontPlane.ny * Ly + frontPlane.nz * Lz);
        const specFlash = Math.pow(fDot, 6.5) * 0.78;
        const bDot = backPlane
          ? clamp01(-backPlane.nx * Lx - backPlane.ny * 0.35 + backPlane.nz * 0.75)
          : 0.5;

        if (specFlash > 0.44 || edgeHighlight > 0.22) {
          return sampleRamp7Bit(studioPalette, 'plat', clamp01(0.56 + specFlash * 0.55 + edgeHighlight));
        }
        if (frontPlane.kind === 0) {
          const c1 = sampleRamp7Bit(studioPalette, 'plat', 0.42 + fDot * 0.38);
          const c2 = sampleRamp7Bit(studioPalette, 'gold', 0.35 + bDot * 0.45);
          return lerpColor(c1, c2, 0.36);
        }
        if (frontPlane.kind === 1 || frontPlane.kind === 4) {
          return sampleRamp7Bit(studioPalette, 'body', clamp01(0.24 + fDot * 0.44 + bDot * 0.34 + edgeHighlight));
        }
        if (frontPlane.kind === 2 || frontPlane.kind === 5) {
          return sampleRamp7Bit(studioPalette, 'gold', clamp01(0.26 + fDot * 0.46 + bDot * 0.30 + edgeHighlight));
        }
        return sampleRamp7Bit(studioPalette, 'plat', clamp01(0.28 + fDot * 0.52 + edgeHighlight));
      };
    } else {
      // 5. Крупный каскад 3D Монет с тенью окклюзии между слоями и центром строго в (68, 68)
      const bobBackL = -3.0 * ampScale * Math.sin(theta - 1.15);
      const bobBackR = -3.2 * ampScale * Math.sin(theta - 2.30);
      const bobFront = -3.8 * ampScale * sinT;

      const frontCoin = { cx: 68.0, cy: 76.2 + bobFront, R: 32.5, rim: 6.2, tilt: -0.38 - sinT * 0.18, sheen: -0.75 + phase * 1.5 };
      const coinDefs = [
        { ...frontCoin, occluder: null },
        { cx: 97.5, cy: 48.2 + bobBackR, R: 26.5, rim: 5.0, tilt: -0.30, sheen: -0.7 + ((phase + 0.66) % 1) * 1.4, occluder: frontCoin },
        { cx: 38.5, cy: 52.2 + bobBackL, R: 26.5, rim: 5.0, tilt: -0.45, sheen: -0.7 + ((phase + 0.33) % 1) * 1.4, occluder: frontCoin }
      ];

      sampleSubpixelRgb = (sx, sy) => {
        for (let c = 0; c < coinDefs.length; c++) {
          const cd = coinDefs[c];
          const rgb = evalCoin3DRgb(sx, sy, cd.cx, cd.cy, cd.R, cd.rim, cd.tilt, cd.sheen, cd.occluder, studioPalette);
          if (rgb) return rgb;
        }
        return null;
      };
    }

    for (let y = 4; y < H - 4; y++) {
      for (let x = 4; x < W - 4; x++) {
        let hits = 0;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;

        for (let syOff = 0; syOff < 2; syOff++) {
          const sy = y + subOffsets[syOff];
          for (let sxOff = 0; sxOff < 2; sxOff++) {
            const rgb = sampleSubpixelRgb(x + subOffsets[sxOff], sy);
            if (rgb) {
              hits++;
              rSum += rgb[0];
              gSum += rgb[1];
              bSum += rgb[2];
            }
          }
        }

        if (hits >= 2) {
          pixels[y * W + x] = mapRgb(
            Math.round(rSum / hits),
            Math.round(gSum / hits),
            Math.round(bSum / hits)
          );
        }
      }
    }

    const p1 = Math.pow(breath, 1.55);
    const p2 = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.38), 1.55);
    const p3 = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.71), 1.65);

    splatCrispStudioSparkle(pixels, W, H, 24.0, 17.0 + floatY * 0.35, 6.0 * (0.45 + 0.55 * p1), p1, studioPalette, mapRgb);
    splatCrispStudioSparkle(pixels, W, H, 13.0, 62.0 + floatY * 0.25, 4.8 * (0.45 + 0.55 * p2), p2, studioPalette, mapRgb);
    splatCrispStudioSparkle(pixels, W, H, 114.0, 24.0 + floatY * 0.35, 5.4 * (0.45 + 0.55 * p3), p3, studioPalette, mapRgb);

    encoder.addFrame(pixels, delayCs);
  }

  return encoder.finish();
}

/* =========================================================================
   2. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
   ========================================================================= */

function getSmartLootboxHighlightHex(resolved) {
  const accRgb = hexToRgb(resolved.accentColor);
  const hiRgb = hexToRgb(resolved.highlightColor);
  const dr = accRgb[0] - hiRgb[0];
  const dg = accRgb[1] - hiRgb[1];
  const db = accRgb[2] - hiRgb[2];
  const distSq = dr * dr + dg * dg + db * db;

  if (distSq < 4600) {
    const isAlreadyWarmGold = accRgb[0] > 170 && accRgb[1] > 140 && accRgb[2] < 130;
    if (isAlreadyWarmGold) {
      return rgbToHex(lerpColor(hiRgb, [255, 248, 220], 0.48));
    }
    return '#FFC857';
  }
  return String(resolved.highlightColor || '#FFC857').toUpperCase();
}

function sanitizeStepsArray(rawSteps) {
  const base = cloneDefaultSteps();
  if (!Array.isArray(rawSteps)) return base;
  return base.map((def, i) => {
    const src = rawSteps[i];
    if (!src || typeof src !== 'object') return def;
    return {
      num: sanitizeStr(src.num, 8, def.num) || def.num,
      title: sanitizeStr(src.title, 14, def.title) || def.title,
      sub: sanitizeStr(src.sub, 12, def.sub)
    };
  });
}

function saveLootboxState() {
  writeSectionState('lootbox', {
    schemaVer: 4,
    subtype: stateLootbox.subtype,
    iconKind: stateLootbox.iconKind,
    layoutMode: stateLootbox.layoutMode,
    motionMode: stateLootbox.motionMode,
    bgIntensity: stateLootbox.bgIntensity,
    wrapMode: stateLootbox.wrapMode,
    channelMode: stateLootbox.channelMode,
    presetKey: stateLootbox.presetKey,
    baseProjectKey: stateLootbox.baseProjectKey,
    previewTheme: stateLootbox.previewTheme,
    headlineText: stateLootbox.headlineText,
    subPrefixText: stateLootbox.subPrefixText,
    subAmountText: stateLootbox.subAmountText,
    subSuffixText: stateLootbox.subSuffixText,
    iconHref: stateLootbox.iconHref,
    kickerText: stateLootbox.kickerText,
    stepsCount: stateLootbox.stepsCount,
    focusMode: stateLootbox.focusMode,
    targetStep: stateLootbox.targetStep,
    steps: sanitizeStepsArray(stateLootbox.steps),
    footerText: stateLootbox.footerText,
    accentColor: stateLootbox.accentColor,
    shimmerColor: stateLootbox.shimmerColor,
    borderDarkColor: stateLootbox.borderDarkColor,
    cardBgColor: stateLootbox.cardBgColor,
    titleColor: stateLootbox.titleColor,
    highlightColor: stateLootbox.highlightColor,
    previewEmailBg: stateLootbox.previewEmailBg,
    bottomPadding: stateLootbox.bottomPadding,
    speedKey: stateLootbox.speedKey,
    cdnUrls: {
      icon: stateLootbox.cdnUrls.icon,
      bgBokeh: stateLootbox.cdnUrls.bgBokeh,
      bgEmbers: stateLootbox.cdnUrls.bgEmbers,
      bgPrism: stateLootbox.cdnUrls.bgPrism
    }
  });
}

function loadLootboxState() {
  const saved = readSectionState('lootbox', null);
  if (saved && typeof saved === 'object') {
    stateLootbox.subtype = sanitizeEnum(saved.subtype, VALID_SUBTYPES, 'bokeh');
    stateLootbox.iconKind = sanitizeEnum(saved.iconKind, VALID_ICONS, 'lootbox');
    stateLootbox.layoutMode = sanitizeEnum(saved.layoutMode, VALID_LAYOUTS, 'open');
    stateLootbox.motionMode = sanitizeEnum(saved.motionMode, VALID_MOTIONS, 'normal');
    stateLootbox.bgIntensity = sanitizeInt(saved.bgIntensity, 40, 150, 100);
    stateLootbox.wrapMode = sanitizeEnum(saved.wrapMode, VALID_WRAPS, 'table');
    stateLootbox.channelMode = sanitizeEnum(saved.channelMode, VALID_CHANNELS, 'email');
    stateLootbox.previewTheme = sanitizeEnum(saved.previewTheme, VALID_PREVIEW_THEMES, 'base');

    stateLootbox.headlineText = sanitizeStr(saved.headlineText, 80, stateLootbox.headlineText);
    stateLootbox.subPrefixText = sanitizeStr(saved.subPrefixText, 24, stateLootbox.subPrefixText);
    stateLootbox.subAmountText = sanitizeStr(saved.subAmountText, 16, stateLootbox.subAmountText);
    stateLootbox.subSuffixText = sanitizeStr(saved.subSuffixText, 64, stateLootbox.subSuffixText);
    stateLootbox.iconHref = sanitizeUrl(
      typeof saved.iconHref === 'string' ? saved.iconHref : stateLootbox.iconHref,
      240
    );
    stateLootbox.kickerText = sanitizeStr(saved.kickerText, 24, stateLootbox.kickerText);

    stateLootbox.stepsCount = sanitizeEnum(parseInt(saved.stepsCount, 10), VALID_STEP_COUNTS, 6);
    stateLootbox.focusMode = sanitizeEnum(saved.focusMode, VALID_FOCUS_MODES, 'final');
    stateLootbox.targetStep = sanitizeInt(saved.targetStep, 1, stateLootbox.stepsCount, stateLootbox.stepsCount);
    stateLootbox.steps = sanitizeStepsArray(saved.steps);
    stateLootbox.footerText = sanitizeStr(saved.footerText, 120, stateLootbox.footerText);

    stateLootbox.bottomPadding = sanitizeInt(saved.bottomPadding, 0, 48, 16);
    stateLootbox.speedKey = sanitizeEnum(saved.speedKey, VALID_SPEED_KEYS, 'calm');

    const rawCardBg = sanitizeHex(saved.cardBgColor, '#22242E');
    const rawEmailBg = sanitizeHex(saved.previewEmailBg, '#1A1A22');

    const inferredProject = PROJECT_PRESET_KEYS.includes(saved.baseProjectKey)
      ? saved.baseProjectKey
      : inferProjectKeyByBg(LOOTBOX_PRESETS, rawCardBg, rawEmailBg, 'n1bet');

    const activeKey = ALL_PRESET_KEYS.includes(saved.presetKey)
      ? saved.presetKey
      : inferredProject;

    stateLootbox.baseProjectKey = inferredProject;
    stateLootbox.presetKey = activeKey;

    const resolved = getResolvedLootboxTheme();
    const smartGoldHex = getSmartLootboxHighlightHex(resolved);

    stateLootbox.accentColor = sanitizeHex(saved.accentColor, resolved.accentColor);
    stateLootbox.shimmerColor = sanitizeHex(saved.shimmerColor, resolved.shimmerColor);
    stateLootbox.borderDarkColor = sanitizeHex(saved.borderDarkColor, resolved.borderDarkColor);
    stateLootbox.titleColor = sanitizeHex(saved.titleColor, resolved.titleColor);

    const savedHi = sanitizeHex(saved.highlightColor, smartGoldHex);
    const isOldSchema = !saved.schemaVer || saved.schemaVer < 2;
    stateLootbox.highlightColor = (isOldSchema && savedHi === resolved.highlightColor.toUpperCase())
      ? smartGoldHex
      : savedHi;

    stateLootbox.cardBgColor = resolved.cardBgColor;
    stateLootbox.previewEmailBg = rawEmailBg;

    if (saved.cdnUrls && typeof saved.cdnUrls === 'object') {
      stateLootbox.cdnUrls.icon = sanitizeUrl(saved.cdnUrls.icon);
      stateLootbox.cdnUrls.bgBokeh = sanitizeUrl(saved.cdnUrls.bgBokeh);
      stateLootbox.cdnUrls.bgEmbers = sanitizeUrl(saved.cdnUrls.bgEmbers);
      stateLootbox.cdnUrls.bgPrism = sanitizeUrl(saved.cdnUrls.bgPrism);
    }
  } else {
    const resolved = getResolvedLootboxTheme();
    stateLootbox.cardBgColor = resolved.cardBgColor;
    stateLootbox.previewEmailBg = resolved.previewEmailBg;
    stateLootbox.highlightColor = getSmartLootboxHighlightHex(resolved);
  }

  const activePreset = LOOTBOX_PRESETS[stateLootbox.presetKey] || LOOTBOX_PRESETS.n1bet;
  seedDefaultCdnUrls(stateLootbox.cdnUrls, activePreset);
}

/* =========================================================================
   3. ПАЛИТРА БЛОКА (BASE + DARK MODE) И СБОРКА ТАБЛИЧНОГО EMAIL / INBOX HTML
   ========================================================================= */

function buildSingleLootboxSurfacePalette(params) {
  const {
    hostBgHex,
    cardBgHex,
    rawSubHex,
    dividerHex,
    mutedHex,
    subtitleHex,
    titleHex,
    rawAccentHex,
    highlightHex,
    isCardMode,
    isLightSurface
  } = params;

  const anchorHex = isCardMode ? cardBgHex : hostBgHex;

  let panelBgHex;
  if (isLightSurface) {
    panelBgHex = deriveSolidTintHex(cardBgHex, '#FFFFFF', 0.30);
  } else if (isCardMode) {
    panelBgHex = deriveSolidTintHex(rawSubHex, '#0B0C11', 0.24);
  } else {
    const liftedGlass = deriveSolidTintHex(rawSubHex, '#262834', 0.38);
    panelBgHex = deriveSolidTintHex(liftedGlass, highlightHex, 0.02);
  }

  const panelBorderHex = isLightSurface
    ? deriveSolidTintHex(panelBgHex, '#1C1E26', 0.13)
    : deriveSolidTintHex(panelBgHex, '#FFFFFF', 0.10);

  const trackRecessHex = isLightSurface
    ? deriveSolidTintHex(panelBgHex, '#5E6478', 0.22)
    : deriveSolidTintHex(panelBgHex, '#9CA3BA', 0.20);

  const stepNumHex = isLightSurface
    ? deriveSolidTintHex(titleHex, subtitleHex, 0.18)
    : '#F1F2F7';

  const stepTextHex = isLightSurface
    ? deriveSolidTintHex(subtitleHex, '#1E202B', 0.38)
    : '#D5D8E4';

  const stepSubHex = isLightSurface
    ? deriveSolidTintHex(mutedHex, '#5A5F72', 0.26)
    : deriveSolidTintHex(mutedHex, panelBgHex, 0.24);

  const focusTitleHex = isLightSurface
    ? adaptAccentForLightBg(highlightHex)
    : deriveSolidTintHex(highlightHex, '#FFF4D4', 0.28);

  const focusSubHex = isLightSurface
    ? deriveSolidTintHex(focusTitleHex, mutedHex, 0.35)
    : deriveSolidTintHex(highlightHex, mutedHex, 0.34);

  const accentRgb = hexToRgb(rawAccentHex);
  const highlightRgb = hexToRgb(highlightHex);
  const panelRgb = hexToRgb(panelBgHex);

  const barStartRgb = isLightSurface
    ? lerpColor(highlightRgb, [145, 112, 54], 0.30)
    : lerpColor(panelRgb, highlightRgb, 0.68);
  const barGoldRgb = isLightSurface
    ? highlightRgb
    : lerpColor(highlightRgb, [255, 228, 160], 0.30);

  const targetNodeRingHex = isLightSurface
    ? deriveSolidTintHex(rawAccentHex, '#FFFFFF', 0.45)
    : deriveSolidTintHex(rawAccentHex, '#FFE4CC', 0.55);

  return {
    cardBgHex,
    panelBgHex,
    panelBorderHex,
    cardBorderHex: deriveSolidTintHex(cardBgHex, rawAccentHex, isLightSurface ? 0.34 : 0.30),
    titleHex,
    subtitleHex,
    mutedHex,
    kickerHex: deriveSolidTintHex(mutedHex, anchorHex, 0.06),
    stepNumHex,
    stepTextHex,
    stepSubHex,
    focusTitleHex,
    focusSubHex,
    accentHex: rawAccentHex,
    highlightHex,
    dividerHex,
    trackRecessHex,
    barStartRgb,
    barGoldRgb,
    accentRgb,
    targetNodeRingHex,
    goldNodeGlow: rgbaString(highlightRgb, isLightSurface ? 0.26 : 0.46),
    accentNodeGlow: rgbaString(accentRgb, isLightSurface ? 0.34 : 0.64),
    glowShadow: rgbaString(accentRgb, 0.18)
  };
}

function computeLootboxColorTokens() {
  const resolved = getResolvedLootboxTheme();
  const accentHex = stateLootbox.accentColor.toUpperCase();
  const highlightHex = stateLootbox.highlightColor.toUpperCase();
  const userTitleHex = stateLootbox.titleColor.toUpperCase();
  const isDefaultTitle = userTitleHex === resolved.titleColor.toUpperCase();
  const isCardMode = stateLootbox.layoutMode === 'card';
  const lockSurface = Boolean(resolved.lockDarkSurface);

  const baseCardBgHex = resolved.cardBgColor.toUpperCase();
  const baseHostBgHex = (resolved.previewEmailBg || baseCardBgHex).toUpperCase();

  const basePalette = buildSingleLootboxSurfacePalette({
    hostBgHex: baseHostBgHex,
    cardBgHex: baseCardBgHex,
    rawSubHex: (resolved.subBgColor || baseCardBgHex).toUpperCase(),
    dividerHex: (resolved.dividerColor || '#35363E').toUpperCase(),
    mutedHex: (resolved.mutedTextColor || '#9496A3').toUpperCase(),
    subtitleHex: (resolved.subtitleColor || '#AEB3C2').toUpperCase(),
    titleHex: userTitleHex,
    rawAccentHex: accentHex,
    highlightHex,
    isCardMode,
    isLightSurface: false
  });

  let nativeDark = null;
  if (resolved.nativeDarkOverride) {
    const nd = resolved.nativeDarkOverride;
    const ndCardBg = (nd.cardBgColor || baseCardBgHex).toUpperCase();
    nativeDark = buildSingleLootboxSurfacePalette({
      hostBgHex: ndCardBg,
      cardBgHex: ndCardBg,
      rawSubHex: (nd.subBgColor || ndCardBg).toUpperCase(),
      dividerHex: (nd.dividerColor || '#252C3D').toUpperCase(),
      mutedHex: (nd.mutedTextColor || basePalette.mutedHex).toUpperCase(),
      subtitleHex: (nd.subtitleColor || basePalette.subtitleHex).toUpperCase(),
      titleHex: isDefaultTitle ? (nd.mainTextColor || '#FFFFFF').toUpperCase() : userTitleHex,
      rawAccentHex: accentHex,
      highlightHex,
      isCardMode,
      isLightSurface: false
    });
    nativeDark.cardClass = nd.cardClass ? String(nd.cardClass).trim() : '';
  }

  const dt = resolved.darkTheme || {};
  const isLightInv = Boolean(dt.isLightInverted) && !lockSurface;
  const pvCardBgHex = (dt.cardBgColor || baseCardBgHex).toUpperCase();
  const pvEmailBgHex = (dt.emailBg || resolved.previewEmailBg).toUpperCase();
  const pvHighlightHex = isLightInv ? adaptAccentForLightBg(highlightHex) : highlightHex;
  const pvAccentHex = isLightInv ? adaptAccentForLightBg(accentHex) : accentHex;
  const pvTitleHex = isLightInv
    ? (isDefaultTitle ? (dt.mainTextColor || '#1C1D24').toUpperCase() : adaptAccentForLightBg(userTitleHex))
    : userTitleHex;

  const previewDarkPalette = buildSingleLootboxSurfacePalette({
    hostBgHex: pvEmailBgHex,
    cardBgHex: pvCardBgHex,
    rawSubHex: (dt.subBgColor || pvCardBgHex).toUpperCase(),
    dividerHex: (dt.dividerColor || '#CCCED8').toUpperCase(),
    mutedHex: (dt.mutedTextColor || basePalette.mutedHex).toUpperCase(),
    subtitleHex: (dt.subtitleColor || basePalette.subtitleHex).toUpperCase(),
    titleHex: pvTitleHex,
    rawAccentHex: pvAccentHex,
    highlightHex: pvHighlightHex,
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

function buildLootboxNativeDarkStyle(nativeDark, isCardMode) {
  if (!nativeDark) return '';
  const cardRule = isCardMode
    ? `\n    .gh-lb-surf { background-color: ${nativeDark.cardBgHex} !important; border-color: ${nativeDark.cardBorderHex} !important; }`
    : '';

  return `<style>
  @media (prefers-color-scheme: dark) {${cardRule}
    .gh-lb-panel { background-color: ${nativeDark.panelBgHex} !important; border-color: ${nativeDark.panelBorderHex} !important; }
    .gh-lb-title { color: ${nativeDark.titleHex} !important; }
    .gh-lb-copy { color: ${nativeDark.subtitleHex} !important; }
    .gh-lb-muted { color: ${nativeDark.mutedHex} !important; }
    .gh-lb-num { color: ${nativeDark.stepNumHex} !important; }
    .gh-lb-step { color: ${nativeDark.stepTextHex} !important; }
    .gh-lb-sub { color: ${nativeDark.stepSubHex} !important; }
    .gh-lb-recess { background-color: ${nativeDark.trackRecessHex} !important; }
  }
</style>`;
}

function evalLootboxBarRgbAt(t, pal) {
  const ct = clamp01(t);
  if (ct <= 0.50) {
    return lerpColor(pal.barStartRgb, pal.barGoldRgb, ct / 0.50);
  }
  return lerpColor(pal.barGoldRgb, pal.accentRgb, (ct - 0.50) / 0.50);
}

/**
 * Сплошная капсульная шкала без разрывов перед чекпоинтами:
 * - Внутренняя 3-ячеечная таблица с table-layout: fixed делит боковые крылья строго поровну без конфликта 50%+px+50%.
 * - Центральная ячейка под круглой точкой несёт сквозной фон полосы высотой barH, а сам узел имеет border-box
 *   и тёпло-золотой ободок в тон шкалы (без тёмной каймы).
 */
function buildLootboxTrackRowHtml(stepsCount, targetIdx, pal, lockSurface, hasNativeDark, isCompactInbox) {
  const colPct = (100 / stepsCount).toFixed(2);
  const barH = isCompactInbox ? 4 : 5;
  const denom = Math.max(1, targetIdx);
  const recessCss = surfaceBgStyle(pal.trackRecessHex, lockSurface);
  const recessClsAttr = hasNativeDark ? ' class="gh-lb-recess"' : '';

  const cellsHtml = [];

  for (let idx = 0; idx < stepsCount; idx++) {
    const isFirst = idx === 0;
    const isLast = idx === stepsCount - 1;
    const isTarget = idx === targetIdx;
    const isReached = idx < targetIdx;

    const cNodeRgb = evalLootboxBarRgbAt(idx <= targetIdx ? idx / denom : 1, pal);
    const cNodeHex = rgbToHex(cNodeRgb);

    let leftDivHtml;
    let cLeftBehind;
    if (isFirst) {
      cLeftBehind = pal.trackRecessHex;
      leftDivHtml = `<div${recessClsAttr} style="height: ${barH}px; margin-left: 6px; ${recessCss} border-radius: 999px 0 0 999px; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else if (idx <= targetIdx) {
      const t0 = (idx - 0.5) / denom;
      const t1 = idx / denom;
      const c0 = rgbToHex(evalLootboxBarRgbAt(t0, pal));
      const cMid = rgbToHex(evalLootboxBarRgbAt((t0 + t1) * 0.5, pal));
      cLeftBehind = cNodeHex;
      leftDivHtml = `<div style="height: ${barH}px; background-color: ${cMid}; background-image: linear-gradient(90deg, ${c0} 0%, ${cNodeHex} 100%); font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else {
      cLeftBehind = pal.trackRecessHex;
      leftDivHtml = `<div${recessClsAttr} style="height: ${barH}px; ${recessCss} font-size: 0; line-height: 0;">&nbsp;</div>`;
    }

    let rightDivHtml;
    let cRightBehind;
    if (isLast) {
      cRightBehind = pal.trackRecessHex;
      rightDivHtml = `<div${recessClsAttr} style="height: ${barH}px; margin-right: 6px; ${recessCss} border-radius: 0 999px 999px 0; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else if (idx < targetIdx) {
      const t0 = idx / denom;
      const t1 = (idx + 0.5) / denom;
      const c1 = rgbToHex(evalLootboxBarRgbAt(t1, pal));
      const cMid = rgbToHex(evalLootboxBarRgbAt((t0 + t1) * 0.5, pal));
      cRightBehind = cNodeHex;
      rightDivHtml = `<div style="height: ${barH}px; background-color: ${cMid}; background-image: linear-gradient(90deg, ${cNodeHex} 0%, ${c1} 100%); font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else {
      cRightBehind = pal.trackRecessHex;
      rightDivHtml = `<div${recessClsAttr} style="height: ${barH}px; ${recessCss} font-size: 0; line-height: 0;">&nbsp;</div>`;
    }

    const nodeW = isTarget ? (isCompactInbox ? 10 : 12) : (isCompactInbox ? 8 : 10);
    const nodeTrackThroughCss = `background-image: linear-gradient(90deg, ${cLeftBehind} 0%, ${cLeftBehind} 50%, ${cRightBehind} 50%, ${cRightBehind} 100%); background-size: 100% ${barH}px; background-repeat: no-repeat; background-position: center center;`;

    let nodeDivHtml;
    if (isTarget) {
      nodeDivHtml = `<div style="box-sizing: border-box; display: block; width: ${nodeW}px; min-width: ${nodeW}px; max-width: ${nodeW}px; height: ${nodeW}px; border-radius: 999px; ${surfaceBgStyle(pal.accentHex, lockSurface)} border: 2px solid ${pal.targetNodeRingHex}; box-shadow: 0 0 9px ${pal.accentNodeGlow}; margin: 0 auto; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else if (isReached) {
      const coreHex = rgbToHex(lerpColor(cNodeRgb, [255, 248, 220], 0.54));
      nodeDivHtml = `<div style="box-sizing: border-box; display: block; width: ${nodeW}px; min-width: ${nodeW}px; max-width: ${nodeW}px; height: ${nodeW}px; border-radius: 999px; ${surfaceBgStyle(coreHex, lockSurface)} border: 2px solid ${cNodeHex}; box-shadow: 0 0 7px ${pal.goldNodeGlow}; margin: 0 auto; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else {
      nodeDivHtml = `<div style="box-sizing: border-box; display: block; width: ${nodeW}px; min-width: ${nodeW}px; max-width: ${nodeW}px; height: ${nodeW}px; border-radius: 999px; ${surfaceBgStyle(pal.panelBgHex, lockSurface)} border: 2px solid ${pal.trackRecessHex}; margin: 0 auto; font-size: 0; line-height: 0;">&nbsp;</div>`;
    }

    cellsHtml.push(`<td width="${colPct}%" valign="middle" style="width: ${colPct}%; padding: 0; vertical-align: middle;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse;"><tr><td valign="middle" style="padding: 0; vertical-align: middle; font-size: 0; line-height: 0;">${leftDivHtml}</td><td width="${nodeW}" align="center" valign="middle" style="width: ${nodeW}px; padding: 0; vertical-align: middle; font-size: 0; line-height: 0; ${nodeTrackThroughCss}">${nodeDivHtml}</td><td valign="middle" style="padding: 0; vertical-align: middle; font-size: 0; line-height: 0;">${rightDivHtml}</td></tr></table></td>`);
  }

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: ${isCompactInbox ? '6px' : '8px'};">
            <tr>${cellsHtml.join('')}</tr>
          </table>`;
}

function buildLootboxEmailHtml(forPreview = false) {
  const tokens = computeLootboxColorTokens();
  const isCardMode = tokens.isCardMode;
  const usePreviewDark = forPreview && stateLootbox.previewTheme === 'dark';
  const pal = usePreviewDark ? tokens.previewDark : tokens.base;
  const lockSurface = forPreview ? false : tokens.lockSurface;
  const isCompactInbox = stateLootbox.channelMode === 'inbox';
  const isInboxExport = !forPreview && isCompactInbox;
  const hasNativeDark = !forPreview && !isInboxExport && Boolean(tokens.nativeDark);

  const bgMeta = getLootboxBgMeta(stateLootbox.subtype);
  const iconMeta = ICON_META[stateLootbox.iconKind] || ICON_META.lootbox;

  const iconGifUrl = forPreview
    ? (stateLootbox.assets.icon ? stateLootbox.assets.icon.dataUrl : '')
    : (stateLootbox.cdnUrls.icon.trim() || 'URL_GIF_LOOTBOX_ICON_136X136');

  const bgGifUrl = forPreview
    ? (stateLootbox.assets.bg ? stateLootbox.assets.bg.dataUrl : '')
    : ((stateLootbox.cdnUrls[bgMeta.cdnKey] || '').trim() || bgMeta.placeholder);

  const safeHeadline = escapeHtmlText(stateLootbox.headlineText.trim() || 'VIP Vault is overflowing with boxes!');
  const safeSubPrefix = escapeHtmlText(stateLootbox.subPrefixText.trim());
  const safeSubAmount = escapeHtmlText(stateLootbox.subAmountText.trim());
  const safeSubSuffix = escapeHtmlText(stateLootbox.subSuffixText.trim());
  const safeKicker = escapeHtmlText(stateLootbox.kickerText.trim() || 'Deposits');
  const safeFooter = escapeHtmlText(stateLootbox.footerText.trim());
  const rawHref = stateLootbox.iconHref.trim();
  const safeHref = escapeHtmlText(rawHref);

  const bottomPad = Math.max(0, parseInt(stateLootbox.bottomPadding, 10) || 0);
  const effectiveWrap = (forPreview || isInboxExport) ? 'table' : stateLootbox.wrapMode;

  const surfClassValue = (hasNativeDark && isCardMode)
    ? (tokens.nativeDark.cardClass ? `gh-lb-surf ${tokens.nativeDark.cardClass}` : 'gh-lb-surf')
    : '';
  const surfClsAttr = surfClassValue ? ` class="${surfClassValue}"` : '';
  const panelClsAttr = hasNativeDark ? ' class="gh-lb-panel"' : '';
  const titleClsAttr = hasNativeDark ? ' class="gh-lb-title"' : '';
  const copyClsAttr = hasNativeDark ? ' class="gh-lb-copy"' : '';
  const mutedClsAttr = hasNativeDark ? ' class="gh-lb-muted"' : '';
  const numClsAttr = hasNativeDark ? ' class="gh-lb-num"' : '';
  const stepClsAttr = hasNativeDark ? ' class="gh-lb-step"' : '';
  const subClsAttr = hasNativeDark ? ' class="gh-lb-sub"' : '';

  const iconPx = isCompactInbox ? 58 : 68;
  const iconGapPx = isCompactInbox ? 12 : 14;
  const iconLinkOpen = safeHref
    ? `<a href="${safeHref}"${forPreview ? ' onclick="return false;"' : ''} style="display: inline-block; text-decoration: none; border: 0;">`
    : '';
  const iconLinkClose = safeHref ? '</a>' : '';

  const amountHtml = safeSubAmount
    ? ` <strong${titleClsAttr} style="font-size: ${isCompactInbox ? '13.5px' : '14.5px'}; color: ${pal.titleHex}; font-weight: 700;">${safeSubAmount}</strong>`
    : '';
  const subLineHtml = `${safeSubPrefix}${amountHtml}${safeSubSuffix ? ` ${safeSubSuffix}` : ''}`;

  const stepsCount = sanitizeInt(stateLootbox.stepsCount, 4, 6, 6);
  const activeSteps = stateLootbox.steps.slice(0, stepsCount);
  const activeTargetIdx = stateLootbox.focusMode === 'final'
    ? (stepsCount - 1)
    : clamp(sanitizeInt(stateLootbox.targetStep, 1, stepsCount, stepsCount) - 1, 0, stepsCount - 1);
  const colPct = (100 / stepsCount).toFixed(2);

  const numCellsHtml = activeSteps.map((st, idx) => {
    const isFocus = idx === activeTargetIdx;
    const isUnreached = stateLootbox.focusMode === 'progress' && idx > activeTargetIdx;
    const color = isFocus ? pal.accentHex : (isUnreached ? pal.stepSubHex : pal.stepNumHex);
    const weight = isFocus ? '800' : '700';
    const clsAttr = isFocus ? '' : (isUnreached ? subClsAttr : numClsAttr);
    return `<td width="${colPct}%"${clsAttr} style="text-align: center; padding: 0 2px; font-size: ${isCompactInbox ? '12.5px' : '13.5px'}; font-weight: ${weight}; color: ${color};">${escapeHtmlText(st.num)}</td>`;
  }).join('');

  const labelCellsHtml = activeSteps.map((st, idx) => {
    const isFocus = idx === activeTargetIdx;
    const isUnreached = stateLootbox.focusMode === 'progress' && idx > activeTargetIdx;
    const titleColor = isFocus ? pal.focusTitleHex : (isUnreached ? pal.stepSubHex : pal.stepTextHex);
    const subColor = isFocus ? pal.focusSubHex : pal.stepSubHex;
    const titleWeight = isFocus ? '700' : '500';
    const titleSize = isCompactInbox ? '10.5px' : '11.5px';
    const subSize = isCompactInbox ? '9px' : '9.5px';
    const safeTitle = escapeHtmlText(st.title);
    const safeSub = escapeHtmlText(st.sub);
    const subDiv = safeSub
      ? `<div${isFocus ? '' : subClsAttr} style="font-size: ${subSize}; color: ${subColor}; margin-top: 1px;">${safeSub}</div>`
      : '';
    return `<td width="${colPct}%" style="text-align: center; vertical-align: top; padding: 0 2px; line-height: 1.2;"><div${isFocus ? '' : stepClsAttr} style="font-size: ${titleSize}; font-weight: ${titleWeight}; color: ${titleColor};">${safeTitle}</div>${subDiv}</td>`;
  }).join('');

  const trackRowHtml = buildLootboxTrackRowHtml(stepsCount, activeTargetIdx, pal, lockSurface, hasNativeDark, isCompactInbox);

  const showBgTile = !(forPreview && usePreviewDark && pal.isLightInverted);
  const bgImageRule = showBgTile
    ? ` background-image: url('${bgGifUrl}'); background-repeat: ${bgMeta.cssRepeat}; background-position: ${bgMeta.cssPos}; background-size: ${bgMeta.cssSize};`
    : (lockSurface ? ` background-image: linear-gradient(${pal.panelBgHex}, ${pal.panelBgHex});` : '');

  const panelStyle = `background-color: ${pal.panelBgHex};${bgImageRule} border: 1px solid ${pal.panelBorderHex}; border-radius: 12px; padding: ${isCompactInbox ? '10px 11px 11px 11px' : '12px 14px 13px 14px'}; margin-bottom: ${isCompactInbox ? '8px' : '10px'};`;

  const headerTable = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse; margin-bottom: ${isCompactInbox ? '9px' : '11px'};">
          <tr>
            <td width="${iconPx}" valign="middle" style="width: ${iconPx}px; box-sizing: content-box; padding: 0 ${iconGapPx}px 0 0; vertical-align: middle; font-size: 0; line-height: 0;">
              ${iconLinkOpen}<img src="${iconGifUrl}" alt="${iconMeta.alt}" width="${iconPx}" height="${iconPx}" style="display: block; width: ${iconPx}px; min-width: ${iconPx}px; max-width: ${iconPx}px; height: ${iconPx}px; border: 0;" />${iconLinkClose}
            </td>
            <td valign="middle" style="padding: 0; vertical-align: middle;">
              <div${titleClsAttr} style="font-size: ${isCompactInbox ? '15px' : '16.5px'}; font-weight: 700; color: ${pal.titleHex}; line-height: 1.25; margin-bottom: 4px;">${safeHeadline}</div>
              <div${copyClsAttr} style="font-size: ${isCompactInbox ? '13.5px' : '14.5px'}; color: ${pal.subtitleHex}; line-height: 1.38;">${subLineHtml}</div>
            </td>
          </tr>
        </table>`;

  const stepsPanel = `<div${panelClsAttr} style="${panelStyle}">
          <div${mutedClsAttr} style="font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.85px; color: ${pal.kickerHex}; margin-bottom: 7px;">${safeKicker}</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 6px;">
            <tr>${numCellsHtml}</tr>
          </table>
          ${trackRowHtml}
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse;">
            <tr>${labelCellsHtml}</tr>
          </table>
        </div>`;

  const footerHtml = safeFooter
    ? `\n        <div${mutedClsAttr} style="font-size: ${isCompactInbox ? '12px' : '13px'}; line-height: 1.4; color: ${pal.mutedHex};">${safeFooter}</div>`
    : '';

  const innerBody = `<div style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; color: ${pal.subtitleHex}; font-size: ${isCompactInbox ? '13.5px' : '14.5px'}; line-height: 1.45; text-align: left;">
${headerTable}
${stepsPanel}${footerHtml}
      </div>`;

  const spacerRow = (effectiveWrap === 'table' && bottomPad > 0)
    ? `\n  <tr>\n    <td height="${bottomPad}" style="height: ${bottomPad}px; font-size: 0; line-height: 0;">&nbsp;</td>\n  </tr>`
    : '';

  let coreTable = '';
  if (!isCardMode) {
    coreTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 520px; margin: 0 auto; border-collapse: collapse;">
  <tr>
    <td style="padding: 2px;">
${indentBlock(innerBody, 6)}
    </td>
  </tr>${spacerRow}
</table>`;
  } else {
    const cardBgCss = surfaceBgStyle(pal.cardBgHex, lockSurface);
    coreTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 520px; margin: 0 auto; border-collapse: separate !important; border-spacing: 0;">
  <tr>
    <td${surfClsAttr} bgcolor="${pal.cardBgHex}" style="padding: 14px 16px; ${cardBgCss} border: 1px solid ${pal.cardBorderHex}; border-radius: 16px; box-shadow: 0 0 22px ${pal.glowShadow};">
${indentBlock(innerBody, 6)}
    </td>
  </tr>${spacerRow}
</table>`;
  }

  if (forPreview) return coreTable;
  if (isInboxExport) return formatHtmlForInbox(coreTable);

  const subTitleMap = {
    bokeh: 'ЗОЛОТОЕ БОКЕ',
    embers: 'ИСКРЫ УДАЧИ',
    prism: 'ЛУЧИ ТРИУМФА'
  };
  const commentTitle = subTitleMap[stateLootbox.subtype] || 'ШКАЛА НАГРАД';
  const nativeDarkStyleBlock = buildLootboxNativeDarkStyle(tokens.nativeDark, isCardMode);
  const innerPayload = nativeDarkStyleBlock
    ? `${nativeDarkStyleBlock}\n${coreTable}`
    : coreTable;

  if (effectiveWrap === 'trtd') {
    return `<!-- ШКАЛА НАГРАД: ${commentTitle} (С <tr><td>) -->
<tr>
  <td align="center" style="padding: 0 5% ${bottomPad}px 5%;">
${indentBlock(innerPayload, 4)}
  </td>
</tr>`;
  }

  return `<!-- ШКАЛА НАГРАД: ${commentTitle} (БЕЗ <tr><td>) -->
${innerPayload}`;
}

/* =========================================================================
   4. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (СТРОГИЙ КОНТРОЛЬ < 100 КБ С СОХРАНЕНИЕМ СКОРОСТИ)
   ========================================================================= */

function rebuildLootboxGifsAndRender() {
  setRenderStatus('Генерация...');
  try {
    clearManagedBlobs('lootbox');
    const tokens = computeLootboxColorTokens();
    stateLootbox.cardBgColor = tokens.resolved.cardBgColor;

    const colors = {
      accentRgb: hexToRgb(stateLootbox.accentColor),
      shimmerRgb: hexToRgb(stateLootbox.shimmerColor),
      borderDarkRgb: hexToRgb(stateLootbox.borderDarkColor),
      highlightRgb: hexToRgb(stateLootbox.highlightColor)
    };

    const panelBgRgb = hexToRgb(tokens.base.panelBgHex);
    const profile = getSpeedProfile(stateLootbox.speedKey);

    const iconCycleCs = profile.iconFrames * profile.iconDelayCs;
    const bgCycleCs = profile.bgFrames * profile.bgDelayCs;

    const anim = {
      iconFrames: profile.iconFrames,
      iconDelayCs: profile.iconDelayCs,
      bgFrames: profile.bgFrames,
      bgDelayCs: profile.bgDelayCs,
      iconKind: stateLootbox.iconKind,
      motionScale: getMotionScale(stateLootbox.motionMode),
      bgIntensity: stateLootbox.bgIntensity
    };

    const iconMeta = ICON_META[stateLootbox.iconKind] || ICON_META.lootbox;
    const bgMeta = getLootboxBgMeta(stateLootbox.subtype);

    let iconBytes = generateLootboxIcon136x136Gif(colors, anim);
    while (iconBytes.byteLength > 96 * 1024 && anim.iconFrames > 18) {
      const ratio = Math.min(0.84, (90 * 1024) / iconBytes.byteLength);
      anim.iconFrames = Math.max(18, Math.floor(anim.iconFrames * ratio));
      anim.iconDelayCs = Math.max(5, Math.round(iconCycleCs / anim.iconFrames));
      iconBytes = generateLootboxIcon136x136Gif(colors, anim);
    }

    let bgBytes = generateLootboxBgGif(stateLootbox.subtype, panelBgRgb, colors, anim);
    while (bgBytes.byteLength > 96 * 1024 && anim.bgFrames > 18) {
      const ratio = Math.min(0.84, (90 * 1024) / bgBytes.byteLength);
      anim.bgFrames = Math.max(18, Math.floor(anim.bgFrames * ratio));
      // Сохраняем полную медленную длительность цикла 8.2с / 6.1с / 4.2с!
      anim.bgDelayCs = Math.max(10, Math.round(bgCycleCs / anim.bgFrames));
      bgBytes = generateLootboxBgGif(stateLootbox.subtype, panelBgRgb, colors, anim);
    }

    stateLootbox.assets.icon = createManagedGifAsset(
      iconBytes,
      iconMeta.filename,
      '136×136 → 68×68',
      'lootbox'
    );

    stateLootbox.assets.bg = createManagedGifAsset(
      bgBytes,
      bgMeta.filename,
      bgMeta.dimsLabel,
      'lootbox'
    );

    updateLootboxUiViews(true);
    saveLootboxState();
  } catch (err) {
    console.error('Ошибка генерации GIF шкалы наград:', err);
  } finally {
    setRenderStatus('Готово');
  }
}

const debouncedRebuildLootboxGifs = debounce(() => {
  rebuildLootboxGifsAndRender();
}, 300);

function renderLootboxAssetCards() {
  const dlArea = document.getElementById('lbDownloadArea');
  const descEl = document.getElementById('lbAssetDesc');
  const iconAsset = stateLootbox.assets.icon;
  const bgAsset = stateLootbox.assets.bg;
  if (!dlArea || !iconAsset || !bgAsset) return;

  updateAssetSummary(descEl, [iconAsset, bgAsset]);
  const bgMeta = getLootboxBgMeta(stateLootbox.subtype);
  const iconMeta = ICON_META[stateLootbox.iconKind] || ICON_META.lootbox;
  const panelHex = computeLootboxColorTokens().base.panelBgHex;

  const iconBorderCls = iconAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
  const bgBorderCls = bgAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

  dlArea.innerHTML = `
    <div class="space-y-2.5">
      <div class="bg-[#090A0D] border ${iconBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex items-center gap-3 sm:w-64 shrink-0">
          <div class="w-11 h-11 rounded-lg checkerboard border border-[#242735] flex items-center justify-center shrink-0 overflow-hidden">
            <img src="${iconAsset.dataUrl}" alt="${escapeHtmlText(iconAsset.filename)}" class="w-9 h-9 object-contain" />
          </div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(iconAsset.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(iconAsset.dims)} • ${formatAssetSizeHtml(iconAsset)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-lb-cdn="icon" value="${escapeHtmlText(stateLootbox.cdnUrls.icon)}" placeholder="CDN URL 3D-иконки «${escapeHtmlText(iconMeta.title)}» (https://...gif)" class="lb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
        </div>
        <a href="${iconAsset.blobUrl}" download="${escapeHtmlText(iconAsset.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
          Скачать .gif
        </a>
      </div>

      <div class="bg-[#090A0D] border ${bgBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex items-center gap-3 sm:w-64 shrink-0">
          <div class="w-11 h-11 rounded-lg border border-[#242735] shrink-0 overflow-hidden" style="background-color: ${escapeHtmlText(panelHex)}; background-image: url('${bgAsset.dataUrl}'); background-size: 100% 100%; background-repeat: no-repeat; background-position: center center;"></div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(bgAsset.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(bgAsset.dims)} • ${formatAssetSizeHtml(bgAsset)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-lb-cdn="${escapeHtmlText(bgMeta.cdnKey)}" value="${escapeHtmlText(stateLootbox.cdnUrls[bgMeta.cdnKey] || '')}" placeholder="CDN URL подстеклянного фона (https://...gif)" class="lb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
        </div>
        <a href="${bgAsset.blobUrl}" download="${escapeHtmlText(bgAsset.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
          Скачать .gif
        </a>
      </div>
    </div>`;

  dlArea.querySelectorAll('.lb-cdn-input').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const key = e.target.getAttribute('data-lb-cdn');
      if (key && key in stateLootbox.cdnUrls) {
        stateLootbox.cdnUrls[key] = sanitizeUrl(e.target.value);
        updateLootboxCodeOutput();
        saveLootboxState();
      }
    });
  });
}

function updateLootboxCodeOutput() {
  const isInbox = stateLootbox.channelMode === 'inbox';
  const code = buildLootboxEmailHtml(false);
  const codeEl = document.getElementById('lbHtmlCodeOutput');
  if (codeEl) {
    codeEl.textContent = code;
    syncCodePreWrapping(codeEl, isInbox);
  }
  const wrapGroupEl = document.getElementById('lbWrapGroup');
  if (wrapGroupEl) {
    wrapGroupEl.classList.toggle('hidden', isInbox);
    wrapGroupEl.classList.toggle('inline-grid', !isInbox);
  }
  syncCopyUrlWarning(code, document.getElementById('lbUrlWarning'));
}

function updateLootboxUiViews(rebuildAssetCards = false) {
  const titleEl = document.getElementById('lootboxPageTitle');
  if (titleEl) {
    titleEl.textContent = (SUBTYPE_TITLES.lootbox && SUBTYPE_TITLES.lootbox[stateLootbox.subtype]) || 'Золотое боке';
  }

  const iconBadge = document.getElementById('lbIconBadge');
  if (iconBadge) {
    iconBadge.textContent = (ICON_META[stateLootbox.iconKind] || ICON_META.lootbox).title;
  }

  const durLabel = document.getElementById('lbDurationLabel');
  if (durLabel) {
    durLabel.textContent = getSpeedProfile(stateLootbox.speedKey).cycleSec;
  }

  const tokens = computeLootboxColorTokens();
  const isDarkPreview = stateLootbox.previewTheme === 'dark';
  const isLightInv = isDarkPreview && tokens.previewDark.isLightInverted;
  const effectiveOuterBg = isDarkPreview
    ? tokens.previewDark.emailBg
    : stateLootbox.previewEmailBg;
  const displaySurfaceBg = isDarkPreview
    ? tokens.previewDark.cardBgHex
    : stateLootbox.cardBgColor;

  const cardBgPickerEl = document.getElementById('lbCardBgPicker');
  const cardBgHexEl = document.getElementById('lbCardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const outerBgEl = document.getElementById('lbEmailOuterBg');
  if (outerBgEl) {
    outerBgEl.style.backgroundColor = effectiveOuterBg;
    syncPreviewOuterDemoText(outerBgEl, 'lbPreviewSlot', isLightInv);
  }
  highlightBgGroup('.lb-testbg-btn', 'data-lb-testbg', effectiveOuterBg);

  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }

  const slot = document.getElementById('lbPreviewSlot');
  if (slot && stateLootbox.assets.icon && stateLootbox.assets.bg) {
    slot.innerHTML = buildLootboxEmailHtml(true);
  }

  if (rebuildAssetCards) {
    renderLootboxAssetCards();
  }

  updateLootboxCodeOutput();
  saveLootboxState();
}

/* =========================================================================
   5. СИНХРОНИЗАЦИЯ КОНТРОЛОВ, ВЫПАДАЮЩЕГО МЕНЮ ПРЕСЕТОВ И СОБЫТИЙ
   ========================================================================= */

function applyLootboxPresetSelection(selectedKey) {
  if (!LOOTBOX_PRESETS[selectedKey]) return;
  debouncedRebuildLootboxGifs.cancel();

  stateLootbox.presetKey = selectedKey;
  if (PROJECT_PRESET_KEYS.includes(selectedKey)) {
    stateLootbox.baseProjectKey = selectedKey;
  }

  const resolved = getResolvedLootboxTheme();
  stateLootbox.accentColor = resolved.accentColor;
  stateLootbox.shimmerColor = resolved.shimmerColor;
  stateLootbox.borderDarkColor = resolved.borderDarkColor;
  stateLootbox.cardBgColor = resolved.cardBgColor;
  stateLootbox.titleColor = resolved.titleColor;
  stateLootbox.highlightColor = getSmartLootboxHighlightHex(resolved);
  stateLootbox.previewEmailBg = resolved.previewEmailBg;

  applyPresetCdnUrls(stateLootbox.cdnUrls, resolved.cdnUrls, LOOTBOX_PRESETS);

  syncLootboxControlsFromState();
  rebuildLootboxGifsAndRender();
}

function initLootboxPresetDropdown() {
  if (presetDropdownInstance) return;
  presetDropdownInstance = mountPresetDropdown({
    containerId: 'lbPresetMount',
    presetsMap: LOOTBOX_PRESETS,
    getState: () => {
      const resolved = getResolvedLootboxTheme();
      const expectedGold = getSmartLootboxHighlightHex(resolved);
      const surfaceHex = stateLootbox.previewTheme === 'dark'
        ? (resolved.darkTheme.cardBgColor || resolved.cardBgColor)
        : resolved.cardBgColor;
      return {
        presetKey: stateLootbox.presetKey,
        baseProjectKey: stateLootbox.baseProjectKey,
        isCustom: isLootboxPaletteCustom({ ...resolved, highlightColor: expectedGold }),
        accentHex: stateLootbox.accentColor,
        surfaceHex
      };
    },
    onSelect: (chosenKey) => {
      applyLootboxPresetSelection(chosenKey);
    }
  });
}

function renderStepsEditorRows() {
  const wrap = document.getElementById('lbStepsEditor');
  if (!wrap) return;

  const count = sanitizeInt(stateLootbox.stepsCount, 4, 6, 6);
  const colsCls = count === 4 ? 'grid-cols-2 sm:grid-cols-4' : (count === 5 ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-6');
  wrap.className = `grid ${colsCls} gap-2`;

  wrap.innerHTML = stateLootbox.steps.slice(0, count).map((st, idx) => `
    <div class="p-2 rounded-lg bg-[#090A0D] border border-[#1B1D26] space-y-1">
      <div class="flex items-center justify-between text-[10px] text-[#6C7082] mono">
        <span>Шаг ${idx + 1}</span>
        <input type="text" data-lb-step-field="num" data-lb-step-idx="${idx}" value="${escapeHtmlText(st.num)}" maxlength="8" class="lb-step-inp w-10 text-right bg-transparent text-white font-bold focus:outline-none" />
      </div>
      <input type="text" data-lb-step-field="title" data-lb-step-idx="${idx}" value="${escapeHtmlText(st.title)}" maxlength="14" placeholder="Название" class="lb-step-inp w-full text-[11px] font-semibold bg-transparent text-[#E4E4E7] focus:outline-none" />
      <input type="text" data-lb-step-field="sub" data-lb-step-idx="${idx}" value="${escapeHtmlText(st.sub)}" maxlength="12" placeholder="Подпись" class="lb-step-inp w-full text-[10px] bg-transparent text-[#8A8E9E] focus:outline-none" />
    </div>`).join('');

  wrap.querySelectorAll('.lb-step-inp').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const idx = sanitizeInt(e.target.getAttribute('data-lb-step-idx'), 0, 5, 0);
      const field = e.target.getAttribute('data-lb-step-field');
      const maxLen = field === 'num' ? 8 : (field === 'title' ? 14 : 12);
      if (stateLootbox.steps[idx] && field) {
        stateLootbox.steps[idx][field] = sanitizeStr(e.target.value, maxLen, '');
        updateLootboxUiViews(false);
      }
    });
  });
}

function syncLootboxControlsFromState() {
  const resolved = getResolvedLootboxTheme();
  stateLootbox.cardBgColor = resolved.cardBgColor;

  const colorPairs = [
    ['lbAccentPicker', 'lbAccentHex', 'accentColor'],
    ['lbShimmerPicker', 'lbShimmerHex', 'shimmerColor'],
    ['lbDarkPicker', 'lbDarkHex', 'borderDarkColor'],
    ['lbTitleColorPicker', 'lbTitleColorHex', 'titleColor'],
    ['lbHighlightPicker', 'lbHighlightHex', 'highlightColor']
  ];

  colorPairs.forEach(([pId, hId, key]) => {
    const pEl = document.getElementById(pId);
    const hEl = document.getElementById(hId);
    if (pEl) pEl.value = stateLootbox[key];
    if (hEl) hEl.value = stateLootbox[key];
  });

  const displaySurfaceBg = stateLootbox.previewTheme === 'dark'
    ? (resolved.darkTheme.cardBgColor || stateLootbox.cardBgColor)
    : stateLootbox.cardBgColor;
  const cardBgPickerEl = document.getElementById('lbCardBgPicker');
  const cardBgHexEl = document.getElementById('lbCardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const textInputs = [
    ['lbHeadlineInput', 'headlineText'],
    ['lbSubPrefixInput', 'subPrefixText'],
    ['lbSubAmountInput', 'subAmountText'],
    ['lbSubSuffixInput', 'subSuffixText'],
    ['lbIconHrefInput', 'iconHref'],
    ['lbKickerInput', 'kickerText'],
    ['lbFooterInput', 'footerText']
  ];

  textInputs.forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) el.value = stateLootbox[key];
  });

  const targetSel = document.getElementById('lbTargetStepSelect');
  if (targetSel) {
    stateLootbox.targetStep = clamp(stateLootbox.targetStep, 1, stateLootbox.stepsCount);
    targetSel.innerHTML = Array.from({ length: stateLootbox.stepsCount }, (_, i) => {
      const n = i + 1;
      const sel = n === stateLootbox.targetStep ? ' selected' : '';
      return `<option value="${n}"${sel}>Шаг ${n}</option>`;
    }).join('');
    targetSel.disabled = stateLootbox.focusMode === 'final';
  }

  renderStepsEditorRows();

  const bgIntRange = document.getElementById('lbBgIntensityRange');
  const bgIntLabel = document.getElementById('lbBgIntensityLabel');
  if (bgIntRange) bgIntRange.value = stateLootbox.bgIntensity;
  if (bgIntLabel) bgIntLabel.textContent = `${stateLootbox.bgIntensity}%`;

  const padRange = document.getElementById('lbBottomPadRange');
  const padNum = document.getElementById('lbBottomPadNum');
  if (padRange) padRange.value = stateLootbox.bottomPadding;
  if (padNum) padNum.value = stateLootbox.bottomPadding;

  const effectiveOuterBg = stateLootbox.previewTheme === 'dark'
    ? (resolved.darkTheme.emailBg || stateLootbox.previewEmailBg)
    : stateLootbox.previewEmailBg;
  const testBgCustom = document.getElementById('lbTestBgCustom');
  if (testBgCustom) testBgCustom.value = effectiveOuterBg;

  syncSegmentedGroup('.lb-icon-btn', 'data-lb-icon', stateLootbox.iconKind, 'lb-icon-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.lb-layout-btn', 'data-lb-layout', stateLootbox.layoutMode, 'lb-layout-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.lb-motion-btn', 'data-lb-motion', stateLootbox.motionMode, 'lb-motion-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.lb-steps-btn', 'data-lb-steps', stateLootbox.stepsCount, 'lb-steps-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.lb-focus-btn', 'data-lb-focus', stateLootbox.focusMode, 'lb-focus-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.lb-dur-btn', 'data-lb-speed', stateLootbox.speedKey, 'lb-dur-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.lb-wrap-btn', 'data-lb-wrap', stateLootbox.wrapMode, 'lb-wrap-btn px-3 py-1.5 rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.lb-channel-btn', 'data-lb-channel', stateLootbox.channelMode, 'lb-channel-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.lb-prevtheme-btn', 'data-lb-prevtheme', stateLootbox.previewTheme, 'lb-prevtheme-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');

  highlightBgGroup('.lb-testbg-btn', 'data-lb-testbg', effectiveOuterBg);
  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }
}

function bindLootboxEvents() {
  if (listenersBound) return;
  listenersBound = true;

  const onGifColorChange = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateLootboxUiViews(false);
    debouncedRebuildLootboxGifs();
  };

  const onHtmlOnlyColorChange = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateLootboxUiViews(false);
  };

  bindColorPair('lbAccentPicker', 'lbAccentHex', stateLootbox, 'accentColor', onGifColorChange);
  bindColorPair('lbShimmerPicker', 'lbShimmerHex', stateLootbox, 'shimmerColor', onGifColorChange);
  bindColorPair('lbDarkPicker', 'lbDarkHex', stateLootbox, 'borderDarkColor', onGifColorChange);
  bindColorPair('lbHighlightPicker', 'lbHighlightHex', stateLootbox, 'highlightColor', onGifColorChange);
  bindColorPair('lbTitleColorPicker', 'lbTitleColorHex', stateLootbox, 'titleColor', onHtmlOnlyColorChange);

  document.querySelectorAll('.lb-icon-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildLootboxGifs.cancel();
      stateLootbox.iconKind = sanitizeEnum(btn.getAttribute('data-lb-icon'), VALID_ICONS, 'lootbox');
      syncLootboxControlsFromState();
      rebuildLootboxGifsAndRender();
    });
  });

  document.querySelectorAll('.lb-layout-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildLootboxGifs.cancel();
      stateLootbox.layoutMode = sanitizeEnum(btn.getAttribute('data-lb-layout'), VALID_LAYOUTS, 'open');
      syncLootboxControlsFromState();
      rebuildLootboxGifsAndRender();
    });
  });

  document.querySelectorAll('.lb-motion-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildLootboxGifs.cancel();
      stateLootbox.motionMode = sanitizeEnum(btn.getAttribute('data-lb-motion'), VALID_MOTIONS, 'normal');
      syncLootboxControlsFromState();
      rebuildLootboxGifsAndRender();
    });
  });

  document.querySelectorAll('.lb-steps-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateLootbox.stepsCount = sanitizeEnum(parseInt(btn.getAttribute('data-lb-steps'), 10), VALID_STEP_COUNTS, 6);
      stateLootbox.targetStep = clamp(stateLootbox.targetStep, 1, stateLootbox.stepsCount);
      syncLootboxControlsFromState();
      updateLootboxUiViews(false);
    });
  });

  document.querySelectorAll('.lb-focus-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateLootbox.focusMode = sanitizeEnum(btn.getAttribute('data-lb-focus'), VALID_FOCUS_MODES, 'final');
      syncLootboxControlsFromState();
      updateLootboxUiViews(false);
    });
  });

  const targetSel = document.getElementById('lbTargetStepSelect');
  if (targetSel) {
    targetSel.addEventListener('change', (e) => {
      stateLootbox.targetStep = sanitizeInt(e.target.value, 1, stateLootbox.stepsCount, stateLootbox.stepsCount);
      updateLootboxUiViews(false);
    });
  }

  const bindText = (id, key, maxLen, isUrl = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', (e) => {
      stateLootbox[key] = isUrl ? sanitizeUrl(e.target.value, maxLen) : sanitizeStr(e.target.value, maxLen, '');
      updateLootboxUiViews(false);
    });
  };

  bindText('lbHeadlineInput', 'headlineText', 80, false);
  bindText('lbSubPrefixInput', 'subPrefixText', 24, false);
  bindText('lbSubAmountInput', 'subAmountText', 16, false);
  bindText('lbSubSuffixInput', 'subSuffixText', 64, false);
  bindText('lbIconHrefInput', 'iconHref', 240, true);
  bindText('lbKickerInput', 'kickerText', 24, false);
  bindText('lbFooterInput', 'footerText', 120, false);

  const bgIntRange = document.getElementById('lbBgIntensityRange');
  if (bgIntRange) {
    bgIntRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 40, 150, 100);
      stateLootbox.bgIntensity = val;
      const lbl = document.getElementById('lbBgIntensityLabel');
      if (lbl) lbl.textContent = `${val}%`;
      saveLootboxState();
      debouncedRebuildLootboxGifs();
    });
  }

  document.querySelectorAll('.lb-dur-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildLootboxGifs.cancel();
      stateLootbox.speedKey = sanitizeEnum(btn.getAttribute('data-lb-speed'), VALID_SPEED_KEYS, 'calm');
      syncLootboxControlsFromState();
      rebuildLootboxGifsAndRender();
    });
  });

  const padRange = document.getElementById('lbBottomPadRange');
  const padNum = document.getElementById('lbBottomPadNum');
  if (padRange && padNum) {
    padRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateLootbox.bottomPadding = val;
      padNum.value = val;
      updateLootboxUiViews(false);
    });
    padNum.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateLootbox.bottomPadding = val;
      padRange.value = val;
      updateLootboxUiViews(false);
    });
  }

  document.querySelectorAll('.lb-prevtheme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateLootbox.previewTheme = sanitizeEnum(btn.getAttribute('data-lb-prevtheme'), VALID_PREVIEW_THEMES, 'base');
      syncLootboxControlsFromState();
      updateLootboxUiViews(false);
    });
  });

  document.querySelectorAll('.lb-testbg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateLootbox.previewTheme = 'base';
      stateLootbox.previewEmailBg = sanitizeHex(btn.getAttribute('data-lb-testbg'), '#1A1A22');
      syncLootboxControlsFromState();
      updateLootboxUiViews(false);
    });
  });

  const testBgCustom = document.getElementById('lbTestBgCustom');
  if (testBgCustom) {
    testBgCustom.addEventListener('input', (e) => {
      stateLootbox.previewTheme = 'base';
      stateLootbox.previewEmailBg = sanitizeHex(e.target.value, '#1A1A22');
      syncLootboxControlsFromState();
      updateLootboxUiViews(false);
    });
  }

  document.querySelectorAll('.lb-wrap-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateLootbox.wrapMode = sanitizeEnum(btn.getAttribute('data-lb-wrap'), VALID_WRAPS, 'table');
      syncLootboxControlsFromState();
      updateLootboxCodeOutput();
      saveLootboxState();
    });
  });

  document.querySelectorAll('.lb-channel-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateLootbox.channelMode = sanitizeEnum(btn.getAttribute('data-lb-channel'), VALID_CHANNELS, 'email');
      syncLootboxControlsFromState();
      updateLootboxUiViews(false);
    });
  });

  const copyBtn = document.getElementById('lbCopyHtmlBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyTextToClipboard(
        buildLootboxEmailHtml(false),
        document.getElementById('lbCopyBtnText')
      );
    });
  }
}

/* =========================================================================
   6. ПУБЛИЧНЫЙ КОНТРАКТ МОДУЛЯ ВКЛАДКИ (lootboxTab)
   ========================================================================= */

export const lootboxTab = {
  id: 'lootbox',
  workspaceId: 'workspaceLootbox',

  getActiveSubtype() {
    return stateLootbox.subtype;
  },

  init() {
    loadLootboxState();
    initLootboxPresetDropdown();
    syncLootboxControlsFromState();
    bindLootboxEvents();
    rebuildLootboxGifsAndRender();
  },

  activate(sub) {
    debouncedRebuildLootboxGifs.cancel();
    const nextSub = sanitizeEnum(sub, VALID_SUBTYPES, 'bokeh');
    const missingAssets = !stateLootbox.assets.icon || !stateLootbox.assets.bg;
    const changed = stateLootbox.subtype !== nextSub || missingAssets;

    stateLootbox.subtype = nextSub;
    syncLootboxControlsFromState();

    if (changed) {
      rebuildLootboxGifsAndRender();
    } else {
      updateLootboxUiViews(true);
    }
    saveLootboxState();
  }
};
