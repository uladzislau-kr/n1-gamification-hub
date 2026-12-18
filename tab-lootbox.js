/**
 * tab-lootbox.js — Модуль «Шкала наград» (Gamification Hub — Email & Inbox)
 * Анимированный VIP-блок ступенчатых наград / лутбоксов за депозиты или миссии:
 *   - Шапка с процедурной 3D GIF-иконкой слева (Retina 2x 112×112 → 52×52px в Email / 46×46px в Inbox)
 *     с 2×2 SSAA-сглаживанием в стиле референса и tab-ornament.js
 *   - Стеклянная панель ступеней (4, 5 или 6 шагов: числа → капсульная шкала со светящимися узлами → боксы)
 *     с деликатной заблюренной фоновой GIF-анимацией «внутри матового стекла» (без дизеринга и зимней тематики)
 *   - Нижняя строка правил / сроков акции
 *
 * Три отдельных режима фоновых частиц под стеклом (Retina 2x 320×176 → 160×88px repeat, все GIF до 100 КБ):
 *   1. bokeh  — «Золотое боке»  (lootbox-bg-bokeh-320x176.gif: размытые диски оптического боке и тёплая пыльца)
 *   2. embers — «Искры удачи»   (lootbox-bg-embers-320x176.gif: медленно всплывающие заблюренные искры со шлейфом)
 *   3. prism  — «Лучи триумфа»  (lootbox-bg-prism-320x176.gif: мягкие каустические волны в стекле и размытые блики)
 *
 * Пять вариантов 3D GIF-иконок (Retina 2x 112×112 → 52×52px, 20 FPS, 2×2 SSAA):
 *   - lootbox («Лутбокс» — 3D изометрический подарок с нависающей крышкой, золотыми лентами, бантом и искорками)
 *   - chest   («Сундук» — 3D изометрический сундук с арочной крышкой, золотой оковкой и свечением сокровищ)
 *   - crown   («Корона» — 3D VIP-корона с 5 шпилями, жемчужинами, кабошонами и бегущим бликом)
 *   - diamond («Кристалл» — 3D бриллиант в 3/4 перспективе с дисперсией граней и мягкими вспышками)
 *   - coins   («Монеты» — каскад из трёх чеканных 3D золотых монет с рифлёным гуртом)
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

const LOOTBOX_ICON_DELAY_CS = 5; // 20 FPS для плавной 3D-иконки
const LOOTBOX_BG_DELAY_CS = 8;   // Бархатный неспешный тайминг (80 мс/кадр) для заблюренных частиц под стеклом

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

const SPEED_PROFILES = {
  calm: { iconFrames: 54, bgFrames: 56, cycleSec: '2.7с', label: 'Спокойно' },
  mid:  { iconFrames: 40, bgFrames: 42, cycleSec: '2.0с', label: 'Умеренно' },
  fast: { iconFrames: 28, bgFrames: 30, cycleSec: '1.4с', label: 'Динамично' }
};

const MOTION_PROFILES = {
  soft:   { scale: 0.62, label: 'Мягко' },
  normal: { scale: 1.00, label: 'Стандарт' },
  lively: { scale: 1.35, label: 'Бодро' }
};

const ICON_META = {
  lootbox: { title: 'Лутбокс',  filename: 'lootbox-icon-box-112x112.gif',     alt: '🎁' },
  chest:   { title: 'Сундук',   filename: 'lootbox-icon-chest-112x112.gif',   alt: '🧰' },
  crown:   { title: 'Корона',   filename: 'lootbox-icon-crown-112x112.gif',   alt: '👑' },
  diamond: { title: 'Кристалл', filename: 'lootbox-icon-diamond-112x112.gif', alt: '💎' },
  coins:   { title: 'Монеты',   filename: 'lootbox-icon-coins-112x112.gif',   alt: '🪙' }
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
      height: 176,
      dimsLabel: '320×176 → 160×88',
      filename: 'lootbox-bg-embers-320x176.gif',
      placeholder: 'URL_GIF_LOOTBOX_BG_EMBERS_320X176',
      cdnKey: 'bgEmbers',
      cssRepeat: 'repeat',
      cssPos: 'center center',
      cssSize: '160px 88px'
    };
  }
  if (subtype === 'prism') {
    return {
      width: 320,
      height: 176,
      dimsLabel: '320×176 → 160×88',
      filename: 'lootbox-bg-prism-320x176.gif',
      placeholder: 'URL_GIF_LOOTBOX_BG_PRISM_320X176',
      cdnKey: 'bgPrism',
      cssRepeat: 'repeat',
      cssPos: 'center center',
      cssSize: '160px 88px'
    };
  }
  return {
    width: 320,
    height: 176,
    dimsLabel: '320×176 → 160×88',
    filename: 'lootbox-bg-bokeh-320x176.gif',
    placeholder: 'URL_GIF_LOOTBOX_BG_BOKEH_320X176',
    cdnKey: 'bgBokeh',
    cssRepeat: 'repeat',
    cssPos: 'center center',
    cssSize: '160px 88px'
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
   1A. AMBIENT-ПАЛИТРА «ВНУТРИ МАТОВОГО СТЕКЛА» И 3 РЕЖИМА ЧАСТИЦ ФОНА
   ========================================================================= */

/**
 * Строит специальную 256-цветную низкоконтрастную палитру для заблюренных частиц под стеклом панели.
 * Все 255 рабочих слотов (5 оттенков × 51 ступень интенсивности, шаг менее 1 ед. RGB!) плавно
 * смешиваются с цветом самой панели (panelBgRgb) на глубине 1..23% непрозрачности (при 100% слайдера).
 * За счёт этого частицы выглядят мягко размытыми внутри тёмного стекла без сетки Bayer-точек и ореолов.
 */
function buildLootboxUnderGlassPalette(panelBgRgb, colors, intensityScale = 1.0) {
  const palette = new Array(256);
  palette[0] = [0, 0, 0];

  const bg = panelBgRgb || [34, 36, 46];
  const warmCream = lerpColor(colors.shimmerRgb, [255, 246, 222], 0.62);
  const warmGold = lerpColor(colors.highlightRgb, [255, 212, 134], 0.45);
  const softAmber = lerpColor(warmGold, colors.accentRgb, 0.36);
  const deepEmber = lerpColor(warmGold, colors.accentRgb, 0.68);

  const hueTints = [
    lerpColor(warmGold, warmCream, 0.55), // Band 0: мягкое шампань-сияние
    lerpColor(warmGold, warmCream, 0.24), // Band 1: светлое тёплое золото
    warmGold,                             // Band 2: классическое золото боке (основа референса)
    softAmber,                            // Band 3: тёплый янтарный отсвет
    deepEmber                             // Band 4: мягкий брендовый тёплый тон
  ];

  const bandCaps = [
    clamp(0.24 * intensityScale, 0.08, 0.38),
    clamp(0.23 * intensityScale, 0.08, 0.36),
    clamp(0.22 * intensityScale, 0.07, 0.35),
    clamp(0.19 * intensityScale, 0.06, 0.31),
    clamp(0.17 * intensityScale, 0.05, 0.28)
  ];

  for (let band = 0; band < 5; band++) {
    const tint = hueTints[band];
    const cap = bandCaps[band];
    const baseSlot = 1 + band * 51;
    for (let s = 0; s < 51; s++) {
      const t = (s + 1) / 51;
      palette[baseSlot + s] = lerpColor(bg, tint, t * cap);
    }
  }

  return palette;
}

/**
 * Мягко накапливает заблюренный вклад частицы в буферы энергии и оттенка (C∞-гладкое слияние при пересечении).
 */
function accumulateGlassEnergy(energyBuf, hueBuf, idx, weight, hueBandFloat) {
  if (weight <= 0.004) return;
  const prevE = energyBuf[idx];
  const nextE = 1 - (1 - prevE) * (1 - clamp01(weight));
  const blendW = weight / Math.max(0.0001, prevE + weight);
  hueBuf[idx] = prevE <= 0.001
    ? hueBandFloat
    : hueBuf[idx] * (1 - blendW) + hueBandFloat * blendW;
  energyBuf[idx] = nextE;
}

/**
 * Конвертирует накопленные float-буферы энергии/оттенка в индексы 256-цветной стеклянной палитры.
 */
function flushGlassBuffersToPixels(energyBuf, hueBuf, pixels, totalPixels) {
  for (let i = 0; i < totalPixels; i++) {
    const e = energyBuf[i];
    if (e <= 0.022) {
      pixels[i] = 0;
    } else {
      const normE = clamp01((e - 0.022) / 0.978);
      const level = Math.min(50, Math.max(0, Math.round(normE * 50)));
      const band = Math.min(4, Math.max(0, Math.round(hueBuf[i])));
      pixels[i] = 1 + band * 51 + level;
    }
  }
}

/**
 * Рисует мягко размытый диск оптического боке (плоско-мягкая середина + широкий перьевой гауссов край 58% радиуса)
 * или чистый гауссов колокол `(1 - r²)³` без единой резкой границы.
 */
