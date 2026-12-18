/**
 * tab-lootbox.js — Модуль «Шкала наград» (Gamification Hub — Email & Inbox)
 * Анимированный VIP-блок ступенчатых наград / лутбоксов за депозиты или миссии:
 *   - Шапка с процедурной 3D GIF-иконкой слева (Retina 2x 112×112 → 52×52px в Email / 46×46px в Inbox),
 *     заголовком и строкой условия с выделенным порогом ($70+)
 *   - Внутренняя панель ступеней (4, 5 или 6 шагов: числа → прогресс-шкала → названия боксов/призов)
 *     с живой прозрачной фоновой GIF-атмосферой второго плана (без зимней тематики)
 *   - Нижняя строка правил / сроков акции
 *
 * Подтипы фоновой анимации (20 FPS, delayCs = 5, прозрачный индекс 0, все GIF < 75 КБ):
 *   1. bokeh  — «Золотое боке»  (lootbox-bg-bokeh-256x176.gif → 128×88px repeat: оптическое боке + 8-лучевые звёзды)
 *   2. embers — «Искры удачи»   (lootbox-bg-embers-256x176.gif → 128×88px repeat: всплывающие искры с шлейфом + микро-кристаллы)
 *   3. prism  — «Лучи триумфа»  (lootbox-bg-prism-256x176.gif → 128×88px repeat: диагональные сатиновые лучи + алмазные вспышки)
 *
 * Варианты 3D GIF-иконок (Retina 2x 112×112 → 52×52px, 3D-шейдинг в стиле tab-ornament.js):
 *   - lootbox («Лутбокс» с приоткрывающейся крышкой, вылетающей 3D-монетой и кристаллом)
 *   - chest   («Сундук» с золотыми ремнями, замком, свечением внутри и вылетающими сокровищами)
 *   - crown   («Корона» с 5 шпилями, кабошонами и скользящим зеркальным бликом)
 *   - diamond («Кристалл» бриллиантовой огранки с дисперсией граней и орбитальными искрами)
 *   - coins   («Монеты» — каскад из трёх чеканных 3D-монет с гуртом и золотыми искрами)
 *
 * Dark Mode & Кросс-клиентская защита:
 *   - Режимы «Открытый» (компоновка поверх фона письма/Inbox с анимированной панелью шкалы, как в референсе)
 *     и «Карточка» (автономная скруглённая карточка проекта с полной фоновой атмосферой).
 *   - Все полупрозрачные границы и подложки рассчитываются в сплошные #RRGGBB через deriveSolidTintHex (без сырых rgba).
 *   - border-collapse: separate !important; на таблицах со скруглениями; жёсткие min/max-width на Retina-иконке.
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

const LOOTBOX_FRAME_DELAY_CS = 5; // Честные 20 FPS (50 мс/кадр)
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
  calm: { frames: 54, cycleSec: '2.7с', label: 'Спокойно' },
  mid:  { frames: 40, cycleSec: '2.0с', label: 'Умеренно' },
  fast: { frames: 28, cycleSec: '1.4с', label: 'Динамично' }
};

const MOTION_PROFILES = {
  soft:   { scale: 0.65, label: 'Мягко' },
  normal: { scale: 1.00, label: 'Стандарт' },
  lively: { scale: 1.32, label: 'Бодро' }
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
      width: 256,
      height: 176,
      dimsLabel: '256×176 → 128×88',
      filename: 'lootbox-bg-embers-256x176.gif',
      placeholder: 'URL_GIF_LOOTBOX_BG_EMBERS_256X176',
      cdnKey: 'bgEmbers',
      cssRepeat: 'repeat',
      cssPos: 'center top',
      cssSize: '128px 88px'
    };
  }
  if (subtype === 'prism') {
    return {
      width: 256,
      height: 176,
      dimsLabel: '256×176 → 128×88',
      filename: 'lootbox-bg-prism-256x176.gif',
      placeholder: 'URL_GIF_LOOTBOX_BG_PRISM_256X176',
      cdnKey: 'bgPrism',
      cssRepeat: 'repeat',
      cssPos: 'center center',
      cssSize: '128px 88px'
    };
  }
  return {
    width: 256,
    height: 176,
    dimsLabel: '256×176 → 128×88',
    filename: 'lootbox-bg-bokeh-256x176.gif',
    placeholder: 'URL_GIF_LOOTBOX_BG_BOKEH_256X176',
    cdnKey: 'bgBokeh',
    cssRepeat: 'repeat',
    cssPos: 'center center',
    cssSize: '128px 88px'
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
   1. МАСТЕР-ПАЛИТРА (256 ЦВЕТОВ) И МАТЕМАТИЧЕСКИЕ 3D / SDF ПРИМИТИВЫ
   ========================================================================= */

/**
 * Ручная 256-цветная прозрачная мастер-палитра (index 0 = прозрачный) без грязной каймы на краях:
 *   - 1..76   (76 сл.): брендовый корпус (глубокая тень borderDark -> accent -> shimmer -> белый блик)
 *   - 77..148 (72 сл.): золото, монеты, корона и фурнитура (тёмная бронза -> highlight -> шампань -> белое ядро)
 *   - 149..204 (56 сл.): платина, грани бриллианта и жемчужные ленты (холодная сталь -> серебро -> чисто белый)
 *   - 205..230 (26 сл.): бирюзово-сапфировый самоцвет (глубокий океан -> неоновая бирюза -> алмазное ядро)
 *   - 231..255 (25 сл.): изумрудный самоцвет для кабошонов короны и сокровищ
 */
function buildLootboxMasterPalette(colors) {
  const palette = new Array(256);
  palette[0] = [0, 0, 0];

  const pureWhite = [255, 255, 255];
  const deepBody = lerpColor(colors.borderDarkRgb, [14, 10, 20], 0.36);
  const brightBody = lerpColor(colors.accentRgb, colors.shimmerRgb, 0.64);

  // 1..76: Брендовый корпус лутбокса / сундука / рубинов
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

  // 77..148: Благородное золото, монеты, корона и тёплые искры
  const goldDeep = lerpColor(colors.highlightRgb, [38, 22, 8], 0.66);
  const goldMid = colors.highlightRgb;
  const goldBright = lerpColor(colors.highlightRgb, [255, 245, 204], 0.66);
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

  // 149..204: Платина, серебристые ленты и алмазные грани
  const platDeep = [104, 118, 152];
  const platMid = lerpColor([178, 196, 228], colors.shimmerRgb, 0.24);
  const platSoft = [235, 243, 255];
  for (let i = 0; i < 56; i++) {
    const t = i / 55;
    let rgb;
    if (t <= 0.36) {
      rgb = lerpColor(platDeep, platMid, t / 0.36);
    } else if (t <= 0.76) {
      rgb = lerpColor(platMid, platSoft, (t - 0.36) / 0.40);
    } else {
      rgb = lerpColor(platSoft, pureWhite, (t - 0.76) / 0.24);
    }
    palette[149 + i] = rgb;
  }

  // 205..230: Бирюзово-голубой самоцвет (вылетающий кристалл и дисперсия)
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    let rgb;
    if (t <= 0.35) {
      rgb = lerpColor([12, 68, 102], [24, 168, 226], t / 0.35);
    } else if (t <= 0.75) {
      rgb = lerpColor([24, 168, 226], [132, 236, 255], (t - 0.35) / 0.40);
    } else {
      rgb = lerpColor([132, 236, 255], pureWhite, (t - 0.75) / 0.25);
    }
    palette[205 + i] = rgb;
  }

  // 231..255: Изумрудный самоцвет (кабошоны короны и кристаллы)
  for (let i = 0; i < 25; i++) {
    const t = i / 24;
    let rgb;
    if (t <= 0.35) {
      rgb = lerpColor([10, 62, 40], [24, 182, 112], t / 0.35);
    } else if (t <= 0.75) {
      rgb = lerpColor([24, 182, 112], [134, 248, 192], (t - 0.35) / 0.40);
    } else {
      rgb = lerpColor([134, 248, 192], pureWhite, (t - 0.75) / 0.25);
    }
    palette[231 + i] = rgb;
  }

  return palette;
}

const mapBodyIdx = (v, q = 38) => 1 + Math.min(75, Math.round((Math.round(clamp01(v) * q) / q) * 75));
const mapGoldIdx = (v, q = 36) => 77 + Math.min(71, Math.round((Math.round(clamp01(v) * q) / q) * 71));
const mapPlatIdx = (v, q = 28) => 149 + Math.min(55, Math.round((Math.round(clamp01(v) * q) / q) * 55));
const mapGemCyanIdx = (v, q = 24) => 205 + Math.min(25, Math.round((Math.round(clamp01(v) * q) / q) * 25));
const mapGemEmeraldIdx = (v, q = 24) => 231 + Math.min(24, Math.round((Math.round(clamp01(v) * q) / q) * 24));

const BAYER_4X4 = new Uint8Array([
   0,  8,  2, 10,
  12,  4, 14,  6,
   3, 11,  1,  9,
  15,  7, 13,  5
]);

function sdRoundBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const outX = Math.max(qx, 0);
  const outY = Math.max(qy, 0);
  return Math.sqrt(outX * outX + outY * outY) + Math.min(Math.max(qx, qy), 0) - r;
}

function fourPointStarField(dx, dy, rx, ry) {
  const ax = Math.abs(dx) / Math.max(0.001, rx);
  const ay = Math.abs(dy) / Math.max(0.001, ry);
  return 1 - (Math.pow(ax, 0.56) + Math.pow(ay, 0.56));
}

