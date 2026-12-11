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
  activatePresetChip,
  bindColorPair
} from './core.js';

import {
  ADVENT_PRESETS,
  SUBTYPE_TITLES,
  applyPresetCdnUrls,
  seedDefaultCdnUrls
} from './presets.js';

const ADVENT_FRAME_DELAY_CS = 5; // Честные 20 FPS (50 мс/кадр)
const VALID_SUBTYPES = ['spotlight', 'showcase'];
const VALID_DAY_COUNTS = [5, 3];
const VALID_DATE_FORMATS = ['en', 'ru', 'dot'];
const VALID_GLOW_STYLES = ['conic', 'shimmer'];
const VALID_THICKNESS = [1, 2, 3];
const VALID_SPEED_KEYS = ['calm', 'mid', 'fast'];
const VALID_WRAPS = ['trtd', 'table'];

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
  cdnUrls: {
    dayAura: '',
    divider: '',
    cardBorder: '',
    sparkle: ''
  },
  assets: {
    dayAura: null,
    divider: null,
    cardBorder: null,
    sparkle: null
  }
};

let listenersBound = false;

function getSpeedProfile(speedKey) {
  return SPEED_PROFILES[speedKey] || SPEED_PROFILES.calm;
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
  const futureWord = fmt === 'ru' ? 'СКОРО' : (fmt === 'dot' ? '&#8226;&#8226;&#8226;' : 'SOON');
  const defaultTodayWord = fmt === 'ru' ? 'СЕГОДНЯ' : 'TODAY';
  const rawTodayLabel = stateAdvent.todayLabel.trim() || defaultTodayWord;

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
      todayBadgeText: escapeHtmlText(rawTodayLabel),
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
    cdnUrls: {
      dayAura: stateAdvent.cdnUrls.dayAura,
      divider: stateAdvent.cdnUrls.divider,
      cardBorder: stateAdvent.cdnUrls.cardBorder,
      sparkle: stateAdvent.cdnUrls.sparkle
    }
  });
}

function loadAdventState() {
  const saved = readSectionState('advent', null);
  if (saved && typeof saved === 'object') {
    stateAdvent.subtype = sanitizeEnum(saved.subtype, VALID_SUBTYPES, 'spotlight');
    stateAdvent.wrapMode = sanitizeEnum(saved.wrapMode, VALID_WRAPS, 'trtd');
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

    stateAdvent.accentColor = sanitizeHex(saved.accentColor, '#FCB853');
    stateAdvent.shimmerColor = sanitizeHex(saved.shimmerColor, '#FFF7D6');
    stateAdvent.borderDarkColor = sanitizeHex(saved.borderDarkColor, '#8C4A27');
    stateAdvent.cardBgColor = sanitizeHex(saved.cardBgColor, '#1A1A2E');
    stateAdvent.offerTitleColor = sanitizeHex(saved.offerTitleColor, '#FFFFFF');
    stateAdvent.highlightColor = sanitizeHex(saved.highlightColor, '#FCB853');
    stateAdvent.previewEmailBg = sanitizeHex(saved.previewEmailBg, '#1B1B33');
    stateAdvent.bottomPadding = sanitizeInt(saved.bottomPadding, 0, 48, 20);
    stateAdvent.speedKey = sanitizeEnum(saved.speedKey, VALID_SPEED_KEYS, 'calm');
    stateAdvent.glowStyle = sanitizeEnum(saved.glowStyle, VALID_GLOW_STYLES, 'conic');
    stateAdvent.thickness = sanitizeEnum(parseInt(saved.thickness, 10), VALID_THICKNESS, 2);

    if (saved.cdnUrls && typeof saved.cdnUrls === 'object') {
      stateAdvent.cdnUrls.dayAura = sanitizeUrl(saved.cdnUrls.dayAura);
      stateAdvent.cdnUrls.divider = sanitizeUrl(saved.cdnUrls.divider);
      stateAdvent.cdnUrls.cardBorder = sanitizeUrl(saved.cdnUrls.cardBorder);
      stateAdvent.cdnUrls.sparkle = sanitizeUrl(saved.cdnUrls.sparkle);
    }
  }

  seedDefaultCdnUrls(stateAdvent.cdnUrls, ADVENT_PRESETS.spirit);
}

