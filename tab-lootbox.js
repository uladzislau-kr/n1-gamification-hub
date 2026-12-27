/**
 * tab-lootbox.js — Модуль «Шкала наград» (Gamification Hub — Email & Inbox)
 * Анимированный VIP-блок ступенчатых наград / лутбоксов за депозиты или миссии:
 *   - Шапка с иллюстративной 2.5D GIF-иконкой слева (Retina 2x 112×112 → 56×56px в Email / 48×48px в Inbox,
 *     20 FPS, 4×4 SSAA, чистая прозрачность без запечённого тёмного круга под светлую инверсию Gmail Dark Mode,
 *     мягкий радиальный glow + деликатные золотые микро-искры по референсу и минимальное парение без 3D-вращения)
 *   - Стеклянная панель ступеней (3, 4, 5 или 6 шагов: числа → непрерывная капсульная шкала со светящимися узлами → боксы)
 *     с чистым 20 FPS UI-градиентом 288×72 без дизеринга/шума/«шашечек», мягким боке и микро-искрами по референсу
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

const LOOTBOX_FRAME_DELAY_CS = 5; // Честные 20 FPS (50 мс/кадр) без рывков и слайд-шоу
const FILL_TAIL_AFTER_FINAL_NODE = true; // Заполнять шкалу и после последнего чекпоинта, когда он достигнут
const VALID_SUBTYPES = ['bokeh'];
const VALID_ICONS = ['lootbox', 'chest', 'crown', 'coins'];
const VALID_LAYOUTS = ['open', 'card'];
const VALID_MOTIONS = ['soft', 'normal', 'lively'];
const VALID_STEP_COUNTS = [3, 4, 5, 6];
const VALID_FOCUS_MODES = ['final', 'progress'];
const VALID_SPEED_KEYS = ['calm', 'mid', 'fast'];
const VALID_WRAPS = ['table', 'trtd'];
const VALID_CHANNELS = ['email', 'inbox'];
const VALID_PREVIEW_THEMES = ['base', 'dark'];

// Честные 20 FPS (delayCs = 5) на всех режимах скорости: плавное перетекание цветов и мягкое парение иконки
const SPEED_PROFILES = {
  calm: { iconFrames: 72, bgFrames: 96, cycleSec: '4.8с · 20 FPS', label: 'Спокойно' },
  mid:  { iconFrames: 56, bgFrames: 72, cycleSec: '3.6с · 20 FPS', label: 'Умеренно' },
  fast: { iconFrames: 40, bgFrames: 52, cycleSec: '2.6с · 20 FPS', label: 'Динамично' }
};

// Деликатная амплитуда вертикального парения иконки (в Retina-пикселях: ±1.2 / ±2.0 / ±3.0 -> ±0.6 / ±1.0 / ±1.5 CSS px)
const MOTION_PROFILES = {
  soft:   { floatPx: 1.2, glowSwing: 0.18, label: 'Мягко' },
  normal: { floatPx: 2.0, glowSwing: 0.28, label: 'Стандарт' },
  lively: { floatPx: 3.0, glowSwing: 0.38, label: 'Бодро' }
};

const ICON_META = {
  lootbox: { title: 'Подарок', filename: 'lootbox-icon-gift-112x112.gif',  alt: '🎁' },
  chest:   { title: 'Сундук',  filename: 'lootbox-icon-chest-112x112.gif', alt: '🧰' },
  crown:   { title: 'Корона',  filename: 'lootbox-icon-crown-112x112.gif', alt: '👑' },
  coins:   { title: 'Монеты',  filename: 'lootbox-icon-coins-112x112.gif', alt: '🪙' }
};

const BG_META = {
  width: 288,
  height: 72,
  dimsLabel: '288×72 (20 FPS UI)',
  filename: 'lootbox-bg-bokeh-288x72.gif',
  placeholder: 'URL_GIF_LOOTBOX_BG_BOKEH_288X72',
  cdnKey: 'bgBokeh',
  cssRepeat: 'no-repeat',
  cssPos: 'center center',
  cssSize: '100% 100%'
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
    bgBokeh: ''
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

function getMotionProfile(motionMode) {
  return MOTION_PROFILES[motionMode] || MOTION_PROFILES.normal;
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
   1A. ЧИСТЫЙ 20 FPS UI-ГРАДИЕНТ ПАНЕЛИ + МЯГКОЕ БОКЕ + МИКРО-ИСКРЫ (БЕЗ ШУМА)
   ========================================================================= */

const BG_HUE_LANES = 7;
const BG_BRIGHT_STEPS = 32; // 7 × 32 = 224 ультраплавных шага (~1 RGB ед.) + 31 слот для ярких микро-искр
const BG_GAMMA = 1.16;
const BG_INV_GAMMA = 1 / BG_GAMMA;

/**
 * Строит 256-цветную 8-битную UI-палитру без дизеринга:
 *   - 0:        прозрачный (чистый базовый тон карточки без свечения)
 *   - 1..224:   7 цветовых дорожек (золото -> янтарь -> акцент) × 32 гамма-шага (переход ~1–1.5 RGB без полос и шума)
 *   - 225..240: высококонтрастные золотисто-кремовые микро-искры переднего плана (как на референсе)
 *   - 241..255: высококонтрастные тёпло-акцентные микро-искры правой зоны шкалы
 */
function buildCleanGlassBgPalette(panelBgRgb, colors, intensityScale = 1.0) {
  const palette = new Array(256);
  for (let i = 0; i < 256; i++) palette[i] = [0, 0, 0];

  const bg = panelBgRgb || [34, 36, 46];
  const goldCore = lerpColor(colors.highlightRgb, [255, 232, 174], 0.30);
  const amberMid = lerpColor(goldCore, colors.accentRgb, 0.46);
  const accentWarm = lerpColor(colors.accentRgb, colors.highlightRgb, 0.14);

  const maxGoldAlpha = clamp(0.25 * intensityScale, 0.10, 0.38);
  const maxAccentAlpha = clamp(0.22 * intensityScale, 0.09, 0.34);

  for (let m = 0; m < BG_HUE_LANES; m++) {
    const mix = m / (BG_HUE_LANES - 1);
    const tint = mix <= 0.5
      ? lerpColor(goldCore, amberMid, mix / 0.5)
      : lerpColor(amberMid, accentWarm, (mix - 0.5) / 0.5);
    const maxCap = maxGoldAlpha * (1 - mix) + maxAccentAlpha * mix;

    for (let e = 0; e < BG_BRIGHT_STEPS; e++) {
      const level = Math.pow((e + 1) / BG_BRIGHT_STEPS, BG_GAMMA);
      palette[1 + m * BG_BRIGHT_STEPS + e] = lerpColor(bg, tint, level * maxCap);
    }
  }

  const goldBaseEnd = lerpColor(bg, goldCore, maxGoldAlpha);
  const goldSparkPeak = lerpColor(bg, [255, 244, 198], clamp(0.78 * intensityScale, 0.40, 0.93));
  for (let i = 0; i < 16; i++) {
    palette[225 + i] = lerpColor(goldBaseEnd, goldSparkPeak, (i + 1) / 16);
  }

  const accBaseEnd = lerpColor(bg, accentWarm, maxAccentAlpha);
  const accSparkTint = lerpColor(colors.shimmerRgb, [255, 232, 198], 0.46);
  const accSparkPeak = lerpColor(bg, accSparkTint, clamp(0.72 * intensityScale, 0.36, 0.88));
  for (let i = 0; i < 15; i++) {
    palette[241 + i] = lerpColor(accBaseEnd, accSparkPeak, (i + 1) / 15);
  }

  return palette;
}

/**
 * Плавное аналитическое перетекание фоновых цветовых вуалей (непрерывные гауссианы без изломов и рывков).
 */
