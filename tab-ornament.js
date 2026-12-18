/**
 * tab-ornament.js — Модуль «Ёлочный оффер» (Gamification Hub — Email & Inbox)
 * Компактный праздничный промо-блок с качающейся 3D ёлочной игрушкой слева,
 * живой фоновой атмосферой второго плана, оффером с промокодом (опциональная fast-deposit ссылка)
 * и строкой условий/слотов внизу.
 *
 * Подтипы фоновой анимации (20 FPS, delayCs = 5, прозрачный индекс 0, все GIF < 100 КБ):
 *   1. snowfall — «Снежная вуаль» (ornament-bg-snow-240x132.gif repeat: двуслойный параллакс-снег + морозные искры)
 *   2. bokeh    — «Звёздное боке» (ornament-bg-bokeh-280x216.gif: световая аура за игрушкой + всплывающее боке + блики линий)
 *   3. garland  — «Хвойный кант»  (ornament-bg-garland-240x156.gif -> 160×104px repeat-x: хвоя с 4-цветными огоньками + пыльца)
 *
 * Варианты 3D ёлочных игрушек (Retina 2x 152×168 -> 76×84px, маятниковое качание + скользящий блик + ореол искр):
 *   - bauble («Шар»), finial («Капля»), star («Звезда»), bell («Колокольчик»), gift («Подарок»)
 *
 * Dark Mode & Кросс-клиентская защита:
 *   - Режимы «Открытый» (линии поверх фона письма/Inbox, как в референсе) и «Карточка» (подложка проекта cardBgColor).
 *   - Все полупрозрачные линии и плашка кода рассчитываются в сплошные #RRGGBB через deriveSolidTintHex (без сырых rgba).
 *   - border-collapse: separate !important; на таблицах со скруглениями; жёсткие min/max-width на Retina-иконке игрушки.
 * Экспорт: ornamentTab (контракт вкладки для index.html)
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
  ORNAMENT_PRESETS,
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

const ORNAMENT_FRAME_DELAY_CS = 5; // Честные 20 FPS (50 мс/кадр)
const VALID_SUBTYPES = ['snowfall', 'bokeh', 'garland'];
const VALID_SHAPES = ['bauble', 'finial', 'star', 'bell', 'gift'];
const VALID_LAYOUTS = ['open', 'card'];
const VALID_SWAYS = ['soft', 'normal', 'lively'];
const VALID_SPEED_KEYS = ['calm', 'mid', 'fast'];
const VALID_WRAPS = ['trtd', 'table'];
const VALID_CHANNELS = ['email', 'inbox'];
const VALID_PREVIEW_THEMES = ['base', 'dark'];

const SPEED_PROFILES = {
  calm: { frames: 140, cycleSec: '7.0с', label: 'Спокойно' },
  mid:  { frames: 108, cycleSec: '5.4с', label: 'Умеренно' },
  fast: { frames: 56,  cycleSec: '2.8с', label: 'Динамично' }
};

const SWAY_PROFILES = {
  soft:   { deg: 3.4, label: 'Мягко' },
  normal: { deg: 5.6, label: 'Стандарт' },
  lively: { deg: 7.6, label: 'Бодро' }
};

const SHAPE_META = {
  bauble: { title: 'Шар',         filename: 'ornament-toy-bauble-152x168.gif', alt: '🎄' },
  finial: { title: 'Капля',       filename: 'ornament-toy-finial-152x168.gif', alt: '✨' },
  star:   { title: 'Звезда',      filename: 'ornament-toy-star-152x168.gif',   alt: '⭐' },
  bell:   { title: 'Колокольчик', filename: 'ornament-toy-bell-152x168.gif',   alt: '🔔' },
  gift:   { title: 'Подарок',     filename: 'ornament-toy-gift-152x168.gif',   alt: '🎁' }
};

function getOrnamentBgMeta(subtype) {
  if (subtype === 'bokeh') {
    return {
      width: 280,
      height: 216,
      dimsLabel: '280×216 → 140×108',
      filename: 'ornament-bg-bokeh-280x216.gif',
      placeholder: 'URL_GIF_ORNAMENT_BG_BOKEH_280X216',
      cdnKey: 'bgBokeh',
      cssRepeat: 'repeat',
      cssPos: 'center center',
      cssSize: '140px 108px',
      cellTopPad: 12,
      cellBotPad: 12
    };
  }
  if (subtype === 'garland') {
    return {
      width: 240,
      height: 156,
      dimsLabel: '240×156 → 160×104',
      filename: 'ornament-bg-garland-240x156.gif',
      placeholder: 'URL_GIF_ORNAMENT_BG_GARLAND_240X156',
      cdnKey: 'bgGarland',
      cssRepeat: 'repeat-x',
      cssPos: 'center top',
      cssSize: '160px 104px',
      cellTopPad: 22,
      cellBotPad: 13
    };
  }
  return {
    width: 240,
    height: 132,
    dimsLabel: '240×132 (тайл)',
    filename: 'ornament-bg-snow-240x132.gif',
    placeholder: 'URL_GIF_ORNAMENT_BG_SNOW_240X132',
    cdnKey: 'bgSnowfall',
    cssRepeat: 'repeat',
    cssPos: 'center top',
    cssSize: '240px 132px',
    cellTopPad: 12,
    cellBotPad: 12
  };
}

const stateOrnament = {
  subtype: 'snowfall',
  ornamentShape: 'bauble',
  layoutMode: 'open',
  swayMode: 'normal',
  bgIntensity: 100,
  wrapMode: 'table',
  channelMode: 'email',
  presetKey: 'festive',
  baseProjectKey: 'n1bet',
  previewTheme: 'base',
  leadText: 'How many spins will you get? Only your deposit knows!',
  validText: 'Offer valid: 13–14.12 (23:59 UTC)',
  offerTitle: 'Up to 600 FS',
  claimBadge: 'Unlimited Claims',
  depositPrefix: 'Deposit 65 €/$ with code:',
  promoCode: 'TREAT',
  promoHref: '/?fast-deposit=modal&bonus=TREAT',
  termsNote: 'Wagering requirement: 30x. Prize slots: Christmas Big Bass Bonanza, Big Bass Christmas Blast 1000 (Pragmatic Play).',
  accentColor: '#EF4444',
  shimmerColor: '#FFF4CC',
  borderDarkColor: '#7F1D1D',
  cardBgColor: '#22242E',
  titleColor: '#FFFFFF',
  highlightColor: '#FFD166',
  previewEmailBg: '#1A1A22',
  bottomPadding: 16,
  speedKey: 'calm',
  cdnUrls: {
    toy: '',
    bgSnowfall: '',
    bgBokeh: '',
    bgGarland: ''
  },
  assets: {
    toy: null,
    bg: null
  }
};

let listenersBound = false;
let presetDropdownInstance = null;

function getSpeedProfile(speedKey) {
  return SPEED_PROFILES[speedKey] || SPEED_PROFILES.calm;
}

function getSwayDegrees(swayMode) {
  return (SWAY_PROFILES[swayMode] || SWAY_PROFILES.normal).deg;
}

function getResolvedOrnamentTheme() {
  return resolvePresetTheme(
    ORNAMENT_PRESETS,
    stateOrnament.presetKey,
    stateOrnament.baseProjectKey,
    'n1bet'
  );
}

function isOrnamentPaletteCustom(resolved = getResolvedOrnamentTheme()) {
  return (
    stateOrnament.accentColor.toUpperCase() !== resolved.accentColor.toUpperCase() ||
    stateOrnament.shimmerColor.toUpperCase() !== resolved.shimmerColor.toUpperCase() ||
    stateOrnament.borderDarkColor.toUpperCase() !== resolved.borderDarkColor.toUpperCase() ||
    stateOrnament.titleColor.toUpperCase() !== resolved.titleColor.toUpperCase() ||
    stateOrnament.highlightColor.toUpperCase() !== resolved.highlightColor.toUpperCase()
  );
}

/* =========================================================================
   1. ПАЛИТРЫ И МАТЕМАТИЧЕСКИЕ 3D / SDF ПРИМИТИВЫ
   ========================================================================= */

/**
 * Структурированная 256-цветная прозрачная палитра (index 0 = прозрачный) без тёмной каймы по краям:
 *   - 1..84   (84 сл.): основной корпус игрушки (глубокая тень borderDark -> accent -> shimmer -> белый блик)
 *   - 85..154 (70 сл.): золото / декор / код (тёмная бронза -> highlight -> shimmer -> яркое ядро)
 *   - 155..208 (54 сл.): морозное серебро, ленты и чистый снег (ледяной голубой -> жемчуг -> чисто белый)
 *   - 209..236 (28 сл.): благородная праздничная хвоя (тёмно-еловый -> изумрудный -> светлая хвоя)
 *   - 237..255 (19 сл.): праздничные огоньки гирлянды (рубиновый и сапфирово-ледяной градиенты)
 */
function buildOrnamentMasterPalette(colors) {
  const palette = new Array(256);
  palette[0] = [0, 0, 0];

  const snowPure = [255, 255, 255];
  const deepBody = lerpColor(colors.borderDarkRgb, [18, 10, 20], 0.34);
  const brightBody = lerpColor(colors.accentRgb, colors.shimmerRgb, 0.62);

  // 1..84: Основной корпус игрушки
  for (let i = 0; i < 84; i++) {
    const t = i / 83;
    let rgb;
    if (t <= 0.28) {
      rgb = lerpColor(deepBody, colors.borderDarkRgb, t / 0.28);
    } else if (t <= 0.64) {
      rgb = lerpColor(colors.borderDarkRgb, colors.accentRgb, (t - 0.28) / 0.36);
    } else if (t <= 0.88) {
      rgb = lerpColor(colors.accentRgb, brightBody, (t - 0.64) / 0.24);
    } else {
      rgb = lerpColor(brightBody, snowPure, (t - 0.88) / 0.12);
    }
    palette[1 + i] = rgb;
  }

  // 85..154: Золотой/акцентный металл, колпачок, орнамент, тёплое боке
  const hiDeep = lerpColor(colors.highlightRgb, [36, 22, 10], 0.64);
  const hiMid = colors.highlightRgb;
  const hiBright = lerpColor(colors.highlightRgb, colors.shimmerRgb, 0.65);
  for (let i = 0; i < 70; i++) {
    const t = i / 69;
    let rgb;
    if (t <= 0.32) {
      rgb = lerpColor(hiDeep, hiMid, t / 0.32);
    } else if (t <= 0.74) {
      rgb = lerpColor(hiMid, hiBright, (t - 0.32) / 0.42);
    } else {
      rgb = lerpColor(hiBright, snowPure, (t - 0.74) / 0.26);
    }
    palette[85 + i] = rgb;
  }

  // 155..208: Снег, морозные кристаллы и сатиновые ленты
  const frostDeep = [124, 158, 204];
  const frostMid = lerpColor([184, 214, 246], colors.shimmerRgb, 0.22);
  const frostSoft = [235, 245, 255];
  for (let i = 0; i < 54; i++) {
    const t = i / 53;
    let rgb;
    if (t <= 0.38) {
      rgb = lerpColor(frostDeep, frostMid, t / 0.38);
    } else if (t <= 0.76) {
      rgb = lerpColor(frostMid, frostSoft, (t - 0.38) / 0.38);
    } else {
      rgb = lerpColor(frostSoft, snowPure, (t - 0.76) / 0.24);
    }
    palette[155 + i] = rgb;
  }

  // 209..236: Изумрудная хвоя для канта и лампочек
  const pineDark = [12, 44, 30];
  const pineMid = [28, 108, 72];
  const pineLit = [86, 206, 142];
  for (let i = 0; i < 28; i++) {
    const t = i / 27;
    palette[209 + i] = t < 0.5
      ? lerpColor(pineDark, pineMid, t / 0.5)
      : lerpColor(pineMid, pineLit, (t - 0.5) / 0.5);
  }

  // 237..246: Рубиновые огоньки (10 слотов)
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    palette[237 + i] = t < 0.55
      ? lerpColor([136, 20, 48], [244, 58, 98], t / 0.55)
      : lerpColor([244, 58, 98], [255, 236, 242], (t - 0.55) / 0.45);
  }

  // 247..255: Сапфирово-ледяные огоньки (9 слотов)
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    palette[247 + i] = t < 0.55
      ? lerpColor([20, 82, 156], [56, 182, 252], t / 0.55)
      : lerpColor([56, 182, 252], [238, 251, 255], (t - 0.55) / 0.45);
  }

  return palette;
}

const mapBodyIdx = (v, q = 42) => 1 + Math.min(83, Math.round((Math.round(clamp01(v) * q) / q) * 83));
const mapGoldIdx = (v, q = 36) => 85 + Math.min(69, Math.round((Math.round(clamp01(v) * q) / q) * 69));
const mapFrostIdx = (v, q = 28) => 155 + Math.min(53, Math.round((Math.round(clamp01(v) * q) / q) * 53));
const mapPineIdx = (v) => 209 + Math.min(27, Math.round(clamp01(v) * 27));
const mapRubyIdx = (v) => 237 + Math.min(9, Math.round(clamp01(v) * 9));
const mapIceBulbIdx = (v) => 247 + Math.min(8, Math.round(clamp01(v) * 8));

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

