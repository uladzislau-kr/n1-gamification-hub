/**
 * tab-advent.js — Модуль «Адвент-календарь» (Gamification Hub — Email & Inbox)
 * Анимированный блок ежедневных акций (Customer.io / Gmail Dark Mode / Apple Mail / Inbox):
 *   - Верхняя лента дат: 5 дней (-2, -1, Сегодня, +1, +2) или 3 дня (Вчера, Сегодня, Завтра)
 *     с чётким разделением прошедших (✓), активного сегодняшнего и будущих закрытых дней
 *     + автоматическая компактная ужимка типографики и отступов для канала Inbox
 *   - Карточка сегодняшнего оффера (бейдж, заголовок, подзаголовок, опциональный промокод)
 *     + структурированный блок условий оффера (до 3 ключевых параметров + текстовая сноска правил)
 *
 * Подтипы (20 FPS, delayCs = 5, все GIF < 100 КБ):
 *   1. spotlight — «Сияние даты» (advent-day-aura-140x140.gif на активной дате + advent-divider-480x2.gif с кометным импульсом)
 *   2. showcase  — «Витрина оффера» (advent-card-200x200.gif вокруг карточки + ювелирный кластер advent-sparkle-48x48.gif)
 *   3. festive   — «Festive» (Прозрачная Retina 2x 8-битная шапка repeat-x на ручной 256-цветной мастер-палитре:
 *                  пушистый 3D еловый лапник 320×64 → 160×32px с ярко мерцающими 4-цветными лампами и 8-лучевыми звёздами /
 *                  двойная нить с огоньками и микро-боке 320×60 → 160×30px /
 *                  контрастные 3D-сугробы с гранёными сосульками и живым параллакс-снегопадом 320×64 → 160×32px /
 *                  сатиновый кант с золотыми подвесками 320×48 → 160×24px
 *                  + фоновые частицы второго плана «Снег» / «Боке» 264×110 no-repeat 20 FPS с сохранением оригинального
 *                  цвета при светлой инверсии Gmail Dark Mode через hard-light композитинг
 *                  + регуляторы яркости/интенсивности 40–150% + 4 анимированные 3D-иконки 48×48 → 20×20px + снег на датах)
 *
 * Dark Mode & Кросс-клиентская защита:
 *   - border-collapse: separate !important; на всех таблицах со скруглениями (защита от глобального CSS в Retrobet).
 *   - Умная поверхность по пресету: при lockDarkSurface = true (RollXO, Jet4bet) удерживает тёмный фон через
 *     linear-gradient(#hex, #hex) даже поверх фоновых GIF-частиц; при lockDarkSurface = false (остальные 15 проектов) —
 *     сплошные проектные HEX и сохранение истинного цвета частиц при инверсии карточки.
 * Экспорт: adventTab (контракт вкладки для index.html)
 */

import {
  PureGifEncoder,
  hexToRgb,
  rgbToHex,
  clamp,
  clamp01,
  lerpColor,
  rgbaString,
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
  formatHtmlForInbox,
  syncCodePreWrapping,
  setRenderStatus,
  syncSegmentedGroup,
  highlightBgGroup,
  bindColorPair
} from './core.js';

import {
  ADVENT_PRESETS,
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

const ADVENT_FRAME_DELAY_CS = 5; // Честные 20 FPS (50 мс/кадр)
const VALID_SUBTYPES = ['spotlight', 'showcase', 'festive'];
const VALID_DAY_COUNTS = [5, 3];
const VALID_DATE_FORMATS = ['en', 'ru', 'dot'];
const VALID_GLOW_STYLES = ['conic', 'shimmer'];
const VALID_THICKNESS = [1, 2, 3];
const VALID_SPEED_KEYS = ['calm', 'mid', 'fast'];
const VALID_WRAPS = ['trtd', 'table'];
const VALID_CHANNELS = ['email', 'inbox'];
const VALID_FESTIVE_DECORS = ['lights', 'bulbs', 'frost', 'cane'];
const VALID_FESTIVE_ICONS = ['snowflake', 'gift', 'tree', 'bauble'];
const VALID_FESTIVE_SNOW = ['on', 'minimal'];
const VALID_FESTIVE_BG_FX = ['none', 'snow', 'bokeh'];
const VALID_PREVIEW_THEMES = ['base', 'dark'];
const REMOVED_LEGACY_BG_HEXES = new Set(['#19162B', '#132226', '#1F1724']);

const SPEED_PROFILES = {
  calm: { frames: 54, bgFrames: 96, fullCycleSec: '5.4с', subCycleSec: '2.7с', label: 'Спокойно' },
  mid:  { frames: 40, bgFrames: 72, fullCycleSec: '4.0с', subCycleSec: '2.0с', label: 'Умеренно' },
  fast: { frames: 28, bgFrames: 52, fullCycleSec: '2.8с', subCycleSec: '1.4с', label: 'Динамично' }
};

const FESTIVE_BOKEH_DIM_LADDER = [
  { w: 264, h: 110 },
  { w: 240, h: 100 },
  { w: 216, h: 90 },
  { w: 192, h: 80 }
];

const FESTIVE_SNOW_DIM_LADDER = [
  { w: 384, h: 192 },
  { w: 352, h: 176 },
  { w: 320, h: 160 },
  { w: 280, h: 140 }
];

const MONTHS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTHS_RU = ['ЯНВ', 'ФЕВ', 'МАР', 'АПР', 'МАЙ', 'ИЮН', 'ИЮЛ', 'АВГ', 'СЕН', 'ОКТ', 'НОЯ', 'ДЕК'];

const BAYER_4X4 = new Uint8Array([
   0,  8,  2, 10,
  12,  4, 14,  6,
   3, 11,  1,  9,
  15,  7, 13,  5
]);

function getFestiveGarlandMeta(decorMode) {
  if (decorMode === 'lights') {
    return {
      width: 320,
      height: 64,
      cssHeight: 32,
      rawDims: '320×64',
      dimsLabel: '320×64 → 160×32',
      filename: 'advent-festive-lights-320x64.gif',
      placeholder: 'URL_GIF_ADVENT_FESTIVE_TOP_320X64',
      mainTopPad: 3,
      thumbH: 20
    };
  }
  if (decorMode === 'bulbs') {
    return {
      width: 320,
      height: 60,
      cssHeight: 30,
      rawDims: '320×60',
      dimsLabel: '320×60 → 160×30',
      filename: 'advent-festive-bulbs-320x60.gif',
      placeholder: 'URL_GIF_ADVENT_FESTIVE_TOP_320X60',
      mainTopPad: 3,
      thumbH: 19
    };
  }
  if (decorMode === 'cane') {
    return {
      width: 320,
      height: 48,
      cssHeight: 24,
      rawDims: '320×48',
      dimsLabel: '320×48 → 160×24',
      filename: 'advent-festive-cane-320x48.gif',
      placeholder: 'URL_GIF_ADVENT_FESTIVE_TOP_320X48',
      mainTopPad: 3,
      thumbH: 16
    };
  }
  return {
    width: 320,
    height: 64,
    cssHeight: 32,
    rawDims: '320×64',
    dimsLabel: '320×64 → 160×32',
    filename: 'advent-festive-frost-320x64.gif',
    placeholder: 'URL_GIF_ADVENT_FESTIVE_TOP_320X64',
    mainTopPad: 3,
    thumbH: 20
  };
}

function getFestiveBgMeta(fxMode) {
  if (fxMode === 'bokeh') {
    return {
      width: 264,
      height: 110,
      dimsLabel: '264×110 (20 FPS UI)',
      filename: 'advent-festive-bg-bokeh-264x110.gif',
      placeholder: 'URL_GIF_ADVENT_FESTIVE_BG_BOKEH_264X110',
      cssRepeat: 'no-repeat',
      cssPos: 'center center',
      cssSize: '100% 100%'
    };
  }
  return {
    width: 384,
    height: 192,
    dimsLabel: '384×192 (20 FPS UI)',
    filename: 'advent-festive-bg-snow-384x192.gif',
    placeholder: 'URL_GIF_ADVENT_FESTIVE_BG_SNOW_384X192',
    cssRepeat: 'no-repeat',
    cssPos: 'center center',
    cssSize: '100% 100%'
  };
}

const stateAdvent = {
  subtype: 'spotlight',
  wrapMode: 'trtd',
  channelMode: 'email',
  presetKey: 'spirit',
  baseProjectKey: 'spirit',
  previewTheme: 'base',
  daysWindow: 5,
  currentDateIso: '2026-12-11',
  dateFormat: 'en',
  todayLabel: 'TODAY',
  offerBadge: "TODAY'S GIFT",
  offerTitle: '100% RELOAD + 75 FS',
  offerSubtitle: 'Up to $500 + Free Spins in Gates of Olympus',
  promoCode: 'ADVENT11',
  term1Label: 'Min. Deposit',
  term1Value: '$30',
  term2Label: 'Wager',
  term2Value: 'x35',
  term3Label: 'Valid',
  term3Value: '24 Hours',
  termsNote: 'Activate code at deposit. Offer expires today at 23:59 UTC.',
  accentColor: '#FCB853',
  shimmerColor: '#FFF7D6',
  borderDarkColor: '#8C4A27',
  cardBgColor: '#1A1A2E',
  offerTitleColor: '#FFFFFF',
  highlightColor: '#FCB853',
  previewEmailBg: '#1B1B33',
  bottomPadding: 20,
  speedKey: 'calm',
  glowStyle: 'conic',
  thickness: 2,
  festiveDecor: 'lights',
  festiveIcon: 'snowflake',
  festiveSnow: 'on',
  festiveBrightness: 100,
  festiveBgFx: 'snow',
  festiveBgIntensity: 100,
  cdnUrls: {
    dayAura: '',
    divider: '',
    cardBorder: '',
    sparkle: '',
    festiveGarland: '',
    festiveIcon: '',
    festiveBg: ''
  },
  assets: {
    dayAura: null,
    divider: null,
    cardBorder: null,
    sparkle: null,
    festiveGarland: null,
    festiveIcon: null,
    festiveBg: null
  }
};

let listenersBound = false;
let presetDropdownInstance = null;

function getSpeedProfile(speedKey) {
  return SPEED_PROFILES[speedKey] || SPEED_PROFILES.calm;
}

function getResolvedAdventTheme() {
  return resolvePresetTheme(
    ADVENT_PRESETS,
    stateAdvent.presetKey,
    stateAdvent.baseProjectKey,
    'spirit'
  );
}

function isAdventPaletteCustom(resolved = getResolvedAdventTheme()) {
  return (
    stateAdvent.accentColor.toUpperCase() !== resolved.accentColor.toUpperCase() ||
    stateAdvent.shimmerColor.toUpperCase() !== resolved.shimmerColor.toUpperCase() ||
    stateAdvent.borderDarkColor.toUpperCase() !== resolved.borderDarkColor.toUpperCase() ||
    stateAdvent.offerTitleColor.toUpperCase() !== resolved.offerTitleColor.toUpperCase() ||
    stateAdvent.highlightColor.toUpperCase() !== resolved.highlightColor.toUpperCase()
  );
}

function sanitizeIsoDate(val, fallback = '2026-12-11') {
  const s = String(val || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return fallback;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return fallback;
  }
  return s;
}

/* =========================================================================
   1. МАСТЕР-ПАЛИТРЫ И ГЕОМЕТРИЧЕСКИЕ 3D / SDF ПРИМИТИВЫ
   ========================================================================= */

function build7BitGradientPalette(stops) {
  const palette = [[0, 0, 0]];
  for (let i = 1; i < 128; i++) {
    const t = (i - 1) / 126;
    let c = stops[stops.length - 1].rgb;
    for (let s = 0; s < stops.length - 1; s++) {
      const s0 = stops[s];
      const s1 = stops[s + 1];
      if (t >= s0.pos && t <= s1.pos) {
        const localT = (t - s0.pos) / Math.max(0.0001, s1.pos - s0.pos);
        c = lerpColor(s0.rgb, s1.rgb, localT);
        break;
      }
    }
    palette.push(c);
  }
  return palette;
}

/**
 * Ручная высококонтрастная 256-цветная мастер-палитра для Festive-шапок и 3D-иконок (index 0 = прозрачный):
 *   - 1..42   (42 сл.): 3D хвоя лапника (глубокая тень -> изумрудная ель -> солнечная хвоя -> морозный кончик)
 *   - 43..96  (54 сл.): 3D снег, сосульки и кристаллы (ледниковая синяя тень -> голубой лёд -> чистый снег)
 *   - 97..144 (48 сл.): брендовый корпус / сатин (глубокая тень borderDark -> accent -> shimmer -> белый блик)
 *   - 145..190 (46 сл.): рождественское золото / highlight (тёмная бронза -> золото -> шампань -> белое ядро)
 *   - 191..208 (18 сл.): ягодный рубин (тёмное стекло в паузе -> алый рубин -> розово-белая нить накала)
 *   - 209..226 (18 сл.): сапфировый лёд (тёмный сапфир в паузе -> неоновый голубой -> алмазное ядро)
 *   - 227..244 (18 сл.): изумрудный огонь (тёмный изумруд в паузе -> яркий изумруд -> мятно-белое ядро)
 *   - 245..255 (11 сл.): графитовый провод и металлические цоколи патронов
 */
function buildAdventFestiveMasterPalette(colors) {
  const palette = new Array(256);
  palette[0] = [0, 0, 0];

  const snowPure = [255, 255, 255];

  // 1..42: 3D еловая хвоя
  for (let i = 0; i < 42; i++) {
    const t = i / 41;
    let rgb;
    if (t <= 0.40) {
      rgb = lerpColor([8, 28, 19], [22, 84, 54], t / 0.40);
    } else if (t <= 0.80) {
      rgb = lerpColor([22, 84, 54], [74, 186, 122], (t - 0.40) / 0.40);
    } else {
      rgb = lerpColor([74, 186, 122], [198, 246, 218], (t - 0.80) / 0.20);
    }
    palette[1 + i] = rgb;
  }

  // 43..96: 3D снег, гранёный лёд сосулек и резные снежинки
  const iceShadow = [76, 128, 192];
  const iceMid = [134, 186, 238];
  const snowSoft = [218, 238, 255];
  for (let i = 0; i < 54; i++) {
    const t = i / 53;
    let rgb;
    if (t <= 0.34) {
      rgb = lerpColor(iceShadow, iceMid, t / 0.34);
    } else if (t <= 0.72) {
      rgb = lerpColor(iceMid, snowSoft, (t - 0.34) / 0.38);
    } else {
      rgb = lerpColor(snowSoft, snowPure, (t - 0.72) / 0.28);
    }
    palette[43 + i] = rgb;
  }

  // 97..144: Брендовый акцент, сатиновый кант и корпус 3D-игрушек
  const deepBrand = lerpColor(colors.borderDarkRgb, [18, 10, 22], 0.36);
  const brightBrand = lerpColor(colors.accentRgb, colors.shimmerRgb, 0.64);
  for (let i = 0; i < 48; i++) {
    const t = i / 47;
    let rgb;
    if (t <= 0.28) {
      rgb = lerpColor(deepBrand, colors.borderDarkRgb, t / 0.28);
    } else if (t <= 0.64) {
      rgb = lerpColor(colors.borderDarkRgb, colors.accentRgb, (t - 0.28) / 0.36);
    } else if (t <= 0.88) {
      rgb = lerpColor(colors.accentRgb, brightBrand, (t - 0.64) / 0.24);
    } else {
      rgb = lerpColor(brightBrand, snowPure, (t - 0.88) / 0.12);
    }
    palette[97 + i] = rgb;
  }

  // 145..190: Тёплое золото / highlight и золотые лампочки
  const goldDark = lerpColor(colors.highlightRgb, [42, 24, 8], 0.68);
  const goldMid = lerpColor(colors.highlightRgb, [252, 186, 48], 0.38);
  const goldBright = lerpColor(goldMid, [255, 242, 184], 0.65);
  for (let i = 0; i < 46; i++) {
    const t = i / 45;
    let rgb;
    if (t <= 0.30) {
      rgb = lerpColor(goldDark, goldMid, t / 0.30);
    } else if (t <= 0.72) {
      rgb = lerpColor(goldMid, goldBright, (t - 0.30) / 0.42);
    } else {
      rgb = lerpColor(goldBright, snowPure, (t - 0.72) / 0.28);
    }
    palette[145 + i] = rgb;
  }

  // 191..208: Рубиновые лампочки (от тёмного стекла в паузе до яркой вспышки)
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    let rgb;
    if (t <= 0.32) {
      rgb = lerpColor([68, 12, 28], [186, 26, 64], t / 0.32);
    } else if (t <= 0.72) {
      rgb = lerpColor([186, 26, 64], [255, 82, 122], (t - 0.32) / 0.40);
    } else {
      rgb = lerpColor([255, 82, 122], [255, 245, 248], (t - 0.72) / 0.28);
    }
    palette[191 + i] = rgb;
  }

  // 209..226: Сапфирово-ледяные лампочки
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    let rgb;
    if (t <= 0.32) {
      rgb = lerpColor([16, 40, 88], [32, 118, 220], t / 0.32);
    } else if (t <= 0.72) {
      rgb = lerpColor([32, 118, 220], [88, 204, 255], (t - 0.32) / 0.40);
    } else {
      rgb = lerpColor([88, 204, 255], [246, 253, 255], (t - 0.72) / 0.28);
    }
    palette[209 + i] = rgb;
  }

  // 227..244: Изумрудные лампочки
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    let rgb;
    if (t <= 0.32) {
      rgb = lerpColor([10, 58, 36], [18, 158, 96], t / 0.32);
    } else if (t <= 0.72) {
      rgb = lerpColor([18, 158, 96], [62, 236, 156], (t - 0.32) / 0.40);
    } else {
      rgb = lerpColor([62, 236, 156], [240, 255, 248], (t - 0.72) / 0.28);
    }
    palette[227 + i] = rgb;
  }

  // 245..255: Графитовый провод и металлические цоколи
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    palette[245 + i] = t < 0.5
      ? lerpColor([30, 34, 46], [76, 84, 104], t / 0.5)
      : lerpColor([76, 84, 104], [156, 166, 188], (t - 0.5) / 0.5);
  }

  return palette;
}

const advPineIdx = (v) => 1 + Math.min(41, Math.round(clamp01(v) * 41));
const advFrostIdx = (v) => 43 + Math.min(53, Math.round(clamp01(v) * 53));
const advBrandIdx = (v) => 97 + Math.min(47, Math.round(clamp01(v) * 47));
const advGoldIdx = (v) => 145 + Math.min(45, Math.round(clamp01(v) * 45));
const advRubyIdx = (v) => 191 + Math.min(17, Math.round(clamp01(v) * 17));
const advIceBulbIdx = (v) => 209 + Math.min(17, Math.round(clamp01(v) * 17));
const advEmeraldIdx = (v) => 227 + Math.min(17, Math.round(clamp01(v) * 17));
const advMetalIdx = (v) => 245 + Math.min(10, Math.round(clamp01(v) * 10));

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

function sixRaySnowflakeField(dx, dy, radius) {
  const rSq = dx * dx + dy * dy;
  if (rSq > (radius + 1.2) * (radius + 1.2)) return 0;
  const r = Math.sqrt(rSq);
  const c60 = 0.8660254;
  const s60 = 0.5;

  const axes = [
    [dy, Math.abs(dx)],
    [dx * c60 + dy * s60, Math.abs(-dx * s60 + dy * c60)],
    [dx * c60 - dy * s60, Math.abs(dx * s60 + dy * c60)]
  ];

  let best = clamp01(1 - r / 1.85) * 0.95;
  const branchPos = radius * 0.55;
  const branchLen = radius * 0.35;

  for (let a = 0; a < 3; a++) {
    const along = axes[a][0];
    const perp = axes[a][1];
    const absAlong = Math.abs(along);

    if (absAlong <= radius) {
      const taper = 0.86 * (1 - 0.48 * (absAlong / radius));
      const armVal = clamp01(1 - perp / Math.max(0.34, taper));
      if (armVal > best) best = armVal;
    }

    const relAlong = absAlong - branchPos;
    if (relAlong >= -0.7 && relAlong <= branchLen + 0.7 && perp <= branchLen + 0.7) {
      const chevDist = Math.abs(perp - relAlong * 0.84);
      const chevVal = clamp01(1 - chevDist / 0.66) * 0.86;
      if (chevVal > best) best = chevVal;
    }
  }

  return best;
}

function periodicDeltaX(x, cx, periodW) {
  let d = (x - cx) % periodW;
  if (d > periodW * 0.5) d -= periodW;
  if (d < -periodW * 0.5) d += periodW;
  return d;
}

function splatAdventFourPointStar(pixels, W, H, cx, cy, rx, ry, power, mapper, wrapX = true) {
  if (power <= 0.08) return;
  const spanX = Math.ceil(rx + 1);
  const spanY = Math.ceil(ry + 1);

  for (let dy = -spanY; dy <= spanY; dy++) {
    const py = Math.round(cy) + dy;
    if (py < 0 || py >= H) continue;
    const fdy = py - cy;

    for (let dx = -spanX; dx <= spanX; dx++) {
      let px = Math.round(cx) + dx;
      const fdx = px - cx;
      if (wrapX) {
        px = ((px % W) + W) % W;
      } else if (px < 0 || px >= W) {
        continue;
      }

      const st = fourPointStarField(fdx, fdy, rx, ry);
      if (st > 0.13) {
        const lum = clamp01(0.45 + (st / 0.52) * 0.55 * (0.40 + 0.60 * power));
        pixels[py * W + px] = mapper(lum);
      }
    }
  }
}

function splatAdventEightRayStar(pixels, W, H, cx, cy, radius, power, mapper, wrapX = true) {
  if (power <= 0.10) return;
  const c45 = 0.70710678;
  const diagR = radius * 0.60;
  const span = Math.ceil(radius + 1);

  for (let dy = -span; dy <= span; dy++) {
    const py = Math.round(cy) + dy;
    if (py < 0 || py >= H) continue;
    const fdy = py - cy;

    for (let dx = -span; dx <= span; dx++) {
      let px = Math.round(cx) + dx;
      const fdx = px - cx;
      if (wrapX) {
        px = ((px % W) + W) % W;
      } else if (px < 0 || px >= W) {
        continue;
      }

      const stMain = fourPointStarField(fdx, fdy, radius * 1.06, radius * 0.94);
      const rx45 = (fdx + fdy) * c45;
      const ry45 = (fdy - fdx) * c45;
      const stDiag = fourPointStarField(rx45, ry45, diagR, diagR);
      const st = Math.max(stMain, stDiag * 0.90);

      if (st > 0.14) {
        const lum = clamp01(0.48 + ((st - 0.12) / 0.42) * 0.52 * (0.35 + 0.65 * power));
        pixels[py * W + px] = mapper(lum);
      }
    }
  }
}

/**
 * Отрисовывает объёмную 3D еловую хвоинку прямо в индексный буфер статики и карту освещённости хвои.
 */
function rasterizeIndexedSpruceNeedle(staticPixels, pineMask, pineLum, W, H, ax, ay, bx, by, halfThk, lumMin, lumMax) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 0.05) return;
  const len = Math.sqrt(lenSq);

  let nx = -vy / len;
  let ny = vx / len;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }

  const pad = halfThk + 0.8;
  const x0 = Math.floor(Math.min(ax, bx) - pad);
  const x1 = Math.ceil(Math.max(ax, bx) + pad);
  const y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad));
  const y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + pad));

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const h = clamp01(((px - ax) * vx + (py - ay) * vy) / lenSq);
      const cx = ax + vx * h;
      const cy = ay + vy * h;
      const ox = px - cx;
      const oy = py - cy;
      const dist = Math.sqrt(ox * ox + oy * oy);
      const localThk = halfThk * (1 - 0.44 * h * h);

      if (dist <= localThk) {
        const sideT = clamp01(0.5 + 0.5 * ((ox * nx + oy * ny) / Math.max(0.3, localThk)));
        const tipFrost = h > 0.78 ? (h - 0.78) * 0.65 : 0;
        const lum = clamp01(lumMin + (lumMax - lumMin) * (sideT * 0.82 + h * 0.18) + tipFrost);
        const wx = ((px % W) + W) % W;
        const idx = py * W + wx;
        staticPixels[idx] = advPineIdx(lum);
        pineMask[idx] = 1;
        pineLum[idx] = lum;
      }
    }
  }
}

function rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, sx, sy, dirAng, sprigLen, halfThk, isFront) {
  const cosD = Math.cos(dirAng);
  const sinD = Math.sin(dirAng);
  const baseMin = isFront ? 0.14 : 0.04;
  const baseMax = isFront ? 0.78 : 0.44;

  const stations = [0.06, 0.25, 0.44, 0.63, 0.82];
  for (let side = 1; side >= -1; side -= 2) {
    for (let k = 0; k < stations.length; k++) {
      const t = stations[k];
      const ox = sx + cosD * (sprigLen * t);
      const oy = sy + sinD * (sprigLen * t);
      const nLen = sprigLen * (0.76 - 0.22 * t);
      const nAng = dirAng + (0.64 - 0.13 * t) * side;
      const upperBoost = Math.sin(nAng) < Math.sin(dirAng) ? 0.12 : 0;

      rasterizeIndexedSpruceNeedle(
        staticPixels, pineMask, pineLum, W, H,
        ox, oy,
        ox + Math.cos(nAng) * nLen, oy + Math.sin(nAng) * nLen,
        halfThk * (1 - 0.12 * t),
        baseMin + upperBoost * 0.4,
        Math.min(0.95, baseMax + upperBoost)
      );
    }
  }

  rasterizeIndexedSpruceNeedle(
    staticPixels, pineMask, pineLum, W, H,
    sx + cosD * (sprigLen * 0.52), sy + sinD * (sprigLen * 0.52),
    sx + cosD * (sprigLen * 1.22), sy + sinD * (sprigLen * 1.22),
    halfThk * 0.92,
    baseMin + 0.08,
    Math.min(0.96, baseMax + 0.12)
  );
}

/* =========================================================================
   2. GIF89a ГЕНЕРАТОРЫ АДВЕНТ-КАЛЕНДАРЯ (20 FPS SMOOTH, ВСЕ GIF < 100 КБ)
   ========================================================================= */

/**
 * Ювелирная 7-битная GIF-рамка без пиксельной ступенчатости:
 * - 'conic' («Луч»): парные кометные лучи с ослепительно белым ядром, золотым шлейфом и вспышкой на углах
 * - 'shimmer' («Блик»): двойной фольгированный перелив (широкая сатиновая волна + узкий зеркальный блик)
 */
