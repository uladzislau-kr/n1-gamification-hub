/**
 * tab-border.js — Модуль «Блок бонуса» (Email Studio)
 * Подтипы (20 FPS, delayCs = 5 — плавная анимация без рывков):
 *   1. Полная рамка (border-shimmer-200x200.gif, вращающийся парный луч / диагональный блик, толщина 1–3px, < 100 КБ)
 *   2. Акцент на коде (promo-sparkle-36x36.gif с прозрачностью + promo-divider-480x2.gif с прозрачными краями, < 50 КБ)
 * Dark Mode & Кросс-клиентская защита:
 *   - border-collapse: separate !important; на таблицах со скруглениями (защита от глобального CSS в Retrobet и аналогах).
 *   - Умная поверхность по пресету: при lockDarkSurface = true (RollXO, Jet4bet) блок удерживает тёмный фон через
 *     linear-gradient(#hex, #hex); при lockDarkSurface = false (остальные 15 проектов) — сплошные HEX без градиентного
 *     лока и без сырых rgba(...) для синхронной адаптации/инверсии вместе с родительским письмом в Gmail.
 *   - Нативный @media (prefers-color-scheme: dark) генерируется только там, где он есть в самом шаблоне письма (SlotLounge).
 * Экспорт: borderTab (контракт вкладки для index.html)
 */