function sixRaySnowCrystal(dx, dy, radius) {
  const rSq = dx * dx + dy * dy;
  if (rSq > (radius + 1) * (radius + 1)) return 0;
  const c60 = 0.8660254;
  const s60 = 0.5;
  const p0 = Math.abs(dx);
  const a0 = Math.abs(dy);
  const p1 = Math.abs(-dx * s60 + dy * c60);
  const a1 = Math.abs(dx * c60 + dy * s60);
  const p2 = Math.abs(dx * s60 + dy * c60);
  const a2 = Math.abs(dx * c60 - dy * s60);

  let best = clamp01(1 - Math.sqrt(rSq) / 1.7) * 0.92;
  const pairs = [[a0, p0], [a1, p1], [a2, p2]];
  const brPos = radius * 0.54;
  const brLen = radius * 0.34;

  for (let i = 0; i < 3; i++) {
    const along = pairs[i][0];
    const perp = pairs[i][1];
    if (along <= radius) {
      const thk = 0.78 * (1 - 0.45 * (along / radius));
      const v = clamp01(1 - perp / Math.max(0.32, thk));
      if (v > best) best = v;
    }
    const rel = along - brPos;
    if (rel >= -0.6 && rel <= brLen + 0.6 && perp <= brLen + 0.6) {
      const chev = clamp01(1 - Math.abs(perp - rel * 0.84) / 0.62) * 0.84;
      if (chev > best) best = chev;
    }
  }
  return best;
}

/**
 * Быстрая отрисовка 4-лучевой искры в индексный буфер (с периодическим или линейным клиппингом).
 */
function splatFourPointSparkle(pixels, W, H, cx, cy, rx, ry, power, colorMapper, wrapX = false, wrapY = false) {
  if (power <= 0.08) return;
  const spanX = Math.ceil(rx + 1);
  const spanY = Math.ceil(ry + 1);

  for (let dy = -spanY; dy <= spanY; dy++) {
    let py = Math.round(cy) + dy;
    if (wrapY) {
      py = ((py % H) + H) % H;
    } else if (py < 0 || py >= H) {
      continue;
    }

    for (let dx = -spanX; dx <= spanX; dx++) {
      let px = Math.round(cx) + dx;
      if (wrapX) {
        px = ((px % W) + W) % W;
      } else if (px < 0 || px >= W) {
        continue;
      }

      const st = fourPointStarField((Math.round(cx) + dx) - cx, (Math.round(cy) + dy) - cy, rx, ry);
      if (st > 0.12) {
        const val = clamp01((st / 0.52) * (0.35 + 0.65 * power));
        pixels[py * W + px] = colorMapper(val);
      }
    }
  }
}

/* =========================================================================
   1A. ГЕНЕРАТОРЫ ФОНОВОЙ АНИМАЦИИ БЛОКА (3 ПОДТИПА, 20 FPS, < 100 КБ)
   ========================================================================= */

const SNOWFALL_PARTICLES = [
  // Крупные резные снежинки и пушистые хлопья (скорость 1 цикл по Y)
  { x0: 0.08, y0: 0.11, r: 4.4, speedY: 1, sway: 5.5, phase: 0.05, kind: 'crystal' },
  { x0: 0.34, y0: 0.58, r: 3.8, speedY: 1, sway: 4.8, phase: 0.42, kind: 'crystal' },
  { x0: 0.63, y0: 0.27, r: 4.6, speedY: 1, sway: 5.8, phase: 0.73, kind: 'crystal' },
  { x0: 0.87, y0: 0.79, r: 3.9, speedY: 1, sway: 4.5, phase: 0.19, kind: 'crystal' },
  { x0: 0.21, y0: 0.84, r: 2.5, speedY: 1, sway: 4.2, phase: 0.61, kind: 'flake' },
  { x0: 0.49, y0: 0.14, r: 2.7, speedY: 1, sway: 4.6, phase: 0.28, kind: 'flake' },
  { x0: 0.76, y0: 0.52, r: 2.4, speedY: 1, sway: 3.9, phase: 0.88, kind: 'flake' },
  { x0: 0.94, y0: 0.36, r: 2.3, speedY: 1, sway: 3.6, phase: 0.51, kind: 'flake' },
  // Быстрая мелкая снежная пыльца второго плана (скорость 2 цикла по Y для параллакса)
  { x0: 0.04, y0: 0.46, r: 1.5, speedY: 1.7, sway: 2.6, phase: 0.14, kind: 'dust' },
  { x0: 0.15, y0: 0.29, r: 1.4, speedY: 1.7, sway: 2.2, phase: 0.67, kind: 'dust' },
  { x0: 0.28, y0: 0.06, r: 1.6, speedY: 1.7, sway: 2.8, phase: 0.33, kind: 'dust' },
  { x0: 0.42, y0: 0.72, r: 1.5, speedY: 1.7, sway: 2.4, phase: 0.81, kind: 'dust' },
  { x0: 0.56, y0: 0.41, r: 1.6, speedY: 1.7, sway: 2.5, phase: 0.09, kind: 'dust' },
  { x0: 0.69, y0: 0.91, r: 1.4, speedY: 1.7, sway: 2.2, phase: 0.54, kind: 'dust' },
  { x0: 0.81, y0: 0.18, r: 1.6, speedY: 1.7, sway: 2.7, phase: 0.37, kind: 'dust' },
  { x0: 0.92, y0: 0.64, r: 1.4, speedY: 1.7, sway: 2.3, phase: 0.95, kind: 'dust' }
];

const SNOWFALL_SPARKS = [
  { x: 0.18, y: 0.48, r: 4.8, phase: 0.00, warm: true },
  { x: 0.46, y: 0.82, r: 4.4, phase: 0.35, warm: false },
  { x: 0.72, y: 0.22, r: 5.0, phase: 0.68, warm: true },
  { x: 0.90, y: 0.56, r: 4.2, phase: 0.52, warm: false }
];

/**
 * Подтип 1: «Снежная вуаль» (240×132, бесшовный прозрачный тайл repeat по X и Y).
 */