function generatePerimeterShimmerGif(width, height, ringX, ringY, colors, anim) {
  const W = width;
  const H = height;
  const frameCount = anim.frameCount;
  const quantSteps = 32;

  const brightMid = lerpColor(colors.accentRgb, colors.shimmerRgb, 0.65);
  const pureCore = lerpColor(colors.shimmerRgb, [255, 255, 255], 0.75);

  const palette = build7BitGradientPalette([
    { pos: 0.00, rgb: colors.borderDarkRgb },
    { pos: 0.36, rgb: colors.accentRgb },
    { pos: 0.72, rgb: brightMid },
    { pos: 0.90, rgb: colors.shimmerRgb },
    { pos: 1.00, rgb: pureCore }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: false,
    colorDepth: 7
  });

  const angles = new Float32Array(W * H);
  const diagProj = new Float32Array(W * H);
  const cornerBoost = new Float32Array(W * H);
  const ringIndices = [];

  for (let y = 0; y < H; y++) {
    const ny = ((y + 0.5) / H) - 0.5;
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (x < ringX || x >= W - ringX || y < ringY || y >= H - ringY) {
        ringIndices.push(idx);
        const nx = ((x + 0.5) / W) - 0.5;
        let ang = Math.atan2(ny, nx) / (2 * Math.PI);
        if (ang < 0) ang += 1;
        angles[idx] = ang;
        diagProj[idx] = ((x + 0.5) / W) * 0.64 + ((y + 0.5) / H) * 0.36;

        const cxDist = Math.abs(Math.abs(nx) - 0.44);
        const cyDist = Math.abs(Math.abs(ny) - 0.44);
        cornerBoost[idx] = Math.exp(-(cxDist * cxDist + cyDist * cyDist) / 0.012) * 0.16;
      }
    }
  }

  const solidAccentIdx = 1 + Math.round(0.36 * 126);
  const pixels = new Uint8Array(W * H);
  const ringLen = ringIndices.length;

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    pixels.fill(solidAccentIdx);

    for (let r = 0; r < ringLen; r++) {
      const i = ringIndices[r];
      let intensity;

      if (anim.glowStyle === 'conic') {
        const u = (angles[i] - phase * 0.5 + 2) % 0.5;
        const distHead = Math.min(u, 0.5 - u);
        const behind = (0.5 - u) % 0.5;
        const tailFade = Math.sin((u / 0.5) * Math.PI);
        const hotCore = Math.exp(-(distHead * distHead) / 0.0022) * 0.58;
        const plasmaTail = Math.exp(-(behind * behind) / 0.026) * tailFade * 0.46;
        const baseMetallic = 0.18 + 0.12 * Math.cos(u * Math.PI * 4);
        intensity = clamp01(baseMetallic + plasmaTail + hotCore + cornerBoost[i] * (hotCore + 0.28));
      } else {
        const pos = (diagProj[i] - phase * 0.5 + 2) % 0.5;
        const dist1 = Math.min(pos, 0.5 - pos);
        const pos2 = (pos + 0.11) % 0.5;
        const dist2 = Math.min(pos2, 0.5 - pos2);

        const mainFoil = Math.exp(-(dist1 * dist1) / 0.0065) * 0.62;
        const crispSpec = Math.exp(-(dist2 * dist2) / 0.0014) * 0.46;
        const satinBase = 0.20 + 0.14 * Math.cos(pos * Math.PI * 4);
        intensity = clamp01(satinBase + mainFoil + crispSpec + cornerBoost[i] * 0.4);
      }

      const q = Math.round(intensity * quantSteps);
      pixels[i] = 1 + Math.min(126, Math.round((q / quantSteps) * 126));
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/**
 * Световой разделитель 480×2 с дышащим ядром и симметричными расходящимися волнами.
 */
function generateAdventDivider480x2Gif(colors, anim) {
  const W = 480;
  const H = 2;
  const frameCount = anim.frameCount;
  const baseLineRgb = colors.dividerRgb || lerpColor(colors.cardBgRgb || [26, 26, 46], [120, 124, 156], 0.28);
  const subtleWarmRgb = lerpColor(baseLineRgb, colors.borderDarkRgb, 0.58);
  const brightCoreRgb = lerpColor(colors.shimmerRgb, [255, 255, 255], 0.68);

  const palette = buildGradientPalette([
    { pos: 0.00, rgb: baseLineRgb },
    { pos: 0.24, rgb: subtleWarmRgb },
    { pos: 0.56, rgb: colors.accentRgb },
    { pos: 0.84, rgb: colors.shimmerRgb },
    { pos: 1.00, rgb: brightCoreRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: false
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const breath = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);

    for (let x = 0; x < W; x++) {
      const nx = x / (W - 1);
      const distFromCenter = Math.abs(nx - 0.5);
      const envelope = Math.pow(Math.sin(nx * Math.PI), 0.75);

      let waveSum = 0;
      for (let w = 0; w < 2; w++) {
        const wLife = (phase + w * 0.5) % 1;
        const wEnv = Math.sin(wLife * Math.PI);
        const wFront = wLife * 0.52;
        const d = distFromCenter - wFront;
        const sigma = d >= 0 ? 0.055 : 0.095;
        waveSum += Math.exp(-(d * d) / (2 * sigma * sigma)) * wEnv;
      }

      const baseGlow = 0.22 + 0.12 * breath;
      const centerCore = Math.exp(-(distFromCenter * distFromCenter) / 0.018) * (0.20 + 0.28 * breath);
      const val = clamp01((baseGlow + centerCore + waveSum * 0.54) * envelope);

      const pIdx = 1 + Math.min(254, Math.round(val * 254));
      pixels[x] = pIdx;
      pixels[W + x] = pIdx;
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/**
 * Ювелирный 3-звёздный 8-лучевой кластер 48×48 → 18×18px Retina для подтипа «Витрина оффера».
 */
function generateAdventSparkle48Gif(colors, anim) {
  const W = 48;
  const H = 48;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const masterPalette = buildAdventFestiveMasterPalette(colors);

  const encoder = new PureGifEncoder(W, H, masterPalette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    pixels.fill(0);

    const pMain = 0.28 + 0.72 * Math.pow(0.5 - 0.5 * Math.cos(theta), 1.35);
    const pTop = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.36), 1.6);
    const pLeft = Math.pow(0.5 - 0.5 * Math.cos(theta - tau * 0.70), 1.7);

    const ringR = 11.5 * (0.78 + 0.22 * pMain);
    for (let y = 8; y < 44; y++) {
      for (let x = 2; x < 38; x++) {
        const dx = x - 19.5;
        const dy = y - 26.5;
        const rNorm = Math.sqrt(dx * dx + dy * dy) / ringR;
        if (rNorm <= 1.0) {
          const alpha = (1 - rNorm * rNorm) * 0.34 * pMain;
          const thr = (BAYER_4X4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
          if (alpha > thr) {
            pixels[y * W + x] = advGoldIdx(0.52 + (1 - rNorm) * 0.35);
          }
        }
      }
    }

    splatAdventEightRayStar(pixels, W, H, 19.5, 26.5, 16.5 * (0.62 + 0.38 * pMain), pMain, advGoldIdx, false);
    splatAdventEightRayStar(pixels, W, H, 36.5, 11.5, 10.5 * (0.45 + 0.55 * pTop), pTop, advGoldIdx, false);
    splatAdventFourPointStar(pixels, W, H, 8.5, 13.5, 6.8 * (0.40 + 0.60 * pLeft), 6.8 * (0.40 + 0.60 * pLeft), pLeft, advFrostIdx, false);

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}
/**
 * Генератор прозрачной Retina 2x праздничной шапки Festive (`repeat-x`, `center top`, < 80 КБ):
 *   - 'lights' (320×64 → 160×32px): пушистый 3D еловый лапник + ярко мерцающие 4-цветные лампы с коронами и 8-лучевыми звёздами + пыльца
 *   - 'bulbs'  (320×60 → 160×30px): двойная серебристая нить с 8 чередующимися ювелирными огоньками, бегущим отсветом и микро-боке
 *   - 'frost'  (320×64 → 160×32px): контрастные 3D-сугробы, 12 гранёных сосулек со вспышками и двуслойный параллакс-снегопад
 *   - 'cane'   (320×48 → 160×24px): 3D сатиновая лента с золотым кантом, двойным бликом и мерцающими подвесками
 */
function generateAdventFestiveGarlandRetinaGif(colors, anim) {
  const decorMode = anim.festiveDecor || 'lights';
  const meta = getFestiveGarlandMeta(decorMode);
  const W = meta.width;
  const H = meta.height;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;

  const rawBright = typeof anim.festiveBrightness === 'number' ? anim.festiveBrightness : 100;
  const bFactor = clamp(rawBright / 100, 0.4, 1.5);

  const masterPalette = buildAdventFestiveMasterPalette(colors);
  const encoder = new PureGifEncoder(W, H, masterPalette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const staticPixels = new Uint8Array(W * H);
  const pineMask = new Uint8Array(W * H);
  const pineLum = new Float32Array(W * H);
  const pixels = new Uint8Array(W * H);

  const wireY = new Float32Array(W);
  const secWireY = new Float32Array(W);
  const snowLimitY = new Float32Array(W);
  const bulbs = [];
  const icicles = [];

  const bulbColorMappers = [advGoldIdx, advRubyIdx, advEmeraldIdx, advIceBulbIdx];

  if (decorMode === 'lights') {
    for (let x = 0; x < W; x++) {
      const u = ((x % 160) / 160) - 0.5;
      wireY[x] = 8.0 + (1 - 4 * u * u) * 10.6;
    }

    // 1. Плотная хвойная сердцевина фестонов
    for (let x = 0; x < W; x++) {
      const wy = wireY[x];
      const u = ((x % 160) / 160) - 0.5;
      const knotD = periodicDeltaX(x, 0, 160);
      const rad = 4.6 + Math.exp(-(knotD * knotD) / 160) * 1.6 + (1 - 4 * u * u) * 1.1 + 0.5 * Math.sin((x / W) * tau * 22);
      const y0 = Math.max(0, Math.floor(wy - rad));
      const y1 = Math.min(H - 1, Math.ceil(wy + rad));

      for (let y = y0; y <= y1; y++) {
        const lum = clamp01(0.04 + (1 - (y - (wy - rad)) / (rad * 2.1)) * 0.24);
        const idx = y * W + x;
        staticPixels[idx] = advPineIdx(lum);
        pineMask[idx] = 1;
        pineLum[idx] = lum;
      }
    }

    // 2. Двухслойные объёмные еловые лапки
    const offsets = [10, 22, 34, 46, 58, 70];
    for (let arch = 0; arch < 2; arch++) {
      const base = arch * 160;
      for (let s = 0; s < offsets.length; s++) {
        const off = offsets[s];
        const lx = base + off;
        const rx = base + 160 - off;
        const sL = Math.atan2(wireY[(lx + 4) % W] - wireY[(lx - 4 + W) % W], 8);
        const sR = Math.atan2(wireY[(rx - 4 + W) % W] - wireY[(rx + 4) % W], 8);

        rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, lx, wireY[lx] - 1.0, sL - 0.34, 14.5, 1.32, false);
        rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, lx, wireY[lx] + 1.4, sL + 0.42, 15.4, 1.35, false);
        rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, rx, wireY[rx] - 1.0, Math.PI - sR + 0.34, 14.5, 1.32, false);
        rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, rx, wireY[rx] + 1.4, Math.PI - sR - 0.42, 15.4, 1.35, false);
      }

      for (let s = 0; s < offsets.length; s++) {
        const off = offsets[s] - 4;
        const lx = base + off;
        const rx = base + 160 - off;
        const sL = Math.atan2(wireY[(lx + 4) % W] - wireY[(lx - 4 + W) % W], 8);
        const sR = Math.atan2(wireY[(rx - 4 + W) % W] - wireY[(rx + 4) % W], 8);
        const wig = (s % 2 === 0 ? 1 : -1) * 0.14;

        rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, lx, wireY[lx] + 0.2, sL + 0.08 + wig, 14.4, 1.28, true);
        rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, rx, wireY[rx] + 0.2, Math.PI - sR - 0.08 - wig, 14.4, 1.28, true);
      }

      rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, base + 73, wireY[base + 80] + 0.4, 0.22, 13.4, 1.26, true);
      rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, base + 87, wireY[base + 80] + 0.4, Math.PI - 0.22, 13.4, 1.26, true);
      rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, base - 2, wireY[base] - 0.3, 0.36, 14.2, 1.28, true);
      rasterizeIndexedSpruceSprig(staticPixels, pineMask, pineLum, W, H, base + 2, wireY[base] - 0.3, Math.PI - 0.36, 14.2, 1.28, true);
    }

    // 3. 8 крупных стеклянных лампочек с металлическими цоколями и широким разбросом фаз мерцания
    const bulbXs = [20, 60, 100, 140, 180, 220, 260, 300];
    const mapperOrder = [0, 1, 2, 3, 1, 0, 3, 2];
    const phaseOrder = [0.00, 0.42, 0.76, 0.19, 0.58, 0.89, 0.31, 0.67];

    for (let i = 0; i < bulbXs.length; i++) {
      const bx = bulbXs[i];
      const wy = wireY[bx];
      const capCy = wy + 4.4;
      const cy = wy + 9.8;

      for (let dy = -2; dy <= 2; dy++) {
        const py = Math.round(capCy) + dy;
        if (py < 0 || py >= H) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const wx = (bx + dx + W) % W;
          staticPixels[py * W + wx] = advMetalIdx(0.25 + (1 - Math.abs(dx + 0.4) / 2.6) * 0.65);
          pineMask[py * W + wx] = 0;
        }
      }

      bulbs.push({
        x: bx,
        cy,
        rx: 3.8,
        ry: 4.9,
        haloR: 16.5,
        rayR: 13.8,
        mapper: bulbColorMappers[mapperOrder[i]],
        phaseShift: phaseOrder[i]
      });
    }
  } else if (decorMode === 'bulbs') {
    for (let x = 0; x < W; x++) {
      const rel = (x - 20 + W) % W;
      const archIdx = Math.floor(rel / 80);
      const u = (rel % 80) / 80;
      wireY[x] = 4.8 + ((archIdx % 2 === 0) ? 9.2 : 7.4) * (4 * u * (1 - u));

      const u2 = ((x - 60 + W) % 80) / 80;
      secWireY[x] = 3.2 + 4.8 * (4 * u2 * (1 - u2));
    }

    const drawIndexedCord = (arr, isPrimary) => {
      for (let x = 0; x < W; x++) {
        const cy = arr[x];
        const py0 = Math.max(0, Math.round(cy));
        if (py0 < H) staticPixels[py0 * W + x] = advMetalIdx(isPrimary ? 0.56 : 0.32);
        if (isPrimary && py0 + 1 < H) staticPixels[(py0 + 1) * W + x] = advMetalIdx(0.22);
      }
    };

    drawIndexedCord(secWireY, false);
    drawIndexedCord(wireY, true);

    const bulbXs = [20, 52, 84, 116, 148, 180, 212, 244, 276, 304];
    const mappers = [advFrostIdx, advIceBulbIdx, advGoldIdx, advRubyIdx, advEmeraldIdx, advGoldIdx, advIceBulbIdx, advRubyIdx, advFrostIdx, advGoldIdx];
    const phases = [0.00, 0.34, 0.68, 0.14, 0.51, 0.85, 0.24, 0.60, 0.92, 0.43];

    for (let i = 0; i < bulbXs.length; i++) {
      const bx = bulbXs[i];
      const wy = wireY[bx];
      const isLow = (i % 2) === 1;
      const dropLen = isLow ? 4.8 : 2.2;
      const capY = wy + dropLen;
      const cy = capY + 4.3;

      for (let y = Math.max(0, Math.round(wy)); y <= Math.min(H - 1, Math.round(capY)); y++) {
        staticPixels[y * W + bx] = advMetalIdx(0.45);
      }
      for (let dy = -1; dy <= 1; dy++) {
        const py = Math.round(capY) + dy;
        if (py < 0 || py >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          staticPixels[py * W + ((bx + dx + W) % W)] = advMetalIdx(0.35 + (1 - Math.abs(dx) * 0.4) * 0.55);
        }
      }

      bulbs.push({
        x: bx,
        wireY: wy,
        cy,
        rx: isLow ? 3.1 : 2.7,
        ry: isLow ? 3.9 : 3.4,
        coronaR: isLow ? 9.6 : 8.2,
        rayR: isLow ? 13.8 : 11.6,
        mapper: mappers[i],
        phaseShift: phases[i]
      });
    }
  } else if (decorMode === 'frost') {
    const frontMounds = [
      { x: 0,   amp: 5.8, sig: 520 },
      { x: 78,  amp: 4.8, sig: 440 },
      { x: 160, amp: 6.8, sig: 580 },
      { x: 242, amp: 4.8, sig: 440 }
    ];
    const backMounds = [
      { x: 38,  amp: 6.2, sig: 500 },
      { x: 118, amp: 5.8, sig: 460 },
      { x: 202, amp: 5.8, sig: 460 },
      { x: 282, amp: 6.2, sig: 500 }
    ];

    const frontH = new Float32Array(W);
    const backH = new Float32Array(W);

    for (let x = 0; x < W; x++) {
      let fh = 7.2;
      for (let m = 0; m < frontMounds.length; m++) {
        const dx = periodicDeltaX(x, frontMounds[m].x, W);
        fh += frontMounds[m].amp * Math.exp(-(dx * dx) / frontMounds[m].sig);
      }
      let bh = 9.8;
      for (let m = 0; m < backMounds.length; m++) {
        const dx = periodicDeltaX(x, backMounds[m].x, W);
        bh += backMounds[m].amp * Math.exp(-(dx * dx) / backMounds[m].sig);
      }
      frontH[x] = fh;
      backH[x] = Math.max(fh + 1.4, bh);
      snowLimitY[x] = backH[x];
    }

    const icicleDefs = [
      { x: 18,  len: 16.0, hw: 3.1 },
      { x: 28,  len: 26.0, hw: 3.8 },
      { x: 64,  len: 14.5, hw: 2.9 },
      { x: 96,  len: 20.0, hw: 3.4 },
      { x: 106, len: 29.0, hw: 4.1 },
      { x: 148, len: 18.0, hw: 3.2 },
      { x: 160, len: 31.0, hw: 4.3 },
      { x: 172, len: 19.5, hw: 3.3 },
      { x: 214, len: 27.5, hw: 3.9 },
      { x: 224, len: 16.5, hw: 3.0 },
      { x: 262, len: 15.0, hw: 2.9 },
      { x: 292, len: 24.5, hw: 3.7 }
    ];

    for (let ic = 0; ic < icicleDefs.length; ic++) {
      const def = icicleDefs[ic];
      const rootY = backH[def.x] - 1.5;
      const tipY = rootY + def.len;
      icicles.push({ x: def.x, rootY, tipY, len: def.len, hw: def.hw, phase: (ic * 0.29) % 1 });

      const y0 = Math.max(0, Math.floor(rootY));
      const y1 = Math.min(H - 1, Math.ceil(tipY));
      const xSpan = Math.ceil(def.hw + 1);

      for (let y = y0; y <= y1; y++) {
        const prog = clamp01((y - rootY) / def.len);
        const rib = 1 + 0.10 * Math.sin(prog * Math.PI * 6);
        const curHw = Math.max(0.45, def.hw * Math.pow(1 - prog, 0.76) * rib);

        for (let dx = -xSpan; dx <= xSpan; dx++) {
          if (Math.abs(dx) <= curHw) {
            const wx = (def.x + dx + W) % W;
            const nx = dx / Math.max(0.45, curHw);
            let lum;
            if (nx < -0.18) {
              lum = 0.84 + (-nx - 0.18) * 0.18;
            } else if (nx < 0.28) {
              lum = 0.48 + (0.28 - nx) * 0.42;
            } else {
              lum = 0.10 + (1 - nx) * 0.24;
            }
            staticPixels[y * W + wx] = advFrostIdx(lum);
          }
        }
      }
    }

    for (let x = 0; x < W; x++) {
      const fh = frontH[x];
      const bh = backH[x];
      const maxY = Math.min(H - 1, Math.ceil(bh));

      for (let y = 0; y <= maxY; y++) {
        const idx = y * W + x;
        if (y <= fh) {
          const lipDist = clamp01((fh - y) / 3.4);
          const sunCrest = clamp01(1 - y / 4.5) * 0.14;
          staticPixels[idx] = advFrostIdx(0.24 + lipDist * 0.64 + sunCrest);
        } else if (y <= bh) {
          const lipB = clamp01((bh - y) / 3.0);
          const underShadow = clamp01((y - fh) / 2.2);
          staticPixels[idx] = advFrostIdx(0.06 + Math.min(lipB, 0.30 + 0.70 * underShadow) * 0.56);
        }
      }
    }
  } else {
    // 'cane': 3D сатиновая диагональная лента с золотой окантовкой и ювелирными подвесками
    for (let x = 0; x < W; x++) {
      for (let y = 0; y < 14; y++) {
        const cyl = 0.58 + 0.42 * Math.sin(((y + 0.5) / 14) * Math.PI);
        const u = ((x + y * 1.4) % 32) / 32;
        const idx = y * W + x;

        if (Math.abs(u - 0.44) < 0.045 || u > 0.955) {
          staticPixels[idx] = advGoldIdx(0.32 + cyl * 0.46);
        } else if (u < 0.44) {
          const edge = Math.min(u / 0.08, (0.44 - u) / 0.08, 1);
          staticPixels[idx] = advFrostIdx((0.46 + 0.42 * edge) * cyl);
        } else {
          const edge = Math.min((u - 0.44) / 0.08, (1 - u) / 0.08, 1);
          staticPixels[idx] = advBrandIdx((0.28 + 0.54 * edge) * cyl);
        }
      }
      staticPixels[14 * W + x] = advGoldIdx(0.62);
      staticPixels[15 * W + x] = advGoldIdx(0.28);
    }

    const pendantXs = [40, 120, 200, 280];
    for (let p = 0; p < pendantXs.length; p++) {
      const px = pendantXs[p];
      for (let y = 16; y <= 21; y++) {
        staticPixels[y * W + px] = advGoldIdx(0.50);
      }
    }
  }

  const lightsDust = [
    { x: 40,  y: 44, r: 5.4, phase: 0.14, snow: false },
    { x: 102, y: 48, r: 4.4, phase: 0.52, snow: true },
    { x: 160, y: 46, r: 6.0, phase: 0.86, snow: false },
    { x: 218, y: 50, r: 4.4, phase: 0.28, snow: true },
    { x: 280, y: 44, r: 5.4, phase: 0.68, snow: false }
  ];

  const bulbsBokeh = [
    { x0: 0.11, y0: 42, r: 7.5, ox: 4.0, phase: 0.12, gold: true },
    { x0: 0.36, y0: 45, r: 6.8, ox: -4.0, phase: 0.56, gold: false },
    { x0: 0.62, y0: 41, r: 7.8, ox: 4.0, phase: 0.84, gold: true },
    { x0: 0.87, y0: 44, r: 6.6, ox: -3.5, phase: 0.34, gold: false }
  ];

  const frostSnowfall = [
    { x0: 0.06, y0: 0.12, r: 5.0, speed: 1, sway: 5.2, phase: 0.04, crystal: true },
    { x0: 0.24, y0: 0.62, r: 4.6, speed: 1, sway: 4.6, phase: 0.38, crystal: true },
    { x0: 0.44, y0: 0.28, r: 5.2, speed: 1, sway: 5.5, phase: 0.71, crystal: true },
    { x0: 0.65, y0: 0.76, r: 4.8, speed: 1, sway: 4.8, phase: 0.19, crystal: true },
    { x0: 0.84, y0: 0.42, r: 5.0, speed: 1, sway: 5.0, phase: 0.55, crystal: true },
    { x0: 0.15, y0: 0.84, r: 2.6, speed: 1, sway: 3.8, phase: 0.63, crystal: false },
    { x0: 0.35, y0: 0.18, r: 2.5, speed: 1, sway: 3.6, phase: 0.27, crystal: false },
    { x0: 0.55, y0: 0.54, r: 2.7, speed: 1, sway: 4.0, phase: 0.88, crystal: false },
    { x0: 0.75, y0: 0.10, r: 2.5, speed: 1, sway: 3.5, phase: 0.44, crystal: false },
    { x0: 0.93, y0: 0.68, r: 2.6, speed: 1, sway: 3.8, phase: 0.92, crystal: false },
    { x0: 0.11, y0: 0.45, r: 1.7, speed: 2, sway: 2.4, phase: 0.16, crystal: false },
    { x0: 0.39, y0: 0.82, r: 1.7, speed: 2, sway: 2.4, phase: 0.58, crystal: false },
    { x0: 0.69, y0: 0.33, r: 1.7, speed: 2, sway: 2.4, phase: 0.31, crystal: false },
    { x0: 0.89, y0: 0.15, r: 1.7, speed: 2, sway: 2.4, phase: 0.77, crystal: false }
  ];

  const frostJewelStars = [
    { x: 46,  y: 44, r: 7.4, phase: 0.10, gold: true },
    { x: 130, y: 48, r: 6.8, phase: 0.48, gold: false },
    { x: 192, y: 42, r: 7.6, phase: 0.78, gold: true },
    { x: 274, y: 46, r: 7.0, phase: 0.32, gold: false }
  ];

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    pixels.set(staticPixels);

    if (decorMode === 'lights') {
      for (let b = 0; b < bulbs.length; b++) {
        const bulb = bulbs[b];
        const rawWave = 0.5 - 0.5 * Math.cos(theta - bulb.phaseShift * tau);
        const flicker = 0.88 + 0.12 * Math.sin(theta * 3 - bulb.phaseShift * tau * 2);
        const flash = clamp01(Math.pow(rawWave, 2.05) * flicker * bFactor);
        const mapper = bulb.mapper;

        if (flash > 0.08) {
          const curHaloR = bulb.haloR * (0.65 + 0.35 * flash) * (0.85 + 0.15 * bFactor);
          const hSpan = Math.ceil(curHaloR + 1);
          const y0 = Math.max(0, Math.floor(bulb.cy - hSpan));
          const y1 = Math.min(H - 1, Math.ceil(bulb.cy + hSpan));

          for (let y = y0; y <= y1; y++) {
            const dy = y - bulb.cy;
            for (let dx = -hSpan; dx <= hSpan; dx++) {
              const r = Math.sqrt(dx * dx + dy * dy);
              if (r > curHaloR) continue;
              const wx = (bulb.x + dx + W) % W;
              const idx = y * W + wx;
              const falloff = 1 - r / curHaloR;
              const thr = (BAYER_4X4[((y & 3) << 2) | (wx & 3)] + 0.5) / 16;

              if (pineMask[idx]) {
                const pineGlow = falloff * falloff * flash * 1.15;
                if (pineGlow > thr * 0.85) {
                  pixels[idx] = mapper(clamp01(0.36 + pineLum[idx] * 0.35 + pineGlow * 0.48));
                }
              } else if (pixels[idx] === 0) {
                const airAlpha = falloff * falloff * flash * 0.62;
                if (airAlpha > thr) {
                  pixels[idx] = mapper(clamp01(0.54 + falloff * 0.42));
                }
              }
            }
          }
        }

        for (let dy = -6; dy <= 6; dy++) {
          const py = Math.round(bulb.cy) + dy;
          if (py < 0 || py >= H) continue;
          const ny = (py - bulb.cy) / bulb.ry;
          if (ny < -0.92 || ny > 1.06) continue;
          const profRx = bulb.rx * (0.62 + 0.38 * Math.sin(clamp01((ny + 1.0) / 2.04) * Math.PI * 0.88));

          for (let dx = -5; dx <= 5; dx++) {
            const nx = dx / Math.max(0.5, profRx);
            const rNorm = Math.sqrt(nx * nx + ny * ny);
            if (rNorm <= 1.02) {
              const wx = (bulb.x + dx + W) % W;
              const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, rNorm * rNorm)));
              const glassSpec = Math.exp(-((nx + 0.36) * (nx + 0.36) + (ny + 0.34) * (ny + 0.34)) / 0.14) * 0.28;
              const unlit = 0.04 + dome * 0.22 + glassSpec;
              const lit = 0.38 + dome * 0.62;
              pixels[py * W + wx] = mapper(clamp01(unlit * (1 - flash) + lit * flash));
            }
          }
        }

        if (flash > 0.26) {
          const rayPower = clamp01((flash - 0.26) / 0.74);
          const curRayR = bulb.rayR * (0.52 + 0.48 * rayPower) * (0.85 + 0.15 * bFactor);
          splatAdventEightRayStar(pixels, W, H, bulb.x, bulb.cy + 0.5, curRayR, rayPower, mapper, true);
        }
      }

      for (let d = 0; d < lightsDust.length; d++) {
        const dt = lightsDust[d];
        const wave = 0.5 - 0.5 * Math.cos(theta - dt.phase * tau);
        const p = clamp01(Math.pow(wave, 1.7) * bFactor);
        if (p <= 0.16) continue;
        if (dt.snow) {
          const cy = dt.y + Math.sin(theta + dt.phase * tau) * 2.5;
          const span = 5;
          for (let dy = -span; dy <= span; dy++) {
            const py = Math.round(cy) + dy;
            if (py < 0 || py >= H) continue;
            for (let dx = -span; dx <= span; dx++) {
              const wx = (dt.x + dx + W) % W;
              const cr = sixRaySnowflakeField(dx, py - cy, dt.r * (0.7 + 0.3 * p));
              if (cr > 0.28) pixels[py * W + wx] = advFrostIdx(clamp01(0.45 + cr * 0.55 * p));
            }
          }
        } else {
          const rNow = dt.r * (0.50 + 0.50 * p);
          splatAdventFourPointStar(pixels, W, H, dt.x, dt.y, rNow, rNow, p, advGoldIdx, true);
        }
      }
    } else if (decorMode === 'bulbs') {
      for (let k = 0; k < bulbsBokeh.length; k++) {
        const orb = bulbsBokeh[k];
        const env = 0.20 + 0.80 * Math.pow(0.5 - 0.5 * Math.cos(theta - orb.phase * tau), 1.3);
        const rNow = orb.r * (0.85 + 0.15 * env);
        const cx = orb.x0 * W + Math.sin(theta + orb.phase * tau) * orb.ox;
        const cy = orb.y0;
        const span = Math.ceil(rNow + 1);
        const mapper = orb.gold ? advGoldIdx : advFrostIdx;

        for (let dy = -span; dy <= span; dy++) {
          const py = Math.round(cy) + dy;
          if (py < 0 || py >= H) continue;
          for (let dx = -span; dx <= span; dx++) {
            const rawX = Math.round(cx) + dx;
            const wx = ((rawX % W) + W) % W;
            if (pixels[py * W + wx] !== 0) continue;
            const rNorm = Math.sqrt((rawX - cx) * (rawX - cx) + (py - cy) * (py - cy)) / rNow;
            if (rNorm <= 1.0) {
              const rim = rNorm < 0.72 ? 0.16 : 0.44 * Math.sin(((rNorm - 0.72) / 0.28) * Math.PI);
              const alpha = rim * env * bFactor;
              const thr = (BAYER_4X4[((py & 3) << 2) | (wx & 3)] + 0.5) / 16;
              if (alpha > thr) pixels[py * W + wx] = mapper(0.58 + rNorm * 0.38);
            }
          }
        }
      }

      for (let b = 0; b < bulbs.length; b++) {
        const bulb = bulbs[b];
        const rawWave = 0.5 - 0.5 * Math.cos(theta - bulb.phaseShift * tau);
        const flash = clamp01(Math.pow(rawWave, 2.0) * bFactor);
        const mapper = bulb.mapper;

        if (flash > 0.10) {
          const cRad = bulb.coronaR * (0.60 + 0.40 * flash) * (0.85 + 0.15 * bFactor);
          const span = Math.ceil(cRad + 1);
          for (let dy = -span; dy <= span; dy++) {
            const py = Math.round(bulb.cy) + dy;
            if (py < 0 || py >= H) continue;
            for (let dx = -span; dx <= span; dx++) {
              const r = Math.sqrt(dx * dx + dy * dy);
              if (r > cRad) continue;
              const wx = (bulb.x + dx + W) % W;
              const falloff = 1 - r / cRad;
              const thr = (BAYER_4X4[((py & 3) << 2) | (wx & 3)] + 0.5) / 16;
              if (falloff * falloff * flash * 0.65 > thr) {
                pixels[py * W + wx] = mapper(clamp01(0.52 + falloff * 0.46));
              }
            }
          }

          for (let dx = -12; dx <= 12; dx++) {
            const wx = (bulb.x + dx + W) % W;
            const wy = Math.round(wireY[wx]);
            if (wy >= 0 && wy < H) {
              const wGlow = (1 - Math.abs(dx) / 13) * flash;
              if (wGlow > 0.28) pixels[wy * W + wx] = mapper(clamp01(0.45 + wGlow * 0.50));
            }
          }
        }

        for (let dy = -5; dy <= 5; dy++) {
          const py = Math.round(bulb.cy) + dy;
          if (py < 0 || py >= H) continue;
          const ny = (py - bulb.cy) / bulb.ry;
          if (ny < -0.94 || ny > 1.06) continue;
          const profRx = bulb.rx * (0.66 + 0.34 * Math.sin(clamp01((ny + 1.0) / 2.04) * Math.PI * 0.88));

          for (let dx = -4; dx <= 4; dx++) {
            const nx = dx / Math.max(0.45, profRx);
            const rNorm = Math.sqrt(nx * nx + ny * ny);
            if (rNorm <= 1.04) {
              const wx = (bulb.x + dx + W) % W;
              const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, rNorm * rNorm)));
              const unlit = 0.05 + dome * 0.22;
              const lit = 0.42 + dome * 0.58;
              pixels[py * W + wx] = mapper(clamp01(unlit * (1 - flash) + lit * flash));
            }
          }
        }

        if (flash > 0.24) {
          const rayPower = clamp01((flash - 0.24) / 0.76);
          const curRayR = bulb.rayR * (0.48 + 0.52 * rayPower) * (0.85 + 0.15 * bFactor);
          splatAdventEightRayStar(pixels, W, H, bulb.x, bulb.cy, curRayR, rayPower, mapper, true);
        }
      }
    } else if (decorMode === 'frost') {
      const snowTop = 10.0;
      const snowSpan = H - 13.0;

      for (let i = 0; i < frostSnowfall.length; i++) {
        const p = frostSnowfall[i];
        const fallT = (p.y0 + phase * p.speed) % 1;
        const fadeOut = fallT > 0.72 ? (1 - (fallT - 0.72) / 0.28) : 1.0;
        const rScaled = p.r * fadeOut * (0.84 + 0.16 * bFactor);
        if (rScaled < 0.65) continue;

        const cy = snowTop + fallT * snowSpan;
        const cx = (p.x0 * W + Math.sin(theta * p.speed + p.phase * tau) * p.sway + W) % W;
        const twinkle = 0.72 + 0.28 * Math.sin(theta + p.phase * tau);
        const span = Math.ceil(rScaled + 1);

        for (let dy = -span; dy <= span; dy++) {
          const py = Math.round(cy) + dy;
          if (py < 0 || py >= H) continue;
          for (let dx = -span; dx <= span; dx++) {
            const rawX = Math.round(cx) + dx;
            const wx = ((rawX % W) + W) % W;
            if (py <= snowLimitY[wx]) continue;

            const ddx = rawX - cx;
            const ddy = py - cy;
            if (p.crystal) {
              const cr = sixRaySnowflakeField(ddx, ddy, rScaled);
              if (cr > 0.26) {
                pixels[py * W + wx] = advFrostIdx(clamp01((0.36 + cr * 0.64) * twinkle));
              }
            } else {
              const dist = Math.sqrt(ddx * ddx + ddy * ddy);
              if (dist <= rScaled) {
                const core = 1 - dist / Math.max(0.5, rScaled);
                pixels[py * W + wx] = advFrostIdx(clamp01((0.38 + core * 0.62) * twinkle));
              }
            }
          }
        }
      }

      for (let ic = 0; ic < icicles.length; ic++) {
        const item = icicles[ic];
        const wavePos = ((item.x / W) - phase + 1) % 1;
        const distWave = Math.min(wavePos, 1 - wavePos);
        const glint = clamp01(Math.exp(-(distWave * distWave) / 0.018) * bFactor);

        const sweepY = item.rootY + ((phase + item.phase) % 1) * item.len;
        for (let dy = -3; dy <= 3; dy++) {
          const py = Math.round(sweepY) + dy;
          if (py < Math.ceil(item.rootY) || py >= Math.min(H, Math.ceil(item.tipY))) continue;
          const prog = clamp01((py - item.rootY) / item.len);
          const curHw = Math.max(0.5, item.hw * Math.pow(1 - prog, 0.76));
          for (let dx = -Math.ceil(curHw); dx <= Math.ceil(curHw); dx++) {
            if (Math.abs(dx) <= curHw) {
              const wx = (item.x + dx + W) % W;
              pixels[py * W + wx] = advFrostIdx(0.95);
            }
          }
        }

        if (glint > 0.22) {
          const tipPower = clamp01((glint - 0.22) / 0.78);
          splatAdventEightRayStar(
            pixels, W, H,
            item.x, Math.min(H - 5, item.tipY),
            (6.4 + 4.2 * tipPower) * (0.85 + 0.15 * bFactor),
            tipPower,
            advFrostIdx,
            true
          );
        }
      }

      for (let s = 0; s < frostJewelStars.length; s++) {
        const st = frostJewelStars[s];
        const wave = 0.5 - 0.5 * Math.cos(theta - st.phase * tau);
        const pulse = clamp01(Math.pow(wave, 1.75) * bFactor);
        if (pulse > 0.14) {
          splatAdventEightRayStar(
            pixels, W, H,
            st.x, st.y,
            st.r * (0.50 + 0.50 * pulse),
            pulse,
            st.gold ? advGoldIdx : advFrostIdx,
            true
          );
        }
      }
    } else {
      for (let x = 0; x < W; x++) {
        const w1 = ((x / W) - phase + 1) % 1;
        const d1 = Math.min(w1, 1 - w1);
        const w2 = (w1 + 0.12) % 1;
        const d2 = Math.min(w2, 1 - w2);
        const sheen = clamp01((Math.exp(-(d1 * d1) / 0.008) * 0.75 + Math.exp(-(d2 * d2) / 0.0018) * 0.65) * bFactor);
        if (sheen <= 0.16) continue;

        for (let y = 0; y <= 14; y++) {
          const idx = y * W + x;
          const cur = pixels[idx];
          if (cur >= 97 && cur <= 144) {
            const baseT = (cur - 97) / 47;
            pixels[idx] = advBrandIdx(baseT + sheen * 0.52);
          } else if (cur >= 43 && cur <= 96) {
            const baseT = (cur - 43) / 53;
            pixels[idx] = advFrostIdx(baseT + sheen * 0.45);
          } else if (cur >= 145 && cur <= 190) {
            const baseT = (cur - 145) / 45;
            pixels[idx] = advGoldIdx(baseT + sheen * 0.50);
          }
        }
      }

      const pendantXs = [40, 120, 200, 280];
      for (let p = 0; p < pendantXs.length; p++) {
        const px = pendantXs[p];
        const wave = 0.5 - 0.5 * Math.cos(theta - (p * 0.25) * tau);
        const flash = clamp01(Math.pow(wave, 1.8) * bFactor);

        for (let dy = -3; dy <= 3; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            const r = Math.sqrt(dx * dx + dy * dy);
            if (r <= 3.1) {
              const dome = 1 - r / 3.2;
              const mapper = (p % 2 === 0) ? advGoldIdx : advBrandIdx;
              pixels[(24 + dy) * W + ((px + dx + W) % W)] = mapper(0.28 + dome * (0.36 + 0.36 * flash));
            }
          }
        }

        if (flash > 0.20) {
          splatAdventEightRayStar(
            pixels, W, H,
            px, 24,
            9.6 * (0.50 + 0.50 * flash),
            flash,
            (p % 2 === 0) ? advGoldIdx : advFrostIdx,
            true
          );
        }
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/**
 * Генератор праздничной 3D-иконки 48×48 → 20×20px Retina 2x:
 *   - 'snowflake', 'gift', 'tree', 'bauble'
 */
function generateAdventFestiveIcon48Gif(colors, anim) {
  const W = 48;
  const H = 48;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const iconKind = anim.festiveIcon || 'snowflake';

  const masterPalette = buildAdventFestiveMasterPalette(colors);
  const encoder = new PureGifEncoder(W, H, masterPalette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    const swingSin = Math.sin(theta);
    const breath = 0.5 - 0.5 * Math.cos(theta);
    const breathAlt = 0.5 - 0.5 * Math.cos(theta - tau * 0.42);
    pixels.fill(0);

    if (iconKind === 'snowflake') {
      const cx = 22.5;
      const cy = 25.0;
      const rot = 0.21 * swingSin;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const sheenPos = -22 + phase * 44;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx0 = x - cx;
          const dy0 = y - cy;
          const rx = dx0 * cosR - dy0 * sinR;
          const ry = dx0 * sinR + dy0 * cosR;

          const cr = sixRaySnowflakeField(rx, ry, 18.2);
          const hub = clamp01(1 - Math.sqrt(rx * rx + ry * ry) / 4.2);
          const val = Math.max(cr, hub);

          if (val > 0.22) {
            const diag = ((x - cx) * 0.7 + (y - cy) * 0.7) - sheenPos;
            const diagWrap = ((diag + 66) % 44) - 22;
            const sheen = Math.exp(-(diagWrap * diagWrap) / 22.0);
            pixels[y * W + x] = advFrostIdx(clamp01(0.24 + val * 0.48 + sheen * 0.46));
          }
        }
      }

      splatAdventEightRayStar(pixels, W, H, 39.5, 9.5, 7.6 * (0.45 + 0.55 * breathAlt), Math.pow(breathAlt, 1.4), advGoldIdx, false);
      splatAdventFourPointStar(pixels, W, H, 7.5, 10.5, 5.2 * (0.45 + 0.55 * breath), 5.2 * (0.45 + 0.55 * breath), Math.pow(breath, 1.5), advFrostIdx, false);
    } else if (iconKind === 'gift') {
      const pivotX = 24.0;
      const pivotY = 3.0;
      const ang = 0.105 * swingSin;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const sheenPos = -24 + phase * 48;

      for (let y = 0; y < H; y++) {
        const dy0 = y - pivotY;
        for (let x = 0; x < W; x++) {
          const dx0 = x - pivotX;
          const lx = dx0 * cosA - dy0 * sinA;
          const ly = dx0 * sinA + dy0 * cosA;
          const idx = y * W + x;

          const ringD = Math.abs(Math.sqrt(lx * lx + (ly - 5.5) * (ly - 5.5)) - 2.2);
          if (ringD <= 0.9 && ly <= 8.0) {
            pixels[idx] = advGoldIdx(0.55 + 0.35 * breath);
            continue;
          }

          const diag = lx * 0.68 + (ly - 26) * 0.42;
          const sheenD = Math.min(Math.abs(diag - sheenPos), Math.abs(diag - (sheenPos - 48)), Math.abs(diag - (sheenPos + 48)));
          const sheen = Math.exp(-(sheenD * sheenD) / 28) * 0.52;

          const loopL = Math.abs(Math.sqrt((lx + 5.2) * (lx + 5.2) + (ly - 11.4) * (ly - 11.4) * 1.4) - 3.6) - 1.45;
          const loopR = Math.abs(Math.sqrt((lx - 5.2) * (lx - 5.2) + (ly - 11.4) * (ly - 11.4) * 1.4) - 3.6) - 1.45;
          const knot = sdRoundBox(lx, ly, 0, 12.2, 2.3, 2.0, 1.0);

          const lidD = sdRoundBox(lx, ly, 0, 17.6, 14.8, 3.2, 1.5);
          const bodyD = sdRoundBox(lx, ly, 0, 31.4, 13.4, 11.2, 2.4);

          if (lidD <= 0 || bodyD <= 0) {
            const isLid = lidD <= 0;
            const isVRib = Math.abs(lx) <= 2.7;
            const isHRib = !isLid && Math.abs(ly - 31.4) <= 2.4;
            if (isVRib || isHRib) {
              const goldTrim = (isVRib && Math.abs(lx) >= 2.0) || (isHRib && Math.abs(ly - 31.4) >= 1.8);
              pixels[idx] = goldTrim
                ? advGoldIdx(0.45 + sheen * 0.7)
                : advFrostIdx(0.42 + sheen * 0.65);
            } else {
              const sideGrad = clamp01(0.55 - (lx / 28) * (1 + swingSin * 0.35));
              const underShadow = (!isLid && ly < 23.0) ? 0.22 : 0;
              pixels[idx] = advBrandIdx(0.16 + sideGrad * 0.48 - underShadow + sheen);
            }
          } else if ((knot <= 0 || loopL <= 0 || loopR <= 0) && ly <= 15.2) {
            pixels[idx] = advGoldIdx(knot <= 0 ? 0.55 + 0.40 * breath : 0.34 + sheen * 0.7);
          }
        }
      }

      splatAdventFourPointStar(pixels, W, H, 6.5, 10.5, 6.0 * (0.4 + 0.6 * breath), 6.0 * (0.4 + 0.6 * breath), Math.pow(breath, 1.5), advGoldIdx, false);
      splatAdventFourPointStar(pixels, W, H, 41.5, 9.5, 6.4 * (0.4 + 0.6 * breathAlt), 6.4 * (0.4 + 0.6 * breathAlt), Math.pow(breathAlt, 1.5), advGoldIdx, false);
    } else if (iconKind === 'tree') {
      const cx = 24.0;
      const tiers = [
        { y0: 9.0,  y1: 20.5, w0: 1.2, w1: 9.6 },
        { y0: 17.0, y1: 30.0, w0: 2.4, w1: 13.8 },
        { y0: 25.0, y1: 40.2, w0: 3.4, w1: 17.8 }
      ];
      const ornaments = [
        { x: 21.0, y: 18.0, phase: 0.00, mapper: advRubyIdx },
        { x: 27.5, y: 24.2, phase: 0.28, mapper: advGoldIdx },
        { x: 18.2, y: 28.5, phase: 0.54, mapper: advIceBulbIdx },
        { x: 29.8, y: 34.0, phase: 0.76, mapper: advRubyIdx },
        { x: 17.5, y: 36.2, phase: 0.40, mapper: advGoldIdx },
        { x: 24.2, y: 33.0, phase: 0.88, mapper: advEmeraldIdx }
      ];

      for (let y = 8; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = y * W + x;
          const dx = x - cx;
          const adx = Math.abs(dx);
          let hitPine = false;
          let onSnow = false;
          let pineLit = 0.4;

          for (let t = 0; t < tiers.length; t++) {
            const tr = tiers[t];
            if (y >= tr.y0 && y <= tr.y1 + 1.1) {
              const prog = clamp01((y - tr.y0) / (tr.y1 - tr.y0));
              const hw = tr.w0 + prog * (tr.w1 - tr.w0);
              const scallop = tr.y1 + 1.0 * Math.cos(clamp01(adx / Math.max(1, hw)) * Math.PI * 0.5);
              if (adx <= hw && y <= scallop) {
                hitPine = true;
                const sideCyl = clamp01(0.55 - dx / Math.max(2, hw * 2.1));
                pineLit = 0.12 + sideCyl * 0.52 + (1 - prog) * 0.14;
                if (y >= scallop - 2.1 && adx >= hw * 0.30) onSnow = true;
                break;
              }
            }
          }

          if (hitPine) {
            pixels[idx] = onSnow ? advFrostIdx(0.55 + 0.40 * breath) : advPineIdx(pineLit);
          } else if (y >= 39.8 && y <= 45.2 && adx <= 3.0) {
            pixels[idx] = advGoldIdx(0.14 + (1 - adx / 3.4) * 0.18);
          }
        }
      }

      for (let o = 0; o < ornaments.length; o++) {
        const orn = ornaments[o];
        const rawW = 0.5 - 0.5 * Math.cos(theta - orn.phase * tau);
        const flash = Math.pow(rawW, 1.85);
        for (let dy = -3; dy <= 3; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            const r = Math.sqrt(dx * dx + dy * dy);
            if (r <= 2.4) {
              const dome = 1 - r / 2.5;
              const py = Math.round(orn.y) + dy;
              const px = Math.round(orn.x) + dx;
              pixels[py * W + px] = orn.mapper(0.16 + dome * (0.26 + 0.58 * flash));
            }
          }
        }
        if (flash > 0.42) {
          splatAdventFourPointStar(pixels, W, H, orn.x, orn.y, 5.4 * flash, 5.4 * flash, flash, orn.mapper, false);
        }
      }

      const starPulse = 0.35 + 0.65 * breath;
      splatAdventEightRayStar(pixels, W, H, cx, 7.2, 8.8 * (0.65 + 0.35 * breath), starPulse, advGoldIdx, false);
    } else {
      const pivotX = 23.5;
      const pivotY = 1.5;
      const ang = 0.115 * swingSin;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const lightTiltX = -0.38 - swingSin * 0.22;
      const lightTiltY = -0.46;

      for (let y = 0; y < H; y++) {
        const dy0 = y - pivotY;
        for (let x = 0; x < W; x++) {
          const dx0 = x - pivotX;
          const lx = dx0 * cosA - dy0 * sinA;
          const ly = dx0 * sinA + dy0 * cosA;
          const idx = y * W + x;

          if (ly >= 0 && ly <= 4.5 && Math.abs(lx) <= 0.7) {
            pixels[idx] = advGoldIdx(0.55);
            continue;
          }
          const ringD = Math.abs(Math.sqrt(lx * lx + (ly - 6.6) * (ly - 6.6)) - 2.2);
          if (ringD <= 0.85 && ly <= 9.2) {
            pixels[idx] = advGoldIdx(0.48 + 0.42 * breath);
            continue;
          }
          const capD = sdRoundBox(lx, ly, 0, 10.6, 4.0, 2.0, 0.9);
          if (capD <= 0 && ly < 13.0) {
            pixels[idx] = advGoldIdx(0.30 + clamp01(1 - Math.abs(lx + 1.0) / 4.8) * 0.58);
            continue;
          }

          const cy = 27.6;
          const R = 15.6;
          const sy = ly - cy;
          const rSq = lx * lx + sy * sy;
          if (rSq <= R * R) {
            const nx = lx / R;
            const ny = sy / R;
            const nz = Math.sqrt(Math.max(0.02, 1 - rSq / (R * R)));
            const diff = clamp01(nx * lightTiltX + ny * lightTiltY + nz * 0.79);
            const rim = Math.pow(1 - nz, 2.2) * 0.25;
            const spDx = nx - (lightTiltX * 0.85);
            const spDy = ny - (-0.38);
            const spec = Math.exp(-(spDx * spDx * 9.5 + spDy * spDy * 13.5)) * 0.88;

            if (Math.abs(sy) <= 3.8) {
              if (Math.abs(sy) >= 2.8) {
                pixels[idx] = advGoldIdx(0.30 + diff * 0.50 + spec * 0.6);
              } else {
                const lon = Math.asin(clamp(nx, -0.999, 0.999));
                const cell = Math.abs((((lon / Math.PI) * 6.0 + 12) % 1) - 0.5) * 2.0;
                const dia = cell + Math.abs(sy) / 2.8;
                pixels[idx] = dia < 0.72
                  ? advFrostIdx(0.45 + diff * 0.42 + spec * 0.5)
                  : advGoldIdx(0.32 + diff * 0.48 + spec * 0.6);
              }
            } else {
              pixels[idx] = advBrandIdx(0.10 + diff * 0.58 + rim + spec);
            }
          }
        }
      }

      splatAdventEightRayStar(pixels, W, H, 40.5, 10.5, 7.2 * (0.45 + 0.55 * breathAlt), Math.pow(breathAlt, 1.45), advGoldIdx, false);
      splatAdventFourPointStar(pixels, W, H, 6.5, 34.5, 5.4 * (0.45 + 0.55 * breath), 5.4 * (0.45 + 0.55 * breath), Math.pow(breath, 1.5), advFrostIdx, false);
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/* =========================================================================
   2B. ФОНОВЫЕ ЧАСТИЦЫ ВТОРОГО ПЛАНА (20 FPS UI, БЕЗ ТАЙЛОВЫХ РЯДОВ И БЕЗ ЧЕРНОТЫ ПРИ ИНВЕРСИИ)
   ========================================================================= */

const ADV_BG_HUE_LANES = 7;
const ADV_BG_BRIGHT_STEPS = 36; // 7 × 36 = 252 плавных гамма-шага без дизеринга
const ADV_BG_GAMMA = 1.16;
const ADV_BG_INV_GAMMA = 1 / ADV_BG_GAMMA;

/**
 * Строит 256-цветную палитру от нейтрального якоря #808080 для CSS background-blend-mode: hard-light:
 *   - Все ненулевые слоты >= 128 по R/G/B, поэтому при светлой инверсии Gmail Dark Mode частицы
 *     никогда не темнеют и не чернеют даже на минимальной интенсивности (40%).
 *   - Для 'bokeh': тёплое золото -> янтарь -> акцент бренда.
 *   - Для 'snow': серебристо-морозная кромка -> чисто белый снег (без голубой «краски» боке).
 */
function buildAdventHardLightBgPalette(colors, fxMode, intensityScale = 1.0) {
  const palette = new Array(256);
  const neutral = [128, 128, 128];
  palette[0] = [0, 0, 0];
  for (let i = 1; i < 256; i++) palette[i] = [128, 128, 128];

  let lane0Rgb;
  let laneMidRgb;
  let lane1Rgb;
  let maxCap0;
  let maxCap1;

  if (fxMode === 'bokeh') {
    lane0Rgb = lerpColor(colors.highlightRgb, [255, 232, 174], 0.28);
    lane1Rgb = lerpColor(colors.accentRgb, colors.highlightRgb, 0.16);
    laneMidRgb = lerpColor(lane0Rgb, lane1Rgb, 0.48);
    maxCap0 = clamp(0.46 * intensityScale, 0.17, 0.64);
    maxCap1 = clamp(0.42 * intensityScale, 0.15, 0.58);
  } else {
    // 'snow': чистый бело-серебристый зимний снег (морозная дымка на краях -> белое снежное ядро)
    lane0Rgb = [198, 220, 248];
    laneMidRgb = [236, 245, 255];
    lane1Rgb = [255, 255, 255];
    maxCap0 = clamp(0.46 * intensityScale, 0.18, 0.66);
    maxCap1 = clamp(0.58 * intensityScale, 0.22, 0.78);
  }

  for (let m = 0; m < ADV_BG_HUE_LANES; m++) {
    const mix = m / (ADV_BG_HUE_LANES - 1);
    const tint = mix <= 0.5
      ? lerpColor(lane0Rgb, laneMidRgb, mix / 0.5)
      : lerpColor(laneMidRgb, lane1Rgb, (mix - 0.5) / 0.5);
    const maxCap = maxCap0 * (1 - mix) + maxCap1 * mix;

    for (let e = 0; e < ADV_BG_BRIGHT_STEPS; e++) {
      const level = Math.pow((e + 1) / ADV_BG_BRIGHT_STEPS, ADV_BG_GAMMA);
      palette[1 + m * ADV_BG_BRIGHT_STEPS + e] = lerpColor(neutral, tint, level * maxCap);
    }
  }

  return palette;
}

/**
 * Деликатная дышащая фоновая вуаль второго плана (используется только для режима «Боке»).
 */
function fillAdventAmbientVeil(bufA, bufB, W, H, theta) {
  const a1x = W * (0.20 + 0.07 * Math.sin(theta));
  const a1y = H * (0.34 + 0.15 * Math.cos(theta));
  const a2x = W * (0.56 - 0.06 * Math.cos(theta));
  const a2y = H * (0.74 - 0.14 * Math.sin(theta));

  const b1x = W * (0.83 + 0.06 * Math.cos(theta));
  const b1y = H * (0.56 + 0.15 * Math.sin(theta));
  const b2x = W * (0.38 - 0.05 * Math.sin(theta));
  const b2y = H * (0.24 + 0.13 * Math.cos(theta));

  const aAmp1 = 0.18 + 0.04 * Math.sin(theta + 0.5);
  const aAmp2 = 0.13 + 0.03 * Math.cos(theta - 0.7);
  const bAmp1 = 0.20 + 0.04 * Math.cos(theta);
  const bAmp2 = 0.12 + 0.03 * Math.sin(theta + 1.1);

  const invSigX1 = 1 / (W * 0.28);
  const invSigY1 = 1 / (H * 0.68);
  const invSigX2 = 1 / (W * 0.24);
  const invSigY2 = 1 / (H * 0.62);

  for (let y = 0; y < H; y++) {
    const row = y * W;
    const ay1 = (y - a1y) * invSigY1;
    const ay2 = (y - a2y) * invSigY2;
    const by1 = (y - b1y) * invSigY1;
    const by2 = (y - b2y) * invSigY2;

    const ay1Sq = ay1 * ay1;
    const ay2Sq = ay2 * ay2;
    const by1Sq = by1 * by1;
    const by2Sq = by2 * by2;

    for (let x = 0; x < W; x++) {
      const ax1 = (x - a1x) * invSigX1;
      const ax2 = (x - a2x) * invSigX2;
      const bx1 = (x - b1x) * invSigX1;
      const bx2 = (x - b2x) * invSigX2;

      const dA1 = ax1 * ax1 + ay1Sq;
      const dA2 = ax2 * ax2 + ay2Sq;
      const dB1 = bx1 * bx1 + by1Sq;
      const dB2 = bx2 * bx2 + by2Sq;

      bufA[row + x] = (dA1 < 4.5 ? Math.exp(-dA1) * aAmp1 : 0) + (dA2 < 4.5 ? Math.exp(-dA2) * aAmp2 : 0);
      bufB[row + x] = (dB1 < 4.5 ? Math.exp(-dB1) * bAmp1 : 0) + (dB2 < 4.5 ? Math.exp(-dB2) * bAmp2 : 0);
    }
  }
}

function splatAdventSoftOrb(bufA, bufB, W, H, cx, cy, radius, strength, laneMix) {
  if (strength <= 0.004 || radius <= 0.8) return;
  const x0 = Math.max(0, Math.floor(cx - radius - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + radius + 1));
  const y0 = Math.max(0, Math.floor(cy - radius - 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + radius + 1));
  if (x0 > x1 || y0 > y1) return;

  const invR = 1 / radius;
  const mulA = strength * (1 - laneMix);
  const mulB = strength * laneMix;

  for (let py = y0; py <= y1; py++) {
    const ny = (py - cy) * invR;
    const nySq = ny * ny;
    const row = py * W;

    for (let px = x0; px <= x1; px++) {
      const nx = (px - cx) * invR;
      const rSq = nx * nx + nySq;
      if (rSq >= 1.0) continue;

      const u = 1 - Math.sqrt(rSq);
      const bell = u * u * (3 - 2 * u) * (0.54 + 0.46 * u);
      bufA[row + px] += bell * mulA;
      bufB[row + px] += bell * mulB;
    }
  }
}

function splatAdventSoftMote(bufA, bufB, W, H, cx, cy, radius, strength, laneMix) {
  if (strength <= 0.006 || radius <= 0.5) return;
  const haloR = radius * 2.35;
  const x0 = Math.max(0, Math.floor(cx - haloR - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + haloR + 1));
  const y0 = Math.max(0, Math.floor(cy - haloR - 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + haloR + 1));
  if (x0 > x1 || y0 > y1) return;

  const invHaloR = 1 / haloR;
  const invCoreSq = 1 / (radius * radius * 0.72);
  const mulA = strength * (1 - laneMix);
  const mulB = strength * laneMix;

  for (let py = y0; py <= y1; py++) {
    const dy = py - cy;
    const dySq = dy * dy;
    const row = py * W;

    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      const distSq = dx * dx + dySq;
      const dist = Math.sqrt(distSq);
      if (dist >= haloR) continue;

      const hU = 1 - dist * invHaloR;
      const softHalo = hU * hU * (3 - 2 * hU) * 0.36;
      const softCore = distSq * invCoreSq < 4.5 ? Math.exp(-distSq * invCoreSq) * 0.64 : 0;
      const val = softHalo + softCore;

      bufA[row + px] += val * mulA;
      bufB[row + px] += val * mulB;
    }
  }
}