import {
  PureGifEncoder,
  hexToRgb,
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
  BONUS_PRESETS,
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

// Плавные 20 FPS (delayCs = 5 -> 50 мс на кадр).
// Ключи 20 / 14 / 9 сохранены для полной совместимости с кнопками data-delay в index.html и localStorage.
const BONUS_FRAME_DELAY_CS = 5;
const VALID_DELAYS = [20, 14, 9];
const SPEED_PROFILES = {
  20: { frames: 54, fullCycleSec: '5.4с', subCycleSec: '2.7с' }, // Спокойно
  14: { frames: 40, fullCycleSec: '4.0с', subCycleSec: '2.0с' }, // Умеренно
  9:  { frames: 28, fullCycleSec: '2.8с', subCycleSec: '1.4с' }  // Динамично
};

const VALID_STYLES = ['conic', 'shimmer'];
const VALID_THICKNESS = [1, 2, 3];
const VALID_WRAPS = ['trtd', 'table'];
const VALID_CHANNELS = ['email', 'inbox'];
const VALID_PREVIEW_THEMES = ['base', 'dark'];
const REMOVED_LEGACY_BG_HEXES = new Set(['#19162B', '#132226', '#1F1724']);

const stateBonus = {
  tab: 1,
  wrapMode: 'trtd',
  channelMode: 'email',
  presetKey: 'spirit',
  baseProjectKey: 'spirit',
  previewTheme: 'base',
  promoText: 'TOPVIP',
  borderColor: '#FCB853',
  shimmerColor: '#FFF7D6',
  borderDarkColor: '#8C4A27',
  promoColor: '#FCB853',
  bonusTextColor: '#FCB853',
  mainTextColor: '#FFFFFF',
  cardBgColor: '#1A1A2E',
  previewEmailBg: '#1B1B33',
  bottomPadding: 20,
  delayCs: 20,
  speedName: 'Спокойно',
  style: 'conic',
  thickness: 2,
  cdnUrls: {
    v1Border: '',
    v2Divider: '',
    v2Sparkle: ''
  },
  assets: {
    v1: null,
    v2Spk: null,
    v2Div: null
  }
};

let listenersBound = false;
let presetDropdownInstance = null;

function getSpeedProfile(delayKey) {
  return SPEED_PROFILES[delayKey] || SPEED_PROFILES[20];
}

function getResolvedBonusTheme() {
  return resolvePresetTheme(
    BONUS_PRESETS,
    stateBonus.presetKey,
    stateBonus.baseProjectKey,
    'spirit'
  );
}

function isBonusPaletteCustom(resolved = getResolvedBonusTheme()) {
  return (
    stateBonus.borderColor.toUpperCase() !== resolved.borderColor.toUpperCase() ||
    stateBonus.shimmerColor.toUpperCase() !== resolved.shimmerColor.toUpperCase() ||
    stateBonus.borderDarkColor.toUpperCase() !== resolved.borderDarkColor.toUpperCase() ||
    stateBonus.promoColor.toUpperCase() !== resolved.promoColor.toUpperCase() ||
    stateBonus.bonusTextColor.toUpperCase() !== resolved.bonusTextColor.toUpperCase() ||
    stateBonus.mainTextColor.toUpperCase() !== resolved.mainTextColor.toUpperCase()
  );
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

/* =========================================================================
   1. GIF89a ГЕНЕРАТОРЫ БЛОКА БОНУСА (20 FPS SMOOTH, < 100 КБ)
   ========================================================================= */

/**
 * Генератор полной GIF-рамки 200×200 (20 FPS):
 * - Двухлучевая симметрия (180°): за цикл `frameCount` луч проходит пол-оборота (шаг ~3.3° за 50 мс).
 * - В паре с `background-size: 100% 100%` анимируется видимый периметр и скругления углов (rx=6, ry=8),
 *   а скрытая под карточкой центральная область заполняется сплошным цветом рамки (< 100 КБ).
 */
function generateBorder200Gif(colors, anim) {
  const W = 200;
  const H = 200;
  const frameCount = anim.frameCount;
  const quantSteps = 22;
  const ringX = 6;
  const ringY = 8;

  const palette = build7BitGradientPalette([
    { pos: 0.00, rgb: colors.borderDarkRgb },
    { pos: 0.44, rgb: colors.borderRgb },
    { pos: 0.78, rgb: lerpColor(colors.borderRgb, colors.shimmerRgb, 0.62) },
    { pos: 1.00, rgb: colors.shimmerRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: BONUS_FRAME_DELAY_CS,
    transparent: false,
    colorDepth: 7
  });

  const angles = new Float32Array(W * H);
  const diagProj = new Float32Array(W * H);
  const inRing = new Uint8Array(W * H);

  for (let y = 0; y < H; y++) {
    const by = ((y >> 1) << 1) + 1;
    const ny = (by / H) - 0.5;
    for (let x = 0; x < W; x++) {
      const bx = ((x >> 2) << 2) + 2;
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

  const solidBorderIdx = 1 + Math.round(0.44 * 126);
  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    pixels.fill(solidBorderIdx);

    for (let i = 0; i < W * H; i++) {
      if (!inRing[i]) continue;

      let intensity = 0;
      if (anim.style === 'conic') {
        const a1 = (angles[i] - phase * 0.5 + 2) % 0.5;
        const distA = Math.min(a1, 0.5 - a1);
        const beam = Math.exp(-(distA * distA) / 0.0075);
        const baseWave = 0.20 + 0.14 * Math.cos(a1 * Math.PI * 4);
        intensity = clamp01(baseWave + beam * 0.80);
      } else {
        const pos = (diagProj[i] - phase * 0.5 + 2) % 0.5;
        const dist = Math.min(pos, 0.5 - pos);
        const highlightPeak = Math.exp(-(dist * dist) / 0.0065);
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
 * Генератор светового разделителя 480×2 (20 FPS, прозрачные края Disposal Method 2):
 * Затухающие края используют прозрачный индекс 0, чтобы через них просвечивал реальный CSS-цвет
 * линии-разделителя `<td>` (как тёмный, так и светлый после инверсии в Gmail iOS).
 */
function generateDivider480x2Gif(colors, anim) {
  const W = 480;
  const H = 2;
  const frameCount = anim.frameCount;
  const baseLineRgb = colors.dividerRgb || lerpColor(colors.cardBgRgb || [26, 26, 46], [120, 124, 156], 0.28);
  const subtleWarmRgb = lerpColor(baseLineRgb, colors.borderDarkRgb, 0.58);
  const brightCoreRgb = lerpColor(colors.shimmerRgb, [255, 255, 255], 0.68);

  const palette = buildGradientPalette([
    { pos: 0.00, rgb: baseLineRgb },
    { pos: 0.24, rgb: subtleWarmRgb },
    { pos: 0.56, rgb: colors.borderRgb },
    { pos: 0.84, rgb: colors.shimmerRgb },
    { pos: 1.00, rgb: brightCoreRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: BONUS_FRAME_DELAY_CS,
    transparent: false
  });

  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const breath = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);

    for (let x = 0; x < W; x++) {
      const nx = x / (W - 1);
      const distFromCenter = Math.abs(nx - 0.5); // 0 в центре -> 0.5 на краях
      const envelope = Math.pow(Math.sin(nx * Math.PI), 0.75);

      // Две плавные симметричные волны, расходящиеся от центра к левому и правому краю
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
 * Генератор прозрачной двойной искры 36×36 → 18×18 (20 FPS, Disposal Method 2):
 * Плавное переливчатое мерцание двух звёзд со сдвигом фазы.
 */
function generateSparkle36Gif(colors, anim) {
  const W = 36;
  const H = 36;
  const frameCount = anim.frameCount;
  const palette = buildGradientPalette([
    { pos: 0.00, rgb: colors.promoRgb },
    { pos: 0.52, rgb: lerpColor(colors.promoRgb, colors.shimmerRgb, 0.58) },
    { pos: 1.00, rgb: colors.shimmerRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, {
    delayCs: BONUS_FRAME_DELAY_CS,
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

/* =========================================================================
   2. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
   ========================================================================= */

function saveBonusState() {
  writeSectionState('bonus', {
    tab: stateBonus.tab,
    wrapMode: stateBonus.wrapMode,
    channelMode: stateBonus.channelMode,
    presetKey: stateBonus.presetKey,
    baseProjectKey: stateBonus.baseProjectKey,
    previewTheme: stateBonus.previewTheme,
    promoText: stateBonus.promoText,
    borderColor: stateBonus.borderColor,
    shimmerColor: stateBonus.shimmerColor,
    borderDarkColor: stateBonus.borderDarkColor,
    promoColor: stateBonus.promoColor,
    bonusTextColor: stateBonus.bonusTextColor,
    mainTextColor: stateBonus.mainTextColor,
    cardBgColor: stateBonus.cardBgColor,
    previewEmailBg: stateBonus.previewEmailBg,
    bottomPadding: stateBonus.bottomPadding,
    delayCs: stateBonus.delayCs,
    speedName: stateBonus.speedName,
    style: stateBonus.style,
    thickness: stateBonus.thickness,
    cdnUrls: {
      v1Border: stateBonus.cdnUrls.v1Border,
      v2Divider: stateBonus.cdnUrls.v2Divider,
      v2Sparkle: stateBonus.cdnUrls.v2Sparkle
    }
  });
}

function loadBonusState() {
  const saved = readSectionState('bonus', null);
  if (saved && typeof saved === 'object') {
    stateBonus.tab = saved.tab === 2 ? 2 : 1;
    stateBonus.wrapMode = sanitizeEnum(saved.wrapMode, VALID_WRAPS, 'trtd');
    stateBonus.channelMode = sanitizeEnum(saved.channelMode, VALID_CHANNELS, 'email');
    stateBonus.previewTheme = sanitizeEnum(saved.previewTheme, VALID_PREVIEW_THEMES, 'base');
    stateBonus.promoText = sanitizeStr(saved.promoText, 24, 'TOPVIP').toUpperCase();
    stateBonus.bottomPadding = sanitizeInt(saved.bottomPadding, 0, 48, 20);
    stateBonus.delayCs = sanitizeEnum(parseInt(saved.delayCs, 10), VALID_DELAYS, 20);
    stateBonus.speedName = sanitizeStr(saved.speedName, 24, 'Спокойно');
    stateBonus.style = sanitizeEnum(saved.style, VALID_STYLES, 'conic');
    stateBonus.thickness = sanitizeEnum(parseInt(saved.thickness, 10), VALID_THICKNESS, 2);

    const rawCardBg = sanitizeHex(saved.cardBgColor, '#1A1A2E');
    const rawEmailBg = sanitizeHex(saved.previewEmailBg, '#1B1B33');
    const migratedSavedKey = (saved.presetKey === 'n1' && !saved.baseProjectKey && rawCardBg === '#20202A')
      ? 'n1bet'
      : saved.presetKey;

    const wasRemovedLegacyPreset =
      (migratedSavedKey && !ALL_PRESET_KEYS.includes(migratedSavedKey)) ||
      REMOVED_LEGACY_BG_HEXES.has(rawCardBg);

    if (wasRemovedLegacyPreset) {
      const def = BONUS_PRESETS.spirit;
      stateBonus.presetKey = 'spirit';
      stateBonus.baseProjectKey = 'spirit';
      stateBonus.borderColor = def.borderColor;
      stateBonus.shimmerColor = def.shimmerColor;
      stateBonus.borderDarkColor = def.borderDarkColor;
      stateBonus.promoColor = def.promoColor;
      stateBonus.bonusTextColor = def.bonusTextColor;
      stateBonus.mainTextColor = def.mainTextColor;
      stateBonus.cardBgColor = def.cardBgColor;
      stateBonus.previewEmailBg = def.previewEmailBg;
    } else {
      const inferredProject = PROJECT_PRESET_KEYS.includes(saved.baseProjectKey)
        ? saved.baseProjectKey
        : inferProjectKeyByBg(BONUS_PRESETS, rawCardBg, rawEmailBg, 'spirit');

      const activeKey = ALL_PRESET_KEYS.includes(migratedSavedKey)
        ? migratedSavedKey
        : inferredProject;

      stateBonus.baseProjectKey = inferredProject;
      stateBonus.presetKey = activeKey;

      const resolved = getResolvedBonusTheme();
      stateBonus.borderColor = sanitizeHex(saved.borderColor, resolved.borderColor);
      stateBonus.shimmerColor = sanitizeHex(saved.shimmerColor, resolved.shimmerColor);
      stateBonus.borderDarkColor = sanitizeHex(saved.borderDarkColor, resolved.borderDarkColor);
      stateBonus.promoColor = sanitizeHex(saved.promoColor, resolved.promoColor);
      stateBonus.bonusTextColor = sanitizeHex(saved.bonusTextColor, resolved.bonusTextColor);
      stateBonus.mainTextColor = sanitizeHex(saved.mainTextColor, resolved.mainTextColor);
      stateBonus.cardBgColor = resolved.cardBgColor;
      stateBonus.previewEmailBg = rawCardBg === '#20202A' ? resolved.previewEmailBg : rawEmailBg;
    }

    if (saved.cdnUrls && typeof saved.cdnUrls === 'object') {
      stateBonus.cdnUrls.v1Border = sanitizeUrl(saved.cdnUrls.v1Border);
      stateBonus.cdnUrls.v2Divider = sanitizeUrl(saved.cdnUrls.v2Divider);
      stateBonus.cdnUrls.v2Sparkle = sanitizeUrl(saved.cdnUrls.v2Sparkle);
    }
  }

  const activePreset = BONUS_PRESETS[stateBonus.presetKey] || BONUS_PRESETS.spirit;
  seedDefaultCdnUrls(stateBonus.cdnUrls, activePreset);
}

/* =========================================================================
   3. ПАЛИТРА БЛОКА (BASE + DARK MODE) И СБОРКА ТАБЛИЧНОГО EMAIL HTML
   ========================================================================= */

function computeBonusColorTokens() {
  const resolved = getResolvedBonusTheme();
  const bHex = stateBonus.borderColor.toUpperCase();
  const promoHex = stateBonus.promoColor.toUpperCase();
  const bonusHex = stateBonus.bonusTextColor.toUpperCase();
  const userMainHex = stateBonus.mainTextColor.toUpperCase();
  const isCustomPromo = promoHex !== resolved.promoColor.toUpperCase();
  const isDefaultMain = userMainHex === resolved.mainTextColor.toUpperCase();
  const lockSurface = Boolean(resolved.lockDarkSurface);

  const baseBgHex = resolved.cardBgColor.toUpperCase();
  const baseRawSub = (resolved.subBgColor || baseBgHex).toUpperCase();
  const basePalette = {
    bgHex: baseBgHex,
    subBgHex: deriveSolidTintHex(baseRawSub, bonusHex, 0.04),
    tierHiBgHex: deriveSolidTintHex(baseRawSub, bonusHex, 0.11),
    pillBgHex: isCustomPromo
      ? deriveSolidTintHex(baseBgHex, promoHex, 0.11)
      : (resolved.pillBgColor || deriveSolidTintHex(baseBgHex, promoHex, 0.11)).toUpperCase(),
    pillBorderHex: deriveSolidTintHex(baseBgHex, promoHex, 0.58),
    dividerHex: (resolved.dividerColor || '#383852').toUpperCase(),
    mutedHex: (resolved.mutedTextColor || '#888899').toUpperCase(),
    mainHex: userMainHex,
    promoHex,
    bonusHex
  };

  // Нативный @media override для Apple Mail — только для шаблонов, где он задан в самом письме (SlotLounge)
  let nativeDark = null;
  if (resolved.nativeDarkOverride) {
    const nd = resolved.nativeDarkOverride;
    const ndBg = (nd.cardBgColor || baseBgHex).toUpperCase();
    const ndRawSub = (nd.subBgColor || ndBg).toUpperCase();
    nativeDark = {
      bgHex: ndBg,
      subBgHex: deriveSolidTintHex(ndRawSub, bonusHex, 0.04),
      tierHiBgHex: deriveSolidTintHex(ndRawSub, bonusHex, 0.11),
      pillBgHex: isCustomPromo
        ? deriveSolidTintHex(ndBg, promoHex, 0.11)
        : (nd.pillBgColor || deriveSolidTintHex(ndBg, promoHex, 0.11)).toUpperCase(),
      dividerHex: (nd.dividerColor || basePalette.dividerHex).toUpperCase(),
      mutedHex: (nd.mutedTextColor || basePalette.mutedHex).toUpperCase(),
      mainHex: isDefaultMain ? (nd.mainTextColor || '#FFFFFF').toUpperCase() : userMainHex,
      cardClass: nd.cardClass ? String(nd.cardClass).trim() : ''
    };
  }

  // Палитра для кнопки «Dark» в превью: симуляция реального поведения в мобильном Gmail
  const dt = resolved.darkTheme || {};
  const isLightInv = Boolean(dt.isLightInverted) && !lockSurface;
  const pvBgHex = (dt.cardBgColor || baseBgHex).toUpperCase();
  const pvRawSub = (dt.subBgColor || pvBgHex).toUpperCase();
  const pvPromoHex = isLightInv ? adaptAccentForLightBg(promoHex) : promoHex;
  const pvBonusHex = isLightInv ? adaptAccentForLightBg(bonusHex) : bonusHex;

  const previewDarkPalette = {
    isLightInverted: isLightInv,
    emailBg: (dt.emailBg || resolved.previewEmailBg).toUpperCase(),
    bgHex: pvBgHex,
    subBgHex: deriveSolidTintHex(pvRawSub, pvBonusHex, isLightInv ? 0.05 : 0.04),
    tierHiBgHex: deriveSolidTintHex(pvRawSub, pvBonusHex, isLightInv ? 0.12 : 0.11),
    pillBgHex: isCustomPromo
      ? deriveSolidTintHex(pvBgHex, pvPromoHex, 0.12)
      : (dt.pillBgColor || deriveSolidTintHex(pvBgHex, pvPromoHex, 0.12)).toUpperCase(),
    pillBorderHex: deriveSolidTintHex(pvBgHex, pvPromoHex, 0.55),
    dividerHex: (dt.dividerColor || basePalette.dividerHex).toUpperCase(),
    mutedHex: (dt.mutedTextColor || basePalette.mutedHex).toUpperCase(),
    mainHex: isLightInv
      ? (isDefaultMain ? (dt.mainTextColor || '#1C1D24').toUpperCase() : adaptAccentForLightBg(userMainHex))
      : userMainHex,
    promoHex: pvPromoHex,
    bonusHex: pvBonusHex
  };

  return {
    resolved,
    lockSurface,
    bHex,
    glowShadow: rgbaString(hexToRgb(bHex), 0.22),
    base: basePalette,
    nativeDark,
    previewDark: previewDarkPalette
  };
}

function buildBonusNativeDarkStyle(nativeDark, includePillRule = false) {
  if (!nativeDark) return '';
  const pillRule = includePillRule
    ? `\n    .gh-bn-pill { background-color: ${nativeDark.pillBgHex} !important; }\n    .gh-bn-div { background-color: ${nativeDark.dividerHex} !important; }`
    : '';

  return `<style>
  @media (prefers-color-scheme: dark) {
    .gh-bn-surf { background-color: ${nativeDark.bgHex} !important; }
    .gh-bn-sub { background-color: ${nativeDark.subBgHex} !important; }
    .gh-bn-hi { background-color: ${nativeDark.tierHiBgHex} !important; }${pillRule}
    .gh-bn-bdr { border-color: ${nativeDark.dividerHex} !important; }
    .gh-bn-main { color: ${nativeDark.mainHex} !important; }
    .gh-bn-muted { color: ${nativeDark.mutedHex} !important; }
  }
</style>`;
}

function getTiersTableHtml(palette, bottomRadiusPx, lockSurface, hasNativeDark) {
  const { bonusHex, mainHex, mutedHex, dividerHex, tierHiBgHex } = palette;
  const hiBgCss = surfaceBgStyle(tierHiBgHex, lockSurface);

  const mutedCls = hasNativeDark ? ' class="gh-bn-muted"' : '';
  const cellMainBdrCls = hasNativeDark ? 'tier-cell gh-bn-bdr gh-bn-main' : 'tier-cell';
  const cellBdrCls = hasNativeDark ? 'tier-cell gh-bn-bdr' : 'tier-cell';
  const cellMainCls = hasNativeDark ? 'tier-cell gh-bn-main' : 'tier-cell';
  const cellHiMainBdrCls = hasNativeDark ? 'tier-cell gh-bn-hi gh-bn-bdr gh-bn-main' : 'tier-cell';
  const cellHiBdrCls = hasNativeDark ? 'tier-cell gh-bn-hi gh-bn-bdr' : 'tier-cell';

  return `            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate !important; border-spacing: 0;">
              <tr>
                <td${mutedCls} align="center" width="33%" style="padding: 12px 5px 0; font-family:'Roboto',sans-serif; font-size: 11px; color: ${mutedHex}; text-transform: uppercase;">Deposit</td>
                <td${mutedCls} align="center" width="33%" style="padding: 12px 5px 0; font-family:'Roboto',sans-serif; font-size: 11px; color: ${mutedHex}; text-transform: uppercase;">Bonus</td>
                <td${mutedCls} align="center" width="33%" style="padding: 12px 5px 0; font-family:'Roboto',sans-serif; font-size: 11px; color: ${mutedHex}; text-transform: uppercase;">Up to</td>
              </tr>
              <tr>
                <td class="${cellMainBdrCls}" align="center" style="padding: 12px 5px; border-right: 1px solid ${dividerHex}; font-family:'Roboto',sans-serif; font-size: 16px; color: ${mainHex}; font-weight: 700;">$150</td>
                <td class="${cellBdrCls}" align="center" style="padding: 12px 5px; border-right: 1px solid ${dividerHex}; font-family:'Roboto',sans-serif; font-size: 16px; color: ${bonusHex}; font-weight: 700;">50%</td>
                <td class="${cellMainCls}" align="center" style="padding: 12px 5px; font-family:'Roboto',sans-serif; font-size: 16px; color: ${mainHex}; font-weight: 700;">$1,500</td>
              </tr>
              <tr>
                <td class="${cellMainBdrCls}" align="center" style="padding: 12px 5px; border-right: 1px solid ${dividerHex}; border-top: 1px solid ${dividerHex}; font-family:'Roboto',sans-serif; font-size: 16px; color: ${mainHex}; font-weight: 700;">$300</td>
                <td class="${cellBdrCls}" align="center" style="padding: 12px 5px; border-right: 1px solid ${dividerHex}; border-top: 1px solid ${dividerHex}; font-family:'Roboto',sans-serif; font-size: 16px; color: ${bonusHex}; font-weight: 700;">75%</td>
                <td class="${cellMainBdrCls}" align="center" style="padding: 12px 5px; border-top: 1px solid ${dividerHex}; font-family:'Roboto',sans-serif; font-size: 16px; color: ${mainHex}; font-weight: 700;">$2,250</td>
              </tr>
              <tr>
                <td class="${cellHiMainBdrCls}" align="center" bgcolor="${tierHiBgHex}" style="padding: 14px 5px; border-right: 1px solid ${dividerHex}; border-top: 1px solid ${dividerHex}; ${hiBgCss} border-radius: 0 0 0 ${bottomRadiusPx}px; font-family:'Roboto',sans-serif; font-size: 16px; color: ${mainHex}; font-weight: 700;">$450</td>
                <td class="${cellHiBdrCls}" align="center" bgcolor="${tierHiBgHex}" style="padding: 14px 5px; border-right: 1px solid ${dividerHex}; border-top: 1px solid ${dividerHex}; ${hiBgCss} font-family:'Roboto',sans-serif; font-size: 18px; color: ${bonusHex}; font-weight: 900;">100%</td>
                <td class="${cellHiBdrCls}" align="center" bgcolor="${tierHiBgHex}" style="padding: 14px 5px; border-top: 1px solid ${dividerHex}; ${hiBgCss} border-radius: 0 0 ${bottomRadiusPx}px 0; font-family:'Roboto',sans-serif; font-size: 16px; color: ${bonusHex}; font-weight: 700;">$3,000</td>
              </tr>
            </table>`;
}

function buildBonusEmailHtml(forPreview = false) {
  const tokens = computeBonusColorTokens();
  const { bHex, glowShadow, nativeDark } = tokens;
  const usePreviewDark = forPreview && stateBonus.previewTheme === 'dark';
  const activePalette = usePreviewDark ? tokens.previewDark : tokens.base;
  const lockSurface = forPreview ? false : tokens.lockSurface;
  const isInboxExport = !forPreview && stateBonus.channelMode === 'inbox';
  const hasNativeDark = !forPreview && !isInboxExport && Boolean(nativeDark);

  const {
    bgHex,
    subBgHex,
    pillBgHex,
    pillBorderHex,
    dividerHex,
    mutedHex,
    promoHex
  } = activePalette;

  const bgCss = surfaceBgStyle(bgHex, lockSurface);
  const subBgCss = surfaceBgStyle(subBgHex, lockSurface);
  const pillBgCss = surfaceBgStyle(pillBgHex, lockSurface);
  const divBgCss = surfaceBgStyle(dividerHex, lockSurface);

  const surfClassValue = hasNativeDark
    ? (nativeDark.cardClass ? `gh-bn-surf ${nativeDark.cardClass}` : 'gh-bn-surf')
    : '';
  const surfClsAttr = surfClassValue ? ` class="${surfClassValue}"` : '';
  const mutedClsAttr = hasNativeDark ? ' class="gh-bn-muted"' : '';
  const subBdrClsAttr = hasNativeDark ? ' class="gh-bn-sub gh-bn-bdr"' : '';
  const subClsAttr = hasNativeDark ? ' class="gh-bn-sub"' : '';
  const pillClsAttr = hasNativeDark ? ' class="gh-bn-pill"' : '';
  const divClsAttr = hasNativeDark ? ' class="gh-bn-div"' : '';

  const bottomPad = Math.max(0, parseInt(stateBonus.bottomPadding, 10) || 0);
  const safePromoCode = escapeHtmlText(stateBonus.promoText.trim() || 'TOPVIP');
  const effectiveWrap = (forPreview || isInboxExport) ? 'table' : stateBonus.wrapMode;

  const transparentSpacerRow = (effectiveWrap === 'table' && bottomPad > 0)
    ? `\n  <tr>\n    <td height="${bottomPad}" style="font-size: 0; line-height: 0; height: ${bottomPad}px;">&nbsp;</td>\n  </tr>`
    : '';

  let core480Table = '';
  let headerComment = '';

  if (stateBonus.tab === 1) {
    const gifUrl = forPreview
      ? (stateBonus.assets.v1 ? stateBonus.assets.v1.dataUrl : '')
      : (stateBonus.cdnUrls.v1Border.trim() || 'URL_GIF_SHIMMER_200x200');
    const pad = stateBonus.thickness;
    const innerRadius = Math.max(10, 16 - pad);

    headerComment = effectiveWrap === 'trtd'
      ? '<!-- ПОЛНАЯ GIF-РАМКА (С <tr><td>) -->'
      : '<!-- ПОЛНАЯ GIF-РАМКА (БЕЗ <tr><td>) -->';

    core480Table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 480px; margin: 0 auto; border-collapse: separate !important; border-spacing: 0;">
  <tr>
    <td bgcolor="${bHex}" background="${gifUrl}" style="padding: ${pad}px; border-radius: 16px; background-color: ${bHex}; background-image: url('${gifUrl}'); background-size: 100% 100%; background-position: center; background-repeat: no-repeat; box-shadow: 0 0 24px ${glowShadow};">
      <div${surfClsAttr} style="${bgCss} border-radius: ${innerRadius}px; overflow: hidden;">

        <!-- НАЧАЛО КОНТЕНТА ПРОЕКТА -->
        <table${surfClsAttr} role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bgHex}" style="width: 100%; border-collapse: separate !important; border-spacing: 0; ${bgCss}">
          <tr>
            <td align="center" style="padding: 15px 5px; border-radius: ${innerRadius}px ${innerRadius}px 0 0;">
              <div${mutedClsAttr} style="font-family:'Roboto',sans-serif; font-size: 11px; color: ${mutedHex}; text-transform: uppercase; margin-bottom: 4px;">Deposit Code</div>
              <div style="font-family:'Roboto',sans-serif; font-size: 20px; color: ${promoHex}; font-weight: 700; letter-spacing: 1px;">${safePromoCode}</div>
            </td>
          </tr>
          <tr>
            <td${subBdrClsAttr} align="center" bgcolor="${subBgHex}" style="${subBgCss} border-top: 1px solid ${dividerHex}; padding: 0; border-radius: 0 0 ${innerRadius}px ${innerRadius}px;">
${getTiersTableHtml(activePalette, innerRadius, lockSurface, hasNativeDark)}
            </td>
          </tr>
        </table>
        <!-- КОНЕЦ КОНТЕНТА ПРОЕКТА -->

      </div>
    </td>
  </tr>${transparentSpacerRow}
</table>`;
  } else {
    const divUrl = forPreview
      ? (stateBonus.assets.v2Div ? stateBonus.assets.v2Div.dataUrl : '')
      : (stateBonus.cdnUrls.v2Divider.trim() || 'URL_GIF_DIVIDER_480x2');
    const spkUrl = forPreview
      ? (stateBonus.assets.v2Spk ? stateBonus.assets.v2Spk.dataUrl : '')
      : (stateBonus.cdnUrls.v2Sparkle.trim() || 'URL_GIF_SPARKLE_36x36');

    headerComment = effectiveWrap === 'trtd'
      ? '<!-- АКЦЕНТ НА ШАПКЕ ПРОМОКОДА (С <tr><td>) -->'
      : '<!-- АКЦЕНТ НА ШАПКЕ ПРОМОКОДА (БЕЗ <tr><td>) -->';

    core480Table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 480px; margin: 0 auto; border-collapse: separate !important; border-spacing: 0;">
  <tr>
    <td${surfClsAttr} bgcolor="${bgHex}" style="padding: 0; ${bgCss} border: 1px solid ${bHex}; border-radius: 16px; box-shadow: 0 0 24px ${glowShadow}; overflow: hidden;">
      <div style="border-radius: 15px; overflow: hidden;">
        <table${surfClsAttr} role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bgHex}" style="width: 100%; border-collapse: separate !important; border-spacing: 0; ${bgCss}">

          <!-- ПОРТАБЕЛЬНАЯ ШАПКА С ПРОМОКОДОМ -->
          <tr>
            <td align="center" style="padding: 16px 10px 14px 10px; border-radius: 15px 15px 0 0;">
              <div${mutedClsAttr} style="font-family:'Roboto',sans-serif; font-size: 11px; color: ${mutedHex}; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px;">Deposit Code</div>
              <table${pillClsAttr} role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="${pillBgHex}" style="margin: 0 auto; border-collapse: separate !important; border-spacing: 0; ${pillBgCss} border: 1px dashed ${pillBorderHex}; border-radius: 8px;">
                <tr>
                  <td valign="middle" style="padding: 6px 6px 6px 14px; font-size: 0; line-height: 0;">
                    <img src="${spkUrl}" width="18" height="18" alt="✨" style="display: block; width: 18px; min-width: 18px; max-width: 18px; height: 18px; border: 0;" />
                  </td>
                  <td valign="middle" style="padding: 6px 16px 6px 4px; font-family:'Roboto',sans-serif; font-size: 20px; line-height: 1.1; color: ${promoHex}; font-weight: 800; letter-spacing: 1.5px;">
                    ${safePromoCode}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Анимированный световой разделитель -->
          <tr>
            <td${divClsAttr} bgcolor="${dividerHex}" height="2" style="font-size: 0; line-height: 0; ${divBgCss}">
              <img src="${divUrl}" width="480" height="2" alt="" style="display: block; width: 100%; max-width: 480px; height: 2px; border: 0;" />
            </td>
          </tr>
          <!-- КОНЕЦ ПОРТАБЕЛЬНОЙ ШАПКИ -->

          <!-- НАЧАЛО КОНТЕНТА ПРОЕКТА -->
          <tr>
            <td${subClsAttr} align="center" bgcolor="${subBgHex}" style="${subBgCss} padding: 0; border-radius: 0 0 15px 15px;">
${getTiersTableHtml(activePalette, 15, lockSurface, hasNativeDark)}
            </td>
          </tr>
          <!-- КОНЕЦ КОНТЕНТА ПРОЕКТА -->

        </table>
      </div>
    </td>
  </tr>${transparentSpacerRow}
</table>`;
  }

if (forPreview) return core480Table;
  if (isInboxExport) return formatHtmlForInbox(core480Table);

  const nativeDarkStyleBlock = buildBonusNativeDarkStyle(nativeDark, stateBonus.tab === 2);
  const innerPayload = nativeDarkStyleBlock
    ? `${nativeDarkStyleBlock}\n${core480Table}`
    : core480Table;

  if (effectiveWrap === 'trtd') {
    return `${headerComment}
<tr>
  <td align="center" style="padding: 0 5% ${bottomPad}px 5%;">
${indentBlock(innerPayload, 4)}
  </td>
</tr>`;
  }

  return `${headerComment}\n${innerPayload}`;
}

/* =========================================================================
   4. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (>100 КБ КОНТРОЛЬ) И HTML-КОДА
   ========================================================================= */

function rebuildBonusGifsAndRender() {
  setRenderStatus('Генерация...');
  try {
    clearManagedBlobs('bonus');
    const resolved = getResolvedBonusTheme();
    stateBonus.cardBgColor = resolved.cardBgColor;

    const colors = {
      borderRgb: hexToRgb(stateBonus.borderColor),
      shimmerRgb: hexToRgb(stateBonus.shimmerColor),
      borderDarkRgb: hexToRgb(stateBonus.borderDarkColor),
      promoRgb: hexToRgb(stateBonus.promoColor),
      cardBgRgb: hexToRgb(stateBonus.cardBgColor),
      dividerRgb: hexToRgb(resolved.dividerColor || '#383852')
    };
    const profile = getSpeedProfile(stateBonus.delayCs);
    const anim = {
      frameCount: profile.frames,
      style: stateBonus.style
    };

    if (stateBonus.tab === 1) {
      const bytes = generateBorder200Gif(colors, anim);
      stateBonus.assets.v1 = createManagedGifAsset(
        bytes,
        'border-shimmer-200x200.gif',
        '200×200',
        'bonus'
      );
      stateBonus.assets.v2Spk = null;
      stateBonus.assets.v2Div = null;
    } else {
      const spkBytes = generateSparkle36Gif(colors, anim);
      const divBytes = generateDivider480x2Gif(colors, anim);
      stateBonus.assets.v2Spk = createManagedGifAsset(
        spkBytes,
        'promo-sparkle-36x36.gif',
        '36×36 → 18×18',
        'bonus'
      );
      stateBonus.assets.v2Div = createManagedGifAsset(
        divBytes,
        'promo-divider-480x2.gif',
        '480×2',
        'bonus'
      );
      stateBonus.assets.v1 = null;
    }

    updateBonusUiViews(true);
    saveBonusState();
  } catch (err) {
    console.error('Ошибка генерации GIF блока бонуса:', err);
  } finally {
    setRenderStatus('Готово');
  }
}

const debouncedRebuildBonusGifs = debounce(() => {
  rebuildBonusGifsAndRender();
}, 300);

function renderBonusAssetCards() {
  const dlArea = document.getElementById('downloadArea');
  const descEl = document.getElementById('assetDescription');
  if (!dlArea) return;

  if (stateBonus.tab === 1) {
    const a = stateBonus.assets.v1;
    if (!a) return;
    updateAssetSummary(descEl, [a]);
    const borderCls = a.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

    dlArea.innerHTML = `
      <div class="bg-[#090A0D] border ${borderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
        <div class="flex items-center gap-3 shrink-0">
          <div class="w-10 h-10 rounded-lg border border-[#242735] p-[2px] shrink-0" style="background-image: url('${a.dataUrl}'); background-size: 100% 100%;">
            <div class="w-full h-full rounded-[6px]" style="background-color: ${escapeHtmlText(stateBonus.cardBgColor)};"></div>
          </div>
          <div>
            <div class="text-xs font-medium text-white mono">${escapeHtmlText(a.filename)}</div>
            <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(a.dims)} • ${formatAssetSizeHtml(a)}</div>
          </div>
        </div>
        <div class="flex-1 min-w-0">
          <input type="text" data-cdn-key="v1Border" value="${escapeHtmlText(stateBonus.cdnUrls.v1Border)}" placeholder="CDN URL из Customer.io (https://...gif)" class="bonus-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
        </div>
        <a href="${a.blobUrl}" download="${escapeHtmlText(a.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
          Скачать .gif
        </a>
      </div>`;
  } else {
    const s = stateBonus.assets.v2Spk;
    const d = stateBonus.assets.v2Div;
    if (!s || !d) return;
    updateAssetSummary(descEl, [s, d]);
    const sBorderCls = s.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
    const dBorderCls = d.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';

    dlArea.innerHTML = `
      <div class="space-y-2.5">
        <div class="bg-[#090A0D] border ${sBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-56 shrink-0">
            <div class="w-10 h-10 rounded-lg checkerboard border border-[#242735] flex items-center justify-center shrink-0">
              <img src="${s.dataUrl}" alt="${escapeHtmlText(s.filename)}" class="w-5 h-5" />
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(s.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(s.dims)} • ${formatAssetSizeHtml(s)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-cdn-key="v2Sparkle" value="${escapeHtmlText(stateBonus.cdnUrls.v2Sparkle)}" placeholder="CDN URL искры (https://...gif)" class="bonus-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${s.blobUrl}" download="${escapeHtmlText(s.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>

        <div class="bg-[#090A0D] border ${dBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div class="flex items-center gap-3 sm:w-56 shrink-0">
            <div class="w-10 h-10 rounded-lg checkerboard border border-[#242735] flex items-center justify-center px-1.5 shrink-0">
              <img src="${d.dataUrl}" alt="${escapeHtmlText(d.filename)}" class="w-full h-[2px]" />
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(d.filename)}</div>
              <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(d.dims)} • ${formatAssetSizeHtml(d)}</div>
            </div>
          </div>
          <div class="flex-1 min-w-0">
            <input type="text" data-cdn-key="v2Divider" value="${escapeHtmlText(stateBonus.cdnUrls.v2Divider)}" placeholder="CDN URL разделителя (https://...gif)" class="bonus-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
          </div>
          <a href="${d.blobUrl}" download="${escapeHtmlText(d.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
            Скачать .gif
          </a>
        </div>
      </div>`;
  }

  dlArea.querySelectorAll('.bonus-cdn-input').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const key = e.target.getAttribute('data-cdn-key');
      if (key && key in stateBonus.cdnUrls) {
        stateBonus.cdnUrls[key] = sanitizeUrl(e.target.value);
        updateBonusCodeOutput();
        saveBonusState();
      }
    });
  });
}

function updateBonusCodeOutput() {
  const isInbox = stateBonus.channelMode === 'inbox';
  const code = buildBonusEmailHtml(false);
  const codeEl = document.getElementById('htmlCodeOutput');
  if (codeEl) {
    codeEl.textContent = code;
    syncCodePreWrapping(codeEl, isInbox);
  }
  const wrapGroupEl = document.getElementById('bonusWrapGroup');
  if (wrapGroupEl) {
    wrapGroupEl.classList.toggle('hidden', isInbox);
    wrapGroupEl.classList.toggle('inline-grid', !isInbox);
  }
  syncCopyUrlWarning(code, document.getElementById('bonusUrlWarning'));
}

function updateDurationBadge() {
  const durLabel = document.getElementById('durationLabel');
  if (!durLabel) return;
  const profile = getSpeedProfile(stateBonus.delayCs);
  durLabel.textContent = stateBonus.tab === 1 ? profile.fullCycleSec : profile.subCycleSec;
}

function updateBonusUiViews(rebuildAssetCards = false) {
  const v1Controls = document.getElementById('v1Controls');
  if (v1Controls) {
    v1Controls.style.display = stateBonus.tab === 1 ? 'grid' : 'none';
  }

  const titleEl = document.getElementById('bonusPageTitle');
  if (titleEl) {
    titleEl.textContent = SUBTYPE_TITLES.bonus[stateBonus.tab] || 'Полная рамка';
  }

  updateDurationBadge();

  const tokens = computeBonusColorTokens();
  const isDarkPreview = stateBonus.previewTheme === 'dark';
  const isLightInv = isDarkPreview && tokens.previewDark.isLightInverted;
  const effectiveOuterBg = isDarkPreview
    ? tokens.previewDark.emailBg
    : stateBonus.previewEmailBg;
  const displaySurfaceBg = isDarkPreview
    ? tokens.previewDark.bgHex
    : stateBonus.cardBgColor;

  const cardBgPickerEl = document.getElementById('cardBgPicker');
  const cardBgHexEl = document.getElementById('cardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const outerBgEl = document.getElementById('emailOuterBg');
  if (outerBgEl) {
    outerBgEl.style.backgroundColor = effectiveOuterBg;
    syncPreviewOuterDemoText(outerBgEl, 'previewCardSlot', isLightInv);
  }
  highlightBgGroup('.testbg-btn', 'data-testbg', effectiveOuterBg);

  const previewKickerEl = document.getElementById('bonusPreviewKicker');
  if (previewKickerEl) {
    previewKickerEl.style.color = isLightInv
      ? adaptAccentForLightBg(stateBonus.borderColor)
      : stateBonus.borderColor;
  }

  const inlineCodeEl = document.getElementById('previewInlineCode');
  if (inlineCodeEl) {
    inlineCodeEl.style.color = isLightInv
      ? tokens.previewDark.promoHex
      : stateBonus.promoColor;
    inlineCodeEl.textContent = stateBonus.promoText.trim() || 'TOPVIP';
  }

  const previewLinkEl = document.getElementById('bonusPreviewLink');
  if (previewLinkEl) {
    previewLinkEl.style.color = isLightInv
      ? tokens.previewDark.bonusHex
      : stateBonus.bonusTextColor;
  }

  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }

  const slot = document.getElementById('previewCardSlot');
  const hasReadyAssets = (stateBonus.tab === 1 && stateBonus.assets.v1)
    || (stateBonus.tab === 2 && stateBonus.assets.v2Spk && stateBonus.assets.v2Div);
  if (slot && hasReadyAssets) {
    slot.innerHTML = buildBonusEmailHtml(true);
  }

  if (rebuildAssetCards) {
    renderBonusAssetCards();
  }

  updateBonusCodeOutput();
  saveBonusState();
}

/* =========================================================================
   5. СИНХРОНИЗАЦИЯ КОНТРОЛОВ, ВЫПАДАЮЩЕГО МЕНЮ ПРЕСЕТОВ И СОБЫТИЙ
   ========================================================================= */

function applyBonusPresetSelection(selectedKey) {
  if (!BONUS_PRESETS[selectedKey]) return;
  debouncedRebuildBonusGifs.cancel();

  stateBonus.presetKey = selectedKey;
  if (PROJECT_PRESET_KEYS.includes(selectedKey)) {
    stateBonus.baseProjectKey = selectedKey;
  }

  const resolved = getResolvedBonusTheme();
  stateBonus.borderColor = resolved.borderColor;
  stateBonus.shimmerColor = resolved.shimmerColor;
  stateBonus.borderDarkColor = resolved.borderDarkColor;
  stateBonus.promoColor = resolved.promoColor;
  stateBonus.bonusTextColor = resolved.bonusTextColor;
  stateBonus.mainTextColor = resolved.mainTextColor;
  stateBonus.cardBgColor = resolved.cardBgColor;
  stateBonus.previewEmailBg = resolved.previewEmailBg;

  applyPresetCdnUrls(stateBonus.cdnUrls, resolved.cdnUrls, BONUS_PRESETS);

  syncBonusControlsFromState();
  rebuildBonusGifsAndRender();
}

function initBonusPresetDropdown() {
  if (presetDropdownInstance) return;
  presetDropdownInstance = mountPresetDropdown({
    containerId: 'bonusPresetMount',
    presetsMap: BONUS_PRESETS,
    getState: () => {
      const resolved = getResolvedBonusTheme();
      const surfaceHex = stateBonus.previewTheme === 'dark'
        ? (resolved.darkTheme.cardBgColor || resolved.cardBgColor)
        : resolved.cardBgColor;
      return {
        presetKey: stateBonus.presetKey,
        baseProjectKey: stateBonus.baseProjectKey,
        isCustom: isBonusPaletteCustom(resolved),
        accentHex: stateBonus.borderColor,
        surfaceHex
      };
    },
    onSelect: (chosenKey) => {
      applyBonusPresetSelection(chosenKey);
    }
  });
}

function syncBonusControlsFromState() {
  const resolved = getResolvedBonusTheme();
  stateBonus.cardBgColor = resolved.cardBgColor;

  const bonusPairs = [
    ['borderPicker', 'borderHex', 'borderColor'],
    ['shimmerPicker', 'shimmerHex', 'shimmerColor'],
    ['borderDarkPicker', 'borderDarkHex', 'borderDarkColor'],
    ['promoPicker', 'promoHex', 'promoColor'],
    ['bonusTextPicker', 'bonusTextHex', 'bonusTextColor'],
    ['mainTextPicker', 'mainTextHex', 'mainTextColor']
  ];

  bonusPairs.forEach(([pId, hId, key]) => {
    const pEl = document.getElementById(pId);
    const hEl = document.getElementById(hId);
    if (pEl) pEl.value = stateBonus[key];
    if (hEl) hEl.value = stateBonus[key];
  });

  const displaySurfaceBg = stateBonus.previewTheme === 'dark'
    ? (resolved.darkTheme.cardBgColor || stateBonus.cardBgColor)
    : stateBonus.cardBgColor;
  const cardBgPickerEl = document.getElementById('cardBgPicker');
  const cardBgHexEl = document.getElementById('cardBgHex');
  if (cardBgPickerEl) cardBgPickerEl.value = displaySurfaceBg;
  if (cardBgHexEl) cardBgHexEl.value = displaySurfaceBg;

  const promoInp = document.getElementById('promoTextInput');
  if (promoInp) promoInp.value = stateBonus.promoText;

  const padRange = document.getElementById('bottomPadRange');
  const padNum = document.getElementById('bottomPadNum');
  if (padRange) padRange.value = stateBonus.bottomPadding;
  if (padNum) padNum.value = stateBonus.bottomPadding;

  const effectiveOuterBg = stateBonus.previewTheme === 'dark'
    ? (resolved.darkTheme.emailBg || stateBonus.previewEmailBg)
    : stateBonus.previewEmailBg;
  const testBgCustom = document.getElementById('testBgCustom');
  if (testBgCustom) testBgCustom.value = effectiveOuterBg;

  const thkLabel = document.getElementById('thicknessLabel');
  if (thkLabel) thkLabel.textContent = `${stateBonus.thickness}px`;

  updateDurationBadge();

  syncSegmentedGroup('.dur-btn', 'data-delay', stateBonus.delayCs, 'dur-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.style-btn', 'data-style', stateBonus.style, 'style-btn rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.thk-btn', 'data-thickness', stateBonus.thickness, 'thk-btn rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.wrap-mode-btn', 'data-wrap', stateBonus.wrapMode, 'wrap-mode-btn px-3 py-1.5 rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.bonus-channel-btn', 'data-bonus-channel', stateBonus.channelMode, 'bonus-channel-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.bonus-prevtheme-btn', 'data-bonus-prevtheme', stateBonus.previewTheme, 'bonus-prevtheme-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');

  highlightBgGroup('.testbg-btn', 'data-testbg', effectiveOuterBg);
  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }
}

function bindBonusEvents() {
  if (listenersBound) return;
  listenersBound = true;

  const onGifColorInput = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateBonusUiViews(false);
    debouncedRebuildBonusGifs();
  };

  const onHtmlOnlyColorInput = () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateBonusUiViews(false);
  };

  bindColorPair('borderPicker', 'borderHex', stateBonus, 'borderColor', onGifColorInput);
  bindColorPair('shimmerPicker', 'shimmerHex', stateBonus, 'shimmerColor', onGifColorInput);
  bindColorPair('borderDarkPicker', 'borderDarkHex', stateBonus, 'borderDarkColor', onGifColorInput);
  bindColorPair('promoPicker', 'promoHex', stateBonus, 'promoColor', onGifColorInput);
  bindColorPair('bonusTextPicker', 'bonusTextHex', stateBonus, 'bonusTextColor', onHtmlOnlyColorInput);
  bindColorPair('mainTextPicker', 'mainTextHex', stateBonus, 'mainTextColor', onHtmlOnlyColorInput);

  const promoInp = document.getElementById('promoTextInput');
  if (promoInp) {
    promoInp.addEventListener('input', (e) => {
      stateBonus.promoText = sanitizeStr(e.target.value, 24, '').toUpperCase();
      updateBonusUiViews(false);
    });
  }

  document.querySelectorAll('.bonus-prevtheme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateBonus.previewTheme = sanitizeEnum(
        btn.getAttribute('data-bonus-prevtheme'),
        VALID_PREVIEW_THEMES,
        'base'
      );
      syncBonusControlsFromState();
      updateBonusUiViews(false);
    });
  });

  document.querySelectorAll('.testbg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateBonus.previewTheme = 'base';
      stateBonus.previewEmailBg = sanitizeHex(btn.getAttribute('data-testbg'), '#1B1B33');
      syncBonusControlsFromState();
      updateBonusUiViews(false);
    });
  });

  const testBgCustom = document.getElementById('testBgCustom');
  if (testBgCustom) {
    testBgCustom.addEventListener('input', (e) => {
      stateBonus.previewTheme = 'base';
      stateBonus.previewEmailBg = sanitizeHex(e.target.value, '#1B1B33');
      syncBonusControlsFromState();
      updateBonusUiViews(false);
    });
  }

  const padRange = document.getElementById('bottomPadRange');
  const padNum = document.getElementById('bottomPadNum');
  if (padRange && padNum) {
    padRange.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateBonus.bottomPadding = val;
      padNum.value = val;
      updateBonusUiViews(false);
    });
    padNum.addEventListener('input', (e) => {
      const val = sanitizeInt(e.target.value, 0, 48, 0);
      stateBonus.bottomPadding = val;
      padRange.value = val;
      updateBonusUiViews(false);
    });
  }

  document.querySelectorAll('.dur-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildBonusGifs.cancel();
      stateBonus.delayCs = sanitizeEnum(parseInt(btn.getAttribute('data-delay'), 10), VALID_DELAYS, 20);
      stateBonus.speedName = sanitizeStr(btn.getAttribute('data-speed-name'), 24, 'Спокойно');
      syncBonusControlsFromState();
      rebuildBonusGifsAndRender();
    });
  });

  document.querySelectorAll('.style-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildBonusGifs.cancel();
      stateBonus.style = sanitizeEnum(btn.getAttribute('data-style'), VALID_STYLES, 'conic');
      syncBonusControlsFromState();
      rebuildBonusGifsAndRender();
    });
  });

  document.querySelectorAll('.thk-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateBonus.thickness = sanitizeEnum(parseInt(btn.getAttribute('data-thickness'), 10), VALID_THICKNESS, 2);
      syncBonusControlsFromState();
      updateBonusUiViews(false);
    });
  });

 document.querySelectorAll('.wrap-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateBonus.wrapMode = sanitizeEnum(btn.getAttribute('data-wrap'), VALID_WRAPS, 'trtd');
      syncBonusControlsFromState();
      updateBonusCodeOutput();
      saveBonusState();
    });
  });

  document.querySelectorAll('.bonus-channel-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateBonus.channelMode = sanitizeEnum(btn.getAttribute('data-bonus-channel'), VALID_CHANNELS, 'email');
      syncBonusControlsFromState();
      updateBonusCodeOutput();
      saveBonusState();
    });
  });

  const copyBtn = document.getElementById('copyHtmlBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyTextToClipboard(
        buildBonusEmailHtml(false),
        document.getElementById('copyBtnText')
      );
    });
  }
}

/* =========================================================================
   6. ПУБЛИЧНЫЙ КОНТРАКТ МОДУЛЯ ВКЛАДКИ (borderTab)
   ========================================================================= */

export const borderTab = {
  id: 'bonus',
  workspaceId: 'workspaceBonus',

  getActiveSubtype() {
    return stateBonus.tab;
  },

  init() {
    loadBonusState();
    initBonusPresetDropdown();
    syncBonusControlsFromState();
    bindBonusEvents();
    rebuildBonusGifsAndRender();
  },

  activate(sub) {
    debouncedRebuildBonusGifs.cancel();
    const nextTab = parseInt(sub, 10) === 2 ? 2 : 1;
    const missingAssets = (nextTab === 1 && !stateBonus.assets.v1)
      || (nextTab === 2 && (!stateBonus.assets.v2Spk || !stateBonus.assets.v2Div));
    const changed = stateBonus.tab !== nextTab || missingAssets;

    stateBonus.tab = nextTab;
    syncBonusControlsFromState();

    if (changed) {
      rebuildBonusGifsAndRender();
    } else {
      updateBonusUiViews(true);
    }
    saveBonusState();
  }
};