function generateOrnamentSnowfallBgGif(palette, anim) {
  const W = 240;
  const H = 132;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const bFactor = clamp(anim.bgIntensity / 100, 0.4, 1.5);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ORNAMENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    pixels.fill(0);

    for (let i = 0; i < SNOWFALL_PARTICLES.length; i++) {
      const p = SNOWFALL_PARTICLES[i];
      const rScaled = p.r * (0.82 + 0.18 * bFactor);
      const cy = ((p.y0 + phase * p.speedY) % 1) * H;
      const cx = (p.x0 * W + Math.sin(theta * p.speedY + p.phase * tau) * p.sway + W) % W;
      const twinkle = 0.68 + 0.32 * Math.sin(theta + p.phase * tau);

      if (p.kind === 'crystal') {
        const span = Math.ceil(rScaled + 1);
        for (let dy = -span; dy <= span; dy++) {
          const py = ((Math.round(cy) + dy) % H + H) % H;
          for (let dx = -span; dx <= span; dx++) {
            const px = ((Math.round(cx) + dx) % W + W) % W;
            const cr = sixRaySnowCrystal((Math.round(cx) + dx) - cx, (Math.round(cy) + dy) - cy, rScaled);
            if (cr > 0.28) {
              const lum = clamp01((0.30 + cr * 0.70) * twinkle * (0.75 + 0.25 * bFactor));
              pixels[py * W + px] = mapFrostIdx(lum);
            }
          }
        }
      } else {
        const span = Math.ceil(rScaled + 1);
        for (let dy = -span; dy <= span; dy++) {
          const py = ((Math.round(cy) + dy) % H + H) % H;
          for (let dx = -span; dx <= span; dx++) {
            const px = ((Math.round(cx) + dx) % W + W) % W;
            const ddx = (Math.round(cx) + dx) - cx;
            const ddy = (Math.round(cy) + dy) - cy;
            const dist = Math.sqrt(ddx * ddx + ddy * ddy);
            if (dist <= rScaled) {
              const core = 1 - dist / Math.max(0.5, rScaled);
              const baseTone = p.kind === 'dust' ? 0.22 : 0.42;
              const lum = clamp01((baseTone + core * 0.58) * twinkle * (0.72 + 0.28 * bFactor));
              pixels[py * W + px] = mapFrostIdx(lum);
            }
          }
        }
      }
    }

    for (let s = 0; s < SNOWFALL_SPARKS.length; s++) {
      const sp = SNOWFALL_SPARKS[s];
      const wave = 0.5 - 0.5 * Math.cos(theta - sp.phase * tau);
      const pulse = Math.pow(wave, 1.8) * bFactor;
      if (pulse > 0.16) {
        const rNow = sp.r * (0.55 + 0.45 * Math.min(1.2, pulse));
        splatFourPointSparkle(
          pixels, W, H,
          sp.x * W, sp.y * H,
          rNow, rNow,
          clamp01(pulse),
          sp.warm ? mapGoldIdx : mapFrostIdx,
          true, true
        );
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

const BAYER_4X4 = new Uint8Array([
   0,  8,  2, 10,
  12,  4, 14,  6,
   3, 11,  1,  9,
  15,  7, 13,  5
]);

const BOKEH_ORBS = [
  { x0: 0.12, y0: 0.25, r: 12.5, ox:  6.0, oy:  4.5, phase: 0.00, kind: 'gold' },
  { x0: 0.37, y0: 0.72, r: 14.0, ox: -5.5, oy:  5.0, phase: 0.38, kind: 'warm' },
  { x0: 0.64, y0: 0.28, r: 11.0, ox:  5.0, oy: -4.5, phase: 0.71, kind: 'frost' },
  { x0: 0.87, y0: 0.68, r: 13.0, ox: -6.0, oy: -4.5, phase: 0.19, kind: 'gold' },
  { x0: 0.24, y0: 0.84, r:  9.0, ox:  4.5, oy: -4.0, phase: 0.56, kind: 'frost' },
  { x0: 0.51, y0: 0.46, r: 10.5, ox: -4.5, oy:  4.0, phase: 0.84, kind: 'gold' },
  { x0: 0.76, y0: 0.86, r:  9.5, ox:  4.5, oy:  4.0, phase: 0.44, kind: 'warm' }
];

const BOKEH_STARS = [
  { x: 0.22, y: 0.44, r: 9.4, phase: 0.12, eightRay: true,  warm: true },
  { x: 0.55, y: 0.17, r: 8.6, phase: 0.58, eightRay: true,  warm: false },
  { x: 0.79, y: 0.47, r: 9.8, phase: 0.86, eightRay: true,  warm: true },
  { x: 0.42, y: 0.90, r: 8.4, phase: 0.34, eightRay: true,  warm: true },
  { x: 0.07, y: 0.62, r: 6.0, phase: 0.47, eightRay: false, warm: false },
  { x: 0.32, y: 0.14, r: 5.8, phase: 0.76, eightRay: false, warm: true },
  { x: 0.67, y: 0.66, r: 6.2, phase: 0.04, eightRay: false, warm: true },
  { x: 0.91, y: 0.38, r: 5.6, phase: 0.29, eightRay: false, warm: false }
];

const BOKEH_DUST = [
  { x0: 0.16, y0: 0.56, ox:  3.5, oy: -3.5, phase: 0.22, warm: true },
  { x0: 0.45, y0: 0.26, ox: -3.5, oy:  3.5, phase: 0.67, warm: true },
  { x0: 0.60, y0: 0.78, ox:  3.5, oy:  3.0, phase: 0.91, warm: false },
  { x0: 0.83, y0: 0.16, ox: -3.0, oy: -3.5, phase: 0.11, warm: true },
  { x0: 0.95, y0: 0.88, ox:  3.0, oy: -3.0, phase: 0.51, warm: false }
];

function splatEightRayJewelStar(pixels, W, H, cx, cy, radius, power, colorMapper) {
  if (power <= 0.10) return;
  const c45 = 0.70710678;
  const diagR = radius * 0.58;
  const span = Math.ceil(radius + 1);

  for (let dy = -span; dy <= span; dy++) {
    const py = ((Math.round(cy) + dy) % H + H) % H;
    const fdy = (Math.round(cy) + dy) - cy;
    for (let dx = -span; dx <= span; dx++) {
      const px = ((Math.round(cx) + dx) % W + W) % W;
      const fdx = (Math.round(cx) + dx) - cx;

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

/**
 * Подтип 2: «Звёздное боке» (Retina 2x 280×216 -> 140×108px repeat, строгие пропорции 1:1):
 * Полупрозрачные оптические круги боке с серповидным бликом (через бесшовный 4×4 Bayer-дизеринг без тёмных пятен),
 * чёткие 8- и 4-лучевые ювелирные звёзды переднего плана и парящая золотая пыльца.
 */
function generateOrnamentBokehBgGif(palette, anim) {
  const W = 280; // кратно 4 для бесшовной 4x4 Bayer-сетки
  const H = 216; // кратно 4 для бесшовной 4x4 Bayer-сетки
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const bFactor = clamp(anim.bgIntensity / 100, 0.4, 1.5);

  // Светлые верхние диапазоны палитры (исключают тёмно-коричневую/бордовую кайму на прозрачном фоне)
  const mapBokehGold = (v) => mapGoldIdx(0.48 + 0.52 * clamp01(v), 28);
  const mapBokehFrost = (v) => mapFrostIdx(0.44 + 0.56 * clamp01(v), 24);
  const mapBokehWarm = (v) => mapBodyIdx(0.54 + 0.46 * clamp01(v), 28);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ORNAMENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    pixels.fill(0);

    // 1. Полупрозрачные плавающие круги боке второго плана (мягкое дыхание + серповидный блик линзы)
    for (let i = 0; i < BOKEH_ORBS.length; i++) {
      const orb = BOKEH_ORBS[i];
      const rawWave = 0.5 - 0.5 * Math.cos(theta - orb.phase * tau);
      const env = Math.round((0.14 + 0.86 * Math.pow(rawWave, 1.3)) * 24) / 24;
      const rNow = orb.r * (0.86 + 0.14 * env) * (0.88 + 0.12 * bFactor);
      const cx = orb.x0 * W + Math.sin(theta + orb.phase * tau) * orb.ox;
      const cy = orb.y0 * H + Math.cos(theta + orb.phase * tau) * orb.oy;
      const span = Math.ceil(rNow + 1);

      const mapper = orb.kind === 'warm'
        ? mapBokehWarm
        : (orb.kind === 'frost' ? mapBokehFrost : mapBokehGold);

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

          const nx = ddx / rNow;
          const ny = ddy / rNow;
          const crescent = clamp01(0.70 + 0.30 * (-nx * 0.65 - ny * 0.75));

          let discAlpha;
          let rimLum;
          if (rNorm < 0.74) {
            const innerT = rNorm / 0.74;
            discAlpha = (0.12 + 0.14 * innerT * innerT) * crescent;
            rimLum = 0.25 + 0.30 * innerT;
          } else {
            const u = (rNorm - 0.74) / 0.26;
            const rimBell = Math.sin(u * Math.PI);
            discAlpha = (0.24 * (1 - u) + 0.56 * rimBell) * crescent;
            rimLum = 0.40 + 0.60 * rimBell * crescent;
          }

          const alpha = discAlpha * env * bFactor;
          const threshold = (BAYER_4X4[((py & 3) << 2) | (px & 3)] + 0.5) / 16;
          if (alpha > threshold) {
            pixels[py * W + px] = mapper(rimLum);
          }
        }
      }
    }

    // 2. Тонкая золотая и морозная звёздная пыльца
    for (let d = 0; d < BOKEH_DUST.length; d++) {
      const dt = BOKEH_DUST[d];
      const wave = 0.5 - 0.5 * Math.cos(theta - dt.phase * tau);
      const pulse = Math.pow(wave, 1.4) * bFactor;
      if (pulse <= 0.20) continue;

      const cx = dt.x0 * W + Math.sin(theta + dt.phase * tau) * dt.ox;
      const cy = dt.y0 * H + Math.cos(theta + dt.phase * tau) * dt.oy;
      const mapper = dt.warm ? mapBokehGold : mapBokehFrost;

      for (let dy = -1; dy <= 1; dy++) {
        const py = ((Math.round(cy) + dy) % H + H) % H;
        for (let dx = -1; dx <= 1; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > 1) continue;
          const px = ((Math.round(cx) + dx) % W + W) % W;
          const isCore = dx === 0 && dy === 0;
          if (isCore || pulse > 0.55) {
            pixels[py * W + px] = mapper(isCore ? clamp01(0.55 + 0.45 * pulse) : 0.35);
          }
        }
      }
    }

    // 3. Чёткие 8- и 4-лучевые ювелирные звёзды переднего плана
    for (let s = 0; s < BOKEH_STARS.length; s++) {
      const st = BOKEH_STARS[s];
      const wave = 0.5 - 0.5 * Math.cos(theta - st.phase * tau);
      const pulse = Math.pow(wave, 1.65) * bFactor;
      if (pulse <= 0.12) continue;

      const rNow = st.r * (0.52 + 0.48 * Math.min(1.22, pulse));
      const mapper = st.warm ? mapBokehGold : mapBokehFrost;
      if (st.eightRay) {
        splatEightRayJewelStar(pixels, W, H, st.x * W, st.y * H, rNow, clamp01(pulse), mapper);
      } else {
        splatFourPointSparkle(
          pixels, W, H,
          st.x * W, st.y * H,
          rNow * 1.05, rNow * 0.95,
          clamp01(pulse),
          mapper,
          true, true
        );
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/**
 * Подтип 3: «Хвойный кант» (240×156 -> CSS 160×104px repeat-x, верхняя еловая нить с 4-цветными огоньками + снежная пыльца).
 */
function generateOrnamentGarlandBgGif(palette, anim) {
  const W = 240;
  const H = 156;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const bFactor = clamp(anim.bgIntensity / 100, 0.4, 1.5);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ORNAMENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  // Предрасчёт статической пушистой хвойной нити вдоль верхнего края (2 фестона по 120px)
  const staticBuf = new Uint8Array(W * H);
  const wireY = new Float32Array(W);

  for (let x = 0; x < W; x++) {
    const u = ((x % 120) / 120) - 0.5;
    wireY[x] = 4.6 + (1 - 4 * u * u) * 7.4;
  }

  // Плотная сердцевина хвойного фестона
  for (let x = 0; x < W; x++) {
    const wy = wireY[x];
    const wave = 0.6 * Math.sin((x / W) * tau * 18) + 0.4 * Math.cos((x / W) * tau * 30);
    const rad = 3.1 + wave * 0.45;
    const y0 = Math.max(0, Math.floor(wy - rad));
    const y1 = Math.min(H - 1, Math.ceil(wy + rad));
    for (let y = y0; y <= y1; y++) {
      const shade = clamp01(1 - (y - (wy - rad)) / (rad * 2.1));
      staticBuf[y * W + x] = mapPineIdx(0.12 + shade * 0.48);
    }
  }

  // Расходящиеся объёмные хвоинки вдоль фестонов
  for (let arch = 0; arch < 2; arch++) {
    const base = arch * 120;
    for (let off = 6; off <= 114; off += 8) {
      const sx = base + off;
      const sy = wireY[sx];
      const slope = Math.atan2(wireY[(sx + 3) % W] - wireY[(sx - 3 + W) % W], 6);
      const dir = off <= 60 ? slope : Math.PI - slope;
      for (let side = -1; side <= 1; side += 2) {
        const ang = (off <= 60 ? dir + side * 0.56 : Math.PI + slope + side * 0.56);
        const len = 8.4;
        for (let s = 0; s <= 10; s++) {
          const t = s / 10;
          const px = ((Math.round(sx + Math.cos(ang) * len * t) % W) + W) % W;
          const py = Math.round(sy + Math.sin(ang) * len * t);
          if (py >= 0 && py < H) {
            const lit = side < 0 ? 0.46 + t * 0.46 : 0.22 + t * 0.34;
            staticBuf[py * W + px] = mapPineIdx(lit);
            if (py + 1 < H && t < 0.7) {
              staticBuf[(py + 1) * W + px] = mapPineIdx(lit * 0.72);
            }
          }
        }
      }
    }
  }

  // 6 праздничных лампочек на тайл 240px (шаг 40px: золото, рубин, изумруд, лёд)
  const bulbXs = [20, 60, 100, 140, 180, 220];
  const bulbMappers = [mapGoldIdx, mapRubyIdx, mapIceBulbIdx, mapGoldIdx, mapPineIdx, mapRubyIdx];
  const bulbPhases = [0.00, 0.36, 0.68, 0.18, 0.52, 0.84];

  // Цоколи патронов лампочек
  for (let b = 0; b < bulbXs.length; b++) {
    const bx = bulbXs[b];
    const capY = Math.round(wireY[bx] + 3.2);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const py = capY + dy;
        const px = (bx + dx + W) % W;
        if (py >= 0 && py < H) staticBuf[py * W + px] = mapGoldIdx(0.24 + (1 - Math.abs(dx) * 0.4) * 0.25);
      }
    }
  }

  const lowerFlakes = [
    { x0: 0.14, y0: 0.34, r: 3.6, phase: 0.12, crystal: true },
    { x0: 0.48, y0: 0.72, r: 2.2, phase: 0.54, crystal: false },
    { x0: 0.78, y0: 0.48, r: 3.8, phase: 0.82, crystal: true },
    { x0: 0.31, y0: 0.86, r: 4.4, phase: 0.26, star: true },
    { x0: 0.64, y0: 0.38, r: 4.2, phase: 0.71, star: true },
    { x0: 0.91, y0: 0.78, r: 2.0, phase: 0.41, crystal: false }
  ];

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    pixels.set(staticBuf);

    // 1. Мерцание 6 стеклянных лампочек на хвойном канте
    for (let b = 0; b < bulbXs.length; b++) {
      const bx = bulbXs[b];
      const cy = wireY[bx] + 7.2;
      const mapper = bulbMappers[b];
      const rawWave = 0.5 - 0.5 * Math.cos(theta - bulbPhases[b] * tau);
      const pulse = clamp01(Math.pow(rawWave, 1.35) * bFactor);

      // Лучи звезды на пике вспышки лампочки
      if (pulse > 0.28) {
        const rayR = (5.2 + 3.8 * pulse) * (0.85 + 0.15 * bFactor);
        splatFourPointSparkle(pixels, W, H, bx, cy, rayR, rayR * 0.9, pulse, mapper, true, false);
      }

      // Каплевидная стеклянная колба лампочки
      for (let dy = -4; dy <= 4; dy++) {
        const py = Math.round(cy) + dy;
        if (py < 0 || py >= H) continue;
        const ny = (py - cy) / 3.8;
        if (ny < -0.92 || ny > 1.05) continue;
        const rx = 2.7 * (0.68 + 0.32 * Math.sin(clamp01((ny + 1) / 2) * Math.PI * 0.88));
        for (let dx = -3; dx <= 3; dx++) {
          const nx = dx / Math.max(0.5, rx);
          const rNorm = Math.sqrt(nx * nx + ny * ny);
          if (rNorm <= 1.02) {
            const px = (bx + dx + W) % W;
            const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, rNorm * rNorm)));
            const spec = Math.exp(-((nx + 0.32) * (nx + 0.32) + (ny + 0.32) * (ny + 0.32)) / 0.18) * 0.45;
            const lum = clamp01(0.18 + dome * (0.30 + 0.52 * pulse) + spec);
            pixels[py * W + px] = mapper(lum);
          }
        }
      }
    }

    // 2. Парящие ниже гирлянды снежные кристаллы и золотые искорки (y = 32..H-6)
    const zoneTop = 32;
    const zoneH = H - 38;
    for (let i = 0; i < lowerFlakes.length; i++) {
      const fl = lowerFlakes[i];
      const wave = 0.5 - 0.5 * Math.cos(theta - fl.phase * tau);
      if (fl.star) {
        const p = Math.pow(wave, 1.7) * bFactor;
        if (p > 0.16) {
          const rNow = fl.r * (0.55 + 0.45 * Math.min(1.2, p));
          splatFourPointSparkle(
            pixels, W, H,
            fl.x0 * W, zoneTop + fl.y0 * zoneH,
            rNow, rNow, clamp01(p), mapGoldIdx, true, false
          );
        }
      } else {
        const life = (phase + fl.phase) % 1;
        const env = Math.sin(life * Math.PI);
        if (env < 0.18) continue;
        const cy = zoneTop + ((fl.y0 + life * 0.45) % 1) * zoneH;
        const cx = (fl.x0 * W + Math.sin(theta + fl.phase * tau) * 3.8 + W) % W;
        const span = Math.ceil(fl.r + 1);
        for (let dy = -span; dy <= span; dy++) {
          const py = Math.round(cy) + dy;
          if (py < zoneTop || py >= H - 3) continue;
          for (let dx = -span; dx <= span; dx++) {
            const px = ((Math.round(cx) + dx) % W + W) % W;
            const ddx = (Math.round(cx) + dx) - cx;
            const ddy = py - cy;
            const v = fl.crystal
              ? sixRaySnowCrystal(ddx, ddy, fl.r)
              : clamp01(1 - Math.sqrt(ddx * ddx + ddy * ddy) / Math.max(0.6, fl.r));
            if (v > 0.28) {
              pixels[py * W + px] = mapFrostIdx(clamp01(v * env * (0.72 + 0.28 * bFactor)));
            }
          }
        }
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

function generateOrnamentBgGif(subtype, palette, anim) {
  if (subtype === 'bokeh') return generateOrnamentBokehBgGif(palette, anim);
  if (subtype === 'garland') return generateOrnamentGarlandBgGif(palette, anim);
  return generateOrnamentSnowfallBgGif(palette, anim);
}

/* =========================================================================
   1B. ГЕНЕРАТОР 5 ВАРИАНТОВ КАЧАЮЩИХСЯ 3D ЁЛОЧНЫХ ИГРУШЕК (152×168 -> 76×84)
   ========================================================================= */

/**
 * Вычисляет профиль радиуса R(ly) для винтажной ёлочной капли-шпиля ('finial', ly: 31..151).
 */
function evalFinialProfileRadius(ly) {
  if (ly < 31 || ly > 151) return -1;
  if (ly < 42) {
    // Верхняя бусина-перехват шейки
    const u = (ly - 31) / 11;
    return 7.5 + 5.8 * Math.sin(u * Math.PI);
  }
  if (ly < 98) {
    // Плавное куполообразное расширение капли (максимум R = 38.5 при ly ~ 72)
    const u = (ly - 42) / 56;
    return 8.8 + 29.7 * Math.sin(Math.pow(u, 0.82) * Math.PI * 0.86);
  }
  // Вытянутый хрустальный шпиль книзу
  const u = (ly - 98) / 53;
  return Math.max(0.9, 21.3 * Math.pow(1 - u, 1.55));
}

/**
 * Вычисляет профиль радиуса R(ly) для праздничного колокольчика ('bell', ly: 34..125).
 */
function evalBellProfileRadius(ly) {
  if (ly < 34 || ly > 125) return -1;
  if (ly < 64) {
    // Верхний сферический купол колокольчика
    const u = (ly - 34) / 30;
    return 6.0 + 24.5 * Math.sin(u * Math.PI * 0.5);
  }
  if (ly < 114) {
    // Плавная талия и акустический раструб юбочки
    const u = (ly - 64) / 50;
    return 30.5 + 15.0 * Math.pow(u, 2.15);
  }
  // Двойной литой ободок по краю раструба
  const u = (ly - 114) / 11;
  return 45.5 + 2.6 * Math.sin(u * Math.PI);
}

/**
 * Генератор прозрачного Retina 2x GIF 152×168 (отображается как 76×84px, 20 FPS, < 80 КБ):
 * Физическое маятниковое качание вокруг верхнего крепления нити (76, 2),
 * динамическое 3D-освещение с живым скользящим бликом и мерцающие вокруг искорки.
 */
function generateSwingingOrnament152x168Gif(palette, anim) {
  const W = 152;
  const H = 168;
  const tau = Math.PI * 2;
  const frameCount = anim.frameCount;
  const shape = anim.ornamentShape || 'bauble';
  const maxAngleRad = ((anim.swayDeg || 5.6) * Math.PI) / 180;

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: ORNAMENT_FRAME_DELAY_CS,
    transparent: true,
    transparentIndex: 0
  });

  const pivotX = 76.0;
  const pivotYByShape = {
    bauble: 15.0,
    finial: 9.5,
    star: 18.0,
    bell: 14.5,
    gift: 17.5
  };
  const pivotY = pivotYByShape[shape] || 15.0;

  // Мировые искорки вокруг отцентрированной игрушки (не вращаются вместе с нитью — парят в воздухе)
  const ambientSparks = [
    { x: 22,  y: 44,  r: 7.2, phase: 0.08, warm: true },
    { x: 131, y: 52,  r: 8.4, phase: 0.54, warm: true },
    { x: 19,  y: 124, r: 6.6, phase: 0.78, warm: false },
    { x: 132, y: 132, r: 7.6, phase: 0.31, warm: true }
  ];

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const theta = phase * tau;
    const swingSin = Math.sin(theta);
    const breath = 0.5 - 0.5 * Math.cos(theta);
    const angle = maxAngleRad * swingSin;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // Смещение студийного блика в локальных координатах игрушки при её наклоне
    const lightTiltX = -0.38 - swingSin * 0.22;
    const lightTiltY = -0.46;

    pixels.fill(0);

    for (let y = 0; y < H; y++) {
      const dy0 = y - pivotY;
      for (let x = 0; x < W; x++) {
        const dx0 = x - pivotX;
        // Перевод пикселя (x, y) в локальные координаты подвешенной игрушки (lx, ly)
        const lx = dx0 * cosA - dy0 * sinA;
        const ly = dx0 * sinA + dy0 * cosA;
        if (ly < 0 || ly > 160 || Math.abs(lx) > 64) continue;

        const idx = y * W + x;

        // 1. Общая золотая нить подвеса (ly: 0..16) и крепёжное колечко
        const ringCy = shape === 'gift' ? 21.0 : (shape === 'bell' ? 18.5 : 20.0);
        if (ly <= ringCy - 3.6 && Math.abs(lx) <= 1.05) {
          const cordGlint = 0.42 + 0.35 * Math.sin(ly * 0.55 - theta) + (1 - Math.abs(lx)) * 0.22;
          pixels[idx] = mapGoldIdx(cordGlint);
          continue;
        }

        const ringDist = Math.abs(Math.sqrt(lx * lx + (ly - ringCy) * (ly - ringCy)) - 4.6);
        if (ringDist <= 1.35 && ly <= ringCy + 4.8) {
          const tubeLit = 0.38 + (1 - ringDist / 1.4) * 0.42 + 0.20 * breath;
          pixels[idx] = mapGoldIdx(tubeLit);
          continue;
        }

        // 2. Отрисовка выбранной 3D формы игрушки
        if (shape === 'bauble') {
          // Корончатый металлический колпачок с зубчиками (ly: 24..36)
          const capD = sdRoundBox(lx, ly, 0, 30.0, 10.6, 5.4, 2.2);
          if (capD <= 0 && ly < 36.2) {
            const cyl = clamp01(1 - Math.abs(lx - (-2.8)) / 12.5);
            const rib = 0.12 * Math.cos(lx * 1.45);
            pixels[idx] = mapGoldIdx(0.24 + cyl * 0.58 + rib + 0.14 * breath);
            continue;
          }

          // Стеклянный шар (центр (0, 86), R = 51.5)
          const cy = 86.0;
          const R = 51.5;
          const sy = ly - cy;
          const rSq = lx * lx + sy * sy;
          if (rSq <= R * R) {
            const nx = lx / R;
            const ny = sy / R;
            const nz = Math.sqrt(Math.max(0.015, 1 - rSq / (R * R)));

            const diff = clamp01(nx * lightTiltX + ny * lightTiltY + nz * 0.79);
            const fresnelRim = Math.pow(1 - nz, 2.3) * 0.26;
            // Изогнутый студийный блик окна на стекле
            const spDx = nx - (lightTiltX * 0.85);
            const spDy = ny - (-0.38);
            const glassSpec = Math.exp(-(spDx * spDx * 9.5 + spDy * spDy * 14.0)) * 0.88;
            const subSpec = Math.exp(-((nx - 0.38) * (nx - 0.38) + (ny - 0.42) * (ny - 0.42)) * 11.0) * 0.20;

            // Ювелирный пояс по экватору шара с 3D-перспективой по углу сферы asin(nx)
            if (Math.abs(sy) <= 12.4) {
              const absSy = Math.abs(sy);
              if (absSy >= 9.8) {
                pixels[idx] = mapGoldIdx(0.26 + diff * 0.52 + glassSpec * 0.65);
              } else {
                const lon = Math.asin(clamp(nx, -0.999, 0.999));
                const cell = Math.abs((((lon / Math.PI) * 9.0 + 18) % 1) - 0.5) * 2.0; // 0..1
                const diamond = cell + (absSy / 9.8);
                if (Math.abs(diamond - 0.92) <= 0.20) {
                  pixels[idx] = mapGoldIdx(0.32 + diff * 0.48 + glassSpec * 0.60);
                } else if (diamond < 0.36) {
                  pixels[idx] = mapFrostIdx(0.42 + diff * 0.42 + glassSpec * 0.55);
                } else {
                  pixels[idx] = mapBodyIdx(0.14 + diff * 0.54 + fresnelRim + glassSpec * 0.75);
                }
              }
            } else {
              const crownShadow = sy < -42 ? 0.12 : 0;
              const val = 0.08 + diff * 0.58 + fresnelRim + subSpec + glassSpec - crownShadow;
              pixels[idx] = mapBodyIdx(val);
            }
          }
        } else if (shape === 'finial') {
          // Корончатый колпачок капли (ly: 23.5..32)
          const capD = sdRoundBox(lx, ly, 0, 27.8, 7.8, 4.2, 1.8);
          if (capD <= 0 && ly < 32.2) {
            const cyl = clamp01(1 - Math.abs(lx + 2.2) / 9.5);
            pixels[idx] = mapGoldIdx(0.26 + cyl * 0.58 + 0.14 * breath);
            continue;
          }

          const profR = evalFinialProfileRadius(ly);
          if (profR > 0 && Math.abs(lx) <= profR) {
            const nx = lx / profR;
            const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx));
            const dr = (evalFinialProfileRadius(ly - 1.5) - evalFinialProfileRadius(ly + 1.5)) / 3.0;
            const ny = clamp(dr * 0.55, -0.75, 0.75);

            const diff = clamp01(nx * lightTiltX + ny * lightTiltY + nz * 0.78);
            const lon = Math.asin(clamp(nx, -0.999, 0.999));
            // Спиральные сатиновые грани капли
            const flute = 0.5 + 0.5 * Math.cos(lon * 7.0 + (ly - 40) * 0.095);
            const spDx = nx - (lightTiltX * 0.85);
            const spDy = (ly - 68) / 34;
            const spec = Math.exp(-(spDx * spDx * 11.0 + spDy * spDy * 3.2)) * 0.82;
            const rim = Math.pow(1 - nz, 2.2) * 0.24;

            // Золотые пояски на перехвате шейки и по экватору капли
            if (Math.abs(ly - 42.0) <= 2.1 || Math.abs(ly - 72.5) <= 3.4) {
              const stud = 0.5 + 0.5 * Math.cos(lon * 12);
              if (Math.abs(ly - 72.5) <= 1.3 && stud > 0.68) {
                pixels[idx] = mapFrostIdx(0.48 + diff * 0.45 + spec * 0.4);
              } else {
                pixels[idx] = mapGoldIdx(0.28 + diff * 0.54 + spec * 0.55);
              }
            } else {
              const val = 0.10 + diff * 0.50 + flute * 0.14 + rim + spec;
              pixels[idx] = mapBodyIdx(val);
            }
          }
        } else if (shape === 'star') {
          // Ушко-держатель над верхним лучом звезды
          const capD = sdRoundBox(lx, ly, 0, 26.5, 5.4, 3.2, 1.4);
          if (capD <= 0 && ly < 30.0) {
            pixels[idx] = mapGoldIdx(0.32 + (1 - Math.abs(lx) / 6) * 0.52);
            continue;
          }

          // 3D гранёная 5-конечная звезда с центром (0, 86)
          const cy = 86.0;
          const sy = ly - cy;
          const r = Math.sqrt(lx * lx + sy * sy);
          if (r <= 58.0) {
            let ang = Math.atan2(sy, lx) + Math.PI * 0.5; // 0 = верхний луч
            if (ang < 0) ang += tau;
            const sector = tau / 5; // 72°
            const halfSec = sector * 0.5; // 36°
            const sectorIdx = Math.floor(ang / sector);
            const localA = (ang % sector);
            const signedA = localA <= halfSec ? localA : localA - sector; // -36°..+36°
            const absA = Math.abs(signedA);

            // Точное пересечение луча с прямолинейной кромкой звезды от R_out=56 до R_in=23.5
            const rOut = 56.0;
            const rIn = 23.5;
            const xTip = 0, yTip = -rOut;
            const xVal = rIn * Math.sin(halfSec), yVal = -rIn * Math.cos(halfSec);
            const dirX = Math.sin(absA), dirY = -Math.cos(absA);
            const edgeDx = xVal - xTip, edgeDy = yVal - yTip;
            const denom = dirX * edgeDy - dirY * edgeDx;
            const tRay = Math.abs(denom) > 1e-5 ? ((xTip * edgeDy - yTip * edgeDx) / denom) : rIn;

            if (r <= tRay) {
              // Центральный рубиновый/акцентный кабошон в золотой оправе
              if (r <= 12.2) {
                const jnx = lx / 12.2;
                const jny = sy / 12.2;
                const jnz = Math.sqrt(Math.max(0.05, 1 - (r * r) / (12.2 * 12.2)));
                const jDiff = clamp01(jnx * lightTiltX + jny * lightTiltY + jnz * 0.82);
                const jSpec = Math.exp(-((jnx + 0.34) * (jnx + 0.34) + (jny + 0.34) * (jny + 0.34)) * 9) * 0.85;
                pixels[idx] = mapBodyIdx(0.18 + jDiff * 0.56 + jSpec);
              } else if (r <= 15.2) {
                const ringShade = 0.36 + 0.48 * clamp01((-lx * 0.4 - sy * 0.5) / 15 + 0.5);
                pixels[idx] = mapGoldIdx(ringShade + 0.16 * breath);
              } else {
                // Двухскатная 3D-фаска каждого луча звезды
                const rayCenterAng = sectorIdx * sector - Math.PI * 0.5;
                const bevelSide = signedA >= 0 ? 1 : -1;
                const normAng = rayCenterAng + bevelSide * (Math.PI * 0.36);
                const fnx = Math.cos(normAng) * 0.58;
                const fny = Math.sin(normAng) * 0.58;
                const fnz = 0.81;

                const facetLight = clamp01(fnx * (lightTiltX * 1.35) + fny * lightTiltY + fnz * 0.72);
                const ridgeGlow = Math.exp(-(absA * absA) / 0.008) * 0.34;
                const edgeBevel = r > tRay - 2.2 ? 0.14 : 0;
                const specFlash = Math.pow(facetLight, 4.5) * 0.52;

                pixels[idx] = mapGoldIdx(0.16 + facetLight * 0.58 + ridgeGlow + specFlash - edgeBevel);
              }
            }
          }
        } else if (shape === 'bell') {
          // Пышный праздничный бант у основания кольца (ly: 20..44)
          const loopLD = Math.abs(Math.sqrt((lx + 15.5) * (lx + 15.5) + (ly - 29.5) * (ly - 29.5) * 1.45) - 10.2) - 4.2;
          const loopRD = Math.abs(Math.sqrt((lx - 15.5) * (lx - 15.5) + (ly - 29.5) * (ly - 29.5) * 1.45) - 10.2) - 4.2;
          const knotD = sdRoundBox(lx, ly, 0, 29.5, 6.2, 5.4, 2.6);

          if ((knotD <= 0 || loopLD <= 0 || loopRD <= 0) && ly <= 42.0) {
            const bowShade = knotD <= 0
              ? 0.44 + (1 - Math.abs(lx) / 7) * 0.42
              : 0.24 + clamp01((32 - ly) / 14) * 0.44 + 0.22 * (1 - Math.min(Math.abs(loopLD), Math.abs(loopRD)) / 4.4);
            pixels[idx] = mapBodyIdx(bowShade + 0.12 * breath);
            continue;
          }

          // Язычок-бусина колокольчика со вторичной инерцией (отставание по фазе при качании!)
          const clapperCx = 8.4 * Math.sin(theta - 0.58);
          const clapperCy = 131.5;
          const clapperR = Math.sqrt((lx - clapperCx) * (lx - clapperCx) + (ly - clapperCy) * (ly - clapperCy));
          if (clapperR <= 8.2 && ly >= 122.0) {
            const cnx = (lx - clapperCx) / 8.2;
            const cny = (ly - clapperCy) / 8.2;
            const cnz = Math.sqrt(Math.max(0.05, 1 - (clapperR * clapperR) / 67.24));
            const cDiff = clamp01(cnx * lightTiltX + cny * lightTiltY + cnz * 0.8);
            const cSpec = Math.exp(-((cnx + 0.35) * (cnx + 0.35) + (cny + 0.35) * (cny + 0.35)) * 8) * 0.75;
            pixels[idx] = mapBodyIdx(0.20 + cDiff * 0.56 + cSpec);
            continue;
          }

          // Литой золотой купол и раструб колокольчика (ly: 34..125)
          const bellR = evalBellProfileRadius(ly);
          if (bellR > 0 && Math.abs(lx) <= bellR) {
            const nx = lx / bellR;
            const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx));
            const dr = (evalBellProfileRadius(ly - 1.5) - evalBellProfileRadius(ly + 1.5)) / 3.0;
            const ny = clamp(dr * 0.5, -0.7, 0.7);

            const diff = clamp01(nx * lightTiltX + ny * lightTiltY + nz * 0.78);
            const metalBand = Math.exp(-((nx - (lightTiltX * 0.72)) * (nx - (lightTiltX * 0.72))) * 10.5) * 0.72;
            const rim = Math.pow(1 - nz, 2.2) * 0.22;

            // Акцентная гравированная полоска над раструбом
            if (Math.abs(ly - 106.0) <= 3.2) {
              pixels[idx] = mapBodyIdx(0.22 + diff * 0.56 + metalBand * 0.5);
            } else {
              const underBowShadow = ly < 42 ? 0.14 : 0;
              pixels[idx] = mapGoldIdx(0.14 + diff * 0.54 + metalBand + rim - underBowShadow);
            }
          }
        } else {
          // 'gift': Подвешенная 3D подарочная коробка с лёгким шармовым наклоном (+3.5°) и бантом
          const tilt = 0.06;
          const ct = Math.cos(tilt), st = Math.sin(tilt);
          const gx = lx * ct - (ly - 84) * st;
          const gy = lx * st + (ly - 84) * ct + 84;

          const sheenPos = -58 + phase * 116;
          const diag = gx * 0.68 + (gy - 88) * 0.42;
          const diagDist = Math.min(
            Math.abs(diag - sheenPos),
            Math.abs(diag - (sheenPos - 116)),
            Math.abs(diag - (sheenPos + 116))
          );
          const boxSheen = Math.exp(-(diagDist * diagDist) / 150) * 0.52;

          // Объёмный бант на крышке подарка
          const bLoopL = Math.abs(Math.sqrt((gx + 14.5) * (gx + 14.5) + (gy - 37.5) * (gy - 37.5) * 1.4) - 9.6) - 3.8;
          const bLoopR = Math.abs(Math.sqrt((gx - 14.5) * (gx - 14.5) + (gy - 37.5) * (gy - 37.5) * 1.4) - 9.6) - 3.8;
          const bKnot = sdRoundBox(gx, gy, 0, 39.5, 5.8, 5.0, 2.4);

          const lidD = sdRoundBox(gx, gy, 0, 53.5, 42.5, 8.5, 3.6);
          const bodyD = sdRoundBox(gx, gy, 0, 96.0, 38.5, 35.0, 5.5);

          if (lidD <= 0 || bodyD <= 0) {
            const isLid = lidD <= 0;
            const isVertRib = Math.abs(gx) <= 7.4;
            const isHorzRib = !isLid && Math.abs(gy - 96.0) <= 6.8;

            if (isVertRib || isHorzRib) {
              const ribCenter = isVertRib ? 1 - Math.abs(gx) / 7.8 : 1 - Math.abs(gy - 96.0) / 7.2;
              const goldTrim = (isVertRib && Math.abs(gx) >= 5.7) || (isHorzRib && Math.abs(gy - 96.0) >= 5.2);
              if (goldTrim) {
                pixels[idx] = mapGoldIdx(0.36 + boxSheen * 0.8);
              } else {
                pixels[idx] = mapFrostIdx(0.36 + ribCenter * 0.34 + boxSheen * 0.65);
              }
            } else {
              const sideGrad = clamp01(0.55 - (gx / 85) * (1 + swingSin * 0.35));
              const underLidShadow = (!isLid && gy < 68.5) ? 0.20 : 0;
              const topBevel = (isLid && gy < 47.5) ? 0.16 : 0;
              pixels[idx] = mapBodyIdx(0.14 + sideGrad * 0.48 + topBevel - underLidShadow + boxSheen);
            }
          } else if ((bKnot <= 0 || bLoopL <= 0 || bLoopR <= 0) && gy <= 46.5) {
            const bowLit = bKnot <= 0
              ? 0.48 + 0.42 * breath
              : 0.28 + clamp01((42 - gy) / 14) * 0.40 + boxSheen * 0.65;
            pixels[idx] = mapGoldIdx(bowLit);
          }
        }
      }
    }

    // 3. Воздушные мерцающие искорки вокруг качающейся игрушки
    for (let s = 0; s < ambientSparks.length; s++) {
      const sp = ambientSparks[s];
      const wave = 0.5 - 0.5 * Math.cos(theta - sp.phase * tau);
      const pulse = Math.pow(wave, 1.65);
      if (pulse > 0.14) {
        const rNow = sp.r * (0.48 + 0.52 * pulse);
        splatFourPointSparkle(
          pixels, W, H,
          sp.x, sp.y,
          rNow, rNow,
          pulse,
          sp.warm ? mapGoldIdx : mapFrostIdx,
          false, false
        );
      }
    }

    encoder.addFrame(pixels);
  }

  return encoder.finish();
}
/* =========================================================================
   2. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
   ========================================================================= */