/* =========================================================================
   4. СБОРКА ТАБЛИЧНОГО EMAIL HTML (GMAIL DARK MODE SAFE + 3/5 ДНЕЙ + УСЛОВИЯ)
   ========================================================================= */

function buildTimelineStripHtml(forPreview, paletteTokens) {
  const days = buildAdventDaysList();
  const is3Days = stateAdvent.daysWindow === 3;
  const sideWidthPct = is3Days ? 31 : 18;
  const todayWidthPct = is3Days ? 38 : 28;
  const isSpotlight = stateAdvent.subtype === 'spotlight';
  const pad = stateAdvent.thickness;
  const todayInnerRadius = Math.max(8, 12 - pad);

  const dayAuraUrl = forPreview
    ? (stateAdvent.assets.dayAura ? stateAdvent.assets.dayAura.dataUrl : '')
    : (stateAdvent.cdnUrls.dayAura.trim() || 'URL_GIF_ADVENT_DAY_140x140');

  const cellsHtml = days.map(item => {
    const subLinePast = item.subText
      ? `\n                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 9px; line-height: 1.15; color: #5C6075; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 2px;">${item.subText}</div>`
      : '';
    const subLineToday = item.subText
      ? `\n                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 1.15; color: ${paletteTokens.accentHex}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; margin-top: 2px;">${item.subText}</div>`
      : '';
    const subLineFuture = item.subText
      ? `\n                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 9px; line-height: 1.15; color: #464A5E; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 2px;">${item.subText}</div>`
      : '';

    if (item.statusKind === 'past') {
      return `          <td width="${sideWidthPct}%" valign="middle" style="width: ${sideWidthPct}%; padding: 0 3px; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate;">
              <tr>
                <td align="center" bgcolor="${paletteTokens.pastBgHex}" style="padding: 7px 2px; background-color: ${paletteTokens.pastBgHex}; background-image: linear-gradient(${paletteTokens.pastBgHex}, ${paletteTokens.pastBgHex}); border: 1px solid ${paletteTokens.pastBorderHex}; border-radius: 10px;">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 1; color: ${paletteTokens.pastCheckHex}; font-weight: 700; margin-bottom: 3px;">&#10003;</div>
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${item.subText ? '15px' : '13px'}; line-height: 1.15; color: #787C91; font-weight: 700;">${item.mainText}</div>${subLinePast}
                </td>
              </tr>
            </table>
          </td>`;
    }

    if (item.statusKind === 'today') {
      if (isSpotlight) {
        return `          <td width="${todayWidthPct}%" valign="middle" style="width: ${todayWidthPct}%; padding: 0 4px; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate;">
              <tr>
                <td align="center" bgcolor="${paletteTokens.accentHex}" background="${dayAuraUrl}" style="padding: ${pad}px; border-radius: 12px; background-color: ${paletteTokens.accentHex}; background-image: url('${dayAuraUrl}'); background-size: 100% 100%; background-position: center; background-repeat: no-repeat; box-shadow: 0 0 18px ${paletteTokens.glowShadowStrong};">
                  <div style="background-color: ${paletteTokens.todayBgHex}; background-image: linear-gradient(${paletteTokens.todayBgHex}, ${paletteTokens.todayBgHex}); border-radius: ${todayInnerRadius}px; padding: 9px 4px;">
                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: 9px; line-height: 1.1; color: ${paletteTokens.accentHex}; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 3px;">${item.todayBadgeText}</div>
                    <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${item.subText ? '21px' : '17px'}; line-height: 1.1; color: #FFFFFF; font-weight: 900;">${item.mainText}</div>${subLineToday}
                  </div>
                </td>
              </tr>
            </table>
          </td>`;
      }

      return `          <td width="${todayWidthPct}%" valign="middle" style="width: ${todayWidthPct}%; padding: 0 4px; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate;">
              <tr>
                <td align="center" bgcolor="${paletteTokens.todayBgHex}" style="padding: 10px 4px; background-color: ${paletteTokens.todayBgHex}; background-image: linear-gradient(${paletteTokens.todayBgHex}, ${paletteTokens.todayBgHex}); border: 2px solid ${paletteTokens.accentHex}; border-radius: 12px; box-shadow: 0 0 16px ${paletteTokens.glowShadow};">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 9px; line-height: 1.1; color: ${paletteTokens.accentHex}; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 3px;">${item.todayBadgeText}</div>
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${item.subText ? '21px' : '17px'}; line-height: 1.1; color: #FFFFFF; font-weight: 900;">${item.mainText}</div>${subLineToday}
                </td>
              </tr>
            </table>
          </td>`;
    }

    return `          <td width="${sideWidthPct}%" valign="middle" style="width: ${sideWidthPct}%; padding: 0 3px; vertical-align: middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: separate;">
              <tr>
                <td align="center" bgcolor="${paletteTokens.futureBgHex}" style="padding: 7px 2px; background-color: ${paletteTokens.futureBgHex}; background-image: linear-gradient(${paletteTokens.futureBgHex}, ${paletteTokens.futureBgHex}); border: 1px dashed ${paletteTokens.futureBorderHex}; border-radius: 10px;">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 8.5px; line-height: 1.15; color: #505468; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 3px;">${item.futureBadgeHtml}</div>
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: ${item.subText ? '15px' : '13px'}; line-height: 1.15; color: #565A70; font-weight: 600;">${item.mainText}</div>${subLineFuture}
                </td>
              </tr>
            </table>
          </td>`;
  }).join('\n');

  return `      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; table-layout: fixed; border-collapse: separate;">
        <tr>
${cellsHtml}
        </tr>
      </table>`;
}