function splatBlurredGlassDisc(energyBuf, hueBuf, W, H, cx, cy, radius, strength, hueBand, isLensDisc = false) {
  if (strength <= 0.008 || radius <= 0.8) return;
  const span = Math.ceil(radius + 1);
  const invR = 1 / radius;

  for (let dy = -span; dy <= span; dy++) {
    const rawY = Math.round(cy) + dy;
    const py = ((rawY % H) + H) % H;
    const ddy = rawY - cy;

    for (let dx = -span; dx <= span; dx++) {
      const rawX = Math.round(cx) + dx;
      const px = ((rawX % W) + W) % W;
      const ddx = rawX - cx;

      const rNorm = Math.sqrt(ddx * ddx + ddy * ddy) * invR;
      if (rNorm >= 1.0) continue;

      let falloff;
      if (isLensDisc) {
        // Оптический расфокусированный кружок боке как на референсе: мягкое тело и широкое размытое перо
        const edgeU = clamp01((1 - rNorm) / 0.62);
        const feather = edgeU * edgeU * (3 - 2 * edgeU);
        const softDome = 1 - 0.20 * rNorm * rNorm;
        falloff = feather * softDome;
      } else {
        // Чистое гауссово пятно (1 - r^2)^3 — аналог CSS blur(7px)
        const t = 1 - rNorm * rNorm;
        falloff = t * t * t;
      }

      accumulateGlassEnergy(energyBuf, hueBuf, py * W + px, falloff * strength, hueBand);
    }
  }
}

/**
 * Рисует заблюренную всплывающую искру с широким мягким световым шлейфом позади движения.
 */
function splatBlurredGlassEmber(energyBuf, hueBuf, W, H, cx, cy, headR, wakeLen, strength, hueBand) {
  if (strength <= 0.008) return;
  const spanX = Math.ceil(headR * 1.35 + 1);
  const topSpan = Math.ceil(headR + 1);
  const botSpan = Math.ceil(headR + wakeLen + 1);

  for (let dy = -topSpan; dy <= botSpan; dy++) {
    const rawY = Math.round(cy) + dy;
    const py = ((rawY % H) + H) % H;
    const ddy = rawY - cy;

    for (let dx = -spanX; dx <= spanX; dx++) {
      const rawX = Math.round(cx) + dx;
      const px = ((rawX % W) + W) % W;
      const ddx = rawX - cx;

      let w = 0;
      if (ddy <= 0) {
        const rNorm = Math.sqrt(ddx * ddx + ddy * ddy) / Math.max(0.8, headR);
        if (rNorm < 1.0) {
          const t = 1 - rNorm * rNorm;
          w = t * t * t;
        }
      } else {
        // Эллиптический размытый шлейф вниз без острых контуров
        const vProg = ddy / Math.max(1.0, headR + wakeLen);
        if (vProg < 1.0) {
          const localRx = headR * (1.0 - 0.52 * vProg);
          const xNorm = Math.abs(ddx) / Math.max(0.7, localRx);
          if (xNorm < 1.0) {
            const tx = 1 - xNorm * xNorm;
            const ty = 1 - vProg;
            w = (tx * tx) * (ty * ty * (3 - 2 * ty));
          }
        }
      }

      if (w > 0.004) {
        accumulateGlassEnergy(energyBuf, hueBuf, py * W + px, w * strength, hueBand);
      }
    }
  }
}

/**
 * Рисует мягко размытый подстеклянный звёздный блик (гауссово гало + мягкие сглаженные лучи, обнуляющиеся к краю).
 */
function splatBlurredGlassGlint(energyBuf, hueBuf, W, H, cx, cy, radius, strength, hueBand) {
  if (strength <= 0.01 || radius <= 1.2) return;
  const span = Math.ceil(radius + 1);
  const invR = 1 / radius;

  for (let dy = -span; dy <= span; dy++) {
    const rawY = Math.round(cy) + dy;
    const py = ((rawY % H) + H) % H;
    const ady = Math.abs(rawY - cy) * invR;

    for (let dx = -span; dx <= span; dx++) {
      const rawX = Math.round(cx) + dx;
      const px = ((rawX % W) + W) % W;
      const adx = Math.abs(rawX - cx) * invR;

      const rSq = adx * adx + ady * ady;
      if (rSq >= 1.0) continue;

      const env = 1 - rSq;
      const env2 = env * env;
      const softHalo = env2 * env * 0.72;
      const softCross = (Math.exp(-(adx * 7.5 + ady * 1.9)) + Math.exp(-(ady * 7.5 + adx * 1.9))) * env2 * 0.52;
      const w = Math.min(1.0, softHalo + softCross);

      accumulateGlassEnergy(energyBuf, hueBuf, py * W + px, w * strength, hueBand);
    }
  }
}

const UNDERGLASS_BOKEH_LENSES = [
  { x0: 0.14, y0: 0.30, r: 16.5, ox:  3.2, oy:  2.4, phase: 0.04, hue: 2.1, str: 0.52 },
  { x0: 0.39, y0: 0.74, r: 19.5, ox: -3.0, oy:  2.6, phase: 0.38, hue: 2.7, str: 0.46 },
  { x0: 0.63, y0: 0.24, r: 15.0, ox:  2.8, oy: -2.4, phase: 0.71, hue: 1.8, str: 0.50 },
  { x0: 0.87, y0: 0.68, r: 18.5, ox: -3.2, oy: -2.5, phase: 0.19, hue: 3.3, str: 0.48 },
  { x0: 0.52, y0: 0.52, r: 22.0, ox:  2.4, oy:  2.0, phase: 0.56, hue: 2.4, str: 0.36 }
];

const UNDERGLASS_BOKEH_DROPS = [
  { x0: 0.08, y0: 0.66, r:  9.5, ox:  2.8, oy: -2.2, phase: 0.15, hue: 2.0, str: 0.70 },
  { x0: 0.26, y0: 0.56, r:  8.2, ox: -2.4, oy:  2.4, phase: 0.62, hue: 1.5, str: 0.74 },
  { x0: 0.33, y0: 0.18, r: 10.5, ox:  2.6, oy:  2.0, phase: 0.84, hue: 2.3, str: 0.66 },
  { x0: 0.48, y0: 0.84, r:  9.0, ox: -2.8, oy: -2.2, phase: 0.29, hue: 2.8, str: 0.68 },
  { x0: 0.72, y0: 0.60, r: 10.2, ox:  2.5, oy:  2.5, phase: 0.47, hue: 2.1, str: 0.72 },
  { x0: 0.81, y0: 0.22, r:  8.6, ox: -2.4, oy:  2.2, phase: 0.92, hue: 1.6, str: 0.70 },
  { x0: 0.94, y0: 0.40, r:  9.4, ox:  2.4, oy: -2.4, phase: 0.34, hue: 3.1, str: 0.66 }
];

const UNDERGLASS_BOKEH_MOTES = [
  { x0: 0.05, y0: 0.22, r: 4.2, ox:  1.8, oy:  1.6, phase: 0.08, hue: 0.8, str: 0.88 },
  { x0: 0.19, y0: 0.82, r: 3.8, ox: -1.6, oy:  1.8, phase: 0.44, hue: 1.2, str: 0.82 },
  { x0: 0.29, y0: 0.38, r: 4.5, ox:  1.8, oy: -1.6, phase: 0.77, hue: 0.6, str: 0.92 },
  { x0: 0.44, y0: 0.30, r: 3.6, ox: -1.8, oy:  1.5, phase: 0.21, hue: 1.4, str: 0.80 },
  { x0: 0.58, y0: 0.74, r: 4.4, ox:  1.6, oy: -1.8, phase: 0.53, hue: 0.9, str: 0.90 },
  { x0: 0.67, y0: 0.42, r: 3.7, ox: -1.5, oy: -1.6, phase: 0.88, hue: 1.5, str: 0.84 },
  { x0: 0.77, y0: 0.86, r: 4.3, ox:  1.8, oy:  1.6, phase: 0.12, hue: 1.0, str: 0.86 },
  { x0: 0.89, y0: 0.14, r: 3.9, ox: -1.6, oy:  1.8, phase: 0.67, hue: 0.7, str: 0.88 },
  { x0: 0.96, y0: 0.78, r: 4.0, ox:  1.5, oy: -1.5, phase: 0.39, hue: 2.2, str: 0.82 }
];

const UNDERGLASS_EMBER_STREAMS = [
  { x0: 0.08, yOff: 0.05, r: 4.8, wake: 15.0, sway: 4.2, phase: 0.06, hue: 2.0, str: 0.86 },
  { x0: 0.21, yOff: 0.22, r: 6.4, wake: 19.0, sway: 3.6, phase: 0.41, hue: 2.8, str: 0.72 },
  { x0: 0.34, yOff: 0.13, r: 4.2, wake: 13.5, sway: 3.8, phase: 0.74, hue: 1.2, str: 0.88 },
  { x0: 0.49, yOff: 0.29, r: 5.6, wake: 17.5, sway: 4.4, phase: 0.18, hue: 2.2, str: 0.80 },
  { x0: 0.63, yOff: 0.08, r: 4.4, wake: 14.0, sway: 3.5, phase: 0.57, hue: 3.4, str: 0.78 },
  { x0: 0.76, yOff: 0.25, r: 6.2, wake: 18.5, sway: 4.0, phase: 0.83, hue: 1.8, str: 0.74 },
  { x0: 0.90, yOff: 0.16, r: 4.6, wake: 14.5, sway: 3.8, phase: 0.32, hue: 3.8, str: 0.82 }
];