function saveOrnamentState() {
  writeSectionState('ornament', {
    subtype: stateOrnament.subtype,
    ornamentShape: stateOrnament.ornamentShape,
    layoutMode: stateOrnament.layoutMode,
    swayMode: stateOrnament.swayMode,
    bgIntensity: stateOrnament.bgIntensity,
    wrapMode: stateOrnament.wrapMode,
    channelMode: stateOrnament.channelMode,
    presetKey: stateOrnament.presetKey,
    baseProjectKey: stateOrnament.baseProjectKey,
    previewTheme: stateOrnament.previewTheme,
    leadText: stateOrnament.leadText,
    validText: stateOrnament.validText,
    offerTitle: stateOrnament.offerTitle,
    claimBadge: stateOrnament.claimBadge,
    depositPrefix: stateOrnament.depositPrefix,
    promoCode: stateOrnament.promoCode,
    promoHref: stateOrnament.promoHref,
    termsNote: stateOrnament.termsNote,
    accentColor: stateOrnament.accentColor,
    shimmerColor: stateOrnament.shimmerColor,
    borderDarkColor: stateOrnament.borderDarkColor,
    cardBgColor: stateOrnament.cardBgColor,
    titleColor: stateOrnament.titleColor,
    highlightColor: stateOrnament.highlightColor,
    previewEmailBg: stateOrnament.previewEmailBg,
    bottomPadding: stateOrnament.bottomPadding,
    speedKey: stateOrnament.speedKey,
    cdnUrls: {
      toy: stateOrnament.cdnUrls.toy,
      bgSnowfall: stateOrnament.cdnUrls.bgSnowfall,
      bgBokeh: stateOrnament.cdnUrls.bgBokeh,
      bgGarland: stateOrnament.cdnUrls.bgGarland
    }
  });
}

