/**
 * tab-advent.js — Модуль «Адвент-календарь» (Email Studio)
 * Анимированный email-блок ежедневных акций (Customer.io / Gmail Dark Mode / Apple Mail):
 *   - Верхняя лента дат: 5 дней (-2, -1, Сегодня, +1, +2) или 3 дня (Вчера, Сегодня, Завтра)
 *     с чётким визуальным разделением прошедших (✓), активного сегодняшнего и будущих закрытых дней
 *   - Карточка сегодняшнего оффера (бейдж, заголовок, подзаголовок, опциональный промокод)
 *     + структурированный блок условий оффера (до 3 ключевых параметров + текстовая сноска правил)
 * Подтипы (20 FPS, delayCs = 5, все GIF < 100 КБ):
 *   1. spotlight — «Сияние даты» (advent-day-aura-140x140.gif на активной дате + прозрачный advent-divider-480x2.gif)
 *   2. showcase  — «Витрина оффера» (advent-card-200x200.gif вокруг карточки + advent-sparkle-36x36.gif у бейджа)
 *   3. festive   — «Festive» (прозрачная праздничная шапка 480×18 без сжатия на мобильных и без голубой линии
 *                  + праздничная иконка 36×36 у бейджа + зимние акценты ленты дат без падающего снега)
 * Dark Mode & Кросс-клиентская защита:
 *   - border-collapse: separate !important; на всех таблицах со скруглениями (защита от глобального CSS в Retrobet).
 *   - Умная поверхность по пресету: при lockDarkSurface = true (RollXO, Jet4bet) удерживает тёмный фон через
 *     linear-gradient(#hex, #hex); при lockDarkSurface = false (остальные 15 проектов) — сплошные проектные HEX
 *     без градиентного лока для синхронной адаптации с родительским письмом в Gmail.
 * Экспорт: adventTab (контракт вкладки для index.html)
 */