function splatFourPointSparkle(pixels, W, H, cx, cy, rx, ry, power, colorMapper, wrapX = false, wrapY = false) {
  if (power <= 0.08) return;
  const spanX = Math.ceil(rx + 1);
  const spanY = Math.ceil(ry + 1);

  for (let dy = -spanY; dy <= spanY; dy++) {
    const rawY = Math.round(cy) + dy;
    let py = rawY;
    if (wrapY) {
      py = ((rawY % H) + H) % H;
    } else if (py < 0 || py >= H) {
      continue;
    }

    for (let dx = -spanX; dx <= spanX; dx++) {
      const rawX = Math.round(cx) + dx;
      let px = rawX;
      if (wrapX) {
        px = ((rawX % W) + W) % W;
      } else if (px < 0 || px >= W) {
        continue;
      }

      const st = fourPointStarField(rawX - cx, rawY - cy, rx, ry);
      if (st > 0.12) {
        const val = clamp01((st / 0.52) * (0.36 + 0.64 * power));
        pixels[py * W + px] = colorMapper(val);
      }
    }
  }
}

function splatEightRayJewelStar(pixels, W, H, cx, cy, radius, power, colorMapper, wrapX = true, wrapY = true) {
  if (power <= 0.10) return;
  const c45 = 0.70710678;
  const diagR = radius * 0.58;
  const span = Math.ceil(radius + 1);

  for (let dy = -span; dy <= span; dy++) {
    const rawY = Math.round(cy) + dy;
    let py = rawY;
    if (wrapY) {
      py = ((rawY % H) + H) % H;
    } else if (py < 0 || py >= H) {
      continue;
    }
    const fdy = rawY - cy;

    for (let dx = -span; dx <= span; dx++) {
      const rawX = Math.round(cx) + dx;
      let px = rawX;
      if (wrapX) {
        px = ((rawX % W) + W) % W;
      } else if (px < 0 || px >= W) {
        continue;
      }
      const fdx = rawX - cx;

      const stMain = fourPointStarField(fdx, fdy, radius, radius * 0.92);
      const rx45 = (fdx + fdy) * c45;
      const ry45 = (fdy - fdx) * c45;
      const stDiag = fourPointStarField(rx45, ry45, diagR, diagR);
      const st = Math.max(stMain, stDiag * 0.90);

      if (st > 0.14) {
        const val = clamp01(((st - 0.12) / 0.42) * (0.38 + 0.62 * power));
        pixels[py * W + px] = colorMapper(val);
      }
    }
  }
}

/* =========================================================================
   1A. ГЕНЕРАТОРЫ НЕЗИМНЕЙ ФОНОВОЙ АНИМАЦИИ (3 ПОДТИПА, 20 FPS, < 75 КБ)
   ========================================================================= */

const LOOTBOX_BOKEH_ORBS = [
  { x0: 0.13, y0: 0.26, r: 12.0, ox:  5.5, oy:  4.0, phase: 0.00, kind: 'gold' },
  { x0: 0.39, y0: 0.73, r: 13.5, ox: -5.0, oy:  4.5, phase: 0.37, kind: 'brand' },
  { x0: 0.66, y0: 0.27, r: 10.5, ox:  4.5, oy: -4.0, phase: 0.71, kind: 'plat' },
  { x0: 0.88, y0: 0.69, r: 12.5, ox: -5.5, oy: -4.0, phase: 0.19, kind: 'gold' },
  { x0: 0.23, y0: 0.84, r:  9.0, ox:  4.0, oy: -3.5, phase: 0.55, kind: 'plat' },
  { x0: 0.53, y0: 0.47, r: 10.5, ox: -4.0, oy:  3.8, phase: 0.84, kind: 'gold' },
  { x0: 0.77, y0: 0.86, r:  9.5, ox:  4.2, oy:  3.5, phase: 0.43, kind: 'brand' }
];

const LOOTBOX_BOKEH_STARS = [
  { x: 0.21, y: 0.45, r: 8.8, phase: 0.12, eightRay: true,  kind: 'gold' },
  { x: 0.56, y: 0.18, r: 8.0, phase: 0.58, eightRay: true,  kind: 'plat' },
  { x: 0.81, y: 0.46, r: 9.2, phase: 0.86, eightRay: true,  kind: 'gold' },
  { x: 0.43, y: 0.88, r: 7.8, phase: 0.34, eightRay: true,  kind: 'gold' },
  { x: 0.08, y: 0.64, r: 5.6, phase: 0.48, eightRay: false, kind: 'plat' },
  { x: 0.33, y: 0.15, r: 5.4, phase: 0.76, eightRay: false, kind: 'gold' },
  { x: 0.68, y: 0.67, r: 5.8, phase: 0.05, eightRay: false, kind: 'brand' }
];

const LOOTBOX_BOKEH_DUST = [
  { x0: 0.16, y0: 0.58, ox:  3.2, oy: -3.2, phase: 0.22, gold: true },
  { x0: 0.46, y0: 0.27, ox: -3.2, oy:  3.2, phase: 0.67, gold: true },
  { x0: 0.62, y0: 0.79, ox:  3.2, oy:  2.8, phase: 0.91, gold: false },
  { x0: 0.84, y0: 0.17, ox: -2.8, oy: -3.2, phase: 0.11, gold: true },
  { x0: 0.95, y0: 0.88, ox:  2.8, oy: -2.8, phase: 0.52, gold: false }
];

/**
 * Подтип 1: «Золотое боке» (Retina 2x 256×176 → 128×88px repeat):
 * Полупрозрачные оптические диски VIP-боке с серповидным бликом (через бесшовный 4×4 Bayer-дизеринг),
 * ювелирные 8- и 4-лучевые звёзды и золотая пыльца.
 */