const UNDERGLASS_PRISM_GLINTS = [
  { x: 0.11, y: 0.28, r:  9.5, phase: 0.05, hue: 1.0, str: 0.88 },
  { x: 0.24, y: 0.72, r:  7.8, phase: 0.38, hue: 2.0, str: 0.76 },
  { x: 0.38, y: 0.36, r: 10.5, phase: 0.66, hue: 0.6, str: 0.90 },
  { x: 0.51, y: 0.78, r:  8.4, phase: 0.19, hue: 2.4, str: 0.78 },
  { x: 0.64, y: 0.24, r:  9.8, phase: 0.52, hue: 1.2, str: 0.86 },
  { x: 0.78, y: 0.64, r: 10.8, phase: 0.84, hue: 0.8, str: 0.92 },
  { x: 0.91, y: 0.34, r:  8.2, phase: 0.28, hue: 3.2, str: 0.80 },
  { x: 0.17, y: 0.54, r:  4.6, phase: 0.73, hue: 1.6, str: 0.72 },
  { x: 0.45, y: 0.16, r:  4.4, phase: 0.44, hue: 1.8, str: 0.70 },
  { x: 0.71, y: 0.86, r:  4.8, phase: 0.93, hue: 2.2, str: 0.74 },
  { x: 0.85, y: 0.82, r:  4.5, phase: 0.14, hue: 3.5, str: 0.72 }
];

/**
 * Единый генератор трёх режимов подстеклянных частиц ('bokeh' | 'embers' | 'prism').
 */