import {
  PureGifEncoder,
  hexToRgb,
  rgbToHex,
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
const VALID_FESTIVE_DECORS = ['lights', 'frost', 'cane'];
const VALID_FESTIVE_ICONS = ['snowflake', 'gift', 'tree', 'bauble'];
const VALID_FESTIVE_SNOW = ['on', 'minimal'];
const VALID_PREVIEW_THEMES = ['base', 'dark'];
const REMOVED_LEGACY_BG_HEXES = new Set(['#19162B', '#132226', '#1F1724']);

const SPEED_PROFILES = {
  calm: { frames: 54, fullCycleSec: '5.4с', subCycleSec: '2.7с', label: 'Спокойно' },
  mid:  { frames: 40, fullCycleSec: '4.0с', subCycleSec: '2.0с', label: 'Умеренно' },
  fast: { frames: 28, fullCycleSec: '2.8с', subCycleSec: '1.4с', label: 'Динамично' }
};

const MONTHS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTHS_RU = ['ЯНВ', 'ФЕВ', 'МАР', 'АПР', 'МАЙ', 'ИЮН', 'ИЮЛ', 'АВГ', 'СЕН', 'ОКТ', 'НОЯ', 'ДЕК'];

const stateAdvent = {
  subtype: 'spotlight',
  wrapMode: 'trtd',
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
  cdnUrls: {
    dayAura: '',
    divider: '',
    cardBorder: '',
    sparkle: '',
    festiveGarland: '',
    festiveIcon: ''
  },
  assets: {
    dayAura: null,
    divider: null,
    cardBorder: null,
    sparkle: null,
    festiveGarland: null,
    festiveIcon: null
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
 * Прозрачная многополосная 7-битная палитра (128 цветов) для праздничной шапки 480×18:
 *   - индекс 0: прозрачный фон (идеально ложится и на тёмную карточку, и на светлую в Gmail iOS)
 *   - 1..32:    чистый жемчужно-серебристый -> белоснежный тон (без сине-голубого оттенка)
 *   - 33..80:   насыщенный градиент borderDark -> accent -> shimmer
 *   - 81..112:  тёплый свет лампочек highlight -> shimmer -> белый
 *   - 113..127: благородная хвоя нити гирлянды
 */
function buildFestiveGarland7BitPalette(colors) {
  const palette = new Array(128);
  palette[0] = [0, 0, 0];

  const pearlEdge = lerpColor([194, 200, 214], colors.shimmerRgb, 0.25);
  const snowSoft = [232, 236, 245];
  const snowPure = [255, 255, 255];

  for (let i = 0; i < 32; i++) {
    const t = i / 31;
    let rgb;
    if (t <= 0.46) {
      rgb = lerpColor(pearlEdge, snowSoft, t / 0.46);
    } else {
      rgb = lerpColor(snowSoft, snowPure, (t - 0.46) / 0.54);
    }
    palette[1 + i] = rgb;
  }

  const warmEdge = lerpColor(colors.borderDarkRgb, colors.accentRgb, 0.42);
  const warmBright = lerpColor(colors.accentRgb, colors.shimmerRgb, 0.68);

  for (let i = 0; i < 48; i++) {
    const t = i / 47;
    let rgb;
    if (t <= 0.34) {
      rgb = lerpColor(warmEdge, colors.accentRgb, t / 0.34);
    } else if (t <= 0.76) {
      rgb = lerpColor(colors.accentRgb, warmBright, (t - 0.34) / 0.42);
    } else {
      rgb = lerpColor(warmBright, colors.shimmerRgb, (t - 0.76) / 0.24);
    }
    palette[33 + i] = rgb;
  }

  const hiEdge = lerpColor(colors.borderDarkRgb, colors.highlightRgb, 0.50);
  const hiBright = lerpColor(colors.highlightRgb, [255, 252, 244], 0.72);
  for (let i = 0; i < 32; i++) {
    const t = i / 31;
    let rgb;
    if (t <= 0.38) {
      rgb = lerpColor(hiEdge, colors.highlightRgb, t / 0.38);
    } else if (t <= 0.78) {
      rgb = lerpColor(colors.highlightRgb, hiBright, (t - 0.38) / 0.40);
    } else {
      rgb = lerpColor(hiBright, snowPure, (t - 0.78) / 0.22);
    }
    palette[81 + i] = rgb;
  }

  const pineDeep = [24, 68, 48];
  const pineLit = [68, 144, 104];
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    palette[113 + i] = lerpColor(pineDeep, pineLit, t);
  }

  return palette;
}

/**
 * 256-цветная прозрачная палитра для праздничных иконок 36×36 (index 0 = прозрачный):
 *   - 1..64:    морозный жемчуг и чистый снег (для снежинки, ленты и снежных кромок)
 *   - 65..144:  фирменный градиент borderDark -> accent -> shimmer -> белый
 *   - 145..204: благородная хвоя (глубокий еловый -> изумрудный -> снежный кончик)
 *   - 205..255: highlight -> золотистый/светлый блик для банта, звезды и огоньков
 */
function buildFestiveIconPalette(colors) {
  const palette = new Array(256);
  palette[0] = [0, 0, 0];

  const frostEdge = [164, 186, 214];
  const frostTint = lerpColor([204, 222, 244], colors.shimmerRgb, 0.22);
  const snowSoft = [235, 244, 255];
  const snowPure = [255, 255, 255];

  for (let i = 0; i < 64; i++) {
    const t = i / 63;
    let rgb;
    if (t <= 0.42) {
      rgb = lerpColor(frostEdge, frostTint, t / 0.42);
    } else if (t <= 0.78) {
      rgb = lerpColor(frostTint, snowSoft, (t - 0.42) / 0.36);
    } else {
      rgb = lerpColor(snowSoft, snowPure, (t - 0.78) / 0.22);
    }
    palette[1 + i] = rgb;
  }

  const darkEdge = lerpColor(colors.borderDarkRgb, colors.accentRgb, 0.22);
  for (let i = 0; i < 80; i++) {
    const t = i / 79;
    let rgb;
    if (t <= 0.30) {
      rgb = lerpColor(darkEdge, colors.borderDarkRgb, t / 0.30);
    } else if (t <= 0.64) {
      rgb = lerpColor(colors.borderDarkRgb, colors.accentRgb, (t - 0.30) / 0.34);
    } else if (t <= 0.88) {
      rgb = lerpColor(colors.accentRgb, lerpColor(colors.accentRgb, colors.shimmerRgb, 0.65), (t - 0.64) / 0.24);
    } else {
      rgb = lerpColor(lerpColor(colors.accentRgb, colors.shimmerRgb, 0.65), snowPure, (t - 0.88) / 0.12);
    }
    palette[65 + i] = rgb;
  }

  const pineDeep = [18, 56, 40];
  const pineMid = lerpColor([32, 114, 78], colors.accentRgb, 0.14);
  const pineLit = lerpColor([72, 168, 118], colors.shimmerRgb, 0.24);
  for (let i = 0; i < 60; i++) {
    const t = i / 59;
    let rgb;
    if (t <= 0.48) {
      rgb = lerpColor(pineDeep, pineMid, t / 0.48);
    } else if (t <= 0.84) {
      rgb = lerpColor(pineMid, pineLit, (t - 0.48) / 0.36);
    } else {
      rgb = lerpColor(pineLit, snowSoft, (t - 0.84) / 0.16);
    }
    palette[145 + i] = rgb;
  }

  const hiBase = lerpColor(colors.borderDarkRgb, colors.highlightRgb, 0.52);
  for (let i = 0; i < 51; i++) {
    const t = i / 50;
    let rgb;
    if (t <= 0.52) {
      rgb = lerpColor(hiBase, colors.highlightRgb, t / 0.52);
    } else if (t <= 0.85) {
      rgb = lerpColor(colors.highlightRgb, colors.shimmerRgb, (t - 0.52) / 0.33);
    } else {
      rgb = lerpColor(colors.shimmerRgb, snowPure, (t - 0.85) / 0.15);
    }
    palette[205 + i] = rgb;
  }

  return palette;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const h = lenSq > 0.00001 ? clamp01((wx * vx + wy * vy) / lenSq) : 0;
  const dx = wx - vx * h;
  const dy = wy - vy * h;
  return Math.sqrt(dx * dx + dy * dy);
}

function sdRoundBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const outX = Math.max(qx, 0);
  const outY = Math.max(qy, 0);
  return Math.sqrt(outX * outX + outY * outY) + Math.min(Math.max(qx, qy), 0) - r;
}

function fourPointStarField(px, py, cx, cy, rx, ry) {
  const dx = Math.abs(px - cx) / Math.max(0.001, rx);
  const dy = Math.abs(py - cy) / Math.max(0.001, ry);
  return 1 - (Math.pow(dx, 0.58) + Math.pow(dy, 0.58));
}

/* =========================================================================
   1. GIF89a ГЕНЕРАТОРЫ АДВЕНТ-КАЛЕНДАРЯ (20 FPS SMOOTH, < 100 КБ)
   ========================================================================= */

/**
 * Универсальный генератор 7-битной GIF-рамки с оптимизированным периметром:
 * - Для ячейки активного дня (140×140, ringX=11, ringY=11) — вес ~41–78 КБ
 * - Для полной витрины оффера (200×200, ringX=6, ringY=8) — вес ~45–97 КБ
 */
function generatePerimeterShimmerGif(width, height, ringX, ringY, colors, anim) {
  const W = width;
  const H = height;
  const frameCount = anim.frameCount;
  const quantSteps = 22;

  const palette = build7BitGradientPalette([
    { pos: 0.00, rgb: colors.borderDarkRgb },
    { pos: 0.44, rgb: colors.accentRgb },
    { pos: 0.78, rgb: lerpColor(colors.accentRgb, colors.shimmerRgb, 0.62) },
    { pos: 1.00, rgb: colors.shimmerRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: false,
    colorDepth: 7
  });

  const angles = new Float32Array(W * H);
  const diagProj = new Float32Array(W * H);
  const inRing = new Uint8Array(W * H);
  const stepX = W >= 180 ? 4 : 2;

  for (let y = 0; y < H; y++) {
    const by = ((y >> 1) << 1) + 1;
    const ny = (by / H) - 0.5;
    for (let x = 0; x < W; x++) {
      const bx = Math.floor(x / stepX) * stepX + stepX * 0.5;
      const nx = (bx / W) - 0.5;
      const idx = y * W + x;

      if (x < ringX || x >= W - ringX || y < ringY || y >= H - ringY) {
        inRing[idx] = 1;
      }

      let ang = Math.atan2(ny, nx) / (2 * Math.PI);
      if (ang < 0) ang += 1;
      angles[idx] = ang;
      diagProj[idx] = (bx / W) * 0.65 + (by / H) * 0.35;
    }
  }

  const solidAccentIdx = 1 + Math.round(0.44 * 126);
  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    pixels.fill(solidAccentIdx);

    for (let i = 0; i < W * H; i++) {
      if (!inRing[i]) continue;

      let intensity = 0;
      if (anim.glowStyle === 'conic') {
        const a1 = (angles[i] - phase * 0.5 + 2) % 0.5;
        const distA = Math.min(a1, 0.5 - a1);
        const beam = Math.exp(-(distA * distA) / 0.008);
        const baseWave = 0.21 + 0.14 * Math.cos(a1 * Math.PI * 4);
        intensity = clamp01(baseWave + beam * 0.80);
      } else {
        const pos = (diagProj[i] - phase * 0.5 + 2) % 0.5;
        const dist = Math.min(pos, 0.5 - pos);
        const highlightPeak = Math.exp(-(dist * dist) / 0.0068);
        const subtleBase = 0.22 + 0.15 * Math.cos(pos * Math.PI * 4);
        intensity = clamp01(subtleBase + highlightPeak * 0.78);
      }

      const q = Math.round(intensity * quantSteps);
      pixels[i] = 1 + Math.min(126, Math.round((q / quantSteps) * 126));
    }
    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/**
 * Генератор светового разделителя 480×2 с прозрачными краями (Disposal Method 2):
 * Затухающие края прозрачны (индекс 0), поэтому поверх CSS-линии `<td>` не остаётся тёмной полосы в Gmail iOS.
 */
function generateAdventDivider480x2Gif(colors, anim) {
  const W = 480;
  const H = 2;
  const frameCount = anim.frameCount;
  const glowEdgeRgb = lerpColor(colors.borderDarkRgb, colors.accentRgb, 0.55);
  const palette = buildGradientPalette([
    { pos: 0.00, rgb: glowEdgeRgb },
    { pos: 0.45, rgb: colors.accentRgb },
    { pos: 1.00, rgb: colors.shimmerRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });
  const pixels = new Uint8Array(W * H);
  const alphaCutoff = 0.075;

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const breath = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);

    for (let x = 0; x < W; x++) {
      const distFromCenter = Math.abs((x / (W - 1)) - 0.5);
      let waveSum = 0;
      for (let w = 0; w < 2; w++) {
        const wLife = (phase + w * 0.5) % 1;
        const wEnv = Math.sin(wLife * Math.PI);
        const wFront = wLife * 0.48;
        const diff = distFromCenter - wFront;
        waveSum += Math.exp(-(diff * diff) / 0.0075) * wEnv;
      }

      const centerCore = Math.exp(-(distFromCenter * distFromCenter) / 0.018) * (0.28 + 0.46 * breath);
      const ambientTaper = Math.max(0, 1 - distFromCenter * 2.15) * 0.11;
      const val = clamp01(ambientTaper + waveSum * 0.64 + centerCore);

      let pIdx = 0;
      if (val > alphaCutoff) {
        const norm = clamp01((val - alphaCutoff) / (1 - alphaCutoff));
        pIdx = 1 + Math.min(254, Math.round(norm * 254));
      }
      pixels[x] = pIdx;
      pixels[W + x] = pIdx;
    }
    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

function generateAdventSparkle36Gif(colors, anim) {
  const W = 36;
  const H = 36;
  const frameCount = anim.frameCount;
  const palette = buildGradientPalette([
    { pos: 0.00, rgb: colors.highlightRgb },
    { pos: 0.52, rgb: lerpColor(colors.highlightRgb, colors.shimmerRgb, 0.58) },
    { pos: 1.00, rgb: colors.shimmerRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });
  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const theta = (f / frameCount) * Math.PI * 2;
    const pulse1 = 0.70 + 0.30 * (0.5 - 0.5 * Math.cos(theta));
    const pulse2 = 0.62 + 0.38 * (0.5 - 0.5 * Math.cos(theta - Math.PI * 0.65));
    const coreBoost1 = 0.82 + 0.18 * (0.5 - 0.5 * Math.cos(theta));
    const coreBoost2 = 0.78 + 0.22 * (0.5 - 0.5 * Math.cos(theta - Math.PI * 0.65));

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        const dx1 = Math.abs(x - 15.5) / (13.0 * pulse1);
        const dy1 = Math.abs(y - 19.5) / (13.0 * pulse1);
        const star1 = (1 - (Math.pow(dx1, 0.56) + Math.pow(dy1, 0.56))) * coreBoost1;

        const dx2 = Math.abs(x - 27.0) / (7.0 * pulse2);
        const dy2 = Math.abs(y - 9.0) / (7.0 * pulse2);
        const star2 = (1 - (Math.pow(dx2, 0.58) + Math.pow(dy2, 0.58))) * coreBoost2;

        const d = Math.max(star1, star2);
        if (d <= 0.0) {
          pixels[idx] = 0;
        } else {
          const norm = Math.min(1, d / 0.50);
          pixels[idx] = 1 + Math.min(254, Math.max(0, Math.round(norm * 254)));
        }
      }
    }
    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/**
 * Генератор прозрачной праздничной шапки карточки 480×18 (transparentIndex: 0, Disposal Method 2):
 *   - 'lights': чистая хвойная гирлянда БЕЗ сине-голубой полосы сверху + симметричные относительно центра (x=240)
 *               лампочки с чётким контуром, которые не сжимаются на мобильных благодаря background-position: center top
 *   - 'frost':  белоснежно-жемчужная кромка лежащего снега (без голубого оттенка) и мерцающие кристаллы
 *   - 'cane':   праздничный диагональный кант с бегущим сатиновым бликом и тремя искрами в центре
 */
function generateAdventFestiveGarland480x18Gif(colors, anim) {
  const W = 480;
  const H = 18;
  const frameCount = anim.frameCount;
  const decorMode = anim.festiveDecor || 'lights';

  const palette = buildFestiveGarland7BitPalette(colors);
  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0,
    colorDepth: 7
  });

  const snowIdx = (v) => (v <= 0.08 ? 0 : (1 + Math.min(31, Math.round(clamp01(v) * 31))));
  const warmIdx = (v) => (v <= 0.08 ? 0 : (33 + Math.min(47, Math.round(clamp01(v) * 47))));
  const hiIdx = (v) => (v <= 0.08 ? 0 : (81 + Math.min(31, Math.round(clamp01(v) * 31))));
  const pineIdx = (v) => (v <= 0.08 ? 0 : (113 + Math.min(14, Math.round(clamp01(v) * 14))));

  const snowDepth = new Float32Array(W);
  const wireY = new Float32Array(W);
  const frostNotch = new Float32Array(W);

  for (let x = 0; x < W; x++) {
    const nx = x / W;
    const edgeDist = Math.abs(x - 240);
    const cornerBoost = edgeDist > 184 ? ((edgeDist - 184) / 56) * 1.15 : 0;

    if (decorMode === 'frost') {
      snowDepth[x] = 2.9 + 0.95 * Math.cos(nx * Math.PI * 6) + 0.45 * Math.cos(nx * Math.PI * 16) + cornerBoost;
      const cell = (x % 24) - 12;
      const tooth = Math.max(0, 1 - Math.abs(cell) / 3.2);
      const major = (x % 48) < 24 ? 2.3 : 1.4;
      const centerSpire = Math.max(0, 1 - edgeDist / 4.2) * 3.4;
      frostNotch[x] = Math.max(tooth * major, centerSpire);
    } else {
      // Симметричные дуги гирлянды с точкой крепления ровно по центру x = 240
      const swagU = ((x % 60) / 60) - 0.5;
      wireY[x] = 2.0 + (1 - 4 * swagU * swagU) * 4.8;
    }
  }

  const bulbs = [];
  if (decorMode === 'lights') {
    for (let bx = 30, idx = 0; bx <= 450; bx += 30, idx++) {
      const isValley = (bx % 60) === 30;
      const isCenter = bx === 240;
      bulbs.push({
        x: bx,
        y: isValley ? 10.0 : (isCenter ? 5.6 : 5.2),
        coreR: isCenter ? 2.15 : (isValley ? 1.95 : 1.7),
        haloR: isCenter ? 5.3 : (isValley ? 4.9 : 4.3),
        kind: idx % 3, // 0: brand accent, 1: warm highlight, 2: pearl white
        phaseShift: (idx / 15) * 0.75 + (idx % 2) * 0.25
      });
    }
  }

  const frostStars = [48, 96, 144, 192, 240, 288, 336, 384, 432];
  const pixels = new Uint8Array(W * H);
  const warmBuf = new Float32Array(W * H);
  const snowBuf = new Float32Array(W * H);
  const hiBuf = new Float32Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * Math.PI * 2;
    pixels.fill(0);

    if (decorMode === 'lights') {
      warmBuf.fill(0);
      snowBuf.fill(0);
      hiBuf.fill(0);

      // 1. Хвойная нить гирлянды (без какой-либо снежной/голубой линии сверху)
      for (let x = 0; x < W; x++) {
        const wy = wireY[x];
        const yMin = Math.max(0, Math.floor(wy - 1.6));
        const yMax = Math.min(H - 1, Math.ceil(wy + 1.6));
        for (let y = yMin; y <= yMax; y++) {
          const dist = Math.abs(y - wy);
          if (dist <= 1.2) {
            pixels[y * W + x] = pineIdx(0.28 + (1 - dist / 1.2) * 0.72);
          }
        }
      }

      // 2. Лампочки и цоколи с аккуратным ореолом на прозрачном фоне
      for (let b = 0; b < bulbs.length; b++) {
        const bulb = bulbs[b];
        const capY = Math.round(bulb.y - bulb.coreR - 0.8);
        if (capY >= 0 && capY < H) {
          pixels[capY * W + bulb.x] = pineIdx(0.85);
        }

        const wave = 0.5 - 0.5 * Math.cos(theta - bulb.phaseShift * Math.PI * 2);
        const pulse = Math.pow(wave, 1.3);
        const x0 = Math.max(0, Math.floor(bulb.x - bulb.haloR - 1));
        const x1 = Math.min(W - 1, Math.ceil(bulb.x + bulb.haloR + 1));
        const y0 = Math.max(0, Math.floor(bulb.y - bulb.haloR - 1));
        const y1 = Math.min(H - 1, Math.ceil(bulb.y + bulb.haloR + 1));
        const invSigma = 1 / (bulb.haloR * bulb.haloR * 0.30);

        for (let y = y0; y <= y1; y++) {
          const dy = y - bulb.y;
          for (let x = x0; x <= x1; x++) {
            const dx = x - bulb.x;
            const rSq = dx * dx + dy * dy;
            const r = Math.sqrt(rSq);
            if (r > bulb.haloR) continue;

            let val = 0;
            if (r <= bulb.coreR + 0.55) {
              const coreCov = clamp01(1 - Math.max(0, r - (bulb.coreR - 0.45)) / 1.0);
              val = 0.28 + coreCov * (0.24 + 0.48 * pulse);
            } else {
              const haloVal = Math.exp(-rSq * invSigma) * (0.12 + 0.74 * pulse);
              if (haloVal >= 0.18) {
                val = haloVal;
              }
            }

            if (val <= 0.14) continue;
            const qVal = Math.round(val * 22) / 22;
            const pIdx = y * W + x;
            if (bulb.kind === 2) {
              if (qVal > snowBuf[pIdx]) snowBuf[pIdx] = qVal;
            } else if (bulb.kind === 1) {
              if (qVal > hiBuf[pIdx]) hiBuf[pIdx] = qVal;
            } else if (qVal > warmBuf[pIdx]) {
              warmBuf[pIdx] = qVal;
            }
          }
        }
      }

      // 3. Композитинг огоньков поверх хвойной нити
      for (let i = 0; i < W * H; i++) {
        const wv = warmBuf[i];
        const sv = snowBuf[i];
        const hv = hiBuf[i];
        const maxV = Math.max(wv, sv, hv);
        if (maxV > 0.14) {
          if (sv >= wv && sv >= hv) {
            pixels[i] = snowIdx(sv);
          } else if (hv >= wv) {
            pixels[i] = hiIdx(hv);
          } else {
            pixels[i] = warmIdx(wv);
          }
        }
      }
    } else if (decorMode === 'frost') {
      // Чистый белоснежно-жемчужный лежащий снег без сине-голубого оттенка
      for (let x = 0; x < W; x++) {
        const nx = x / (W - 1);
        const distCenter = Math.abs(nx - 0.5);
        let shimmerBeam = 0;
        for (let w = 0; w < 2; w++) {
          const wPos = (phase + w * 0.5) % 1;
          const env = Math.sin(wPos * Math.PI);
          const diff = distCenter - wPos * 0.50;
          shimmerBeam += Math.exp(-(diff * diff) / 0.0085) * env;
        }

        const baseSnowH = snowDepth[x];
        const totalIceH = baseSnowH + frostNotch[x];

        for (let y = 0; y < H; y++) {
          const idx = y * W + x;
          if (y <= baseSnowH + 0.45) {
            const cov = clamp01((baseSnowH + 0.45 - y) / 0.95);
            if (cov >= 0.25) {
              const baseTone = y < 1.5 ? 0.76 : 0.50;
              const val = clamp01((baseTone + shimmerBeam * 0.24) * cov);
              pixels[idx] = snowIdx(Math.round(val * 22) / 22);
            }
          } else if (y <= totalIceH + 0.45) {
            const icicleCov = clamp01((totalIceH + 0.45 - y) / 1.0);
            if (icicleCov >= 0.28) {
              const val = clamp01((0.34 + shimmerBeam * 0.62) * icicleCov);
              pixels[idx] = shimmerBeam > 0.48 && frostNotch[x] > 2.0
                ? warmIdx(Math.round(val * 20) / 20)
                : snowIdx(Math.round(val * 20) / 20);
            }
          }
        }
      }

      for (let s = 0; s < frostStars.length; s++) {
        const sx = frostStars[s];
        const sy = s === 4 ? 11.2 : (s % 2 === 0 ? 10.4 : 9.4);
        const distCenter = Math.abs((sx / (W - 1)) - 0.5);
        const rawPulse = 0.5 - 0.5 * Math.cos(theta - distCenter * Math.PI * 3.4);
        const pulse = Math.pow(rawPulse, 1.4);
        const rScale = (s === 4 ? 4.8 : 3.5) * (0.65 + 0.35 * pulse);

        const x0 = Math.max(0, Math.floor(sx - 5));
        const x1 = Math.min(W - 1, Math.ceil(sx + 5));
        const y0 = Math.max(0, Math.floor(sy - 5));
        const y1 = Math.min(H - 1, Math.ceil(sy + 5));

        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (y <= snowDepth[x] + 0.3) continue;
            const st = fourPointStarField(x, y, sx, sy, rScale, rScale);
            if (st > 0.08) {
              const norm = clamp01((st / 0.50) * (0.28 + 0.72 * pulse));
              pixels[y * W + x] = (s === 4 || s % 2 === 1) ? warmIdx(norm) : snowIdx(norm);
            }
          }
        }
      }
    } else {
      // 'cane': праздничный диагональный кант сверху + прозрачный фон под ним
      const breath = 0.5 - 0.5 * Math.cos(theta);

      for (let x = 0; x < W; x++) {
        const nx = x / (W - 1);
        const distCenter = Math.abs(nx - 0.5);
        let sheen = 0;
        for (let w = 0; w < 2; w++) {
          const wLife = (phase + w * 0.5) % 1;
          const env = Math.sin(wLife * Math.PI);
          const diff = distCenter - wLife * 0.49;
          sheen += Math.exp(-(diff * diff) / 0.008) * env;
        }

        for (let y = 0; y < 5; y++) {
          const satinCyl = 0.74 + 0.26 * Math.sin(((y + 0.6) / 5) * Math.PI);
          const u = ((x + y * 1.5) % 20) / 20;
          const idx = y * W + x;

          if (u < 0.38) {
            const edgeSoft = Math.min(u / 0.06, (0.38 - u) / 0.06, 1);
            const v = clamp01((0.50 + 0.48 * sheen) * satinCyl * (0.58 + 0.42 * edgeSoft));
            pixels[idx] = snowIdx(Math.round(v * 22) / 22);
          } else {
            const edgeSoft = Math.min(Math.max(0, u - 0.38) / 0.06, (1.0 - u) / 0.06, 1);
            const v = clamp01((0.38 + 0.58 * sheen) * satinCyl * (0.48 + 0.52 * edgeSoft));
            pixels[idx] = warmIdx(Math.round(v * 22) / 22);
          }
        }

        pixels[5 * W + x] = warmIdx(clamp01(0.28 + 0.68 * sheen));
      }

      const ornaments = [
        { x: 216, y: 11.0, r: 3.5, warm: false },
        { x: 240, y: 11.5, r: 5.0, warm: true },
        { x: 264, y: 11.0, r: 3.5, warm: false }
      ];
      for (let o = 0; o < ornaments.length; o++) {
        const orn = ornaments[o];
        const rNow = orn.r * (0.65 + 0.35 * breath);
        for (let y = 6; y < H; y++) {
          for (let x = orn.x - 6; x <= orn.x + 6; x++) {
            const st = fourPointStarField(x, y, orn.x, orn.y, rNow, rNow);
            if (st > 0.08) {
              const norm = clamp01((st / 0.50) * (0.32 + 0.68 * breath));
              pixels[y * W + x] = orn.warm ? hiIdx(norm) : snowIdx(norm);
            }
          }
        }
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/**
 * Генератор праздничной прозрачной иконки 36×36 (рендерится в письме как 18×18 Retina 2x):
 *   - 'snowflake': шестилучевая снежинка с контрастной гранью и заметной искоркой
 *   - 'gift':      подарочная коробка с сатиновой лентой, бантом и бегущим бликом
 *   - 'tree':      трёхъярусная новогодняя ёлочка со снежными кончиками, игрушками и звездой
 *   - 'bauble':    ёлочный шар с металлическим колпачком, снежным поясом и бликом стекла
 */
function generateAdventFestiveIcon36Gif(colors, anim) {
  const W = 36;
  const H = 36;
  const frameCount = anim.frameCount;
  const iconKind = anim.festiveIcon || 'snowflake';

  const palette = buildFestiveIconPalette(colors);
  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const frostIdx = (v) => 1 + Math.min(63, Math.max(0, Math.round(clamp01(v) * 63)));
  const brandIdx = (v) => 65 + Math.min(79, Math.max(0, Math.round(clamp01(v) * 79)));
  const pineIdx = (v) => 145 + Math.min(59, Math.max(0, Math.round(clamp01(v) * 59)));
  const hiIdx = (v) => 205 + Math.min(50, Math.max(0, Math.round(clamp01(v) * 50)));

  const snowSegments = [];
  if (iconKind === 'snowflake') {
    const cx = 16.5;
    const cy = 19.0;
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 - Math.PI / 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      snowSegments.push({
        ax: cx,
        ay: cy,
        bx: cx + ca * 13.0,
        by: cy + sa * 13.0,
        thk: 1.25
      });

      const branches = [
        { r: 5.4, len: 3.6, thk: 1.0 },
        { r: 9.2, len: 3.4, thk: 0.98 }
      ];
      for (let b = 0; b < branches.length; b++) {
        const br = branches[b];
        const ox = cx + ca * br.r;
        const oy = cy + sa * br.r;
        for (let side = -1; side <= 1; side += 2) {
          const ba = a + side * (Math.PI / 3);
          snowSegments.push({
            ax: ox,
            ay: oy,
            bx: ox + Math.cos(ba) * br.len,
            by: oy + Math.sin(ba) * br.len,
            thk: br.thk
          });
        }
      }
    }
  }

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * Math.PI * 2;
    const breath = 0.5 - 0.5 * Math.cos(theta);
    const breathAlt = 0.5 - 0.5 * Math.cos(theta - Math.PI * 0.78);
    pixels.fill(0);

    if (iconKind === 'snowflake') {
      const cx = 16.5;
      const cy = 19.0;
      const sheenPos = -16 + phase * 32;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = y * W + x;

          const spkPulse = 0.55 + 0.45 * breathAlt;
          const spk = fourPointStarField(x, y, 29.5, 7.5, 7.2 * spkPulse, 7.2 * spkPulse);
          if (spk > 0.03) {
            pixels[idx] = hiIdx(clamp01((spk / 0.46) * (0.35 + 0.65 * breathAlt)));
            continue;
          }

          let minDist = 99;
          let segThk = 1.0;
          for (let s = 0; s < snowSegments.length; s++) {
            const seg = snowSegments[s];
            const d = sdSegment(x, y, seg.ax, seg.ay, seg.bx, seg.by) - seg.thk;
            if (d < minDist) {
              minDist = d;
              segThk = seg.thk;
            }
          }

          const rCenter = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
          const hubDist = rCenter - 2.6;
          const crystalDist = Math.min(minDist, hubDist);

          if (crystalDist <= 0.45) {
            const edgeFac = clamp01((crystalDist + segThk) / (segThk + 0.5));
            const diag = ((x - cx) * 0.7 + (y - cy) * 0.7) - sheenPos;
            const diagWrap = ((diag + 48) % 32) - 16;
            const sheen = Math.exp(-(diagWrap * diagWrap) / 14.0);
            const val = clamp01(0.18 + (1 - edgeFac) * 0.36 + sheen * 0.52);
            pixels[idx] = frostIdx(val);
          }
        }
      }
    } else if (iconKind === 'gift') {
      const sheenCenter = -0.35 + phase * 1.7;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = y * W + x;

          const spkL = fourPointStarField(x, y, 4.8, 8.2, 5.4 * (0.55 + 0.45 * breath), 5.4 * (0.55 + 0.45 * breath));
          const spkR = fourPointStarField(x, y, 30.8, 7.6, 6.0 * (0.55 + 0.45 * breathAlt), 6.0 * (0.55 + 0.45 * breathAlt));
          const spk = Math.max(spkL, spkR);
          if (spk > 0.04) {
            pixels[idx] = hiIdx(clamp01((spk / 0.46) * (0.35 + 0.65 * Math.max(breath, breathAlt))));
            continue;
          }

          const diagNorm = (x / W) * 0.65 + (y / H) * 0.35;
          const sheenDist = Math.min(
            Math.abs(diagNorm - sheenCenter),
            Math.abs(diagNorm - (sheenCenter - 1.7)),
            Math.abs(diagNorm - (sheenCenter + 1.7))
          );
          const sheen = Math.exp(-(sheenDist * sheenDist) / 0.016);

          const dLoopL = Math.abs(Math.sqrt((x - 13.4) * (x - 13.4) + (y - 8.6) * (y - 8.6) * 1.35) - 3.1) - 1.18;
          const dLoopR = Math.abs(Math.sqrt((x - 21.6) * (x - 21.6) + (y - 8.6) * (y - 8.6) * 1.35) - 3.1) - 1.18;
          const dKnot = Math.sqrt((x - 17.5) * (x - 17.5) + (y - 10.0) * (y - 10.0)) - 2.05;
          const dBow = Math.min(dLoopL, dLoopR, dKnot);

          const dLid = sdRoundBox(x, y, 17.5, 13.8, 11.2, 2.45, 1.3);
          const dBody = sdRoundBox(x, y, 17.5, 23.6, 10.0, 7.4, 2.1);

          if (dLid <= 0.35 || dBody <= 0.35) {
            const isLid = dLid <= 0.35;
            const isVertRibbon = Math.abs(x - 17.5) <= 2.15;
            const isHorzRibbon = !isLid && Math.abs(y - 23.4) <= 1.75;

            if (isVertRibbon || isHorzRibbon) {
              const ribEdge = isVertRibbon
                ? 1 - Math.abs(x - 17.5) / 2.4
                : 1 - Math.abs(y - 23.4) / 2.0;
              pixels[idx] = frostIdx(clamp01(0.32 + ribEdge * 0.24 + sheen * 0.50));
            } else {
              const underLidShadow = (!isLid && y < 18.0) ? 0.16 : 0;
              const gradX = 1 - Math.abs(x - 17.5) / 14.0;
              const boxVal = clamp01(0.18 + gradX * 0.28 + (isLid ? 0.08 : 0) - underLidShadow + sheen * 0.52);
              pixels[idx] = brandIdx(boxVal);
            }
          } else if (dBow <= 0.35 && y <= 12.2) {
            const bowVal = dKnot <= 0.2
              ? clamp01(0.45 + 0.55 * breath)
              : clamp01(0.28 + (1 - clamp01((dBow + 1.18) / 1.5)) * 0.26 + sheen * 0.48);
            pixels[idx] = hiIdx(bowVal);
          }
        }
      }
    } else if (iconKind === 'tree') {
      const cx = 17.5;
      const ornaments = [
        { x: 15.2, y: 13.0, phase: 0.0 },
        { x: 20.2, y: 17.8, phase: 0.35 },
        { x: 13.2, y: 23.2, phase: 0.65 },
        { x: 21.6, y: 24.0, phase: 0.85 }
      ];

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = y * W + x;

          const topStar = fourPointStarField(x, y, cx, 4.8, 6.2 * (0.62 + 0.38 * breath), 6.2 * (0.62 + 0.38 * breath));
          if (topStar > 0.04) {
            pixels[idx] = hiIdx(clamp01((topStar / 0.48) * (0.30 + 0.70 * breath)));
            continue;
          }

          const dx = Math.abs(x - cx);
          let inPine = false;
          let onSnowRim = false;
          let tierLight = 0.5;

          const tiers = [
            { y0: 5.6, y1: 13.8, w0: 0.9, w1: 6.8 },
            { y0: 11.2, y1: 20.6, w0: 1.6, w1: 9.6 },
            { y0: 17.2, y1: 27.8, w0: 2.2, w1: 12.2 }
          ];

          for (let t = 0; t < tiers.length; t++) {
            const tr = tiers[t];
            if (y >= tr.y0 && y <= tr.y1 + 0.8) {
              const prog = clamp01((y - tr.y0) / (tr.y1 - tr.y0));
              const hw = tr.w0 + prog * (tr.w1 - tr.w0);
              const scallop = tr.y1 + 0.75 * Math.cos(clamp01(dx / Math.max(1, hw)) * Math.PI * 0.5);
              if (dx <= hw && y <= scallop) {
                inPine = true;
                tierLight = 0.16 + (1 - dx / Math.max(1.2, hw)) * 0.38 + (1 - prog) * 0.14;
                if (y >= scallop - 1.55 && dx >= hw * 0.36) {
                  onSnowRim = true;
                }
                break;
              }
            }
          }

          if (inPine) {
            let hitOrn = false;
            for (let o = 0; o < ornaments.length; o++) {
              const orn = ornaments[o];
              const od = Math.sqrt((x - orn.x) * (x - orn.x) + (y - orn.y) * (y - orn.y));
              if (od <= 2.15) {
                const op = 0.5 - 0.5 * Math.cos(theta - orn.phase * Math.PI * 2);
                const core = clamp01(1 - od / 2.2);
                const lvl = clamp01(core * (0.22 + 0.78 * op));
                pixels[idx] = (o % 2 === 0) ? brandIdx(lvl) : hiIdx(lvl);
                hitOrn = true;
                break;
              }
            }
            if (hitOrn) continue;

            if (onSnowRim) {
              pixels[idx] = frostIdx(0.45 + 0.52 * breath);
            } else {
              pixels[idx] = pineIdx(clamp01(tierLight + 0.22 * breath));
            }
          } else if (y >= 27.6 && y <= 31.8 && dx <= 2.1) {
            pixels[idx] = brandIdx(0.16 + (1 - dx / 2.4) * 0.16);
          }
        }
      }
    } else {
      const cx = 17.2;
      const cy = 20.6;
      const R = 11.2;
      const specShiftX = -4.2 + 5.8 * Math.sin(theta);
      const specShiftY = -4.2 + 2.8 * Math.cos(theta);

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = y * W + x;

          const spk = fourPointStarField(x, y, 30.2, 8.2, 6.2 * (0.55 + 0.45 * breathAlt), 6.2 * (0.55 + 0.45 * breathAlt));
          if (spk > 0.04) {
            pixels[idx] = hiIdx(clamp01((spk / 0.48) * (0.30 + 0.70 * breathAlt)));
            continue;
          }

          const ringD = Math.abs(Math.sqrt((x - cx) * (x - cx) + (y - 5.2) * (y - 5.2)) - 2.0) - 0.85;
          const capD = sdRoundBox(x, y, cx, 8.3, 3.3, 1.55, 0.75);

          const dx = x - cx;
          const dy = y - cy;
          const r = Math.sqrt(dx * dx + dy * dy);

          if (r <= R + 0.35) {
            const nz = Math.sqrt(Math.max(0.02, 1 - Math.min(1, (r * r) / (R * R))));
            const nx = dx / R;
            const ny = dy / R;
            const diffLight = clamp01(-0.42 * nx - 0.52 * ny + 0.74 * nz);

            const sdx = dx - specShiftX;
            const sdy = dy - specShiftY;
            const spec = Math.exp(-(sdx * sdx + sdy * sdy) / 5.5) * (0.45 + 0.55 * breath);

            if (Math.abs(dy) <= 2.55) {
              const bandEdge = Math.abs(dy) >= 2.0;
              const cellX = Math.abs(((dx + 30) % 5.0) - 2.5);
              const isDiamond = (cellX + Math.abs(dy) * 0.92) <= 2.15;
              if (bandEdge || isDiamond) {
                pixels[idx] = frostIdx(clamp01(0.32 + diffLight * 0.25 + spec * 0.55));
              } else {
                pixels[idx] = brandIdx(clamp01(0.18 + diffLight * 0.35 + spec * 0.52));
              }
            } else {
              const rim = (1 - nz) * 0.14;
              pixels[idx] = brandIdx(clamp01(0.10 + diffLight * 0.46 + rim + spec * 0.65));
            }
          } else if (capD <= 0.3) {
            const capShade = 1 - Math.abs(dx) / 3.8;
            pixels[idx] = hiIdx(clamp01(0.24 + capShade * 0.34 + 0.40 * breath));
          } else if (ringD <= 0.25 && y <= 7.5) {
            pixels[idx] = hiIdx(0.35 + 0.60 * breath);
          }
        }
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}
/* =========================================================================
   2. ДАТЫ ЛЕНТЫ КАЛЕНДАРЯ (-2..-1..0..+1..+2 ИЛИ -1..0..+1)
   ========================================================================= */