function fillSmoothAmbientGlassFlow(goldBuf, accentBuf, W, H, theta) {
  const g1x = W * (0.21 + 0.065 * Math.sin(theta));
  const g1y = H * (0.34 + 0.16 * Math.cos(theta));
  const g2x = W * (0.52 - 0.060 * Math.cos(theta));
  const g2y = H * (0.74 - 0.14 * Math.sin(theta));

  const a1x = W * (0.85 + 0.055 * Math.cos(theta));
  const a1y = H * (0.58 + 0.16 * Math.sin(theta));
  const a2x = W * (0.68 - 0.050 * Math.sin(theta));
  const a2y = H * (0.26 + 0.13 * Math.cos(theta));

  const gAmp1 = 0.24 + 0.05 * Math.sin(theta + 0.5);
  const gAmp2 = 0.16 + 0.04 * Math.cos(theta - 0.7);
  const aAmp1 = 0.29 + 0.06 * Math.cos(theta);
  const aAmp2 = 0.14 + 0.04 * Math.sin(theta + 1.1);

  const invSigX1 = 1 / (W * 0.27);
  const invSigY1 = 1 / (H * 0.78);
  const invSigX2 = 1 / (W * 0.23);
  const invSigY2 = 1 / (H * 0.70);

  for (let y = 0; y < H; y++) {
    const row = y * W;
    const gy1 = (y - g1y) * invSigY1;
    const gy2 = (y - g2y) * invSigY2;
    const ay1 = (y - a1y) * invSigY1;
    const ay2 = (y - a2y) * invSigY2;

    const gy1Sq = gy1 * gy1;
    const gy2Sq = gy2 * gy2;
    const ay1Sq = ay1 * ay1;
    const ay2Sq = ay2 * ay2;

    for (let x = 0; x < W; x++) {
      const gx1 = (x - g1x) * invSigX1;
      const gx2 = (x - g2x) * invSigX2;
      const ax1 = (x - a1x) * invSigX1;
      const ax2 = (x - a2x) * invSigX2;

      const dG1 = gx1 * gx1 + gy1Sq;
      const dG2 = gx2 * gx2 + gy2Sq;
      const dA1 = ax1 * ax1 + ay1Sq;
      const dA2 = ax2 * ax2 + ay2Sq;

      goldBuf[row + x] = (dG1 < 4.5 ? Math.exp(-dG1) * gAmp1 : 0) + (dG2 < 4.5 ? Math.exp(-dG2) * gAmp2 : 0);
      accentBuf[row + x] = (dA1 < 4.5 ? Math.exp(-dA1) * aAmp1 : 0) + (dA2 < 4.5 ? Math.exp(-dA2) * aAmp2 : 0);
    }
  }
}

function splatGlassBokehOrb(goldBuf, accentBuf, W, H, cx, cy, radius, strength, accentMix) {
  if (strength <= 0.005 || radius <= 0.8) return;
  const x0 = Math.max(0, Math.floor(cx - radius - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + radius + 1));
  const y0 = Math.max(0, Math.floor(cy - radius - 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + radius + 1));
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
      const edgeU = clamp01((1 - r) / 0.42);
      const smoothDisc = edgeU * edgeU * (3 - 2 * edgeU) * (0.76 + 0.24 * r);
      goldBuf[row + px] += smoothDisc * gMul;
      accentBuf[row + px] += smoothDisc * aMul;
    }
  }
}

function splatGlassCrispMote(pinBuf, pinKindBuf, goldBuf, accentBuf, W, H, cx, cy, radius, strength, isWarmAccent, isStar) {
  if (strength <= 0.01 || radius <= 0.4) return;
  const haloR = radius * 2.1;
  const x0 = Math.max(0, Math.floor(cx - haloR - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + haloR + 1));
  const y0 = Math.max(0, Math.floor(cy - haloR - 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + haloR + 1));
  const mix = isWarmAccent ? 0.76 : 0.06;

  for (let py = y0; py <= y1; py++) {
    const dy = py - cy;
    const row = py * W;

    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= haloR) continue;

      // Мягкий подсвечивающий ореол вокруг микро-частицы
      const hU = 1 - dist / haloR;
      const haloVal = hU * hU * strength * 0.26;
      goldBuf[row + px] += haloVal * (1 - mix);
      accentBuf[row + px] += haloVal * mix;

      // Чёткое ювелирное ядро точки или микро-звёздочки (как в референсе DEPOSITS)
      let core = 0;
      if (isStar) {
        const ax = Math.abs(dx) / (radius * 1.35);
        const ay = Math.abs(dy) / (radius * 1.35);
        const st = 1 - (Math.pow(ax, 0.58) + Math.pow(ay, 0.58));
        if (st > 0) core = clamp01(st / 0.52) * strength;
      } else if (dist < radius) {
        const cU = 1 - dist / radius;
        core = cU * (1.25 - 0.25 * cU) * strength;
      }

      if (core > pinBuf[row + px]) {
        pinBuf[row + px] = core;
        pinKindBuf[row + px] = isWarmAccent ? 1 : 0;
      }
    }
  }
}

function flushSmoothGlassToPixels(goldBuf, accentBuf, pinBuf, pinKindBuf, W, H, pixels) {
  const total = W * H;
  for (let i = 0; i < total; i++) {
    const g = goldBuf[i];
    const a = accentBuf[i];
    const p = pinBuf[i];
    const sum = g + a;

    if (sum <= 0.007 && p <= 0.02) {
      pixels[i] = 0;
      continue;
    }

    if (p > 0.16) {
      const sparkT = clamp01((p - 0.16) / 0.84);
      if (pinKindBuf[i] === 1) {
        pixels[i] = 241 + Math.min(14, Math.round(sparkT * 14));
      } else {
        pixels[i] = 225 + Math.min(15, Math.round(sparkT * 15));
      }
      continue;
    }

    const energy = clamp01((1 - Math.exp(-1.28 * sum)) + p * 0.55);
    const eLinear = Math.pow(energy, BG_INV_GAMMA) * BG_BRIGHT_STEPS;
    if (eLinear < 0.45) {
      pixels[i] = 0;
      continue;
    }

    const mix = sum > 0.0001 ? clamp01(a / sum) : 0;
    const eIdx = clamp(Math.round(eLinear) - 1, 0, BG_BRIGHT_STEPS - 1);
    const mIdx = clamp(Math.round(mix * (BG_HUE_LANES - 1)), 0, BG_HUE_LANES - 1);
    pixels[i] = 1 + mIdx * BG_BRIGHT_STEPS + eIdx;
  }
}

// Мягкие расфокусированные диски боке второго плана (по композиции референса)
const PANEL_BOKEH_ORBS = [
  { x: 0.10, y: 0.72, r: 8.4, ox:  2.6, oy: -1.8, phase: 0.04, mix: 0.06, str: 0.34 },
  { x: 0.21, y: 0.34, r: 6.2, ox: -2.2, oy:  1.6, phase: 0.38, mix: 0.08, str: 0.38 },
  { x: 0.33, y: 0.58, r: 9.2, ox:  2.4, oy:  1.8, phase: 0.71, mix: 0.12, str: 0.30 },
  { x: 0.46, y: 0.26, r: 5.8, ox: -2.0, oy: -1.6, phase: 0.17, mix: 0.18, str: 0.36 },
  { x: 0.57, y: 0.74, r: 8.6, ox:  2.5, oy: -1.8, phase: 0.53, mix: 0.30, str: 0.32 },
  { x: 0.67, y: 0.34, r: 6.6, ox: -2.2, oy:  1.8, phase: 0.86, mix: 0.48, str: 0.35 },
  { x: 0.77, y: 0.76, r: 7.4, ox:  2.2, oy: -1.6, phase: 0.29, mix: 0.66, str: 0.34 },
  { x: 0.88, y: 0.30, r: 8.8, ox: -2.4, oy:  1.8, phase: 0.64, mix: 0.82, str: 0.33 },
  { x: 0.95, y: 0.68, r: 5.6, ox: -1.8, oy: -1.5, phase: 0.92, mix: 0.88, str: 0.36 }
];

// Чёткие мелкие золотистые пылинки и микро-искорки переднего плана (как на референсе)
const PANEL_CRISP_MOTES = [
  { x: 0.05, y: 0.52, r: 1.4, ox:  1.1, oy: -0.9, phase: 0.12, warm: false, star: false, str: 0.68 },
  { x: 0.15, y: 0.22, r: 1.5, ox: -1.0, oy:  1.0, phase: 0.49, warm: false, star: false, str: 0.72 },
  { x: 0.26, y: 0.16, r: 1.4, ox:  1.0, oy:  0.9, phase: 0.81, warm: false, star: false, str: 0.66 },
  { x: 0.35, y: 0.28, r: 2.1, ox: -1.1, oy: -0.9, phase: 0.24, warm: false, star: true,  str: 0.82 },
  { x: 0.38, y: 0.80, r: 1.5, ox:  1.0, oy: -1.0, phase: 0.61, warm: false, star: false, str: 0.70 },
  { x: 0.44, y: 0.14, r: 1.3, ox: -0.9, oy:  0.9, phase: 0.93, warm: false, star: false, str: 0.64 },
  { x: 0.51, y: 0.44, r: 1.5, ox:  1.1, oy:  1.0, phase: 0.35, warm: false, star: false, str: 0.72 },
  { x: 0.61, y: 0.18, r: 1.6, ox: -1.0, oy: -0.9, phase: 0.72, warm: false, star: false, str: 0.74 },
  { x: 0.65, y: 0.64, r: 1.4, ox:  0.9, oy:  1.0, phase: 0.08, warm: true,  star: false, str: 0.68 },
  { x: 0.73, y: 0.52, r: 2.3, ox: -1.1, oy:  0.9, phase: 0.44, warm: false, star: true,  str: 0.86 },
  { x: 0.79, y: 0.22, r: 1.5, ox:  1.0, oy: -0.9, phase: 0.78, warm: true,  star: false, str: 0.72 },
  { x: 0.84, y: 0.78, r: 1.5, ox: -1.0, oy: -1.0, phase: 0.19, warm: true,  star: false, str: 0.70 },
  { x: 0.92, y: 0.18, r: 1.4, ox:  0.9, oy:  0.9, phase: 0.57, warm: true,  star: false, str: 0.68 },
  { x: 0.97, y: 0.44, r: 1.9, ox: -0.9, oy:  1.0, phase: 0.87, warm: true,  star: true,  str: 0.78 }
];