/**
 * Мягкая сглаженная 6-лучевая снежинка с вращением (в духе tab-ornament.js, но без жёсткой ступенчатой кромки).
 */
function splatAdventSnowCrystal(bufA, bufB, W, H, cx, cy, radius, rotRad, strength) {
  if (strength <= 0.01 || radius <= 1.2) return;
  const reach = radius + 1.4;
  const x0 = Math.max(0, Math.floor(cx - reach));
  const x1 = Math.min(W - 1, Math.ceil(cx + reach));
  const y0 = Math.max(0, Math.floor(cy - reach));
  const y1 = Math.min(H - 1, Math.ceil(cy + reach));
  if (x0 > x1 || y0 > y1) return;

  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  const invMistR = 1 / (radius * 1.05);

  for (let py = y0; py <= y1; py++) {
    const dy = py - cy;
    const row = py * W;

    for (let px = x0; px <= x1; px++) {
      const dx = px - cx;
      const rSq = dx * dx + dy * dy;
      if (rSq > reach * reach) continue;

      const rx = dx * cosR - dy * sinR;
      const ry = dx * sinR + dy * cosR;
      const cr = sixRaySnowflakeField(rx, ry, radius);
      const mU = Math.max(0, 1 - Math.sqrt(rSq) * invMistR);
      const softMist = mU * mU * 0.18;
      const val = Math.max(cr, softMist) * strength;
      if (val <= 0.012) continue;

      const whiteMix = clamp01(0.32 + cr * 0.68);
      bufA[row + px] += val * (1 - whiteMix);
      bufB[row + px] += val * whiteMix;
    }
  }
}