function buildOfferConditionsHtml(paletteTokens, bottomRadiusPx) {
  const rawTerms = [
    { label: stateAdvent.term1Label.trim(), value: stateAdvent.term1Value.trim() },
    { label: stateAdvent.term2Label.trim(), value: stateAdvent.term2Value.trim() },
    { label: stateAdvent.term3Label.trim(), value: stateAdvent.term3Value.trim() }
  ].filter(t => t.value.length > 0);

  const safeNote = escapeHtmlText(stateAdvent.termsNote.trim());

  if (rawTerms.length === 0 && !safeNote) {
    return '';
  }

  let gridHtml = '';
  if (rawTerms.length > 0) {
    const colPct = Math.floor(100 / rawTerms.length);
    const cols = rawTerms.map((t, idx) => {
      const borderRight = idx < rawTerms.length - 1 ? ' border-right: 1px solid #34364E;' : '';
      const safeLbl = escapeHtmlText(t.label || 'Term');
      const safeVal = escapeHtmlText(t.value);
      return `                <td align="center" width="${colPct}%" style="width: ${colPct}%; padding: 12px 6px;${borderRight}">
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 1.2; color: #8A8DA2; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 4px;">${safeLbl}</div>
                  <div style="font-family:'Roboto',Arial,sans-serif; font-size: 15px; line-height: 1.2; color: ${paletteTokens.highlightHex}; font-weight: 800;">${safeVal}</div>
                </td>`;
    }).join('\n');

    gridHtml = `            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%;">
              <tr>
${cols}
              </tr>
            </table>`;
  }

  const noteTopBorder = rawTerms.length > 0 ? ' border-top: 1px solid #2D2F45;' : '';
  const noteRowHtml = safeNote
    ? `            <div style="padding: 9px 16px 12px 16px;${noteTopBorder} font-family:'Roboto',Arial,sans-serif; font-size: 11.5px; line-height: 1.45; color: #8E91A6; text-align: center;">
              ${safeNote}
            </div>`
    : '';

  return `          <tr>
            <td align="center" style="background-color: ${paletteTokens.termsTintRgba}; padding: 0; border-radius: 0 0 ${bottomRadiusPx}px ${bottomRadiusPx}px;">
${gridHtml}${gridHtml && noteRowHtml ? '\n' : ''}${noteRowHtml}
            </td>
          </tr>`;
}

