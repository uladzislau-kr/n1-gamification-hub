/**
 * tab-advent.js — Модуль «Адвент-календарь» (Email Studio)
 * Анимированный email-блок ежедневных акций (Customer.io / Gmail Dark Mode / Apple Mail):
 *   - Верхняя лента дат: 5 дней (-2, -1, Сегодня, +1, +2) или 3 дня (Вчера, Сегодня, Завтра)
 *     с чётким визуальным разделением прошедших (✓), активного сегодняшнего и будущих закрытых дней
 *   - Карточка сегодняшнего оффера (бейдж, заголовок, подзаголовок, опциональный промокод)
 *     + структурированный блок условий оффера (до 3 ключевых параметров + текстовая сноска правил)
 * Подтипы (20 FPS, delayCs = 5, все GIF < 100 КБ):
 *   1. spotlight — «Сияние даты» (advent-day-aura-140x140.gif на активной дате + advent-divider-480x2.gif)
 *   2. showcase  — «Витрина оффера» (advent-card-200x200.gif вокруг карточки + advent-sparkle-36x36.gif у бейджа)
 *   3. festive   — «Festive» (Прозрачная Retina 2x 8-битная шапка repeat-x, адаптирующаяся к инверсии Dark Mode:
 *                  пушистый еловый лапник 320×52 → 160×26px с 4-цветными лампочками / нить с огоньками 320×44 → 160×22px /
 *                  3D-сугробы 320×40 → 160×20px с сосульками и инеем / чистый сатиновый кант 320×40 → 160×20px
 *                  + регулятор яркости гирлянды + праздничная иконка 36×36 у бейджа + снежные сугробы на датах)
 * Dark Mode & Кросс-клиентская защита:
 *   - border-collapse: separate !important; на всех таблицах со скруглениями (защита от глобального CSS в Retrobet).
 *   - Умная поверхность по пресету: при lockDarkSurface = true (RollXO, Jet4bet) удерживает тёмный фон через
 *     linear-gradient(#hex, #hex); при lockDarkSurface = false (остальные 15 проектов) — сплошные проектные HEX
 *     без градиентного лока для синхронной адаптации с родительским письмом в Gmail.
 * Экспорт: adventTab (контракт вкладки для index.html)
 */