/**
 * Компактная пушистая снежинка-хлопок или далёкая снежная крупинка (без широкого ореола боке).
 */
function splatAdventSnowPuff(bufA, bufB, W, H, cx, cy, radius, strength, whiteMix) {
  if (strength <= 0.01 || radius <= 0.5) return;
  const outerR = radius * 1.22;
  const x0 = Math.max(0, Math.floor(cx - outerR - 1));
  const x1 = Math.min(W - 1, Math.ceil(cx + outerR + 1));
  const y0 = Math.max(0, Math.floor(cy - outerR - 1));
  const y1 = Math.min(H - 1, Math.ceil(cy + outerR + 1));
  if (x0 > x1 || y0 > y1) return;

  const invOuterR = 1 / outerR;

  for (let py = y0; py <= y1; py++) {
    const dy = (py - cy) * invOuterR;
    const dySq = dy * dy;
    const row = py * W;

    for (let px = x0; px <= x1; px++) {
      const dx = (px - cx) * invOuterR;
      const rSq = dx * dx + dySq;
      if (rSq >= 1.0) continue;

      const u = 1 - Math.sqrt(rSq);
      const puff = Math.pow(u, 1.42) * strength;
      if (puff <= 0.012) continue;

      const localWhite = clamp01(whiteMix * (0.42 + 0.58 * u));
      bufA[row + px] += puff * (1 - localWhite);
      bufB[row + px] += puff * localWhite;
    }
  }
}

/**
 * Трапециевидная огибающая жизни снежинки: плавное появление (14%), ровное падение без мигания (70%), мягкое таяние (16%).
 */
function evalSnowPlateauEnvelope(u) {
  if (u < 0.14) {
    const t = u / 0.14;
    return t * t * (3 - 2 * t);
  }
  if (u > 0.84) {
    const t = (1 - u) / 0.16;
    return t * t * (3 - 2 * t);
  }
  return 1.0;
}

function flushAdventBgToPixels(bufA, bufB, W, H, pixels, isSnow = false) {
  const total = W * H;
  const minSum = isSnow ? 0.012 : 0.008;
  const gain = isSnow ? 1.28 : 1.18;

  for (let i = 0; i < total; i++) {
    const a = bufA[i];
    const b = bufB[i];
    const sum = a + b;

    if (sum <= minSum) {
      pixels[i] = 0;
      continue;
    }

    const energy = clamp01(1 - Math.exp(-gain * sum));
    const eLinear = Math.pow(energy, ADV_BG_INV_GAMMA) * ADV_BG_BRIGHT_STEPS;
    if (eLinear < 0.48) {
      pixels[i] = 0;
      continue;
    }

    const mix = clamp01(b / sum);
    const eIdx = clamp(Math.round(eLinear) - 1, 0, ADV_BG_BRIGHT_STEPS - 1);
    const mIdx = clamp(Math.round(mix * (ADV_BG_HUE_LANES - 1)), 0, ADV_BG_HUE_LANES - 1);
    pixels[i] = 1 + mIdx * ADV_BG_BRIGHT_STEPS + eIdx;
  }
}

// --- РЕЖИМ «БОКЕ»: расфокусированные пятна боке и хаотичные микро-частицы ---
const ADVENT_BOKEH_ORBS = [
  { x: 0.09, y: 0.68, r: 14.5, ox1:  5.5, oy1: -4.2, ox2: -2.4, oy2:  1.8, px: 0.04, py: 0.21, mix: 0.06, str: 0.30 },
  { x: 0.19, y: 0.28, r:  7.4, ox1: -4.8, oy1:  3.6, ox2:  2.2, oy2: -2.0, px: 0.38, py: 0.64, mix: 0.12, str: 0.34 },
  { x: 0.31, y: 0.56, r: 17.6, ox1:  6.2, oy1:  4.4, ox2: -2.8, oy2: -1.9, px: 0.71, py: 0.12, mix: 0.18, str: 0.26 },
  { x: 0.43, y: 0.22, r:  5.6, ox1: -5.2, oy1: -3.5, ox2:  2.0, oy2:  2.4, px: 0.17, py: 0.83, mix: 0.25, str: 0.35 },
  { x: 0.52, y: 0.76, r: 12.8, ox1:  5.0, oy1: -4.6, ox2:  2.6, oy2:  1.7, px: 0.53, py: 0.37, mix: 0.36, str: 0.29 },
  { x: 0.63, y: 0.36, r:  9.2, ox1: -5.8, oy1:  4.0, ox2: -2.1, oy2: -2.2, px: 0.86, py: 0.51, mix: 0.52, str: 0.32 },
  { x: 0.73, y: 0.78, r:  6.4, ox1:  4.6, oy1: -3.8, ox2: -2.3, oy2:  2.1, px: 0.29, py: 0.92, mix: 0.68, str: 0.34 },
  { x: 0.84, y: 0.31, r: 15.8, ox1: -6.0, oy1:  4.2, ox2:  2.5, oy2: -1.8, px: 0.64, py: 0.19, mix: 0.82, str: 0.28 },
  { x: 0.92, y: 0.66, r:  8.2, ox1: -4.4, oy1: -3.9, ox2:  1.9, oy2:  2.3, px: 0.91, py: 0.74, mix: 0.88, str: 0.32 },
  { x: 0.25, y: 0.82, r:  5.2, ox1:  4.2, oy1: -3.2, ox2: -1.8, oy2: -1.6, px: 0.46, py: 0.08, mix: 0.14, str: 0.33 },
  { x: 0.68, y: 0.18, r: 11.0, ox1:  4.8, oy1:  3.8, ox2: -2.2, oy2:  1.9, px: 0.11, py: 0.59, mix: 0.44, str: 0.29 }
];

const ADVENT_BOKEH_MOTES = [
  { x0: 0.07, y0: 0.46, vx:  15, vy: -12, r: 1.55, sway: 3.4, freq: 1.6, seed: 0.03, p2: 0.4, mix: 0.08, str: 0.52 },
  { x0: 0.14, y0: 0.24, vx: -11, vy:  14, r: 2.35, sway: 4.0, freq: 1.3, seed: 0.58, p2: 1.7, mix: 0.14, str: 0.46 },
  { x0: 0.22, y0: 0.72, vx:  18, vy: -16, r: 1.40, sway: 3.0, freq: 1.9, seed: 0.24, p2: 2.6, mix: 0.10, str: 0.54 },
  { x0: 0.29, y0: 0.36, vx: -16, vy:  -9, r: 3.15, sway: 4.6, freq: 1.2, seed: 0.81, p2: 0.9, mix: 0.22, str: 0.40 },
  { x0: 0.35, y0: 0.18, vx:  13, vy:  15, r: 1.75, sway: 3.6, freq: 1.7, seed: 0.41, p2: 3.8, mix: 0.16, str: 0.50 },
  { x0: 0.39, y0: 0.82, vx: -14, vy: -17, r: 2.05, sway: 3.8, freq: 1.5, seed: 0.92, p2: 2.1, mix: 0.28, str: 0.48 },
  { x0: 0.46, y0: 0.52, vx:  19, vy:   8, r: 1.35, sway: 2.8, freq: 2.1, seed: 0.14, p2: 4.5, mix: 0.12, str: 0.54 },
  { x0: 0.51, y0: 0.28, vx: -17, vy:  13, r: 2.75, sway: 4.2, freq: 1.4, seed: 0.69, p2: 1.2, mix: 0.38, str: 0.44 },
  { x0: 0.57, y0: 0.68, vx:  12, vy: -19, r: 1.65, sway: 3.5, freq: 1.8, seed: 0.33, p2: 5.1, mix: 0.30, str: 0.50 },
  { x0: 0.62, y0: 0.16, vx:  16, vy:  12, r: 2.20, sway: 3.9, freq: 1.5, seed: 0.86, p2: 0.6, mix: 0.48, str: 0.46 },
  { x0: 0.67, y0: 0.58, vx: -19, vy: -11, r: 3.35, sway: 4.8, freq: 1.1, seed: 0.49, p2: 2.9, mix: 0.62, str: 0.39 },
  { x0: 0.72, y0: 0.34, vx:  14, vy: -14, r: 1.45, sway: 3.1, freq: 2.0, seed: 0.08, p2: 3.4, mix: 0.56, str: 0.53 },
  { x0: 0.77, y0: 0.84, vx: -13, vy: -18, r: 1.95, sway: 3.7, freq: 1.6, seed: 0.63, p2: 4.9, mix: 0.74, str: 0.48 },
  { x0: 0.82, y0: 0.22, vx: -18, vy:  15, r: 2.50, sway: 4.1, freq: 1.3, seed: 0.27, p2: 1.5, mix: 0.80, str: 0.45 },
  { x0: 0.87, y0: 0.54, vx:  11, vy:  14, r: 1.50, sway: 3.2, freq: 1.9, seed: 0.76, p2: 5.6, mix: 0.86, str: 0.52 },
  { x0: 0.93, y0: 0.38, vx: -15, vy: -13, r: 2.15, sway: 3.6, freq: 1.5, seed: 0.19, p2: 2.3, mix: 0.90, str: 0.47 },
  { x0: 0.17, y0: 0.58, vx:  16, vy:  11, r: 2.85, sway: 4.4, freq: 1.2, seed: 0.73, p2: 4.1, mix: 0.18, str: 0.42 },
  { x0: 0.44, y0: 0.78, vx:  -9, vy: -16, r: 1.60, sway: 3.3, freq: 1.8, seed: 0.54, p2: 0.8, mix: 0.34, str: 0.50 }
];

// --- РЕЖИМ «СНЕГ»: 3 слоя настоящего зимнего снегопада (резные 6-лучевые снежинки + пушистые хлопья + снежная пыльца) ---
const ADVENT_SNOWFALL_PARTICLES = [
  // 1. Крупные и средние резные 6-лучевые снежинки с плавным вращением (11 шт., r = 3.4 .. 4.9px)
  { kind: 'crystal', x0: 0.08, y0: -0.04, dx:  24, dy: 126, r: 4.5, sway: 6.4, freq: 1.3, seed: 0.02, p2: 0.5, rot0: 0.15, spin:  1.1, str: 0.74 },
  { kind: 'crystal', x0: 0.18, y0:  0.16, dx: -18, dy: 112, r: 3.7, sway: 5.2, freq: 1.5, seed: 0.47, p2: 2.1, rot0: 0.42, spin: -0.9, str: 0.68 },
  { kind: 'crystal', x0: 0.27, y0: -0.06, dx:  15, dy: 138, r: 4.8, sway: 7.0, freq: 1.2, seed: 0.21, p2: 3.6, rot0: 0.78, spin:  1.2, str: 0.72 },
  { kind: 'crystal', x0: 0.36, y0:  0.24, dx: -22, dy: 104, r: 3.4, sway: 4.8, freq: 1.6, seed: 0.73, p2: 1.2, rot0: 0.31, spin: -1.0, str: 0.64 },
  { kind: 'crystal', x0: 0.48, y0: -0.05, dx:  19, dy: 122, r: 4.0, sway: 5.8, freq: 1.4, seed: 0.34, p2: 4.3, rot0: 0.64, spin:  0.8, str: 0.65 },
  { kind: 'crystal', x0: 0.61, y0:  0.12, dx: -16, dy: 118, r: 3.6, sway: 5.4, freq: 1.5, seed: 0.85, p2: 0.9, rot0: 0.09, spin: -1.1, str: 0.64 },
  { kind: 'crystal', x0: 0.72, y0: -0.07, dx:  26, dy: 142, r: 4.9, sway: 7.2, freq: 1.1, seed: 0.58, p2: 2.8, rot0: 0.53, spin:  1.0, str: 0.75 },
  { kind: 'crystal', x0: 0.82, y0:  0.20, dx: -24, dy: 116, r: 3.9, sway: 5.6, freq: 1.4, seed: 0.12, p2: 5.0, rot0: 0.87, spin: -0.8, str: 0.70 },
  { kind: 'crystal', x0: 0.92, y0: -0.03, dx: -19, dy: 132, r: 4.4, sway: 6.2, freq: 1.3, seed: 0.66, p2: 1.7, rot0: 0.24, spin:  1.1, str: 0.73 },
  { kind: 'crystal', x0: 0.13, y0:  0.38, dx:  21, dy: 108, r: 3.8, sway: 5.0, freq: 1.5, seed: 0.91, p2: 3.1, rot0: 0.60, spin: -0.9, str: 0.68 },
  { kind: 'crystal', x0: 0.87, y0:  0.34, dx: -15, dy: 114, r: 4.1, sway: 5.5, freq: 1.3, seed: 0.39, p2: 4.6, rot0: 0.37, spin:  0.9, str: 0.70 },

  // 2. Пушистые круглые снежные хлопья среднего плана (14 шт., r = 1.85 .. 2.85px)
  { kind: 'flake', x0: 0.05, y0:  0.14, dx:  18, dy:  98, r: 2.45, sway: 4.6, freq: 1.6, seed: 0.29, p2: 1.4, mix: 0.82, str: 0.62 },
  { kind: 'flake', x0: 0.12, y0: -0.02, dx: -14, dy: 108, r: 2.10, sway: 4.0, freq: 1.8, seed: 0.62, p2: 3.9, mix: 0.76, str: 0.58 },
  { kind: 'flake', x0: 0.22, y0:  0.36, dx:  22, dy:  92, r: 2.75, sway: 5.2, freq: 1.4, seed: 0.07, p2: 0.6, mix: 0.88, str: 0.64 },
  { kind: 'flake', x0: 0.31, y0:  0.08, dx: -19, dy: 104, r: 1.95, sway: 3.8, freq: 1.9, seed: 0.51, p2: 2.5, mix: 0.72, str: 0.56 },
  { kind: 'flake', x0: 0.40, y0:  0.42, dx:  16, dy:  88, r: 2.30, sway: 4.4, freq: 1.7, seed: 0.16, p2: 4.8, mix: 0.80, str: 0.58 },
  { kind: 'flake', x0: 0.46, y0:  0.15, dx: -13, dy:  96, r: 1.85, sway: 3.6, freq: 2.0, seed: 0.79, p2: 1.1, mix: 0.74, str: 0.54 },
  { kind: 'flake', x0: 0.54, y0: -0.03, dx:  20, dy: 112, r: 2.60, sway: 4.9, freq: 1.5, seed: 0.43, p2: 3.3, mix: 0.85, str: 0.60 },
  { kind: 'flake', x0: 0.63, y0:  0.38, dx: -21, dy:  94, r: 2.20, sway: 4.2, freq: 1.7, seed: 0.95, p2: 5.4, mix: 0.78, str: 0.58 },
  { kind: 'flake', x0: 0.69, y0:  0.06, dx:  15, dy: 106, r: 2.85, sway: 5.4, freq: 1.4, seed: 0.24, p2: 2.0, mix: 0.90, str: 0.64 },
  { kind: 'flake', x0: 0.77, y0:  0.32, dx: -17, dy:  90, r: 2.05, sway: 3.9, freq: 1.8, seed: 0.68, p2: 0.4, mix: 0.75, str: 0.57 },
  { kind: 'flake', x0: 0.84, y0:  0.02, dx:  19, dy: 116, r: 2.50, sway: 4.7, freq: 1.6, seed: 0.88, p2: 4.1, mix: 0.84, str: 0.62 },
  { kind: 'flake', x0: 0.94, y0:  0.24, dx: -23, dy: 102, r: 2.35, sway: 4.5, freq: 1.5, seed: 0.36, p2: 1.8, mix: 0.82, str: 0.60 },
  { kind: 'flake', x0: 0.26, y0:  0.54, dx:  14, dy:  84, r: 1.90, sway: 3.7, freq: 1.9, seed: 0.75, p2: 2.9, mix: 0.76, str: 0.56 },
  { kind: 'flake', x0: 0.74, y0:  0.52, dx: -16, dy:  86, r: 2.15, sway: 4.1, freq: 1.7, seed: 0.04, p2: 5.2, mix: 0.80, str: 0.58 },

  // 3. Мелкая снежная пыльца дальнего плана с медленным параллаксом (16 шт., r = 1.05 .. 1.50px)
  { kind: 'dust', x0: 0.04, y0:  0.34, dx:  11, dy: 60, r: 1.25, sway: 2.6, freq: 1.9, seed: 0.14, p2: 0.8, mix: 0.52, str: 0.46 },
  { kind: 'dust', x0: 0.10, y0:  0.58, dx:  -9, dy: 54, r: 1.10, sway: 2.2, freq: 2.1, seed: 0.53, p2: 2.4, mix: 0.45, str: 0.42 },
  { kind: 'dust', x0: 0.16, y0:  0.04, dx:  14, dy: 72, r: 1.45, sway: 3.0, freq: 1.7, seed: 0.81, p2: 4.0, mix: 0.58, str: 0.48 },
  { kind: 'dust', x0: 0.24, y0:  0.22, dx: -12, dy: 64, r: 1.15, sway: 2.4, freq: 2.0, seed: 0.38, p2: 1.5, mix: 0.48, str: 0.44 },
  { kind: 'dust', x0: 0.33, y0:  0.48, dx:  10, dy: 58, r: 1.35, sway: 2.8, freq: 1.8, seed: 0.64, p2: 5.1, mix: 0.55, str: 0.46 },
  { kind: 'dust', x0: 0.39, y0:  0.06, dx: -15, dy: 70, r: 1.20, sway: 2.5, freq: 2.0, seed: 0.09, p2: 3.2, mix: 0.50, str: 0.44 },
  { kind: 'dust', x0: 0.45, y0:  0.60, dx:  12, dy: 52, r: 1.05, sway: 2.1, freq: 2.2, seed: 0.92, p2: 0.3, mix: 0.44, str: 0.40 },
  { kind: 'dust', x0: 0.52, y0:  0.28, dx: -11, dy: 62, r: 1.40, sway: 2.9, freq: 1.8, seed: 0.26, p2: 4.5, mix: 0.56, str: 0.47 },
  { kind: 'dust', x0: 0.59, y0:  0.54, dx:  13, dy: 56, r: 1.15, sway: 2.3, freq: 2.1, seed: 0.71, p2: 1.9, mix: 0.48, str: 0.43 },
  { kind: 'dust', x0: 0.66, y0:  0.18, dx: -14, dy: 68, r: 1.50, sway: 3.2, freq: 1.7, seed: 0.46, p2: 3.7, mix: 0.60, str: 0.49 },
  { kind: 'dust', x0: 0.71, y0:  0.64, dx:   9, dy: 50, r: 1.10, sway: 2.2, freq: 2.2, seed: 0.19, p2: 5.6, mix: 0.46, str: 0.41 },
  { kind: 'dust', x0: 0.79, y0:  0.10, dx: -13, dy: 74, r: 1.35, sway: 2.8, freq: 1.8, seed: 0.83, p2: 2.2, mix: 0.54, str: 0.47 },
  { kind: 'dust', x0: 0.85, y0:  0.46, dx:  15, dy: 60, r: 1.25, sway: 2.6, freq: 1.9, seed: 0.56, p2: 0.7, mix: 0.52, str: 0.45 },
  { kind: 'dust', x0: 0.90, y0:  0.14, dx: -10, dy: 66, r: 1.45, sway: 3.0, freq: 1.7, seed: 0.31, p2: 4.2, mix: 0.58, str: 0.48 },
  { kind: 'dust', x0: 0.96, y0:  0.52, dx: -14, dy: 56, r: 1.15, sway: 2.4, freq: 2.0, seed: 0.77, p2: 1.3, mix: 0.48, str: 0.44 },
  { kind: 'dust', x0: 0.20, y0:  0.66, dx:  12, dy: 48, r: 1.30, sway: 2.7, freq: 1.9, seed: 0.41, p2: 3.5, mix: 0.52, str: 0.45 }
];