function buildAdventDaysList() {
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
    ? `${festiveMark}&nbsp;${safeTodayText}&nbsp;${festiveMark}`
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
   3. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
   ========================================================================= */

function saveAdventState() {
  writeSectionState('advent', {
    subtype: stateAdvent.subtype,
    wrapMode: stateAdvent.wrapMode,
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
    cdnUrls: {
      dayAura: stateAdvent.cdnUrls.dayAura,
      divider: stateAdvent.cdnUrls.divider,
      cardBorder: stateAdvent.cdnUrls.cardBorder,
      sparkle: stateAdvent.cdnUrls.sparkle,
      festiveGarland: stateAdvent.cdnUrls.festiveGarland,
      festiveIcon: stateAdvent.cdnUrls.festiveIcon
    }
  });
}

function loadAdventState() {
  const saved = readSectionState('advent', null);
  if (saved && typeof saved === 'object') {
    stateAdvent.subtype = sanitizeEnum(saved.subtype, VALID_SUBTYPES, 'spotlight');
    stateAdvent.wrapMode = sanitizeEnum(saved.wrapMode, VALID_WRAPS, 'trtd');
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
    }
  }

  const activePreset = ADVENT_PRESETS[stateAdvent.presetKey] || ADVENT_PRESETS.spirit;
  seedDefaultCdnUrls(stateAdvent.cdnUrls, activePreset);
}