function loadOrnamentState() {
  const saved = readSectionState('ornament', null);
  if (saved && typeof saved === 'object') {
    stateOrnament.subtype = sanitizeEnum(saved.subtype, VALID_SUBTYPES, 'snowfall');
    stateOrnament.ornamentShape = sanitizeEnum(saved.ornamentShape, VALID_SHAPES, 'bauble');
    stateOrnament.layoutMode = sanitizeEnum(saved.layoutMode, VALID_LAYOUTS, 'open');
    stateOrnament.swayMode = sanitizeEnum(saved.swayMode, VALID_SWAYS, 'normal');
    stateOrnament.bgIntensity = sanitizeInt(saved.bgIntensity, 40, 150, 100);
    stateOrnament.wrapMode = sanitizeEnum(saved.wrapMode, VALID_WRAPS, 'table');
    stateOrnament.channelMode = sanitizeEnum(saved.channelMode, VALID_CHANNELS, 'email');
    stateOrnament.previewTheme = sanitizeEnum(saved.previewTheme, VALID_PREVIEW_THEMES, 'base');

    stateOrnament.leadText = sanitizeStr(saved.leadText, 120, stateOrnament.leadText);
    stateOrnament.validText = sanitizeStr(saved.validText, 64, stateOrnament.validText);
    stateOrnament.offerTitle = sanitizeStr(saved.offerTitle, 48, stateOrnament.offerTitle);
    stateOrnament.claimBadge = sanitizeStr(saved.claimBadge, 40, stateOrnament.claimBadge);
    stateOrnament.depositPrefix = sanitizeStr(saved.depositPrefix, 48, stateOrnament.depositPrefix);
    stateOrnament.promoCode = sanitizeStr(saved.promoCode, 24, stateOrnament.promoCode).toUpperCase();
    stateOrnament.promoHref = sanitizeUrl(
      typeof saved.promoHref === 'string' ? saved.promoHref : stateOrnament.promoHref,
      240
    );
    stateOrnament.termsNote = sanitizeStr(saved.termsNote, 180, stateOrnament.termsNote);

    stateOrnament.bottomPadding = sanitizeInt(saved.bottomPadding, 0, 48, 16);
    stateOrnament.speedKey = sanitizeEnum(saved.speedKey, VALID_SPEED_KEYS, 'calm');

    const rawCardBg = sanitizeHex(saved.cardBgColor, '#22242E');
    const rawEmailBg = sanitizeHex(saved.previewEmailBg, '#1A1A22');

    const inferredProject = PROJECT_PRESET_KEYS.includes(saved.baseProjectKey)
      ? saved.baseProjectKey
      : inferProjectKeyByBg(ORNAMENT_PRESETS, rawCardBg, rawEmailBg, 'n1bet');

    const activeKey = ALL_PRESET_KEYS.includes(saved.presetKey)
      ? saved.presetKey
      : 'festive';

    stateOrnament.baseProjectKey = inferredProject;
    stateOrnament.presetKey = activeKey;

    const resolved = getResolvedOrnamentTheme();
    stateOrnament.accentColor = sanitizeHex(saved.accentColor, resolved.accentColor);
    stateOrnament.shimmerColor = sanitizeHex(saved.shimmerColor, resolved.shimmerColor);
    stateOrnament.borderDarkColor = sanitizeHex(saved.borderDarkColor, resolved.borderDarkColor);
    stateOrnament.titleColor = sanitizeHex(saved.titleColor, resolved.titleColor);
    stateOrnament.highlightColor = sanitizeHex(saved.highlightColor, resolved.highlightColor);
    stateOrnament.cardBgColor = resolved.cardBgColor;
    stateOrnament.previewEmailBg = rawEmailBg;

    if (saved.cdnUrls && typeof saved.cdnUrls === 'object') {
      stateOrnament.cdnUrls.toy = sanitizeUrl(saved.cdnUrls.toy);
      stateOrnament.cdnUrls.bgSnowfall = sanitizeUrl(saved.cdnUrls.bgSnowfall);
      stateOrnament.cdnUrls.bgBokeh = sanitizeUrl(saved.cdnUrls.bgBokeh);
      stateOrnament.cdnUrls.bgGarland = sanitizeUrl(saved.cdnUrls.bgGarland);
    }
  } else {
    const resolved = getResolvedOrnamentTheme();
    stateOrnament.cardBgColor = resolved.cardBgColor;
    stateOrnament.previewEmailBg = resolved.previewEmailBg;
  }

  const activePreset = ORNAMENT_PRESETS[stateOrnament.presetKey] || ORNAMENT_PRESETS.festive || ORNAMENT_PRESETS.n1bet;
  seedDefaultCdnUrls(stateOrnament.cdnUrls, activePreset);
}

/* =========================================================================
   3. ПАЛИТРА БЛОКА (BASE + DARK MODE) И СБОРКА ТАБЛИЧНОГО EMAIL / INBOX HTML
   ========================================================================= */