function generateAdventFestiveBgGif(colors, anim, customDims = null) {
  const fxMode = anim.festiveBgFx === 'bokeh' ? 'bokeh' : 'snow';
  const meta = getFestiveBgMeta(fxMode);
  const W = customDims ? customDims.w : meta.width;
  const H = customDims ? customDims.h : meta.height;
  const sizeScale = W / meta.width;
  const total = W * H;
  const tau = Math.PI * 2;

  const frameCount = anim.bgFrames || 96;
  const delayCs = anim.bgDelayCs || ADVENT_FRAME_DELAY_CS;
  const rawInt = typeof anim.festiveBgIntensity === 'number' ? anim.festiveBgIntensity : 100;
  const bFactor = clamp(rawInt / 100, 0.4, 1.5);

  const isBokeh = fxMode === 'bokeh';
  const palette = buildAdventHardLightBgPalette(colors, fxMode, bFactor);
  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs,
    transparent: true,
    transparentIndex: 0
  });

  const bufA = new Float32Array(total);
  const bufB = new Float32Array(total);
  const pixels = new Uint8Array(total);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;

    if (isBokeh) {
      // Режим «Боке»: мягкая дышащая вуаль + расфокусированные диски + парящие микро-частицы
      fillAdventAmbientVeil(bufA, bufB, W, H, theta);

      for (let i = 0; i < ADVENT_BOKEH_ORBS.length; i++) {
        const orb = ADVENT_BOKEH_ORBS[i];
        const breath = 0.5 - 0.5 * Math.cos(theta - orb.px * tau);
        const env = 0.28 + 0.72 * breath;
        const dx = orb.ox1 * Math.sin(theta + orb.px * tau) + orb.ox2 * Math.cos(theta * 2 + orb.py * tau);
        const dy = orb.oy1 * Math.cos(theta + orb.py * tau) + orb.oy2 * Math.sin(theta * 2 + orb.px * tau);
        const cx = orb.x * W + dx * sizeScale;
        const cy = orb.y * H + dy * sizeScale;
        const rad = orb.r * sizeScale * (0.90 + 0.10 * breath);
        splatAdventSoftOrb(bufA, bufB, W, H, cx, cy, rad, orb.str * env, orb.mix);
      }

      for (let i = 0; i < ADVENT_BOKEH_MOTES.length; i++) {
        const mt = ADVENT_BOKEH_MOTES[i];
        const u = (phase + mt.seed) % 1;
        const env = Math.pow(Math.sin(u * Math.PI), 1.5);
        if (env <= 0.02) continue;

        const drift = u - 0.5;
        const curlAngle = u * tau * mt.freq + mt.p2;
        const perpWave = Math.sin(curlAngle) * mt.sway;
        const longWave = Math.cos(curlAngle * 0.7) * (mt.sway * 0.55);

        const cx = mt.x0 * W + (mt.vx * drift + perpWave) * sizeScale;
        const cy = mt.y0 * H + (mt.vy * drift + longWave) * sizeScale;
        const rad = mt.r * sizeScale * (0.86 + 0.14 * env);
        splatAdventSoftMote(bufA, bufB, W, H, cx, cy, rad, mt.str * env, mt.mix);
      }

      flushAdventBgToPixels(bufA, bufB, W, H, pixels, false);
    } else {
      // Режим «Снег»: чистый фон без пятен боке + 3 слоя разноскоростного зимнего снегопада
      bufA.fill(0);
      bufB.fill(0);

      for (let i = 0; i < ADVENT_SNOWFALL_PARTICLES.length; i++) {
        const p = ADVENT_SNOWFALL_PARTICLES[i];
        const u = (phase + p.seed) % 1;
        const plateau = evalSnowPlateauEnvelope(u);
        if (plateau <= 0.01) continue;

        const twinkle = 0.86 + 0.14 * Math.sin(theta + p.seed * tau);
        const env = plateau * twinkle;

        const flutterAng = u * tau * p.freq + p.p2;
        const swayX = Math.sin(flutterAng) * p.sway + Math.cos(flutterAng * 1.7 + p.p2) * (p.sway * 0.32);
        const swayY = Math.cos(flutterAng * 0.85) * (p.sway * 0.22);

        const cx = p.x0 * W + (p.dx * u + swayX) * sizeScale;
        const cy = p.y0 * H + (p.dy * u + swayY) * sizeScale;
        const rad = p.r * sizeScale;

        if (p.kind === 'crystal') {
          const rotRad = p.rot0 + p.spin * u * 1.35;
          splatAdventSnowCrystal(bufA, bufB, W, H, cx, cy, rad, rotRad, p.str * env);
        } else {
          splatAdventSnowPuff(bufA, bufB, W, H, cx, cy, rad, p.str * env, p.mix);
        }
      }

      flushAdventBgToPixels(bufA, bufB, W, H, pixels, true);
    }

    encoder.addFrame(pixels, delayCs);
  }

  return encoder.finish();
}
/* =========================================================================
   3. ДАТЫ ЛЕНТЫ КАЛЕНДАРЯ (-2..-1..0..+1..+2 ИЛИ -1..0..+1)
   ========================================================================= */

function buildAdventDaysList(isCompactInbox = false) {
  const safeIso = sanitizeIsoDate(stateAdvent.currentDateIso, '2026-12-11');
  const [year, month, day] = safeIso.split('-').map(Number);
  const baseUtcMs = Date.UTC(year, month - 1, day);
  const dayMs = 86400000;

  const offsets = stateAdvent.daysWindow === 3
    ? [-1, 0, 1]
    : [-2, -1, 0, 1, 2];

  const fmt = stateAdvent.dateFormat;
  const isFestive = stateAdvent.subtype === 'festive';
  const festiveMark = stateAdvent.festiveSnow === 'on' ? '&#10053;' : '&#10022;';

  let futureWord = fmt === 'ru' ? 'СКОРО' : (fmt === 'dot' ? '&#8226;&#8226;&#8226;' : 'SOON');
  if (isFestive) {
    futureWord = fmt === 'ru'
      ? `${festiveMark} СКОРО`
      : (fmt === 'dot' ? `${festiveMark}` : `${festiveMark} SOON`);
  }

  const defaultTodayWord = fmt === 'ru' ? 'СЕГОДНЯ' : 'TODAY';
  const rawTodayLabel = stateAdvent.todayLabel.trim() || defaultTodayWord;
  const safeTodayText = escapeHtmlText(rawTodayLabel);
  const todayBadgeHtml = isFestive
    ? (isCompactInbox && rawTodayLabel.length > 6
        ? `${festiveMark}&nbsp;${safeTodayText}`
        : `${festiveMark}&nbsp;${safeTodayText}&nbsp;${festiveMark}`)
    : safeTodayText;

  return offsets.map(offset => {
    const dt = new Date(baseUtcMs + offset * dayMs);
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    const mIdx = dt.getUTCMonth();
    const mm = String(mIdx + 1).padStart(2, '0');

    let mainText = dd;
    let subText = MONTHS_EN[mIdx];

    if (fmt === 'ru') {
      mainText = dd;
      subText = MONTHS_RU[mIdx];
    } else if (fmt === 'dot') {
      mainText = `${dd}.${mm}`;
      subText = '';
    }

    const statusKind = offset < 0 ? 'past' : (offset === 0 ? 'today' : 'future');

    return {
      offset,
      statusKind,
      mainText,
      subText,
      todayBadgeText: todayBadgeHtml,
      futureBadgeHtml: futureWord
    };
  });
}

/* =========================================================================
   4. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
   ========================================================================= */

function saveAdventState() {
  writeSectionState('advent', {
    subtype: stateAdvent.subtype,
    wrapMode: stateAdvent.wrapMode,
    channelMode: stateAdvent.channelMode,
    presetKey: stateAdvent.presetKey,
    baseProjectKey: stateAdvent.baseProjectKey,
    previewTheme: stateAdvent.previewTheme,
    daysWindow: stateAdvent.daysWindow,
    currentDateIso: stateAdvent.currentDateIso,
    dateFormat: stateAdvent.dateFormat,
    todayLabel: stateAdvent.todayLabel,
    offerBadge: stateAdvent.offerBadge,
    offerTitle: stateAdvent.offerTitle,
    offerSubtitle: stateAdvent.offerSubtitle,
    promoCode: stateAdvent.promoCode,
    term1Label: stateAdvent.term1Label,
    term1Value: stateAdvent.term1Value,
    term2Label: stateAdvent.term2Label,
    term2Value: stateAdvent.term2Value,
    term3Label: stateAdvent.term3Label,
    term3Value: stateAdvent.term3Value,
    termsNote: stateAdvent.termsNote,
    accentColor: stateAdvent.accentColor,
    shimmerColor: stateAdvent.shimmerColor,
    borderDarkColor: stateAdvent.borderDarkColor,
    cardBgColor: stateAdvent.cardBgColor,
    offerTitleColor: stateAdvent.offerTitleColor,
    highlightColor: stateAdvent.highlightColor,
    previewEmailBg: stateAdvent.previewEmailBg,
    bottomPadding: stateAdvent.bottomPadding,
    speedKey: stateAdvent.speedKey,
    glowStyle: stateAdvent.glowStyle,
    thickness: stateAdvent.thickness,
    festiveDecor: stateAdvent.festiveDecor,
    festiveIcon: stateAdvent.festiveIcon,
    festiveSnow: stateAdvent.festiveSnow,
    festiveBrightness: stateAdvent.festiveBrightness,
    festiveBgFx: stateAdvent.festiveBgFx,
    festiveBgIntensity: stateAdvent.festiveBgIntensity,
    cdnUrls: {
      dayAura: stateAdvent.cdnUrls.dayAura,
      divider: stateAdvent.cdnUrls.divider,
      cardBorder: stateAdvent.cdnUrls.cardBorder,
      sparkle: stateAdvent.cdnUrls.sparkle,
      festiveGarland: stateAdvent.cdnUrls.festiveGarland,
      festiveIcon: stateAdvent.cdnUrls.festiveIcon,
      festiveBg: stateAdvent.cdnUrls.festiveBg
    }
  });
}

function loadAdventState() {
  const saved = readSectionState('advent', null);
  if (saved && typeof saved === 'object') {
    stateAdvent.subtype = sanitizeEnum(saved.subtype, VALID_SUBTYPES, 'spotlight');
    stateAdvent.wrapMode = sanitizeEnum(saved.wrapMode, VALID_WRAPS, 'trtd');
    stateAdvent.channelMode = sanitizeEnum(saved.channelMode, VALID_CHANNELS, 'email');
    stateAdvent.previewTheme = sanitizeEnum(saved.previewTheme, VALID_PREVIEW_THEMES, 'base');
    stateAdvent.daysWindow = sanitizeEnum(parseInt(saved.daysWindow, 10), VALID_DAY_COUNTS, 5);
    stateAdvent.currentDateIso = sanitizeIsoDate(saved.currentDateIso, '2026-12-11');
    stateAdvent.dateFormat = sanitizeEnum(saved.dateFormat, VALID_DATE_FORMATS, 'en');
    stateAdvent.todayLabel = sanitizeStr(saved.todayLabel, 14, 'TODAY');
    stateAdvent.offerBadge = sanitizeStr(saved.offerBadge, 32, "TODAY'S GIFT");
    stateAdvent.offerTitle = sanitizeStr(saved.offerTitle, 48, '100% RELOAD + 75 FS');
    stateAdvent.offerSubtitle = sanitizeStr(saved.offerSubtitle, 90, 'Up to $500 + Free Spins in Gates of Olympus');
    stateAdvent.promoCode = sanitizeStr(saved.promoCode, 24, 'ADVENT11').toUpperCase();
    stateAdvent.term1Label = sanitizeStr(saved.term1Label, 24, 'Min. Deposit');
    stateAdvent.term1Value = sanitizeStr(saved.term1Value, 24, '$30');
    stateAdvent.term2Label = sanitizeStr(saved.term2Label, 24, 'Wager');
    stateAdvent.term2Value = sanitizeStr(saved.term2Value, 24, 'x35');
    stateAdvent.term3Label = sanitizeStr(saved.term3Label, 24, 'Valid');
    stateAdvent.term3Value = sanitizeStr(saved.term3Value, 24, '24 Hours');
    stateAdvent.termsNote = sanitizeStr(saved.termsNote, 140, 'Activate code at deposit. Offer expires today at 23:59 UTC.');

    stateAdvent.bottomPadding = sanitizeInt(saved.bottomPadding, 0, 48, 20);
    stateAdvent.speedKey = sanitizeEnum(saved.speedKey, VALID_SPEED_KEYS, 'calm');
    stateAdvent.glowStyle = sanitizeEnum(saved.glowStyle, VALID_GLOW_STYLES, 'conic');
    stateAdvent.thickness = sanitizeEnum(parseInt(saved.thickness, 10), VALID_THICKNESS, 2);

    stateAdvent.festiveDecor = sanitizeEnum(saved.festiveDecor, VALID_FESTIVE_DECORS, 'lights');
    stateAdvent.festiveIcon = sanitizeEnum(saved.festiveIcon, VALID_FESTIVE_ICONS, 'snowflake');
    stateAdvent.festiveSnow = sanitizeEnum(saved.festiveSnow, VALID_FESTIVE_SNOW, 'on');
    stateAdvent.festiveBrightness = sanitizeInt(saved.festiveBrightness, 40, 150, 100);

    // Бесшовная миграция удалённых режимов 'sparks' и 'stardust' в 'bokeh'
    const migratedBgFx = (saved.festiveBgFx === 'sparks' || saved.festiveBgFx === 'stardust')
      ? 'bokeh'
      : saved.festiveBgFx;
    stateAdvent.festiveBgFx = sanitizeEnum(migratedBgFx, VALID_FESTIVE_BG_FX, 'snow');
    stateAdvent.festiveBgIntensity = sanitizeInt(saved.festiveBgIntensity, 40, 150, 100);

    const rawCardBg = sanitizeHex(saved.cardBgColor, '#1A1A2E');
    const rawEmailBg = sanitizeHex(saved.previewEmailBg, '#1B1B33');

    const migratedSavedKey = (saved.presetKey === 'n1' && !saved.baseProjectKey && rawCardBg === '#20202A')
      ? 'n1bet'
      : saved.presetKey;

    const wasRemovedLegacyPreset =
      (migratedSavedKey && !ALL_PRESET_KEYS.includes(migratedSavedKey)) ||
      REMOVED_LEGACY_BG_HEXES.has(rawCardBg);

    if (wasRemovedLegacyPreset) {
      const def = ADVENT_PRESETS.spirit;
      stateAdvent.presetKey = 'spirit';
      stateAdvent.baseProjectKey = 'spirit';
      stateAdvent.accentColor = def.accentColor;
      stateAdvent.shimmerColor = def.shimmerColor;
      stateAdvent.borderDarkColor = def.borderDarkColor;
      stateAdvent.cardBgColor = def.cardBgColor;
      stateAdvent.offerTitleColor = def.offerTitleColor;
      stateAdvent.highlightColor = def.highlightColor;
      stateAdvent.previewEmailBg = def.previewEmailBg;
    } else {
      const inferredProject = PROJECT_PRESET_KEYS.includes(saved.baseProjectKey)
        ? saved.baseProjectKey
        : inferProjectKeyByBg(ADVENT_PRESETS, rawCardBg, rawEmailBg, 'spirit');

      const activeKey = ALL_PRESET_KEYS.includes(migratedSavedKey)
        ? migratedSavedKey
        : inferredProject;

      stateAdvent.baseProjectKey = inferredProject;
      stateAdvent.presetKey = activeKey;

      const resolved = getResolvedAdventTheme();
      stateAdvent.accentColor = sanitizeHex(saved.accentColor, resolved.accentColor);
      stateAdvent.shimmerColor = sanitizeHex(saved.shimmerColor, resolved.shimmerColor);
      stateAdvent.borderDarkColor = sanitizeHex(saved.borderDarkColor, resolved.borderDarkColor);
      stateAdvent.offerTitleColor = sanitizeHex(saved.offerTitleColor, resolved.offerTitleColor);
      stateAdvent.highlightColor = sanitizeHex(saved.highlightColor, resolved.highlightColor);
      stateAdvent.cardBgColor = resolved.cardBgColor;
      stateAdvent.previewEmailBg = rawCardBg === '#20202A' ? resolved.previewEmailBg : rawEmailBg;
    }

    if (saved.cdnUrls && typeof saved.cdnUrls === 'object') {
      stateAdvent.cdnUrls.dayAura = sanitizeUrl(saved.cdnUrls.dayAura);
      stateAdvent.cdnUrls.divider = sanitizeUrl(saved.cdnUrls.divider);
      stateAdvent.cdnUrls.cardBorder = sanitizeUrl(saved.cdnUrls.cardBorder);
      stateAdvent.cdnUrls.sparkle = sanitizeUrl(saved.cdnUrls.sparkle);
      stateAdvent.cdnUrls.festiveGarland = sanitizeUrl(saved.cdnUrls.festiveGarland);
      stateAdvent.cdnUrls.festiveIcon = sanitizeUrl(saved.cdnUrls.festiveIcon);
      stateAdvent.cdnUrls.festiveBg = sanitizeUrl(saved.cdnUrls.festiveBg);
    }
  }

  const activePreset = ADVENT_PRESETS[stateAdvent.presetKey] || ADVENT_PRESETS.spirit;
  seedDefaultCdnUrls(stateAdvent.cdnUrls, activePreset);
}

/* =========================================================================
   5. ПАЛИТРА БЛОКА (BASE + DARK MODE) И СБОРКА ТАБЛИЧНОГО EMAIL / INBOX HTML
   ========================================================================= */

function getFestiveIconAlt(iconKind) {
  if (iconKind === 'gift') return '🎁';
  if (iconKind === 'tree') return '🎄';
  if (iconKind === 'bauble') return '✨';
  return '❄️';
}

function buildSingleAdventSurfacePalette(params) {
  const {
    bgHex,
    rawSubHex,
    presetPillHex,
    dividerHex,
    mutedHex,
    subtitleHex,
    titleHex,
    rawAccentHex,
    textAccentHex,
    highlightHex,
    isCustomHighlight,
    isLightSurface
  } = params;

  const bgRgb = hexToRgb(bgHex);
  const rawAccentRgb = hexToRgb(rawAccentHex);
  const textAccentRgb = hexToRgb(textAccentHex);
  const mutedRgb = hexToRgb(mutedHex);
  const dividerRgb = hexToRgb(dividerHex);

  const frostTintRgb = lerpColor(rawAccentRgb, [232, 238, 248], 0.28);
  const frostBadgeTintRgb = lerpColor(textAccentRgb, [232, 238, 248], 0.30);

  const pastBgHex = isLightSurface
    ? rgbToHex(lerpColor(bgRgb, [246, 247, 251], 0.45))
    : rgbToHex(lerpColor(bgRgb, [10, 11, 16], 0.34));
  const futureBgHex = isLightSurface
    ? rgbToHex(lerpColor(bgRgb, [250, 251, 254], 0.62))
    : rgbToHex(lerpColor(bgRgb, [7, 8, 12], 0.48));

  const pastNumHex = isLightSurface
    ? rgbToHex(lerpColor(mutedRgb, [138, 142, 158], 0.35))
    : rgbToHex(lerpColor(mutedRgb, bgRgb, 0.16));
  const pastSubHex = isLightSurface
    ? rgbToHex(lerpColor(mutedRgb, [158, 162, 176], 0.45))
    : rgbToHex(lerpColor(mutedRgb, bgRgb, 0.36));
  const futureNumHex = isLightSurface
    ? rgbToHex(lerpColor(mutedRgb, [172, 176, 190], 0.55))
    : rgbToHex(lerpColor(mutedRgb, bgRgb, 0.40));
  const futureSubHex = isLightSurface
    ? rgbToHex(lerpColor(mutedRgb, [178, 182, 195], 0.60))
    : rgbToHex(lerpColor(mutedRgb, bgRgb, 0.50));

  return {
    accentHex: rawAccentHex,
    textAccentHex,
    bgHex,
    titleHex,
    highlightHex,
    dividerHex,
    mutedHex,
    subtitleHex,
    subBgHex: deriveSolidTintHex(rawSubHex, rawAccentHex, 0.05),
    pastBgHex,
    pastBorderHex: rgbToHex(lerpColor(bgRgb, dividerRgb, 0.72)),
    pastCheckHex: rgbToHex(lerpColor(textAccentRgb, mutedRgb, 0.55)),
    pastNumHex,
    pastSubHex,
    todayBgHex: deriveSolidTintHex(bgHex, rawAccentHex, isLightSurface ? 0.12 : 0.14),
    futureBgHex,
    futureBorderHex: rgbToHex(lerpColor(bgRgb, dividerRgb, 0.62)),
    futureNumHex,
    futureSubHex,
    frostTextMutedHex: isLightSurface
      ? rgbToHex(lerpColor(mutedRgb, [112, 122, 142], 0.35))
      : rgbToHex(lerpColor(mutedRgb, [198, 214, 236], 0.24)),
    frostAccentHex: isLightSurface
      ? adaptAccentForLightBg(rgbToHex(lerpColor([164, 178, 204], textAccentRgb, 0.55)))
      : rgbToHex(lerpColor([218, 228, 244], rawAccentRgb, 0.42)),
    cardStaticBorder: deriveSolidTintHex(bgHex, rawAccentHex, 0.50),
    festiveCardBorder: rgbToHex(lerpColor(bgRgb, frostTintRgb, 0.52)),
    festiveBadgeBg: deriveSolidTintHex(bgHex, rawAccentHex, 0.12),
    festiveBadgeBorder: rgbToHex(lerpColor(bgRgb, frostBadgeTintRgb, 0.42)),
    festiveRuleColor: isLightSurface
      ? rgbToHex(lerpColor(bgRgb, dividerRgb, 0.80))
      : rgbToHex(lerpColor(bgRgb, [222, 228, 240], 0.20)),
    promoPillBg: isCustomHighlight
      ? deriveSolidTintHex(bgHex, highlightHex, 0.11)
      : (presetPillHex || deriveSolidTintHex(bgHex, highlightHex, 0.11)).toUpperCase(),
    promoPillBorder: deriveSolidTintHex(bgHex, highlightHex, 0.56),
    glowShadow: rgbaString(rawAccentRgb, 0.22),
    glowShadowStrong: rgbaString(rawAccentRgb, 0.30)
  };
}

function computeAdventColorTokens() {
  const resolved = getResolvedAdventTheme();
  const accentHex = stateAdvent.accentColor.toUpperCase();
  const highlightHex = stateAdvent.highlightColor.toUpperCase();
  const userTitleHex = stateAdvent.offerTitleColor.toUpperCase();
  const isCustomHighlight = highlightHex !== resolved.highlightColor.toUpperCase();
  const isDefaultTitle = userTitleHex === resolved.offerTitleColor.toUpperCase();
  const lockSurface = Boolean(resolved.lockDarkSurface);

  const baseBgHex = resolved.cardBgColor.toUpperCase();
  const basePalette = buildSingleAdventSurfacePalette({
    bgHex: baseBgHex,
    rawSubHex: (resolved.subBgColor || baseBgHex).toUpperCase(),
    presetPillHex: resolved.pillBgColor,
    dividerHex: (resolved.dividerColor || '#383852').toUpperCase(),
    mutedHex: (resolved.mutedTextColor || '#8E91A6').toUpperCase(),
    subtitleHex: (resolved.subtitleColor || '#C2C4D2').toUpperCase(),
    titleHex: userTitleHex,
    rawAccentHex: accentHex,
    textAccentHex: accentHex,
    highlightHex,
    isCustomHighlight,
    isLightSurface: false
  });

  let nativeDark = null;
  if (resolved.nativeDarkOverride) {
    const nd = resolved.nativeDarkOverride;
    const ndBg = (nd.cardBgColor || baseBgHex).toUpperCase();
    nativeDark = buildSingleAdventSurfacePalette({
      bgHex: ndBg,
      rawSubHex: (nd.subBgColor || ndBg).toUpperCase(),
      presetPillHex: nd.pillBgColor,
      dividerHex: (nd.dividerColor || basePalette.dividerHex).toUpperCase(),
      mutedHex: (nd.mutedTextColor || basePalette.mutedHex).toUpperCase(),
      subtitleHex: (nd.subtitleColor || basePalette.subtitleHex).toUpperCase(),
      titleHex: isDefaultTitle ? (nd.mainTextColor || '#FFFFFF').toUpperCase() : userTitleHex,
      rawAccentHex: accentHex,
      textAccentHex: accentHex,
      highlightHex,
      isCustomHighlight,
      isLightSurface: false
    });
    nativeDark.cardClass = nd.cardClass ? String(nd.cardClass).trim() : '';
  }

  const dt = resolved.darkTheme || {};
  const isLightInv = Boolean(dt.isLightInverted) && !lockSurface;
  const pvBgHex = (dt.cardBgColor || baseBgHex).toUpperCase();
  const pvHighlightHex = isLightInv ? adaptAccentForLightBg(highlightHex) : highlightHex;
  const pvTextAccentHex = isLightInv ? adaptAccentForLightBg(accentHex) : accentHex;
  const pvTitleHex = isLightInv
    ? (isDefaultTitle ? (dt.mainTextColor || '#1C1D24').toUpperCase() : adaptAccentForLightBg(userTitleHex))
    : userTitleHex;

  const previewDarkPalette = buildSingleAdventSurfacePalette({
    bgHex: pvBgHex,
    rawSubHex: (dt.subBgColor || pvBgHex).toUpperCase(),
    presetPillHex: dt.pillBgColor,
    dividerHex: (dt.dividerColor || basePalette.dividerHex).toUpperCase(),
    mutedHex: (dt.mutedTextColor || basePalette.mutedHex).toUpperCase(),
    subtitleHex: (dt.subtitleColor || basePalette.subtitleHex).toUpperCase(),
    titleHex: pvTitleHex,
    rawAccentHex: accentHex,
    textAccentHex: pvTextAccentHex,
    highlightHex: pvHighlightHex,
    isCustomHighlight,
    isLightSurface: isLightInv
  });

  previewDarkPalette.isLightInverted = isLightInv;
  previewDarkPalette.emailBg = (dt.emailBg || resolved.previewEmailBg).toUpperCase();

  return {
    resolved,
    lockSurface,
    base: basePalette,
    nativeDark,
    previewDark: previewDarkPalette
  };
}