function generateLootboxBgGif(subtype, panelBgRgb, colors, anim) {
  const meta = getLootboxBgMeta(subtype);
  const W = meta.width;   // 320 (Retina 2x -> 160px)
  const H = meta.height;  // 176 (Retina 2x -> 88px)
  const totalPixels = W * H;
  const tau = Math.PI * 2;
  const frameCount = anim.bgFrames || 56;
  const bFactor = clamp((anim.bgIntensity || 100) / 100, 0.4, 1.5);

  const glassPalette = buildLootboxUnderGlassPalette(panelBgRgb, colors, bFactor);
  const encoder = new PureGifEncoder(W, H, glassPalette, {
    delayCs: LOOTBOX_BG_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const energyBuf = new Float32Array(totalPixels);
  const hueBuf = new Float32Array(totalPixels);
  const pixels = new Uint8Array(totalPixels);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    energyBuf.fill(0);
    hueBuf.fill(2.0);

    if (subtype === 'bokeh') {
      // Режим 1: «Золотое боке» — точное попадание в референс (три плана размытого боке в толще стекла)
      for (let i = 0; i < UNDERGLASS_BOKEH_LENSES.length; i++) {
        const p = UNDERGLASS_BOKEH_LENSES[i];
        const wave = 0.5 - 0.5 * Math.cos(theta - p.phase * tau);
        const env = 0.42 + 0.58 * wave;
        const cx = p.x0 * W + Math.sin(theta + p.phase * tau) * p.ox;
        const cy = p.y0 * H + Math.cos(theta + p.phase * tau) * p.oy;
        splatBlurredGlassDisc(energyBuf, hueBuf, W, H, cx, cy, p.r * (0.92 + 0.08 * wave), p.str * env, p.hue, true);
      }

      for (let i = 0; i < UNDERGLASS_BOKEH_DROPS.length; i++) {
        const p = UNDERGLASS_BOKEH_DROPS[i];
        const wave = 0.5 - 0.5 * Math.cos(theta - p.phase * tau);
        const env = 0.28 + 0.72 * wave;
        const cx = p.x0 * W + Math.sin(theta + p.phase * tau) * p.ox;
        const cy = p.y0 * H + Math.cos(theta + p.phase * tau) * p.oy;
        splatBlurredGlassDisc(energyBuf, hueBuf, W, H, cx, cy, p.r * (0.88 + 0.12 * wave), p.str * env, p.hue, true);
      }

      for (let i = 0; i < UNDERGLASS_BOKEH_MOTES.length; i++) {
        const p = UNDERGLASS_BOKEH_MOTES[i];
        const wave = 0.5 - 0.5 * Math.cos(theta - p.phase * tau);
        const env = 0.18 + 0.82 * Math.pow(wave, 1.35);
        const cx = p.x0 * W + Math.sin(theta + p.phase * tau) * p.ox;
        const cy = p.y0 * H + Math.cos(theta + p.phase * tau) * p.oy;
        splatBlurredGlassDisc(energyBuf, hueBuf, W, H, cx, cy, p.r * (0.84 + 0.16 * wave), p.str * env, p.hue, false);
      }
    } else if (subtype === 'embers') {
      // Режим 2: «Искры удачи» — мягкое донное свечение и медленно всплывающие размытые искры под стеклом
      splatBlurredGlassDisc(energyBuf, hueBuf, W, H, W * 0.28, H * 0.82, 42.0, 0.24 + 0.10 * Math.sin(theta), 2.6, false);
      splatBlurredGlassDisc(energyBuf, hueBuf, W, H, W * 0.78, H * 0.78, 46.0, 0.26 + 0.10 * Math.cos(theta), 3.6, false);

      const STEPS = 3;
      for (let c = 0; c < UNDERGLASS_EMBER_STREAMS.length; c++) {
        const col = UNDERGLASS_EMBER_STREAMS[c];
        for (let k = 0; k < STEPS; k++) {
          const uDown = (col.yOff + (k + phase) / STEPS) % 1;
          const uUp = 1 - uDown;
          const cy = (uUp * H + H) % H;
          const swayAng = uDown * tau * STEPS + col.phase * tau;
          const cx = (col.x0 * W + Math.sin(swayAng) * col.sway + W) % W;
          const breath = 0.45 + 0.55 * (0.5 - 0.5 * Math.cos(theta + (col.phase + k / STEPS) * tau));
          splatBlurredGlassEmber(energyBuf, hueBuf, W, H, cx, cy, col.r, col.wake, col.str * breath, col.hue);
        }
      }
    } else {
      // Режим 3: «Лучи триумфа» — плавные каустические волны света в матовом стекле + заблюренные звёздные блики
      for (let y = 0; y < H; y++) {
        const ny = y / H;
        const rowOff = y * W;
        for (let x = 0; x < W; x++) {
          const nx = x / W;
          let u = (nx - phase + ny * 1.0) % 1;
          if (u < 0) u += 1;

          const d1 = Math.min(Math.abs(u - 0.28), 1 - Math.abs(u - 0.28));
          const d2 = Math.min(Math.abs(u - 0.76), 1 - Math.abs(u - 0.76));

          if (d1 < 0.22) {
            const t1 = 1 - (d1 / 0.22) * (d1 / 0.22);
            accumulateGlassEnergy(energyBuf, hueBuf, rowOff + x, t1 * t1 * t1 * 0.34, 2.1);
          }
          if (d2 < 0.18) {
            const t2 = 1 - (d2 / 0.18) * (d2 / 0.18);
            accumulateGlassEnergy(energyBuf, hueBuf, rowOff + x, t2 * t2 * t2 * 0.28, 3.4);
          }
        }
      }

      for (let i = 0; i < UNDERGLASS_PRISM_GLINTS.length; i++) {
        const gl = UNDERGLASS_PRISM_GLINTS[i];
        let uWave = (gl.x - phase + gl.y * 1.0) % 1;
        if (uWave < 0) uWave += 1;
        const caustDist = Math.min(
          Math.min(Math.abs(uWave - 0.28), 1 - Math.abs(uWave - 0.28)),
          Math.min(Math.abs(uWave - 0.76), 1 - Math.abs(uWave - 0.76))
        );
        const caustBoost = Math.exp(-(caustDist * caustDist) / 0.018) * 0.45;
        const wave = 0.5 - 0.5 * Math.cos(theta - gl.phase * tau);
        const pulse = clamp01(0.18 + 0.58 * Math.pow(wave, 1.45) + caustBoost);
        const rNow = gl.r * (0.82 + 0.18 * pulse);

        if (gl.r >= 7.0) {
          splatBlurredGlassGlint(energyBuf, hueBuf, W, H, gl.x * W, gl.y * H, rNow, gl.str * pulse, gl.hue);
        } else {
          splatBlurredGlassDisc(energyBuf, hueBuf, W, H, gl.x * W, gl.y * H, rNow, gl.str * pulse, gl.hue, false);
        }
      }
    }

    flushGlassBuffersToPixels(energyBuf, hueBuf, pixels, totalPixels);
    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/* =========================================================================
   1B. СТУДИЙНАЯ 3D-ПАЛИТРА И 5 ВАРИАНТОВ 3D GIF-ИКОНОК С 2×2 SSAA
   ========================================================================= */

function buildLootboxStudioIconPalette(colors) {
  const palette = new Array(256);
  palette[0] = [0, 0, 0];

  const pureWhite = [255, 255, 255];
  const deepBody = lerpColor(colors.borderDarkRgb, [14, 8, 18], 0.42);
  const brightBody = lerpColor(colors.accentRgb, colors.shimmerRgb, 0.58);

  // 1..76: Брендовый корпус (глубокая тень -> borderDark -> accent -> тёплый блик -> белый)
  for (let i = 0; i < 76; i++) {
    const t = i / 75;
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

  // 77..148: Сатиновое золото лент, банта, короны и монет
  const goldDeep = lerpColor(colors.highlightRgb, [44, 24, 6], 0.68);
  const goldMid = lerpColor(colors.highlightRgb, [255, 198, 76], 0.35);
  const goldBright = lerpColor(goldMid, [255, 246, 206], 0.66);
  for (let i = 0; i < 72; i++) {
    const t = i / 71;
    let rgb;
    if (t <= 0.30) {
      rgb = lerpColor(goldDeep, goldMid, t / 0.30);
    } else if (t <= 0.74) {
      rgb = lerpColor(goldMid, goldBright, (t - 0.30) / 0.44);
    } else {
      rgb = lerpColor(goldBright, pureWhite, (t - 0.74) / 0.26);
    }
    palette[77 + i] = rgb;
  }

  // 149..184: Переходные золото-корпусные полутона для идеального 2x2 SSAA-сглаживания границ лент
  for (let i = 0; i < 36; i++) {
    const row = Math.floor(i / 6) / 5; // яркость
    const mix = (i % 6) / 5;           // баланс корпус <-> золото
    const cBody = lerpColor(colors.borderDarkRgb, brightBody, row);
    const cGold = lerpColor(goldDeep, goldBright, row);
    palette[149 + i] = lerpColor(cBody, cGold, mix);
  }

  // 185..224: Платина и грани бриллианта
  for (let i = 0; i < 40; i++) {
    const t = i / 39;
    palette[185 + i] = t < 0.45
      ? lerpColor([96, 112, 148], [192, 210, 240], t / 0.45)
      : lerpColor([192, 210, 240], pureWhite, (t - 0.45) / 0.55);
  }

  // 225..240: Бирюзово-сапфировые грани самоцветов
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    palette[225 + i] = t < 0.5
      ? lerpColor([14, 78, 118], [40, 188, 242], t / 0.5)
      : lerpColor([40, 188, 242], [230, 252, 255], (t - 0.5) / 0.5);
  }

  // 241..255: Изумрудные кабошоны
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    palette[241 + i] = t < 0.5
      ? lerpColor([12, 68, 44], [32, 192, 118], t / 0.5)
      : lerpColor([32, 192, 118], [226, 255, 240], (t - 0.5) / 0.5);
  }

  return palette;
}

/**
 * Создаёт быстрый 6-битный RGB LUT (64×64×64) для мгновенного маппинга 2×2 SSAA RGB-цветов в студийную палитру.
 */
function createStudioPaletteLut(palette) {
  const lut = new Uint8Array(262144);
  const ready = new Uint8Array(262144);

  return (r, g, b) => {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    if (ready[key]) return lut[key];

    const cr = (r & 0xFC) | 2;
    const cg = (g & 0xFC) | 2;
    const cb = (b & 0xFC) | 2;
    let bestIdx = 1;
    let bestDist = 1e9;

    for (let i = 1; i < 256; i++) {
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

function samplePaletteRampRgb(palette, startIdx, count, t) {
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
        const rgb = samplePaletteRampRgb(palette, 77, 72, lum);
        pixels[py * W + px] = mapRgb(rgb[0], rgb[1], rgb[2]);
      }
    }
  }
}

/**
 * Аналитическое пересечение ортографического 3D-луча P(t) = O + t·V (где Vx,Vy,Vz > 0, большее t ближе к камере)
 * с выровненным параллелепипедом [x0,x1]×[y0,y1]×[z0,z1].
 * Возвращает null или { t, px, py, pz, face: 0(TOP)|1(LEFT_Z)|2(RIGHT_X) }.
 */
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

/**
 * Шейдер 2D-проекции скульптурного золотого 3D-банта на макушке подарка (две объёмные петли, узелок и кончики ленты).
 */
function evalSculptedGoldBow(u, vTop, breath, sheenShift, palette) {
  // Короткие скошенные хвостики ленты под петлями
  const tailL = Math.abs((u + 7.5) * 0.62 + (vTop + 2.5) * 0.78) <= 2.3 && u >= -15.5 && u <= -2.0 && vTop >= -8.5 && vTop <= 1.0;
  const tailR = Math.abs((u - 7.5) * 0.62 - (vTop + 2.5) * 0.78) <= 2.3 && u >= 2.0 && u <= 15.5 && vTop >= -8.5 && vTop <= 1.0;

  // Центральный объёмный узелок банта
  const kx = u / 4.8;
  const ky = (vTop - 2.6) / 4.2;
  const knotSq = kx * kx + ky * ky;
  if (knotSq <= 1.0) {
    const kz = Math.sqrt(Math.max(0.05, 1 - knotSq));
    const diff = clamp01(-kx * 0.35 + ky * 0.42 + kz * 0.82);
    const spec = Math.exp(-((kx + 0.32) * (kx + 0.32) + (ky - 0.34) * (ky - 0.34)) * 7.5) * 0.65;
    return samplePaletteRampRgb(palette, 77, 72, 0.24 + diff * 0.52 + spec + 0.08 * breath);
  }

  // Две наклонные объёмные атласные петли (левая и правая)
  for (let side = -1; side <= 1; side += 2) {
    const dx = u - side * 10.6;
    const dy = vTop - 5.2;
    const ang = side * 0.36;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const rx = (dx * ca + dy * sa) / 9.2;
    const ry = (-dx * sa + dy * ca) / 5.6;
    const r = Math.sqrt(rx * rx + ry * ry);

    if (r <= 1.04) {
      // Тёмная внутренняя ложбинка петли для реалистичного 3D-объёма
      if (r < 0.40) {
        const innerShade = 0.08 + (r / 0.40) * 0.16;
        return samplePaletteRampRgb(palette, 77, 72, innerShade);
      }
      // Выпуклая трубчатая стенка атласной ленты
      const tubeU = (r - 0.72) / 0.32; // -1..+1 по сечению ленты
      const tubeNz = Math.sqrt(Math.max(0.05, 1 - Math.min(1, tubeU * tubeU)));
      const upperLight = clamp01(0.50 + ry * 0.42 - side * rx * 0.18);
      const diag = (u - sheenShift) / 11.0;
      const satinSweep = Math.exp(-(diag * diag)) * 0.36;
      const spec = Math.pow(tubeNz, 3.2) * upperLight * 0.48;
      return samplePaletteRampRgb(palette, 77, 72, 0.20 + tubeNz * 0.34 + upperLight * 0.26 + spec + satinSweep);
    }
  }

  if (tailL || tailR) {
    const tShade = tailL ? 0.48 : 0.34;
    return samplePaletteRampRgb(palette, 77, 72, tShade + 0.10 * breath);
  }

  return null;
}

/**
 * Шейдер 3D чеканной монеты (возвращает RGB-массив или null).
 */
function evalCoin3DRgb(px, py, cx, cy, R, rimDepth, lightTiltX, sheenShift, palette) {
  const dx = px - cx;
  const ry = R * 0.88;
  const dy = py - cy;

  const faceNormSq = (dx * dx) / (R * R) + (dy * dy) / (ry * ry);
  if (faceNormSq <= 1.0) {
    const rNorm = Math.sqrt(faceNormSq);
    const nx = dx / R;
    const ny = dy / ry;
    const diag = (nx * 0.72 + ny * 0.52) - sheenShift;
    const metalSweep = Math.exp(-(diag * diag) / 0.16) * 0.58;
    const baseTilt = clamp01(0.54 + nx * lightTiltX * 0.85 - ny * 0.36);

    if (rNorm >= 0.76) {
      const bevel = Math.sin(((rNorm - 0.76) / 0.24) * Math.PI);
      const topGlint = (ny < -0.52 && rNorm > 0.85) ? 0.26 : 0;
      return samplePaletteRampRgb(palette, 77, 72, 0.26 + baseTilt * 0.42 + bevel * 0.24 + metalSweep * 0.72 + topGlint);
    }

    const starVal = fourPointStarField(dx, dy, R * 0.48, ry * 0.48);
    if (starVal > 0.08) {
      const emboss = clamp01(0.42 + (-nx * 0.35 - ny * 0.45) + starVal * 0.65);
      return samplePaletteRampRgb(palette, 77, 72, 0.34 + emboss * 0.44 + metalSweep * 0.82);
    }

    const recessShadow = (ny < 0 && rNorm > 0.64) ? 0.14 : 0;
    return samplePaletteRampRgb(palette, 77, 72, 0.18 + baseTilt * 0.44 + metalSweep * 0.76 - recessShadow);
  }

  if (Math.abs(dx) <= R && dy > 0) {
    const edgeBottomY = Math.sqrt(Math.max(0, 1 - (dx * dx) / (R * R))) * ry;
    if (dy >= edgeBottomY && dy <= edgeBottomY + rimDepth) {
      const reed = 0.5 + 0.5 * Math.cos(dx * 1.65);
      const cylShade = clamp01(0.52 + (dx / R) * lightTiltX);
      return samplePaletteRampRgb(palette, 77, 72, 0.10 + cylShade * 0.34 + reed * 0.18);
    }
  }

  return null;
}

/**
 * Генератор 5 вариантов студийных 3D GIF-иконок 112×112 → 52×52px (20 FPS, 2×2 SSAA-сглаживание):
 * 'lootbox' | 'chest' | 'crown' | 'diamond' | 'coins'.
 */
function generateLootboxIcon112x112Gif(colors, anim) {
  const W = 112;
  const H = 112;
  const tau = Math.PI * 2;
  const frameCount = anim.iconFrames || 54;
  const iconKind = anim.iconKind || 'lootbox';
  const ampScale = anim.motionScale || 1.0;

  const studioPalette = buildLootboxStudioIconPalette(colors);
  const mapRgb = createStudioPaletteLut(studioPalette);

  const encoder = new PureGifEncoder(W, H, studioPalette, {
    delayCs: LOOTBOX_ICON_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);
  const subOffsets = [-0.25, 0.25];

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const breath = 0.5 - 0.5 * cosT;
    pixels.fill(0);

    // Предрасчёт параметров камеры и анимации кадра для 2×2 SSAA-сэмплера
    const floatY = -2.4 * ampScale * sinT;
    const yaw = 0.69 + 0.068 * ampScale * sinT; // ~39.5° ± 4° живой 3D-поворот изометрии
    const pitch = 0.43;                         // ~24.6° угол обзора сверху
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const Vx = cosP * sinY;
    const Vy = sinP;
    const Vz = cosP * cosY;
    const invVx = 1 / Vx;
    const invVy = 1 / Vy;
    const invVz = 1 / Vz;

    const Ex_x = cosY;
    const Ex_z = -sinY;
    const Ey_x = -sinP * sinY;
    const Ey_y = cosP;
    const Ey_z = -sinP * cosY;

    const lidLift = 1.9 * ampScale * Math.pow(breath, 1.35);
    const sheenShift = -36 + phase * 72;

    let sampleSubpixelRgb;

    if (iconKind === 'lootbox') {
      // 3D Изометрический подарок как на референсе: корпус + нависающая крышка + атласные золотые ленты + 3D бант
      const cx = 56.0;
      const cy = 62.5 + floatY;
      const bHalf = 21.0;
      const bY0 = -23.0;
      const bY1 = 8.5;
      const lHalf = 23.4;
      const lY0 = 8.5 + lidLift;
      const lY1 = 17.6 + lidLift;
      const ribHalf = 4.6;

      const bowScreenY = cy - (lY1 * Ey_y);

      sampleSubpixelRgb = (sx, sy) => {
        const u = sx - cx;
        const v = -(sy - cy);

        // 1. Проверка скульптурного 3D-банта на крышке (выше плоскости крышки)
        const vBow = -(sy - bowScreenY);
        if (vBow >= -7.5 && vBow <= 12.5 && Math.abs(u) <= 21.5) {
          const bowRgb = evalSculptedGoldBow(u, vBow, breath, sheenShift, studioPalette);
          if (bowRgb && vBow > -2.2) return bowRgb;
        }

        const Ox = u * Ex_x + v * Ey_x;
        const Oy = v * Ey_y;
        const Oz = u * Ex_z + v * Ey_z;

        const hitLid = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -lHalf, lHalf, lY0, lY1, -lHalf, lHalf);
        const hitBase = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -bHalf, bHalf, bY0, bY1, -bHalf, bHalf);

        // Если хвостик банта лежит поверх верхней грани крышки
        if (hitLid && hitLid.face === 0 && vBow >= -8.5 && vBow <= 1.5 && Math.abs(u) <= 16.0) {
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

        // Тёплая золотая щель сокровищ при лёгком приоткрытии крышки
        if (!hit && lidLift > 0.35) {
          const hitGlow = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -bHalf + 1.2, bHalf - 1.2, bY1, lY0, -bHalf + 1.2, bHalf - 1.2);
          if (hitGlow) {
            return samplePaletteRampRgb(studioPalette, 77, 72, 0.78 + 0.20 * breath);
          }
        }

        if (!hit) return null;

        const halfRef = isLid ? lHalf : bHalf;
        const onRibbon = (hit.face === 0)
          ? (Math.abs(hit.px) <= ribHalf || Math.abs(hit.pz) <= ribHalf)
          : (hit.face === 1 ? Math.abs(hit.px) <= ribHalf : Math.abs(hit.pz) <= ribHalf);

        // Базовое студийное освещение граней: верхняя самая светлая, левая тёплая, правая контрастно-теневая
        let faceLit;
        if (hit.face === 0) {
          const topGrad = clamp01(0.55 + (hit.pz - hit.px) / (halfRef * 4.2));
          const bowAO = Math.exp(-((hit.px * hit.px + hit.pz * hit.pz) / 145.0)) * 0.20;
          faceLit = 0.56 + topGrad * 0.24 - bowAO;
        } else if (hit.face === 1) {
          const hGrad = clamp01(0.5 + hit.px / (halfRef * 2.2));
          const vGrad = isLid ? 0.12 : clamp01((hit.py - bY0) / (bY1 - bY0)) * 0.14;
          faceLit = 0.44 + hGrad * 0.16 + vGrad;
        } else {
          const hGrad = clamp01(0.5 + hit.pz / (halfRef * 2.2));
          faceLit = 0.20 + hGrad * 0.14;
        }

        // Мягкая тень под нависающим козырьком крышки на стенках коробки
        if (!isLid && hit.face !== 0) {
          const distUnderLid = lY0 - hit.py;
          if (distUnderLid >= 0 && distUnderLid < 6.5) {
            faceLit -= (1 - distUnderLid / 6.5) * 0.22;
          }
        }

        // Ювелирная фаска на переднем вертикальном ребре и верхней кромке крышки
        const edgeDistXZ = Math.min(Math.abs(halfRef - hit.px), Math.abs(halfRef - hit.pz));
        const frontRidge = (hit.px > halfRef - 2.2 && hit.pz > halfRef - 2.2) ? 0.16 : 0;
        const topRimBevel = (isLid && hit.face !== 0 && hit.py > lY1 - 1.6) ? 0.14 : (edgeDistXZ < 1.1 && hit.face === 0 ? 0.10 : 0);

        const diagSweep = ((u * 0.72 + v * 0.45) - sheenShift) / 16.0;
        const sheen = Math.exp(-(diagSweep * diagSweep)) * (onRibbon ? 0.34 : 0.15);

        if (onRibbon) {
          const ribEdge = hit.face === 0
            ? Math.min(Math.abs(Math.abs(hit.px) - ribHalf), Math.abs(Math.abs(hit.pz) - ribHalf))
            : (hit.face === 1 ? Math.abs(Math.abs(hit.px) - ribHalf) : Math.abs(Math.abs(hit.pz) - ribHalf));
          const ribTrim = ribEdge < 0.9 ? 0.12 : 0;
          return samplePaletteRampRgb(studioPalette, 77, 72, clamp01(faceLit * 0.92 + 0.10 + ribTrim + frontRidge * 0.6 + sheen));
        }

        return samplePaletteRampRgb(studioPalette, 1, 76, clamp01(faceLit + frontRidge + topRimBevel + sheen));
      };
    } else if (iconKind === 'chest') {
      // 3D Изометрический VIP-сундук с бочкообразной крышкой, коваными золотыми полосами и замком
      const cx = 56.0;
      const cy = 61.5 + floatY;
      const cHalfX = 20.5;
      const cHalfZ = 23.5;
      const baseY0 = -21.5;
      const baseY1 = 3.5;
      const lidGap = 2.6 * ampScale * Math.pow(breath, 1.3);

      sampleSubpixelRgb = (sx, sy) => {
        const u = sx - cx;
        const v = -(sy - cy);
        const Ox = u * Ex_x + v * Ey_x;
        const Oy = v * Ey_y;
        const Oz = u * Ex_z + v * Ey_z;

        const hitBase = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -cHalfX, cHalfX, baseY0, baseY1, -cHalfZ, cHalfZ);
        const hitLidBox = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -cHalfX - 0.8, cHalfX + 0.8, baseY1 + lidGap, baseY1 + lidGap + 17.5, -cHalfZ - 0.8, cHalfZ + 0.8);

        // Проверка арочного свода крышки (цилиндр вдоль оси Z: высота зависит от X)
        let validLid = null;
        if (hitLidBox) {
          const archNormX = clamp(hitLidBox.px / (cHalfX + 0.8), -1, 1);
          const archTopY = baseY1 + lidGap + 6.5 + 10.5 * Math.sqrt(Math.max(0, 1 - archNormX * archNormX * 0.82));
          if (hitLidBox.py <= archTopY) {
            validLid = hitLidBox;
            validLid.archTopY = archTopY;
          }
        }

        // Золотая накладка замка на левой-передней грани (z = cHalfZ)
        const hitLock = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -4.5, 4.5, baseY1 - 6.5, baseY1 + 3.2, cHalfZ - 0.5, cHalfZ + 1.8);
        if (hitLock && (!validLid || hitLock.t >= validLid.t)) {
          const isKeyhole = Math.abs(hitLock.px) <= 1.1 && hitLock.py >= baseY1 - 4.2 && hitLock.py <= baseY1 + 0.4;
          return isKeyhole
            ? samplePaletteRampRgb(studioPalette, 1, 76, 0.06)
            : samplePaletteRampRgb(studioPalette, 77, 72, 0.58 + 0.22 * breath);
        }

        let hit = null;
        let isLid = false;
        if (validLid && (!hitBase || validLid.t >= hitBase.t)) {
          hit = validLid;
          isLid = true;
        } else if (hitBase) {
          hit = hitBase;
        }

        if (!hit && lidGap > 0.4) {
          const hitTreasure = intersectOrthoBox(Ox, Oy, Oz, invVx, invVy, invVz, Vx, Vy, Vz, -cHalfX + 1.5, cHalfX - 1.5, baseY1, baseY1 + lidGap + 0.8, -cHalfZ + 1.5, cHalfZ - 1.5);
          if (hitTreasure) {
            return samplePaletteRampRgb(studioPalette, 77, 72, 0.80 + 0.20 * breath);
          }
        }

        if (!hit) return null;

        const diagSweep = ((u * 0.7 + v * 0.45) - sheenShift) / 17.0;
        const sheen = Math.exp(-(diagSweep * diagSweep)) * 0.26;

        const isGoldBand = Math.abs(Math.abs(hit.pz) - 12.5) <= 2.6
          || Math.abs(hit.pz) >= cHalfZ - 2.6
          || Math.abs(hit.px) >= cHalfX - 2.4
          || (!isLid && (hit.py <= baseY0 + 2.4 || hit.py >= baseY1 - 1.8))
          || (isLid && hit.py <= baseY1 + lidGap + 2.0);

        let lit;
        if (isLid) {
          const domeShade = clamp01(0.64 - (hit.px / (cHalfX * 2.1)) + (hit.py - (baseY1 + lidGap)) / 24.0);
          lit = hit.face === 2 ? 0.26 + domeShade * 0.25 : 0.34 + domeShade * 0.42;
        } else {
          const plankLine = (!isGoldBand && (Math.abs(hit.py - (baseY0 + 8.5)) < 0.65 || Math.abs(hit.py - (baseY0 + 16.5)) < 0.65)) ? 0.12 : 0;
          lit = (hit.face === 1 ? 0.50 : (hit.face === 2 ? 0.24 : 0.62)) - plankLine;
        }

        return isGoldBand
          ? samplePaletteRampRgb(studioPalette, 77, 72, clamp01(lit * 0.95 + 0.12 + sheen * 1.1))
          : samplePaletteRampRgb(studioPalette, 1, 76, clamp01(lit + sheen * 0.6));
      };
    } else if (iconKind === 'crown') {
      // 3D Королевская корона с 2×2 SSAA, 5 шпилями, жемчужинами и самоцветами
      const cx = 56.0;
      const cy = 60.0 + floatY;
      const tilt = 0.058 * ampScale * Math.sin(theta - 0.45);
      const cosA = Math.cos(tilt);
      const sinA = Math.sin(tilt);
      const lightTiltX = -0.36 - sinT * 0.24;

      const spires = [
        { x: -26.5, tipY: -11.0, rBall: 3.5 },
        { x: -13.8, tipY: -19.0, rBall: 3.9 },
        { x:   0.0, tipY: -25.0, rBall: 4.6 },
        { x:  13.8, tipY: -19.0, rBall: 3.9 },
        { x:  26.5, tipY: -11.0, rBall: 3.5 }
      ];
      const gems = [
        { x: -16.5, y: 17.8, rx: 3.4, ry: 4.0, kind: 'emerald' },
        { x:   0.0, y: 17.8, rx: 4.7, ry: 5.5, kind: 'brand' },
        { x:  16.5, y: 17.8, rx: 3.4, ry: 4.0, kind: 'cyan' }
      ];

      sampleSubpixelRgb = (sx, sy) => {
        const dx0 = sx - cx;
        const dy0 = sy - cy;
        const lx = dx0 * cosA - dy0 * sinA;
        const ly = dx0 * sinA + dy0 * cosA;
        if (Math.abs(lx) > 35 || ly < -31 || ly > 29) return null;

        const sheenD = (lx - sheenShift) / 10.5;
        const metalSheen = Math.exp(-(sheenD * sheenD)) * 0.48;

        for (let s = 0; s < spires.length; s++) {
          const sp = spires[s];
          const bdx = lx - sp.x;
          const bdy = ly - sp.tipY;
          const rSq = bdx * bdx + bdy * bdy;
          if (rSq <= sp.rBall * sp.rBall) {
            const nx = bdx / sp.rBall;
            const ny = bdy / sp.rBall;
            const nz = Math.sqrt(Math.max(0.05, 1 - rSq / (sp.rBall * sp.rBall)));
            const diff = clamp01(nx * lightTiltX - ny * 0.45 + nz * 0.80);
            const spec = Math.exp(-((nx + 0.34) * (nx + 0.34) + (ny + 0.34) * (ny + 0.34)) * 8.0) * 0.78;
            return samplePaletteRampRgb(studioPalette, 77, 72, 0.24 + diff * 0.52 + spec);
          }
        }

        for (let g = 0; g < gems.length; g++) {
          const gm = gems[g];
          const gnx = (lx - gm.x) / gm.rx;
          const gny = (ly - gm.y) / gm.ry;
          const gSq = gnx * gnx + gny * gny;
          if (gSq <= 1.28) {
            if (gSq > 1.0) {
              return samplePaletteRampRgb(studioPalette, 77, 72, 0.45 + metalSheen * 0.6);
            }
            const gnz = Math.sqrt(Math.max(0.05, 1 - gSq));
            const gDiff = clamp01(gnx * lightTiltX - gny * 0.42 + gnz * 0.82);
            const gSpec = Math.exp(-((gnx + 0.34) * (gnx + 0.34) + (gny + 0.34) * (gny + 0.34)) * 8.5) * 0.85;
            const val = clamp01(0.18 + gDiff * 0.56 + gSpec);
            if (gm.kind === 'emerald') return samplePaletteRampRgb(studioPalette, 241, 15, val);
            if (gm.kind === 'cyan') return samplePaletteRampRgb(studioPalette, 225, 16, val);
            return samplePaletteRampRgb(studioPalette, 1, 76, val);
          }
        }

        const bandCurve = 1.8 * (1 - Math.pow(lx / 29.0, 2));
        const bandTop = 10.2 + bandCurve * 0.4;
        const bandBot = 25.0 + bandCurve;
        if (Math.abs(lx) <= 28.5 && ly >= bandTop && ly <= bandBot) {
          const cylNx = lx / 28.5;
          const cylNz = Math.sqrt(Math.max(0.08, 1 - cylNx * cylNx));
          const cylDiff = clamp01(cylNx * lightTiltX + cylNz * 0.82);
          const isRim = (ly <= bandTop + 2.8) || (ly >= bandBot - 2.8);
          const bead = isRim ? 0.10 * Math.cos(lx * 1.35) : 0;
          return samplePaletteRampRgb(studioPalette, 77, 72, (isRim ? 0.24 : 0.15) + cylDiff * 0.48 + bead + metalSheen * 0.78);
        }

        if (ly < 11.8 && ly >= -25.5) {
          for (let s = 0; s < spires.length; s++) {
            const sp = spires[s];
            if (ly < sp.tipY) continue;
            const hProg = clamp01((ly - sp.tipY) / (11.8 - sp.tipY));
            const halfW = 1.3 + Math.pow(hProg, 1.25) * (s === 2 ? 9.4 : 7.6);
            const centerAtY = sp.x * (0.84 + 0.16 * (1 - hProg));
            const distFromCenter = lx - centerAtY;
            if (Math.abs(distFromCenter) <= halfW) {
              const bestVal = 1 - Math.abs(distFromCenter) / halfW;
              const facet = distFromCenter < 0 ? 0.78 : 0.36;
              const ridge = bestVal > 0.80 ? 0.20 : 0;
              return samplePaletteRampRgb(studioPalette, 77, 72, 0.18 + facet * 0.50 + ridge + metalSheen * 0.80);
            }
          }
        }

        return null;
      };
    } else if (iconKind === 'diamond') {
      // 3D Кристалл бриллиантовой огранки с 2×2 SSAA и живой дисперсией граней
      const cx = 56.0;
      const cy = 55.5 + floatY;
      const tilt = 0.068 * ampScale * cosT;
      const cosA = Math.cos(tilt);
      const sinA = Math.sin(tilt);
      const lightX = Math.sin(theta) * 0.72;
      const lightY = -0.48;

      const tableY = -23.0;
      const girdleY = -7.0;
      const culetY = 31.0;
      const tableHw = 17.8;
      const girdleHw = 33.5;

      sampleSubpixelRgb = (sx, sy) => {
        const dx0 = sx - cx;
        const dy0 = sy - cy;
        const lx = dx0 * cosA - dy0 * sinA;
        const ly = dx0 * sinA + dy0 * cosA;
        if (ly < tableY || ly > culetY) return null;

        const isCrown = ly <= girdleY;
        const curHw = isCrown
          ? tableHw + ((ly - tableY) / (girdleY - tableY)) * (girdleHw - tableHw)
          : girdleHw * (1 - (ly - girdleY) / (culetY - girdleY));
        if (curHw <= 0.35 || Math.abs(lx) > curHw) return null;

        const u = lx / curHw;
        let onRidge = Math.abs(ly - girdleY) <= 0.9 || Math.abs(u) >= 0.95;
        let fnx = 0;
        let fny = -0.35;
        let facetKind = 0;

        if (isCrown) {
          const cProg = (ly - tableY) / (girdleY - tableY);
          const tableLimit = 0.56 * (1 - 0.18 * cProg);
          if (Math.abs(u) <= tableLimit && ly <= tableY + 11.5) {
            fnx = 0.08; fny = -0.55; facetKind = 0;
            onRidge = onRidge || Math.abs(Math.abs(u) - tableLimit) < 0.04 || ly <= tableY + 1.0 || Math.abs(ly - (tableY + 11.5)) < 0.8;
          } else if (u < -0.52) {
            fnx = -0.76; fny = -0.32; facetKind = 1;
            if (Math.abs(u + 0.52) < 0.038) onRidge = true;
          } else if (u < 0) {
            fnx = -0.32; fny = -0.45; facetKind = 2;
            if (Math.abs(u) < 0.032) onRidge = true;
          } else if (u < 0.52) {
            fnx = 0.32; fny = -0.45; facetKind = 0;
            if (Math.abs(u - 0.52) < 0.038) onRidge = true;
          } else {
            fnx = 0.76; fny = -0.32; facetKind = 1;
          }
        } else {
          if (u < -0.46) {
            fnx = -0.68; fny = 0.28; facetKind = 1;
            if (Math.abs(u + 0.46) < 0.042) onRidge = true;
          } else if (u < 0) {
            fnx = 0.26; fny = 0.18; facetKind = 0;
            if (Math.abs(u) < 0.035) onRidge = true;
          } else if (u < 0.46) {
            fnx = -0.26; fny = 0.18; facetKind = 2;
            if (Math.abs(u - 0.46) < 0.042) onRidge = true;
          } else {
            fnx = 0.68; fny = 0.28; facetKind = 3;
          }
        }

        const fnz = Math.sqrt(Math.max(0.1, 1 - fnx * fnx - fny * fny));
        const dot = clamp01(fnx * lightX + fny * lightY + fnz * 0.78);
        const fireFlash = Math.pow(dot, 4.2) * 0.64;
        const val = clamp01(0.22 + dot * 0.54 + fireFlash + (onRidge ? 0.28 : 0));

        if (onRidge || fireFlash > 0.36) return samplePaletteRampRgb(studioPalette, 185, 40, clamp01(val + 0.18));
        if (facetKind === 1) return samplePaletteRampRgb(studioPalette, 1, 76, 0.28 + val * 0.68);
        if (facetKind === 2) return samplePaletteRampRgb(studioPalette, 225, 16, 0.26 + val * 0.70);
        if (facetKind === 3) return samplePaletteRampRgb(studioPalette, 77, 72, 0.32 + val * 0.65);
        return samplePaletteRampRgb(studioPalette, 185, 40, val);
      };
    } else {
      // 'coins': Каскад из трёх чеканных 3D золотых монет с 2×2 SSAA
      const bobBackL = -2.8 * ampScale * Math.sin(theta - 1.15);
      const bobBackR = -3.0 * ampScale * Math.sin(theta - 2.30);
      const bobFront = -3.6 * ampScale * sinT;

      const coinDefs = [
        { cx: 56.0, cy: 67.5 + bobFront, R: 23.8, rim: 4.6, tilt: -0.38 - sinT * 0.18, sheen: -0.75 + phase * 1.5 },
        { cx: 77.5, cy: 45.5 + bobBackR, R: 19.5, rim: 3.6, tilt: -0.30, sheen: -0.7 + ((phase + 0.66) % 1) * 1.4 },
        { cx: 34.5, cy: 49.5 + bobBackL, R: 19.5, rim: 3.6, tilt: -0.45, sheen: -0.7 + ((phase + 0.33) % 1) * 1.4 }
      ];

      sampleSubpixelRgb = (sx, sy) => {
        for (let c = 0; c < coinDefs.length; c++) {
          const cd = coinDefs[c];
          const rgb = evalCoin3DRgb(sx, sy, cd.cx, cd.cy, cd.R, cd.rim, cd.tilt, cd.sheen, studioPalette);
          if (rgb) return rgb;
        }
        return null;
      };
    }

    // Рендер 112×112 с честным 2×2 SSAA (усредняются только попавшие субпиксели -> гладкие грани без тёмной каймы)
    for (let y = 8; y < H - 4; y++) {
      for (let x = 8; x < W - 8; x++) {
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

    // Деликатные ювелирные искорки вокруг 3D-иконки (в точности как на референсе)
    const p1 = Math.pow(breath, 1.55);
    const p2 = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.38), 1.55);
    const p3 = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.71), 1.65);

    splatCrispStudioSparkle(pixels, W, H, 31.0, 21.0 + floatY * 0.4, 5.4 * (0.45 + 0.55 * p1), p1, studioPalette, mapRgb);
    splatCrispStudioSparkle(pixels, W, H, 18.0, 56.0 + floatY * 0.3, 4.4 * (0.45 + 0.55 * p2), p2, studioPalette, mapRgb);
    splatCrispStudioSparkle(pixels, W, H, 88.0, 30.0 + floatY * 0.4, 4.8 * (0.45 + 0.55 * p3), p3, studioPalette, mapRgb);

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/* =========================================================================
   2. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
   ========================================================================= */