import {
  PureGifEncoder,
  quantizeRgbaFrames,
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
const VALID_PREVIEW_THEMES = ['base', 'dark'];
const REMOVED_LEGACY_BG_HEXES = new Set(['#19162B', '#132226', '#1F1724']);

const SPEED_PROFILES = {
  calm: { frames: 54, fullCycleSec: '5.4с', subCycleSec: '2.7с', label: 'Спокойно' },
  mid:  { frames: 40, fullCycleSec: '4.0с', subCycleSec: '2.0с', label: 'Умеренно' },
  fast: { frames: 28, fullCycleSec: '2.8с', subCycleSec: '1.4с', label: 'Динамично' }
};

const MONTHS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTHS_RU = ['ЯНВ', 'ФЕВ', 'МАР', 'АПР', 'МАЙ', 'ИЮН', 'ИЮЛ', 'АВГ', 'СЕН', 'ОКТ', 'НОЯ', 'ДЕК'];

// Четыре самостоятельных праздничных цвета лампочек (контрастируют с любым брендом на тёмном и светлом фоне)
const GARLAND_BULB_THEMES = [
  {
    // Тёплое рождественское золото
    glassDark: [132, 74, 12],
    glassMid: [245, 166, 24],
    haloRgb: [252, 178, 38],
    coreRgb: [255, 250, 218]
  },
  {
    // Ягодный рубиновый
    glassDark: [128, 18, 44],
    glassMid: [238, 46, 84],
    haloRgb: [248, 68, 102],
    coreRgb: [255, 230, 236]
  },
  {
    // Изумрудный хвойный
    glassDark: [12, 96, 66],
    glassMid: [18, 188, 128],
    haloRgb: [36, 212, 148],
    coreRgb: [224, 255, 242]
  },
  {
    // Морозный ледяной голубой
    glassDark: [14, 84, 138],
    glassMid: [38, 176, 242],
    haloRgb: [64, 198, 255],
    coreRgb: [232, 249, 255]
  }
];

function getFestiveGarlandMeta(decorMode) {
  if (decorMode === 'lights') {
    return {
      width: 320,
      height: 52,
      cssHeight: 26,
      rawDims: '320×52',
      dimsLabel: '320×52 → 160×26',
      filename: 'advent-festive-lights-320x52.gif',
      placeholder: 'URL_GIF_ADVENT_FESTIVE_TOP_320x52',
      mainTopPad: 4,
      thumbH: 18
    };
  }
  if (decorMode === 'bulbs') {
    return {
      width: 320,
      height: 44,
      cssHeight: 22,
      rawDims: '320×44',
      dimsLabel: '320×44 → 160×22',
      filename: 'advent-festive-bulbs-320x44.gif',
      placeholder: 'URL_GIF_ADVENT_FESTIVE_TOP_320x44',
      mainTopPad: 4,
      thumbH: 16
    };
  }
  if (decorMode === 'cane') {
    return {
      width: 320,
      height: 40,
      cssHeight: 20,
      rawDims: '320×40',
      dimsLabel: '320×40 → 160×20',
      filename: 'advent-festive-cane-320x40.gif',
      placeholder: 'URL_GIF_ADVENT_FESTIVE_TOP_320x40',
      mainTopPad: 2,
      thumbH: 15
    };
  }
  return {
    width: 320,
    height: 40,
    cssHeight: 20,
    rawDims: '320×40',
    dimsLabel: '320×40 → 160×20',
    filename: 'advent-festive-frost-320x40.gif',
    placeholder: 'URL_GIF_ADVENT_FESTIVE_TOP_320x40',
    mainTopPad: 6,
    thumbH: 15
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
 * 256-цветная прозрачная палитра для праздничных иконок 36×36 (index 0 = прозрачный):
 *   - 1..64:    морозный жемчуг и чистый снег (для снежинки, ленты и снежных кромок)
 *   - 65..144:  фирменный градиент borderDark -> accent -> shimmer -> белый
 *   - 145..204: благородная хвоя (глубокий еловый -> изумрудный -> снежный кончик)
 *   - 205..255: highlight -> золотистый/светлый блик для банта, звезды и огоньков
 */
function buildFestiveIconPalette(colors) {
  const palette = new Array(256);
  palette[0] = [0, 0, 0];

  const frostEdge = lerpColor(colors.cardBgRgb, [138, 178, 222], 0.78);
  const frostTint = lerpColor([178, 212, 246], colors.accentRgb, 0.18);
  const snowSoft = [232, 243, 255];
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

  const darkEdge = lerpColor(colors.cardBgRgb, colors.borderDarkRgb, 0.88);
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
  const branchPos = radius * 0.56;
  const branchLen = radius * 0.34;

  for (let a = 0; a < 3; a++) {
    const along = axes[a][0];
    const perp = axes[a][1];
    const absAlong = Math.abs(along);

    if (absAlong <= radius) {
      const taper = 0.86 * (1 - 0.52 * (absAlong / radius));
      const armVal = clamp01(1 - perp / Math.max(0.35, taper));
      if (armVal > best) best = armVal;
    }

    // Боковые веточки-шевроны снежинки под 60°
    const relAlong = absAlong - branchPos;
    if (relAlong >= -0.8 && relAlong <= branchLen + 0.8) {
      const chevDist = Math.abs(perp - relAlong * 0.85);
      const chevSpan = clamp01(1 - Math.max(0, perp - branchLen) / 0.9);
      const chevVal = clamp01(1 - chevDist / 0.68) * chevSpan * 0.85;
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

/**
 * Отрисовывает одну объёмную еловую хвоинку (или черешок ветки) с цилиндрической 3D-светотенью
 * в Premultiplied RGBA буфер (без примеси цвета фона карточки — для чистого прозрачного края).
 */
function drawCylindricalNeedle(bufPR, bufPG, bufPB, bufA, W, H, ax, ay, bx, by, baseHalfThk, darkRgb, midRgb, litRgb, opacity = 1) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 0.04) return;
  const len = Math.sqrt(lenSq);

  // Нормаль всегда направлена к верхней (освещённой) грани хвоинки
  let nx = -vy / len;
  let ny = vx / len;
  if (ny > 0) {
    nx = -nx;
    ny = -ny;
  }

  const pad = baseHalfThk + 1.2;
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
      const localHalfThk = baseHalfThk * (1 - 0.46 * h * h);

      if (dist <= localHalfThk + 0.6) {
        const cov = clamp01((localHalfThk + 0.6 - dist) / 0.8) * opacity;
        if (cov <= 0.01) continue;

        const sideVal = clamp01(0.5 + 0.5 * ((ox * nx + oy * ny) / Math.max(0.32, localHalfThk)));
        let cRgb;
        if (sideVal < 0.46) {
          cRgb = lerpColor(darkRgb, midRgb, sideVal / 0.46);
        } else {
          const hiT = clamp01(((sideVal - 0.46) / 0.54) * 0.82 + h * 0.24);
          cRgb = lerpColor(midRgb, litRgb, hiT);
        }

        const wx = ((px % W) + W) % W;
        const idx = py * W + wx;
        const inv = 1 - cov;
        bufPR[idx] = bufPR[idx] * inv + cRgb[0] * cov;
        bufPG[idx] = bufPG[idx] * inv + cRgb[1] * cov;
        bufPB[idx] = bufPB[idx] * inv + cRgb[2] * cov;
        bufA[idx] = bufA[idx] * inv + cov;
      }
    }
  }
}

/**
 * Отрисовывает пушистую еловую лапку (веточку из 11 объёмных расходящихся хвоинок и древесного побега),
 * чтобы хвоя гирлянды имела крупный органичный силуэт и отлично читалась на мобильных экранах.
 */
function drawSpruceSprigCluster(bufPR, bufPG, bufPB, bufA, W, H, sx, sy, dirAng, sprigLen, needleHalfThk, paletteSet) {
  const cosD = Math.cos(dirAng);
  const sinD = Math.sin(dirAng);
  const ex = sx + cosD * sprigLen;
  const ey = sy + sinD * sprigLen;

  // Тёплый древесный черешок внутри основания еловой лапки
  drawCylindricalNeedle(
    bufPR, bufPG, bufPB, bufA, W, H,
    sx, sy,
    sx + cosD * (sprigLen * 0.68), sy + sinD * (sprigLen * 0.68),
    0.85,
    [46, 28, 16], [84, 54, 32], [112, 74, 46],
    0.88
  );

  // Боковые пары хвоинок (сначала нижние/задние, затем верхние освещённые)
  const stations = [0.06, 0.26, 0.46, 0.66, 0.84];
  for (let side = 1; side >= -1; side -= 2) {
    for (let k = 0; k < stations.length; k++) {
      const t = stations[k];
      const ox = sx + cosD * (sprigLen * t);
      const oy = sy + sinD * (sprigLen * t);
      const nLen = sprigLen * (0.76 - 0.24 * t);
      const spread = (0.64 - 0.14 * t) * side;
      const nAng = dirAng + spread;
      const isUpperSide = Math.sin(nAng) < Math.sin(dirAng);

      drawCylindricalNeedle(
        bufPR, bufPG, bufPB, bufA, W, H,
        ox, oy,
        ox + Math.cos(nAng) * nLen, oy + Math.sin(nAng) * nLen,
        needleHalfThk * (1 - 0.12 * t),
        paletteSet.dark,
        isUpperSide ? paletteSet.midLit : paletteSet.mid,
        isUpperSide ? paletteSet.lit : paletteSet.midLit,
        0.96
      );
    }
  }

  // Верхушечная центральная хвоинка лапки
  drawCylindricalNeedle(
    bufPR, bufPG, bufPB, bufA, W, H,
    sx + cosD * (sprigLen * 0.58), sy + sinD * (sprigLen * 0.58),
    ex + cosD * (sprigLen * 0.24), ey + sinD * (sprigLen * 0.24),
    needleHalfThk * 0.92,
    paletteSet.dark, paletteSet.midLit, paletteSet.lit,
    0.98
  );
}

/**
 * Кодирует серию true-RGB кадров с прозрачным фоном в 8-битный GIF89a (255 цветов + прозрачный индекс 0,
 * Disposal Method 2), чтобы праздничная шапка чисто отображалась на любом фоне карточки и при инверсии Gmail.
 */
function encodeTransparentTrueRgbFrames(framesRgba, width, height, rameDelayCs = ADVENT_FRAME_DELAY_CS) {
  const { palette, mapRgbToIndex } = quantizeRgbaFrames(framesRgba, true, 256);
  palette[0] = [0, 0, 0];

  const encoder = new PureGifEncoder(width, height, palette, {
    delayCs: ADVENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0,
    colorDepth: 8
  });

  const pixelCount = width * height;
  const indexed = new Uint8Array(pixelCount);

  for (let f = 0; f < framesRgba.length; f++) {
    const data = framesRgba[f];
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
      if (data[p + 3] < 128) {
        indexed[i] = 0;
      } else {
        indexed[i] = mapRgbToIndex(data[p], data[p + 1], data[p + 2]);
      }
    }
    encoder.addFrame(indexed);
  }

  return encoder.finish();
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

function generateAdventDivider480x2Gif(colors, anim) {
  const W = 480;
  const H = 2;
  const frameCount = anim.frameCount;
  const subtleLineRgb = lerpColor(colors.cardBgRgb, [255, 255, 255], 0.14);
  const palette = buildGradientPalette([
    { pos: 0.00, rgb: subtleLineRgb },
    { pos: 0.48, rgb: colors.accentRgb },
    { pos: 1.00, rgb: colors.shimmerRgb }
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
      const ambientTaper = Math.max(0, 1 - distFromCenter * 1.85) * 0.12;
      const val = clamp01(ambientTaper + waveSum * 0.62 + centerCore);
      const pIdx = 1 + Math.min(254, Math.round(val * 254));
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
 * Генератор прозрачной Retina 2x 8-битной (255 цветов + прозрачный индекс 0) праздничной шапки (`repeat-x`, `center top`):
 *   - 'lights': 320×52 → 160×26px — объёмный пушистый еловый лапник из перекрывающихся веточек-лапок
 *               с 3D-светотенью хвоинок, цоколями, 4-цветными стеклянными лампочками и настройкой яркости
 *   - 'bulbs':  320×44 → 160×22px — изящная двойная хвойно-зелёная нить с чередующимися по высоте
 *               разноцветными праздничными огоньками (контрастными к любому бренду) и настройкой яркости
 *   - 'frost':  320×40 → 160×20px — двухслойные 3D-сугробы, полупрозрачные сосульки и мерцающий иней
 *   - 'cane':   320×40 → 160×20px — бесшовный 2x сатиновый кант с бегущим бликом (без кристаллов под лентой)
 */
function generateAdventFestiveGarlandRetinaGif(colors, anim) {
  const decorMode = anim.festiveDecor || 'lights';
  const meta = getFestiveGarlandMeta(decorMode);
  const W = meta.width;
  const H = meta.height;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;

  const rawBright = typeof anim.festiveBrightness === 'number' ? anim.festiveBrightness : 100;
  const bFactor = Math.max(0.4, Math.min(1.5, rawBright / 100));

  // Premultiplied RGBA буферы (без примеси фона карточки — для идеально чистого края на любом фоне)
  const staticPR = new Float32Array(W * H);
  const staticPG = new Float32Array(W * H);
  const staticPB = new Float32Array(W * H);
  const staticA = new Float32Array(W * H);

  const framePR = new Float32Array(W * H);
  const framePG = new Float32Array(W * H);
  const framePB = new Float32Array(W * H);
  const frameA = new Float32Array(W * H);

  const blendPixel = (bufPR, bufPG, bufPB, bufA, idx, r, g, b, alpha) => {
    const a = clamp01(alpha);
    if (a <= 0.004) return;
    const inv = 1 - a;
    bufPR[idx] = bufPR[idx] * inv + r * a;
    bufPG[idx] = bufPG[idx] * inv + g * a;
    bufPB[idx] = bufPB[idx] * inv + b * a;
    bufA[idx] = bufA[idx] * inv + a;
  };

  // Подсвечивает только уже нарисованные поверхности (хвою, провод, снег, сосульки, кант), не закрашивая пустой воздух
  const addLightOnSurface = (bufPR, bufPG, bufPB, bufA, idx, lr, lg, lb, strength) => {
    const dstA = bufA[idx];
    if (dstA <= 0.02 || strength <= 0.004) return;
    const s = clamp01(strength);
    const maxV = 255 * dstA;
    bufPR[idx] = Math.min(maxV, bufPR[idx] + (maxV - bufPR[idx]) * (lr / 255) * s);
    bufPG[idx] = Math.min(maxV, bufPG[idx] + (maxV - bufPG[idx]) * (lg / 255) * s);
    bufPB[idx] = Math.min(maxV, bufPB[idx] + (maxV - bufPB[idx]) * (lb / 255) * s);
  };

  // Рисует чёткие световые лучи звезды: мягко осветляет геометрию под собой и выводит чистый луч в прозрачный воздух
  const drawStarRayPixel = (bufPR, bufPG, bufPB, bufA, idx, edgeRgb, coreRgb, stVal, power) => {
    if (stVal <= 0.08 || power <= 0.04) return;
    const norm = clamp01(stVal / 0.50);
    const surfAmt = clamp01(norm * power * 0.85);
    if (bufA[idx] > 0.02) {
      addLightOnSurface(bufPR, bufPG, bufPB, bufA, idx, coreRgb[0], coreRgb[1], coreRgb[2], surfAmt);
    }
    if (bufA[idx] < 0.98 && power > 0.22) {
      const airCov = clamp01(((stVal - 0.14) / 0.22) * clamp01((power - 0.18) / 0.55));
      if (airCov > 0.02) {
        const rayRgb = lerpColor(edgeRgb, coreRgb, clamp01(norm * (0.45 + 0.55 * power)));
        const openAir = (1 - bufA[idx]) * airCov;
        bufPR[idx] += rayRgb[0] * openAir;
        bufPG[idx] += rayRgb[1] * openAir;
        bufPB[idx] += rayRgb[2] * openAir;
        bufA[idx] += openAir;
      }
    }
  };

  const wireY = new Float32Array(W);
  const secWireY = new Float32Array(W);
  const frontSnowH = new Float32Array(W);
  const backSnowH = new Float32Array(W);
  const bulbs = [];
  const icicles = [];
  const snowGlints = [];
  const frostCrystals = [];

  if (decorMode === 'lights') {
    for (let x = 0; x < W; x++) {
      const swagU = ((x % 160) / 160) - 0.5;
      wireY[x] = 8.4 + (1 - 4 * swagU * swagU) * 10.2;
    }

    // 1. Густая теневая основа хвои вдоль фестонов (придаёт ветви плотную массу без просветов)
    for (let x = 0; x < W; x++) {
      const wy = wireY[x];
      const swagU = ((x % 160) / 160) - 0.5;
      const knotDist = periodicDeltaX(x, 0, 160);
      const knotFullness = Math.exp(-(knotDist * knotDist) / 150) * 1.5;
      const bellyFullness = (1 - 4 * swagU * swagU) * 1.1;
      const tuftWave = 0.65 * Math.sin((x / W) * tau * 20) + 0.45 * Math.cos((x / W) * tau * 34 + 0.8);
      const coreRad = 4.8 + knotFullness + bellyFullness + tuftWave * 0.5;

      const y0 = Math.max(0, Math.floor(wy - coreRad - 1));
      const y1 = Math.min(H - 1, Math.ceil(wy + coreRad + 1));
      for (let y = y0; y <= y1; y++) {
        const dist = Math.abs(y - wy);
        if (dist <= coreRad + 0.6) {
          const cov = clamp01((coreRad + 0.6 - dist) / 1.4) * 0.94;
          const upLight = clamp01(1 - (y - (wy - coreRad)) / (coreRad * 2));
          const cr = 9 + upLight * 13;
          const cg = 31 + upLight * 34;
          const cb = 21 + upLight * 22;
          blendPixel(staticPR, staticPG, staticPB, staticA, y * W + x, cr, cg, cb, cov);
        }
      }
    }

    const backPinePalette = {
      dark: [8, 29, 19],
      mid: [18, 64, 42],
      midLit: [30, 96, 62],
      lit: [52, 138, 90]
    };
    const frontPinePalette = {
      dark: [12, 42, 28],
      mid: [28, 94, 60],
      midLit: [48, 138, 88],
      lit: [94, 196, 134]
    };

    // 2. Двухслойная укладка крупных пушистых еловых лапок (от узлов крепления к центру прогиба гирлянды)
    const stationOffsets = [10, 22, 34, 46, 58, 70];
    for (let arch = 0; arch < 2; arch++) {
      const archBaseX = arch * 160;

      for (let st = 0; st < stationOffsets.length; st++) {
        const off = stationOffsets[st];
        const leftX = archBaseX + off;
        const rightX = archBaseX + 160 - off;
        const slopeL = Math.atan2(wireY[(leftX + 4) % W] - wireY[(leftX - 4 + W) % W], 8);
        const slopeR = Math.atan2(wireY[(rightX - 4 + W) % W] - wireY[(rightX + 4) % W], 8);

        drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, leftX, wireY[leftX] - 1.2, slopeL - 0.34, 14.5, 1.38, backPinePalette);
        drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, leftX, wireY[leftX] + 1.4, slopeL + 0.42, 15.2, 1.42, backPinePalette);

        drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, rightX, wireY[rightX] - 1.2, Math.PI - slopeR + 0.34, 14.5, 1.38, backPinePalette);
        drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, rightX, wireY[rightX] + 1.4, Math.PI - slopeR - 0.42, 15.2, 1.42, backPinePalette);
      }

      for (let st = 0; st < stationOffsets.length; st++) {
        const off = stationOffsets[st] - 4;
        const leftX = archBaseX + off;
        const rightX = archBaseX + 160 - off;
        const slopeL = Math.atan2(wireY[(leftX + 4) % W] - wireY[(leftX - 4 + W) % W], 8);
        const slopeR = Math.atan2(wireY[(rightX - 4 + W) % W] - wireY[(rightX + 4) % W], 8);
        const wiggle = (st % 2 === 0 ? 1 : -1) * 0.14;

        drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, leftX, wireY[leftX] + 0.2, slopeL + 0.08 + wiggle, 14.2, 1.34, frontPinePalette);
        drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, rightX, wireY[rightX] + 0.2, Math.PI - slopeR - 0.08 - wiggle, 14.2, 1.34, frontPinePalette);
      }

      const bellyX = archBaseX + 80;
      const bellyY = wireY[bellyX];
      drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, bellyX - 7, bellyY + 0.4, 0.24, 13.0, 1.32, frontPinePalette);
      drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, bellyX + 7, bellyY + 0.4, Math.PI - 0.24, 13.0, 1.32, frontPinePalette);

      const knotX = archBaseX;
      const knotY = wireY[knotX];
      drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, knotX - 2, knotY - 0.4, 0.36, 14.4, 1.36, frontPinePalette);
      drawSpruceSprigCluster(staticPR, staticPG, staticPB, staticA, W, H, knotX + 2, knotY - 0.4, Math.PI - 0.36, 14.4, 1.36, frontPinePalette);
    }

    // 3. 8 стеклянных лампочек с цоколями, органично утопленными под верхние иголки лапника
    const bulbXs = [0, 40, 80, 120, 160, 200, 240, 280];
    const colorOrder = [2, 1, 0, 3, 0, 1, 2, 3];

    for (let i = 0; i < bulbXs.length; i++) {
      const bx = bulbXs[i];
      const wy = wireY[bx];
      const isKey = bx === 160 || bx === 80 || bx === 240;
      const theme = GARLAND_BULB_THEMES[colorOrder[i]];
      const cy = wy + (isKey ? 9.4 : 8.9);

      bulbs.push({
        x: bx,
        wireY: wy,
        cy,
        ry: isKey ? 5.0 : 4.65,
        maxRx: isKey ? 3.7 : 3.45,
        haloR: isKey ? 14.6 : 13.0,
        rayR: isKey ? 8.8 : 7.6,
        theme,
        phaseShift: (i / 8) * 0.75 + (i % 2) * 0.28
      });

      const capCy = wy + 4.3;
      for (let y = Math.max(0, Math.floor(capCy - 3)); y <= Math.min(H - 1, Math.ceil(capCy + 3)); y++) {
        for (let dx = -3; dx <= 3; dx++) {
          const wx = (bx + dx + W) % W;
          const dCap = sdRoundBox(dx, y, 0, capCy, 2.15, 1.65, 0.7);
          if (dCap <= 0.45) {
            const cov = clamp01((0.45 - dCap) / 0.8);
            const cyl = clamp01(1 - Math.abs(dx - (-0.45)) / 2.6);
            const mr = 38 + cyl * 80;
            const mg = 46 + cyl * 86;
            const mb = 52 + cyl * 92;
            blendPixel(staticPR, staticPG, staticPB, staticA, y * W + wx, mr, mg, mb, cov);
          }
        }
      }

      drawCylindricalNeedle(
        staticPR, staticPG, staticPB, staticA, W, H,
        bx - 4.5, wy + 1.2, bx - 0.4, capCy + 0.4,
        1.18, frontPinePalette.dark, frontPinePalette.midLit, frontPinePalette.lit, 0.94
      );
      drawCylindricalNeedle(
        staticPR, staticPG, staticPB, staticA, W, H,
        bx + 4.5, wy + 1.2, bx + 0.4, capCy + 0.4,
        1.18, frontPinePalette.dark, frontPinePalette.midLit, frontPinePalette.lit, 0.94
      );
    }
  } else if (decorMode === 'bulbs') {
    // РЕЖИМ «ОГОНЬКИ» (320×44 → 160×22px): тонкая тёмно-графитовая нить + 8 чередующихся ювелирных огоньков
    const fairyThemes = [
      {
        // 0: Сапфировый лёд (как на референсе)
        offDark: [20, 44, 96],
        offMid: [44, 96, 188],
        coronaEdge: [56, 138, 252],
        coronaMid: [142, 206, 255],
        coreRgb: [248, 253, 255]
      },
      {
        // 1: Тёплое шампанское золото
        offDark: [92, 60, 20],
        offMid: [172, 120, 42],
        coronaEdge: [245, 168, 44],
        coronaMid: [255, 224, 144],
        coreRgb: [255, 253, 242]
      },
      {
        // 2: Алмазный серебристый жемчуг (как белые огни на референсе)
        offDark: [58, 70, 94],
        offMid: [118, 138, 172],
        coronaEdge: [160, 194, 238],
        coronaMid: [226, 241, 255],
        coreRgb: [255, 255, 255]
      },
      {
        // 3: Праздничный ягодный рубин
        offDark: [96, 22, 46],
        offMid: [176, 44, 82],
        coronaEdge: [242, 68, 112],
        coronaMid: [255, 158, 184],
        coreRgb: [255, 244, 248]
      }
    ];

    // 4 плавных провисания провода между верхними точками подвеса (x = 20, 100, 180, 260)
    for (let x = 0; x < W; x++) {
      const rel = (x - 20 + W) % W;
      const archIdx = Math.floor(rel / 80);
      const u = (rel % 80) / 80;
      const sagDepth = (archIdx % 2 === 0) ? 8.4 : 6.8;
      wireY[x] = 5.4 + sagDepth * (4 * u * (1 - u));

      const u2 = ((x - 60 + W) % 80) / 80;
      secWireY[x] = 3.8 + 4.2 * (4 * u2 * (1 - u2));
    }

    const renderThinCord = (curveArr, halfThk, darkC, midC, litC, opacity) => {
      for (let x = 0; x < W; x++) {
        const cy = curveArr[x];
        const slope = (curveArr[(x + 1) % W] - curveArr[(x - 1 + W) % W]) * 0.5;
        const perpScale = 1 / Math.sqrt(1 + slope * slope);
        const spanY = (halfThk + 0.75) / perpScale;
        const y0 = Math.max(0, Math.floor(cy - spanY));
        const y1 = Math.min(H - 1, Math.ceil(cy + spanY));

        for (let y = y0; y <= y1; y++) {
          const signedPerp = (y - cy) * perpScale;
          const dist = Math.abs(signedPerp);
          if (dist <= halfThk + 0.55) {
            const cov = clamp01((halfThk + 0.55 - dist) / 0.75) * opacity;
            const lightT = clamp01(0.5 - signedPerp / (2.0 * halfThk));
            const cRgb = lightT < 0.48
              ? lerpColor(darkC, midC, lightT / 0.48)
              : lerpColor(midC, litC, (lightT - 0.48) / 0.52);
            blendPixel(staticPR, staticPG, staticPB, staticA, y * W + x, cRgb[0], cRgb[1], cRgb[2], cov);
          }
        }
      }
    };

    // Тонкий деликатный тёмно-графитовый провод (без зелёного оттенка ветки)
    renderThinCord(secWireY, 0.58, [32, 36, 48], [50, 56, 70], [76, 84, 102], 0.78);
    renderThinCord(wireY, 0.78, [36, 40, 52], [60, 66, 82], [92, 100, 122], 0.92);

    const bulbXs = [20, 60, 100, 140, 180, 220, 260, 300];
    const themeOrder = [2, 0, 1, 3, 0, 1, 3, 2];
    const phaseOrder = [0.00, 0.38, 0.72, 0.16, 0.54, 0.86, 0.28, 0.64];
    const cycleOrder = [1, 1, 1, 1, 1, 1, 1, 1];

    for (let i = 0; i < bulbXs.length; i++) {
      const bx = bulbXs[i];
      const wy = wireY[bx];
      const isLow = (i % 2) === 1;
      const theme = fairyThemes[themeOrder[i]];
      const capCy = wy + (isLow ? 1.9 : 1.5);
      const cy = capCy + (isLow ? 4.2 : 3.6);

      // Миниатюрный тёмно-металлический подвес и цоколь патрона
      drawCylindricalNeedle(
        staticPR, staticPG, staticPB, staticA, W, H,
        bx, wy, bx, capCy + 0.4,
        0.72, [36, 40, 52], [62, 68, 84], [96, 104, 124], 0.94
      );

      for (let y = Math.max(0, Math.floor(capCy - 2)); y <= Math.min(H - 1, Math.ceil(capCy + 2)); y++) {
        for (let dx = -3; dx <= 3; dx++) {
          const wx = (bx + dx + W) % W;
          const dCap = sdRoundBox(dx, y, 0, capCy, 1.65, 1.2, 0.5);
          if (dCap <= 0.42) {
            const cov = clamp01((0.42 - dCap) / 0.75);
            const cyl = clamp01(1 - Math.abs(dx - (-0.4)) / 2.1);
            blendPixel(
              staticPR, staticPG, staticPB, staticA,
              y * W + wx,
              44 + cyl * 72, 48 + cyl * 76, 60 + cyl * 82,
              cov
            );
          }
        }
      }

      bulbs.push({
        x: bx,
        wireY: wy,
        cy,
        glassRx: isLow ? 2.75 : 2.40,
        glassRy: isLow ? 3.35 : 2.95,
        coronaMaxR: isLow ? 7.2 : 6.0,
        rayMaxR: isLow ? 12.2 : 10.2,
        theme,
        phaseShift: phaseOrder[i],
        cycles: cycleOrder[i]
      });
    }
  } else if (decorMode === 'frost') {
    // РЕЖИМ «СНЕГ И ИНЕЙ» (320×40 → 160×20px) — на прозрачном фоне
    const frontMounds = [
      { x: 0, amp: 4.8, sigmaSq: 460 },
      { x: 74, amp: 3.8, sigmaSq: 380 },
      { x: 160, amp: 5.6, sigmaSq: 520 },
      { x: 246, amp: 3.8, sigmaSq: 380 }
    ];
    const backMounds = [
      { x: 38, amp: 5.2, sigmaSq: 440 },
      { x: 116, amp: 4.9, sigmaSq: 420 },
      { x: 204, amp: 4.9, sigmaSq: 420 },
      { x: 282, amp: 5.2, sigmaSq: 440 }
    ];

    for (let x = 0; x < W; x++) {
      let fh = 5.4;
      for (let m = 0; m < frontMounds.length; m++) {
        const md = frontMounds[m];
        const dx = periodicDeltaX(x, md.x, W);
        fh += md.amp * Math.exp(-(dx * dx) / md.sigmaSq);
      }
      let bh = 7.4;
      for (let m = 0; m < backMounds.length; m++) {
        const md = backMounds[m];
        const dx = periodicDeltaX(x, md.x, W);
        bh += md.amp * Math.exp(-(dx * dx) / md.sigmaSq);
      }
      frontSnowH[x] = fh;
      backSnowH[x] = Math.max(fh + 0.4, bh);
    }

    const icicleDefs = [
      { x: 22, len: 8.5, hw: 2.1 },
      { x: 30, len: 13.5, hw: 2.5 },
      { x: 92, len: 10.5, hw: 2.2 },
      { x: 100, len: 15.5, hw: 2.7 },
      { x: 152, len: 10.0, hw: 2.2 },
      { x: 160, len: 16.5, hw: 2.8 },
      { x: 168, len: 11.0, hw: 2.2 },
      { x: 220, len: 15.0, hw: 2.6 },
      { x: 228, len: 9.5, hw: 2.1 },
      { x: 290, len: 13.0, hw: 2.4 }
    ];

    for (let ic = 0; ic < icicleDefs.length; ic++) {
      const def = icicleDefs[ic];
      const rootY = backSnowH[def.x] - 1.2;
      const tipY = rootY + def.len;
      icicles.push({ x: def.x, rootY, tipY, len: def.len, hw: def.hw });

      const yStart = Math.max(0, Math.floor(rootY));
      const yEnd = Math.min(H - 1, Math.ceil(tipY + 1));
      const xSpan = Math.ceil(def.hw + 2);

      for (let y = yStart; y <= yEnd; y++) {
        const prog = clamp01((y - rootY) / def.len);
        const rib = 1 + 0.08 * Math.sin(prog * Math.PI * 5);
        const curHw = Math.max(0.32, def.hw * Math.pow(1 - prog, 0.78) * rib);

        for (let dx = -xSpan; dx <= xSpan; dx++) {
          const adx = Math.abs(dx);
          if (adx <= curHw + 0.75 && y <= tipY + 0.6) {
            const wx = (def.x + dx + W) % W;
            const covX = clamp01((curHw + 0.75 - adx) / 0.85);
            const covY = clamp01((tipY + 0.6 - y) / 0.9);
            const cov = covX * covY * (0.92 - prog * 0.14);

            const nx = dx / Math.max(0.4, curHw);
            let ir, ig, ib;
            if (nx < -0.15) {
              ir = 242; ig = 250; ib = 255;
            } else if (nx < 0.35) {
              ir = 162; ig = 206; ib = 242;
            } else {
              ir = 104; ig = 152; ib = 198;
            }
            blendPixel(staticPR, staticPG, staticPB, staticA, y * W + wx, ir, ig, ib, cov);
          }
        }
      }
    }

    for (let x = 0; x < W; x++) {
      const fh = frontSnowH[x];
      const bh = backSnowH[x];
      const maxH = Math.min(H - 1, Math.ceil(bh + 1));

      for (let y = 0; y <= maxH; y++) {
        const idx = y * W + x;

        if (y <= bh + 0.65 && y > fh - 0.6) {
          const covB = clamp01((bh + 0.65 - y) / 0.95);
          const distLipB = clamp01((bh - y) / 2.6);
          const creaseUnderFront = clamp01((y - fh) / 2.2);
          const shadeB = Math.min(distLipB, 0.35 + 0.65 * creaseUnderFront);
          const sr = 148 + shadeB * 92;
          const sg = 180 + shadeB * 66;
          const sb = 214 + shadeB * 38;
          blendPixel(staticPR, staticPG, staticPB, staticA, idx, sr, sg, sb, covB);
        }

        if (y <= fh + 0.65) {
          const covF = clamp01((fh + 0.65 - y) / 0.90);
          const distLipF = clamp01((fh - y) / 2.8);
          const topSun = clamp01(1 - y / 3.2);
          let sr = 164 + distLipF * 82 + topSun * 12;
          let sg = 194 + distLipF * 56 + topSun * 8;
          let sb = 224 + distLipF * 30 + topSun * 4;
          sr = Math.min(255, sr);
          sg = Math.min(255, sg);
          sb = Math.min(255, sb);
          blendPixel(staticPR, staticPG, staticPB, staticA, idx, sr, sg, sb, covF);
        }
      }
    }

    const glintXs = [14, 48, 80, 118, 148, 174, 206, 244, 276, 304];
    for (let g = 0; g < glintXs.length; g++) {
      const gx = glintXs[g];
      snowGlints.push({
        x: gx,
        y: 2.4 + (g % 3) * 2.2,
        phase: (g / glintXs.length)
      });
    }

    frostCrystals.push(
      { x: 58, y: 24.5, r: 5.8, kind: 'snowflake', warm: false, phase: 0.12 },
      { x: 124, y: 25.5, r: 5.2, kind: 'star', warm: true, phase: 0.62 },
      { x: 160, y: 33.0, r: 5.6, kind: 'star', warm: true, phase: 0.00 },
      { x: 196, y: 25.5, r: 5.2, kind: 'star', warm: true, phase: 0.38 },
      { x: 262, y: 24.5, r: 5.8, kind: 'snowflake', warm: false, phase: 0.84 }
    );
  } else {
    // 'cane': бесшовный 2x сатиновый праздничный кант на прозрачном фоне (период 32px -> ровно 10 полос на 320px)
    for (let x = 0; x < W; x++) {
      for (let y = 0; y < 11; y++) {
        const cyl = 0.72 + 0.28 * Math.sin(((y + 0.5) / 11) * Math.PI);
        const u = ((x + y * 1.35) % 32) / 32;
        const idx = y * W + x;

        if (u < 0.42) {
          const edge = Math.min(u / 0.06, (0.42 - u) / 0.06, 1);
          const tone = (0.76 + 0.20 * edge) * cyl;
          blendPixel(staticPR, staticPG, staticPB, staticA, idx, 242 * tone, 245 * tone, 252 * tone, 1);
        } else {
          const edge = Math.min((u - 0.42) / 0.06, (1 - u) / 0.06, 1);
          const baseC = lerpColor(colors.borderDarkRgb, colors.accentRgb, 0.35 + 0.55 * edge);
          blendPixel(staticPR, staticPG, staticPB, staticA, idx, baseC[0] * cyl, baseC[1] * cyl, baseC[2] * cyl, 1);
        }
      }

      const trimRgb = lerpColor(colors.borderDarkRgb, colors.accentRgb, 0.72);
      blendPixel(staticPR, staticPG, staticPB, staticA, 11 * W + x, trimRgb[0], trimRgb[1], trimRgb[2], 1);
      blendPixel(staticPR, staticPG, staticPB, staticA, 12 * W + x, trimRgb[0], trimRgb[1], trimRgb[2], 0.62);
    }
  }

  // Генерация кадров анимации (20 FPS)
  const framesRgba = new Array(frameCount);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;

    framePR.set(staticPR);
    framePG.set(staticPG);
    framePB.set(staticPB);
    frameA.set(staticA);

    if (decorMode === 'lights') {
      const restLift = Math.max(0, bFactor - 1) * 0.24;

      for (let b = 0; b < bulbs.length; b++) {
        const bulb = bulbs[b];
        const rawWave = 0.5 - 0.5 * Math.cos(theta - bulb.phaseShift * tau);
        const pulse = Math.round(Math.pow(rawWave, 1.3) * 24) / 24;
        const effPulse = clamp01(restLift + pulse * bFactor);
        const th = bulb.theme;

        // 1. Цветная подсветка еловых лапок вокруг лампочки (без закрашивания пустого воздуха)
        const effHaloR = bulb.haloR * (0.82 + 0.18 * bFactor);
        const hSpan = Math.ceil(effHaloR + 1);
        const hy0 = Math.max(0, Math.floor(bulb.cy - hSpan));
        const hy1 = Math.min(H - 1, Math.ceil(bulb.cy + hSpan));
        const invHaloSigma = 1 / (effHaloR * effHaloR * 0.32);

        for (let y = hy0; y <= hy1; y++) {
          const dy = y - bulb.cy;
          for (let dx = -hSpan; dx <= hSpan; dx++) {
            const rSq = dx * dx + dy * dy;
            if (rSq > effHaloR * effHaloR) continue;
            const wx = (bulb.x + dx + W) % W;
            const glow = Math.exp(-rSq * invHaloSigma) * (0.11 + 0.64 * pulse) * bFactor;
            addLightOnSurface(framePR, framePG, framePB, frameA, y * W + wx, th.haloRgb[0], th.haloRgb[1], th.haloRgb[2], glow);
          }
        }

        // 2. Стеклянная каплевидная колба лампочки с нитью накала и бликом на стекле
        const bxSpan = Math.ceil(bulb.maxRx + 2);
        const by0 = Math.max(0, Math.floor(bulb.cy - bulb.ry - 0.5));
        const by1 = Math.min(H - 1, Math.ceil(bulb.cy + bulb.ry + 1.2));
        const filamentSigma = 0.34 * (0.75 + 0.25 * bFactor);

        for (let y = by0; y <= by1; y++) {
          const ny = (y - bulb.cy) / bulb.ry;
          if (ny < -0.88 || ny > 1.08) continue;
          const profileRx = 1.75 + (bulb.maxRx - 1.75) * Math.sin(clamp01((ny + 1.0) / 2.0) * Math.PI * 0.86);

          for (let dx = -bxSpan; dx <= bxSpan; dx++) {
            const nx = dx / Math.max(0.5, profileRx);
            const rNorm = Math.sqrt(nx * nx + ny * ny);
            if (rNorm <= 1.08) {
              const wx = (bulb.x + dx + W) % W;
              const cov = clamp01((1.08 - rNorm) / 0.24);
              const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, rNorm * rNorm)));

              const domeMix = clamp01((0.20 + 0.08 * bFactor) + dome * ((0.35 + 0.10 * bFactor) + 0.55 * effPulse));
              const litGlass = lerpColor(th.glassDark, th.glassMid, domeMix);
              const filament = Math.exp(-(nx * nx + (ny - 0.05) * (ny - 0.05)) / filamentSigma) * ((0.14 + 0.08 * bFactor) + 0.78 * effPulse);
              const glassSpec = Math.exp(-((nx + 0.36) * (nx + 0.36) + (ny + 0.34) * (ny + 0.34)) / 0.14) * 0.55;

              const finalRgb = lerpColor(litGlass, th.coreRgb, clamp01(filament + glassSpec));
              blendPixel(framePR, framePG, framePB, frameA, y * W + wx, finalRgb[0], finalRgb[1], finalRgb[2], cov);
            }
          }
        }

        // 3. Тонкие 4-лучевые искры свечения на пике яркости лампочки
        if (effPulse > 0.36) {
          const raySpan = bulb.rayR * (0.55 + 0.45 * effPulse) * (0.85 + 0.15 * bFactor);
          const rInt = Math.ceil(raySpan + 1);
          const ry0 = Math.max(0, Math.floor(bulb.cy - rInt));
          const ry1 = Math.min(H - 1, Math.ceil(bulb.cy + rInt));
          const rayPower = clamp01(((effPulse - 0.36) / 0.64) * (0.75 + 0.25 * bFactor));

          for (let y = ry0; y <= ry1; y++) {
            for (let dx = -rInt; dx <= rInt; dx++) {
              const wx = (bulb.x + dx + W) % W;
              const st = fourPointStarField(dx, y - bulb.cy, 0, 0, raySpan, raySpan * 0.85);
              drawStarRayPixel(framePR, framePG, framePB, frameA, y * W + wx, th.haloRgb, th.coreRgb, st, rayPower);
            }
          }
        }
      }
    } else if (decorMode === 'bulbs') {
      const gamma = 1.45 - 0.35 * clamp01((bFactor - 0.4) / 1.1);
      const sizeBoost = 0.64 + 0.44 * bFactor;
      const peakPower = clamp01(0.42 + 0.58 * bFactor);
      const c45 = 0.70710678;

      for (let b = 0; b < bulbs.length; b++) {
        const bulb = bulbs[b];
        const rawWave = 0.5 - 0.5 * Math.cos(theta * bulb.cycles - bulb.phaseShift * tau);
        const pulse = Math.round(Math.pow(rawWave, gamma) * 24) / 24;
        const glowAmt = pulse * peakPower;
        const th = bulb.theme;

        // 1. Живой цветной отсвет на тонком графитовом проводе и цоколе при вспышке огонька
        if (pulse > 0.06) {
          const wireHaloR = (bulb.coronaMaxR * 2.1) * sizeBoost;
          const hSpan = Math.ceil(wireHaloR + 1);
          const hy0 = Math.max(0, Math.floor(bulb.cy - hSpan));
          const hy1 = Math.min(H - 1, Math.ceil(bulb.cy + hSpan));
          const invWireSigma = 1 / (wireHaloR * wireHaloR * 0.34);

          for (let y = hy0; y <= hy1; y++) {
            const dy = y - bulb.cy;
            for (let dx = -hSpan; dx <= hSpan; dx++) {
              const rSq = dx * dx + dy * dy;
              if (rSq > wireHaloR * wireHaloR) continue;
              const wx = (bulb.x + dx + W) % W;
              const wGlow = Math.exp(-rSq * invWireSigma) * 0.85 * pulse * bFactor;
              addLightOnSurface(framePR, framePG, framePB, frameA, y * W + wx, th.coronaMid[0], th.coronaMid[1], th.coronaMid[2], wGlow);
            }
          }
        }

        // 2. Растущая светящаяся корона и 8-лучевая звезда (4 главных + 4 диагональных луча) в фазе горения
        if (pulse > 0.14) {
          const bloomT = (pulse - 0.14) / 0.86;
          const baseGlassR = (bulb.glassRx + bulb.glassRy) * 0.5;
          const curCoronaR = baseGlassR + (bulb.coronaMaxR - baseGlassR) * Math.pow(bloomT, 0.78) * sizeBoost;
          const curRayR = bulb.rayMaxR * (0.38 + 0.62 * bloomT) * sizeBoost;
          const diagRayR = curRayR * 0.58;
          const span = Math.ceil(Math.max(curCoronaR, pulse > 0.24 ? curRayR : curCoronaR) + 2);
          const y0 = Math.max(0, Math.floor(bulb.cy - span));
          const y1 = Math.min(H - 1, Math.ceil(bulb.cy + span));

          for (let y = y0; y <= y1; y++) {
            const dy = y - bulb.cy;
            for (let dx = -span; dx <= span; dx++) {
              const r = Math.sqrt(dx * dx + dy * dy);
              let cov = 0;
              let lum = 0;

              // Мягкая сферическая световая корона вокруг колбы
              if (r <= curCoronaR + 0.45) {
                const cCov = clamp01((curCoronaR + 0.45 - r) / 0.95);
                const cNorm = clamp01(1 - r / Math.max(0.8, curCoronaR));
                cov = cCov;
                lum = Math.pow(cNorm, 1.25) * glowAmt;
              }

              // 8-лучевая дифракционная звезда на пике вспышки
              if (pulse > 0.24 && r <= curRayR + 0.5) {
                const rayFade = (pulse - 0.24) / 0.76;
                const stMain = fourPointStarField(dx, dy, 0, 0, curRayR * 1.08, curRayR * 0.92);
                const rx45 = (dx + dy) * c45;
                const ry45 = (dy - dx) * c45;
                const stDiag = fourPointStarField(rx45, ry45, 0, 0, diagRayR, diagRayR);
                const st = Math.max(stMain, stDiag * 0.92);

                if (st > 0.17) {
                  const rCov = clamp01((st - 0.15) / 0.16) * clamp01(0.48 + 0.52 * rayFade * bFactor);
                  const rLum = clamp01((st - 0.15) / 0.36) * rayFade * glowAmt;
                  if (rCov > cov) cov = rCov;
                  if (rLum > lum) lum = rLum;
                }
              }

              if (cov > 0.02) {
                const wx = (bulb.x + dx + W) % W;
                const cRgb = lum < 0.48
                  ? lerpColor(th.coronaEdge, th.coronaMid, lum / 0.48)
                  : lerpColor(th.coronaMid, th.coreRgb, (lum - 0.48) / 0.52);
                blendPixel(framePR, framePG, framePB, frameA, y * W + wx, cRgb[0], cRgb[1], cRgb[2], cov);
              }
            }
          }
        }

        // 3. Стеклянная каплевидная микроколба: тёмное цветное стекло в паузе -> раскалённое белое ядро на пике
        const gSpanX = Math.ceil(bulb.glassRx + 2);
        const gy0 = Math.max(0, Math.floor(bulb.cy - bulb.glassRy - 1));
        const gy1 = Math.min(H - 1, Math.ceil(bulb.cy + bulb.glassRy + 1));

        for (let y = gy0; y <= gy1; y++) {
          const ny = (y - bulb.cy) / bulb.glassRy;
          if (ny < -0.96 || ny > 1.08) continue;
          const taperRx = bulb.glassRx * (0.72 + 0.28 * Math.sin(clamp01((ny + 1.0) / 2.04) * Math.PI * 0.88));

          for (let dx = -gSpanX; dx <= gSpanX; dx++) {
            const nx = dx / Math.max(0.45, taperRx);
            const rNorm = Math.sqrt(nx * nx + ny * ny);
            if (rNorm <= 1.06) {
              const wx = (bulb.x + dx + W) % W;
              const cov = clamp01((1.06 - rNorm) / 0.26);
              const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, rNorm * rNorm)));

              const unlitGlass = lerpColor(th.offDark, th.offMid, 0.18 + 0.56 * dome);
              const litGlass = lerpColor(th.coronaEdge, th.coronaMid, clamp01(0.25 + 0.75 * dome));
              const bodyRgb = lerpColor(unlitGlass, litGlass, clamp01(glowAmt * 1.15));

              const filament = Math.exp(-(nx * nx + (ny - 0.04) * (ny - 0.04)) / 0.36) * Math.pow(glowAmt, 1.15);
              const glassSpec = Math.exp(-((nx + 0.35) * (nx + 0.35) + (ny + 0.34) * (ny + 0.34)) / 0.11) * (0.24 + 0.38 * glowAmt);

              const finalRgb = lerpColor(bodyRgb, th.coreRgb, clamp01(filament + glassSpec));
              blendPixel(framePR, framePG, framePB, frameA, y * W + wx, finalRgb[0], finalRgb[1], finalRgb[2], cov);
            }
          }
        }
      }
    } else if (decorMode === 'frost') {
      // Анимация бликов на сосульках, искорок на снегу и мерцающих кристаллов (на прозрачном фоне)
      const iceEdgeCol = [138, 194, 242];
      const iceCoreCol = [245, 252, 255];

      for (let ic = 0; ic < icicles.length; ic++) {
        const item = icicles[ic];
        const wavePos = ((item.x / W) - phase + 1) % 1;
        const distWave = Math.min(wavePos, 1 - wavePos);
        const glint = Math.round(Math.exp(-(distWave * distWave) / 0.012) * 24) / 24;

        if (glint > 0.16) {
          const tipSpan = 5;
          const ty0 = Math.max(0, Math.floor(item.tipY - tipSpan));
          const ty1 = Math.min(H - 1, Math.ceil(item.tipY + tipSpan));
          const rTip = 4.8 * (0.55 + 0.45 * glint);

          for (let y = ty0; y <= ty1; y++) {
            for (let dx = -tipSpan; dx <= tipSpan; dx++) {
              const wx = (item.x + dx + W) % W;
              const st = fourPointStarField(dx, y - item.tipY, 0, 0, rTip, rTip);
              drawStarRayPixel(framePR, framePG, framePB, frameA, y * W + wx, iceEdgeCol, iceCoreCol, st, glint);
            }
          }
        }
      }

      for (let g = 0; g < snowGlints.length; g++) {
        const gl = snowGlints[g];
        const rawP = 0.5 - 0.5 * Math.cos(theta - gl.phase * tau * 2);
        const p = Math.round(Math.pow(rawP, 3.0) * 20) / 20;
        if (p <= 0.15) continue;

        for (let dy = -2; dy <= 2; dy++) {
          const y = Math.round(gl.y) + dy;
          if (y < 0 || y >= H) continue;
          for (let dx = -2; dx <= 2; dx++) {
            if (Math.abs(dx) + Math.abs(dy) > 2) continue;
            const wx = (gl.x + dx + W) % W;
            const falloff = 1 - (Math.abs(dx) + Math.abs(dy)) * 0.38;
            addLightOnSurface(framePR, framePG, framePB, frameA, y * W + wx, 255, 255, 255, p * falloff);
          }
        }
      }

      const warmDimCol = lerpColor(colors.borderDarkRgb, colors.highlightRgb, 0.72);
      const warmCrystalCore = lerpColor(colors.highlightRgb, [255, 255, 255], 0.62);
      const coldDimCol = [126, 174, 222];
      const coldBrightCol = [172, 218, 255];

      for (let c = 0; c < frostCrystals.length; c++) {
        const cr = frostCrystals[c];
        const rawWave = 0.5 - 0.5 * Math.cos(theta - cr.phase * tau);
        const pulse = Math.round((0.18 + 0.82 * Math.pow(rawWave, 1.25)) * 24) / 24;
        const rNow = cr.r * (0.76 + 0.24 * pulse);
        const span = Math.ceil(rNow + 2);

        const y0 = Math.max(0, Math.floor(cr.y - span));
        const y1 = Math.min(H - 1, Math.ceil(cr.y + span));

        const edgeCol = cr.warm
          ? lerpColor(warmDimCol, colors.highlightRgb, pulse)
          : lerpColor(coldDimCol, coldBrightCol, pulse);
        const coreCol = cr.warm
          ? lerpColor(colors.highlightRgb, warmCrystalCore, pulse)
          : lerpColor([208, 234, 255], [250, 254, 255], pulse);

        for (let y = y0; y <= y1; y++) {
          const dy = y - cr.y;
          for (let dx = -span; dx <= span; dx++) {
            const wx = (cr.x + dx + W) % W;
            if (y <= backSnowH[wx] + 0.3) continue;

            const shapeVal = cr.kind === 'snowflake'
              ? sixRaySnowflakeField(dx, dy, rNow)
              : clamp01(fourPointStarField(dx, dy, 0, 0, rNow * 1.1, rNow * 1.1) / 0.52);

            if (shapeVal > 0.26) {
              const cov = clamp01((shapeVal - 0.22) / 0.26);
              const crystalRgb = lerpColor(edgeCol, coreCol, clamp01((shapeVal - 0.24) * 1.35));
              blendPixel(framePR, framePG, framePB, frameA, y * W + wx, crystalRgb[0], crystalRgb[1], crystalRgb[2], cov);
            }
          }
        }
      }
    } else {
      // 'cane': чистый бегущий сатиновый блик строго по полосе канта (без кристаллов под лентой)
      for (let x = 0; x < W; x++) {
        const wavePos = ((x / W) - phase + 1) % 1;
        const distWave = Math.min(wavePos, 1 - wavePos);
        const sheen = Math.round(Math.exp(-(distWave * distWave) / 0.016) * 24) / 24;
        if (sheen <= 0.04) continue;

        for (let y = 0; y <= 12; y++) {
          addLightOnSurface(
            framePR, framePG, framePB, frameA,
            y * W + x,
            colors.shimmerRgb[0], colors.shimmerRgb[1], colors.shimmerRgb[2],
            sheen * 0.58
          );
        }
      }
    }

    // Демультипликация непрозрачных пикселей (чистый цвет краёв без тёмной каймы) + прозрачный фон
    const rgba = new Uint8Array(W * H * 4);
    for (let i = 0, p = 0; i < W * H; i++, p += 4) {
      const a = frameA[i];
      if (a < 0.46) {
        rgba[p] = 0;
        rgba[p + 1] = 0;
        rgba[p + 2] = 0;
        rgba[p + 3] = 0;
      } else {
        const invA = 1 / a;
        rgba[p] = Math.min(255, Math.max(0, Math.round(framePR[i] * invA)));
        rgba[p + 1] = Math.min(255, Math.max(0, Math.round(framePG[i] * invA)));
        rgba[p + 2] = Math.min(255, Math.max(0, Math.round(framePB[i] * invA)));
        rgba[p + 3] = 255;
      }
    }
    framesRgba[f] = rgba;
  }