function generateLootboxBokehBgGif(palette, anim) {
  const W = 256;
  const H = 176;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const bFactor = clamp(anim.bgIntensity / 100, 0.4, 1.5);

  const mapGlowGold = (v) => mapGoldIdx(0.48 + 0.52 * clamp01(v), 26);
  const mapGlowPlat = (v) => mapPlatIdx(0.46 + 0.54 * clamp01(v), 24);
  const mapGlowBrand = (v) => mapBodyIdx(0.54 + 0.46 * clamp01(v), 26);

  const pickMapper = (kind) => (
    kind === 'brand' ? mapGlowBrand : (kind === 'plat' ? mapGlowPlat : mapGlowGold)
  );

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: LOOTBOX_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    pixels.fill(0);

    // 1. Оптические круги боке второго плана
    for (let i = 0; i < LOOTBOX_BOKEH_ORBS.length; i++) {
      const orb = LOOTBOX_BOKEH_ORBS[i];
      const rawWave = 0.5 - 0.5 * Math.cos(theta - orb.phase * tau);
      const env = Math.round((0.16 + 0.84 * Math.pow(rawWave, 1.3)) * 24) / 24;
      const rNow = orb.r * (0.86 + 0.14 * env) * (0.88 + 0.12 * bFactor);
      const cx = orb.x0 * W + Math.sin(theta + orb.phase * tau) * orb.ox;
      const cy = orb.y0 * H + Math.cos(theta + orb.phase * tau) * orb.oy;
      const span = Math.ceil(rNow + 1);
      const mapper = pickMapper(orb.kind);

      for (let dy = -span; dy <= span; dy++) {
        const rawY = Math.round(cy) + dy;
        const py = ((rawY % H) + H) % H;
        const ddy = rawY - cy;

        for (let dx = -span; dx <= span; dx++) {
          const rawX = Math.round(cx) + dx;
          const px = ((rawX % W) + W) % W;
          const ddx = rawX - cx;

          const rNorm = Math.sqrt(ddx * ddx + ddy * ddy) / Math.max(1, rNow);
          if (rNorm > 1.0) continue;

          const crescent = clamp01(0.70 + 0.30 * ((-ddx / rNow) * 0.65 + (-ddy / rNow) * 0.75));
          let discAlpha;
          let rimLum;
          if (rNorm < 0.74) {
            const innerT = rNorm / 0.74;
            discAlpha = (0.11 + 0.13 * innerT * innerT) * crescent;
            rimLum = 0.26 + 0.30 * innerT;
          } else {
            const u = (rNorm - 0.74) / 0.26;
            const rimBell = Math.sin(u * Math.PI);
            discAlpha = (0.22 * (1 - u) + 0.54 * rimBell) * crescent;
            rimLum = 0.42 + 0.58 * rimBell * crescent;
          }

          const alpha = discAlpha * env * bFactor;
          const threshold = (BAYER_4X4[((py & 3) << 2) | (px & 3)] + 0.5) / 16;
          if (alpha > threshold) {
            pixels[py * W + px] = mapper(rimLum);
          }
        }
      }
    }

    // 2. Тонкая золотая и платиновая пыльца
    for (let d = 0; d < LOOTBOX_BOKEH_DUST.length; d++) {
      const dt = LOOTBOX_BOKEH_DUST[d];
      const wave = 0.5 - 0.5 * Math.cos(theta - dt.phase * tau);
      const pulse = Math.pow(wave, 1.4) * bFactor;
      if (pulse <= 0.22) continue;

      const cx = dt.x0 * W + Math.sin(theta + dt.phase * tau) * dt.ox;
      const cy = dt.y0 * H + Math.cos(theta + dt.phase * tau) * dt.oy;
      const mapper = dt.gold ? mapGlowGold : mapGlowPlat;

      for (let dy = -1; dy <= 1; dy++) {
        const py = ((Math.round(cy) + dy) % H + H) % H;
        for (let dx = -1; dx <= 1; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > 1) continue;
          const px = ((Math.round(cx) + dx) % W + W) % W;
          const isCore = dx === 0 && dy === 0;
          if (isCore || pulse > 0.58) {
            pixels[py * W + px] = mapper(isCore ? clamp01(0.55 + 0.45 * pulse) : 0.36);
          }
        }
      }
    }

    // 3. Чёткие 8- и 4-лучевые ювелирные звёзды
    for (let s = 0; s < LOOTBOX_BOKEH_STARS.length; s++) {
      const st = LOOTBOX_BOKEH_STARS[s];
      const wave = 0.5 - 0.5 * Math.cos(theta - st.phase * tau);
      const pulse = Math.pow(wave, 1.68) * bFactor;
      if (pulse <= 0.13) continue;

      const rNow = st.r * (0.50 + 0.50 * Math.min(1.2, pulse));
      const mapper = pickMapper(st.kind);
      if (st.eightRay) {
        splatEightRayJewelStar(pixels, W, H, st.x * W, st.y * H, rNow, clamp01(pulse), mapper, true, true);
      } else {
        splatFourPointSparkle(pixels, W, H, st.x * W, st.y * H, rNow * 1.05, rNow * 0.95, clamp01(pulse), mapper, true, true);
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

const LOOTBOX_EMBER_COLS = [
  { x0: 0.09, yOff: 0.04, r: 3.1, tail: 8.5, sway: 4.6, phase: 0.06, kind: 'gold',  gem: false },
  { x0: 0.24, yOff: 0.27, r: 3.5, tail: 0.0, sway: 3.8, phase: 0.41, kind: 'cyan',  gem: true  },
  { x0: 0.38, yOff: 0.14, r: 2.8, tail: 7.5, sway: 4.2, phase: 0.73, kind: 'brand', gem: false },
  { x0: 0.53, yOff: 0.36, r: 3.2, tail: 9.0, sway: 4.8, phase: 0.19, kind: 'gold',  gem: false },
  { x0: 0.69, yOff: 0.09, r: 3.4, tail: 0.0, sway: 3.6, phase: 0.58, kind: 'gold',  gem: true  },
  { x0: 0.82, yOff: 0.29, r: 2.7, tail: 7.2, sway: 4.0, phase: 0.86, kind: 'plat',  gem: false },
  { x0: 0.94, yOff: 0.18, r: 3.0, tail: 8.0, sway: 4.4, phase: 0.32, kind: 'brand', gem: false }
];

const LOOTBOX_EMBER_SPARKS = [
  { x: 0.17, y: 0.34, r: 6.8, phase: 0.14, gold: true },
  { x: 0.46, y: 0.68, r: 7.2, phase: 0.62, gold: true },
  { x: 0.76, y: 0.42, r: 6.4, phase: 0.88, gold: false },
  { x: 0.89, y: 0.82, r: 6.6, phase: 0.39, gold: true }
];

/**
 * Подтип 2: «Искры удачи» (Retina 2x 256×176 → 128×88px repeat):
 * Эстафетные восходящие искры из открытого сундука с мягким кометным шлейфом (Bayer 4×4),
 * вращающиеся микро-ромбы кристаллов и вспышки звёзд.
 */
function generateLootboxEmbersBgGif(palette, anim) {
  const W = 256;
  const H = 176;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const bFactor = clamp(anim.bgIntensity / 100, 0.4, 1.5);
  const STEPS = 2;

  const mapEmberGold = (v) => mapGoldIdx(0.46 + 0.54 * clamp01(v), 26);
  const mapEmberBrand = (v) => mapBodyIdx(0.52 + 0.48 * clamp01(v), 26);
  const mapEmberPlat = (v) => mapPlatIdx(0.48 + 0.52 * clamp01(v), 24);
  const mapEmberCyan = (v) => mapGemCyanIdx(0.45 + 0.55 * clamp01(v), 22);

  const pickMapper = (kind) => {
    if (kind === 'brand') return mapEmberBrand;
    if (kind === 'plat') return mapEmberPlat;
    if (kind === 'cyan') return mapEmberCyan;
    return mapEmberGold;
  };

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: LOOTBOX_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    pixels.fill(0);

    for (let c = 0; c < LOOTBOX_EMBER_COLS.length; c++) {
      const col = LOOTBOX_EMBER_COLS[c];
      const mapper = pickMapper(col.kind);
      const flicker = Math.round((0.55 + 0.45 * (0.5 - 0.5 * Math.cos(theta - col.phase * tau))) * 20) / 20;
      const rScaled = col.r * (0.85 + 0.15 * bFactor);

      for (let k = 0; k < STEPS; k++) {
        // Бесшовная эстафета снизу вверх (k -> k+1 без скачка на стыке цикла)
        const uDown = (col.yOff + (k + phase) / STEPS) % 1;
        const uUp = 1 - uDown;
        const cy = (uUp * H) % H;
        const swayAng = uDown * tau * STEPS + col.phase * tau;
        const cx = (col.x0 * W + Math.sin(swayAng) * col.sway + W) % W;

        if (col.gem) {
          // Вращающийся гранёный микро-кристалл (ромб с меняющимся углом отражения)
          const spinW = 0.42 + 0.58 * Math.abs(Math.cos(theta + col.phase * tau));
          const rx = Math.max(1.2, rScaled * spinW);
          const ry = rScaled * 1.25;
          const spanX = Math.ceil(rx + 1);
          const spanY = Math.ceil(ry + 1);

          for (let dy = -spanY; dy <= spanY; dy++) {
            const rawY = Math.round(cy) + dy;
            const py = ((rawY % H) + H) % H;
            for (let dx = -spanX; dx <= spanX; dx++) {
              const rawX = Math.round(cx) + dx;
              const px = ((rawX % W) + W) % W;
              const d = Math.abs(rawX - cx) / rx + Math.abs(rawY - cy) / ry;
              if (d <= 1.0) {
                const facet = (rawX - cx) < 0 ? 0.88 : 0.46;
                const core = (1 - d) * 0.55;
                pixels[py * W + px] = mapper(clamp01((facet * 0.65 + core) * flicker * (0.8 + 0.2 * bFactor)));
              }
            }
          }
        } else {
          // Огненно-золотая искра с мягким кометным шлейфом вниз (Bayer 4x4)
          const tailLen = col.tail * (0.82 + 0.18 * bFactor);
          const spanX = Math.ceil(rScaled + 1);
          const topSpan = Math.ceil(rScaled + 1);
          const botSpan = Math.ceil(rScaled + tailLen + 1);

          for (let dy = -topSpan; dy <= botSpan; dy++) {
            const rawY = Math.round(cy) + dy;
            const py = ((rawY % H) + H) % H;
            const ddy = rawY - cy;

            for (let dx = -spanX; dx <= spanX; dx++) {
              const rawX = Math.round(cx) + dx;
              const px = ((rawX % W) + W) % W;
              const ddx = rawX - cx;

              if (ddy <= rScaled * 0.6) {
                const dist = Math.sqrt(ddx * ddx + ddy * ddy);
                if (dist <= rScaled) {
                  const core = 1 - dist / Math.max(0.6, rScaled);
                  pixels[py * W + px] = mapper(clamp01((0.40 + core * 0.60) * flicker));
                }
              } else if (tailLen > 0.5) {
                const tProg = clamp01((ddy - rScaled * 0.4) / tailLen);
                const curHalfW = Math.max(0.5, rScaled * 0.85 * (1 - tProg * 0.78));
                if (Math.abs(ddx) <= curHalfW) {
                  const xFade = 1 - Math.abs(ddx) / curHalfW;
                  const tailAlpha = (1 - tProg) * xFade * 0.66 * flicker * bFactor;
                  const thr = (BAYER_4X4[((py & 3) << 2) | (px & 3)] + 0.5) / 16;
                  if (tailAlpha > thr) {
                    pixels[py * W + px] = mapper(clamp01(0.25 + (1 - tProg) * 0.55));
                  }
                }
              }
            }
          }
        }
      }
    }

    for (let s = 0; s < LOOTBOX_EMBER_SPARKS.length; s++) {
      const sp = LOOTBOX_EMBER_SPARKS[s];
      const wave = 0.5 - 0.5 * Math.cos(theta - sp.phase * tau);
      const pulse = Math.pow(wave, 1.75) * bFactor;
      if (pulse > 0.15) {
        const rNow = sp.r * (0.50 + 0.50 * Math.min(1.2, pulse));
        splatFourPointSparkle(
          pixels, W, H,
          sp.x * W, sp.y * H,
          rNow, rNow,
          clamp01(pulse),
          sp.gold ? mapEmberGold : mapEmberPlat,
          true, true
        );
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

const LOOTBOX_PRISM_STARS = [
  { x: 0.14, y: 0.28, r: 8.6, phase: 0.08, eightRay: true,  kind: 'gold' },
  { x: 0.48, y: 0.64, r: 9.0, phase: 0.46, eightRay: true,  kind: 'plat' },
  { x: 0.78, y: 0.24, r: 8.4, phase: 0.79, eightRay: true,  kind: 'gold' },
  { x: 0.86, y: 0.76, r: 8.2, phase: 0.24, eightRay: true,  kind: 'brand' },
  { x: 0.29, y: 0.80, r: 5.8, phase: 0.61, eightRay: false, kind: 'gold' },
  { x: 0.63, y: 0.40, r: 5.6, phase: 0.92, eightRay: false, kind: 'plat' },
  { x: 0.34, y: 0.18, r: 5.4, phase: 0.33, eightRay: false, kind: 'gold' }
];

/**
 * Подтип 3: «Лучи триумфа» (Retina 2x 256×176 → 128×88px repeat):
 * Бесшовные диагональные сатиновые лучи прожектора / фольгированного перелива (с 2px-парным LZW-дружественным
 * Bayer-дизерингом < 65 КБ) + мерцающие 8-лучевые бриллиантовые вспышки.
 */
function generateLootboxPrismBgGif(palette, anim) {
  const W = 256;
  const H = 176;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const bFactor = clamp(anim.bgIntensity / 100, 0.4, 1.5);

  const mapRayGold = (v) => mapGoldIdx(0.50 + 0.50 * clamp01(v), 24);
  const mapRayPlat = (v) => mapPlatIdx(0.48 + 0.52 * clamp01(v), 22);
  const mapRayBrand = (v) => mapBodyIdx(0.56 + 0.44 * clamp01(v), 24);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: LOOTBOX_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    pixels.fill(0);

    // 1. Два диагональных сатиновых луча, скользящих слева направо (строго периодичны по X, Y и phase)
    for (let y = 0; y < H; y++) {
      const ny = y / H;
      const bayerRow = (y & 3) << 2;

      for (let x = 0; x < W; x++) {
        const nx = x / W;
        // u в [0, 1): при x+W и y+H смещается ровно на +1.0 -> идеальный бесшовный стык тайла
        let u = (nx - phase + ny * 1.0) % 1;
        if (u < 0) u += 1;

        const d1 = Math.min(Math.abs(u - 0.26), 1 - Math.abs(u - 0.26));
        const d2 = Math.min(Math.abs(u - 0.74), 1 - Math.abs(u - 0.74));

        if (d1 > 0.10 && d2 > 0.08) continue;

        const beam1 = d1 <= 0.10 ? Math.exp(-(d1 * d1) / 0.0022) * 0.44 : 0;
        const beam2 = d2 <= 0.08 ? Math.exp(-(d2 * d2) / 0.0014) * 0.36 : 0;
        const totalAlpha = (beam1 + beam2) * bFactor;

        // Горизонтальная 2px-группировка Bayer-порога сохраняет мягкость на Retina 2x и сжимает LZW в 2 раза лучше
        const thr = (BAYER_4X4[bayerRow | ((x >> 1) & 3)] + 0.5) / 16;
        if (totalAlpha > thr) {
          if (beam1 >= beam2) {
            pixels[y * W + x] = mapRayGold(clamp01(0.32 + (beam1 / 0.44) * 0.68));
          } else {
            pixels[y * W + x] = mapRayBrand(clamp01(0.35 + (beam2 / 0.36) * 0.65));
          }
        }
      }
    }

    // 2. Бриллиантовые 8- и 4-лучевые звёзды поверх сатиновых лучей
    for (let s = 0; s < LOOTBOX_PRISM_STARS.length; s++) {
      const st = LOOTBOX_PRISM_STARS[s];
      const wave = 0.5 - 0.5 * Math.cos(theta - st.phase * tau);
      const pulse = Math.pow(wave, 1.65) * bFactor;
      if (pulse <= 0.13) continue;

      const rNow = st.r * (0.50 + 0.50 * Math.min(1.2, pulse));
      const mapper = st.kind === 'brand' ? mapRayBrand : (st.kind === 'plat' ? mapRayPlat : mapRayGold);

      if (st.eightRay) {
        splatEightRayJewelStar(pixels, W, H, st.x * W, st.y * H, rNow, clamp01(pulse), mapper, true, true);
      } else {
        splatFourPointSparkle(pixels, W, H, st.x * W, st.y * H, rNow, rNow, clamp01(pulse), mapper, true, true);
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

function generateLootboxBgGif(subtype, palette, anim) {
  if (subtype === 'embers') return generateLootboxEmbersBgGif(palette, anim);
  if (subtype === 'prism') return generateLootboxPrismBgGif(palette, anim);
  return generateLootboxBokehBgGif(palette, anim);
}

/* =========================================================================
   1B. ГЕНЕРАТОР 5 ВАРИАНТОВ 3D GIF-ИКОНОК (112×112 → 52×52px, 20 FPS)
   ========================================================================= */

/**
 * Вычисляет цвет пикселя 3D чеканной золотой монеты с гуртом, бортиком и звездой в центре.
 * Возвращает индекс палитры (0 если пиксель вне монеты).
 */
function evalCoin3DPixel(px, py, cx, cy, R, rimDepth, lightTiltX, sheenShift) {
  const dx = px - cx;
  const ry = R * 0.90;
  const dy = py - cy;

  // Проверка лицевого диска монеты
  const faceNormSq = (dx * dx) / (R * R) + (dy * dy) / (ry * ry);
  if (faceNormSq <= 1.0) {
    const rNorm = Math.sqrt(faceNormSq);
    const nx = dx / R;
    const ny = dy / ry;

    // Анизотропный металлический перелив золота + диагональный студийный блик
    const diag = (nx * 0.72 + ny * 0.52) - sheenShift;
    const metalSweep = Math.exp(-(diag * diag) / 0.16) * 0.62;
    const baseTilt = clamp01(0.54 + nx * lightTiltX * 0.85 - ny * 0.34);

    // Внешний рельефный буртик монеты (0.76..1.0)
    if (rNorm >= 0.76) {
      const ringT = (rNorm - 0.76) / 0.24;
      const bevel = Math.sin(ringT * Math.PI);
      const topGlint = (ny < -0.55 && rNorm > 0.86) ? 0.28 : 0;
      return mapGoldIdx(0.26 + baseTilt * 0.42 + bevel * 0.24 + metalSweep * 0.75 + topGlint);
    }

    // Чеканная 4-лучевая звезда в центре монеты
    const starVal = fourPointStarField(dx, dy, R * 0.48, ry * 0.48);
    if (starVal > 0.10) {
      const emboss = clamp01(0.42 + (-nx * 0.35 - ny * 0.45) + starVal * 0.65);
      return mapGoldIdx(0.34 + emboss * 0.46 + metalSweep * 0.85);
    }

    // Внутреннее сатиновое зеркало монеты с тенью под верхним буртиком
    const recessShadow = (ny < 0 && rNorm > 0.64) ? 0.14 : 0;
    return mapGoldIdx(0.18 + baseTilt * 0.44 + metalSweep * 0.80 - recessShadow);
  }

  // Объёмный рифлёный гурт (толщина монеты снизу)
  if (Math.abs(dx) <= R && dy > 0) {
    const edgeBottomY = Math.sqrt(Math.max(0, 1 - (dx * dx) / (R * R))) * ry;
    if (dy >= edgeBottomY && dy <= edgeBottomY + rimDepth) {
      const reed = 0.5 + 0.5 * Math.cos(dx * 1.65);
      const cylShade = clamp01(0.52 + (dx / R) * lightTiltX);
      return mapGoldIdx(0.10 + cylShade * 0.34 + reed * 0.18);
    }
  }

  return 0;
}

/**
 * Рисует вылетающие из открывающегося лутбокса/сундука 3D золотую монету (влево-вверх)
 * и гранёный бирюзовый кристалл (вправо-вверх) — бесшовная замена CSS @keyframes pop1 / pop2.
 */
function drawPoppingTreasure(pixels, W, H, phase, ampScale) {
  const tau = Math.PI * 2;

  // Траектория 1: Вращающаяся 3D золотая монета (дуга влево-вверх)
  const life1 = phase;
  const env1 = life1 < 0.16
    ? (life1 / 0.16)
    : (life1 > 0.78 ? Math.max(0, 1 - (life1 - 0.78) / 0.22) : 1.0);

  if (env1 > 0.08) {
    const arcT = Math.pow(life1, 0.78);
    const cx1 = 50.0 - (26.0 + 4.0 * ampScale) * arcT;
    const cy1 = 44.0 - (29.0 + 4.0 * ampScale) * Math.sin(arcT * Math.PI * 0.78);
    const scale1 = (0.48 + 0.52 * Math.sin(life1 * Math.PI * 0.85)) * env1;
    const coinR = Math.max(2.6, 8.6 * scale1);
    const spinSquash = 0.42 + 0.58 * Math.abs(Math.cos(life1 * tau));
    const span = Math.ceil(coinR + 3);

    for (let dy = -span; dy <= span; dy++) {
      const py = Math.round(cy1) + dy;
      if (py < 0 || py >= H) continue;
      for (let dx = -span; dx <= span; dx++) {
        const px = Math.round(cx1) + dx;
        if (px < 0 || px >= W) continue;
        // Масштабируем X для эффекта 3D-вращения монеты в полёте
        const virtPx = cx1 + (px - cx1) / spinSquash;
        const cIdx = evalCoin3DPixel(virtPx, py, cx1, cy1, coinR, 1.8 * scale1, -0.45, -0.5 + life1 * 1.2);
        if (cIdx !== 0) {
          pixels[py * W + px] = cIdx;
        }
      }
    }

    if (life1 > 0.25 && life1 < 0.82) {
      splatFourPointSparkle(pixels, W, H, cx1 - coinR * 0.6, cy1 - coinR * 0.6, 5.2 * env1, 5.2 * env1, env1, mapGoldIdx, false, false);
    }
  }

  // Траектория 2: Гранёный 3D самоцвет (дуга вправо-вверх со сдвигом фазы 0.5)
  const life2 = (phase + 0.5) % 1;
  const env2 = life2 < 0.16
    ? (life2 / 0.16)
    : (life2 > 0.78 ? Math.max(0, 1 - (life2 - 0.78) / 0.22) : 1.0);

  if (env2 > 0.08) {
    const arcT = Math.pow(life2, 0.78);
    const cx2 = 62.0 + (26.0 + 4.0 * ampScale) * arcT;
    const cy2 = 43.0 - (28.0 + 4.0 * ampScale) * Math.sin(arcT * Math.PI * 0.78);
    const gemR = Math.max(2.4, 7.8 * (0.48 + 0.52 * Math.sin(life2 * Math.PI * 0.85)) * env2);
    const rot = life2 * Math.PI * 1.5 - 0.35;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const span = Math.ceil(gemR + 2);

    for (let dy = -span; dy <= span; dy++) {
      const py = Math.round(cy2) + dy;
      if (py < 0 || py >= H) continue;
      for (let dx = -span; dx <= span; dx++) {
        const px = Math.round(cx2) + dx;
        if (px < 0 || px >= W) continue;

        const ddx = px - cx2;
        const ddy = py - cy2;
        const gx = ddx * cosR - ddy * sinR;
        const gy = ddx * sinR + ddy * cosR;
        // Восьмиугольно-ромбическая огранка кристалла
        const octD = Math.max(
          Math.abs(gx) / (gemR * 0.86) + Math.abs(gy) / (gemR * 1.08),
          Math.max(Math.abs(gx) / (gemR * 0.74), Math.abs(gy) / (gemR * 0.92))
        );

        if (octD <= 1.0) {
          let lum = octD < 0.46 ? 0.82 + (0.46 - octD) * 0.38 : (gx < 0 && gy < 0 ? 0.76 : (gx < 0 ? 0.54 : 0.28));
          pixels[py * W + px] = mapGemCyanIdx(clamp01(lum));
        }
      }
    }

    if (life2 > 0.22 && life2 < 0.82) {
      splatFourPointSparkle(pixels, W, H, cx2 + gemR * 0.5, cy2 - gemR * 0.5, 5.0 * env2, 5.0 * env2, env2, mapPlatIdx, false, false);
    }
  }
}

/**
 * Генератор прозрачной Retina 2x 3D GIF-иконки 112×112 (CSS 52×52px в Email / 46×46px в Inbox, 20 FPS, < 55 КБ):
 * 5 вариантов: 'lootbox' | 'chest' | 'crown' | 'diamond' | 'coins'.
 */
function generateLootboxIcon112x112Gif(palette, anim) {
  const W = 112;
  const H = 112;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const iconKind = anim.iconKind || 'lootbox';
  const ampScale = anim.motionScale || 1.0;

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: LOOTBOX_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const breath = 0.5 - 0.5 * cosT;
    pixels.fill(0);

    if (iconKind === 'lootbox') {
      // 1. Сначала рисуем вылетающую монету и кристалл (они вылетают из-под приоткрытой крышки)
      drawPoppingTreasure(pixels, W, H, phase, ampScale);

      // 2. Физика встряхивания лутбокса (упругий подскок + наклон + приоткрытие крышки со свечением внутри)
      const burst = Math.pow(breath, 1.35);
      const bounceY = -3.8 * ampScale * Math.abs(Math.sin(theta)) * (0.45 + 0.55 * burst);
      const tilt = 0.078 * ampScale * Math.sin(theta * 2) * (0.32 + 0.68 * burst);
      const lidGap = 3.0 * ampScale * burst;
      const cosA = Math.cos(tilt);
      const sinA = Math.sin(tilt);

      const cx = 56.0;
      const cy = 68.0 + bounceY;
      const sheenPos = -44 + phase * 88;

      for (let y = 18; y < H; y++) {
        const dy0 = y - cy;
        for (let x = 8; x < W - 8; x++) {
          const dx0 = x - cx;
          const lx = dx0 * cosA - dy0 * sinA;
          const ly = dx0 * sinA + dy0 * cosA;
          if (Math.abs(lx) > 38 || ly < -44 || ly > 36) continue;

          const idx = y * W + x;
          const diag = lx * 0.68 + ly * 0.42;
          const sheenD = Math.min(Math.abs(diag - sheenPos), Math.abs(diag - (sheenPos - 88)), Math.abs(diag - (sheenPos + 88)));
          const sheen = Math.exp(-(sheenD * sheenD) / 95) * 0.50;

          // Координаты крышки (слегка приподнимается и откидывается при подскоке)
          const lidTilt = -0.045 * ampScale * burst;
          const cl = Math.cos(lidTilt);
          const sl = Math.sin(lidTilt);
          const llx = lx * cl - (ly - (-10 - lidGap)) * sl;
          const lly = lx * sl + (ly - (-10 - lidGap)) * cl;

          // Пышный 3D золотой бант на крышке
          const loopL = Math.abs(Math.sqrt((llx + 10.5) * (llx + 10.5) + (lly + 11.2) * (lly + 11.2) * 1.45) - 6.8) - 2.7;
          const loopR = Math.abs(Math.sqrt((llx - 10.5) * (llx - 10.5) + (lly + 11.2) * (lly + 11.2) * 1.45) - 6.8) - 2.7;
          const knot = sdRoundBox(llx, lly, 0, -10.2, 4.4, 3.8, 1.8);

          const lidD = sdRoundBox(llx, lly, 0, 0, 29.5, 6.4, 2.8);
          const baseD = sdRoundBox(lx, ly, 0, 12.5, 26.5, 19.5, 4.2);

          if (lidD <= 0) {
            const isVRib = Math.abs(llx) <= 5.6;
            const topBevel = lly < -3.6 ? 0.18 : 0;
            if (isVRib) {
              const pearlCenter = Math.abs(llx) <= 2.2;
              pixels[idx] = pearlCenter
                ? mapPlatIdx(0.52 + topBevel + sheen * 0.7)
                : mapGoldIdx(0.36 + topBevel + sheen * 0.8);
            } else {
              const sideGrad = clamp01(0.56 - (llx / 58) * (1 + sinT * 0.3));
              const goldCorner = Math.abs(llx) >= 23.5;
              pixels[idx] = goldCorner
                ? mapGoldIdx(0.28 + sideGrad * 0.48 + topBevel + sheen * 0.75)
                : mapBodyIdx(0.18 + sideGrad * 0.50 + topBevel + sheen);
            }
          } else if ((knot <= 0 || loopL <= 0 || loopR <= 0) && lly <= -4.5) {
            const bowLit = knot <= 0
              ? 0.52 + 0.40 * breath
              : 0.30 + clamp01((-6 - lly) / 10) * 0.42 + sheen * 0.7;
            pixels[idx] = mapGoldIdx(bowLit);
          } else if (lidGap > 0.6 && ly >= -6.5 - lidGap && ly <= -5.2 && Math.abs(lx) <= 23.5) {
            // Светящаяся золотая щель сокровищ внутри приоткрытого бокса
            const coreGlow = 1 - Math.abs(lx) / 24.5;
            pixels[idx] = mapGoldIdx(0.68 + coreGlow * 0.32);
          } else if (baseD <= 0) {
            const isVRib = Math.abs(lx) <= 5.4;
            const isHRib = Math.abs(ly - 12.5) <= 4.4;
            const underShadow = ly < -1.5 ? 0.22 : 0;

            if (isVRib || isHRib) {
              const pearlStripe = (isVRib && Math.abs(lx) <= 2.0) || (isHRib && Math.abs(ly - 12.5) <= 1.6);
              pixels[idx] = pearlStripe
                ? mapPlatIdx(0.46 - underShadow * 0.5 + sheen * 0.75)
                : mapGoldIdx(0.32 - underShadow * 0.4 + sheen * 0.85);
            } else {
              const sideGrad = clamp01(0.56 - (lx / 54) * (1 + sinT * 0.3));
              const goldEdge = Math.abs(lx) >= 22.0 && (ly <= -2.5 || ly >= 27.0);
              pixels[idx] = goldEdge
                ? mapGoldIdx(0.26 + sideGrad * 0.48 + sheen * 0.7)
                : mapBodyIdx(0.14 + sideGrad * 0.50 - underShadow + sheen);
            }
          }
        }
      }

      splatEightRayJewelStar(pixels, W, H, 15, 58, 6.8 * (0.4 + 0.6 * breath), Math.pow(breath, 1.5), mapGoldIdx, false, false);
      const bAlt = 0.5 - 0.5 * Math.cos(theta - tau * 0.45);
      splatFourPointSparkle(pixels, W, H, 97, 62, 6.2 * (0.4 + 0.6 * bAlt), 6.2 * (0.4 + 0.6 * bAlt), Math.pow(bAlt, 1.5), mapGoldIdx, false, false);
    } else if (iconKind === 'chest') {
      // 3D VIP Сундук с золотыми коваными ремнями, замком, свечением и вылетающими монетами/самоцветами
      drawPoppingTreasure(pixels, W, H, phase, ampScale);

      const burst = Math.pow(breath, 1.3);
      const bounceY = -3.4 * ampScale * burst;
      const tilt = 0.068 * ampScale * sinT;
      const lidGap = 3.4 * ampScale * burst;
      const cosA = Math.cos(tilt);
      const sinA = Math.sin(tilt);

      const cx = 56.0;
      const cy = 70.0 + bounceY;
      const sheenPos = -46 + phase * 92;

      for (let y = 20; y < H; y++) {
        const dy0 = y - cy;
        for (let x = 8; x < W - 8; x++) {
          const dx0 = x - cx;
          const lx = dx0 * cosA - dy0 * sinA;
          const ly = dx0 * sinA + dy0 * cosA;
          if (Math.abs(lx) > 36 || ly < -36 || ly > 34) continue;

          const idx = y * W + x;
          const diag = lx * 0.65 + ly * 0.45;
          const sheenD = Math.min(Math.abs(diag - sheenPos), Math.abs(diag - (sheenPos - 92)), Math.abs(diag - (sheenPos + 92)));
          const sheen = Math.exp(-(sheenD * sheenD) / 100) * 0.52;

          // Центральный щиток золотого замка
          const lockD = sdRoundBox(lx, ly, 0, 3.5, 6.2, 7.2, 2.4);
          if (lockD <= 0) {
            const keyhole = (Math.sqrt(lx * lx + (ly - 2.0) * (ly - 2.0)) <= 1.7) || (Math.abs(lx) <= 1.0 && ly >= 2.0 && ly <= 6.8);
            pixels[idx] = keyhole
              ? mapBodyIdx(0.06)
              : mapGoldIdx(0.36 + clamp01(1 - Math.abs(lx + 1.5) / 7) * 0.44 + sheen * 0.7);
            continue;
          }

          // Арочная бочкообразная крышка сундука
          const lidBottom = -3.0 - lidGap;
          const archDrop = 6.2 * Math.pow(Math.abs(lx) / 31.0, 2.0);
          const lidTop = -22.5 - lidGap + archDrop;

          if (Math.abs(lx) <= 31.0 && ly >= lidTop && ly <= lidBottom) {
            const barrelNy = ((ly - (lidTop + lidBottom) * 0.5) / Math.max(3, (lidBottom - lidTop) * 0.5));
            const barrelLit = clamp01(0.62 - barrelNy * 0.38 - (lx / 68) * (1 + sinT * 0.25));
            const isStrap = (Math.abs(lx) >= 14.5 && Math.abs(lx) <= 20.5) || Math.abs(lx) >= 27.5 || ly >= lidBottom - 2.2;
            pixels[idx] = isStrap
              ? mapGoldIdx(0.26 + barrelLit * 0.54 + sheen * 0.8)
              : mapBodyIdx(0.16 + barrelLit * 0.52 + sheen);
            continue;
          }

          // Золотое сияние сокровищ в щели сундука
          if (lidGap > 0.5 && ly > lidBottom && ly < -1.0 && Math.abs(lx) <= 27.5) {
            const glow = 1 - Math.abs(lx) / 28.5;
            pixels[idx] = mapGoldIdx(0.64 + glow * 0.36);
            continue;
          }

          // Трапециевидный корпус сундука (чуть сужается книзу)
          if (ly >= -1.0 && ly <= 25.5) {
            const vProg = (ly + 1.0) / 26.5;
            const curHw = 29.8 - vProg * 3.2;
            if (Math.abs(lx) <= curHw) {
              // Скругление нижних углов
              if (ly > 21.5 && Math.abs(lx) > curHw - 4.0) {
                const cdx = Math.abs(lx) - (curHw - 4.0);
                const cdy = ly - 21.5;
                if (cdx * cdx + cdy * cdy > 16.0) continue;
              }

              const sideLit = clamp01(0.56 - (lx / 60) * (1 + sinT * 0.25) - vProg * 0.14);
              const isStrap = (Math.abs(lx) >= 13.8 && Math.abs(lx) <= 19.6) || Math.abs(lx) >= curHw - 3.2 || ly <= 1.4 || ly >= 22.6;
              const plankGroove = (!isStrap && (Math.abs(ly - 8.5) < 0.7 || Math.abs(ly - 16.0) < 0.7)) ? 0.14 : 0;

              if (isStrap) {
                const rivet = (Math.abs(Math.abs(lx) - 16.7) <= 1.2 && (Math.abs(ly - 6.0) <= 1.2 || Math.abs(ly - 18.0) <= 1.2)) ? 0.24 : 0;
                pixels[idx] = mapGoldIdx(0.24 + sideLit * 0.50 + rivet + sheen * 0.8);
              } else {
                pixels[idx] = mapBodyIdx(0.14 + sideLit * 0.48 - plankGroove + sheen);
              }
            }
          }
        }
      }

      splatEightRayJewelStar(pixels, W, H, 15, 62, 6.8 * (0.4 + 0.6 * breath), Math.pow(breath, 1.5), mapGoldIdx, false, false);
      const bAlt = 0.5 - 0.5 * Math.cos(theta - tau * 0.48);
      splatFourPointSparkle(pixels, W, H, 97, 58, 6.0 * (0.4 + 0.6 * bAlt), 6.0 * (0.4 + 0.6 * bAlt), Math.pow(bAlt, 1.5), mapGoldIdx, false, false);
    } else if (iconKind === 'crown') {
      // 3D Королевская VIP-корона с 5 шпилями, жемчужинами, кабошонами и зеркальным золотым переливом
      const floatY = -3.6 * ampScale * sinT;
      const tilt = 0.068 * ampScale * Math.sin(theta - 0.5);
      const cosA = Math.cos(tilt);
      const sinA = Math.sin(tilt);

      const cx = 56.0;
      const cy = 60.0 + floatY;
      const lightTiltX = -0.36 - sinT * 0.26;
      const sheenX = -38 + phase * 76;

      const spires = [
        { x: -26.5, tipY: -10.5, rBall: 3.4 },
        { x: -13.8, tipY: -18.5, rBall: 3.8 },
        { x:   0.0, tipY: -24.5, rBall: 4.5 },
        { x:  13.8, tipY: -18.5, rBall: 3.8 },
        { x:  26.5, tipY: -10.5, rBall: 3.4 }
      ];

      const gems = [
        { x: -16.5, y: 18.0, rx: 3.3, ry: 3.8, kind: 'emerald' },
        { x:   0.0, y: 18.0, rx: 4.6, ry: 5.4, kind: 'brand' },
        { x:  16.5, y: 18.0, rx: 3.3, ry: 3.8, kind: 'cyan' }
      ];

      for (let y = 12; y < H - 8; y++) {
        const dy0 = y - cy;
        for (let x = 10; x < W - 10; x++) {
          const dx0 = x - cx;
          const lx = dx0 * cosA - dy0 * sinA;
          const ly = dx0 * sinA + dy0 * cosA;
          if (Math.abs(lx) > 36 || ly < -32 || ly > 30) continue;

          const idx = y * W + x;
          const sheenD = Math.min(Math.abs(lx - sheenX), Math.abs(lx - (sheenX - 76)), Math.abs(lx - (sheenX + 76)));
          const metalSheen = Math.exp(-(sheenD * sheenD) / 64) * 0.58;

          // 1. Золотые сферы-жемчужины на вершинах 5 шпилей
          let hitBall = false;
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
              const spec = Math.exp(-((nx + 0.35) * (nx + 0.35) + (ny + 0.35) * (ny + 0.35)) * 8.5) * 0.85;
              pixels[idx] = mapGoldIdx(0.24 + diff * 0.52 + spec);
              hitBall = true;
              break;
            }
          }
          if (hitBall) continue;

          // 2. Драгоценные камни-кабошоны в обруче короны
          let hitGem = false;
          for (let g = 0; g < gems.length; g++) {
            const gm = gems[g];
            const gnx = (lx - gm.x) / gm.rx;
            const gny = (ly - gm.y) / gm.ry;
            const gSq = gnx * gnx + gny * gny;
            if (gSq <= 1.28) {
              if (gSq > 1.0) {
                pixels[idx] = mapGoldIdx(0.42 + metalSheen * 0.6);
              } else {
                const gnz = Math.sqrt(Math.max(0.05, 1 - gSq));
                const gDiff = clamp01(gnx * lightTiltX - gny * 0.42 + gnz * 0.82);
                const gSpec = Math.exp(-((gnx + 0.34) * (gnx + 0.34) + (gny + 0.34) * (gny + 0.34)) * 9) * 0.90;
                const mapper = gm.kind === 'emerald'
                  ? mapGemEmeraldIdx
                  : (gm.kind === 'cyan' ? mapGemCyanIdx : mapBodyIdx);
                pixels[idx] = mapper(0.18 + gDiff * 0.56 + gSpec);
              }
              hitGem = true;
              break;
            }
          }
          if (hitGem) continue;

          // 3. Цилиндрический обруч короны (ly: 10..25.5) с витыми золотыми кантами
          const bandCurve = 1.8 * (1 - Math.pow(lx / 29.0, 2));
          const bandTop = 10.2 + bandCurve * 0.4;
          const bandBot = 25.0 + bandCurve;
          if (Math.abs(lx) <= 28.5 && ly >= bandTop && ly <= bandBot) {
            const cylNx = lx / 28.5;
            const cylNz = Math.sqrt(Math.max(0.08, 1 - cylNx * cylNx));
            const cylDiff = clamp01(cylNx * lightTiltX + cylNz * 0.82);
            const isRim = (ly <= bandTop + 2.8) || (ly >= bandBot - 2.8);

            if (isRim) {
              const bead = 0.12 * Math.cos(lx * 1.35);
              pixels[idx] = mapGoldIdx(0.24 + cylDiff * 0.50 + bead + metalSheen * 0.8);
            } else {
              // Бархатно-золотая основа под кабошонами
              pixels[idx] = mapGoldIdx(0.14 + cylDiff * 0.46 + metalSheen * 0.75);
            }
            continue;
          }

          // 4. Пять готических зубцов-шпилей короны (ly: tipY..11.5)
          if (ly < 11.8 && ly >= -25.0) {
            let bestSpireVal = -1;
            let spireFacet = 0.5;
            for (let s = 0; s < spires.length; s++) {
              const sp = spires[s];
              if (ly < sp.tipY) continue;
              const hProg = clamp01((ly - sp.tipY) / (11.8 - sp.tipY));
              const halfW = 1.3 + Math.pow(hProg, 1.25) * (s === 2 ? 9.4 : 7.6);
              // Плавный наклон крайних шпилей наружу
              const centerAtY = sp.x * (0.84 + 0.16 * (1 - hProg));
              const distFromCenter = lx - centerAtY;
              if (Math.abs(distFromCenter) <= halfW) {
                bestSpireVal = 1 - Math.abs(distFromCenter) / halfW;
                // Двухскатная золотая грань каждого зубца
                spireFacet = distFromCenter < 0 ? 0.78 : 0.36;
                break;
              }
            }

            if (bestSpireVal >= 0) {
              const ridge = bestSpireVal > 0.78 ? 0.22 : 0;
              pixels[idx] = mapGoldIdx(0.18 + spireFacet * 0.52 + ridge + metalSheen * 0.85);
            }
          }
        }
      }

      // Вспышки на центральном шпиле и вокруг короны
      const topFlash = Math.pow(breath, 1.4);
      splatEightRayJewelStar(pixels, W, H, cx - sinA * (-29), cy + cosA * (-29), 8.6 * (0.5 + 0.5 * topFlash), topFlash, mapPlatIdx, false, false);
      const sideFlash = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.42), 1.5);
      splatFourPointSparkle(pixels, W, H, 15, 36, 6.2 * (0.4 + 0.6 * sideFlash), 6.2 * (0.4 + 0.6 * sideFlash), sideFlash, mapGoldIdx, false, false);
      splatFourPointSparkle(pixels, W, H, 97, 34, 6.4 * (0.4 + 0.6 * topFlash), 6.4 * (0.4 + 0.6 * topFlash), topFlash, mapGoldIdx, false, false);
    } else if (iconKind === 'diamond') {
      // 3D Кристалл бриллиантовой огранки с переливом отдельных граней и дисперсией
      const floatY = -3.8 * ampScale * sinT;
      const tilt = 0.075 * ampScale * cosT;
      const cosA = Math.cos(tilt);
      const sinA = Math.sin(tilt);

      const cx = 56.0;
      const cy = 55.0 + floatY;
      const lightX = Math.sin(theta) * 0.72;
      const lightY = -0.48;

      const tableY = -23.0;
      const girdleY = -7.0;
      const culetY = 31.0;
      const tableHw = 17.5;
      const girdleHw = 33.5;

      for (let y = 14; y < H - 10; y++) {
        const dy0 = y - cy;
        for (let x = 10; x < W - 10; x++) {
          const dx0 = x - cx;
          const lx = dx0 * cosA - dy0 * sinA;
          const ly = dx0 * sinA + dy0 * cosA;
          if (ly < tableY || ly > culetY) continue;

          const isCrown = ly <= girdleY;
          const curHw = isCrown
            ? tableHw + ((ly - tableY) / (girdleY - tableY)) * (girdleHw - tableHw)
            : girdleHw * (1 - (ly - girdleY) / (culetY - girdleY));

          if (curHw <= 0.4 || Math.abs(lx) > curHw) continue;

          const idx = y * W + x;
          const u = lx / curHw; // -1..+1 по ширине алмаза на текущей высоте

          // Светящийся рундист (пояс) и рёбра граней
          const onGirdle = Math.abs(ly - girdleY) <= 1.0;
          let fnx = 0;
          let fny = -0.35;
          let onRidge = onGirdle || Math.abs(u) >= 0.94;
          let facetPalette = 0; // 0 = plat, 1 = brand, 2 = cyan, 3 = gold

          if (isCrown) {
            const cProg = (ly - tableY) / (girdleY - tableY);
            const tableLimit = 0.56 * (1 - 0.18 * cProg);
            if (Math.abs(u) <= tableLimit && ly <= tableY + 11.5) {
              // Верхняя площадка бриллианта (table)
              fnx = 0.08;
              fny = -0.55;
              onRidge = onRidge || Math.abs(Math.abs(u) - tableLimit) < 0.045 || ly <= tableY + 1.1 || Math.abs(ly - (tableY + 11.5)) < 0.85;
              facetPalette = 0;
            } else if (u < -0.52) {
              fnx = -0.76; fny = -0.32; facetPalette = 1;
              if (Math.abs(u + 0.52) < 0.04) onRidge = true;
            } else if (u < 0) {
              fnx = -0.32; fny = -0.45; facetPalette = 2;
              if (Math.abs(u) < 0.035) onRidge = true;
            } else if (u < 0.52) {
              fnx = 0.32; fny = -0.45; facetPalette = 0;
              if (Math.abs(u - 0.52) < 0.04) onRidge = true;
            } else {
              fnx = 0.76; fny = -0.32; facetPalette = 1;
            }
          } else {
            // Павильон (нижний конус с внутренним преломлением)
            if (u < -0.46) {
              fnx = -0.68; fny = 0.28; facetPalette = 1;
              if (Math.abs(u + 0.46) < 0.045) onRidge = true;
            } else if (u < 0) {
              fnx = 0.26; fny = 0.18; facetPalette = 0;
              if (Math.abs(u) < 0.038) onRidge = true;
            } else if (u < 0.46) {
              fnx = -0.26; fny = 0.18; facetPalette = 2;
              if (Math.abs(u - 0.46) < 0.045) onRidge = true;
            } else {
              fnx = 0.68; fny = 0.28; facetPalette = 3;
            }
          }

          const fnz = Math.sqrt(Math.max(0.1, 1 - fnx * fnx - fny * fny));
          const dot = clamp01(fnx * lightX + fny * lightY + fnz * 0.78);
          const fireFlash = Math.pow(dot, 4.2) * 0.65;
          const val = clamp01(0.22 + dot * 0.54 + fireFlash + (onRidge ? 0.30 : 0));

          if (onRidge || fireFlash > 0.36) {
            pixels[idx] = mapPlatIdx(clamp01(val + 0.18));
          } else if (facetPalette === 1) {
            pixels[idx] = mapBodyIdx(0.28 + val * 0.68);
          } else if (facetPalette === 2) {
            pixels[idx] = mapGemCyanIdx(0.26 + val * 0.70);
          } else if (facetPalette === 3) {
            pixels[idx] = mapGoldIdx(0.32 + val * 0.65);
          } else {
            pixels[idx] = mapPlatIdx(val);
          }
        }
      }

      const p1 = Math.pow(breath, 1.45);
      const p2 = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.38), 1.45);
      const p3 = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.72), 1.5);
      splatEightRayJewelStar(pixels, W, H, 22, 26, 8.8 * (0.45 + 0.55 * p1), p1, mapPlatIdx, false, false);
      splatEightRayJewelStar(pixels, W, H, 91, 28, 8.2 * (0.45 + 0.55 * p2), p2, mapGoldIdx, false, false);
      splatFourPointSparkle(pixels, W, H, 18, 78, 6.2 * (0.4 + 0.6 * p3), 6.2 * (0.4 + 0.6 * p3), p3, mapGemCyanIdx, false, false);
      splatFourPointSparkle(pixels, W, H, 93, 80, 6.4 * (0.4 + 0.6 * p1), 6.4 * (0.4 + 0.6 * p1), p1, mapGoldIdx, false, false);
    } else {
      // 'coins': Каскад из трёх чеканных 3D золотых монет с волновой левитацией и искрами
      const bobBackL = -3.2 * ampScale * Math.sin(theta - 1.15);
      const bobBackR = -3.4 * ampScale * Math.sin(theta - 2.30);
      const bobFront = -4.0 * ampScale * sinT;

      const coinDefs = [
        { cx: 34.0, cy: 49.0 + bobBackL, R: 19.5, rim: 3.6, tilt: -0.45, sheen: -0.7 + ((phase + 0.33) % 1) * 1.4 },
        { cx: 78.0, cy: 45.0 + bobBackR, R: 19.5, rim: 3.6, tilt: -0.30, sheen: -0.7 + ((phase + 0.66) % 1) * 1.4 },
        { cx: 56.0, cy: 67.0 + bobFront, R: 23.8, rim: 4.6, tilt: -0.38 - sinT * 0.18, sheen: -0.75 + phase * 1.5 }
      ];

      for (let c = 0; c < coinDefs.length; c++) {
        const cd = coinDefs[c];
        const y0 = Math.max(0, Math.floor(cd.cy - cd.R - 2));
        const y1 = Math.min(H - 1, Math.ceil(cd.cy + cd.R + cd.rim + 2));
        const x0 = Math.max(0, Math.floor(cd.cx - cd.R - 2));
        const x1 = Math.min(W - 1, Math.ceil(cd.cx + cd.R + 2));

        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const cIdx = evalCoin3DPixel(x, y, cd.cx, cd.cy, cd.R, cd.rim, cd.tilt, cd.sheen);
            if (cIdx !== 0) {
              pixels[y * W + x] = cIdx;
            }
          }
        }
      }

      const p1 = Math.pow(breath, 1.45);
      const p2 = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.5), 1.45);
      splatEightRayJewelStar(pixels, W, H, 56, 17, 8.6 * (0.45 + 0.55 * p1), p1, mapGoldIdx, false, false);
      splatFourPointSparkle(pixels, W, H, 15, 76, 6.4 * (0.4 + 0.6 * p2), 6.4 * (0.4 + 0.6 * p2), p2, mapGoldIdx, false, false);
      splatFourPointSparkle(pixels, W, H, 96, 74, 6.6 * (0.4 + 0.6 * p1), 6.6 * (0.4 + 0.6 * p1), p1, mapPlatIdx, false, false);
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}
/* =========================================================================
   2. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
   ========================================================================= */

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
    stateLootbox.accentColor = sanitizeHex(saved.accentColor, resolved.accentColor);
    stateLootbox.shimmerColor = sanitizeHex(saved.shimmerColor, resolved.shimmerColor);
    stateLootbox.borderDarkColor = sanitizeHex(saved.borderDarkColor, resolved.borderDarkColor);
    stateLootbox.titleColor = sanitizeHex(saved.titleColor, resolved.titleColor);
    stateLootbox.highlightColor = sanitizeHex(saved.highlightColor, resolved.highlightColor);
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
  const panelBgHex = isLightSurface
    ? deriveSolidTintHex(cardBgHex, '#FFFFFF', 0.25)
    : deriveSolidTintHex(rawSubHex, rawAccentHex, 0.06);

  const stepTextHex = isLightSurface
    ? deriveSolidTintHex(subtitleHex, '#232634', 0.35)
    : '#C8CAD6';

  const stepSubHex = isLightSurface
    ? deriveSolidTintHex(mutedHex, '#5E6375', 0.28)
    : deriveSolidTintHex(mutedHex, anchorHex, 0.24);

  const stepDoneHex = isLightSurface
    ? deriveSolidTintHex(highlightHex, '#3D4254', 0.35)
    : deriveSolidTintHex(subtitleHex, highlightHex, 0.22);

  const trackStartHex = isLightSurface
    ? '#A6ACB8'
    : deriveSolidTintHex(panelBgHex, '#9CA3AF', 0.32);

  const trackMidHex = isLightSurface
    ? '#646A7A'
    : deriveSolidTintHex(panelBgHex, '#D1D5DB', 0.62);

  return {
    cardBgHex,
    panelBgHex,
    panelBorderHex: deriveSolidTintHex(panelBgHex, isLightSurface ? '#1C1E26' : '#FFFFFF', isLightSurface ? 0.14 : 0.08),
    cardBorderHex: deriveSolidTintHex(cardBgHex, rawAccentHex, isLightSurface ? 0.35 : 0.32),
    titleHex,
    subtitleHex,
    mutedHex,
    kickerHex: deriveSolidTintHex(mutedHex, anchorHex, 0.08),
    stepTextHex,
    stepSubHex,
    stepDoneHex,
    accentHex: rawAccentHex,
    highlightHex,
    dividerHex,
    trackStartHex,
    trackMidHex,
    glowShadow: rgbaString(hexToRgb(rawAccentHex), 0.20)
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
    subtitleHex: (resolved.subtitleColor || '#C8CAD6').toUpperCase(),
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
    .gh-lb-step { color: ${nativeDark.stepTextHex} !important; }
    .gh-lb-sub { color: ${nativeDark.stepSubHex} !important; }
  }