function buildSingleOrnamentSurfacePalette(params) {
  const {
    hostBgHex,
    cardBgHex,
    rawSubHex,
    presetPillHex,
    dividerHex,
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
  const leadHex = isLightSurface
    ? deriveSolidTintHex(titleHex, subtitleHex, 0.22)
    : deriveSolidTintHex(subtitleHex, '#FFFFFF', 0.55);

  const finePrintHex = isLightSurface
    ? deriveSolidTintHex(mutedHex, '#4A4D5E', 0.25)
    : deriveSolidTintHex(mutedHex, anchorHex, 0.14);

  return {
    cardBgHex,
    subBgHex: deriveSolidTintHex(rawSubHex, highlightHex, 0.04),
    titleHex,
    leadHex,
    copyHex: subtitleHex,
    mutedHex,
    finePrintHex,
    highlightHex,
    accentHex: rawAccentHex,
    goldRuleHex: deriveSolidTintHex(anchorHex, highlightHex, isLightSurface ? 0.36 : 0.26),
    vertSplitHex: deriveSolidTintHex(anchorHex, dividerHex, isLightSurface ? 0.85 : 0.76),
    cardBorderHex: deriveSolidTintHex(cardBgHex, highlightHex, isLightSurface ? 0.48 : 0.42),
    pillBgHex: isCustomHighlight
      ? deriveSolidTintHex(anchorHex, highlightHex, isLightSurface ? 0.14 : 0.15)
      : (isCardMode && presetPillHex
          ? presetPillHex.toUpperCase()
          : deriveSolidTintHex(anchorHex, highlightHex, isLightSurface ? 0.14 : 0.15)),
    pillBorderHex: deriveSolidTintHex(anchorHex, highlightHex, isLightSurface ? 0.58 : 0.62),
    glowShadow: rgbaString(hexToRgb(highlightHex), 0.18)
  };
}

function computeOrnamentColorTokens() {
  const resolved = getResolvedOrnamentTheme();
  const accentHex = stateOrnament.accentColor.toUpperCase();
  const highlightHex = stateOrnament.highlightColor.toUpperCase();
  const userTitleHex = stateOrnament.titleColor.toUpperCase();
  const isCustomHighlight = highlightHex !== resolved.highlightColor.toUpperCase();
  const isDefaultTitle = userTitleHex === resolved.titleColor.toUpperCase();
  const isCardMode = stateOrnament.layoutMode === 'card';
  const lockSurface = Boolean(resolved.lockDarkSurface);

  const baseCardBgHex = resolved.cardBgColor.toUpperCase();
  const baseHostBgHex = (resolved.previewEmailBg || baseCardBgHex).toUpperCase();

  const basePalette = buildSingleOrnamentSurfacePalette({
    hostBgHex: baseHostBgHex,
    cardBgHex: baseCardBgHex,
    rawSubHex: (resolved.subBgColor || baseCardBgHex).toUpperCase(),
    presetPillHex: resolved.pillBgColor,
    dividerHex: (resolved.dividerColor || '#35363E').toUpperCase(),
    mutedHex: (resolved.mutedTextColor || '#9496A3').toUpperCase(),
    subtitleHex: (resolved.subtitleColor || '#D1D5DB').toUpperCase(),
    titleHex: userTitleHex,
    rawAccentHex: accentHex,
    highlightHex,
    isCustomHighlight,
    isCardMode,
    isLightSurface: false
  });

  // Нативный @media override для Apple Mail — только там, где он задан в самом шаблоне письма (SlotLounge)
  let nativeDark = null;
  if (resolved.nativeDarkOverride) {
    const nd = resolved.nativeDarkOverride;
    const ndCardBg = (nd.cardBgColor || baseCardBgHex).toUpperCase();
    nativeDark = buildSingleOrnamentSurfacePalette({
      hostBgHex: ndCardBg,
      cardBgHex: ndCardBg,
      rawSubHex: (nd.subBgColor || ndCardBg).toUpperCase(),
      presetPillHex: nd.pillBgColor,
      dividerHex: (nd.dividerColor || '#252C3D').toUpperCase(),
      mutedHex: (nd.mutedTextColor || basePalette.mutedHex).toUpperCase(),
      subtitleHex: (nd.subtitleColor || basePalette.copyHex).toUpperCase(),
      titleHex: isDefaultTitle ? (nd.mainTextColor || '#FFFFFF').toUpperCase() : userTitleHex,
      rawAccentHex: accentHex,
      highlightHex,
      isCustomHighlight,
      isCardMode,
      isLightSurface: false
    });
    nativeDark.cardClass = nd.cardClass ? String(nd.cardClass).trim() : '';
  }

  // Палитра для переключателя «Dark» в превью (симуляция инверсии мобильного Gmail)
  const dt = resolved.darkTheme || {};
  const isLightInv = Boolean(dt.isLightInverted) && !lockSurface;
  const pvCardBgHex = (dt.cardBgColor || baseCardBgHex).toUpperCase();
  const pvEmailBgHex = (dt.emailBg || resolved.previewEmailBg).toUpperCase();
  const pvHighlightHex = isLightInv ? adaptAccentForLightBg(highlightHex) : highlightHex;
  const pvTitleHex = isLightInv
    ? (isDefaultTitle ? (dt.mainTextColor || '#1C1D24').toUpperCase() : adaptAccentForLightBg(userTitleHex))
    : userTitleHex;

  const previewDarkPalette = buildSingleOrnamentSurfacePalette({
    hostBgHex: pvEmailBgHex,
    cardBgHex: pvCardBgHex,
    rawSubHex: (dt.subBgColor || pvCardBgHex).toUpperCase(),
    presetPillHex: dt.pillBgColor,
    dividerHex: (dt.dividerColor || '#CCCED8').toUpperCase(),
    mutedHex: (dt.mutedTextColor || basePalette.mutedHex).toUpperCase(),
    subtitleHex: (dt.subtitleColor || basePalette.copyHex).toUpperCase(),
    titleHex: pvTitleHex,
    rawAccentHex: accentHex,
    highlightHex: pvHighlightHex,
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

function buildOrnamentNativeDarkStyle(nativeDark, isCardMode) {
  if (!nativeDark) return '';
  const cardRules = isCardMode
    ? `\n    .gh-orn-surf { background-color: ${nativeDark.cardBgHex} !important; border-color: ${nativeDark.cardBorderHex} !important; }\n    .gh-orn-sub { background-color: ${nativeDark.subBgHex} !important; }`
    : '';

  return `<style>
  @media (prefers-color-scheme: dark) {${cardRules}
    .gh-orn-lead { color: ${nativeDark.leadHex} !important; }
    .gh-orn-title { color: ${nativeDark.titleHex} !important; }
    .gh-orn-copy { color: ${nativeDark.copyHex} !important; }
    .gh-orn-muted { color: ${nativeDark.mutedHex} !important; }
    .gh-orn-fine { color: ${nativeDark.finePrintHex} !important; }
    .gh-orn-rule { border-color: ${nativeDark.goldRuleHex} !important; }
    .gh-orn-split { border-color: ${nativeDark.vertSplitHex} !important; }
    .gh-orn-pill { background-color: ${nativeDark.pillBgHex} !important; border-color: ${nativeDark.pillBorderHex} !important; }
  }
</style>`;
}

function buildOrnamentEmailHtml(forPreview = false) {
  const tokens = computeOrnamentColorTokens();
  const isCardMode = tokens.isCardMode;
  const usePreviewDark = forPreview && stateOrnament.previewTheme === 'dark';
  const pal = usePreviewDark ? tokens.previewDark : tokens.base;
  const lockSurface = forPreview ? false : tokens.lockSurface;
  const isInboxExport = !forPreview && stateOrnament.channelMode === 'inbox';
  const hasNativeDark = !forPreview && !isInboxExport && Boolean(tokens.nativeDark);

  const bgMeta = getOrnamentBgMeta(stateOrnament.subtype);
  const shapeInfo = SHAPE_META[stateOrnament.ornamentShape] || SHAPE_META.bauble;

  const toyGifUrl = forPreview
    ? (stateOrnament.assets.toy ? stateOrnament.assets.toy.dataUrl : '')
    : (stateOrnament.cdnUrls.toy.trim() || 'URL_GIF_ORNAMENT_TOY_152X168');

  const bgGifUrl = forPreview
    ? (stateOrnament.assets.bg ? stateOrnament.assets.bg.dataUrl : '')
    : ((stateOrnament.cdnUrls[bgMeta.cdnKey] || '').trim() || bgMeta.placeholder);

  const safeLead = escapeHtmlText(stateOrnament.leadText.trim());
  const safeValid = escapeHtmlText(stateOrnament.validText.trim());
  const safeTitle = escapeHtmlText(stateOrnament.offerTitle.trim() || 'Up to 600 FS');
  const safeClaim = escapeHtmlText(stateOrnament.claimBadge.trim());
  const safeDeposit = escapeHtmlText(stateOrnament.depositPrefix.trim());
  const safePromo = escapeHtmlText(stateOrnament.promoCode.trim());
  const rawHref = stateOrnament.promoHref.trim();
  const safeHref = escapeHtmlText(rawHref);
  const safeTerms = escapeHtmlText(stateOrnament.termsNote.trim());

  const bottomPad = Math.max(0, parseInt(stateOrnament.bottomPadding, 10) || 0);
  const effectiveWrap = (forPreview || isInboxExport) ? 'table' : stateOrnament.wrapMode;

  const surfClassValue = (hasNativeDark && isCardMode)
    ? (tokens.nativeDark.cardClass ? `gh-orn-surf ${tokens.nativeDark.cardClass}` : 'gh-orn-surf')
    : '';
  const surfClsAttr = surfClassValue ? ` class="${surfClassValue}"` : '';
  const subClsAttr = (hasNativeDark && isCardMode) ? ' class="gh-orn-sub gh-orn-fine"' : (hasNativeDark ? ' class="gh-orn-fine"' : '');
  const leadClsAttr = hasNativeDark ? ' class="gh-orn-lead"' : '';
  const titleClsAttr = hasNativeDark ? ' class="gh-orn-title"' : '';
  const copyClsAttr = hasNativeDark ? ' class="gh-orn-copy"' : '';
  const validClsAttr = hasNativeDark ? ' class="gh-orn-muted gh-orn-rule"' : '';
  const ruleClsAttr = hasNativeDark ? ' class="gh-orn-rule"' : '';
  const splitClsAttr = hasNativeDark ? ' class="gh-orn-split"' : '';
  const pillClsAttr = hasNativeDark ? ' class="gh-orn-pill"' : '';

  const pillBgCss = surfaceBgStyle(pal.pillBgHex, lockSurface);
  const pillInlineStyle = `display: inline-block; ${pillBgCss} border: 1px solid ${pal.pillBorderHex}; border-radius: 5px; padding: 2px 9px; margin-left: ${safeDeposit ? '4px' : '0'}; font-family: 'JetBrains Mono', Consolas, 'Courier New', monospace; font-size: 12.5px; line-height: 1.35; font-weight: 800; color: ${pal.highlightHex}; letter-spacing: 0.7px; text-decoration: none;`;

  let promoPillHtml = '';
  if (safePromo) {
    if (safeHref) {
      const previewClickGuard = forPreview ? ' onclick="return false;"' : '';
      promoPillHtml = `<a${pillClsAttr} href="${safeHref}"${previewClickGuard} style="${pillInlineStyle}">${safePromo}</a>`;
    } else {
      promoPillHtml = `<span${pillClsAttr} style="${pillInlineStyle}">${safePromo}</span>`;
    }
  }

  let depositLineHtml = '';
  if (safeDeposit || promoPillHtml) {
    depositLineHtml = `\n                <div${copyClsAttr} style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 12px; line-height: 1.5; color: ${pal.copyHex};">${safeDeposit}${promoPillHtml}</div>`;
  }

  const claimLineHtml = safeClaim
    ? `\n                <div style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 11px; line-height: 1.25; font-weight: 800; letter-spacing: 0.8px; text-transform: uppercase; color: ${pal.highlightHex}; margin: 4px 0 9px 0;">&#9733; ${safeClaim}</div>`
    : '';

  const toyLinkOpen = (safeHref && !forPreview)
    ? `<a href="${safeHref}" style="display: inline-block; text-decoration: none; border: 0;">`
    : '';
  const toyLinkClose = (safeHref && !forPreview) ? '</a>' : '';

  const topRuleIfNoValid = !safeValid ? ` border-top: 1px solid ${pal.goldRuleHex};` : '';
  const botRuleOnShowcase = (!isCardMode || safeTerms) ? ` border-bottom: 1px solid ${pal.goldRuleHex};` : '';

  const toySidePad = isCardMode ? 13 : 10;

  const showcaseRowTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
          <tr>
            <td width="76" valign="middle" align="center" style="width: 76px; box-sizing: content-box; padding: ${bgMeta.cellTopPad}px ${toySidePad}px ${bgMeta.cellBotPad}px ${toySidePad}px; vertical-align: middle; text-align: center; font-size: 0; line-height: 0;">
              ${toyLinkOpen}<img src="${toyGifUrl}" width="76" height="84" alt="${shapeInfo.alt}" style="display: block; width: 76px; min-width: 76px; max-width: 76px; height: 84px; margin: 0 auto; border: 0;" />${toyLinkClose}
            </td>
            <td${splitClsAttr} valign="middle" align="left" style="padding: ${bgMeta.cellTopPad}px 0 ${bgMeta.cellBotPad}px 14px; vertical-align: middle; text-align: left; border-left: 1px solid ${pal.vertSplitHex};">
              <div${titleClsAttr} style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 18px; line-height: 1.2; font-weight: 800; color: ${pal.titleHex};">${safeTitle}</div>${claimLineHtml}${depositLineHtml}
            </td>
          </tr>
        </table>`;

  let coreBlockTable = '';

  if (!isCardMode) {
    // Режим «Открытый»: точная структура референса поверх фона письма или Inbox-уведомления
    const leadRowHtml = safeLead
      ? `  <tr>
    <td${leadClsAttr} align="left" style="padding: 0 0 11px 0; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 13.5px; line-height: 1.45; color: ${pal.leadHex};">
      ${safeLead}
    </td>
  </tr>\n`
      : '';

    const validRowHtml = safeValid
      ? `  <tr>
    <td${validClsAttr} align="left" style="padding: 0 0 6px 0; border-bottom: 1px solid ${pal.goldRuleHex}; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 10px; line-height: 1.3; font-weight: 700; letter-spacing: 0.9px; text-transform: uppercase; color: ${pal.mutedHex};">
      <span style="color: ${pal.highlightHex};">&#9670;</span> ${safeValid}
    </td>
  </tr>\n`
      : '';

    const termsRowHtml = safeTerms
      ? `\n  <tr>
    <td${subClsAttr} align="left" style="padding: 10px 0 0 0; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 11px; line-height: 1.42; color: ${pal.finePrintHex};">
      ${safeTerms}
    </td>
  </tr>`
      : '';

    const spacerRowHtml = (effectiveWrap === 'table' && bottomPad > 0)
      ? `\n  <tr>\n    <td height="${bottomPad}" style="height: ${bottomPad}px; font-size: 0; line-height: 0;">&nbsp;</td>\n  </tr>`
      : '';

    coreBlockTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
${leadRowHtml}${validRowHtml}  <tr>
    <td${ruleClsAttr} background="${bgGifUrl}" style="padding: 0;${topRuleIfNoValid}${botRuleOnShowcase} background-image: url('${bgGifUrl}'); background-repeat: ${bgMeta.cssRepeat}; background-position: ${bgMeta.cssPos}; background-size: ${bgMeta.cssSize};">
${indentBlock(showcaseRowTable, 6)}
    </td>
  </tr>${termsRowHtml}${spacerRowHtml}
</table>`;
  } else {
    // Режим «Карточка»: автономный скруглённый блок на проектной подложке cardBgColor
    const cardBgCss = surfaceBgStyle(pal.cardBgHex, lockSurface);
    const subBgCss = surfaceBgStyle(pal.subBgHex, lockSurface);

    const cardHeaderRows = [];
    if (safeLead) {
      cardHeaderRows.push(`          <tr>
            <td${leadClsAttr} align="left" style="padding: 14px 16px ${safeValid ? '8px' : '11px'} 16px; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 13.5px; line-height: 1.45; color: ${pal.leadHex};">
              ${safeLead}
            </td>
          </tr>`);
    }
    if (safeValid) {
      const topPadValid = safeLead ? '0' : '13px';
      cardHeaderRows.push(`          <tr>
            <td${validClsAttr} align="left" style="padding: ${topPadValid} 16px 8px 16px; border-bottom: 1px solid ${pal.goldRuleHex}; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 10px; line-height: 1.3; font-weight: 700; letter-spacing: 0.9px; text-transform: uppercase; color: ${pal.mutedHex};">
              <span style="color: ${pal.highlightHex};">&#9670;</span> ${safeValid}
            </td>
          </tr>`);
    }

    const cardTopBorderIfNoHeader = (!safeLead && !safeValid) ? '' : (!safeValid ? ` border-top: 1px solid ${pal.goldRuleHex};` : '');
    const cardTermsRow = safeTerms
      ? `\n          <tr>
            <td${subClsAttr} align="left" bgcolor="${pal.subBgHex}" style="padding: 10px 16px 12px 16px; ${subBgCss} border-radius: 0 0 15px 15px; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 11px; line-height: 1.42; color: ${pal.finePrintHex};">
              ${safeTerms}
            </td>
          </tr>`
      : '';

    const spacerRowHtml = (effectiveWrap === 'table' && bottomPad > 0)
      ? `\n  <tr>\n    <td height="${bottomPad}" style="height: ${bottomPad}px; font-size: 0; line-height: 0;">&nbsp;</td>\n  </tr>`
      : '';

    coreBlockTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
  <tr>
    <td${surfClsAttr} bgcolor="${pal.cardBgHex}" style="padding: 0; ${cardBgCss} border: 1px solid ${pal.cardBorderHex}; border-radius: 16px; box-shadow: 0 0 22px ${pal.glowShadow}; overflow: hidden;">
      <div style="border-radius: 15px; overflow: hidden;">
        <table${surfClsAttr} role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${pal.cardBgHex}" style="width: 100%; border-collapse: separate !important; border-spacing: 0; ${cardBgCss}">
${cardHeaderRows.length ? cardHeaderRows.join('\n') + '\n' : ''}          <tr>
            <td${ruleClsAttr} background="${bgGifUrl}" style="padding: 0 16px 0 0;${cardTopBorderIfNoHeader}${botRuleOnShowcase} background-image: url('${bgGifUrl}'); background-repeat: ${bgMeta.cssRepeat}; background-position: ${bgMeta.cssPos}; background-size: ${bgMeta.cssSize};">
${indentBlock(showcaseRowTable, 14)}
            </td>
          </tr>${cardTermsRow}
        </table>
      </div>
    </td>
  </tr>${spacerRowHtml}
</table>`;
  }

  if (forPreview) return coreBlockTable;
  if (isInboxExport) return formatHtmlForInbox(coreBlockTable);

  const subTitleMap = {
    snowfall: 'СНЕЖНАЯ ВУАЛЬ',
    bokeh: 'ЗВЁЗДНОЕ БОКЕ',
    garland: 'ХВОЙНЫЙ КАНТ'
  };
  const commentTitle = subTitleMap[stateOrnament.subtype] || 'ЁЛОЧНЫЙ ОФФЕР';
  const wrapComment = effectiveWrap === 'trtd'
    ? `<!-- ЁЛОЧНЫЙ ОФФЕР: ${commentTitle} (С <tr><td>) -->`
    : `<!-- ЁЛОЧНЫЙ ОФФЕР: ${commentTitle} (БЕЗ <tr><td>) -->`;

  const nativeDarkStyleBlock = buildOrnamentNativeDarkStyle(tokens.nativeDark, isCardMode);
  const innerPayload = nativeDarkStyleBlock
    ? `${nativeDarkStyleBlock}\n${coreBlockTable}`
    : coreBlockTable;

  if (effectiveWrap === 'trtd') {
    return `${wrapComment}
<tr>
  <td align="left" style="padding: 0 5% ${bottomPad}px 5%;">
${indentBlock(innerPayload, 4)}
  </td>
</tr>`;
  }

  return `${wrapComment}\n${innerPayload}`;
}

/* =========================================================================
   4. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (<100 КБ КОНТРОЛЬ) И HTML-КОДА
   ========================================================================= */

function rebuildOrnamentGifsAndRender() {
  setRenderStatus('Генерация...');
  try {
    clearManagedBlobs('ornament');
    const resolved = getResolvedOrnamentTheme();
    stateOrnament.cardBgColor = resolved.cardBgColor;

    const colors = {
      accentRgb: hexToRgb(stateOrnament.accentColor),
      shimmerRgb: hexToRgb(stateOrnament.shimmerColor),
      borderDarkRgb: hexToRgb(stateOrnament.borderDarkColor),
      highlightRgb: hexToRgb(stateOrnament.highlightColor)
    };

    const masterPalette = buildOrnamentMasterPalette(colors);
    const profile = getSpeedProfile(stateOrnament.speedKey);
    const anim = {
      frameCount: profile.frames,
      ornamentShape: stateOrnament.ornamentShape,
      swayDeg: getSwayDegrees(stateOrnament.swayMode),
      bgIntensity: stateOrnament.bgIntensity
    };

    const shapeInfo = SHAPE_META[stateOrnament.ornamentShape] || SHAPE_META.bauble;
    const bgMeta = getOrnamentBgMeta(stateOrnament.subtype);

    const toyBytes = generateSwingingOrnament152x168Gif(masterPalette, anim);
    const bgBytes = generateOrnamentBgGif(stateOrnament.subtype, masterPalette, anim);

    stateOrnament.assets.toy = createManagedGifAsset(
      toyBytes,
      shapeInfo.filename,
      '152×168 → 76×84',
      'ornament'
    );

    stateOrnament.assets.bg = createManagedGifAsset(
      bgBytes,
      bgMeta.filename,
      bgMeta.dimsLabel,
      'ornament'
    );

    updateOrnamentUiViews(true);
    saveOrnamentState();
  } catch (err) {
    console.error('Ошибка генерации GIF ёлочного оффера:', err);
  } finally {
    setRenderStatus('Готово');
  }
}

const debouncedRebuildOrnamentGifs = debounce(() => {
  rebuildOrnamentGifsAndRender();
}, 300);

function renderOrnamentAssetCards() {
  const dlArea = document.getElementById('ornDownloadArea');
  const descEl = document.getElementById('ornAssetDesc');
  const toy = stateOrnament.assets.toy;
  const bg = stateOrnament.assets.bg;
  if (!dlArea || !toy || !bg) return;

  updateAssetSummary(descEl, [toy, bg]);
  const bgMeta = getOrnamentBgMeta(stateOrnament.subtype);
  const shapeInfo = SHAPE_META[stateOrnament.ornamentShape] || SHAPE_META.bauble;

  const toyBorderCls = toy.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
  const bgBorderCls = bg.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

  dlArea.innerHTML = `
    <div class="space-y-2.5">
      <div class="bg-[#090A0D] border ${toyBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex items-center gap-3 sm:w-64 shrink-0">
          <div class="w-11 h-11 rounded-lg checkerboard border border-[#242735] flex items-center justify-center shrink-0 overflow-hidden">
            <img src="${toy.dataUrl}" alt="${escapeHtmlText(toy.filename)}" class="w-9 h-10 object-contain" />
          </div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(toy.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(toy.dims)} • ${formatAssetSizeHtml(toy)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-orn-cdn="toy" value="${escapeHtmlText(stateOrnament.cdnUrls.toy)}" placeholder="CDN URL игрушки «${escapeHtmlText(shapeInfo.title)}» (https://...gif)" class="orn-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
        </div>
        <a href="${toy.blobUrl}" download="${escapeHtmlText(toy.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
          Скачать .gif
        </a>
      </div>

      <div class="bg-[#090A0D] border ${bgBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex items-center gap-3 sm:w-64 shrink-0">
          <div class="w-11 h-11 rounded-lg checkerboard border border-[#242735] shrink-0 overflow-hidden" style="background-image: url('${bg.dataUrl}'); background-size: 64px 48px; background-repeat: repeat; background-position: center top;"></div>
          <div class="min-w-0">
            <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(bg.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(bg.dims)} • ${formatAssetSizeHtml(bg)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-orn-cdn="${escapeHtmlText(bgMeta.cdnKey)}" value="${escapeHtmlText(stateOrnament.cdnUrls[bgMeta.cdnKey] || '')}" placeholder="CDN URL фоновой анимации (https://...gif)" class="orn-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
        </div>
        <a href="${bg.blobUrl}" download="${escapeHtmlText(bg.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
          Скачать .gif
        </a>
      </div>
    </div>`;

  dlArea.querySelectorAll('.orn-cdn-input').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const key = e.target.getAttribute('data-orn-cdn');
      if (key && key in stateOrnament.cdnUrls) {
        stateOrnament.cdnUrls[key] = sanitizeUrl(e.target.value);
        updateOrnamentCodeOutput();
        saveOrnamentState();
      }
    });
  });
}

function updateOrnamentCodeOutput() {
  const isInbox = stateOrnament.channelMode === 'inbox';
  const code = buildOrnamentEmailHtml(false);
  const codeEl = document.getElementById('ornHtmlCodeOutput');
  if (codeEl) {
    codeEl.textContent = code;
    syncCodePreWrapping(codeEl, isInbox);
  }
  const wrapGroupEl = document.getElementById('ornWrapGroup');
  if (wrapGroupEl) {
    wrapGroupEl.classList.toggle('hidden', isInbox);
    wrapGroupEl.classList.toggle('inline-grid', !isInbox);
  }
  syncCopyUrlWarning(code, document.getElementById('ornUrlWarning'));
}

function updateOrnamentUiViews(rebuildAssetCards = false) {
  const titleEl = document.getElementById('ornamentPageTitle');
  if (titleEl) {
    titleEl.textContent = (SUBTYPE_TITLES.ornament && SUBTYPE_TITLES.ornament[stateOrnament.subtype]) || 'Снежная вуаль';
  }

  const shapeBadge = document.getElementById('ornShapeBadge');
  if (shapeBadge) {
    const sh = SHAPE_META[stateOrnament.ornamentShape] || SHAPE_META.bauble;
    shapeBadge.textContent = sh.title;
  }

  const durLabel = document.getElementById('ornDurationLabel');
  if (durLabel) {
    durLabel.textContent = getSpeedProfile(stateOrnament.speedKey).cycleSec;
  }

  const tokens = computeOrnamentColorTokens();
  const isDarkPreview = stateOrnament.previewTheme === 'dark';
  const isLightInv = isDarkPreview && tokens.previewDark.isLightInverted;
  const effectiveOuterBg = isDarkPreview
    ? tokens.previewDark.emailBg
    : stateOrnament.previewEmailBg;
  const displaySurfaceBg = isDarkPreview
    ? tokens.previewDark.cardBgHex
    : stateOrnament.cardBgColor;

  const cardBgPickerEl = document.getElementById('ornCardBgPicker');
  const cardBgHexEl = document.getElementById('ornCardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const outerBgEl = document.getElementById('ornEmailOuterBg');
  if (outerBgEl) {
    outerBgEl.style.backgroundColor = effectiveOuterBg;
    syncPreviewOuterDemoText(outerBgEl, 'ornPreviewSlot', isLightInv);
  }
  highlightBgGroup('.orn-testbg-btn', 'data-orn-testbg', effectiveOuterBg);

  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }

  const slot = document.getElementById('ornPreviewSlot');
  if (slot && stateOrnament.assets.toy && stateOrnament.assets.bg) {
    slot.innerHTML = buildOrnamentEmailHtml(true);
  }

  if (rebuildAssetCards) {
    renderOrnamentAssetCards();
  }

  updateOrnamentCodeOutput();
  saveOrnamentState();
}

/* =========================================================================
   5. СИНХРОНИЗАЦИЯ КОНТРОЛОВ, ВЫПАДАЮЩЕГО МЕНЮ ПРЕСЕТОВ И СОБЫТИЙ
   ========================================================================= */

function applyOrnamentPresetSelection(selectedKey) {
  if (!ORNAMENT_PRESETS[selectedKey]) return;
  debouncedRebuildOrnamentGifs.cancel();

  stateOrnament.presetKey = selectedKey;
  if (PROJECT_PRESET_KEYS.includes(selectedKey)) {
    stateOrnament.baseProjectKey = selectedKey;
  }

  const resolved = getResolvedOrnamentTheme();
  stateOrnament.accentColor = resolved.accentColor;
  stateOrnament.shimmerColor = resolved.shimmerColor;
  stateOrnament.borderDarkColor = resolved.borderDarkColor;
  stateOrnament.cardBgColor = resolved.cardBgColor;
  stateOrnament.titleColor = resolved.titleColor;
  stateOrnament.highlightColor = resolved.highlightColor;
  stateOrnament.previewEmailBg = resolved.previewEmailBg;

  applyPresetCdnUrls(stateOrnament.cdnUrls, resolved.cdnUrls, ORNAMENT_PRESETS);

  syncOrnamentControlsFromState();
  rebuildOrnamentGifsAndRender();
}

function initOrnamentPresetDropdown() {
  if (presetDropdownInstance) return;
  presetDropdownInstance = mountPresetDropdown({
    containerId: 'ornPresetMount',
    presetsMap: ORNAMENT_PRESETS,
    getState: () => {
      const resolved = getResolvedOrnamentTheme();
      const surfaceHex = stateOrnament.previewTheme === 'dark'
        ? (resolved.darkTheme.cardBgColor || resolved.cardBgColor)
        : resolved.cardBgColor;
      return {
        presetKey: stateOrnament.presetKey,
        baseProjectKey: stateOrnament.baseProjectKey,
        isCustom: isOrnamentPaletteCustom(resolved),
        accentHex: stateOrnament.accentColor,
        surfaceHex
      };
    },
    onSelect: (chosenKey) => {
      applyOrnamentPresetSelection(chosenKey);
    }
  });
}

function syncOrnamentControlsFromState() {
  const resolved = getResolvedOrnamentTheme();
  stateOrnament.cardBgColor = resolved.cardBgColor;

  const colorPairs = [
    ['ornAccentPicker', 'ornAccentHex', 'accentColor'],
    ['ornShimmerPicker', 'ornShimmerHex', 'shimmerColor'],
    ['ornDarkPicker', 'ornDarkHex', 'borderDarkColor'],
    ['ornTitleColorPicker', 'ornTitleColorHex', 'titleColor'],
    ['ornHighlightPicker', 'ornHighlightHex', 'highlightColor']
  ];

  colorPairs.forEach(([pId, hId, key]) => {
    const pEl = document.getElementById(pId);
    const hEl = document.getElementById(hId);
    if (pEl) pEl.value = stateOrnament[key];
    if (hEl) hEl.value = stateOrnament[key];
  });

  const displaySurfaceBg = stateOrnament.previewTheme === 'dark'
    ? (resolved.darkTheme.cardBgColor || stateOrnament.cardBgColor)
    : stateOrnament.cardBgColor;
  const cardBgPickerEl = document.getElementById('ornCardBgPicker');
  const cardBgHexEl = document.getElementById('ornCardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const textInputs = [
    ['ornLeadInput', 'leadText'],
    ['ornValidInput', 'validText'],
    ['ornTitleInput', 'offerTitle'],
    ['ornClaimInput', 'claimBadge'],
    ['ornDepositInput', 'depositPrefix'],
    ['ornPromoInput', 'promoCode'],
    ['ornHrefInput', 'promoHref'],
    ['ornTermsInput', 'termsNote']
  ];

  textInputs.forEach(([id, key]) => {
    const el = document.getElementById(id);
    if (el) el.value = stateOrnament[key];
  });

  const bgIntRange = document.getElementById('ornBgIntensityRange');
  const bgIntLabel = document.getElementById('ornBgIntensityLabel');
  if (bgIntRange) bgIntRange.value = stateOrnament.bgIntensity;
  if (bgIntLabel) bgIntLabel.textContent = `${stateOrnament.bgIntensity}%`;

  const padRange = document.getElementById('ornBottomPadRange');
  const padNum = document.getElementById('ornBottomPadNum');
  if (padRange) padRange.value = stateOrnament.bottomPadding;
  if (padNum) padNum.value = stateOrnament.bottomPadding;

  const effectiveOuterBg = stateOrnament.previewTheme === 'dark'
    ? (resolved.darkTheme.emailBg || stateOrnament.previewEmailBg)
    : stateOrnament.previewEmailBg;
  const testBgCustom = document.getElementById('ornTestBgCustom');
  if (testBgCustom) testBgCustom.value = effectiveOuterBg;

  syncSegmentedGroup('.orn-shape-btn', 'data-orn-shape', stateOrnament.ornamentShape, 'orn-shape-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.orn-layout-btn', 'data-orn-layout', stateOrnament.layoutMode, 'orn-layout-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.orn-sway-btn', 'data-orn-sway', stateOrnament.swayMode, 'orn-sway-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.orn-dur-btn', 'data-orn-speed', stateOrnament.speedKey, 'orn-dur-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.orn-wrap-btn', 'data-orn-wrap', stateOrnament.wrapMode, 'orn-wrap-btn px-3 py-1.5 rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.orn-channel-btn', 'data-orn-channel', stateOrnament.channelMode, 'orn-channel-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.orn-prevtheme-btn', 'data-orn-prevtheme', stateOrnament.previewTheme, 'orn-prevtheme-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');

  highlightBgGroup('.orn-testbg-btn', 'data-orn-testbg', effectiveOuterBg);
  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }
}

function bindOrnamentEvents() {
  if (listenersBound) return;
  listenersBound = true;

  const onGifColorChange = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateOrnamentUiViews(false);
    debouncedRebuildOrnamentGifs();
  };

  const onHtmlOnlyColorChange = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateOrnamentUiViews(false);
  };

  bindColorPair('ornAccentPicker', 'ornAccentHex', stateOrnament, 'accentColor', onGifColorChange);
  bindColorPair('ornShimmerPicker', 'ornShimmerHex', stateOrnament, 'shimmerColor', onGifColorChange);
  bindColorPair('ornDarkPicker', 'ornDarkHex', stateOrnament, 'borderDarkColor', onGifColorChange);
  bindColorPair('ornHighlightPicker', 'ornHighlightHex', stateOrnament, 'highlightColor', onGifColorChange);
  bindColorPair('ornTitleColorPicker', 'ornTitleColorHex', stateOrnament, 'titleColor', onHtmlOnlyColorChange);

  // Выбор формы 3D ёлочной игрушки
  document.querySelectorAll('.orn-shape-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildOrnamentGifs.cancel();
      stateOrnament.ornamentShape = sanitizeEnum(btn.getAttribute('data-orn-shape'), VALID_SHAPES, 'bauble');
      syncOrnamentControlsFromState();
      rebuildOrnamentGifsAndRender();
    });
  });

  // Режим оформления: Открытый (как в референсе) vs Карточка проекта
  document.querySelectorAll('.orn-layout-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateOrnament.layoutMode = sanitizeEnum(btn.getAttribute('data-orn-layout'), VALID_LAYOUTS, 'open');
      syncOrnamentControlsFromState();
      updateOrnamentUiViews(false);
    });
  });

  // Амплитуда качания игрушки
  document.querySelectorAll('.orn-sway-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildOrnamentGifs.cancel();
      stateOrnament.swayMode = sanitizeEnum(btn.getAttribute('data-orn-sway'), VALID_SWAYS, 'normal');
      syncOrnamentControlsFromState();
      rebuildOrnamentGifsAndRender();
    });
  });

  // Насыщенность / яркость фоновой анимации
  const bgIntRange = document.getElementById('ornBgIntensityRange');
  if (bgIntRange) {
    bgIntRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 40, 150, 100);
      stateOrnament.bgIntensity = val;
      const lbl = document.getElementById('ornBgIntensityLabel');
      if (lbl) lbl.textContent = `${val}%`;
      saveOrnamentState();
      debouncedRebuildOrnamentGifs();
    });
  }

  // Текстовые поля
  const bindTextField = (id, key, maxLen) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', (e) => {
      stateOrnament[key] = sanitizeStr(e.target.value, maxLen, '');
      updateOrnamentUiViews(false);
    });
  };

  bindTextField('ornLeadInput', 'leadText', 120);
  bindTextField('ornValidInput', 'validText', 64);
  bindTextField('ornTitleInput', 'offerTitle', 48);
  bindTextField('ornClaimInput', 'claimBadge', 40);
  bindTextField('ornDepositInput', 'depositPrefix', 48);
  bindTextField('ornTermsInput', 'termsNote', 180);

  // Промокод с умной синхронизацией параметра bonus=... в fast-deposit ссылке
  const promoInp = document.getElementById('ornPromoInput');
  if (promoInp) {
    promoInp.addEventListener('input', (e) => {
      const prevCode = stateOrnament.promoCode;
      const nextCode = sanitizeStr(e.target.value, 24, '').toUpperCase();
      stateOrnament.promoCode = nextCode;

      if (prevCode && nextCode && stateOrnament.promoHref.includes(`bonus=${prevCode}`)) {
        stateOrnament.promoHref = stateOrnament.promoHref.replace(`bonus=${prevCode}`, `bonus=${nextCode}`);
        const hrefEl = document.getElementById('ornHrefInput');
        if (hrefEl) hrefEl.value = stateOrnament.promoHref;
      }
      updateOrnamentUiViews(false);
    });
  }

  const hrefInp = document.getElementById('ornHrefInput');
  if (hrefInp) {
    hrefInp.addEventListener('input', (e) => {
      stateOrnament.promoHref = sanitizeUrl(e.target.value, 240);
      updateOrnamentUiViews(false);
    });
  }

  // Скорость и отступ снизу
  document.querySelectorAll('.orn-dur-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildOrnamentGifs.cancel();
      stateOrnament.speedKey = sanitizeEnum(btn.getAttribute('data-orn-speed'), VALID_SPEED_KEYS, 'calm');
      syncOrnamentControlsFromState();
      rebuildOrnamentGifsAndRender();
    });
  });

  const padRange = document.getElementById('ornBottomPadRange');
  const padNum = document.getElementById('ornBottomPadNum');
  if (padRange && padNum) {
    padRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateOrnament.bottomPadding = val;
      padNum.value = val;
      updateOrnamentUiViews(false);
    });
    padNum.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateOrnament.bottomPadding = val;
      padRange.value = val;
      updateOrnamentUiViews(false);
    });
  }

  // Переключатель превью Обычная / Dark и тестовые фоны
  document.querySelectorAll('.orn-prevtheme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateOrnament.previewTheme = sanitizeEnum(
        btn.getAttribute('data-orn-prevtheme'),
        VALID_PREVIEW_THEMES,
        'base'
      );
      syncOrnamentControlsFromState();
      updateOrnamentUiViews(false);
    });
  });

  document.querySelectorAll('.orn-testbg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateOrnament.previewTheme = 'base';
      stateOrnament.previewEmailBg = sanitizeHex(btn.getAttribute('data-orn-testbg'), '#1A1A22');
      syncOrnamentControlsFromState();
      updateOrnamentUiViews(false);
    });
  });

  const testBgCustom = document.getElementById('ornTestBgCustom');
  if (testBgCustom) {
    testBgCustom.addEventListener('input', (e) => {
      stateOrnament.previewTheme = 'base';
      stateOrnament.previewEmailBg = sanitizeHex(e.target.value, '#1A1A22');
      syncOrnamentControlsFromState();
      updateOrnamentUiViews(false);
    });
  }

  // Канал Email / Inbox, обёртка HTML и копирование
  document.querySelectorAll('.orn-wrap-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateOrnament.wrapMode = sanitizeEnum(btn.getAttribute('data-orn-wrap'), VALID_WRAPS, 'table');
      syncOrnamentControlsFromState();
      updateOrnamentCodeOutput();
      saveOrnamentState();
    });
  });

  document.querySelectorAll('.orn-channel-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateOrnament.channelMode = sanitizeEnum(btn.getAttribute('data-orn-channel'), VALID_CHANNELS, 'email');
      syncOrnamentControlsFromState();
      updateOrnamentCodeOutput();
      saveOrnamentState();
    });
  });

  const copyBtn = document.getElementById('ornCopyHtmlBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyTextToClipboard(
        buildOrnamentEmailHtml(false),
        document.getElementById('ornCopyBtnText')
      );
    });
  }
}

/* =========================================================================
   6. ПУБЛИЧНЫЙ КОНТРАКТ МОДУЛЯ ВКЛАДКИ (ornamentTab)
   ========================================================================= */

export const ornamentTab = {
  id: 'ornament',
  workspaceId: 'workspaceOrnament',

  getActiveSubtype() {
    return stateOrnament.subtype;
  },

  init() {
    loadOrnamentState();
    initOrnamentPresetDropdown();
    syncOrnamentControlsFromState();
    bindOrnamentEvents();
    rebuildOrnamentGifsAndRender();
  },

  activate(sub) {
    debouncedRebuildOrnamentGifs.cancel();
    const nextSub = sanitizeEnum(sub, VALID_SUBTYPES, 'snowfall');
    const missingAssets = !stateOrnament.assets.toy || !stateOrnament.assets.bg;
    const changed = stateOrnament.subtype !== nextSub || missingAssets;

    stateOrnament.subtype = nextSub;
    syncOrnamentControlsFromState();

    if (changed) {
      rebuildOrnamentGifsAndRender();
    } else {
      updateOrnamentUiViews(true);
    }
    saveOrnamentState();
  }
};