function buildAdventNativeDarkStyle(nativeDark) {
  if (!nativeDark) return '';
  const isFestive = stateAdvent.subtype === 'festive';

  const festiveRules = isFestive
    ? `\n    .gh-adv-fbadge { background-color: ${nativeDark.festiveBadgeBg} !important; border-color: ${nativeDark.festiveBadgeBorder} !important; }\n    .gh-adv-frule { background-color: ${nativeDark.festiveRuleColor} !important; }`
    : '';

  return `<style>
  @media (prefers-color-scheme: dark) {
    .gh-adv-surf { background-color: ${nativeDark.bgHex} !important; }
    .gh-adv-sub { background-color: ${nativeDark.subBgHex} !important; }
    .gh-adv-past { background-color: ${nativeDark.pastBgHex} !important; border-color: ${nativeDark.pastBorderHex} !important; }
    .gh-adv-today { background-color: ${nativeDark.todayBgHex} !important; }
    .gh-adv-future { background-color: ${nativeDark.futureBgHex} !important; border-color: ${nativeDark.futureBorderHex} !important; }
    .gh-adv-pill { background-color: ${nativeDark.promoPillBg} !important; }
    .gh-adv-div { background-color: ${nativeDark.dividerHex} !important; }
    .gh-adv-bdr { border-color: ${nativeDark.dividerHex} !important; }
    .gh-adv-title { color: ${nativeDark.titleHex} !important; }
    .gh-adv-copy { color: ${nativeDark.subtitleHex} !important; }
    .gh-adv-muted { color: ${nativeDark.mutedHex} !important; }${festiveRules}
  }
</style>`;
}

function buildDateSnowCapHtml(variant = 'today', topRadiusPx = 10) {
  if (variant === 'today') {
    const todaySnowLayers = [
      'linear-gradient(180deg, #FFFFFF 0%, #F2F8FF 30%, rgba(242,248,255,0) 52%)',
      'radial-gradient(ellipse 31% 72% at 6% 0%, #FFFFFF 0%, #E6F2FE 52%, #B8D6F4 74%, #6B9ED4 90%, rgba(107,158,212,0) 100%)',
      'radial-gradient(ellipse 33% 88% at 48% 0%, #FFFFFF 0%, #E6F2FE 52%, #B8D6F4 74%, #6B9ED4 90%, rgba(107,158,212,0) 100%)',
      'radial-gradient(ellipse 31% 74% at 94% 0%, #FFFFFF 0%, #E6F2FE 52%, #B8D6F4 74%, #6B9ED4 90%, rgba(107,158,212,0) 100%)',
      'radial-gradient(ellipse 26% 74% at 26% 0%, #E4F0FC 0%, #ACCDEE 64%, #5E90C6 89%, rgba(94,144,198,0) 100%)',
      'radial-gradient(ellipse 26% 72% at 72% 0%, #E4F0FC 0%, #ACCDEE 64%, #5E90C6 89%, rgba(94,144,198,0) 100%)'
    ].join(', ');

    return `                  <div style="width: 100%; height: 9px; font-size: 0; line-height: 0; background-image: ${todaySnowLayers}; border-radius: ${topRadiusPx}px ${topRadiusPx}px 0 0;">&nbsp;</div>`;
  }

  const sideSnowLayers = variant === 'past'
    ? [
        'linear-gradient(180deg, #FFFFFF 0%, #F2F8FF 30%, rgba(242,248,255,0) 52%)',
        'radial-gradient(ellipse 42% 72% at 10% 0%, #FFFFFF 0%, #E6F2FE 52%, #B8D6F4 74%, #6B9ED4 90%, rgba(107,158,212,0) 100%)',
        'radial-gradient(ellipse 44% 84% at 88% 0%, #FFFFFF 0%, #E6F2FE 52%, #B8D6F4 74%, #6B9ED4 90%, rgba(107,158,212,0) 100%)',
        'radial-gradient(ellipse 36% 74% at 48% 0%, #E4F0FC 0%, #ACCDEE 64%, #5E90C6 89%, rgba(94,144,198,0) 100%)'
      ].join(', ')
    : [
        'linear-gradient(180deg, #FFFFFF 0%, #F2F8FF 30%, rgba(242,248,255,0) 52%)',
        'radial-gradient(ellipse 44% 84% at 12% 0%, #FFFFFF 0%, #E6F2FE 52%, #B8D6F4 74%, #6B9ED4 90%, rgba(107,158,212,0) 100%)',
        'radial-gradient(ellipse 42% 72% at 90% 0%, #FFFFFF 0%, #E6F2FE 52%, #B8D6F4 74%, #6B9ED4 90%, rgba(107,158,212,0) 100%)',
        'radial-gradient(ellipse 36% 74% at 52% 0%, #E4F0FC 0%, #ACCDEE 64%, #5E90C6 89%, rgba(94,144,198,0) 100%)'
      ].join(', ');

  return `                  <div style="width: 100%; height: 8px; font-size: 0; line-height: 0; background-image: ${sideSnowLayers}; border-radius: ${topRadiusPx}px ${topRadiusPx}px 0 0;">&nbsp;</div>`;
}

function buildTimelineStripHtml(forPreview, paletteTokens, lockSurface, hasNativeDark, isCompactInbox = false) {
  const days = buildAdventDaysList(isCompactInbox);
  const is3Days = stateAdvent.daysWindow === 3;
  const sideWidthPct = is3Days ? 31 : 18;
  const todayWidthPct = is3Days ? 38 : 28;
  const isSpotlight = stateAdvent.subtype === 'spotlight';
  const isFestive = stateAdvent.subtype === 'festive';
  const hasDateSnow = isFestive && stateAdvent.festiveSnow === 'on';
  const pad = stateAdvent.thickness;
  const todayInnerRadius = Math.max(8, 12 - pad);

  const dayAuraUrl = forPreview
    ? (stateAdvent.assets.dayAura ? stateAdvent.assets.dayAura.dataUrl : '')
    : (stateAdvent.cdnUrls.dayAura.trim() || 'URL_GIF_ADVENT_DAY_140X140');

  const pastBorderColor = paletteTokens.pastBorderHex;
  const futureBorderColor = paletteTokens.futureBorderHex;
  const futureBadgeColor = isFestive
    ? (hasDateSnow ? paletteTokens.frostTextMutedHex : paletteTokens.futureSubHex)
    : paletteTokens.futureSubHex;

  const pastBgCss = surfaceBgStyle(paletteTokens.pastBgHex, lockSurface);
  const todayBgCss = surfaceBgStyle(paletteTokens.todayBgHex, lockSurface);
  const futureBgCss = surfaceBgStyle(paletteTokens.futureBgHex, lockSurface);

  const pastClsAttr = hasNativeDark ? ' class="gh-adv-past"' : '';
  const todayClsAttr = hasNativeDark ? ' class="gh-adv-today"' : '';
  const futureClsAttr = hasNativeDark ? ' class="gh-adv-future"' : '';
  const mutedClsAttr = hasNativeDark ? ' class="gh-adv-muted"' : '';
  const titleClsAttr = hasNativeDark ? ' class="gh-adv-title"' : '';

  const sideOuterPad = isCompactInbox ? '0 2px' : '0 3px';
  const todayOuterPad = isCompactInbox ? '0 2px' : '0 4px';
  const sideBoxPad = isCompactInbox ? '5px 1px' : '7px 2px';
  const sideSnowPad = isCompactInbox ? '1px 1px 5px 1px' : '1px 2px 7px 2px';
  const sideSubSize = isCompactInbox ? '8px' : '9px';
  const sideSubTrack = isCompactInbox ? '0.2px' : '0.5px';
  const sideSubTop = isCompactInbox ? '1px' : '2px';
  const checkSize = isCompactInbox ? '9px' : '10px';
  const badgeMb = isCompactInbox ? '2px' : '3px';
  const futureLabelSize = isCompactInbox ? '7.5px' : '8.5px';
  const futureLabelTrack = isCompactInbox ? '0.2px' : '0.6px';
  const todayLabelSize = isCompactInbox ? '8px' : '9px';
  const todayLabelTrack = isCompactInbox ? '0.3px' : (isFestive ? '0.8px' : '1px');
  const todaySubSize = isCompactInbox ? '8.5px' : '10px';
  const todaySubTrack = isCompactInbox ? '0.4px' : '0.8px';
  const todaySpotlightPad = isCompactInbox ? '6px 3px' : '9px 4px';
  const todaySnowPad = isCompactInbox ? '2px 3px 7px 3px' : '3px 4px 10px 4px';
  const todayStdPad = isCompactInbox ? '7px 3px' : '10px 4px';
  const nowrapCss = isCompactInbox ? ' white-space: nowrap;' : '';

  const cellsHtml = days.map(item => {
    const sideNumSize = item.subText
      ? (isCompactInbox ? '13px' : '15px')
      : (isCompactInbox ? '11.5px' : '13px');
    const todayNumSize = item.subText
      ? (isCompactInbox ? '17px' : '21px')
      : (isCompactInbox ? '14.5px' : '17px');

    const subLinePast = item.subText
      ? `\n                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${sideSubSize}; line-height: 1.15; color: ${paletteTokens.pastSubHex}; font-weight: 700; text-transform: uppercase; letter-spacing: ${sideSubTrack}; margin-top: ${sideSubTop};${nowrapCss}">${item.subText}</div>`
      : '';
    const subLineToday = item.subText
      ? `\n                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${todaySubSize}; line-height: 1.15; color: ${paletteTokens.textAccentHex}; font-weight: 700; text-transform: uppercase; letter-spacing: ${todaySubTrack}; margin-top: ${sideSubTop};${nowrapCss}">${item.subText}</div>`
      : '';
    const subLineFuture = item.subText
      ? `\n                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${sideSubSize}; line-height: 1.15; color: ${paletteTokens.futureSubHex}; font-weight: 600; text-transform: uppercase; letter-spacing: ${sideSubTrack}; margin-top: ${sideSubTop};${nowrapCss}">${item.subText}</div>`
      : '';

    if (item.statusKind === 'past') {
      if (hasDateSnow) {
        return `          <td width="${sideWidthPct}%" valign="middle" style="width: ${sideWidthPct}%; padding: ${sideOuterPad}; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${pastClsAttr} align="center" bgcolor="${paletteTokens.pastBgHex}" style="padding: 0; ${pastBgCss} border: 1px solid ${pastBorderColor}; border-radius: 10px; overflow: hidden;">
${buildDateSnowCapHtml('past', 9)}
                  <div style="padding: ${sideSnowPad};">
                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${checkSize}; line-height: 1; color: ${paletteTokens.pastCheckHex}; font-weight: 700; margin-bottom: ${badgeMb};">&#10003;</div>
                    <div${mutedClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${sideNumSize}; line-height: 1.15; color: ${paletteTokens.pastNumHex}; font-weight: 700;${nowrapCss}">${item.mainText}</div>${subLinePast}
                  </div>
                </td>
              </tr>
            </table>
          </td>`;
      }

      return `          <td width="${sideWidthPct}%" valign="middle" style="width: ${sideWidthPct}%; padding: ${sideOuterPad}; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${pastClsAttr} align="center" bgcolor="${paletteTokens.pastBgHex}" style="padding: ${sideBoxPad}; ${pastBgCss} border: 1px solid ${pastBorderColor}; border-radius: 10px;">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${checkSize}; line-height: 1; color: ${paletteTokens.pastCheckHex}; font-weight: 700; margin-bottom: ${badgeMb};">&#10003;</div>
                  <div${mutedClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${sideNumSize}; line-height: 1.15; color: ${paletteTokens.pastNumHex}; font-weight: 700;${nowrapCss}">${item.mainText}</div>${subLinePast}
                </td>
              </tr>
            </table>
          </td>`;
    }

    if (item.statusKind === 'today') {
      if (isSpotlight) {
        return `          <td width="${todayWidthPct}%" valign="middle" style="width: ${todayWidthPct}%; padding: ${todayOuterPad}; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td align="center" bgcolor="${paletteTokens.accentHex}" background="${dayAuraUrl}" style="padding: ${pad}px; border-radius: 12px; background-color: ${paletteTokens.accentHex}; background-image: url('${dayAuraUrl}'); background-size: 100% 100%; background-position: center; background-repeat: no-repeat; box-shadow: 0 0 18px ${paletteTokens.glowShadowStrong};">
                  <div${todayClsAttr} style="${todayBgCss} border-radius: ${todayInnerRadius}px; padding: ${todaySpotlightPad};">
                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${todayLabelSize}; line-height: 1.1; color: ${paletteTokens.textAccentHex}; font-weight: 800; text-transform: uppercase; letter-spacing: ${todayLabelTrack}; margin-bottom: ${badgeMb};${nowrapCss}">${item.todayBadgeText}</div>
                    <div${titleClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${todayNumSize}; line-height: 1.1; color: ${paletteTokens.titleHex}; font-weight: 900;${nowrapCss}">${item.mainText}</div>${subLineToday}
                  </div>
                </td>
              </tr>
            </table>
          </td>`;
      }

      if (isFestive && hasDateSnow) {
        return `          <td width="${todayWidthPct}%" valign="middle" style="width: ${todayWidthPct}%; padding: ${todayOuterPad}; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${todayClsAttr} align="center" bgcolor="${paletteTokens.todayBgHex}" style="padding: 0; ${todayBgCss} border: 1.5px solid ${paletteTokens.accentHex}; border-radius: 12px; box-shadow: 0 0 16px ${paletteTokens.glowShadow}; overflow: hidden;">
${buildDateSnowCapHtml('today', 10)}
                  <div style="padding: ${todaySnowPad};">
                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${todayLabelSize}; line-height: 1.1; color: ${paletteTokens.textAccentHex}; font-weight: 800; text-transform: uppercase; letter-spacing: ${todayLabelTrack}; margin-bottom: ${badgeMb};${nowrapCss}">${item.todayBadgeText}</div>
                    <div${titleClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${todayNumSize}; line-height: 1.1; color: ${paletteTokens.titleHex}; font-weight: 900;${nowrapCss}">${item.mainText}</div>${subLineToday}
                  </div>
                </td>
              </tr>
            </table>
          </td>`;
      }

      return `          <td width="${todayWidthPct}%" valign="middle" style="width: ${todayWidthPct}%; padding: ${todayOuterPad}; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${todayClsAttr} align="center" bgcolor="${paletteTokens.todayBgHex}" style="padding: ${todayStdPad}; ${todayBgCss} border: ${isFestive ? '1.5px' : '2px'} solid ${paletteTokens.accentHex}; border-radius: 12px; box-shadow: 0 0 16px ${paletteTokens.glowShadow};">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${todayLabelSize}; line-height: 1.1; color: ${paletteTokens.textAccentHex}; font-weight: 800; text-transform: uppercase; letter-spacing: ${todayLabelTrack}; margin-bottom: ${badgeMb};${nowrapCss}">${item.todayBadgeText}</div>
                  <div${titleClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${todayNumSize}; line-height: 1.1; color: ${paletteTokens.titleHex}; font-weight: 900;${nowrapCss}">${item.mainText}</div>${subLineToday}
                </td>
              </tr>
            </table>
          </td>`;
    }

    if (hasDateSnow) {
      return `          <td width="${sideWidthPct}%" valign="middle" style="width: ${sideWidthPct}%; padding: ${sideOuterPad}; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${futureClsAttr} align="center" bgcolor="${paletteTokens.futureBgHex}" style="padding: 0; ${futureBgCss} border: 1px dashed ${futureBorderColor}; border-radius: 10px; overflow: hidden;">
${buildDateSnowCapHtml('future', 9)}
                  <div style="padding: ${sideSnowPad};">
                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${futureLabelSize}; line-height: 1.15; color: ${futureBadgeColor}; font-weight: 700; text-transform: uppercase; letter-spacing: ${futureLabelTrack}; margin-bottom: ${badgeMb};${nowrapCss}">${item.futureBadgeHtml}</div>
                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${sideNumSize}; line-height: 1.15; color: ${paletteTokens.futureNumHex}; font-weight: 600;${nowrapCss}">${item.mainText}</div>${subLineFuture}
                  </div>
                </td>
              </tr>
            </table>
          </td>`;
    }

    return `          <td width="${sideWidthPct}%" valign="middle" style="width: ${sideWidthPct}%; padding: ${sideOuterPad}; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${futureClsAttr} align="center" bgcolor="${paletteTokens.futureBgHex}" style="padding: ${sideBoxPad}; ${futureBgCss} border: 1px dashed ${futureBorderColor}; border-radius: 10px;">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${futureLabelSize}; line-height: 1.15; color: ${futureBadgeColor}; font-weight: 700; text-transform: uppercase; letter-spacing: ${futureLabelTrack}; margin-bottom: ${badgeMb};${nowrapCss}">${item.futureBadgeHtml}</div>
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${sideNumSize}; line-height: 1.15; color: ${paletteTokens.futureNumHex}; font-weight: 600;${nowrapCss}">${item.mainText}</div>${subLineFuture}
                </td>
              </tr>
            </table>
          </td>`;
  }).join('\n');

  return `      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: separate !important; border-spacing: 0;">
        <tr>
${cellsHtml}
        </tr>
      </table>`;
}

function buildOfferConditionsHtml(paletteTokens, bottomRadiusPx, lockSurface, hasNativeDark, isCompactInbox = false) {
  const rawTerms = [
    { label: stateAdvent.term1Label.trim(), value: stateAdvent.term1Value.trim() },
    { label: stateAdvent.term2Label.trim(), value: stateAdvent.term2Value.trim() },
    { label: stateAdvent.term3Label.trim(), value: stateAdvent.term3Value.trim() }
  ].filter(t => t.value.length > 0);

  const safeNote = escapeHtmlText(stateAdvent.termsNote.trim());

  if (rawTerms.length === 0 && !safeNote) {
    return '';
  }

  const mutedClsAttr = hasNativeDark ? ' class="gh-adv-muted"' : '';
  const termCellPad = isCompactInbox ? '8px 4px' : '12px 6px';
  const termLabelSize = isCompactInbox ? '9px' : '10px';
  const termLabelTrack = isCompactInbox ? '0.3px' : '0.6px';
  const termLabelMb = isCompactInbox ? '2px' : '4px';
  const termValSize = isCompactInbox ? '13px' : '15px';

  let gridHtml = '';
  if (rawTerms.length > 0) {
    const colPct = Math.floor(100 / rawTerms.length);
    const cols = rawTerms.map((t, idx) => {
      const hasRightBdr = idx < rawTerms.length - 1;
      const borderRight = hasRightBdr ? ` border-right: 1px solid ${paletteTokens.dividerHex};` : '';
      const bdrCls = (hasNativeDark && hasRightBdr) ? ' class="gh-adv-bdr"' : '';
      const safeLbl = escapeHtmlText(t.label || 'Term');
      const safeVal = escapeHtmlText(t.value);
      return `                <td${bdrCls} align="center" width="${colPct}%" style="width: ${colPct}%; padding: ${termCellPad};${borderRight}">
                  <div${mutedClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${termLabelSize}; line-height: 1.2; color: ${paletteTokens.mutedHex}; text-transform: uppercase; letter-spacing: ${termLabelTrack}; margin-bottom: ${termLabelMb};">${safeLbl}</div>
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${termValSize}; line-height: 1.2; color: ${paletteTokens.highlightHex}; font-weight: 800;">${safeVal}</div>
                </td>`;
    }).join('\n');

    gridHtml = `            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
${cols}
              </tr>
            </table>`;
  }

  const noteTopBorder = rawTerms.length > 0 ? ` border-top: 1px solid ${paletteTokens.dividerHex};` : '';
  const noteClsAttr = hasNativeDark
    ? (rawTerms.length > 0 ? ' class="gh-adv-muted gh-adv-bdr"' : ' class="gh-adv-muted"')
    : '';
  const notePad = isCompactInbox ? '7px 12px 9px 12px' : '9px 16px 12px 16px';
  const noteFontSize = isCompactInbox ? '10.5px' : '11.5px';
  const noteLineHeight = isCompactInbox ? '1.35' : '1.45';
  const noteRowHtml = safeNote
    ? `            <div${noteClsAttr} style="padding: ${notePad};${noteTopBorder} font-family:'Roboto',Arial,sans-serif; font-size: ${noteFontSize}; line-height: ${noteLineHeight}; color: ${paletteTokens.mutedHex}; text-align: center;">
              ${safeNote}
            </div>`
    : '';

  const subBgCss = surfaceBgStyle(paletteTokens.subBgHex, lockSurface);
  const subClsAttr = hasNativeDark ? ' class="gh-adv-sub"' : '';

  return `          <tr>
            <td${subClsAttr} align="center" bgcolor="${paletteTokens.subBgHex}" style="${subBgCss} padding: 0; border-radius: 0 0 ${bottomRadiusPx}px ${bottomRadiusPx}px;">
${gridHtml}${gridHtml && noteRowHtml ? '\n' : ''}${noteRowHtml}
            </td>
          </tr>`;
}