function generateLootboxBgGif(panelBgRgb, colors, anim, customDims = null) {
  const W = customDims ? customDims.w : BG_META.width;
  const H = customDims ? customDims.h : BG_META.height;
  const sizeScale = W / BG_META.width;
  const total = W * H;
  const tau = Math.PI * 2;
  const frameCount = anim.bgFrames || 96;
  const delayCs = anim.bgDelayCs || LOOTBOX_FRAME_DELAY_CS;
  const bFactor = clamp((anim.bgIntensity || 100) / 100, 0.4, 1.5);

  const palette = buildCleanGlassBgPalette(panelBgRgb, colors, bFactor);
  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs,
    transparent: true,
    transparentIndex: 0
  });

  const goldBuf = new Float32Array(total);
  const accentBuf = new Float32Array(total);
  const pinBuf = new Float32Array(total);
  const pinKindBuf = new Uint8Array(total);
  const pixels = new Uint8Array(total);

  for (let f = 0; f < frameCount; f++) {
    const theta = (f / frameCount) * tau;
    pinBuf.fill(0);

    // 1. Бесшовное перетекание градиентных вуалей на честных 20 FPS
    fillSmoothAmbientGlassFlow(goldBuf, accentBuf, W, H, theta);

    // 2. Мягкое расфокусированное боке второго плана (1 гармоника — без суетливого мерцания)
    for (let i = 0; i < PANEL_BOKEH_ORBS.length; i++) {
      const orb = PANEL_BOKEH_ORBS[i];
      const breath = 0.5 - 0.5 * Math.cos(theta - orb.phase * tau);
      const env = 0.34 + 0.66 * breath;
      const cx = orb.x * W + Math.sin(theta + orb.phase * tau) * orb.ox * sizeScale;
      const cy = orb.y * H + Math.cos(theta + orb.phase * tau) * orb.oy * sizeScale;
      const rad = orb.r * sizeScale * (0.92 + 0.08 * breath);
      splatGlassBokehOrb(goldBuf, accentBuf, W, H, cx, cy, rad, orb.str * env, orb.mix);
    }

    // 3. Чёткие мелкие золотые точки и микро-искры переднего плана (как на референсе)
    for (let i = 0; i < PANEL_CRISP_MOTES.length; i++) {
      const mt = PANEL_CRISP_MOTES[i];
      const wave = 0.5 - 0.5 * Math.cos(theta - mt.phase * tau);
      const env = 0.22 + 0.78 * Math.pow(wave, 1.35);
      const cx = mt.x * W + Math.sin(theta + mt.phase * tau) * mt.ox * sizeScale;
      const cy = mt.y * H + Math.cos(theta + mt.phase * tau) * mt.oy * sizeScale;
      const rad = mt.r * sizeScale * (0.85 + 0.15 * wave);
      splatGlassCrispMote(pinBuf, pinKindBuf, goldBuf, accentBuf, W, H, cx, cy, rad, mt.str * env, mt.warm, mt.star);
    }

    flushSmoothGlassToPixels(goldBuf, accentBuf, pinBuf, pinKindBuf, W, H, pixels);
    encoder.addFrame(pixels, delayCs);
  }

  return encoder.finish();
}
/* =========================================================================
   1B. ИЛЛЮСТРАТИВНАЯ 2.5D GIF-ИКОНКА (112×112 → 56×56px, ЧИСТАЯ ПРОЗРАЧНОСТЬ + ИСКРЫ)
   ========================================================================= */

/**
 * 256-цветная 8-битная студийная палитра для прозрачной 2.5D-иконки и микро-частиц
 * (БЕЗ запечённого тёмного круга фона пресета — чисто адаптируется при белой инверсии Dark Mode):
 *   - 0:        100% прозрачный фон (мягкий радиальный ореол рендерится настоящим alpha radial-gradient под GIF)
 *   - 1..80:    80 шагов иллюстративного 2.5D-корпуса (глубокая тень -> акцент -> коралловый блик)
 *   - 81..160:  80 шагов иллюстративного 24K золота (бронзовая складка -> тёплое золото -> яркий блик)
 *   - 161..208: 48 тёплых контурных полутонов (4×4 SSAA сглаживание краёв в золотистый rim-glow без тёмной каймы)
 *   - 209..232: 24 шага ярких золотисто-сливочных микро-искр и пылинок вокруг иконки
 *   - 233..255: акценты самоцветов для короны (сапфир и изумруд)
 */
function buildIcon256Palette(colors) {
  const palette = new Array(256);
  palette[0] = [0, 0, 0];

  const pureWhite = [255, 255, 255];

  // 1..80: Иллюстративный корпус (тёплый 2.5D градиент как на референсе)
  const deepBody = lerpColor(colors.borderDarkRgb, [24, 10, 18], 0.36);
  const warmAccent = lerpColor(colors.accentRgb, [255, 96, 68], 0.24);
  const coralHighlight = lerpColor(warmAccent, colors.shimmerRgb, 0.56);
  for (let i = 0; i < 80; i++) {
    const t = i / 79;
    let rgb;
    if (t <= 0.30) {
      rgb = lerpColor(deepBody, colors.borderDarkRgb, t / 0.30);
    } else if (t <= 0.66) {
      rgb = lerpColor(colors.borderDarkRgb, warmAccent, (t - 0.30) / 0.36);
    } else if (t <= 0.90) {
      rgb = lerpColor(warmAccent, coralHighlight, (t - 0.66) / 0.24);
    } else {
      rgb = lerpColor(coralHighlight, [255, 244, 236], (t - 0.90) / 0.10);
    }
    palette[1 + i] = rgb;
  }

  // 81..160: Иллюстративное 24K золото лент, банта и монет
  const goldDeep = lerpColor(colors.highlightRgb, [64, 32, 6], 0.70);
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

  // 161..208: Тёпло-золотые полутона сглаживания контура и стыков корпус<->золото (без тёмных пикселей фона!)
  const rimGlowGold = lerpColor(colors.highlightRgb, [255, 226, 148], 0.44);
  for (let i = 0; i < 18; i++) {
    const mix = (i + 1) / 19;
    const bodyRef = lerpColor(colors.borderDarkRgb, coralHighlight, (i % 6) / 5);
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
      lerpColor(colors.borderDarkRgb, coralHighlight, row),
      lerpColor(goldDeep, goldBright, row),
      mix
    );
  }

  // 209..232: Чистые яркие золотисто-кремовые микро-искры и пылинки вокруг иконки
  const sparkStart = lerpColor(colors.highlightRgb, [244, 168, 52], 0.42);
  const sparkMid = lerpColor(colors.highlightRgb, [255, 232, 162], 0.58);
  for (let i = 0; i < 24; i++) {
    const t = i / 23;
    palette[209 + i] = t < 0.55
      ? lerpColor(sparkStart, sparkMid, t / 0.55)
      : lerpColor(sparkMid, [255, 252, 238], (t - 0.55) / 0.45);
  }

  // 233..255: Изумрудные и сапфировые инкрустации короны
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

/**
 * 1. Иллюстративный 2.5D Подарок (по пропорциям и стилю референса: компактный корпус,
 *    тёплый дышащий отсвет ореола на гранях, золотые ленты и пышный 2.5D бант сверху).
 */