function buildAdventEmailHtml(forPreview = false) {
  const accentHex = stateAdvent.accentColor.toUpperCase();
  const bgHex = stateAdvent.cardBgColor.toUpperCase();
  const titleHex = stateAdvent.offerTitleColor.toUpperCase();
  const highlightHex = stateAdvent.highlightColor.toUpperCase();
  const bottomPad = Math.max(0, parseInt(stateAdvent.bottomPadding, 10) || 0);
  const effectiveWrap = forPreview ? 'table' : stateAdvent.wrapMode;

  const accentRgb = hexToRgb(accentHex);
  const bgRgb = hexToRgb(bgHex);
  const highlightRgb = hexToRgb(highlightHex);

  const paletteTokens = {
    accentHex,
    bgHex,
    titleHex,
    highlightHex,
    pastBgHex: rgbToHex(lerpColor(bgRgb, [10, 11, 16], 0.36)),
    pastBorderHex: rgbToHex(lerpColor(bgRgb, [255, 255, 255], 0.10)),
    pastCheckHex: rgbToHex(lerpColor(accentRgb, [130, 136, 160], 0.55)),
    todayBgHex: rgbToHex(lerpColor(bgRgb, accentRgb, 0.14)),
    futureBgHex: rgbToHex(lerpColor(bgRgb, [7, 8, 12], 0.52)),
    futureBorderHex: rgbToHex(lerpColor(bgRgb, [255, 255, 255], 0.13)),
    glowShadow: rgbaString(accentRgb, 0.22),
    glowShadowStrong: rgbaString(accentRgb, 0.30),
    cardStaticBorder: rgbaString(accentRgb, 0.48),
    promoPillBg: rgbaString(highlightRgb, 0.10),
    promoPillBorder: rgbaString(highlightRgb, 0.55),
    termsTintRgba: rgbaString(accentRgb, 0.06)
  };

  const timelineHtml = buildTimelineStripHtml(forPreview, paletteTokens);

  const safeBadge = escapeHtmlText(stateAdvent.offerBadge.trim());
  const safeTitle = escapeHtmlText(stateAdvent.offerTitle.trim() || 'DAILY MYSTERY GIFT');
  const safeSubtitle = escapeHtmlText(stateAdvent.offerSubtitle.trim());
  const safePromo = escapeHtmlText(stateAdvent.promoCode.trim());

  const isSpotlight = stateAdvent.subtype === 'spotlight';
  const pad = stateAdvent.thickness;
  const innerRadius = isSpotlight ? 15 : Math.max(10, 16 - pad);

  const spkUrl = forPreview
    ? (stateAdvent.assets.sparkle ? stateAdvent.assets.sparkle.dataUrl : '')
    : (stateAdvent.cdnUrls.sparkle.trim() || 'URL_GIF_ADVENT_SPARKLE_36x36');

  let badgeBlockHtml = '';
  if (safeBadge) {
    if (!isSpotlight) {
      badgeBlockHtml = `              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto 6px auto; border-collapse: separate;">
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
    ? `\n              <div style="font-family:'Roboto',Arial,sans-serif; font-size: 13.5px; line-height: 1.45; color: #C2C4D2; margin-top: 6px;">${safeSubtitle}</div>`
    : '';

  const promoBlockHtml = safePromo
    ? `\n              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 12px auto 0 auto; border-collapse: separate; background-color: ${paletteTokens.promoPillBg}; border: 1px dashed ${paletteTokens.promoPillBorder}; border-radius: 8px;">
                <tr>
                  <td valign="middle" style="padding: 6px 8px 6px 14px; font-family:'Roboto',Arial,sans-serif; font-size: 10px; line-height: 1.1; color: #9497AC; text-transform: uppercase; letter-spacing: 0.8px;">
                    Code:
                  </td>
                  <td valign="middle" style="padding: 6px 14px 6px 0; font-family:'Roboto',Arial,sans-serif; font-size: 17px; line-height: 1.1; color: ${highlightHex}; font-weight: 800; letter-spacing: 1.4px;">
                    ${safePromo}
                  </td>
                </tr>
              </table>`
    : '';

  const conditionsRowHtml = buildOfferConditionsHtml(paletteTokens, innerRadius);

  let dividerBetweenOfferAndTerms = '';
  if (isSpotlight) {
    const divUrl = forPreview
      ? (stateAdvent.assets.divider ? stateAdvent.assets.divider.dataUrl : '')
      : (stateAdvent.cdnUrls.divider.trim() || 'URL_GIF_ADVENT_DIVIDER_480x2');
    dividerBetweenOfferAndTerms = `          <tr>
            <td bgcolor="#34364E" height="2" style="font-size: 0; line-height: 0; background-color: #34364E;">
              <img src="${divUrl}" width="480" height="2" alt="" style="display: block; width: 100%; max-width: 480px; height: 2px; border: 0;" />
            </td>
          </tr>`;
  } else if (conditionsRowHtml) {
    dividerBetweenOfferAndTerms = `          <tr>
            <td height="1" bgcolor="#34364E" style="height: 1px; font-size: 0; line-height: 0; background-color: #34364E;">&nbsp;</td>
          </tr>`;
  }

  const offerInnerTable = `        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bgHex}" style="width: 100%; background-color: ${bgHex}; background-image: linear-gradient(${bgHex}, ${bgHex});">
          <tr>
            <td align="center" style="padding: 18px 16px 16px 16px; border-radius: ${innerRadius}px ${innerRadius}px 0 0;">
${badgeBlockHtml}              <div style="font-family:'Roboto',Arial,sans-serif; font-size: 22px; line-height: 1.25; color: ${titleHex}; font-weight: 900; letter-spacing: 0.3px;">${safeTitle}</div>${subtitleBlockHtml}${promoBlockHtml}
            </td>
          </tr>
${dividerBetweenOfferAndTerms}${conditionsRowHtml ? '\n' + conditionsRowHtml : ''}
        </table>`;

  let offerCardOuterTd = '';
  if (isSpotlight) {
    offerCardOuterTd = `    <td bgcolor="${bgHex}" style="padding: 0; background-color: ${bgHex}; background-image: linear-gradient(${bgHex}, ${bgHex}); border: 1px solid ${paletteTokens.cardStaticBorder}; border-radius: 16px; box-shadow: 0 0 24px ${paletteTokens.glowShadow}; overflow: hidden;">
      <div style="border-radius: 15px; overflow: hidden;">
${offerInnerTable}
      </div>
    </td>`;
  } else {
    const cardBorderUrl = forPreview
      ? (stateAdvent.assets.cardBorder ? stateAdvent.assets.cardBorder.dataUrl : '')
      : (stateAdvent.cdnUrls.cardBorder.trim() || 'URL_GIF_ADVENT_CARD_200x200');

    offerCardOuterTd = `    <td bgcolor="${accentHex}" background="${cardBorderUrl}" style="padding: ${pad}px; border-radius: 16px; background-color: ${accentHex}; background-image: url('${cardBorderUrl}'); background-size: 100% 100%; background-position: center; background-repeat: no-repeat; box-shadow: 0 0 24px ${paletteTokens.glowShadow};">
      <div style="background-color: ${bgHex}; background-image: linear-gradient(${bgHex}, ${bgHex}); border-radius: ${innerRadius}px; overflow: hidden;">
${offerInnerTable}
      </div>
    </td>`;
  }

  const transparentSpacerRow = (effectiveWrap === 'table' && bottomPad > 0)
    ? `\n  <tr>\n    <td height="${bottomPad}" style="font-size: 0; line-height: 0; height: ${bottomPad}px;">&nbsp;</td>\n  </tr>`
    : '';

  const core480Table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 480px; margin: 0 auto; border-collapse: separate;">
  <!-- ВЕРХНЯЯ ЛЕНТА ДНЕЙ (${stateAdvent.daysWindow} ДН.) -->
  <tr>
    <td align="center" style="padding: 0;">
${timelineHtml}
    </td>
  </tr>
  <!-- СВЯЗУЮЩИЙ ИНДИКАТОР АКТИВНОГО ДНЯ -->
  <tr>
    <td align="center" style="padding: 0; font-size: 0; line-height: 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 auto;">
        <tr>
          <td width="2" height="10" bgcolor="${accentHex}" style="width: 2px; height: 10px; background-color: ${accentHex}; font-size: 0; line-height: 0;">&nbsp;</td>
        </tr>
      </table>
    </td>
  </tr>
  <!-- КАРТОЧКА СЕГОДНЯШНЕГО ОФФЕРА И УСЛОВИЙ -->
  <tr>
${offerCardOuterTd}
  </tr>${transparentSpacerRow}
</table>`;

  if (forPreview) return core480Table;

  const subtypeLabel = isSpotlight ? 'СИЯНИЕ ДАТЫ' : 'ВИТРИНА ОФФЕРА';
  const wrapComment = effectiveWrap === 'trtd'
    ? `<!-- АДВЕНТ-КАЛЕНДАРЬ: ${subtypeLabel} (С <tr><td>) -->`
    : `<!-- АДВЕНТ-КАЛЕНДАРЬ: ${subtypeLabel} (БЕЗ <tr><td>) -->`;

  if (effectiveWrap === 'trtd') {
    return `${wrapComment}
<tr>
  <td align="center" style="padding: 0 5% ${bottomPad}px 5%;">
${indentBlock(core480Table, 4)}
  </td>
</tr>`;
  }

  return `${wrapComment}\n${core480Table}`;
}

/* =========================================================================
   5. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (>100 КБ КОНТРОЛЬ) И HTML-КОДА
   ========================================================================= */

function rebuildAdventGifsAndRender() {
  setRenderStatus('Генерация...');
  try {
    clearManagedBlobs('advent');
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
      glowStyle: stateAdvent.glowStyle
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

  const outerBg = document.getElementById('advEmailOuterBg');
  if (outerBg) {
    outerBg.style.backgroundColor = stateAdvent.previewEmailBg;
  }

  const previewKicker = document.getElementById('advPreviewKicker');
  if (previewKicker) {
    previewKicker.style.color = stateAdvent.accentColor;
  }

  const slot = document.getElementById('advPreviewSlot');
  const hasAssets = (stateAdvent.subtype === 'spotlight' && stateAdvent.assets.dayAura && stateAdvent.assets.divider)
    || (stateAdvent.subtype === 'showcase' && stateAdvent.assets.cardBorder && stateAdvent.assets.sparkle);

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
   6. СИНХРОНИЗАЦИЯ КОНТРОЛОВ И ОБРАБОТЧИКИ СОБЫТИЙ
   ========================================================================= */

function syncMatchingAdventPresetChip() {
  let matchedBtn = null;
  document.querySelectorAll('.adv-preset-btn').forEach(btn => {
    const key = btn.getAttribute('data-adv-preset');
    const p = ADVENT_PRESETS[key];
    if (!p) return;
    const isExact = p.accentColor.toUpperCase() === stateAdvent.accentColor.toUpperCase()
      && p.shimmerColor.toUpperCase() === stateAdvent.shimmerColor.toUpperCase()
      && p.cardBgColor.toUpperCase() === stateAdvent.cardBgColor.toUpperCase()
      && p.highlightColor.toUpperCase() === stateAdvent.highlightColor.toUpperCase();
    if (isExact) matchedBtn = btn;
  });
  activatePresetChip('.adv-preset-btn', matchedBtn);
}

function syncAdventControlsFromState() {
  const colorPairs = [
    ['advAccentPicker', 'advAccentHex', 'accentColor'],
    ['advShimmerPicker', 'advShimmerHex', 'shimmerColor'],
    ['advDarkPicker', 'advDarkHex', 'borderDarkColor'],
    ['advCardBgPicker', 'advCardBgHex', 'cardBgColor'],
    ['advTitleColorPicker', 'advTitleColorHex', 'offerTitleColor'],
    ['advHighlightPicker', 'advHighlightHex', 'highlightColor']
  ];

  colorPairs.forEach(([pId, hId, key]) => {
    const pEl = document.getElementById(pId);
    const hEl = document.getElementById(hId);
    if (pEl) pEl.value = stateAdvent[key];
    if (hEl) hEl.value = stateAdvent[key];
  });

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

  const testBgCustom = document.getElementById('advTestBgCustom');
  if (testBgCustom) testBgCustom.value = stateAdvent.previewEmailBg;

  syncSegmentedGroup('.adv-days-btn', 'data-adv-days', stateAdvent.daysWindow, 'adv-days-btn rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-fmt-btn', 'data-adv-fmt', stateAdvent.dateFormat, 'adv-fmt-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-dur-btn', 'data-adv-speed-key', stateAdvent.speedKey, 'adv-dur-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-style-btn', 'data-adv-style', stateAdvent.glowStyle, 'adv-style-btn rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-thk-btn', 'data-adv-thk', stateAdvent.thickness, 'adv-thk-btn rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.adv-wrap-btn', 'data-adv-wrap', stateAdvent.wrapMode, 'adv-wrap-btn px-3 py-1.5 rounded-[6px] text-xs font-medium transition cursor-pointer');

  highlightBgGroup('.adv-testbg-btn', 'data-adv-testbg', stateAdvent.previewEmailBg);
  syncMatchingAdventPresetChip();
}

function bindAdventEvents() {
  if (listenersBound) return;
  listenersBound = true;

  const onGifColorChange = () => {
    syncMatchingAdventPresetChip();
    updateAdventUiViews(false);
    debouncedRebuildAdventGifs();
  };

  const onHtmlOnlyColorChange = () => {
    syncMatchingAdventPresetChip();
    updateAdventUiViews(false);
  };

  bindColorPair('advAccentPicker', 'advAccentHex', stateAdvent, 'accentColor', onGifColorChange);
  bindColorPair('advShimmerPicker', 'advShimmerHex', stateAdvent, 'shimmerColor', onGifColorChange);
  bindColorPair('advDarkPicker', 'advDarkHex', stateAdvent, 'borderDarkColor', onGifColorChange);
  bindColorPair('advCardBgPicker', 'advCardBgHex', stateAdvent, 'cardBgColor', onGifColorChange);
  bindColorPair('advHighlightPicker', 'advHighlightHex', stateAdvent, 'highlightColor', () => {
    syncMatchingAdventPresetChip();
    updateAdventUiViews(false);
    if (stateAdvent.subtype === 'showcase') {
      debouncedRebuildAdventGifs();
    }
  });
  bindColorPair('advTitleColorPicker', 'advTitleColorHex', stateAdvent, 'offerTitleColor', onHtmlOnlyColorChange);

  document.querySelectorAll('.adv-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-adv-preset');
      const p = ADVENT_PRESETS[key];
      if (!p) return;

      debouncedRebuildAdventGifs.cancel();

      stateAdvent.accentColor = p.accentColor;
      stateAdvent.shimmerColor = p.shimmerColor;
      stateAdvent.borderDarkColor = p.borderDarkColor;
      stateAdvent.cardBgColor = p.cardBgColor;
      stateAdvent.offerTitleColor = p.offerTitleColor;
      stateAdvent.highlightColor = p.highlightColor;
      stateAdvent.previewEmailBg = p.previewEmailBg;

      applyPresetCdnUrls(stateAdvent.cdnUrls, p.cdnUrls, ADVENT_PRESETS);

      syncAdventControlsFromState();
      activatePresetChip('.adv-preset-btn', btn);
      rebuildAdventGifsAndRender();
    });
  });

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

  // Тестовый фон превью
  document.querySelectorAll('.adv-testbg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateAdvent.previewEmailBg = sanitizeHex(btn.getAttribute('data-adv-testbg'), '#1B1B33');
      const customInp = document.getElementById('advTestBgCustom');
      if (customInp) customInp.value = stateAdvent.previewEmailBg;
      highlightBgGroup('.adv-testbg-btn', 'data-adv-testbg', stateAdvent.previewEmailBg);
      updateAdventUiViews(false);
    });
  });

  const testBgCustom = document.getElementById('advTestBgCustom');
  if (testBgCustom) {
    testBgCustom.addEventListener('input', (e) => {
      stateAdvent.previewEmailBg = sanitizeHex(e.target.value, '#1B1B33');
      highlightBgGroup('.adv-testbg-btn', 'data-adv-testbg', stateAdvent.previewEmailBg);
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
    syncAdventControlsFromState();
    bindAdventEvents();
    rebuildAdventGifsAndRender();
  },

  activate(sub) {
    debouncedRebuildAdventGifs.cancel();
    const nextSub = sanitizeEnum(sub, VALID_SUBTYPES, 'spotlight');
    const missingAssets = (nextSub === 'spotlight' && (!stateAdvent.assets.dayAura || !stateAdvent.assets.divider))
      || (nextSub === 'showcase' && (!stateAdvent.assets.cardBorder || !stateAdvent.assets.sparkle));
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