// Для «Огоньков» увеличиваем задержку кадра до 7 сотых сек. (70 мс), остальные режимы остаются на 5 (50 мс)
  const effectiveDelayCs = decorMode === 'bulbs' ? 7 : ADVENT_FRAME_DELAY_CS;
  return encodeTransparentTrueRgbFrames(framesRgba, W, H, effectiveDelayCs);}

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
   3. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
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

/**
 * Строит плавные двухслойные снежные сугробы сверху карточек дат — идентичные по форме, масштабу волны
 * и 3D-светотени (#FFFFFF -> #EEF6FE -> #CFE3F7 -> #99BCE0 с задними подушками #8CB0D6 во впадинах)
 * снегу из режима «Снег и иней», но без сосулек.
 */
function buildDateSnowCapHtml(variant = 'today', topRadiusPx = 10) {
  if (variant === 'today') {
    const todaySnowLayers = [
      'linear-gradient(180deg, #FFFFFF 0%, #F5FAFF 28%, rgba(245,250,255,0) 48%)',
      'radial-gradient(ellipse 31% 68% at 6% 0%, #FFFFFF 0%, #EEF6FE 54%, #CFE3F7 75%, #99BCE0 90%, rgba(153,188,224,0) 100%)',
      'radial-gradient(ellipse 33% 84% at 48% 0%, #FFFFFF 0%, #EEF6FE 54%, #CFE3F7 75%, #99BCE0 90%, rgba(153,188,224,0) 100%)',
      'radial-gradient(ellipse 31% 72% at 94% 0%, #FFFFFF 0%, #EEF6FE 54%, #CFE3F7 75%, #99BCE0 90%, rgba(153,188,224,0) 100%)',
      'radial-gradient(ellipse 26% 72% at 26% 0%, #EBF4FD 0%, #C6DCF2 65%, #8CB0D6 89%, rgba(140,176,214,0) 100%)',
      'radial-gradient(ellipse 26% 70% at 72% 0%, #EBF4FD 0%, #C6DCF2 65%, #8CB0D6 89%, rgba(140,176,214,0) 100%)'
    ].join(', ');

    return `                  <div style="width: 100%; height: 8px; font-size: 0; line-height: 0; background-image: ${todaySnowLayers}; border-radius: ${topRadiusPx}px ${topRadiusPx}px 0 0;">&nbsp;</div>`;
  }

  const sideSnowLayers = variant === 'past'
    ? [
        'linear-gradient(180deg, #FFFFFF 0%, #F5FAFF 28%, rgba(245,250,255,0) 48%)',
        'radial-gradient(ellipse 42% 70% at 10% 0%, #FFFFFF 0%, #EEF6FE 54%, #CFE3F7 75%, #99BCE0 90%, rgba(153,188,224,0) 100%)',
        'radial-gradient(ellipse 44% 82% at 88% 0%, #FFFFFF 0%, #EEF6FE 54%, #CFE3F7 75%, #99BCE0 90%, rgba(153,188,224,0) 100%)',
        'radial-gradient(ellipse 36% 72% at 48% 0%, #EBF4FD 0%, #C6DCF2 65%, #8CB0D6 89%, rgba(140,176,214,0) 100%)'
      ].join(', ')
    : [
        'linear-gradient(180deg, #FFFFFF 0%, #F5FAFF 28%, rgba(245,250,255,0) 48%)',
        'radial-gradient(ellipse 44% 82% at 12% 0%, #FFFFFF 0%, #EEF6FE 54%, #CFE3F7 75%, #99BCE0 90%, rgba(153,188,224,0) 100%)',
        'radial-gradient(ellipse 42% 70% at 90% 0%, #FFFFFF 0%, #EEF6FE 54%, #CFE3F7 75%, #99BCE0 90%, rgba(153,188,224,0) 100%)',
        'radial-gradient(ellipse 36% 72% at 52% 0%, #EBF4FD 0%, #C6DCF2 65%, #8CB0D6 89%, rgba(140,176,214,0) 100%)'
      ].join(', ');

  return `                  <div style="width: 100%; height: 7px; font-size: 0; line-height: 0; background-image: ${sideSnowLayers}; border-radius: ${topRadiusPx}px ${topRadiusPx}px 0 0;">&nbsp;</div>`;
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
    : (stateAdvent.cdnUrls.dayAura.trim() || 'URL_GIF_ADVENT_DAY_140x140');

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
      : (stateAdvent.cdnUrls.festiveIcon.trim() || 'URL_GIF_ADVENT_FESTIVE_ICON_36x36');
    const festiveIconAlt = getFestiveIconAlt(stateAdvent.festiveIcon);
    const fIconPx = isCompactInbox ? 15 : 18;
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
        : (stateAdvent.cdnUrls.sparkle.trim() || 'URL_GIF_ADVENT_SPARKLE_36x36');
      const spkPx = isCompactInbox ? 14 : 16;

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
      : (stateAdvent.cdnUrls.divider.trim() || 'URL_GIF_ADVENT_DIVIDER_480x2');
    dividerBetweenOfferAndTerms = `          <tr>
            <td${divClsAttr} bgcolor="${dividerHex}" height="2" style="height: 2px; font-size: 0; line-height: 0; ${divBgCss}">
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
        ? `${Math.max(2, festiveMeta.mainTopPad - 2)}px 12px 11px 12px`
        : `${festiveMeta.mainTopPad}px 16px 15px 16px`)
    : (isCompactInbox ? '13px 12px 12px 12px' : '18px 16px 16px 16px');
  const mainCellRadiusStyle = isFestive ? '' : ` border-radius: ${innerRadius}px ${innerRadius}px 0 0;`;
  const titleFontSize = isCompactInbox ? '17.5px' : '22px';
  const titleLineHeight = isCompactInbox ? '1.2' : '1.25';
  const titleTrack = isCompactInbox ? '0.2px' : '0.3px';

  const offerInnerTable = `        <table${surfClsAttr} role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bgHex}" style="width: 100%; border-collapse: separate !important; border-spacing: 0; ${bgCss}">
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
      : (stateAdvent.cdnUrls.cardBorder.trim() || 'URL_GIF_ADVENT_CARD_200x200');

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
      festiveIcon: stateAdvent.festiveIcon,
      festiveBrightness: stateAdvent.festiveBrightness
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
      const garlandMeta = getFestiveGarlandMeta(stateAdvent.festiveDecor);
      const garlandBytes = generateAdventFestiveGarlandRetinaGif(colors, anim);
      const iconBytes = generateAdventFestiveIcon36Gif(colors, anim);
      stateAdvent.assets.festiveGarland = createManagedGifAsset(
        garlandBytes,
        garlandMeta.filename,
        garlandMeta.dimsLabel,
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

    const garlandMeta = getFestiveGarlandMeta(stateAdvent.festiveDecor);
    const thumbH = garlandMeta.thumbH;
    const thumbW = Math.round(160 * (thumbH / garlandMeta.cssHeight));
    const rawDimsLabel = garlandMeta.rawDims;
    const garlandBorderCls = garland.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
    const iconBorderCls = icon.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

    dlArea.innerHTML = `
      <div class="space-y-2.5">
        <div class="bg-[#090A0D] border ${garlandBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-60 shrink-0">
            <div class="w-10 h-10 rounded-lg checkerboard border border-[#242735] overflow-hidden flex flex-col justify-between shrink-0">
              <div class="w-full" style="height: ${thumbH}px; background-image: url('${garland.dataUrl}'); background-repeat: repeat-x; background-position: center top; background-size: ${thumbW}px ${thumbH}px;"></div>
              <div class="pb-1.5 text-center text-[9px] font-bold text-white/75 mono">GIFT</div>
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

  const brightWrap = document.getElementById('advFestiveBrightnessWrap');
  if (brightWrap) {
    const showBrightness = stateAdvent.festiveDecor === 'lights' || stateAdvent.festiveDecor === 'bulbs';
    brightWrap.classList.toggle('hidden', !showBrightness);
  }

  const brightRange = document.getElementById('advBrightnessRange');
  const brightLabel = document.getElementById('advBrightnessLabel');
  if (brightRange) brightRange.value = stateAdvent.festiveBrightness;
  if (brightLabel) brightLabel.textContent = `${stateAdvent.festiveBrightness}%`;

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

  // Festive: верхний декор, яркость гирлянды, иконка и режим снега дат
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
      if (stateAdvent.subtype === 'festive' && (stateAdvent.festiveDecor === 'lights' || stateAdvent.festiveDecor === 'bulbs')) {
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