function eval25DGiftIconRgb(x, y, sheenPos, breath01, palette) {
  const diag = (x * 0.72 + y * 0.46 - sheenPos) / 20.0;
  const sheen = Math.exp(-(diag * diag)) * 0.19;
  const auraRimBoost = breath01 * 0.11;

  // A. Пышный иллюстративный золотой бант над центром крышки (0, -20.0)
  if (y >= -39.5 && y <= -8.0 && Math.abs(x) <= 28.0) {
    const dKnot = sdRoundedBox2D(x, y + 19.6, 5.4, 4.7, 2.5);
    if (dKnot <= 0) {
      const kx = x / 5.4;
      const ky = (y + 19.6) / 4.7;
      const dome = clamp01(0.58 - kx * 0.24 - ky * 0.36);
      const spec = Math.exp(-((kx + 0.28) * (kx + 0.28) + (ky + 0.34) * (ky + 0.34)) * 5.0) * 0.28;
      return sampleIconRamp(palette, 'gold', 0.35 + dome * 0.44 + spec + sheen * 0.5 + auraRimBoost * 0.6);
    }

    for (let side = -1; side <= 1; side += 2) {
      const lx = x - side * 12.2;
      const ly = y + 25.0;
      const ang = side * 0.36;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const rx = (lx * ca + ly * sa) / 11.6;
      const ry = (-lx * sa + ly * ca) / 6.9;
      const rLoop = Math.sqrt(rx * rx + ry * ry);

      if (rLoop <= 1.0) {
        if (rLoop < 0.44 && rx * side > -0.28) {
          return sampleIconRamp(palette, 'gold', 0.10 + (rLoop / 0.44) * 0.18);
        }
        const archLight = clamp01(0.54 - ry * 0.40 - side * rx * 0.14);
        const rimSpec = rLoop > 0.72 && ry < -0.15 ? 0.16 : 0;
        return sampleIconRamp(palette, 'gold', 0.26 + archLight * 0.48 + rimSpec + sheen * 0.8 + auraRimBoost * 0.7);
      }
    }

    for (let side = -1; side <= 1; side += 2) {
      const tx = (x - side * 6.8) * side;
      const ty = y + 14.0;
      const ca = Math.cos(0.54);
      const sa = Math.sin(0.54);
      const ux = tx * ca + ty * sa;
      const uy = -tx * sa + ty * ca;
      if (Math.abs(uy) <= 3.1 && ux >= -4.8 && ux <= 5.4) {
        const notch = ux > 3.2 && Math.abs(uy) < (ux - 3.2) * 1.15;
        if (!notch) {
          const tailLit = side < 0 ? 0.56 : 0.44;
          return sampleIconRamp(palette, 'gold', tailLit + (1 - Math.abs(uy) / 3.2) * 0.16 + sheen * 0.6);
        }
      }
    }
  }

  // B. Верхняя площадка-ромб крышки подарка
  const lw = 33.4;
  const lh = 15.2;
  const lidCenterY = -18.2;
  const isoU = x / lw + (y - lidCenterY) / lh;
  const isoV = -x / lw + (y - lidCenterY) / lh;
  const dLidTop = sdRoundedBox2D(isoU, isoV, 1.0, 1.0, 0.10);

  if (dLidTop <= 0) {
    const bowAO = Math.exp(-((x * x) / 145.0 + ((y + 18.8) * (y + 18.8)) / 62.0)) * 0.24;
    const onCrossRibbon = Math.abs(isoU) <= 0.24 || Math.abs(isoV) <= 0.24;
    const topTilt = clamp01(0.56 - x / (lw * 2.8) - (y - lidCenterY) / (lh * 3.0));
    const outerRim = dLidTop > -0.10 ? (0.08 + auraRimBoost * 0.6) : 0;

    if (onCrossRibbon) {
      return sampleIconRamp(palette, 'gold', clamp01(0.46 + topTilt * 0.34 - bowAO + sheen * 0.9 + auraRimBoost * 0.5));
    }
    return sampleIconRamp(palette, 'body', clamp01(0.52 + topTilt * 0.28 + outerRim - bowAO + sheen * 0.35 + auraRimBoost * 0.4));
  }

  const absX = Math.abs(x);
  const smoothAbsX = Math.max(0, Math.sqrt(x * x + 2.2) - 0.9);
  const lidSkirtH = 8.8;

  // C. Боковой бортик крышки
  if (absX <= lw) {
    const yFrontEdge = lidCenterY + (1 - smoothAbsX / lw) * lh;
    const outerRound = absX > lw - 1.8 ? (absX - (lw - 1.8)) * 0.85 : 0;
    const ySkirtTop = yFrontEdge - 0.5 + outerRound;
    const ySkirtBot = yFrontEdge + lidSkirtH - outerRound * 0.6;

    if (y >= ySkirtTop && y <= ySkirtBot) {
      const isLeft = x < 0;
      const onRibbon = Math.abs(absX - 16.5) <= 4.1;
      const ridgeBevel = absX < 1.5 ? (1 - absX / 1.5) * 0.12 : 0;
      const topLip = (y - ySkirtTop) < 1.3 ? 0.09 : 0;
      const sideEdgeGlow = absX > lw - 4.0 ? ((absX - (lw - 4.0)) / 4.0) * auraRimBoost : 0;

      if (onRibbon) {
        const baseGold = isLeft ? 0.58 : 0.38;
        return sampleIconRamp(palette, 'gold', clamp01(baseGold + topLip + sheen + auraRimBoost * 0.5));
      }
      const baseBody = isLeft ? 0.56 : 0.33;
      return sampleIconRamp(palette, 'body', clamp01(baseBody + ridgeBevel + topLip + sideEdgeGlow + sheen * 0.35));
    }
  }

  // D. Основной корпус коробки под крышкой
  const bw = 30.2;
  if (absX <= bw) {
    const yUnderLid = lidCenterY + (1 - smoothAbsX / lw) * lh + lidSkirtH - 0.3;
    const cornerCurve = absX > bw - 2.0 ? (absX - (bw - 2.0)) * 0.8 : 0;
    const yBodyBot = 20.6 + (1 - smoothAbsX / bw) * 13.6 - cornerCurve;

    if (y >= yUnderLid && y <= yBodyBot) {
      const isLeft = x < 0;
      const underDist = y - yUnderLid;
      const underLidShadow = underDist < 5.4 ? (1 - underDist / 5.4) * 0.22 : 0;
      const vGrad = clamp01(underDist / 28.0);
      const ridgeBevel = absX < 1.6 ? (1 - absX / 1.6) * 0.13 : 0;
      const onRibbon = Math.abs(absX - 15.1) <= 3.9;
      const warmBounce = (vGrad > 0.68 ? (vGrad - 0.68) * 0.32 : 0) * (0.45 + 0.55 * breath01);
      const sideRim = absX > bw - 4.2 ? ((absX - (bw - 4.2)) / 4.2) * auraRimBoost : 0;

      if (onRibbon) {
        const gBase = isLeft ? (0.56 - vGrad * 0.12) : (0.37 - vGrad * 0.10);
        return sampleIconRamp(palette, 'gold', clamp01(gBase - underLidShadow * 0.72 + warmBounce + sheen));
      }

      const bBase = isLeft ? (0.58 - vGrad * 0.15) : (0.32 - vGrad * 0.11);
      return sampleIconRamp(palette, 'body', clamp01(bBase + ridgeBevel - underLidShadow + warmBounce + sideRim + sheen * 0.3));
    }
  }

  return null;
}

/**
 * 2. Иллюстративный 2.5D Сундук (в едином плоском векторном стиле без вращения).
 */
function eval25DChestIconRgb(x, y, sheenPos, breath01, palette) {
  const diag = (x * 0.72 + y * 0.44 - sheenPos) / 22.0;
  const sheen = Math.exp(-(diag * diag)) * 0.20;
  const absX = Math.abs(x);
  const rimBoost = breath01 * 0.10;

  const dLock = sdRoundedBox2D(x, y - 2.5, 7.2, 8.6, 2.8);
  if (dLock <= 0) {
    const khCircle = x * x + (y - 1.2) * (y - 1.2) <= 3.2;
    const khSlot = absX <= 1.3 && y >= 1.2 && y <= 5.8;
    if (khCircle || khSlot) return sampleIconRamp(palette, 'body', 0.08);
    const lockDome = clamp01(0.62 - x / 18.0 - (y - 2.5) / 22.0);
    return sampleIconRamp(palette, 'gold', clamp01(0.34 + lockDome * 0.48 + sheen + rimBoost * 0.6));
  }

  const dLid = sdRoundedBox2D(x, y + 12.5, 33.5, 15.5, 11.5);
  if (dLid <= 0 && y <= 1.2) {
    const arch = clamp01((1.2 - y) / 26.0);
    const hTilt = clamp01(0.55 - x / 72.0);
    const isGoldBand = absX >= 27.5 || Math.abs(absX - 13.5) <= 3.2 || y >= -1.8 || dLid > -2.6;
    if (isGoldBand) {
      return sampleIconRamp(palette, 'gold', clamp01(0.32 + arch * 0.30 + hTilt * 0.22 + sheen + rimBoost * 0.6));
    }
    return sampleIconRamp(palette, 'body', clamp01(0.30 + Math.sin(arch * Math.PI) * 0.34 + hTilt * 0.18 + rimBoost * 0.4));
  }

  if (absX <= 31.5 && y > 0.8 && y < 3.4) {
    return sampleIconRamp(palette, 'gold', 0.72 + 0.26 * breath01);
  }

  const dBase = sdRoundedBox2D(x, y - 15.8, 32.5, 13.5, 4.5);
  if (dBase <= 0 && y >= 2.8) {
    const vProg = clamp01((y - 2.8) / 25.0);
    const hTilt = clamp01(0.56 - x / 70.0);
    const isGoldFrame = absX >= 26.8 || Math.abs(absX - 13.5) <= 3.1 || y >= 24.8 || y <= 5.4;
    if (isGoldFrame) {
      return sampleIconRamp(palette, 'gold', clamp01(0.30 + (1 - vProg) * 0.24 + hTilt * 0.24 + sheen + rimBoost * 0.6));
    }
    const plankGroove = Math.abs(y - 15.2) < 0.8 ? 0.12 : 0;
    return sampleIconRamp(palette, 'body', clamp01(0.30 + (1 - vProg) * 0.24 + hTilt * 0.20 - plankGroove + rimBoost * 0.4));
  }

  return null;
}