/* =========================================================================
   4. ПАЛИТРА БЛОКА (BASE + DARK MODE) И СБОРКА ТАБЛИЧНОГО EMAIL HTML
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

  const frostTintRgb = lerpColor(rawAccentRgb, [224, 236, 250], 0.30);
  const frostBadgeTintRgb = lerpColor(textAccentRgb, [224, 236, 250], 0.32);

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
    frostEdgeHex: rgbToHex(lerpColor([222, 232, 246], rawAccentRgb, 0.14)),
    frostMutedBorderHex: isLightSurface
      ? rgbToHex(lerpColor(bgRgb, dividerRgb, 0.78))
      : rgbToHex(lerpColor(bgRgb, [202, 220, 244], 0.22)),
    frostFutureBorderHex: isLightSurface
      ? rgbToHex(lerpColor(bgRgb, dividerRgb, 0.68))
      : rgbToHex(lerpColor(bgRgb, [192, 212, 238], 0.20)),
    frostTextMutedHex: isLightSurface
      ? rgbToHex(lerpColor(mutedRgb, [110, 126, 152], 0.35))
      : rgbToHex(lerpColor(mutedRgb, [188, 212, 240], 0.26)),
    frostAccentHex: isLightSurface
      ? adaptAccentForLightBg(rgbToHex(lerpColor([150, 176, 212], textAccentRgb, 0.55)))
      : rgbToHex(lerpColor([206, 224, 246], rawAccentRgb, 0.42)),
    cardStaticBorder: deriveSolidTintHex(bgHex, rawAccentHex, 0.50),
    festiveCardBorder: rgbToHex(lerpColor(bgRgb, frostTintRgb, 0.52)),
    festiveBadgeBg: deriveSolidTintHex(bgHex, rawAccentHex, 0.12),
    festiveBadgeBorder: rgbToHex(lerpColor(bgRgb, frostBadgeTintRgb, 0.42)),
    festiveRuleColor: isLightSurface
      ? rgbToHex(lerpColor(bgRgb, dividerRgb, 0.80))
      : rgbToHex(lerpColor(bgRgb, [214, 228, 246], 0.20)),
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

  // Нативный @media override для Apple Mail — только для шаблонов, где он задан в самом письме (SlotLounge)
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

  // Палитра для кнопки «Dark» в превью: симуляция реального поведения в мобильном Gmail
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
  const hasDateSnow = isFestive && stateAdvent.festiveSnow === 'on';
  const darkPastBorder = hasDateSnow ? nativeDark.frostMutedBorderHex : nativeDark.pastBorderHex;
  const darkFutureBorder = hasDateSnow ? nativeDark.frostFutureBorderHex : nativeDark.futureBorderHex;

  const festiveRules = isFestive
    ? `\n    .gh-adv-fbadge { background-color: ${nativeDark.festiveBadgeBg} !important; border-color: ${nativeDark.festiveBadgeBorder} !important; }\n    .gh-adv-frule { background-color: ${nativeDark.festiveRuleColor} !important; }`
    : '';

  return `<style>
  @media (prefers-color-scheme: dark) {
    .gh-adv-surf { background-color: ${nativeDark.bgHex} !important; }
    .gh-adv-sub { background-color: ${nativeDark.subBgHex} !important; }
    .gh-adv-past { background-color: ${nativeDark.pastBgHex} !important; border-color: ${darkPastBorder} !important; }
    .gh-adv-today { background-color: ${nativeDark.todayBgHex} !important; }
    .gh-adv-future { background-color: ${nativeDark.futureBgHex} !important; border-color: ${darkFutureBorder} !important; }
    .gh-adv-pill { background-color: ${nativeDark.promoPillBg} !important; }
    .gh-adv-div { background-color: ${nativeDark.dividerHex} !important; }
    .gh-adv-bdr { border-color: ${nativeDark.dividerHex} !important; }
    .gh-adv-title { color: ${nativeDark.titleHex} !important; }
    .gh-adv-copy { color: ${nativeDark.subtitleHex} !important; }
    .gh-adv-muted { color: ${nativeDark.mutedHex} !important; }${festiveRules}
  }
</style>`;
}

function buildTimelineStripHtml(forPreview, paletteTokens, lockSurface, hasNativeDark) {
  const days = buildAdventDaysList();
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
    : (stateAdvent.cdnUrls.dayAura.trim() || 'URL_GIF_ADVENT_DAY_140x140');

  const pastBorderColor = hasDateSnow ? paletteTokens.frostMutedBorderHex : paletteTokens.pastBorderHex;
  const futureBorderColor = hasDateSnow ? paletteTokens.frostFutureBorderHex : paletteTokens.futureBorderHex;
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

  const cellsHtml = days.map(item => {
    const subLinePast = item.subText
      ? `\n                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 9px; line-height: 1.15; color: ${paletteTokens.pastSubHex}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 2px;">${item.subText}</div>`
      : '';
    const subLineToday = item.subText
      ? `\n                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 1.15; color: ${paletteTokens.textAccentHex}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; margin-top: 2px;">${item.subText}</div>`
      : '';
    const subLineFuture = item.subText
      ? `\n                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 9px; line-height: 1.15; color: ${paletteTokens.futureSubHex}; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 2px;">${item.subText}</div>`
      : '';

    if (item.statusKind === 'past') {
      return `          <td width="${sideWidthPct}%" valign="middle" style="width: ${sideWidthPct}%; padding: 0 3px; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${pastClsAttr} align="center" bgcolor="${paletteTokens.pastBgHex}" style="padding: 7px 2px; ${pastBgCss} border: 1px solid ${pastBorderColor}; border-radius: 10px;">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 1; color: ${paletteTokens.pastCheckHex}; font-weight: 700; margin-bottom: 3px;">&#10003;</div>
                  <div${mutedClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${item.subText ? '15px' : '13px'}; line-height: 1.15; color: ${paletteTokens.pastNumHex}; font-weight: 700;">${item.mainText}</div>${subLinePast}
                </td>
              </tr>
            </table>
          </td>`;
    }

    if (item.statusKind === 'today') {
      if (isSpotlight) {
        return `          <td width="${todayWidthPct}%" valign="middle" style="width: ${todayWidthPct}%; padding: 0 4px; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td align="center" bgcolor="${paletteTokens.accentHex}" background="${dayAuraUrl}" style="padding: ${pad}px; border-radius: 12px; background-color: ${paletteTokens.accentHex}; background-image: url('${dayAuraUrl}'); background-size: 100% 100%; background-position: center; background-repeat: no-repeat; box-shadow: 0 0 18px ${paletteTokens.glowShadowStrong};">
                  <div${todayClsAttr} style="${todayBgCss} border-radius: ${todayInnerRadius}px; padding: 9px 4px;">
                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: 9px; line-height: 1.1; color: ${paletteTokens.textAccentHex}; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 3px;">${item.todayBadgeText}</div>
                    <div${titleClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${item.subText ? '21px' : '17px'}; line-height: 1.1; color: ${paletteTokens.titleHex}; font-weight: 900;">${item.mainText}</div>${subLineToday}
                  </div>
                </td>
              </tr>
            </table>
          </td>`;
      }

      if (isFestive && hasDateSnow) {
        return `          <td width="${todayWidthPct}%" valign="middle" style="width: ${todayWidthPct}%; padding: 0 4px; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${todayClsAttr} align="center" bgcolor="${paletteTokens.todayBgHex}" style="padding: 0; ${todayBgCss} border: 1.5px solid ${paletteTokens.accentHex}; border-radius: 12px; box-shadow: 0 0 16px ${paletteTokens.glowShadow}; overflow: hidden;">
                  <div style="height: 3px; font-size: 0; line-height: 0; background-color: #F4F7FC; background-image: linear-gradient(90deg, ${paletteTokens.frostEdgeHex}, #FFFFFF, ${paletteTokens.frostEdgeHex}); border-radius: 10px 10px 0 0;">&nbsp;</div>
                  <div style="padding: 8px 4px 10px 4px;">
                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: 9px; line-height: 1.1; color: ${paletteTokens.textAccentHex}; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 3px;">${item.todayBadgeText}</div>
                    <div${titleClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${item.subText ? '21px' : '17px'}; line-height: 1.1; color: ${paletteTokens.titleHex}; font-weight: 900;">${item.mainText}</div>${subLineToday}
                  </div>
                </td>
              </tr>
            </table>
          </td>`;
      }

      return `          <td width="${todayWidthPct}%" valign="middle" style="width: ${todayWidthPct}%; padding: 0 4px; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${todayClsAttr} align="center" bgcolor="${paletteTokens.todayBgHex}" style="padding: 10px 4px; ${todayBgCss} border: ${isFestive ? '1.5px' : '2px'} solid ${paletteTokens.accentHex}; border-radius: 12px; box-shadow: 0 0 16px ${paletteTokens.glowShadow};">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 9px; line-height: 1.1; color: ${paletteTokens.textAccentHex}; font-weight: 800; text-transform: uppercase; letter-spacing: ${isFestive ? '0.8px' : '1px'}; margin-bottom: 3px;">${item.todayBadgeText}</div>
                  <div${titleClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: ${item.subText ? '21px' : '17px'}; line-height: 1.1; color: ${paletteTokens.titleHex}; font-weight: 900;">${item.mainText}</div>${subLineToday}
                </td>
              </tr>
            </table>
          </td>`;
    }

    return `          <td width="${sideWidthPct}%" valign="middle" style="width: ${sideWidthPct}%; padding: 0 3px; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${futureClsAttr} align="center" bgcolor="${paletteTokens.futureBgHex}" style="padding: 7px 2px; ${futureBgCss} border: 1px dashed ${futureBorderColor}; border-radius: 10px;">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 8.5px; line-height: 1.15; color: ${futureBadgeColor}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 3px;">${item.futureBadgeHtml}</div>
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${item.subText ? '15px' : '13px'}; line-height: 1.15; color: ${paletteTokens.futureNumHex}; font-weight: 600;">${item.mainText}</div>${subLineFuture}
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

function buildOfferConditionsHtml(paletteTokens, bottomRadiusPx, lockSurface, hasNativeDark) {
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

  let gridHtml = '';
  if (rawTerms.length > 0) {
    const colPct = Math.floor(100 / rawTerms.length);
    const cols = rawTerms.map((t, idx) => {
      const hasRightBdr = idx < rawTerms.length - 1;
      const borderRight = hasRightBdr ? ` border-right: 1px solid ${paletteTokens.dividerHex};` : '';
      const bdrCls = (hasNativeDark && hasRightBdr) ? ' class="gh-adv-bdr"' : '';
      const safeLbl = escapeHtmlText(t.label || 'Term');
      const safeVal = escapeHtmlText(t.value);
      return `                <td${bdrCls} align="center" width="${colPct}%" style="width: ${colPct}%; padding: 12px 6px;${borderRight}">
                  <div${mutedClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 1.2; color: ${paletteTokens.mutedHex}; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 4px;">${safeLbl}</div>
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 15px; line-height: 1.2; color: ${paletteTokens.highlightHex}; font-weight: 800;">${safeVal}</div>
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
  const noteRowHtml = safeNote
    ? `            <div${noteClsAttr} style="padding: 9px 16px 12px 16px;${noteTopBorder} font-family:'Roboto',Arial,sans-serif; font-size: 11.5px; line-height: 1.45; color: ${paletteTokens.mutedHex}; text-align: center;">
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
  const hasNativeDark = !forPreview && Boolean(tokens.nativeDark);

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
  const effectiveWrap = forPreview ? 'table' : stateAdvent.wrapMode;

  const isSpotlight = stateAdvent.subtype === 'spotlight';
  const isShowcase = stateAdvent.subtype === 'showcase';
  const isFestive = stateAdvent.subtype === 'festive';
  const festiveMark = stateAdvent.festiveSnow === 'on' ? '&#10053;' : '&#10022;';

  const timelineHtml = buildTimelineStripHtml(forPreview, paletteTokens, lockSurface, hasNativeDark);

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
      : (stateAdvent.cdnUrls.festiveIcon.trim() || 'URL_GIF_ADVENT_FESTIVE_ICON_36x36');
    const festiveIconAlt = getFestiveIconAlt(stateAdvent.festiveIcon);

    if (safeBadge) {
      badgeBlockHtml = `              <table${fBadgeClsAttr} role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="${paletteTokens.festiveBadgeBg}" style="margin: 0 auto 8px auto; border-collapse: separate !important; border-spacing: 0; ${fBadgeBgCss} border: 1px solid ${paletteTokens.festiveBadgeBorder}; border-radius: 999px;">
                <tr>
                  <td valign="middle" style="padding: 4px 6px 4px 10px; font-size: 0; line-height: 0;">
                    <img src="${festiveIconUrl}" width="18" height="18" alt="${festiveIconAlt}" style="display: block; width: 18px; min-width: 18px; max-width: 18px; height: 18px; border: 0;" />
                  </td>
                  <td valign="middle" style="padding: 4px 12px 4px 0; font-family:'Roboto',Arial,sans-serif; font-size: 10.5px; line-height: 1.2; color: ${highlightHex}; font-weight: 800; text-transform: uppercase; letter-spacing: 1.5px;">
                    ${safeBadge}
                  </td>
                </tr>
              </table>\n`;
    } else {
      badgeBlockHtml = `              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto 6px auto; border-collapse: separate !important; border-spacing: 0;">
                <tr>
                  <td align="center" valign="middle" style="font-size: 0; line-height: 0;">
                    <img src="${festiveIconUrl}" width="18" height="18" alt="${festiveIconAlt}" style="display: block; width: 18px; min-width: 18px; max-width: 18px; height: 18px; border: 0;" />
                  </td>
                </tr>
              </table>\n`;
    }
  } else if (safeBadge) {
    if (isShowcase) {
      const spkUrl = forPreview
        ? (stateAdvent.assets.sparkle ? stateAdvent.assets.sparkle.dataUrl : '')
        : (stateAdvent.cdnUrls.sparkle.trim() || 'URL_GIF_ADVENT_SPARKLE_36x36');

      badgeBlockHtml = `              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto 6px auto; border-collapse: separate !important; border-spacing: 0;">
                <tr>
                  <td valign="middle" style="padding-right: 5px; font-size: 0; line-height: 0;">
                    <img src="${spkUrl}" width="16" height="16" alt="✨" style="display: block; width: 16px; min-width: 16px; max-width: 16px; height: 16px; border: 0;" />
                  </td>
                  <td valign="middle" style="font-family:'Roboto',Arial,sans-serif; font-size: 11px; line-height: 1.2; color: ${highlightHex}; font-weight: 800; text-transform: uppercase; letter-spacing: 1.6px;">
                    ${safeBadge}
                  </td>
                </tr>
              </table>\n`;
    } else {
      badgeBlockHtml = `              <div style="font-family:'Roboto',Arial,sans-serif; font-size: 11px; line-height: 1.2; color: ${highlightHex}; font-weight: 800; text-transform: uppercase; letter-spacing: 1.6px; margin-bottom: 6px;">${safeBadge}</div>\n`;
    }
  }

  const subtitleBlockHtml = safeSubtitle
    ? `\n              <div${copyClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: 13.5px; line-height: 1.45; color: ${subtitleHex}; margin-top: 6px;">${safeSubtitle}</div>`
    : '';

  const promoPrefixHtml = isFestive
    ? `<span style="color: ${paletteTokens.frostAccentHex}; margin-right: 4px;">${festiveMark}</span>`
    : '';

  const promoBlockHtml = safePromo
    ? `\n              <table${pillClsAttr} role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="${paletteTokens.promoPillBg}" style="margin: 12px auto 0 auto; border-collapse: separate !important; border-spacing: 0; ${pillBgCss} border: 1px dashed ${paletteTokens.promoPillBorder}; border-radius: 8px;">
                <tr>
                  <td${mutedClsAttr} valign="middle" style="padding: 6px 8px 6px 14px; font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 1.1; color: ${mutedHex}; text-transform: uppercase; letter-spacing: 0.8px;">
                    ${promoPrefixHtml}Code:
                  </td>
                  <td valign="middle" style="padding: 6px 14px 6px 0; font-family:'Roboto',Arial,sans-serif; font-size: 17px; line-height: 1.1; color: ${highlightHex}; font-weight: 800; letter-spacing: 1.4px;">
                    ${safePromo}
                  </td>
                </tr>
              </table>`
    : '';

  const conditionsRowHtml = buildOfferConditionsHtml(paletteTokens, innerRadius, lockSurface, hasNativeDark);

  let dividerBetweenOfferAndTerms = '';
  if (isSpotlight) {
    const divUrl = forPreview
      ? (stateAdvent.assets.divider ? stateAdvent.assets.divider.dataUrl : '')
      : (stateAdvent.cdnUrls.divider.trim() || 'URL_GIF_ADVENT_DIVIDER_480x2');
    dividerBetweenOfferAndTerms = `          <tr>
            <td${divClsAttr} bgcolor="${dividerHex}" height="2" style="height: 2px; font-size: 0; line-height: 0; ${divBgCss}">
              <img src="${divUrl}" width="480" height="2" alt="" style="display: block; width: 100%; max-width: 480px; height: 2px; border: 0;" />
            </td>
          </tr>`;
  } else if (isFestive && conditionsRowHtml) {
    dividerBetweenOfferAndTerms = `          <tr>
            <td align="center" style="padding: 0 18px 2px 18px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
                <tr>
                  <td width="46%" valign="middle" style="font-size: 0; line-height: 0;">
                    <div${fRuleClsAttr} style="height: 1px; ${fRuleBgCss} font-size: 0; line-height: 0;">&nbsp;</div>
                  </td>
                  <td width="8%" align="center" valign="middle" style="padding: 0 6px; font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 1; color: ${paletteTokens.frostAccentHex};">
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

  // Праздничная шапка 480×18: прозрачный GIF в масштабе 1:1 по центру без сжатия на мобильных экранах
  let festiveTopGarlandRowHtml = '';
  if (isFestive) {
    const garlandUrl = forPreview
      ? (stateAdvent.assets.festiveGarland ? stateAdvent.assets.festiveGarland.dataUrl : '')
      : (stateAdvent.cdnUrls.festiveGarland.trim() || 'URL_GIF_ADVENT_FESTIVE_TOP_480x18');

    festiveTopGarlandRowHtml = `          <tr>
            <td align="center" height="18" style="height: 18px; padding: 0; font-size: 0; line-height: 0;">
              <div style="width: 100%; height: 18px; line-height: 18px; font-size: 1px; background-image: url('${garlandUrl}'); background-repeat: no-repeat; background-position: center top; background-size: 480px 18px; border-radius: ${innerRadius}px ${innerRadius}px 0 0;">&nbsp;</div>
            </td>
          </tr>\n`;
  }

  const mainCellPad = isFestive ? '6px 16px 15px 16px' : '18px 16px 16px 16px';
  const mainCellRadiusStyle = isFestive ? '' : ` border-radius: ${innerRadius}px ${innerRadius}px 0 0;`;

  const offerInnerTable = `        <table${surfClsAttr} role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bgHex}" style="width: 100%; border-collapse: separate !important; border-spacing: 0; ${bgCss}">
${festiveTopGarlandRowHtml}          <tr>
            <td align="center" style="padding: ${mainCellPad};${mainCellRadiusStyle}">
${badgeBlockHtml}              <div${titleClsAttr} style="font-family:'Roboto',Arial,sans-serif; font-size: 22px; line-height: 1.25; color: ${titleHex}; font-weight: 900; letter-spacing: 0.3px;">${safeTitle}</div>${subtitleBlockHtml}${promoBlockHtml}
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
      : (stateAdvent.cdnUrls.cardBorder.trim() || 'URL_GIF_ADVENT_CARD_200x200');

    offerCardOuterTd = `    <td bgcolor="${accentHex}" background="${cardBorderUrl}" style="padding: ${pad}px; border-radius: 16px; background-color: ${accentHex}; background-image: url('${cardBorderUrl}'); background-size: 100% 100%; background-position: center; background-repeat: no-repeat; box-shadow: 0 0 24px ${paletteTokens.glowShadow};">
      <div${surfClsAttr} style="${bgCss} border-radius: ${innerRadius}px; overflow: hidden;">
${offerInnerTable}
      </div>
    </td>`;
  }

  const connectorRowHtml = isFestive
    ? `  <tr>
    <td align="center" style="padding: 2px 0 3px 0; font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 12px; color: ${textAccentHex}; letter-spacing: 3px;">
      <span style="color: ${paletteTokens.frostAccentHex}; font-size: 8px;">&#8226;</span>${festiveMark}<span style="color: ${paletteTokens.frostAccentHex}; font-size: 8px;">&#8226;</span>
    </td>
  </tr>`
    : `  <tr>
    <td align="center" style="padding: 0; font-size: 0; line-height: 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto; border-collapse: separate !important; border-spacing: 0;">
        <tr>
          <td width="2" height="10" bgcolor="${accentHex}" style="width: 2px; height: 10px; ${surfaceBgStyle(accentHex, lockSurface)} font-size: 0; line-height: 0;">&nbsp;</td>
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
   5. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (<100 КБ КОНТРОЛЬ) И HTML-КОДА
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
      highlightRgb: hexToRgb(stateAdvent.highlightColor)
    };
    const profile = getSpeedProfile(stateAdvent.speedKey);
    const anim = {
      frameCount: profile.frames,
      glowStyle: stateAdvent.glowStyle,
      festiveDecor: stateAdvent.festiveDecor,
      festiveIcon: stateAdvent.festiveIcon
    };

    if (stateAdvent.subtype === 'spotlight') {
      const auraBytes = generatePerimeterShimmerGif(140, 140, 11, 11, colors, anim);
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
    } else if (stateAdvent.subtype === 'festive') {
      const garlandBytes = generateAdventFestiveGarland480x18Gif(colors, anim);
      const iconBytes = generateAdventFestiveIcon36Gif(colors, anim);
      stateAdvent.assets.festiveGarland = createManagedGifAsset(
        garlandBytes,
        `advent-festive-${stateAdvent.festiveDecor}-480x18.gif`,
        '480×18',
        'advent'
      );
      stateAdvent.assets.festiveIcon = createManagedGifAsset(
        iconBytes,
        `advent-festive-${stateAdvent.festiveIcon}-36x36.gif`,
        '36×36 → 18×18',
        'advent'
      );
      stateAdvent.assets.dayAura = null;
      stateAdvent.assets.divider = null;
      stateAdvent.assets.cardBorder = null;
      stateAdvent.assets.sparkle = null;
    } else {
      const borderBytes = generatePerimeterShimmerGif(200, 200, 6, 8, colors, anim);
      const spkBytes = generateAdventSparkle36Gif(colors, anim);
      stateAdvent.assets.cardBorder = createManagedGifAsset(
        borderBytes,
        'advent-card-200x200.gif',
        '200×200',
        'advent'
      );
      stateAdvent.assets.sparkle = createManagedGifAsset(
        spkBytes,
        'advent-sparkle-36x36.gif',
        '36×36 → 16×16',
        'advent'
      );
      stateAdvent.assets.dayAura = null;
      stateAdvent.assets.divider = null;
      stateAdvent.assets.festiveGarland = null;
      stateAdvent.assets.festiveIcon = null;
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
    if (!garland || !icon) return;
    updateAssetSummary(descEl, [garland, icon]);

    const garlandBorderCls = garland.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
    const iconBorderCls = icon.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

    dlArea.innerHTML = `
      <div class="space-y-2.5">
        <div class="bg-[#090A0D] border ${garlandBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-60 shrink-0">
            <div class="w-10 h-10 rounded-lg checkerboard border border-[#242735] overflow-hidden flex flex-col justify-between shrink-0" style="background-color: ${escapeHtmlText(stateAdvent.cardBgColor)};">
              <div class="w-full h-[14px]" style="background-image: url('${garland.dataUrl}'); background-repeat: no-repeat; background-position: center top; background-size: 374px 14px;"></div>
              <div class="pb-1.5 text-center text-[9px] font-bold text-white/75 mono">GIFT</div>
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(garland.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(garland.dims)} • ${formatAssetSizeHtml(garland)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="festiveGarland" value="${escapeHtmlText(stateAdvent.cdnUrls.festiveGarland)}" placeholder="CDN URL праздничной шапки 480×18 (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${garland.blobUrl}" download="${escapeHtmlText(garland.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>

        <div class="bg-[#090A0D] border ${iconBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-60 shrink-0">
            <div class="w-10 h-10 rounded-lg checkerboard border border-[#242735] flex items-center justify-center shrink-0">
              <img src="${icon.dataUrl}" alt="${escapeHtmlText(icon.filename)}" class="w-5 h-5" />
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(icon.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(icon.dims)} • ${formatAssetSizeHtml(icon)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="festiveIcon" value="${escapeHtmlText(stateAdvent.cdnUrls.festiveIcon)}" placeholder="CDN URL праздничной иконки 36×36 (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${icon.blobUrl}" download="${escapeHtmlText(icon.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>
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
              <img src="${spk.dataUrl}" alt="${escapeHtmlText(spk.filename)}" class="w-5 h-5" />
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(spk.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(spk.dims)} • ${formatAssetSizeHtml(spk)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-adv-cdn="sparkle" value="${escapeHtmlText(stateAdvent.cdnUrls.sparkle)}" placeholder="CDN URL искры у бейджа (https://...gif)" class="adv-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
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
  const code = buildAdventEmailHtml(false);
  const codeEl = document.getElementById('advHtmlCodeOutput');
  if (codeEl) {
    codeEl.textContent = code;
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
    durLabel.textContent = getSpeedProfile(stateAdvent.speedKey).fullCycleSec;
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
    || (stateAdvent.subtype === 'festive' && stateAdvent.assets.festiveGarland && stateAdvent.assets.festiveIcon);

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
   6. СИНХРОНИЗАЦИЯ КОНТРОЛОВ, ВЫПАДАЮЩЕГО МЕНЮ ПРЕСЕТОВ И СОБЫТИЙ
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
  syncSegmentedGroup('.adv-festive-decor-btn', 'data-adv-decor', stateAdvent.festiveDecor, 'adv-festive-decor-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-festive-icon-btn', 'data-adv-icon', stateAdvent.festiveIcon, 'adv-festive-icon-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-festive-snow-btn', 'data-adv-snow', stateAdvent.festiveSnow, 'adv-festive-snow-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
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

  // Festive: верхний декор, иконка и режим снега дат
  document.querySelectorAll('.adv-festive-decor-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildAdventGifs.cancel();
      stateAdvent.festiveDecor = sanitizeEnum(btn.getAttribute('data-adv-decor'), VALID_FESTIVE_DECORS, 'lights');
      syncAdventControlsFromState();
      rebuildAdventGifsAndRender();
    });
  });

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

  // Обёртка HTML и копирование
  document.querySelectorAll('.adv-wrap-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateAdvent.wrapMode = sanitizeEnum(btn.getAttribute('data-adv-wrap'), VALID_WRAPS, 'trtd');
      syncAdventControlsFromState();
      updateAdventCodeOutput();
      saveAdventState();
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
   7. ПУБЛИЧНЫЙ КОНТРАКТ МОДУЛЯ ВКЛАДКИ (adventTab)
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
      || (nextSub === 'festive' && (!stateAdvent.assets.festiveGarland || !stateAdvent.assets.festiveIcon));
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