/**
 * Подбирает контрастный тёпло-золотой оттенок декора/лент/боке для пресета проекта:
 * если в проекте highlightColor совпадает с красным/синим/зелёным accentColor (например N1Bet, N1, SlotLords),
 * возвращает благородное тёплое золото #FFC857 (как на референсе), чтобы ленты на подарке и шкала не сливались.
 */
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
    schemaVer: 2,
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

  // Цвет матовой стеклянной панели ступеней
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
    ? lerpColor(highlightRgb, [145, 112, 54], 0.35)
    : lerpColor(panelRgb, highlightRgb, 0.62);
  const barGoldRgb = isLightSurface
    ? highlightRgb
    : lerpColor(highlightRgb, [255, 226, 156], 0.28);

  const targetNodeRingHex = isLightSurface
    ? deriveSolidTintHex(rawAccentHex, '#FFFFFF', 0.45)
    : deriveSolidTintHex(rawAccentHex, '#FFE4CC', 0.52);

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
    goldNodeGlow: rgbaString(highlightRgb, isLightSurface ? 0.24 : 0.42),
    accentNodeGlow: rgbaString(accentRgb, isLightSurface ? 0.32 : 0.62),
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

/**
 * Вычисляет RGB-цвет заполненной шкалы в позиции t in [0..1] (бронзовое золото -> яркое золото -> акцентный финал).
 */