/**
 * 3. Иллюстративная 2.5D Корона (фронтальный UI-значок с мягким объёмом и самоцветами).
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
    const rSq = dx * dx + dy * dy;
    if (rSq <= 1.0) {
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
 * 4. Иллюстративные 2.5D Монеты (пара золотых VIP-монет со звездой без 3D-вращения).
 */
function evalSingle25DCoin(px, py, cx, cy, R, rimW, sheen, occluder, rimBoost, palette) {
  const dx = px - cx;
  const dy = (py - cy) / 0.92;
  const r = Math.sqrt(dx * dx + dy * dy);

  let shadow = 0;
  if (occluder) {
    const odx = px - occluder.cx;
    const ody = (py - (occluder.cy + 1.2)) / 0.92;
    const od = Math.sqrt(odx * odx + ody * ody) / (occluder.R + 4.8);
    if (od < 1.0) shadow = (1 - od) * 0.36;
  }

  const dRim = Math.sqrt((px - (cx + 2.2)) * (px - (cx + 2.2)) + ((py - (cy + 3.2)) / 0.92) * ((py - (cy + 3.2)) / 0.92));
  if (r > R && dRim <= R) {
    const reed = 0.5 + 0.5 * Math.cos((px - cx) * 1.2);
    return sampleIconRamp(palette, 'gold', clamp01(0.18 + reed * 0.14 - shadow + rimBoost * 0.5));
  }

  if (r > R) return null;

  const nx = dx / R;
  const ny = dy / R;
  const tilt = clamp01(0.56 - nx * 0.28 - ny * 0.34);

  if (r >= R - rimW) {
    const groove = r < R - rimW + 1.3 ? 0.16 : 0;
    return sampleIconRamp(palette, 'gold', clamp01(0.36 + tilt * 0.42 - groove + sheen + rimBoost * 0.6 - shadow));
  }

  const stR = (R - rimW) * 0.64;
  const st = 1 - (Math.pow(Math.abs(dx) / stR, 0.58) + Math.pow(Math.abs(dy) / stR, 0.58));
  if (st > 0.08) {
    return sampleIconRamp(palette, 'gold', clamp01(0.52 + tilt * 0.32 + (st / 0.55) * 0.18 + sheen + rimBoost * 0.5 - shadow));
  }

  return sampleIconRamp(palette, 'gold', clamp01(0.28 + tilt * 0.34 + sheen * 0.7 - shadow));
}

function eval25DCoinsIconRgb(x, y, sheenPos, breath01, palette) {
  const diag = (x * 0.72 + y * 0.46 - sheenPos) / 22.0;
  const sheen = Math.exp(-(diag * diag)) * 0.22;
  const rimBoost = breath01 * 0.10;

  const front = { cx: -6.5, cy: 6.5, R: 25.5, rim: 4.8 };
  const frontRgb = evalSingle25DCoin(x, y, front.cx, front.cy, front.R, front.rim, sheen, null, rimBoost, palette);
  if (frontRgb) return frontRgb;

  const backShift = -0.9 * breath01;
  return evalSingle25DCoin(x, y, 13.5, -11.0 + backShift, 21.0, 4.2, sheen * 0.8, front, rimBoost, palette);
}

// Деликатные микро-искры и ювелирные пылинки возле иконки строго по референсу (без крупных пятен и без тёмной обводки)
const ICON_AMBIENT_PARTICLES = [
  { x: 28.0, y: 21.5, r: 3.4, phase: 0.06, star: true,  str: 0.96 },
  { x: 19.5, y: 54.5, r: 2.4, phase: 0.52, star: true,  str: 0.86 },
  { x: 82.5, y: 23.5, r: 1.5, phase: 0.32, star: false, str: 0.80 },
  { x: 89.5, y: 49.5, r: 1.4, phase: 0.76, star: false, str: 0.74 },
  { x: 81.5, y: 81.0, r: 1.9, phase: 0.22, star: true,  str: 0.76 },
  { x: 27.0, y: 82.0, r: 1.4, phase: 0.68, star: false, str: 0.72 },
  { x: 46.5, y: 16.0, r: 1.3, phase: 0.42, star: false, str: 0.68 }
];