function buildAdventEmailHtml(forPreview = false) {
  const tokens = computeAdventColorTokens();
  const usePreviewDark = forPreview && stateAdvent.previewTheme === 'dark';
  const paletteTokens = usePreviewDark ? tokens.previewDark : tokens.base;
  const lockSurface = forPreview ? false : tokens.lockSurface;
  const isCompactInbox = stateAdvent.channelMode === 'inbox';
  const isInboxExport = !forPreview && isCompactInbox;
  const hasNativeDark = !forPreview && !isInboxExport && Boolean(tokens.nativeDark);

  const {
    accentHex,
    textAccentHex,
    bgHex,
    titleHex,
    highlightHex,
    dividerHex,
    mutedHex,
    subtitleHex
  } = paletteTokens;

  const bgCss = surfaceBgStyle(bgHex, lockSurface);
  const pillBgCss = surfaceBgStyle(paletteTokens.promoPillBg, lockSurface);
  const fBadgeBgCss = surfaceBgStyle(paletteTokens.festiveBadgeBg, lockSurface);
  const divBgCss = surfaceBgStyle(dividerHex, lockSurface);
  const fRuleBgCss = surfaceBgStyle(paletteTokens.festiveRuleColor, lockSurface);

  const surfClassValue = hasNativeDark
    ? (tokens.nativeDark.cardClass ? `gh-adv-surf ${tokens.nativeDark.cardClass}` : 'gh-adv-surf')
    : '';
  const surfClsAttr = surfClassValue ? ` class="${surfClassValue}"` : '';
  const fBadgeClsAttr = hasNativeDark ? ' class="gh-adv-fbadge"' : '';
  const copyClsAttr = hasNativeDark ? ' class="gh-adv-copy"' : '';
  const pillClsAttr = hasNativeDark ? ' class="gh-adv-pill"' : '';
  const mutedClsAttr = hasNativeDark ? ' class="gh-adv-muted"' : '';
  const divClsAttr = hasNativeDark ? ' class="gh-adv-div"' : '';
  const fRuleClsAttr = hasNativeDark ? ' class="gh-adv-frule"' : '';
  const titleClsAttr = hasNativeDark ? ' class="gh-adv-title"' : '';

  const bottomPad = Math.max(0, parseInt(stateAdvent.bottomPadding, 10) || 0);
  const effectiveWrap = (forPreview || isInboxExport) ? 'table' : stateAdvent.wrapMode;

  const isSpotlight = stateAdvent.subtype === 'spotlight';
  const isShowcase = stateAdvent.subtype === 'showcase';
  const isFestive = stateAdvent.subtype === 'festive';
  const festiveMeta = isFestive ? getFestiveGarlandMeta(stateAdvent.festiveDecor) : null;
  const festiveMark = stateAdvent.festiveSnow === 'on' ? '&#10053;' : '&#10022;';

  const timelineHtml = buildTimelineStripHtml(forPreview, paletteTokens, lockSurface, hasNativeDark, isCompactInbox);

  const safeBadge = escapeHtmlText(stateAdvent.offerBadge.trim());
  const safeTitle = escapeHtmlText(stateAdvent.offerTitle.trim() || 'DAILY MYSTERY GIFT');
  const safeSubtitle = escapeHtmlText(stateAdvent.offerSubtitle.trim());
  const safePromo = escapeHtmlText(stateAdvent.promoCode.trim());

  const pad = stateAdvent.thickness;
  const innerRadius = isShowcase ? Math.max(10, 16 - pad) : 15;

  let badgeBlockHtml = '';
  if (isFestive) {
    const festiveIconUrl = forPreview
      ? (stateAdvent.assets.festiveIcon ? stateAdvent.assets.festiveIcon.dataUrl : '')
      : (stateAdvent.cdnUrls.festiveIcon.trim() || 'URL_GIF_ADVENT_FESTIVE_ICON_48X48');
    const festiveIconAlt = getFestiveIconAlt(stateAdvent.festiveIcon);
    const fIconPx = isCompactInbox ? 16 : 20;
    const fBadgeMb = isCompactInbox ? '6px' : '8px';
    const fIconPad = isCompactInbox ? '3px 5px 3px 8px' : '4px 6px 4px 10px';
    const fTextPad = isCompactInbox ? '3px 10px 3px 0' : '4px 12px 4px 0';
    const fTextSize = isCompactInbox ? '9.5px' : '10.5px';
    const fTextTrack = isCompactInbox ? '1px' : '1.5px';

    if (safeBadge) {
      badgeBlockHtml = `              <table${fBadgeClsAttr} role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="${paletteTokens.festiveBadgeBg}" style="margin: 0 auto ${fBadgeMb} auto; border-collapse: separate !important; border-spacing: 0; ${fBadgeBgCss} border: 1px solid ${paletteTokens.festiveBadgeBorder}; border-radius: 999px;">
                <tr>
                  <td valign="middle" style="padding: ${fIconPad}; font-size: 0; line-height: 0;">
                    <img src="${festiveIconUrl}" width="${fIconPx}" height="${fIconPx}" alt="${festiveIconAlt}" style="display: block; width: ${fIconPx}px; min-width: ${fIconPx}px; max-width: ${fIconPx}px; height: ${fIconPx}px; border: 0;" />
                  </td>
                  <td valign="middle" style="padding: ${fTextPad}; font-family:'Roboto',Arial,sans-serif; font-size: ${fTextSize}; line-height: 1.2; color: ${highlightHex}; font-weight: 800; text-transform: uppercase; letter-spacing: ${fTextTrack};">
                    ${safeBadge}
                  </td>
                </tr>
              </table>\n`;
    } else {
      badgeBlockHtml = `              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto ${isCompactInbox ? '4px' : '6px'} auto; border-collapse: separate !important; border-spacing: 0;">
                <tr>
                  <td align="center" valign="middle" style="font-size: 0; line-height: 0;">
                    <img src="${festiveIconUrl}" width="${fIconPx}" height="${fIconPx}" alt="${festiveIconAlt}" style="display: block; width: ${fIconPx}px; min-width: ${fIconPx}px; max-width: ${fIconPx}px; height: ${fIconPx}px; border: 0;" />
                  </td>
                </tr>
              </table>\n`;
    }
  } else if (safeBadge) {
    const stdBadgeSize = isCompactInbox ? '9.5px' : '11px';
    const stdBadgeTrack = isCompactInbox ? '1.1px' : '1.6px';
    const stdBadgeMb = isCompactInbox ? '4px' : '6px';

    if (isShowcase) {
      const spkUrl = forPreview
        ? (stateAdvent.assets.sparkle ? stateAdvent.assets.sparkle.dataUrl : '')
        : (stateAdvent.cdnUrls.sparkle.trim() || 'URL_GIF_ADVENT_SPARKLE_48X48');
      const spkPx = isCompactInbox ? 15 : 18;

      badgeBlockHtml = `              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto ${stdBadgeMb} auto; border-collapse: separate !important; border-spacing: 0;">
                <tr>
                  <td valign="middle" style="padding-right: 5px; font-size: 0; line-height: 0;">
                    <img src="${spkUrl}" width="${spkPx}" height="${spkPx}" alt="✨" style="display: block; width: ${spkPx}px; min-width: ${spkPx}px; max-width: ${spkPx}px; height: ${spkPx}px; border: 0;" />
                  </td>
                  <td valign="middle" style="font-family:'Roboto',Arial,sans-serif; font-size: ${stdBadgeSize}; line-height: 1.2; color: ${highlightHex}; font-weight: 800; text-transform: uppercase; letter-spacing: ${stdBadgeTrack};">
                    ${safeBadge}
                  </td>
                </tr>
              </table>\n`;
    } else {
      badgeBlockHtml = `              <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${stdBadgeSize}; line-height: 1.2; color: ${highlightHex}; font-weight: 800; text-transform: uppercase; letter-spacing: ${stdBadgeTrack}; margin-bottom: ${stdBadgeMb};">${safeBadge}</div>\n`;
    }
  }

  const subFontSize = isCompactInbox ? '12px' : '13.5px';
  const subLineHeight = isCompactInbox ? '1.38' : '1.45';
  const subMarginTop = isCompactInbox ? '4px' : '6px';
  const subtitleBlockHtml = safeSubtitle
    ? `\n              <div${copyClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${subFontSize}; line-height: ${subLineHeight}; color: ${subtitleHex}; margin-top: ${subMarginTop};">${safeSubtitle}</div>`
    : '';

  const promoPrefixHtml = isFestive
    ? `<span style="color: ${paletteTokens.frostAccentHex}; margin-right: 4px;">${festiveMark}</span>`
    : '';

  const pillMarginTop = isCompactInbox ? '9px' : '12px';
  const pillLblPad = isCompactInbox ? '4px 6px 4px 10px' : '6px 8px 6px 14px';
  const pillLblSize = isCompactInbox ? '9px' : '10px';
  const pillLblTrack = isCompactInbox ? '0.6px' : '0.8px';
  const pillCodePad = isCompactInbox ? '4px 11px 4px 0' : '6px 14px 6px 0';
  const pillCodeSize = isCompactInbox ? '14px' : '17px';
  const pillCodeTrack = isCompactInbox ? '1px' : '1.4px';

  const promoBlockHtml = safePromo
    ? `\n              <table${pillClsAttr} role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="${paletteTokens.promoPillBg}" style="margin: ${pillMarginTop} auto 0 auto; border-collapse: separate !important; border-spacing: 0; ${pillBgCss} border: 1px dashed ${paletteTokens.promoPillBorder}; border-radius: 8px;">
                <tr>
                  <td${mutedClsAttr} valign="middle" style="padding: ${pillLblPad}; font-family:'Roboto',Arial,sans-serif; font-size: ${pillLblSize}; line-height: 1.1; color: ${mutedHex}; text-transform: uppercase; letter-spacing: ${pillLblTrack};">
                    ${promoPrefixHtml}Code:
                  </td>
                  <td valign="middle" style="padding: ${pillCodePad}; font-family:'Roboto',Arial,sans-serif; font-size: ${pillCodeSize}; line-height: 1.1; color: ${highlightHex}; font-weight: 800; letter-spacing: ${pillCodeTrack};">
                    ${safePromo}
                  </td>
                </tr>
              </table>`
    : '';

  const conditionsRowHtml = buildOfferConditionsHtml(paletteTokens, innerRadius, lockSurface, hasNativeDark, isCompactInbox);

  let dividerBetweenOfferAndTerms = '';
  if (isSpotlight) {
    const divUrl = forPreview
      ? (stateAdvent.assets.divider ? stateAdvent.assets.divider.dataUrl : '')
      : (stateAdvent.cdnUrls.divider.trim() || 'URL_GIF_ADVENT_DIVIDER_480X2');
    const divBottomRadius = conditionsRowHtml ? '' : ` border-radius: 0 0 ${innerRadius}px ${innerRadius}px; overflow: hidden;`;
    dividerBetweenOfferAndTerms = `          <tr>
            <td${divClsAttr} bgcolor="${dividerHex}" height="2" style="height: 2px; font-size: 0; line-height: 0; ${divBgCss}${divBottomRadius}">
              <img src="${divUrl}" width="480" height="2" alt="" style="display: block; width: 100%; max-width: 480px; height: 2px; border: 0;" />
            </td>
          </tr>`;
  } else if (isFestive && conditionsRowHtml) {
    dividerBetweenOfferAndTerms = `          <tr>
            <td align="center" style="padding: 0 ${isCompactInbox ? '12px' : '18px'} 2px ${isCompactInbox ? '12px' : '18px'};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
                <tr>
                  <td width="46%" valign="middle" style="font-size: 0; line-height: 0;">
                    <div${fRuleClsAttr} style="height: 1px; ${fRuleBgCss} font-size: 0; line-height: 0;">&nbsp;</div>
                  </td>
                  <td width="8%" align="center" valign="middle" style="padding: 0 6px; font-family:'Roboto',Arial,sans-serif; font-size: ${isCompactInbox ? '9px' : '10px'}; line-height: 1; color: ${paletteTokens.frostAccentHex};">
                    ${festiveMark}
                  </td>
                  <td width="46%" valign="middle" style="font-size: 0; line-height: 0;">
                    <div${fRuleClsAttr} style="height: 1px; ${fRuleBgCss} font-size: 0; line-height: 0;">&nbsp;</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
  } else if (conditionsRowHtml) {
    dividerBetweenOfferAndTerms = `          <tr>
            <td${divClsAttr} height="1" bgcolor="${dividerHex}" style="height: 1px; font-size: 0; line-height: 0; ${divBgCss}">&nbsp;</td>
          </tr>`;
  }

  let festiveTopGarlandRowHtml = '';
  if (isFestive && festiveMeta) {
    const garlandCssH = festiveMeta.cssHeight;
    const garlandUrl = forPreview
      ? (stateAdvent.assets.festiveGarland ? stateAdvent.assets.festiveGarland.dataUrl : '')
      : (stateAdvent.cdnUrls.festiveGarland.trim() || festiveMeta.placeholder);

    festiveTopGarlandRowHtml = `          <tr>
            <td align="center" height="${garlandCssH}" style="height: ${garlandCssH}px; padding: 0; font-size: 0; line-height: 0; border-radius: ${innerRadius}px ${innerRadius}px 0 0;">
              <div style="width: 100%; height: ${garlandCssH}px; line-height: ${garlandCssH}px; font-size: 1px; background-image: url('${garlandUrl}'); background-repeat: repeat-x; background-position: center top; background-size: 160px ${garlandCssH}px; border-radius: ${innerRadius}px ${innerRadius}px 0 0; overflow: hidden;">&nbsp;</div>
            </td>
          </tr>\n`;
  }

  const mainCellPad = (isFestive && festiveMeta)
    ? (isCompactInbox
        ? `${Math.max(1, festiveMeta.mainTopPad - 1)}px 12px 11px 12px`
        : `${festiveMeta.mainTopPad}px 16px 15px 16px`)
    : (isCompactInbox ? '13px 12px 12px 12px' : '18px 16px 16px 16px');
  const hasBottomSection = Boolean(conditionsRowHtml || isSpotlight);
  const mainCellRadiusStyle = isFestive
    ? (hasBottomSection ? '' : ` border-radius: 0 0 ${innerRadius}px ${innerRadius}px;`)
    : (hasBottomSection
        ? ` border-radius: ${innerRadius}px ${innerRadius}px 0 0;`
        : ` border-radius: ${innerRadius}px;`);
  const titleFontSize = isCompactInbox ? '17.5px' : '22px';
  const titleLineHeight = isCompactInbox ? '1.2' : '1.25';
  const titleTrack = isCompactInbox ? '0.2px' : '0.3px';

  const hasFestiveBgFx = isFestive && stateAdvent.festiveBgFx !== 'none';
  const festiveBgMeta = hasFestiveBgFx ? getFestiveBgMeta(stateAdvent.festiveBgFx) : null;
  const festiveBgUrl = hasFestiveBgFx
    ? (forPreview
        ? (stateAdvent.assets.festiveBg ? stateAdvent.assets.festiveBg.dataUrl : '')
        : (stateAdvent.cdnUrls.festiveBg.trim() || festiveBgMeta.placeholder))
    : '';

  // hard-light сохраняет оригинальный цвет частиц на светлом инвертированном фоне (Gmail Dark Mode) и не перезаписывает градиентный лок RollXO/Jet4bet
  const offerTableSurfaceCss = hasFestiveBgFx
    ? (lockSurface
        ? `background-color: ${bgHex}; background-image: url('${festiveBgUrl}'), linear-gradient(${bgHex}, ${bgHex}); background-repeat: ${festiveBgMeta.cssRepeat}, repeat; background-position: ${festiveBgMeta.cssPos}, center; background-size: ${festiveBgMeta.cssSize}, auto; background-blend-mode: hard-light, normal;`
        : `${bgCss} background-image: url('${festiveBgUrl}'); background-repeat: ${festiveBgMeta.cssRepeat}; background-position: ${festiveBgMeta.cssPos}; background-size: ${festiveBgMeta.cssSize}; background-blend-mode: hard-light;`)
    : bgCss;

  const offerInnerTable = `        <table${surfClsAttr} role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bgHex}" style="width: 100%; border-collapse: separate !important; border-spacing: 0; ${offerTableSurfaceCss}">
${festiveTopGarlandRowHtml}          <tr>
            <td align="center" style="padding: ${mainCellPad};${mainCellRadiusStyle}">
${badgeBlockHtml}              <div${titleClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${titleFontSize}; line-height: ${titleLineHeight}; color: ${titleHex}; font-weight: 900; letter-spacing: ${titleTrack};">${safeTitle}</div>${subtitleBlockHtml}${promoBlockHtml}
            </td>
          </tr>
${dividerBetweenOfferAndTerms}${conditionsRowHtml ? '\n' + conditionsRowHtml : ''}
        </table>`;

  let offerCardOuterTd = '';
  if (isSpotlight || isFestive) {
    const outerBorderColor = isFestive ? paletteTokens.festiveCardBorder : paletteTokens.cardStaticBorder;
    offerCardOuterTd = `    <td${surfClsAttr} bgcolor="${bgHex}" style="padding: 0; ${bgCss} border: 1px solid ${outerBorderColor}; border-radius: 16px; box-shadow: 0 0 24px ${paletteTokens.glowShadow}; overflow: hidden;">
      <div style="border-radius: 15px; overflow: hidden;">
${offerInnerTable}
      </div>
    </td>`;
  } else {
    const cardBorderUrl = forPreview
      ? (stateAdvent.assets.cardBorder ? stateAdvent.assets.cardBorder.dataUrl : '')
      : (stateAdvent.cdnUrls.cardBorder.trim() || 'URL_GIF_ADVENT_CARD_200X200');

    offerCardOuterTd = `    <td bgcolor="${accentHex}" background="${cardBorderUrl}" style="padding: ${pad}px; border-radius: 16px; background-color: ${accentHex}; background-image: url('${cardBorderUrl}'); background-size: 100% 100%; background-position: center; background-repeat: no-repeat; box-shadow: 0 0 24px ${paletteTokens.glowShadow};">
      <div${surfClsAttr} style="${bgCss} border-radius: ${innerRadius}px; overflow: hidden;">
${offerInnerTable}
      </div>
    </td>`;
  }

  const connBarH = isCompactInbox ? 6 : 10;
  const connectorRowHtml = isFestive
    ? `  <tr>
    <td align="center" style="padding: ${isCompactInbox ? '1px 0 2px 0' : '2px 0 3px 0'}; font-family:'Roboto',Arial,sans-serif; font-size: ${isCompactInbox ? '9px' : '10px'}; line-height: ${isCompactInbox ? '10px' : '12px'}; color: ${textAccentHex}; letter-spacing: 3px;">
      <span style="color: ${paletteTokens.frostAccentHex}; font-size: 8px;">&#8226;</span>${festiveMark}<span style="color: ${paletteTokens.frostAccentHex}; font-size: 8px;">&#8226;</span>
    </td>
  </tr>`
    : `  <tr>
    <td align="center" style="padding: 0; font-size: 0; line-height: 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto; border-collapse: separate !important; border-spacing: 0;">
        <tr>
          <td width="2" height="${connBarH}" bgcolor="${accentHex}" style="width: 2px; height: ${connBarH}px; ${surfaceBgStyle(accentHex, lockSurface)} font-size: 0; line-height: 0;">&nbsp;</td>
        </tr>
      </table>
    </td>
  </tr>`;

  const transparentSpacerRow = (effectiveWrap === 'table' && bottomPad > 0)
    ? `\n  <tr>\n    <td height="${bottomPad}" style="font-size: 0; line-height: 0; height: ${bottomPad}px;">&nbsp;</td>\n  </tr>`
    : '';

  const core480Table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 480px; margin: 0 auto; border-collapse: separate !important; border-spacing: 0;">
  <!-- ВЕРХНЯЯ ЛЕНТА ДНЕЙ (${stateAdvent.daysWindow} ДН.) -->
  <tr>
    <td align="center" style="padding: 0;">
${timelineHtml}
    </td>
  </tr>
  <!-- СВЯЗУЮЩИЙ ИНДИКАТОР АКТИВНОГО ДНЯ -->
${connectorRowHtml}
  <!-- КАРТОЧКА СЕГОДНЯШНЕГО ОФФЕРА И УСЛОВИЙ -->
  <tr>
${offerCardOuterTd}
  </tr>${transparentSpacerRow}
</table>`;

  if (forPreview) return core480Table;
  if (isInboxExport) return formatHtmlForInbox(core480Table);

  const subtypeLabel = isSpotlight
    ? 'СИЯНИЕ ДАТЫ'
    : (isFestive ? 'FESTIVE' : 'ВИТРИНА ОФФЕРА');
  const wrapComment = effectiveWrap === 'trtd'
    ? `<!-- АДВЕНТ-КАЛЕНДАРЬ: ${subtypeLabel} (С <tr><td>) -->`
    : `<!-- АДВЕНТ-КАЛЕНДАРЬ: ${subtypeLabel} (БЕЗ <tr><td>) -->`;

  const nativeDarkStyleBlock = buildAdventNativeDarkStyle(tokens.nativeDark);
  const innerPayload = nativeDarkStyleBlock
    ? `${nativeDarkStyleBlock}\n${core480Table}`
    : core480Table;

  if (effectiveWrap === 'trtd') {
    return `${wrapComment}
<tr>
  <td align="center" style="padding: 0 5% ${bottomPad}px 5%;">
${indentBlock(innerPayload, 4)}
  </td>
</tr>`;
  }

  return `${wrapComment}\n${innerPayload}`;
}

/* =========================================================================
   6. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (<100 КБ КОНТРОЛЬ) И HTML-КОДА
   ========================================================================= */

function rebuildAdventGifsAndRender() {
  setRenderStatus('Генерация...');
  try {
    clearManagedBlobs('advent');
    const resolved = getResolvedAdventTheme();
    stateAdvent.cardBgColor = resolved.cardBgColor;

    const colors = {
      accentRgb: hexToRgb(stateAdvent.accentColor),
      shimmerRgb: hexToRgb(stateAdvent.shimmerColor),
      borderDarkRgb: hexToRgb(stateAdvent.borderDarkColor),
      cardBgRgb: hexToRgb(stateAdvent.cardBgColor),
      dividerRgb: hexToRgb(resolved.dividerColor || '#383852'),
      highlightRgb: hexToRgb(stateAdvent.highlightColor)
    };
    const profile = getSpeedProfile(stateAdvent.speedKey);
    const anim = {
      frameCount: profile.frames,
      bgFrames: profile.bgFrames,
      bgDelayCs: ADVENT_FRAME_DELAY_CS,
      glowStyle: stateAdvent.glowStyle,
      festiveDecor: stateAdvent.festiveDecor,
      festiveIcon: stateAdvent.festiveIcon,
      festiveBrightness: stateAdvent.festiveBrightness,
      festiveBgFx: stateAdvent.festiveBgFx,
      festiveBgIntensity: stateAdvent.festiveBgIntensity
    };

    if (stateAdvent.subtype === 'spotlight') {
      const auraBytes = generatePerimeterShimmerGif(140, 140, 24, 24, colors, anim);
      const divBytes = generateAdventDivider480x2Gif(colors, anim);
      stateAdvent.assets.dayAura = createManagedGifAsset(
        auraBytes,
        'advent-day-aura-140x140.gif',
        '140×140',
        'advent'
      );
      stateAdvent.assets.divider = createManagedGifAsset(
        divBytes,
        'advent-divider-480x2.gif',
        '480×2',
        'advent'
      );
      stateAdvent.assets.cardBorder = null;
      stateAdvent.assets.sparkle = null;
      stateAdvent.assets.festiveGarland = null;
      stateAdvent.assets.festiveIcon = null;
      stateAdvent.assets.festiveBg = null;
    } else if (stateAdvent.subtype === 'festive') {
      const garlandMeta = getFestiveGarlandMeta(stateAdvent.festiveDecor);
      const garlandBytes = generateAdventFestiveGarlandRetinaGif(colors, anim);
      const iconBytes = generateAdventFestiveIcon48Gif(colors, anim);
      stateAdvent.assets.festiveGarland = createManagedGifAsset(
        garlandBytes,
        garlandMeta.filename,
        garlandMeta.dimsLabel,
        'advent'
      );
      stateAdvent.assets.festiveIcon = createManagedGifAsset(
        iconBytes,
        `advent-festive-${stateAdvent.festiveIcon}-48x48.gif`,
        '48×48 → 20×20',
        'advent'
      );
      if (stateAdvent.festiveBgFx !== 'none') {
        const isSnowBg = stateAdvent.festiveBgFx === 'snow';
        const bgMeta = getFestiveBgMeta(stateAdvent.festiveBgFx);
        const dimLadder = isSnowBg ? FESTIVE_SNOW_DIM_LADDER : FESTIVE_BOKEH_DIM_LADDER;
        const bgAnim = {
          ...anim,
          bgFrames: isSnowBg ? Math.round(anim.bgFrames * 1.25) : anim.bgFrames
        };
        let chosenBgDims = dimLadder[0];
        let bgBytes = generateAdventFestiveBgGif(colors, bgAnim, chosenBgDims);

        for (let dIdx = 1; dIdx < dimLadder.length && bgBytes.byteLength > 96 * 1024; dIdx++) {
          chosenBgDims = dimLadder[dIdx];
          bgBytes = generateAdventFestiveBgGif(colors, bgAnim, chosenBgDims);
        }

        while (bgBytes.byteLength > 96 * 1024 && bgAnim.bgFrames > 36) {
          const ratio = Math.min(0.85, (90 * 1024) / bgBytes.byteLength);
          bgAnim.bgFrames = Math.max(36, Math.floor(bgAnim.bgFrames * ratio));
          bgAnim.bgDelayCs = 6;
          bgBytes = generateAdventFestiveBgGif(colors, bgAnim, chosenBgDims);
        }

        anim.bgDelayCs = bgAnim.bgDelayCs;

        const actualBgFps = Math.round(100 / anim.bgDelayCs);
        const bgDimsLabel = `${chosenBgDims.w}×${chosenBgDims.h} (${actualBgFps} FPS UI)`;
        stateAdvent.assets.festiveBg = createManagedGifAsset(
          bgBytes,
          bgMeta.filename,
          bgDimsLabel,
          'advent'
        );
      } else {
        stateAdvent.assets.festiveBg = null;
      }
      stateAdvent.assets.dayAura = null;
      stateAdvent.assets.divider = null;
      stateAdvent.assets.cardBorder = null;
      stateAdvent.assets.sparkle = null;
    } else {
      const borderBytes = generatePerimeterShimmerGif(200, 200, 14, 16, colors, anim);
      const spkBytes = generateAdventSparkle48Gif(colors, anim);
      stateAdvent.assets.cardBorder = createManagedGifAsset(
        borderBytes,
        'advent-card-200x200.gif',
        '200×200',
        'advent'
      );
      stateAdvent.assets.sparkle = createManagedGifAsset(
        spkBytes,
        'advent-sparkle-48x48.gif',
        '48×48 → 18×18',
        'advent'
      );
      stateAdvent.assets.dayAura = null;
      stateAdvent.assets.divider = null;
      stateAdvent.assets.festiveGarland = null;
      stateAdvent.assets.festiveIcon = null;
      stateAdvent.assets.festiveBg = null;
    }

    updateAdventUiViews(true);
    saveAdventState();
  } catch (err) {
    console.error('Ошибка генерации GIF адвент-календаря:', err);
  } finally {
    setRenderStatus('Готово');
  }
}

const debouncedRebuildAdventGifs = debounce(() => {
  rebuildAdventGifsAndRender();
}, 300);

function renderAdventAssetCards() {
  const dlArea = document.getElementById('advDownloadArea');
  const descEl = document.getElementById('advAssetDesc');
  if (!dlArea) return;

  if (stateAdvent.subtype === 'spotlight') {
    const aura = stateAdvent.assets.dayAura;
    const div = stateAdvent.assets.divider;
    if (!aura || !div) return;
    updateAssetSummary(descEl, [aura, div]);

    const auraBorderCls = aura.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
    const divBorderCls = div.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

    dlArea.innerHTML = `
      <div class="space-y-2.5">
        <div class="bg-[#090A0D] border ${auraBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-60 shrink-0">
            <div class="w-10 h-10 rounded-lg border border-[#242735] p-[2px] shrink-0" style="background-image: url('${aura.dataUrl}'); background-size: 100% 100%;">
              <div class="w-full h-full rounded-[6px] flex items-center justify-center text-[10px] font-bold text-white mono" style="background-color: ${escapeHtmlText(stateAdvent.cardBgColor)};">11</div>
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(aura.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(aura.dims)} • ${formatAssetSizeHtml(aura)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="dayAura" value="${escapeHtmlText(stateAdvent.cdnUrls.dayAura)}" placeholder="CDN URL рамки активной даты (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${aura.blobUrl}" download="${escapeHtmlText(aura.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>

        <div class="bg-[#090A0D] border ${divBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-60 shrink-0">
            <div class="w-10 h-10 rounded-lg checkerboard border border-[#242735] flex items-center justify-center px-1.5 shrink-0">
              <img src="${div.dataUrl}" alt="${escapeHtmlText(div.filename)}" class="w-full h-[2px]" />
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(div.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(div.dims)} • ${formatAssetSizeHtml(div)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="divider" value="${escapeHtmlText(stateAdvent.cdnUrls.divider)}" placeholder="CDN URL светового разделителя (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${div.blobUrl}" download="${escapeHtmlText(div.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>
      </div>`;
  } else if (stateAdvent.subtype === 'festive') {
    const garland = stateAdvent.assets.festiveGarland;
    const icon = stateAdvent.assets.festiveIcon;
    const bgAsset = stateAdvent.assets.festiveBg;
    if (!garland || !icon) return;
    updateAssetSummary(descEl, bgAsset ? [garland, icon, bgAsset] : [garland, icon]);

    const garlandMeta = getFestiveGarlandMeta(stateAdvent.festiveDecor);
    const thumbH = garlandMeta.thumbH;
    const thumbW = Math.round(160 * (thumbH / garlandMeta.cssHeight));
    const rawDimsLabel = garlandMeta.rawDims;
    const garlandBorderCls = garland.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
    const iconBorderCls = icon.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

    dlArea.innerHTML = `
      <div class="space-y-2.5">
        <div class="bg-[#090A0D] border ${garlandBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-64 shrink-0">
            <div class="w-11 h-11 rounded-lg checkerboard border border-[#242735] overflow-hidden flex flex-col justify-between shrink-0">
              <div class="w-full" style="height: ${thumbH}px; background-image: url('${garland.dataUrl}'); background-repeat: repeat-x; background-position: center top; background-size: ${thumbW}px ${thumbH}px;"></div>
              <div class="pb-1 text-center text-[9px] font-bold text-white/75 mono">GIFT</div>
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(garland.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(garland.dims)} • ${formatAssetSizeHtml(garland)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="festiveGarland" value="${escapeHtmlText(stateAdvent.cdnUrls.festiveGarland)}" placeholder="CDN URL прозрачной шапки ${rawDimsLabel} (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${garland.blobUrl}" download="${escapeHtmlText(garland.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>

        <div class="bg-[#090A0D] border ${iconBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-64 shrink-0">
            <div class="w-11 h-11 rounded-lg checkerboard border border-[#242735] flex items-center justify-center shrink-0">
              <img src="${icon.dataUrl}" alt="${escapeHtmlText(icon.filename)}" class="w-6 h-6 object-contain" />
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(icon.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(icon.dims)} • ${formatAssetSizeHtml(icon)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="festiveIcon" value="${escapeHtmlText(stateAdvent.cdnUrls.festiveIcon)}" placeholder="CDN URL праздничной 3D-иконки 48×48 (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${icon.blobUrl}" download="${escapeHtmlText(icon.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>
${bgAsset ? `        <div class="bg-[#090A0D] border ${bgAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]'} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-64 shrink-0">
            <div class="w-11 h-11 rounded-lg border border-[#242735] shrink-0 overflow-hidden" style="background-color: ${escapeHtmlText(stateAdvent.cardBgColor)}; background-image: url('${bgAsset.dataUrl}'); background-size: 100% 100%; background-repeat: no-repeat; background-position: center center; background-blend-mode: hard-light;"></div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(bgAsset.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(bgAsset.dims)} • ${formatAssetSizeHtml(bgAsset)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="festiveBg" value="${escapeHtmlText(stateAdvent.cdnUrls.festiveBg)}" placeholder="CDN URL фоновых частиц (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${bgAsset.blobUrl}" download="${escapeHtmlText(bgAsset.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>` : ''}
      </div>`;
  } else {
    const card = stateAdvent.assets.cardBorder;
    const spk = stateAdvent.assets.sparkle;
    if (!card || !spk) return;
    updateAssetSummary(descEl, [card, spk]);

    const cardBorderCls = card.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
    const spkBorderCls = spk.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

    dlArea.innerHTML = `
      <div class="space-y-2.5">
        <div class="bg-[#090A0D] border ${cardBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-60 shrink-0">
            <div class="w-10 h-10 rounded-lg border border-[#242735] p-[2px] shrink-0" style="background-image: url('${card.dataUrl}'); background-size: 100% 100%;">
              <div class="w-full h-full rounded-[6px]" style="background-color: ${escapeHtmlText(stateAdvent.cardBgColor)};"></div>
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(card.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(card.dims)} • ${formatAssetSizeHtml(card)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="cardBorder" value="${escapeHtmlText(stateAdvent.cdnUrls.cardBorder)}" placeholder="CDN URL рамки витрины оффера (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${card.blobUrl}" download="${escapeHtmlText(card.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>

        <div class="bg-[#090A0D] border ${spkBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-60 shrink-0">
            <div class="w-10 h-10 rounded-lg checkerboard border border-[#242735] flex items-center justify-center shrink-0">
              <img src="${spk.dataUrl}" alt="${escapeHtmlText(spk.filename)}" class="w-6 h-6 object-contain" />
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(spk.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(spk.dims)} • ${formatAssetSizeHtml(spk)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="sparkle" value="${escapeHtmlText(stateAdvent.cdnUrls.sparkle)}" placeholder="CDN URL звёздного кластера 48×48 (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${spk.blobUrl}" download="${escapeHtmlText(spk.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>
      </div>`;
  }

  dlArea.querySelectorAll('.adv-cdn-input').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const key = e.target.getAttribute('data-adv-cdn');
      if (key && key in stateAdvent.cdnUrls) {
        stateAdvent.cdnUrls[key] = sanitizeUrl(e.target.value);
        updateAdventCodeOutput();
        saveAdventState();
      }
    });
  });
}

function updateAdventCodeOutput() {
  const isInbox = stateAdvent.channelMode === 'inbox';
  const code = buildAdventEmailHtml(false);
  const codeEl = document.getElementById('advHtmlCodeOutput');
  if (codeEl) {
    codeEl.textContent = code;
    syncCodePreWrapping(codeEl, isInbox);
  }
  const wrapGroupEl = document.getElementById('advWrapGroup');
  if (wrapGroupEl) {
    wrapGroupEl.classList.toggle('hidden', isInbox);
    wrapGroupEl.classList.toggle('inline-grid', !isInbox);
  }
  syncCopyUrlWarning(code, document.getElementById('advUrlWarning'));
}

function updateAdventUiViews(rebuildAssetCards = false) {
  const titleEl = document.getElementById('adventPageTitle');
  if (titleEl) {
    titleEl.textContent = (SUBTYPE_TITLES.advent && SUBTYPE_TITLES.advent[stateAdvent.subtype]) || 'Сияние даты';
  }

  const winBadge = document.getElementById('advWindowBadge');
  if (winBadge) {
    winBadge.textContent = stateAdvent.daysWindow === 3 ? '3 дня' : '5 дней';
  }

  const durLabel = document.getElementById('advDurationLabel');
  if (durLabel) {
    const prof = getSpeedProfile(stateAdvent.speedKey);
    durLabel.textContent = stateAdvent.subtype === 'spotlight' ? prof.subCycleSec : prof.fullCycleSec;
  }

  const tokens = computeAdventColorTokens();
  const isDarkPreview = stateAdvent.previewTheme === 'dark';
  const isLightInv = isDarkPreview && tokens.previewDark.isLightInverted;
  const effectiveOuterBg = isDarkPreview
    ? tokens.previewDark.emailBg
    : stateAdvent.previewEmailBg;
  const displaySurfaceBg = isDarkPreview
    ? tokens.previewDark.bgHex
    : stateAdvent.cardBgColor;

  const cardBgPickerEl = document.getElementById('advCardBgPicker');
  const cardBgHexEl = document.getElementById('advCardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const outerBg = document.getElementById('advEmailOuterBg');
  if (outerBg) {
    outerBg.style.backgroundColor = effectiveOuterBg;
    syncPreviewOuterDemoText(outerBg, 'advPreviewSlot', isLightInv);
  }
  highlightBgGroup('.adv-testbg-btn', 'data-adv-testbg', effectiveOuterBg);

  const previewKicker = document.getElementById('advPreviewKicker');
  if (previewKicker) {
    previewKicker.style.color = isLightInv
      ? tokens.previewDark.textAccentHex
      : stateAdvent.accentColor;
  }

  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }

  const slot = document.getElementById('advPreviewSlot');
  const hasAssets = (stateAdvent.subtype === 'spotlight' && stateAdvent.assets.dayAura && stateAdvent.assets.divider)
    || (stateAdvent.subtype === 'showcase' && stateAdvent.assets.cardBorder && stateAdvent.assets.sparkle)
    || (stateAdvent.subtype === 'festive' && stateAdvent.assets.festiveGarland && stateAdvent.assets.festiveIcon && (stateAdvent.festiveBgFx === 'none' || stateAdvent.assets.festiveBg));

  if (slot && hasAssets) {
    slot.innerHTML = buildAdventEmailHtml(true);
  }

  if (rebuildAssetCards) {
    renderAdventAssetCards();
  }

  updateAdventCodeOutput();
  saveAdventState();
}

/* =========================================================================
   7. СИНХРОНИЗАЦИЯ КОНТРОЛОВ, ВЫПАДАЮЩЕГО МЕНЮ ПРЕСЕТОВ И СОБЫТИЙ
   ========================================================================= */

function applyAdventPresetSelection(selectedKey) {
  if (!ADVENT_PRESETS[selectedKey]) return;
  debouncedRebuildAdventGifs.cancel();

  stateAdvent.presetKey = selectedKey;
  if (PROJECT_PRESET_KEYS.includes(selectedKey)) {
    stateAdvent.baseProjectKey = selectedKey;
  }

  const resolved = getResolvedAdventTheme();
  stateAdvent.accentColor = resolved.accentColor;
  stateAdvent.shimmerColor = resolved.shimmerColor;
  stateAdvent.borderDarkColor = resolved.borderDarkColor;
  stateAdvent.cardBgColor = resolved.cardBgColor;
  stateAdvent.offerTitleColor = resolved.offerTitleColor;
  stateAdvent.highlightColor = resolved.highlightColor;
  stateAdvent.previewEmailBg = resolved.previewEmailBg;

  applyPresetCdnUrls(stateAdvent.cdnUrls, resolved.cdnUrls, ADVENT_PRESETS);

  syncAdventControlsFromState();
  rebuildAdventGifsAndRender();
}

function initAdventPresetDropdown() {
  if (presetDropdownInstance) return;
  presetDropdownInstance = mountPresetDropdown({
    containerId: 'advPresetMount',
    presetsMap: ADVENT_PRESETS,
    getState: () => {
      const resolved = getResolvedAdventTheme();
      const surfaceHex = stateAdvent.previewTheme === 'dark'
        ? (resolved.darkTheme.cardBgColor || resolved.cardBgColor)
        : resolved.cardBgColor;
      return {
        presetKey: stateAdvent.presetKey,
        baseProjectKey: stateAdvent.baseProjectKey,
        isCustom: isAdventPaletteCustom(resolved),
        accentHex: stateAdvent.accentColor,
        surfaceHex
      };
    },
    onSelect: (chosenKey) => {
      applyAdventPresetSelection(chosenKey);
    }
  });
}

function syncAdventControlsFromState() {
  const isFestive = stateAdvent.subtype === 'festive';
  const resolved = getResolvedAdventTheme();
  stateAdvent.cardBgColor = resolved.cardBgColor;

  const festiveControls = document.getElementById('advFestiveControls');
  if (festiveControls) {
    festiveControls.classList.toggle('hidden', !isFestive);
  }

  const brightWrap = document.getElementById('advFestiveBrightnessWrap');
  if (brightWrap) {
    brightWrap.classList.remove('hidden');
    const brightTitleLbl = brightWrap.querySelector('label[for="advBrightnessRange"]');
    if (brightTitleLbl) {
      brightTitleLbl.textContent = (stateAdvent.festiveDecor === 'lights' || stateAdvent.festiveDecor === 'bulbs')
        ? 'Яркость гирлянды'
        : 'Насыщенность сияния';
    }
  }

  const brightRange = document.getElementById('advBrightnessRange');
  const brightLabel = document.getElementById('advBrightnessLabel');
  if (brightRange) brightRange.value = stateAdvent.festiveBrightness;
  if (brightLabel) brightLabel.textContent = `${stateAdvent.festiveBrightness}%`;

  const bgIntWrap = document.getElementById('advFestiveBgIntensityWrap');
  if (bgIntWrap) {
    bgIntWrap.classList.toggle('opacity-40', stateAdvent.festiveBgFx === 'none');
    bgIntWrap.classList.toggle('pointer-events-none', stateAdvent.festiveBgFx === 'none');
  }
  const bgIntRange = document.getElementById('advBgIntensityRange');
  const bgIntLabel = document.getElementById('advBgIntensityLabel');
  if (bgIntRange) bgIntRange.value = stateAdvent.festiveBgIntensity;
  if (bgIntLabel) bgIntLabel.textContent = `${stateAdvent.festiveBgIntensity}%`;

  const glowCol = document.getElementById('advGlowStyleCol');
  if (glowCol) {
    glowCol.classList.toggle('hidden', isFestive);
  }

  const thkCol = document.getElementById('advThkCol');
  if (thkCol) {
    thkCol.classList.toggle('hidden', isFestive);
  }

  const speedCol = document.getElementById('advSpeedCol');
  if (speedCol) {
    speedCol.className = isFestive ? 'sm:col-span-6' : 'sm:col-span-4';
  }

  const padCol = document.getElementById('advPadCol');
  if (padCol) {
    padCol.className = isFestive ? 'sm:col-span-6' : 'sm:col-span-2';
  }

  const colorPairs = [
    ['advAccentPicker', 'advAccentHex', 'accentColor'],
    ['advShimmerPicker', 'advShimmerHex', 'shimmerColor'],
    ['advDarkPicker', 'advDarkHex', 'borderDarkColor'],
    ['advTitleColorPicker', 'advTitleColorHex', 'offerTitleColor'],
    ['advHighlightPicker', 'advHighlightHex', 'highlightColor']
  ];

  colorPairs.forEach(([pId, hId, key]) => {
    const pEl = document.getElementById(pId);
    const hEl = document.getElementById(hId);
    if (pEl) pEl.value = stateAdvent[key];
    if (hEl) hEl.value = stateAdvent[key];
  });

  const displaySurfaceBg = stateAdvent.previewTheme === 'dark'
    ? (resolved.darkTheme.cardBgColor || stateAdvent.cardBgColor)
    : stateAdvent.cardBgColor;
  const cardBgPickerEl = document.getElementById('advCardBgPicker');
  const cardBgHexEl = document.getElementById('advCardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const textInputs = [
    ['advDateInput', 'currentDateIso'],
    ['advTodayLabelInput', 'todayLabel'],
    ['advBadgeInput', 'offerBadge'],
    ['advTitleInput', 'offerTitle'],
    ['advSubtitleInput', 'offerSubtitle'],
    ['advPromoInput', 'promoCode'],
    ['advTerm1Label', 'term1Label'],
    ['advTerm1Val', 'term1Value'],
    ['advTerm2Label', 'term2Label'],
    ['advTerm2Val', 'term2Value'],
    ['advTerm3Label', 'term3Label'],
    ['advTerm3Val', 'term3Value'],
    ['advTermsNoteInput', 'termsNote']
  ];

  textInputs.forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) el.value = stateAdvent[key];
  });

  const padRange = document.getElementById('advBottomPadRange');
  const padNum = document.getElementById('advBottomPadNum');
  if (padRange) padRange.value = stateAdvent.bottomPadding;
  if (padNum) padNum.value = stateAdvent.bottomPadding;

  const thkLabel = document.getElementById('advThicknessLabel');
  if (thkLabel) thkLabel.textContent = `${stateAdvent.thickness}px`;

  const effectiveOuterBg = stateAdvent.previewTheme === 'dark'
    ? (resolved.darkTheme.emailBg || stateAdvent.previewEmailBg)
    : stateAdvent.previewEmailBg;
  const testBgCustom = document.getElementById('advTestBgCustom');
  if (testBgCustom) testBgCustom.value = effectiveOuterBg;

  syncSegmentedGroup('.adv-days-btn', 'data-adv-days', stateAdvent.daysWindow, 'adv-days-btn rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-fmt-btn', 'data-adv-fmt', stateAdvent.dateFormat, 'adv-fmt-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-dur-btn', 'data-adv-speed-key', stateAdvent.speedKey, 'adv-dur-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-style-btn', 'data-adv-style', stateAdvent.glowStyle, 'adv-style-btn rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-thk-btn', 'data-adv-thk', stateAdvent.thickness, 'adv-thk-btn rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-wrap-btn', 'data-adv-wrap', stateAdvent.wrapMode, 'adv-wrap-btn px-3 py-1.5 rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-channel-btn', 'data-adv-channel', stateAdvent.channelMode, 'adv-channel-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-festive-decor-btn', 'data-adv-decor', stateAdvent.festiveDecor, 'adv-festive-decor-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-festive-icon-btn', 'data-adv-icon', stateAdvent.festiveIcon, 'adv-festive-icon-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-festive-snow-btn', 'data-adv-snow', stateAdvent.festiveSnow, 'adv-festive-snow-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-festive-bgfx-btn', 'data-adv-bg-fx', stateAdvent.festiveBgFx, 'adv-festive-bgfx-btn rounded-[6px] text-[11px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-prevtheme-btn', 'data-adv-prevtheme', stateAdvent.previewTheme, 'adv-prevtheme-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');

  highlightBgGroup('.adv-testbg-btn', 'data-adv-testbg', effectiveOuterBg);
  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }
}

function bindAdventEvents() {
  if (listenersBound) return;
  listenersBound = true;

  const onGifColorChange = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateAdventUiViews(false);
    debouncedRebuildAdventGifs();
  };

  const onHtmlOnlyColorChange = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateAdventUiViews(false);
  };

  bindColorPair('advAccentPicker', 'advAccentHex', stateAdvent, 'accentColor', onGifColorChange);
  bindColorPair('advShimmerPicker', 'advShimmerHex', stateAdvent, 'shimmerColor', onGifColorChange);
  bindColorPair('advDarkPicker', 'advDarkHex', stateAdvent, 'borderDarkColor', onGifColorChange);
  bindColorPair('advHighlightPicker', 'advHighlightHex', stateAdvent, 'highlightColor', () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateAdventUiViews(false);
    if (stateAdvent.subtype === 'showcase' || stateAdvent.subtype === 'festive') {
      debouncedRebuildAdventGifs();
    }
  });
  bindColorPair('advTitleColorPicker', 'advTitleColorHex', stateAdvent, 'offerTitleColor', onHtmlOnlyColorChange);

  // 3 дня vs 5 дней
  document.querySelectorAll('.adv-days-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateAdvent.daysWindow = sanitizeEnum(parseInt(btn.getAttribute('data-adv-days'), 10), VALID_DAY_COUNTS, 5);
      syncAdventControlsFromState();
      updateAdventUiViews(false);
    });
  });

  // Дата и формат даты
  const dateInp = document.getElementById('advDateInput');
  if (dateInp) {
    dateInp.addEventListener('input', (e) => {
      stateAdvent.currentDateIso = sanitizeIsoDate(e.target.value, stateAdvent.currentDateIso);
      updateAdventUiViews(false);
    });
  }

  document.querySelectorAll('.adv-fmt-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextFmt = sanitizeEnum(btn.getAttribute('data-adv-fmt'), VALID_DATE_FORMATS, 'en');
      stateAdvent.dateFormat = nextFmt;

      const curLblUpper = stateAdvent.todayLabel.trim().toUpperCase();
      if (nextFmt === 'ru' && curLblUpper === 'TODAY') {
        stateAdvent.todayLabel = 'СЕГОДНЯ';
      } else if (nextFmt !== 'ru' && curLblUpper === 'СЕГОДНЯ') {
        stateAdvent.todayLabel = 'TODAY';
      }

      syncAdventControlsFromState();
      updateAdventUiViews(false);
    });
  });

  // Текстовые поля оффера и условий
  const bindTextField = (id, key, maxLen, forceUpper = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', (e) => {
      const cleaned = sanitizeStr(e.target.value, maxLen, '');
      stateAdvent[key] = forceUpper ? cleaned.toUpperCase() : cleaned;
      updateAdventUiViews(false);
    });
  };

  bindTextField('advTodayLabelInput', 'todayLabel', 14, false);
  bindTextField('advBadgeInput', 'offerBadge', 32, false);
  bindTextField('advTitleInput', 'offerTitle', 48, false);
  bindTextField('advSubtitleInput', 'offerSubtitle', 90, false);
  bindTextField('advPromoInput', 'promoCode', 24, true);
  bindTextField('advTerm1Label', 'term1Label', 24, false);
  bindTextField('advTerm1Val', 'term1Value', 24, false);
  bindTextField('advTerm2Label', 'term2Label', 24, false);
  bindTextField('advTerm2Val', 'term2Value', 24, false);
  bindTextField('advTerm3Label', 'term3Label', 24, false);
  bindTextField('advTerm3Val', 'term3Value', 24, false);
  bindTextField('advTermsNoteInput', 'termsNote', 140, false);

  // Festive: верхний декор, яркость/насыщенность всех 4 режимов, 3D-иконка, фоновые частицы и снег дат
  document.querySelectorAll('.adv-festive-decor-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildAdventGifs.cancel();
      stateAdvent.festiveDecor = sanitizeEnum(btn.getAttribute('data-adv-decor'), VALID_FESTIVE_DECORS, 'lights');
      syncAdventControlsFromState();
      rebuildAdventGifsAndRender();
    });
  });

  const brightRange = document.getElementById('advBrightnessRange');
  if (brightRange) {
    brightRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 40, 150, 100);
      stateAdvent.festiveBrightness = val;
      const brightLabel = document.getElementById('advBrightnessLabel');
      if (brightLabel) brightLabel.textContent = `${val}%`;
      saveAdventState();
      if (stateAdvent.subtype === 'festive') {
        debouncedRebuildAdventGifs();
      }
    });
  }

  document.querySelectorAll('.adv-festive-icon-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildAdventGifs.cancel();
      stateAdvent.festiveIcon = sanitizeEnum(btn.getAttribute('data-adv-icon'), VALID_FESTIVE_ICONS, 'snowflake');
      syncAdventControlsFromState();
      rebuildAdventGifsAndRender();
    });
  });

  document.querySelectorAll('.adv-festive-snow-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateAdvent.festiveSnow = sanitizeEnum(btn.getAttribute('data-adv-snow'), VALID_FESTIVE_SNOW, 'on');
      syncAdventControlsFromState();
      updateAdventUiViews(false);
    });
  });

  document.querySelectorAll('.adv-festive-bgfx-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildAdventGifs.cancel();
      stateAdvent.festiveBgFx = sanitizeEnum(btn.getAttribute('data-adv-bg-fx'), VALID_FESTIVE_BG_FX, 'snow');
      syncAdventControlsFromState();
      rebuildAdventGifsAndRender();
    });
  });

  const bgIntRange = document.getElementById('advBgIntensityRange');
  if (bgIntRange) {
    bgIntRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 40, 150, 100);
      stateAdvent.festiveBgIntensity = val;
      const lbl = document.getElementById('advBgIntensityLabel');
      if (lbl) lbl.textContent = `${val}%`;
      saveAdventState();
      if (stateAdvent.subtype === 'festive' && stateAdvent.festiveBgFx !== 'none') {
        debouncedRebuildAdventGifs();
      }
    });
  }

  // Скорость, стиль свечения, толщина, отступ снизу
  document.querySelectorAll('.adv-dur-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildAdventGifs.cancel();
      stateAdvent.speedKey = sanitizeEnum(btn.getAttribute('data-adv-speed-key'), VALID_SPEED_KEYS, 'calm');
      syncAdventControlsFromState();
      rebuildAdventGifsAndRender();
    });
  });

  document.querySelectorAll('.adv-style-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildAdventGifs.cancel();
      stateAdvent.glowStyle = sanitizeEnum(btn.getAttribute('data-adv-style'), VALID_GLOW_STYLES, 'conic');
      syncAdventControlsFromState();
      rebuildAdventGifsAndRender();
    });
  });

  document.querySelectorAll('.adv-thk-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateAdvent.thickness = sanitizeEnum(parseInt(btn.getAttribute('data-adv-thk'), 10), VALID_THICKNESS, 2);
      syncAdventControlsFromState();
      updateAdventUiViews(false);
    });
  });

  const padRange = document.getElementById('advBottomPadRange');
  const padNum = document.getElementById('advBottomPadNum');
  if (padRange && padNum) {
    padRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateAdvent.bottomPadding = val;
      padNum.value = val;
      updateAdventUiViews(false);
    });
    padNum.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateAdvent.bottomPadding = val;
      padRange.value = val;
      updateAdventUiViews(false);
    });
  }

  // Переключатель превью Обычная / Dark и тестовый фон
  document.querySelectorAll('.adv-prevtheme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateAdvent.previewTheme = sanitizeEnum(
        btn.getAttribute('data-adv-prevtheme'),
        VALID_PREVIEW_THEMES,
        'base'
      );
      syncAdventControlsFromState();
      updateAdventUiViews(false);
    });
  });

  document.querySelectorAll('.adv-testbg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateAdvent.previewTheme = 'base';
      stateAdvent.previewEmailBg = sanitizeHex(btn.getAttribute('data-adv-testbg'), '#1B1B33');
      syncAdventControlsFromState();
      updateAdventUiViews(false);
    });
  });

  const testBgCustom = document.getElementById('advTestBgCustom');
  if (testBgCustom) {
    testBgCustom.addEventListener('input', (e) => {
      stateAdvent.previewTheme = 'base';
      stateAdvent.previewEmailBg = sanitizeHex(e.target.value, '#1B1B33');
      syncAdventControlsFromState();
      updateAdventUiViews(false);
    });
  }

  // Канал Email / Inbox (с компактным рендером превью и JSON-экспортом), обёртка HTML и копирование
  document.querySelectorAll('.adv-wrap-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateAdvent.wrapMode = sanitizeEnum(btn.getAttribute('data-adv-wrap'), VALID_WRAPS, 'trtd');
      syncAdventControlsFromState();
      updateAdventCodeOutput();
      saveAdventState();
    });
  });

  document.querySelectorAll('.adv-channel-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateAdvent.channelMode = sanitizeEnum(btn.getAttribute('data-adv-channel'), VALID_CHANNELS, 'email');
      syncAdventControlsFromState();
      updateAdventUiViews(false);
    });
  });

  const copyBtn = document.getElementById('advCopyHtmlBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyTextToClipboard(
        buildAdventEmailHtml(false),
        document.getElementById('advCopyBtnText')
      );
    });
  }
}

/* =========================================================================
   8. ПУБЛИЧНЫЙ КОНТРАКТ МОДУЛЯ ВКЛАДКИ (adventTab)
   ========================================================================= */

export const adventTab = {
  id: 'advent',
  workspaceId: 'workspaceAdvent',

  getActiveSubtype() {
    return stateAdvent.subtype;
  },

  init() {
    loadAdventState();
    initAdventPresetDropdown();
    syncAdventControlsFromState();
    bindAdventEvents();
    rebuildAdventGifsAndRender();
  },

  activate(sub) {
    debouncedRebuildAdventGifs.cancel();
    const nextSub = sanitizeEnum(sub, VALID_SUBTYPES, 'spotlight');
    const missingAssets = (nextSub === 'spotlight' && (!stateAdvent.assets.dayAura || !stateAdvent.assets.divider))
      || (nextSub === 'showcase' && (!stateAdvent.assets.cardBorder || !stateAdvent.assets.sparkle))
      || (nextSub === 'festive' && (!stateAdvent.assets.festiveGarland || !stateAdvent.assets.festiveIcon || (stateAdvent.festiveBgFx !== 'none' && !stateAdvent.assets.festiveBg)));
    const changed = stateAdvent.subtype !== nextSub || missingAssets;

    stateAdvent.subtype = nextSub;
    syncAdventControlsFromState();

    if (changed) {
      rebuildAdventGifsAndRender();
    } else {
      updateAdventUiViews(true);
    }
    saveAdventState();
  }
};