function evalLootboxBarRgbAt(t, pal) {
  const ct = clamp01(t);
  if (ct <= 0.50) {
    return lerpColor(pal.barStartRgb, pal.barGoldRgb, ct / 0.50);
  }
  return lerpColor(pal.barGoldRgb, pal.accentRgb, (ct - 0.50) / 0.50);
}

/**
 * Строит табличную капсульную шкалу со светящимися круглыми узлами под каждым шагом (100% без position: absolute,
 * совместимо с Gmail Web/Mobile, Apple Mail и JSON-вебхуками Inbox).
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

    // 1. Левый полусегмент дорожки до узла
    let leftDivHtml;
    if (isFirst) {
      leftDivHtml = `<div${recessClsAttr} style="height: ${barH}px; margin-left: 4px; ${recessCss} border-radius: 999px 0 0 999px; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else if (idx <= targetIdx) {
      const t0 = (idx - 0.5) / denom;
      const t1 = idx / denom;
      const c0 = rgbToHex(evalLootboxBarRgbAt(t0, pal));
      const c1 = rgbToHex(evalLootboxBarRgbAt(t1, pal));
      const cMid = rgbToHex(evalLootboxBarRgbAt((t0 + t1) * 0.5, pal));
      leftDivHtml = `<div style="height: ${barH}px; background-color: ${cMid}; background-image: linear-gradient(90deg, ${c0} 0%, ${c1} 100%); font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else {
      leftDivHtml = `<div${recessClsAttr} style="height: ${barH}px; ${recessCss} font-size: 0; line-height: 0;">&nbsp;</div>`;
    }

    // 2. Центральный круглый узел шага
    let nodeDivHtml;
    if (isTarget) {
      const corePx = isCompactInbox ? 6 : 7;
      nodeDivHtml = `<div style="width: ${corePx}px; min-width: ${corePx}px; height: ${corePx}px; border-radius: 999px; ${surfaceBgStyle(pal.accentHex, lockSurface)} border: 2px solid ${pal.targetNodeRingHex}; box-shadow: 0 0 8px ${pal.accentNodeGlow}; margin: 0 auto; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else if (isReached) {
      const tNode = targetIdx > 0 ? (idx / denom) : 0;
      const baseNodeRgb = evalLootboxBarRgbAt(Math.min(0.72, tNode * 0.85), pal);
      const coreHex = rgbToHex(lerpColor(baseNodeRgb, [255, 244, 204], 0.34));
      const rimHex = rgbToHex(lerpColor(baseNodeRgb, hexToRgb(pal.panelBgHex), 0.42));
      const corePx = isCompactInbox ? 5 : 6;
      nodeDivHtml = `<div style="width: ${corePx}px; min-width: ${corePx}px; height: ${corePx}px; border-radius: 999px; ${surfaceBgStyle(coreHex, lockSurface)} border: 1.5px solid ${rimHex}; box-shadow: 0 0 6px ${pal.goldNodeGlow}; margin: 0 auto; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else {
      const corePx = isCompactInbox ? 5 : 6;
      nodeDivHtml = `<div style="width: ${corePx}px; min-width: ${corePx}px; height: ${corePx}px; border-radius: 999px; ${surfaceBgStyle(pal.panelBgHex, lockSurface)} border: 1.5px solid ${pal.trackRecessHex}; margin: 0 auto; font-size: 0; line-height: 0;">&nbsp;</div>`;
    }

    // 3. Правый полусегмент дорожки после узла
    let rightDivHtml;
    if (isLast) {
      rightDivHtml = `<div${recessClsAttr} style="height: ${barH}px; margin-right: 4px; ${recessCss} border-radius: 0 999px 999px 0; font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else if (idx < targetIdx) {
      const t0 = idx / denom;
      const t1 = (idx + 0.5) / denom;
      const c0 = rgbToHex(evalLootboxBarRgbAt(t0, pal));
      const c1 = rgbToHex(evalLootboxBarRgbAt(t1, pal));
      const cMid = rgbToHex(evalLootboxBarRgbAt((t0 + t1) * 0.5, pal));
      rightDivHtml = `<div style="height: ${barH}px; background-color: ${cMid}; background-image: linear-gradient(90deg, ${c0} 0%, ${c1} 100%); font-size: 0; line-height: 0;">&nbsp;</div>`;
    } else {
      rightDivHtml = `<div${recessClsAttr} style="height: ${barH}px; ${recessCss} font-size: 0; line-height: 0;">&nbsp;</div>`;
    }

    const nodeTdW = isTarget ? (isCompactInbox ? 10 : 11) : (isCompactInbox ? 8 : 9);

    cellsHtml.push(`<td width="${colPct}%" valign="middle" style="width: ${colPct}%; padding: 0; vertical-align: middle;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse;"><tr><td width="50%" valign="middle" style="width: 50%; padding: 0; vertical-align: middle; font-size: 0; line-height: 0;">${leftDivHtml}</td><td width="${nodeTdW}" align="center" valign="middle" style="width: ${nodeTdW}px; padding: 0; vertical-align: middle; font-size: 0; line-height: 0;">${nodeDivHtml}</td><td width="50%" valign="middle" style="width: 50%; padding: 0; vertical-align: middle; font-size: 0; line-height: 0;">${rightDivHtml}</td></tr></table></td>`);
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
    : (stateLootbox.cdnUrls.icon.trim() || 'URL_GIF_LOOTBOX_ICON_112X112');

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

  const iconPx = isCompactInbox ? 46 : 52;
  const iconLinkOpen = safeHref
    ? `<a href="${safeHref}"${forPreview ? ' onclick="return false;"' : ''} style="display: inline-block; text-decoration: none; border: 0;">`
    : '';
  const iconLinkClose = safeHref ? '</a>' : '';

  const amountHtml = safeSubAmount
    ? ` <strong${titleClsAttr} style="font-size: ${isCompactInbox ? '13px' : '14px'}; color: ${pal.titleHex}; font-weight: 700;">${safeSubAmount}</strong>`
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

  // В симуляции светлой инверсии Gmail скрываем тёмно-стеклянный тайл, чтобы превью отображало чистую светлую поверхность
  const showBgTile = !(forPreview && usePreviewDark && pal.isLightInverted);
  const bgImageRule = showBgTile
    ? ` background-image: url('${bgGifUrl}'); background-repeat: ${bgMeta.cssRepeat}; background-position: ${bgMeta.cssPos}; background-size: ${bgMeta.cssSize};`
    : (lockSurface ? ` background-image: linear-gradient(${pal.panelBgHex}, ${pal.panelBgHex});` : '');

  const panelStyle = `background-color: ${pal.panelBgHex};${bgImageRule} border: 1px solid ${pal.panelBorderHex}; border-radius: 12px; padding: ${isCompactInbox ? '10px 11px 11px 11px' : '12px 14px 13px 14px'}; margin-bottom: ${isCompactInbox ? '8px' : '10px'};`;

  const headerTable = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse; margin-bottom: ${isCompactInbox ? '9px' : '11px'};">
          <tr>
            <td width="${iconPx + 14}" style="padding: 2px 12px 0 0; vertical-align: middle; font-size: 0; line-height: 0;">
              ${iconLinkOpen}<img src="${iconGifUrl}" alt="${iconMeta.alt}" width="${iconPx}" height="${iconPx}" style="display: block; width: ${iconPx}px; min-width: ${iconPx}px; max-width: ${iconPx}px; height: ${iconPx}px; border: 0;" />${iconLinkClose}
            </td>
            <td style="padding: 2px 0 0 0; vertical-align: middle;">
              <div${titleClsAttr} style="font-size: ${isCompactInbox ? '14.5px' : '16px'}; font-weight: 700; color: ${pal.titleHex}; line-height: 1.25; margin-bottom: 3px;">${safeHeadline}</div>
              <div${copyClsAttr} style="font-size: ${isCompactInbox ? '13px' : '14px'}; color: ${pal.subtitleHex}; line-height: 1.38;">${subLineHtml}</div>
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
   4. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (<100 КБ АВТО-КОНТРОЛЬ) И HTML-КОДА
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

    // Оптимальное число кадров для плавного подстеклянного движения с гарантией < 100 КБ
    const targetBgFrames = stateLootbox.speedKey === 'calm'
      ? 36
      : (stateLootbox.speedKey === 'mid' ? 28 : 20);

    const anim = {
      iconFrames: profile.iconFrames,
      bgFrames: targetBgFrames,
      iconKind: stateLootbox.iconKind,
      motionScale: getMotionScale(stateLootbox.motionMode),
      bgIntensity: stateLootbox.bgIntensity
    };

    const iconMeta = ICON_META[stateLootbox.iconKind] || ICON_META.lootbox;
    const bgMeta = getLootboxBgMeta(stateLootbox.subtype);

    const iconBytes = generateLootboxIcon112x112Gif(colors, anim);
    let bgBytes = generateLootboxBgGif(stateLootbox.subtype, panelBgRgb, colors, anim);

    // Автоматическая страховка лимита 100 КБ для широких каустических волн на максимальной яркости
    if (bgBytes.byteLength > 98 * 1024 && anim.bgFrames > 18) {
      const ratio = (92 * 1024) / bgBytes.byteLength;
      const safeFrames = Math.max(18, Math.floor(anim.bgFrames * ratio));
      bgBytes = generateLootboxBgGif(stateLootbox.subtype, panelBgRgb, colors, {
        ...anim,
        bgFrames: safeFrames
      });
    }

    stateLootbox.assets.icon = createManagedGifAsset(
      iconBytes,
      iconMeta.filename,
      '112×112 → 52×52',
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
          <div class="w-11 h-11 rounded-lg border border-[#242735] shrink-0 overflow-hidden" style="background-color: ${escapeHtmlText(panelHex)}; background-image: url('${bgAsset.dataUrl}'); background-size: 80px 44px; background-repeat: repeat; background-position: center center;"></div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(bgAsset.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(bgAsset.dims)} • ${formatAssetSizeHtml(bgAsset)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-lb-cdn="${escapeHtmlText(bgMeta.cdnKey)}" value="${escapeHtmlText(stateLootbox.cdnUrls[bgMeta.cdnKey] || '')}" placeholder="CDN URL подстеклянных частиц (https://...gif)" class="lb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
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

  // При смене «Открытый / Карточка» оттенок матового стекла панели слегка меняется — пересобираем под него ambient-GIF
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