function generateLootboxIcon112x112Gif(colors, anim) {
  const W = 112;
  const H = 112;
  const ICON_SCALE = 0.84; // Компактная посадка по референсу с запасом пространства под дышащий glow вокруг иконки
  const invIconScale = 1 / ICON_SCALE;
  const tau = Math.PI * 2;
  const frameCount = anim.iconFrames || 72;
  const delayCs = anim.iconDelayCs || LOOTBOX_FRAME_DELAY_CS;
  const iconKind = anim.iconKind || 'lootbox';
  const floatAmp = typeof anim.floatPx === 'number' ? anim.floatPx : 2.0;

  const palette = buildIcon256Palette(colors);
  const mapExactRgb = createExactRgb24Mapper(palette);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);
  const sparkBuf = new Float32Array(W * H);
  const subGrid = [-0.375, -0.125, 0.125, 0.375]; // 4×4 SSAA (16 субпикселей на пиксель)

  const evalShapeFn = iconKind === 'chest'
    ? eval25DChestIconRgb
    : (iconKind === 'crown'
      ? eval25DCrownIconRgb
      : (iconKind === 'coins' ? eval25DCoinsIconRgb : eval25DGiftIconRgb));

  const baseRimGold = lerpColor(colors.highlightRgb, [255, 224, 146], 0.42);
  const peakRimGold = lerpColor(colors.highlightRgb, [255, 244, 196], 0.66);

  for (let f = 0; f < frameCount; f++) {
    const theta = (f / frameCount) * tau;

    // Фаза 0 -> 1 -> 0 синхронизирована с CSS @keyframes ghLbGlow (0%,100% -> 50%)
    const breath01 = 0.5 - 0.5 * Math.cos(theta);
    const floatY = (0.5 - breath01) * (floatAmp * 2.0);
    const sheenPos = -44 + Math.sin(theta) * 44;
    const rimGoldRgb = lerpColor(baseRimGold, peakRimGold, breath01);

    const cx = 56.0;
    const iconCy = 57.5 + floatY;

    pixels.fill(0);
    sparkBuf.fill(0);

    // 1. Деликатные микро-искры и золотистые пылинки вокруг иконки (строго без тёмного фонового ореола)
    for (let p = 0; p < ICON_AMBIENT_PARTICLES.length; p++) {
      const pt = ICON_AMBIENT_PARTICLES[p];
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

    // 2. Рендер 4×4 SSAA 2.5D-иконки с тёплым контурным rim-сглаживанием и чистой прозрачностью вокруг
    for (let y = 0; y < H; y++) {
      const row = y * W;
      const inIconBoxY = y >= 18 && y <= 96;

      for (let x = 0; x < W; x++) {
        const idx = row + x;
        const sVal = sparkBuf[idx];

        let hits = 0;
        let rAcc = 0;
        let gAcc = 0;
        let bAcc = 0;

        if (inIconBoxY && x >= 20 && x <= 92) {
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
          // Мягкий золотой контурный отсвет вместо смешивания с тёмным фоном пресета (чисто на белой инверсии!)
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
    schemaVer: 6,
    subtype: 'bokeh',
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
      bgBokeh: stateLootbox.cdnUrls.bgBokeh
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
      stateLootbox.cdnUrls.bgBokeh = sanitizeUrl(
        saved.cdnUrls.bgBokeh || saved.cdnUrls.bgEmbers || saved.cdnUrls.bgPrism || ''
      );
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

let activeCycleBadgeText = '';
let activeIconCycleSec = '3.6';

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
    : deriveSolidTintHex(panelBgHex, '#FFFFFF', 0.11);

  const trackRecessHex = isLightSurface
    ? deriveSolidTintHex(panelBgHex, '#5E6478', 0.22)
    : deriveSolidTintHex(panelBgHex, '#9CA3BA', 0.20);

  const stepNumHex = isLightSurface
    ? deriveSolidTintHex(titleHex, subtitleHex, 0.16)
    : '#F5F6FA';

  const stepTextHex = isLightSurface
    ? deriveSolidTintHex(subtitleHex, '#1E202B', 0.40)
    : '#DCE0EC';

  const stepSubHex = isLightSurface
    ? deriveSolidTintHex(mutedHex, '#5A5F72', 0.26)
    : deriveSolidTintHex(mutedHex, panelBgHex, 0.22);

  const focusTitleHex = isLightSurface
    ? adaptAccentForLightBg(highlightHex)
    : deriveSolidTintHex(highlightHex, '#FFF4D4', 0.28);

  const focusSubHex = isLightSurface
    ? deriveSolidTintHex(focusTitleHex, mutedHex, 0.32)
    : deriveSolidTintHex(highlightHex, mutedHex, 0.30);

  const accentRgb = hexToRgb(rawAccentHex);
  const highlightRgb = hexToRgb(highlightHex);
  const panelRgb = hexToRgb(panelBgHex);

  const barStartRgb = isLightSurface
    ? lerpColor(highlightRgb, [145, 112, 54], 0.30)
    : lerpColor(panelRgb, highlightRgb, 0.68);
  const barGoldRgb = isLightSurface
    ? highlightRgb
    : lerpColor(highlightRgb, [255, 228, 160], 0.32);

  const targetNodeRingHex = isLightSurface
    ? deriveSolidTintHex(rawAccentHex, '#FFFFFF', 0.45)
    : deriveSolidTintHex(rawAccentHex, '#FFE4CC', 0.56);

  // Мягкий настоящий alpha radial-gradient вокруг иконки (как на референсе и без тёмного круга на белом фоне)
  const glowCoreRgb = lerpColor(highlightRgb, [255, 236, 178], 0.34);
  const glowMidRgb = lerpColor(highlightRgb, accentRgb, 0.36);
  const glowOuterRgb = lerpColor(highlightRgb, accentRgb, 0.68);
  const iconGlowGradient = isLightSurface
    ? `radial-gradient(circle at 50% 52%, ${rgbaString(glowCoreRgb, 0.34)} 0%, ${rgbaString(glowMidRgb, 0.18)} 38%, ${rgbaString(glowOuterRgb, 0.06)} 58%, ${rgbaString(glowOuterRgb, 0)} 76%)`
    : `radial-gradient(circle at 50% 52%, ${rgbaString(glowCoreRgb, 0.52)} 0%, ${rgbaString(glowMidRgb, 0.30)} 38%, ${rgbaString(glowOuterRgb, 0.13)} 58%, ${rgbaString(glowOuterRgb, 0)} 76%)`;

  return {
    cardBgHex,
    panelBgHex,
    panelBorderHex,
    cardBorderHex: deriveSolidTintHex(cardBgHex, rawAccentHex, isLightSurface ? 0.34 : 0.30),
    titleHex,
    subtitleHex,
    mutedHex,
    kickerHex: deriveSolidTintHex(mutedHex, anchorHex, 0.04),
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
    iconGlowGradient,
    goldNodeGlow: rgbaString(highlightRgb, isLightSurface ? 0.28 : 0.50),
    accentNodeGlow: rgbaString(accentRgb, isLightSurface ? 0.34 : 0.68),
    accentTextGlow: rgbaString(accentRgb, isLightSurface ? 0.14 : 0.42),
    panelInsetShadow: isLightSurface
      ? 'inset 0 1px 0 rgba(255, 255, 255, 0.55)'
      : 'inset 0 1px 0 rgba(255, 255, 255, 0.05)',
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

function buildLootboxStyleBlock(nativeDark, isCardMode, includeNativeDark = true) {
  const glowSwingPct = stateLootbox.motionMode === 'soft'
    ? '78%'
    : (stateLootbox.motionMode === 'lively' ? '66%' : '72%');

  const keyframesCss = `  @keyframes ghLbGlow {
    0%, 100% { background-size: ${glowSwingPct} ${glowSwingPct}; }
    50% { background-size: 100% 100%; }
  }`;

  if (!includeNativeDark || !nativeDark) {
    return `<style>\n${keyframesCss}\n</style>`;
  }

  const cardRule = isCardMode
    ? `\n    .gh-lb-surf { background-color: ${nativeDark.cardBgHex} !important; border-color: ${nativeDark.cardBorderHex} !important; }`
    : '';

  return `<style>
${keyframesCss}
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
 * Сплошная капсульная шкала для 3, 4, 5 или 6 ступеней с полным заполнением от левого края
 * (до 1-го чекпоинта) и до самого правого края (после последнего чекпоинта при достижении финала).
 */
function buildLootboxTrackRowHtml(stepsCount, targetIdx, pal, lockSurface, hasNativeDark, isCompactInbox) {
  const colPct = (100 / stepsCount).toFixed(2);
  const barH = isCompactInbox ? 4 : 5;
  const endCapMargin = stepsCount === 3 ? 16 : (stepsCount === 4 ? 10 : 4);
  const recessCss = surfaceBgStyle(pal.trackRecessHex, lockSurface);
  const recessClsAttr = hasNativeDark ? ' class="gh-lb-recess"' : '';

  const fillPastLast = FILL_TAIL_AFTER_FINAL_NODE && targetIdx >= stepsCount - 1;
  const fillEndPos = fillPastLast ? (stepsCount - 0.5) : targetIdx;
  const fillSpan = Math.max(0.5, fillEndPos + 0.5);
  const posToU = (pos) => clamp01((pos + 0.5) / fillSpan);

  const cellsHtml = [];

  for (let idx = 0; idx < stepsCount; idx++) {
    const isFirst = idx === 0;
    const isLast = idx === stepsCount - 1;
    const isTarget = idx === targetIdx;
    const isReached = idx < targetIdx;

    const uNode = idx <= targetIdx ? posToU(idx) : 1;
    const cNodeRgb = evalLootboxBarRgbAt(uNode, pal);
    const cNodeHex = rgbToHex(cNodeRgb);

    let leftDivHtml;
    let cLeftBehind;
    if (idx <= targetIdx) {
      const u0 = posToU(idx - 0.5);
      const u1 = uNode;
      const c0 = rgbToHex(evalLootboxBarRgbAt(u0, pal));
      const cMid = rgbToHex(evalLootboxBarRgbAt((u0 + u1) * 0.5, pal));
      const leftCapStyle = isFirst
        ? `margin-left: ${endCapMargin}px; border-radius: 999px 0 0 999px; `
        : '';
      cLeftBehind = cNodeHex;
      leftDivHtml = `<div style="height: ${barH}px; ${leftCapStyle}background-color: ${cMid}; background-image: linear-gradient(90deg, ${c0} 0%, ${cNodeHex} 100%); font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else {
      const leftCapStyle = isFirst
        ? `margin-left: ${endCapMargin}px; border-radius: 999px 0 0 999px; `
        : '';
      cLeftBehind = pal.trackRecessHex;
      leftDivHtml = `<div${recessClsAttr} style="height: ${barH}px; ${leftCapStyle}${recessCss} font-size: 0; line-height: 0;">&nbsp;</div>`;
    }

    let rightDivHtml;
    let cRightBehind;
    if (idx < targetIdx || (isLast && fillPastLast)) {
      const u0 = uNode;
      const u1 = posToU(idx + 0.5);
      const c1 = rgbToHex(evalLootboxBarRgbAt(u1, pal));
      const cMid = rgbToHex(evalLootboxBarRgbAt((u0 + u1) * 0.5, pal));
      const rightCapStyle = isLast
        ? `margin-right: ${endCapMargin}px; border-radius: 0 999px 999px 0; `
        : '';
      cRightBehind = cNodeHex;
      rightDivHtml = `<div style="height: ${barH}px; ${rightCapStyle}background-color: ${cMid}; background-image: linear-gradient(90deg, ${cNodeHex} 0%, ${c1} 100%); font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else {
      const rightCapStyle = isLast
        ? `margin-right: ${endCapMargin}px; border-radius: 0 999px 999px 0; `
        : '';
      cRightBehind = pal.trackRecessHex;
      rightDivHtml = `<div${recessClsAttr} style="height: ${barH}px; ${rightCapStyle}${recessCss} font-size: 0; line-height: 0;">&nbsp;</div>`;
    }

    const nodeW = isTarget ? (isCompactInbox ? 10 : 12) : (isCompactInbox ? 8 : 10);
    const nodeTrackThroughCss = `background-image: linear-gradient(90deg, ${cLeftBehind} 0%, ${cLeftBehind} 50%, ${cRightBehind} 50%, ${cRightBehind} 100%); background-size: 100% ${barH}px; background-repeat: no-repeat; background-position: center center;`;

    let nodeDivHtml;
    if (isTarget) {
      nodeDivHtml = `<div style="box-sizing: border-box; display: block; width: ${nodeW}px; min-width: ${nodeW}px; max-width: ${nodeW}px; height: ${nodeW}px; border-radius: 999px; ${surfaceBgStyle(pal.accentHex, lockSurface)} border: 2px solid ${pal.targetNodeRingHex}; box-shadow: 0 0 11px ${pal.accentNodeGlow}, 0 0 4px ${pal.goldNodeGlow}; margin: 0 auto; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else if (isReached) {
      const coreHex = rgbToHex(lerpColor(cNodeRgb, [255, 248, 220], 0.56));
      nodeDivHtml = `<div style="box-sizing: border-box; display: block; width: ${nodeW}px; min-width: ${nodeW}px; max-width: ${nodeW}px; height: ${nodeW}px; border-radius: 999px; ${surfaceBgStyle(coreHex, lockSurface)} border: 2px solid ${cNodeHex}; box-shadow: 0 0 8px ${pal.goldNodeGlow}; margin: 0 auto; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else {
      nodeDivHtml = `<div style="box-sizing: border-box; display: block; width: ${nodeW}px; min-width: ${nodeW}px; max-width: ${nodeW}px; height: ${nodeW}px; border-radius: 999px; ${surfaceBgStyle(pal.panelBgHex, lockSurface)} border: 2px solid ${pal.trackRecessHex}; margin: 0 auto; font-size: 0; line-height: 0;">&nbsp;</div>`;
    }

    cellsHtml.push(`<td width="${colPct}%" valign="middle" style="width: ${colPct}%; padding: 0; vertical-align: middle;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse;"><tr><td valign="middle" style="padding: 0; vertical-align: middle; font-size: 0; line-height: 0;">${leftDivHtml}</td><td width="${nodeW}" align="center" valign="middle" style="width: ${nodeW}px; padding: 0; vertical-align: middle; font-size: 0; line-height: 0; ${nodeTrackThroughCss}">${nodeDivHtml}</td><td valign="middle" style="padding: 0; vertical-align: middle; font-size: 0; line-height: 0;">${rightDivHtml}</td></tr></table></td>`);
  }

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: ${isCompactInbox ? '6px' : '9px'};">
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

  const iconMeta = ICON_META[stateLootbox.iconKind] || ICON_META.lootbox;

  const iconGifUrl = forPreview
    ? (stateLootbox.assets.icon ? stateLootbox.assets.icon.dataUrl : '')
    : (stateLootbox.cdnUrls.icon.trim() || 'URL_GIF_LOOTBOX_ICON_112X112');

  const bgGifUrl = forPreview
    ? (stateLootbox.assets.bg ? stateLootbox.assets.bg.dataUrl : '')
    : ((stateLootbox.cdnUrls.bgBokeh || '').trim() || BG_META.placeholder);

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

  // Пропорции по референсу: контейнер 60×60px (50×50px в Inbox) с мягким дышащим радиальным glow вокруг прозрачной GIF-иконки
  const iconPx = isCompactInbox ? 50 : 60;
  const iconGapPx = isCompactInbox ? 8 : 9;
  const textOpticalTopPad = isCompactInbox ? '1px' : '2px';
  const headlineSize = isCompactInbox ? '15.5px' : '18px';
  const subCopySize = isCompactInbox ? '13px' : '14.5px';

  const glowAnimRule = isInboxExport
    ? ''
    : ` animation: ghLbGlow ${activeIconCycleSec}s ease-in-out infinite;`;
  const iconGlowWrapOpen = `<div style="display: block; width: ${iconPx}px; min-width: ${iconPx}px; max-width: ${iconPx}px; height: ${iconPx}px; border-radius: 999px; background-image: ${pal.iconGlowGradient}; background-repeat: no-repeat; background-position: center center; background-size: 100% 100%;${glowAnimRule}">`;
  const iconGlowWrapClose = '</div>';

  const iconLinkOpen = safeHref
    ? `<a href="${safeHref}"${forPreview ? ' onclick="return false;"' : ''} style="display: inline-block; text-decoration: none; border: 0;">`
    : '';
  const iconLinkClose = safeHref ? '</a>' : '';

  const amountHtml = safeSubAmount
    ? ` <strong${titleClsAttr} style="font-size: ${subCopySize}; color: ${pal.titleHex}; font-weight: 700;">${safeSubAmount}</strong>`
    : '';
  const subLineHtml = `${safeSubPrefix}${amountHtml}${safeSubSuffix ? ` ${safeSubSuffix}` : ''}`;

  const stepsCount = sanitizeInt(stateLootbox.stepsCount, 3, 6, 6);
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
    const focusGlowCss = isFocus ? ` text-shadow: 0 0 10px ${pal.accentTextGlow};` : '';
    return `<td width="${colPct}%"${clsAttr} style="text-align: center; padding: 0 2px; font-size: ${isCompactInbox ? '13.5px' : '15px'}; font-weight: ${weight}; color: ${color};${focusGlowCss}">${escapeHtmlText(st.num)}</td>`;
  }).join('');

  const labelCellsHtml = activeSteps.map((st, idx) => {
    const isFocus = idx === activeTargetIdx;
    const isUnreached = stateLootbox.focusMode === 'progress' && idx > activeTargetIdx;
    const titleColor = isFocus ? pal.focusTitleHex : (isUnreached ? pal.stepSubHex : pal.stepTextHex);
    const subColor = isFocus ? pal.focusSubHex : pal.stepSubHex;
    const titleWeight = isFocus ? '700' : '500';
    const titleSize = isCompactInbox ? '10.5px' : '12px';
    const subSize = isCompactInbox ? '9px' : '10px';
    const safeTitle = escapeHtmlText(st.title);
    const safeSub = escapeHtmlText(st.sub);
    const subDiv = safeSub
      ? `<div${isFocus ? '' : subClsAttr} style="font-size: ${subSize}; color: ${subColor}; margin-top: 2px;">${safeSub}</div>`
      : '';
    return `<td width="${colPct}%" style="text-align: center; vertical-align: top; padding: 0 2px; line-height: 1.2;"><div${isFocus ? '' : stepClsAttr} style="font-size: ${titleSize}; font-weight: ${titleWeight}; color: ${titleColor};">${safeTitle}</div>${subDiv}</td>`;
  }).join('');

  const trackRowHtml = buildLootboxTrackRowHtml(stepsCount, activeTargetIdx, pal, lockSurface, hasNativeDark, isCompactInbox);

  const showBgTile = !(forPreview && usePreviewDark && pal.isLightInverted);
  const bgImageRule = showBgTile
    ? ` background-image: url('${bgGifUrl}'); background-repeat: ${BG_META.cssRepeat}; background-position: ${BG_META.cssPos}; background-size: ${BG_META.cssSize};`
    : (lockSurface ? ` background-image: linear-gradient(${pal.panelBgHex}, ${pal.panelBgHex});` : '');

  const panelStyle = `background-color: ${pal.panelBgHex};${bgImageRule} border: 1px solid ${pal.panelBorderHex}; border-radius: 14px; box-shadow: ${pal.panelInsetShadow}; padding: ${isCompactInbox ? '10px 11px 11px 11px' : '13px 14px 14px 14px'}; margin-bottom: ${isCompactInbox ? '8px' : '10px'};`;

  const headerTable = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse; margin-bottom: ${isCompactInbox ? '8px' : '10px'};">
          <tr>
            <td width="${iconPx}" valign="middle" style="width: ${iconPx}px; box-sizing: content-box; padding: 0 ${iconGapPx}px 0 0; vertical-align: middle; font-size: 0; line-height: 0;">
              ${iconGlowWrapOpen}${iconLinkOpen}<img src="${iconGifUrl}" alt="${iconMeta.alt}" width="${iconPx}" height="${iconPx}" style="display: block; width: ${iconPx}px; min-width: ${iconPx}px; max-width: ${iconPx}px; height: ${iconPx}px; border: 0;" />${iconLinkClose}${iconGlowWrapClose}
            </td>
            <td valign="middle" style="padding: ${textOpticalTopPad} 0 0 0; vertical-align: middle;">
              <div${titleClsAttr} style="font-size: ${headlineSize}; font-weight: 700; color: ${pal.titleHex}; line-height: 1.24; letter-spacing: -0.1px; margin-bottom: ${isCompactInbox ? '3px' : '4px'};">${safeHeadline}</div>
              <div${copyClsAttr} style="font-size: ${subCopySize}; color: ${pal.subtitleHex}; line-height: 1.38;">${subLineHtml}</div>
            </td>
          </tr>
        </table>`;

  const stepsPanel = `<div${panelClsAttr} style="${panelStyle}">
          <div${mutedClsAttr} style="font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.95px; color: ${pal.kickerHex}; padding-left: 4px; margin-bottom: 8px;">${safeKicker}</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: ${isCompactInbox ? '6px' : '7px'};">
            <tr>${numCellsHtml}</tr>
          </table>
          ${trackRowHtml}
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse;">
            <tr>${labelCellsHtml}</tr>
          </table>
        </div>`;

  const footerHtml = safeFooter
    ? `\n        <div${mutedClsAttr} style="font-size: ${isCompactInbox ? '12px' : '13px'}; line-height: 1.42; color: ${pal.mutedHex}; padding-left: 2px;">${safeFooter}</div>`
    : '';

  const innerBody = `<div style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; color: ${pal.subtitleHex}; font-size: ${subCopySize}; line-height: 1.45; text-align: left;">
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

  if (forPreview) {
    const previewStyle = buildLootboxStyleBlock(null, isCardMode, false);
    return `${previewStyle}\n${coreTable}`;
  }
  if (isInboxExport) return formatHtmlForInbox(coreTable);

  const emailStyleBlock = buildLootboxStyleBlock(tokens.nativeDark, isCardMode, hasNativeDark);
  const innerPayload = `${emailStyleBlock}\n${coreTable}`;

  if (effectiveWrap === 'trtd') {
    return `<!-- ШКАЛА НАГРАД: ЗОЛОТОЕ БОКЕ (С <tr><td>) -->
<tr>
  <td align="center" style="padding: 0 5% ${bottomPad}px 5%;">
${indentBlock(innerPayload, 4)}
  </td>
</tr>`;
  }

  return `<!-- ШКАЛА НАГРАД: ЗОЛОТОЕ БОКЕ (БЕЗ <tr><td>) -->
${innerPayload}`;
}

/* =========================================================================
   4. РЕНДЕР ПРЕВЬЮ И GIF (< 100 КБ С СОХРАНЕНИЕМ ЧЕСТНЫХ 17–20 FPS БЕЗ СЛАЙД-ШОУ)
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
    const motion = getMotionProfile(stateLootbox.motionMode);

    const anim = {
      iconFrames: profile.iconFrames,
      iconDelayCs: LOOTBOX_FRAME_DELAY_CS,
      bgFrames: profile.bgFrames,
      bgDelayCs: LOOTBOX_FRAME_DELAY_CS,
      iconKind: stateLootbox.iconKind,
      floatPx: motion.floatPx,
      glowSwing: motion.glowSwing,
      bgIntensity: stateLootbox.bgIntensity
    };

    const iconMeta = ICON_META[stateLootbox.iconKind] || ICON_META.lootbox;

    // 1. Генерация прозрачной 2.5D-иконки (без запекания фона пресета — чисто на любом фоне и при светлой инверсии!)
    let iconBytes = generateLootboxIcon112x112Gif(colors, anim);
    while (iconBytes.byteLength > 96 * 1024 && anim.iconFrames > 28) {
      const ratio = Math.min(0.85, (90 * 1024) / iconBytes.byteLength);
      anim.iconFrames = Math.max(28, Math.floor(anim.iconFrames * ratio));
      anim.iconDelayCs = 6;
      iconBytes = generateLootboxIcon112x112Gif(colors, anim);
    }

    // 2. Генерация чистого UI-градиента панели (сначала подбор компактной сетки 4:1 на 20 FPS без потери кадров)
    const BG_DIM_LADDER = [
      { w: BG_META.width, h: BG_META.height },
      { w: 240, h: 60 },
      { w: 208, h: 52 },
      { w: 184, h: 46 }
    ];
    let chosenBgDims = BG_DIM_LADDER[0];
    let bgBytes = generateLootboxBgGif(panelBgRgb, colors, anim, chosenBgDims);

    for (let dIdx = 1; dIdx < BG_DIM_LADDER.length && bgBytes.byteLength > 96 * 1024; dIdx++) {
      chosenBgDims = BG_DIM_LADDER[dIdx];
      bgBytes = generateLootboxBgGif(panelBgRgb, colors, anim, chosenBgDims);
    }

    while (bgBytes.byteLength > 96 * 1024 && anim.bgFrames > 36) {
      const ratio = Math.min(0.85, (90 * 1024) / bgBytes.byteLength);
      anim.bgFrames = Math.max(36, Math.floor(anim.bgFrames * ratio));
      anim.bgDelayCs = 6;
      bgBytes = generateLootboxBgGif(panelBgRgb, colors, anim, chosenBgDims);
    }

    const actualFps = Math.round(100 / anim.bgDelayCs);
    const actualBgSec = ((anim.bgFrames * anim.bgDelayCs) / 100).toFixed(1);
    activeIconCycleSec = ((anim.iconFrames * anim.iconDelayCs) / 100).toFixed(2);
    activeCycleBadgeText = `${actualBgSec}с · ${actualFps} FPS`;

    const iconCssDims = stateLootbox.channelMode === 'inbox' ? '112×112 → 50×50' : '112×112 → 60×60';
    const bgDimsLabel = `${chosenBgDims.w}×${chosenBgDims.h} (${actualFps} FPS UI)`;

    stateLootbox.assets.icon = createManagedGifAsset(
      iconBytes,
      iconMeta.filename,
      iconCssDims,
      'lootbox'
    );

    stateLootbox.assets.bg = createManagedGifAsset(
      bgBytes,
      BG_META.filename,
      bgDimsLabel,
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
  const iconMeta = ICON_META[stateLootbox.iconKind] || ICON_META.lootbox;
  const tokens = computeLootboxColorTokens();
  const panelHex = tokens.base.panelBgHex;

  const iconBorderCls = iconAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
  const bgBorderCls = bgAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

  dlArea.innerHTML = `
    <div class="space-y-2.5">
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
          <input type="text" data-lb-cdn="icon" value="${escapeHtmlText(stateLootbox.cdnUrls.icon)}" placeholder="CDN URL иконки «${escapeHtmlText(iconMeta.title)}» (https://...gif)" class="lb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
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
          <input type="text" data-lb-cdn="bgBokeh" value="${escapeHtmlText(stateLootbox.cdnUrls.bgBokeh || '')}" placeholder="CDN URL фона панели шкалы (https://...gif)" class="lb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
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
    titleEl.textContent = (SUBTYPE_TITLES.lootbox && SUBTYPE_TITLES.lootbox.bokeh) || 'Золотое боке';
  }

  const iconBadge = document.getElementById('lbIconBadge');
  if (iconBadge) {
    iconBadge.textContent = (ICON_META[stateLootbox.iconKind] || ICON_META.lootbox).title;
  }

  const durLabel = document.getElementById('lbDurationLabel');
  if (durLabel) {
    durLabel.textContent = activeCycleBadgeText || getSpeedProfile(stateLootbox.speedKey).cycleSec;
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

/**
 * Автоматически убирает удалённую опцию «Кристалл» (diamond) из DOM и перестраивает сетку кнопок с 5 на 4 колонки.
 */
function syncLootboxIconSelectorDom() {
  const diamondBtn = document.querySelector('.lb-icon-btn[data-lb-icon="diamond"]');
  if (!diamondBtn) return;
  const gridWrap = diamondBtn.parentElement;
  diamondBtn.remove();
  if (gridWrap) {
    gridWrap.classList.remove('grid-cols-5');
    gridWrap.classList.add('grid-cols-4');
    const tipEl = gridWrap.previousElementSibling && gridWrap.previousElementSibling.querySelector('.tip');
    if (tipEl) {
      tipEl.setAttribute(
        'data-tip',
        'Четыре иллюстративные 2.5D-иконки (112×112 → 60×60px Retina 2x, 20 FPS) с чистой прозрачностью, мягким дышащим свечением, микро-частицами и деликатным парением без 3D-вращения.'
      );
    }
  }
}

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

  const count = sanitizeInt(stateLootbox.stepsCount, 3, 6, 6);
  const colsMap = {
    3: 'grid-cols-1 sm:grid-cols-3',
    4: 'grid-cols-2 sm:grid-cols-4',
    5: 'grid-cols-2 sm:grid-cols-5',
    6: 'grid-cols-2 sm:grid-cols-6'
  };
  wrap.className = `grid ${colsMap[count] || 'grid-cols-2 sm:grid-cols-6'} gap-2`;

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
      updateLootboxUiViews(true);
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
    syncLootboxIconSelectorDom();
    loadLootboxState();
    initLootboxPresetDropdown();
    syncLootboxControlsFromState();
    bindLootboxEvents();
    rebuildLootboxGifsAndRender();
  },

  activate(sub) {
    debouncedRebuildLootboxGifs.cancel();
    syncLootboxIconSelectorDom();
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