</style>`;
}

function buildLootboxEmailHtml(forPreview = false) {
  const tokens = computeLootboxColorTokens();
  const isCardMode = tokens.isCardMode;
  const usePreviewDark = forPreview && stateLootbox.previewTheme === 'dark';
  const pal = usePreviewDark ? tokens.previewDark : tokens.base;
  const lockSurface = forPreview ? false : tokens.lockSurface;
  const isInboxExport = !forPreview && stateLootbox.channelMode === 'inbox';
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
  const stepClsAttr = hasNativeDark ? ' class="gh-lb-step"' : '';
  const subClsAttr = hasNativeDark ? ' class="gh-lb-sub"' : '';

  const iconPx = isInboxExport ? 46 : 52;
  const iconLinkOpen = safeHref
    ? `<a href="${safeHref}"${forPreview ? ' onclick="return false;"' : ''} style="display: inline-block; text-decoration: none; border: 0;">`
    : '';
  const iconLinkClose = safeHref ? '</a>' : '';

  const amountHtml = safeSubAmount
    ? ` <strong${titleClsAttr} style="font-size: ${isInboxExport ? '13px' : '14px'}; color: ${pal.titleHex}; font-weight: 700;">${safeSubAmount}</strong>`
    : '';
  const subLineHtml = `${safeSubPrefix}${amountHtml}${safeSubSuffix ? ` ${safeSubSuffix}` : ''}`;

  const stepsCount = sanitizeInt(stateLootbox.stepsCount, 4, 6, 6);
  const activeSteps = stateLootbox.steps.slice(0, stepsCount);
  const targetIdx = clamp(sanitizeInt(stateLootbox.targetStep, 1, stepsCount, stepsCount) - 1, 0, stepsCount - 1);
  const colPct = (100 / stepsCount).toFixed(2);

  const numCellsHtml = activeSteps.map((st, idx) => {
    const isFocus = stateLootbox.focusMode === 'final' ? idx === stepsCount - 1 : idx === targetIdx;
    const isReached = stateLootbox.focusMode === 'progress' && idx < targetIdx;
    const color = isFocus ? pal.accentHex : (isReached ? pal.stepDoneHex : pal.stepTextHex);
    const weight = isFocus ? '800' : '700';
    const clsAttr = isFocus ? '' : stepClsAttr;
    return `<td width="${colPct}%"${clsAttr} style="text-align: center; padding: 0 2px; font-size: ${isInboxExport ? '12px' : '13px'}; font-weight: ${weight}; color: ${color};">${escapeHtmlText(st.num)}</td>`;
  }).join('');

  const labelCellsHtml = activeSteps.map((st, idx) => {
    const isFocus = stateLootbox.focusMode === 'final' ? idx === stepsCount - 1 : idx === targetIdx;
    const isReached = stateLootbox.focusMode === 'progress' && idx < targetIdx;
    const titleColor = isFocus ? pal.titleHex : (isReached ? pal.stepDoneHex : pal.stepTextHex);
    const subColor = isFocus ? pal.subtitleHex : pal.stepSubHex;
    const titleWeight = isFocus ? '700' : '400';
    const titleSize = isInboxExport ? '10.5px' : '11.5px';
    const subSize = isInboxExport ? '9px' : '9.5px';
    const safeTitle = escapeHtmlText(st.title);
    const safeSub = escapeHtmlText(st.sub);
    const subDiv = safeSub
      ? `<div${subClsAttr} style="font-size: ${subSize}; color: ${subColor};">${safeSub}</div>`
      : '';
    return `<td width="${colPct}%" style="text-align: center; vertical-align: top; padding: 0 2px; line-height: 1.2;"><div${isFocus ? titleClsAttr : stepClsAttr} style="font-size: ${titleSize}; font-weight: ${titleWeight}; color: ${titleColor};">${safeTitle}</div>${subDiv}</td>`;
  }).join('');

  const fillPct = stepsCount > 1
    ? Math.round(((stateLootbox.focusMode === 'final' ? stepsCount - 1 : targetIdx) / (stepsCount - 1)) * 100)
    : 100;
  const barBgStyle = stateLootbox.focusMode === 'progress' && fillPct < 100
    ? `linear-gradient(90deg, ${pal.highlightHex} 0%, ${pal.accentHex} ${Math.max(12, fillPct)}%, ${pal.panelBorderHex} ${Math.max(12, fillPct)}%, ${pal.panelBorderHex} 100%);`
    : `linear-gradient(90deg, ${pal.trackStartHex} 0%, ${pal.trackMidHex} 62%, ${pal.accentHex} 100%);`;

  const panelBgCss = surfaceBgStyle(pal.panelBgHex, lockSurface);
  const panelStyle = `background-color: ${pal.panelBgHex}; background-image: url('${bgGifUrl}'); background-repeat: ${bgMeta.cssRepeat}; background-position: ${bgMeta.cssPos}; background-size: ${bgMeta.cssSize}; border: 1px solid ${pal.panelBorderHex}; border-radius: 10px; padding: ${isInboxExport ? '9px 10px' : '11px 12px'}; margin-bottom: ${isInboxExport ? '7px' : '9px'};`;

  const headerTable = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse; margin-bottom: ${isInboxExport ? '8px' : '10px'};">
          <tr>
            <td width="${iconPx + 14}" style="padding: 4px 12px 0 0; vertical-align: middle; font-size: 0; line-height: 0;">
              ${iconLinkOpen}<img src="${iconGifUrl}" alt="${iconMeta.alt}" width="${iconPx}" height="${iconPx}" style="display: block; width: ${iconPx}px; min-width: ${iconPx}px; max-width: ${iconPx}px; height: ${iconPx}px; border: 0;" />${iconLinkClose}
            </td>
            <td style="padding: 4px 0 0 0; vertical-align: middle;">
              <div${titleClsAttr} style="font-size: ${isInboxExport ? '14.5px' : '15.5px'}; font-weight: 700; color: ${pal.titleHex}; line-height: 1.25; margin-bottom: 2px;">${safeHeadline}</div>
              <div${copyClsAttr} style="font-size: ${isInboxExport ? '13px' : '14px'}; color: ${pal.subtitleHex}; line-height: 1.38;">${subLineHtml}</div>
            </td>
          </tr>
        </table>`;

  const stepsPanel = `<div${panelClsAttr} style="${panelStyle}">
          <div${mutedClsAttr} style="font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.7px; color: ${pal.kickerHex}; margin-bottom: 6px;">${safeKicker}</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 6px;">
            <tr>${numCellsHtml}</tr>
          </table>
          <div style="height: 3px; background: ${barBgStyle} border-radius: 3px; margin-bottom: 7px; font-size: 0; line-height: 0;">&nbsp;</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: collapse;">
            <tr>${labelCellsHtml}</tr>
          </table>
        </div>`;

  const footerHtml = safeFooter
    ? `\n        <div${mutedClsAttr} style="font-size: ${isInboxExport ? '12px' : '13px'}; line-height: 1.4; color: ${pal.mutedHex};">${safeFooter}</div>`
    : '';

  const innerBody = `<div style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; color: ${pal.subtitleHex}; font-size: ${isInboxExport ? '13.5px' : '14.5px'}; line-height: 1.45; text-align: left;">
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
   4. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (<100 КБ КОНТРОЛЬ) И HTML-КОДА
   ========================================================================= */

function rebuildLootboxGifsAndRender() {
  setRenderStatus('Генерация...');
  try {
    clearManagedBlobs('lootbox');
    const resolved = getResolvedLootboxTheme();
    stateLootbox.cardBgColor = resolved.cardBgColor;

    const colors = {
      accentRgb: hexToRgb(stateLootbox.accentColor),
      shimmerRgb: hexToRgb(stateLootbox.shimmerColor),
      borderDarkRgb: hexToRgb(stateLootbox.borderDarkColor),
      highlightRgb: hexToRgb(stateLootbox.highlightColor)
    };

    const masterPalette = buildLootboxMasterPalette(colors);
    const profile = getSpeedProfile(stateLootbox.speedKey);
    const anim = {
      frameCount: profile.frames,
      iconKind: stateLootbox.iconKind,
      motionScale: getMotionScale(stateLootbox.motionMode),
      bgIntensity: stateLootbox.bgIntensity
    };

    const iconMeta = ICON_META[stateLootbox.iconKind] || ICON_META.lootbox;
    const bgMeta = getLootboxBgMeta(stateLootbox.subtype);

    const iconBytes = generateLootboxIcon112x112Gif(masterPalette, anim);
    const bgBytes = generateLootboxBgGif(stateLootbox.subtype, masterPalette, anim);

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
          <div class="w-11 h-11 rounded-lg checkerboard border border-[#242735] shrink-0 overflow-hidden" style="background-image: url('${bgAsset.dataUrl}'); background-size: 64px 44px; background-repeat: repeat; background-position: center top;"></div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(bgAsset.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(bgAsset.dims)} • ${formatAssetSizeHtml(bgAsset)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-lb-cdn="${escapeHtmlText(bgMeta.cdnKey)}" value="${escapeHtmlText(stateLootbox.cdnUrls[bgMeta.cdnKey] || '')}" placeholder="CDN URL фоновой анимации (https://...gif)" class="lb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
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
  stateLootbox.highlightColor = resolved.highlightColor;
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
      const surfaceHex = stateLootbox.previewTheme === 'dark'
        ? (resolved.darkTheme.cardBgColor || resolved.cardBgColor)
        : resolved.cardBgColor;
      return {
        presetKey: stateLootbox.presetKey,
        baseProjectKey: stateLootbox.baseProjectKey,
        isCustom: isLootboxPaletteCustom(resolved),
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
      stateLootbox.layoutMode = sanitizeEnum(btn.getAttribute('data-lb-layout'), VALID_LAYOUTS, 'open');
      syncLootboxControlsFromState();
      updateLootboxUiViews(false);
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
      updateLootboxCodeOutput();
      saveLootboxState();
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
