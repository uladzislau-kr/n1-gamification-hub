/**
 * tab-progress.js — Модуль «Прогресс-бар» (Email Studio)
 * Подтипы (20 FPS, delayCs = 5):
 *   1. wave   — «Бегущий импульс» (320×12 → 6px, мягкая волна + живой поток + микроспарклы)
 *   2. tip    — «Свечение острия» (320×12 → 6px, дыхание острия + живой поток + микроспарклы)
 *   3. plasma — «Энергопоток» (112×12 → 56×6px repeat-x, переплетённые плазменные нити + диагональный каскад + кометные искры)
 * Dark Mode & Кросс-клиентская защита:
 *   - border-collapse: separate !important; на таблице трека (защита скруглений от глобального CSS в Retrobet и аналогах).
 *   - Умная подложка трека: при lockDarkSurface = true (RollXO, Jet4bet) удерживает тёмный трек через linear-gradient;
 *     при lockDarkSurface = false (остальные 15 проектов) — сплошной проектный HEX для синхронной адаптации в Gmail.
 *   - Нативный @media (prefers-color-scheme: dark) генерируется только при наличии nativeDarkOverride в шаблоне проекта.
 * Экспорт: progressTab (контракт вкладки для index.html)
 */

import {
  PureGifEncoder,
  hexToRgb,
  rgbToCss,
  clamp01,
  lerpColor,
  deriveUnifiedBarColors,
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
  PROGRESS_PRESETS,
  SUBTYPE_TITLES,
  PROJECT_PRESET_KEYS,
  ALL_PRESET_KEYS,
  surfaceBgStyle,
  adaptAccentForLightBg,
  syncPreviewOuterDemoText,
  inferProjectKeyByBg,
  resolvePresetTheme,
  applyPresetCdnUrls,
  seedDefaultCdnUrls,
  mountPresetDropdown
} from './presets.js';

const VALID_ANIM_STYLES = ['wave', 'tip', 'plasma'];
const VALID_WRAPS = ['table', 'trtd'];
const VALID_CHANNELS = ['email', 'inbox'];
const VALID_FRAMES = [84, 60, 42];
const VALID_PREVIEW_THEMES = ['base', 'dark'];
const REMOVED_LEGACY_BAR_HEXES = new Set(['#E11D48', '#10B981', '#A855F7']);

const PROGRESS_TITLES = {
  wave: 'Бегущий импульс',
  tip: 'Свечение острия',
  plasma: 'Энергопоток'
};

const MICRO_SPARKS = [
  { x0: 0.07, y0: 0.32, drift: 1.0, phase: 0.05, sizeX: 0.018 },
  { x0: 0.16, y0: 0.66, drift: 1.0, phase: 0.22, sizeX: 0.015 },
  { x0: 0.27, y0: 0.38, drift: 1.0, phase: 0.41, sizeX: 0.020 },
  { x0: 0.36, y0: 0.72, drift: 1.0, phase: 0.58, sizeX: 0.016 },
  { x0: 0.47, y0: 0.30, drift: 1.0, phase: 0.74, sizeX: 0.019 },
  { x0: 0.56, y0: 0.62, drift: 1.0, phase: 0.13, sizeX: 0.015 },
  { x0: 0.65, y0: 0.42, drift: 1.0, phase: 0.34, sizeX: 0.018 },
  { x0: 0.75, y0: 0.70, drift: 1.0, phase: 0.67, sizeX: 0.016 },
  { x0: 0.84, y0: 0.35, drift: 1.0, phase: 0.86, sizeX: 0.019 },
  { x0: 0.93, y0: 0.58, drift: 1.0, phase: 0.49, sizeX: 0.015 }
];

const PLASMA_COMETS = [
  { x0: 0.08, y0: 0.34, phase: 0.05 },
  { x0: 0.34, y0: 0.66, phase: 0.37 },
  { x0: 0.61, y0: 0.38, phase: 0.69 },
  { x0: 0.85, y0: 0.62, phase: 0.21 }
];

const stateProgress = {
  animStyle: 'wave',
  wrapMode: 'table',
  channelMode: 'email',
  presetKey: 'n1bet',
  baseProjectKey: 'n1bet',
  previewTheme: 'base',
  labelText: 'Mission',
  currentMission: 2,
  maxMissions: 7,
  textColor: '#FF3B24',
  barColor: '#FF230A',
  bottomPadding: 12,
  includeDemoCopy: false,
  frameCount: 84,
  speedName: 'Спокойно',
  previewEmailBg: '#1A1A22',
  cdnUrls: {
    wave: '',
    tip: '',
    plasma: ''
  },
  assets: {
    bar: null
  }
};

let listenersBound = false;
let presetDropdownInstance = null;

function getResolvedProgressTheme() {
  return resolvePresetTheme(
    PROGRESS_PRESETS,
    stateProgress.presetKey,
    stateProgress.baseProjectKey,
    'n1bet'
  );
}

function isProgressPaletteCustom(resolved = getResolvedProgressTheme()) {
  return (
    stateProgress.textColor.toUpperCase() !== resolved.textColor.toUpperCase() ||
    stateProgress.barColor.toUpperCase() !== resolved.barColor.toUpperCase()
  );
}

/* =========================================================================
   1. GIF89a ГЕНЕРАТОРЫ ПРОГРЕСС-БАРА (20 FPS: WAVE, TIP, PLASMA)
   ========================================================================= */

function derivePlasmaBarColors(baseHex) {
  const baseRgb = hexToRgb(baseHex);
  const isWarm = baseRgb[0] >= baseRgb[2] && baseRgb[0] > 140;
  const shadowTarget = isWarm ? [20, 9, 32] : [9, 13, 34];
  const deepRgb = lerpColor(baseRgb, shadowTarget, 0.56);
  const glowTarget = isWarm ? [255, 200, 92] : [130, 238, 255];
  const glowRgb = lerpColor(baseRgb, glowTarget, 0.54);
  const peakRgb = lerpColor(glowRgb, [255, 251, 242], 0.66);
  return { deepRgb, baseRgb, glowRgb, peakRgb };
}

function evalLivingBarEnergy(nx, ny, phase) {
  const stream1 = 0.5 + 0.5 * Math.sin((nx * 2 - phase * 2) * Math.PI * 2 + ny * 1.1);
  const stream2 = 0.5 + 0.5 * Math.sin((nx * 3 - phase * 4) * Math.PI * 2 - ny * 1.4);
  const flow = stream1 * 0.09 + stream2 * 0.06;

  let sparkSum = 0;
  for (let s = 0; s < MICRO_SPARKS.length; s++) {
    const sp = MICRO_SPARKS[s];
    const life = (phase + sp.phase) % 1;
    const env = Math.sin(life * Math.PI);
    if (env < 0.05) continue;
    const sx = (sp.x0 + life * 0.16 * sp.drift) % 1;
    let dx = Math.abs(nx - sx);
    if (dx > 0.5) dx = 1 - dx;
    if (dx > 0.055) continue;
    const dy = ny - sp.y0;
    const g = Math.exp(-(dx * dx) / (sp.sizeX * sp.sizeX) - (dy * dy) / 0.055);
    sparkSum += g * env * env;
  }

  return { flow, spark: Math.min(0.45, sparkSum * 0.34) };
}

function generateProgressWaveGif(unified, frameCount) {
  const W = 320;
  const H = 12;
  const palette = buildGradientPalette([
    { pos: 0.00, rgb: unified.deepRgb },
    { pos: 0.36, rgb: unified.baseRgb },
    { pos: 0.74, rgb: unified.midGlowRgb },
    { pos: 1.00, rgb: unified.softPeakRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, { delayCs: 5, transparent: false });
  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const sweepCenter = -0.28 + phase * 1.56;

    for (let y = 0; y < H; y++) {
      const ny = y / (H - 1);
      const topGlass = y <= 2 ? (2 - y) * 0.045 : 0;
      const bottomShade = y >= H - 2 ? 0.06 : 0;

      for (let x = 0; x < W; x++) {
        const nx = x / (W - 1);
        const slantedX = nx - (ny - 0.5) * 0.04;

        const baseProg = 0.24 + nx * 0.16;
        const living = evalLivingBarEnergy(nx, ny, phase);

        const d = slantedX - sweepCenter;
        const sigmaCore = 0.10;
        const sigmaHalo = 0.23;
        const waveCore = Math.exp(-(d * d) / (2 * sigmaCore * sigmaCore)) * 0.34;
        const waveHalo = Math.exp(-(d * d) / (2 * sigmaHalo * sigmaHalo)) * 0.18;

        const distTip = 1.0 - nx;
        const tipAccent = Math.exp(-(distTip * distTip) / 0.004) * 0.18;

        const intensity = clamp01(
          baseProg + living.flow + living.spark + waveHalo + waveCore + tipAccent + topGlass - bottomShade
        );
        pixels[y * W + x] = 1 + Math.min(254, Math.round(intensity * 254));
      }
    }
    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

function generateProgressTipGif(unified, frameCount) {
  const W = 320;
  const H = 12;
  const palette = buildGradientPalette([
    { pos: 0.00, rgb: unified.deepRgb },
    { pos: 0.36, rgb: unified.baseRgb },
    { pos: 0.72, rgb: unified.midGlowRgb },
    { pos: 1.00, rgb: unified.softPeakRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, { delayCs: 5, transparent: false });
  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;
    const breath = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);

    for (let y = 0; y < H; y++) {
      const ny = y / (H - 1);
      const vy = ny - 0.5;
      const vCore = Math.exp(-(vy * vy) / 0.20);
      const topGlass = y <= 2 ? (2 - y) * 0.04 : 0;

      for (let x = 0; x < W; x++) {
        const nx = x / (W - 1);
        const baseProg = 0.22 + nx * 0.20;
        const living = evalLivingBarEnergy(nx, ny, phase);

        const distTip = 1.0 - nx;
        const tipSigma = 0.010 + breath * 0.022;
        const tipCharge = Math.exp(-(distTip * distTip) / tipSigma)
          * (0.38 + 0.36 * breath)
          * (0.72 + 0.28 * vCore);

        const intensity = clamp01(baseProg + living.flow + living.spark + tipCharge + topGlass);
        pixels[y * W + x] = 1 + Math.min(254, Math.round(intensity * 254));
      }
    }
    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/**
 * Бесшовный Retina-тайл «Энергопоток» (112×12 → 56×6px через repeat-x):
 * - Переплетённые плазменные нити внутри стеклянной 3D-трубки
 * - Диагональный асимметричный каскад энергетических гребней
 * - Ускоряющиеся кометные микроискры со светящимся шлейфом
 * - Вес файла стабильно < 85 КБ даже на 84 кадрах (20 FPS) и 0% растяжения на любом проценте шкалы
 */
function generateProgressPlasmaGif(baseHex, frameCount) {
  const W = 112;
  const H = 12;
  const tau = Math.PI * 2;
  const quantSteps = 96;

  const plasmaColors = derivePlasmaBarColors(baseHex);
  const palette = buildGradientPalette([
    { pos: 0.00, rgb: plasmaColors.deepRgb },
    { pos: 0.34, rgb: plasmaColors.baseRgb },
    { pos: 0.70, rgb: plasmaColors.glowRgb },
    { pos: 1.00, rgb: plasmaColors.peakRgb }
  ]);

  const encoder = new PureGifEncoder(W, H, palette, { delayCs: 5, transparent: false });
  const pixels = new Uint8Array(W * H);

  for (let f = 0; f < frameCount; f++) {
    const phase = f / frameCount;

    for (let y = 0; y < H; y++) {
      const ny = y / (H - 1);
      const vy = (ny - 0.5) * 2.0;
      const cyl = Math.sqrt(Math.max(0, 1 - Math.min(0.92, vy * vy * 0.88)));
      const topRim = y <= 2 ? (2 - y) * 0.055 : 0;
      const botShade = y >= H - 2 ? 0.075 : 0;

      for (let x = 0; x < W; x++) {
        // Периодическая координата [0, 1) гарантирует идеальный стык тайла x=W-1 → x=0 при repeat-x
        const nx = x / W;

        // 1. Две переплетённые плазменные нити в толще стеклянной трубки
        const rib1Y = 0.5 + 0.25 * Math.sin((nx - phase) * tau);
        const rib2Y = 0.5 - 0.21 * Math.sin((nx * 2 - phase * 2) * tau + 0.7);
        const dy1 = (ny - rib1Y) / 0.24;
        const dy2 = (ny - rib2Y) / 0.22;
        const braid = Math.exp(-(dy1 * dy1)) * 0.28 + Math.exp(-(dy2 * dy2)) * 0.20;

        // 2. Наклонный энергетический гребень с плавным асимметричным шлейфом
        const rawSlant = (nx - phase - (ny - 0.5) * 0.26) % 1;
        const slantU = rawSlant < 0 ? rawSlant + 1 : rawSlant;
        const warped = slantU - 0.16 * Math.sin(slantU * tau);
        const crest = Math.pow(0.5 + 0.5 * Math.sin(warped * tau), 2.3) * 0.28;

        // 3. Кометные микроискры (яркое ядро спереди + мягкий хвост позади)
        let cometGlow = 0;
        for (let c = 0; c < PLASMA_COMETS.length; c++) {
          const cm = PLASMA_COMETS[c];
          const life = (phase + cm.phase) % 1;
          const env = Math.sin(life * Math.PI);
          if (env < 0.06) continue;

          const cx = (cm.x0 + life) % 1;
          let dx = nx - cx;
          if (dx > 0.5) dx -= 1;
          if (dx < -0.5) dx += 1;

          if (dx > -0.18 && dx < 0.07) {
            const sigmaX = dx >= 0 ? 0.026 : 0.082;
            const dy = (ny - cm.y0) / 0.21;
            cometGlow += Math.exp(-(dx * dx) / (2 * sigmaX * sigmaX) - 0.5 * dy * dy) * (env * env) * 0.28;
          }
        }

        const baseTube = 0.18 * (0.52 + 0.48 * cyl);
        const intensity = clamp01(
          baseTube + braid + crest + Math.min(0.36, cometGlow) + topRim - botShade
        );

        const q = Math.round(intensity * quantSteps);
        pixels[y * W + x] = 1 + Math.min(254, Math.round((q / quantSteps) * 254));
      }
    }
    encoder.addFrame(pixels);
  }

  return encoder.finish();
}

/* =========================================================================
   2. СОХРАНЕНИЕ И САНИТИЗАЦИЯ СОСТОЯНИЯ (БЕЗОПАСНО ДЛЯ IFRAME GOOGLE SITES)
   ========================================================================= */

function normalizeSubtypeKey(rawStyle) {
  if (rawStyle === 'festive' || rawStyle === 'stripes') return 'plasma';
  return sanitizeEnum(rawStyle, VALID_ANIM_STYLES, 'wave');
}

function saveProgressState() {
  writeSectionState('progress', {
    animStyle: stateProgress.animStyle,
    wrapMode: stateProgress.wrapMode,
    channelMode: stateProgress.channelMode,
    presetKey: stateProgress.presetKey,
    baseProjectKey: stateProgress.baseProjectKey,
    previewTheme: stateProgress.previewTheme,
    labelText: stateProgress.labelText,
    currentMission: stateProgress.currentMission,
    maxMissions: stateProgress.maxMissions,
    textColor: stateProgress.textColor,
    barColor: stateProgress.barColor,
    bottomPadding: stateProgress.bottomPadding,
    includeDemoCopy: stateProgress.includeDemoCopy,
    frameCount: stateProgress.frameCount,
    speedName: stateProgress.speedName,
    previewEmailBg: stateProgress.previewEmailBg,
    cdnUrls: {
      wave: stateProgress.cdnUrls.wave,
      tip: stateProgress.cdnUrls.tip,
      plasma: stateProgress.cdnUrls.plasma
    }
  });
}

function loadProgressState() {
  const saved = readSectionState('progress', null);
  if (saved && typeof saved === 'object') {
    stateProgress.animStyle = normalizeSubtypeKey(saved.animStyle);
    stateProgress.wrapMode = sanitizeEnum(saved.wrapMode, VALID_WRAPS, 'table');
    stateProgress.channelMode = sanitizeEnum(saved.channelMode, VALID_CHANNELS, 'email');
    stateProgress.previewTheme = sanitizeEnum(saved.previewTheme, VALID_PREVIEW_THEMES, 'base');
    stateProgress.labelText = sanitizeStr(saved.labelText, 32, 'Mission');
    stateProgress.maxMissions = sanitizeInt(saved.maxMissions, 1, 30, 7);
    stateProgress.currentMission = sanitizeInt(saved.currentMission, 0, stateProgress.maxMissions, 2);
    stateProgress.bottomPadding = sanitizeInt(saved.bottomPadding, 0, 36, 12);
    stateProgress.includeDemoCopy = Boolean(saved.includeDemoCopy);
    stateProgress.frameCount = sanitizeEnum(parseInt(saved.frameCount, 10), VALID_FRAMES, 84);
    stateProgress.speedName = sanitizeStr(saved.speedName, 24, 'Спокойно');

    const rawBar = sanitizeHex(saved.barColor, '#FF230A');
    const rawText = sanitizeHex(saved.textColor, '#FF3B24');
    const rawEmailBg = sanitizeHex(saved.previewEmailBg, '#1A1A22');

    // Мягкая миграция: старый ключ 'n1' в прежней версии означал N1Bet (#FF3324)
    const migratedSavedPresetKey = (saved.presetKey === 'n1' && !saved.baseProjectKey && rawBar === '#FF3324')
      ? 'n1bet'
      : saved.presetKey;

    const wasRemovedLegacyPreset =
      (migratedSavedPresetKey && !ALL_PRESET_KEYS.includes(migratedSavedPresetKey)) ||
      (!migratedSavedPresetKey && REMOVED_LEGACY_BAR_HEXES.has(rawBar));

    if (wasRemovedLegacyPreset) {
      const def = PROGRESS_PRESETS.n1bet;
      stateProgress.presetKey = 'n1bet';
      stateProgress.baseProjectKey = 'n1bet';
      stateProgress.textColor = def.textColor;
      stateProgress.barColor = def.barColor;
      stateProgress.previewEmailBg = def.previewEmailBg;
    } else if (!migratedSavedPresetKey) {
      let inferredProject = 'n1bet';
      if (rawBar === '#FCB853') {
        inferredProject = 'spirit';
      } else if (rawBar === '#FF3324') {
        inferredProject = 'n1bet';
      } else {
        inferredProject = inferProjectKeyByBg(PROGRESS_PRESETS, '', rawEmailBg, 'n1bet');
      }

      stateProgress.presetKey = inferredProject;
      stateProgress.baseProjectKey = inferredProject;
      const resolved = getResolvedProgressTheme();

      if (inferredProject === 'n1bet' && rawBar === '#FF3324' && rawText === '#FF3324') {
        stateProgress.textColor = resolved.textColor;
        stateProgress.barColor = resolved.barColor;
      } else {
        stateProgress.textColor = rawText;
        stateProgress.barColor = rawBar;
      }
      stateProgress.previewEmailBg = rawEmailBg;
    } else {
      const validBase = PROJECT_PRESET_KEYS.includes(saved.baseProjectKey)
        ? saved.baseProjectKey
        : (PROJECT_PRESET_KEYS.includes(migratedSavedPresetKey) ? migratedSavedPresetKey : 'n1bet');

      stateProgress.baseProjectKey = validBase;
      stateProgress.presetKey = migratedSavedPresetKey;
      const resolved = getResolvedProgressTheme();
      stateProgress.textColor = sanitizeHex(saved.textColor, resolved.textColor);
      stateProgress.barColor = sanitizeHex(saved.barColor, resolved.barColor);
      stateProgress.previewEmailBg = rawEmailBg;
    }

    if (saved.cdnUrls && typeof saved.cdnUrls === 'object') {
      stateProgress.cdnUrls.wave = sanitizeUrl(saved.cdnUrls.wave);
      stateProgress.cdnUrls.tip = sanitizeUrl(saved.cdnUrls.tip);
      stateProgress.cdnUrls.plasma = sanitizeUrl(saved.cdnUrls.plasma);
    }
  }

  const activePreset = PROGRESS_PRESETS[stateProgress.presetKey] || PROGRESS_PRESETS.n1bet;
  seedDefaultCdnUrls(stateProgress.cdnUrls, activePreset);
}

/* =========================================================================
   3. ПАЛИТРА БЛОКА (BASE + DARK MODE) И СБОРКА ТАБЛИЧНОГО EMAIL HTML
   ========================================================================= */

function computeMissionPercentage() {
  const maxM = Math.max(1, parseInt(stateProgress.maxMissions, 10) || 7);
  const curM = Math.min(maxM, Math.max(0, parseInt(stateProgress.currentMission, 10) || 0));
  const pct = Math.round((curM / maxM) * 100);
  return { curM, maxM, pct };
}

function computeProgressColorTokens() {
  const resolved = getResolvedProgressTheme();
  const textHex = stateProgress.textColor.toUpperCase();
  const barHex = stateProgress.barColor.toUpperCase();
  const lockSurface = Boolean(resolved.lockDarkSurface);

  const basePalette = {
    textHex,
    barHex,
    promoTextHex: barHex,
    trackHex: (resolved.trackColor || '#282A36').toUpperCase(),
    subtitleHex: (resolved.subtitleColor || '#B0B1BA').toUpperCase(),
    mainHex: '#FFFFFF',
    emailBg: (resolved.previewEmailBg || '#1A1A22').toUpperCase()
  };

  let nativeDark = null;
  if (resolved.nativeDarkOverride) {
    const nd = resolved.nativeDarkOverride;
    nativeDark = {
      trackHex: (nd.trackColor || basePalette.trackHex).toUpperCase(),
      subtitleHex: (nd.subtitleColor || basePalette.subtitleHex).toUpperCase(),
      mainHex: (nd.mainTextColor || '#FFFFFF').toUpperCase()
    };
  }

  const dt = resolved.darkTheme || {};
  const isLightInv = Boolean(dt.isLightInverted) && !lockSurface;
  const previewDarkPalette = {
    isLightInverted: isLightInv,
    textHex: isLightInv ? adaptAccentForLightBg(textHex) : textHex,
    barHex,
    promoTextHex: isLightInv ? adaptAccentForLightBg(barHex) : barHex,
    trackHex: (dt.trackColor || basePalette.trackHex).toUpperCase(),
    subtitleHex: (dt.subtitleColor || basePalette.subtitleHex).toUpperCase(),
    mainHex: (dt.mainTextColor || '#1C1D24').toUpperCase(),
    emailBg: (dt.emailBg || basePalette.emailBg).toUpperCase()
  };

  return {
    resolved,
    lockSurface,
    base: basePalette,
    nativeDark,
    previewDark: previewDarkPalette
  };
}

function buildProgressNativeDarkStyle(nativeDark, includeDemoCopyRules = false) {
  if (!nativeDark) return '';
  const demoRules = includeDemoCopyRules
    ? `\n    .gh-pb-copy { color: ${nativeDark.subtitleHex} !important; }\n    .gh-pb-main { color: ${nativeDark.mainHex} !important; }`
    : '';

  return `<style>
  @media (prefers-color-scheme: dark) {
    .gh-pb-track { background-color: ${nativeDark.trackHex} !important; }${demoRules}
  }
</style>`;
}

function buildProgressEmailHtml(forPreview = false) {
  const { curM, maxM, pct } = computeMissionPercentage();
  const rawLabel = stateProgress.labelText.trim() || 'Mission';
  const safeLabel = escapeHtmlText(rawLabel);

  const tokens = computeProgressColorTokens();
  const usePreviewDark = forPreview && stateProgress.previewTheme === 'dark';
  const activePalette = usePreviewDark ? tokens.previewDark : tokens.base;
  const lockSurface = forPreview ? false : tokens.lockSurface;
  const isInboxExport = !forPreview && stateProgress.channelMode === 'inbox';
  const hasNativeDark = !forPreview && !isInboxExport && Boolean(tokens.nativeDark);

  const {
    textHex,
    barHex,
    promoTextHex,
    trackHex,
    subtitleHex,
    mainHex
  } = activePalette;

  const trackBgCss = surfaceBgStyle(trackHex, lockSurface);
  const trackClsAttr = hasNativeDark ? ' class="gh-pb-track"' : '';
  const copyClsAttr = hasNativeDark ? ' class="gh-pb-copy"' : '';
  const mainClsAttr = hasNativeDark ? ' class="gh-pb-main"' : '';

  const bottomPad = Math.max(0, parseInt(stateProgress.bottomPadding, 10) || 0);
  const animStyle = stateProgress.animStyle;
  const isTiledPlasma = animStyle === 'plasma';

  const effectiveWrap = (forPreview || isInboxExport) ? 'table' : stateProgress.wrapMode;

  const barGifUrl = forPreview
    ? (stateProgress.assets.bar ? stateProgress.assets.bar.dataUrl : '')
    : ((stateProgress.cdnUrls[animStyle] || '').trim() || 'URL_GIF_PROGRESS_BAR');

  let cells = '';

  if (isTiledPlasma) {
    if (pct <= 0) {
      cells = `          <td width="100%" height="6" style="width: 100%; height: 6px; line-height: 6px; font-size: 1px;">&nbsp;</td>`;
    } else if (pct >= 100) {
      cells = `          <td width="100%" height="6" bgcolor="${barHex}" background="${barGifUrl}" style="width: 100%; height: 6px; line-height: 6px; font-size: 1px; background-color: ${barHex}; background-image: url('${barGifUrl}'); background-repeat: repeat-x; background-size: 56px 6px; background-position: left center; border-radius: 4px;">&nbsp;</td>`;
    } else {
      cells = `          <td width="${pct}%" height="6" bgcolor="${barHex}" background="${barGifUrl}" style="width: ${pct}%; height: 6px; line-height: 6px; font-size: 1px; background-color: ${barHex}; background-image: url('${barGifUrl}'); background-repeat: repeat-x; background-size: 56px 6px; background-position: left center; border-radius: 4px;">&nbsp;</td>
          <td width="${100 - pct}%" height="6" style="width: ${100 - pct}%; height: 6px; line-height: 6px; font-size: 1px;">&nbsp;</td>`;
    }
  } else {
    if (pct <= 0) {
      cells = `          <td width="100%" height="6" style="width: 100%; height: 6px; font-size: 0; line-height: 0;">&nbsp;</td>`;
    } else if (pct >= 100) {
      cells = `          <td width="100%" height="6" bgcolor="${barHex}" style="width: 100%; height: 6px; font-size: 0; line-height: 0; background-color: ${barHex}; border-radius: 4px; overflow: hidden;">
            <img src="${barGifUrl}" width="100%" height="6" alt="" style="display: block; width: 100%; max-width: 100%; height: 6px; border: 0; border-radius: 4px;" />
          </td>`;
    } else {
      cells = `          <td width="${pct}%" height="6" bgcolor="${barHex}" style="width: ${pct}%; height: 6px; font-size: 0; line-height: 0; background-color: ${barHex}; border-radius: 4px; overflow: hidden;">
            <img src="${barGifUrl}" width="100%" height="6" alt="" style="display: block; width: 100%; max-width: 100%; height: 6px; border: 0; border-radius: 4px;" />
          </td>
          <td width="${100 - pct}%" height="6" style="width: ${100 - pct}%; height: 6px; font-size: 0; line-height: 0;">&nbsp;</td>`;
    }
  }

  const barMarkup = `      <table${trackClsAttr} role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${trackHex}" style="width: 100%; border-collapse: separate !important; border-spacing: 0; ${trackBgCss} border-radius: 4px; overflow: hidden;">
        <tr>
${cells}
        </tr>
      </table>`;

  const demoCopyBlock = (!forPreview && stateProgress.includeDemoCopy)
    ? `\n  <tr>
    <td${copyClsAttr} align="left" style="padding: 0; font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; color: ${subtitleHex}; font-size: 13px; line-height: 1.55;">
      <div style="margin: 0 0 8px 0;">${safeLabel} ${curM} is calling, and another <span${mainClsAttr} style="color: ${mainHex}; font-weight: 700;">Diamond Spin</span> is up for grabs!</div>
      <div style="margin: 0;">Make <span${mainClsAttr} style="color: ${mainHex}; font-weight: 700;">5+ deposits of 80 &euro;/$ or more</span>, activate code <span style="color: ${promoTextHex}; font-weight: 700;">DIAMONDWEEK</span>, and unlock your next shot at prizes worth up to <span${mainClsAttr} style="color: ${mainHex}; font-weight: 700;">200,000 &euro;/$</span>!</div>
    </td>
  </tr>`
    : '';

  const innerPadBottom = (effectiveWrap === 'table' || (!forPreview && stateProgress.includeDemoCopy))
    ? `${bottomPad}px`
    : '0';

  const coreProgressTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
  <tr>
    <td align="left" style="padding: 0 0 ${innerPadBottom} 0;">
      <div style="font-family: 'Roboto', 'Segoe UI', Arial, sans-serif; font-size: 11px; line-height: 1.3; font-weight: 700; color: ${textHex}; text-transform: uppercase; letter-spacing: 0.6px; margin: 0 0 5px 0;">
        ${safeLabel} ${curM} / ${maxM}
      </div>
${barMarkup}
    </td>
  </tr>${demoCopyBlock}
</table>`;

 if (forPreview) return coreProgressTable;
  if (isInboxExport) return formatHtmlForInbox(coreProgressTable);

  const animTitleMap = {
    wave: 'БЕГУЩИЙ ИМПУЛЬС',
    tip: 'СВЕЧЕНИЕ ОСТРИЯ',
    plasma: 'ЭНЕРГОПОТОК'
  };
  const commentTitle = animTitleMap[animStyle] || 'ПРОГРЕСС-БАР';
  const nativeDarkStyleBlock = buildProgressNativeDarkStyle(tokens.nativeDark, stateProgress.includeDemoCopy);
  const innerPayload = nativeDarkStyleBlock
    ? `${nativeDarkStyleBlock}\n${coreProgressTable}`
    : coreProgressTable;

  if (effectiveWrap === 'trtd') {
    return `<!-- ПРОГРЕСС-БАР: ${commentTitle} (С <tr><td>) -->
<tr>
  <td align="left" style="padding: 0 5% ${bottomPad}px 5%;">
${indentBlock(innerPayload, 4)}
  </td>
</tr>`;
  }

  return `<!-- ПРОГРЕСС-БАР: ${commentTitle} (БЕЗ <tr><td>) -->
${innerPayload}`;
}

/* =========================================================================
   4. РЕНДЕР ПРЕВЬЮ, КАРТОЧЕК GIF (>100 КБ КОНТРОЛЬ) И HTML-КОДА
   ========================================================================= */

function resolveProgressTitle(styleKey) {
  return PROGRESS_TITLES[styleKey]
    || (SUBTYPE_TITLES && SUBTYPE_TITLES.progress && SUBTYPE_TITLES.progress[styleKey])
    || 'Бегущий импульс';
}

function syncAutoPaletteBarPreview() {
  const palBar = document.getElementById('pbAutoPaletteBar');
  if (!palBar) return;

  if (stateProgress.animStyle === 'plasma') {
    const p = derivePlasmaBarColors(stateProgress.barColor);
    palBar.style.background = `linear-gradient(90deg, ${rgbToCss(p.deepRgb)} 0%, ${rgbToCss(p.baseRgb)} 36%, ${rgbToCss(p.glowRgb)} 72%, ${rgbToCss(p.peakRgb)} 100%)`;
  } else {
    const unified = deriveUnifiedBarColors(stateProgress.barColor);
    palBar.style.background = `linear-gradient(90deg, ${rgbToCss(unified.deepRgb)} 0%, ${rgbToCss(unified.baseRgb)} 42%, ${rgbToCss(unified.midGlowRgb)} 76%, ${rgbToCss(unified.softPeakRgb)} 100%)`;
  }
}

function rebuildProgressGifAndRender() {
  setRenderStatus('Генерация...');
  try {
    clearManagedBlobs('progress');
    const frames = stateProgress.frameCount || 84;

    syncAutoPaletteBarPreview();

    if (stateProgress.animStyle === 'wave') {
      const unified = deriveUnifiedBarColors(stateProgress.barColor);
      const bytes = generateProgressWaveGif(unified, frames);
      stateProgress.assets.bar = createManagedGifAsset(
        bytes,
        'progress-wave-320x12.gif',
        '320×12 → 6px',
        'progress'
      );
    } else if (stateProgress.animStyle === 'tip') {
      const unified = deriveUnifiedBarColors(stateProgress.barColor);
      const bytes = generateProgressTipGif(unified, frames);
      stateProgress.assets.bar = createManagedGifAsset(
        bytes,
        'progress-tip-320x12.gif',
        '320×12 → 6px',
        'progress'
      );
    } else {
      const bytes = generateProgressPlasmaGif(stateProgress.barColor, frames);
      stateProgress.assets.bar = createManagedGifAsset(
        bytes,
        'progress-plasma-112x12.gif',
        '112×12 → 56×6',
        'progress'
      );
    }

    updateProgressUiViews(true);
    saveProgressState();
  } catch (err) {
    console.error('Ошибка генерации GIF прогресс-бара:', err);
  } finally {
    setRenderStatus('Готово');
  }
}

const debouncedRebuildProgressGif = debounce(() => {
  rebuildProgressGifAndRender();
}, 300);

function renderProgressAssetCards() {
  const barAsset = stateProgress.assets.bar;
  const animStyle = stateProgress.animStyle;
  const area = document.getElementById('pbDownloadArea');
  const desc = document.getElementById('pbAssetDesc');
  if (!area || !barAsset) return;

  updateAssetSummary(desc, [barAsset]);
  const barBorderCls = barAsset.isOverLimit ? 'border-[#F59E0B]/40' : 'border-[#1B1D26]';
  const cdnKey = VALID_ANIM_STYLES.includes(animStyle) ? animStyle : 'wave';

  const thumbInnerHtml = animStyle === 'plasma'
    ? `<div class="w-full h-2 rounded-full" style="background-image: url('${barAsset.dataUrl}'); background-repeat: repeat-x; background-size: 48px 8px;"></div>`
    : `<img src="${barAsset.dataUrl}" alt="${escapeHtmlText(barAsset.filename)}" class="w-full h-2 rounded-full object-fill" />`;

  area.innerHTML = `
    <div class="bg-[#090A0D] border ${barBorderCls} rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
      <div class="flex items-center gap-3 sm:w-60 shrink-0">
        <div class="w-16 h-10 rounded-lg checkerboard border border-[#242735] flex items-center justify-center px-2 shrink-0">
          ${thumbInnerHtml}
        </div>
        <div class="min-w-0">
          <div class="text-xs font-medium text-white mono truncate">${escapeHtmlText(barAsset.filename)}</div>
          <div class="text-[11px] text-[#6C7082] mono mt-0.5">${escapeHtmlText(barAsset.dims)} • ${formatAssetSizeHtml(barAsset)}</div>
        </div>
      </div>
      <div class="flex-1 min-w-0">
        <input type="text" data-pb-cdn="${cdnKey}" value="${escapeHtmlText(stateProgress.cdnUrls[cdnKey] || '')}" placeholder="CDN URL шкалы из Customer.io (https://...gif)" class="pb-cdn-input mono w-full h-8 px-3 text-xs rounded-lg bg-[#101116] border border-[#1F212B] text-white placeholder-[#555869] focus:outline-none focus:border-[#3B82F6]" />
      </div>
      <a href="${barAsset.blobUrl}" download="${escapeHtmlText(barAsset.filename)}" class="inline-flex items-center justify-center px-3.5 h-8 rounded-lg bg-[#F4F4F6] hover:bg-white text-[#09090B] font-semibold text-xs transition shrink-0">
        Скачать .gif
      </a>
    </div>`;

  area.querySelectorAll('.pb-cdn-input').forEach(inp => {
    inp.addEventListener('input', (e) => {
      const k = e.target.getAttribute('data-pb-cdn');
      if (k && k in stateProgress.cdnUrls) {
        stateProgress.cdnUrls[k] = sanitizeUrl(e.target.value);
        updateProgressCodeOutput();
        saveProgressState();
      }
    });
  });
}

function updateProgressCodeOutput() {
  const isInbox = stateProgress.channelMode === 'inbox';
  const code = buildProgressEmailHtml(false);
  const codeEl = document.getElementById('pbHtmlCodeOutput');
  if (codeEl) {
    codeEl.textContent = code;
    syncCodePreWrapping(codeEl, isInbox);
  }
  const wrapGroupEl = document.getElementById('pbWrapGroup');
  if (wrapGroupEl) {
    wrapGroupEl.classList.toggle('hidden', isInbox);
    wrapGroupEl.classList.toggle('inline-grid', !isInbox);
  }
  syncCopyUrlWarning(code, document.getElementById('pbUrlWarning'));
}

function updateProgressUiViews(rebuildAssetCard = false) {
  const { curM, maxM, pct } = computeMissionPercentage();
  const tokens = computeProgressColorTokens();
  const isDarkPreview = stateProgress.previewTheme === 'dark';
  const isLightInv = isDarkPreview && tokens.previewDark.isLightInverted;
  const activePalette = isDarkPreview ? tokens.previewDark : tokens.base;
  const effectiveOuterBg = isDarkPreview
    ? tokens.previewDark.emailBg
    : stateProgress.previewEmailBg;

  const titleEl = document.getElementById('progressPageTitle');
  if (titleEl) {
    titleEl.textContent = resolveProgressTitle(stateProgress.animStyle);
  }

  const badge = document.getElementById('pbPercentBadge');
  if (badge) {
    badge.textContent = `${curM}/${maxM} · ${pct}%`;
  }

  const heightBadge = document.getElementById('pbAutoHeightInfo');
  if (heightBadge) {
    heightBadge.textContent = '6px';
  }

  const legacySubPanel = document.getElementById('festiveSubPanel');
  if (legacySubPanel) {
    legacySubPanel.classList.add('hidden');
  }

  const outerBg = document.getElementById('pbEmailOuterBg');
  if (outerBg) {
    outerBg.style.backgroundColor = effectiveOuterBg;
    syncPreviewOuterDemoText(outerBg, 'pbPreviewSlot', isLightInv);
  }
  highlightBgGroup('.pb-testbg-btn', 'data-pb-testbg', effectiveOuterBg);

  const contextCopyTd = document.querySelector('#pbContextCopyRow td');
  if (contextCopyTd) {
    contextCopyTd.style.color = activePalette.subtitleHex;
  }

  const demoTitle = document.getElementById('pbDemoMissionTitle');
  if (demoTitle) {
    const lbl = stateProgress.labelText.trim() || 'Mission';
    demoTitle.textContent = `${lbl} ${curM}`;
  }

  const demoPromo = document.getElementById('pbDemoPromoHighlight');
  if (demoPromo) {
    demoPromo.style.color = isLightInv
      ? tokens.previewDark.promoTextHex
      : stateProgress.barColor;
  }

  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }

  syncAutoPaletteBarPreview();

  const slot = document.getElementById('pbPreviewSlot');
  if (slot && stateProgress.assets.bar) {
    slot.innerHTML = buildProgressEmailHtml(true);
  }

  if (rebuildAssetCard && stateProgress.assets.bar) {
    renderProgressAssetCards();
  }

  updateProgressCodeOutput();
  saveProgressState();
}

/* =========================================================================
   5. СИНХРОНИЗАЦИЯ САЙДБАРА, ВЫПАДАЮЩЕГО МЕНЮ ПРЕСЕТОВ И СОБЫТИЙ
   ========================================================================= */

function syncSidebarAndLegacyPanelDom() {
  const thirdNavBtn = document.querySelector(
    '.sidebar-item[data-nav-module="progress"][data-nav-sub="festive"], .sidebar-item[data-nav-module="progress"][data-nav-sub="plasma"]'
  );
  if (thirdNavBtn) {
    thirdNavBtn.setAttribute('data-nav-sub', 'plasma');
    const svgEl = thirdNavBtn.querySelector('svg');
    if (svgEl) {
      svgEl.setAttribute('stroke-linecap', 'round');
      svgEl.setAttribute('stroke-linejoin', 'round');
      svgEl.innerHTML = '<path d="M3 9.5c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 2.2-1.2 3-1.5"></path><path d="M3 14.5c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 2.2-1.2 3-1.5"></path>';
    }
    const labelSpan = thirdNavBtn.querySelector('span');
    if (labelSpan) {
      labelSpan.textContent = resolveProgressTitle('plasma');
    }
  }

  const legacySubPanel = document.getElementById('festiveSubPanel');
  if (legacySubPanel) {
    legacySubPanel.classList.add('hidden');
  }
}

function applyProgressPresetSelection(selectedKey) {
  if (!PROGRESS_PRESETS[selectedKey]) return;
  debouncedRebuildProgressGif.cancel();

  stateProgress.presetKey = selectedKey;
  if (PROJECT_PRESET_KEYS.includes(selectedKey)) {
    stateProgress.baseProjectKey = selectedKey;
  }

  const resolved = getResolvedProgressTheme();
  stateProgress.textColor = resolved.textColor;
  stateProgress.barColor = resolved.barColor;
  stateProgress.previewEmailBg = resolved.previewEmailBg;

  applyPresetCdnUrls(stateProgress.cdnUrls, resolved.cdnUrls, PROGRESS_PRESETS);

  syncProgressControlsFromState();
  rebuildProgressGifAndRender();
}

function initProgressPresetDropdown() {
  if (presetDropdownInstance) return;
  presetDropdownInstance = mountPresetDropdown({
    containerId: 'pbPresetMount',
    presetsMap: PROGRESS_PRESETS,
    getState: () => {
      const resolved = getResolvedProgressTheme();
      const surfaceHex = stateProgress.previewTheme === 'dark'
        ? (resolved.darkTheme.cardBgColor || resolved.cardBgColor)
        : resolved.cardBgColor;
      return {
        presetKey: stateProgress.presetKey,
        baseProjectKey: stateProgress.baseProjectKey,
        isCustom: isProgressPaletteCustom(resolved),
        accentHex: stateProgress.barColor,
        surfaceHex
      };
    },
    onSelect: (chosenKey) => {
      applyProgressPresetSelection(chosenKey);
    }
  });
}

function syncProgressControlsFromState() {
  const resolved = getResolvedProgressTheme();

  const lblInp = document.getElementById('pbLabelInput');
  if (lblInp) lblInp.value = stateProgress.labelText;

  const pbMaxRange = document.getElementById('pbMaxRange');
  const pbMaxNum = document.getElementById('pbMaxNum');
  const pbCurRange = document.getElementById('pbCurrentRange');
  const pbCurNum = document.getElementById('pbCurrentNum');

  if (pbMaxRange) pbMaxRange.value = stateProgress.maxMissions;
  if (pbMaxNum) pbMaxNum.value = stateProgress.maxMissions;
  if (pbCurRange) {
    pbCurRange.max = stateProgress.maxMissions;
    pbCurRange.value = stateProgress.currentMission;
  }
  if (pbCurNum) {
    pbCurNum.max = stateProgress.maxMissions;
    pbCurNum.value = stateProgress.currentMission;
  }

  const textPicker = document.getElementById('pbTextPicker');
  const textHex = document.getElementById('pbTextHex');
  if (textPicker) textPicker.value = stateProgress.textColor;
  if (textHex) textHex.value = stateProgress.textColor;

  const barPicker = document.getElementById('pbBarPicker');
  const barHex = document.getElementById('pbBarHex');
  if (barPicker) barPicker.value = stateProgress.barColor;
  if (barHex) barHex.value = stateProgress.barColor;

  const padRange = document.getElementById('pbBottomPadRange');
  const padLabel = document.getElementById('pbBottomPadLabel');
  if (padRange) padRange.value = stateProgress.bottomPadding;
  if (padLabel) padLabel.textContent = `${stateProgress.bottomPadding}px`;

  const demoChk = document.getElementById('pbIncludeDemoCopyChk');
  if (demoChk) demoChk.checked = Boolean(stateProgress.includeDemoCopy);

  const effectiveOuterBg = stateProgress.previewTheme === 'dark'
    ? (resolved.darkTheme.emailBg || stateProgress.previewEmailBg)
    : stateProgress.previewEmailBg;
  const testBgCustom = document.getElementById('pbTestBgCustom');
  if (testBgCustom) testBgCustom.value = effectiveOuterBg;

  const durLabel = document.getElementById('pbDurationLabel');
  if (durLabel) {
    durLabel.textContent = `${(stateProgress.frameCount * 0.05).toFixed(1)}с`;
  }

  syncSegmentedGroup('.pb-dur-btn', 'data-pb-frames', stateProgress.frameCount, 'pb-dur-btn rounded-[6px] text-[11.5px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-wrap-btn', 'data-pb-wrap', stateProgress.wrapMode, 'pb-wrap-btn px-3 py-1.5 rounded-[6px] text-xs font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-channel-btn', 'data-pb-channel', stateProgress.channelMode, 'pb-channel-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');
  syncSegmentedGroup('.pb-prevtheme-btn', 'data-pb-prevtheme', stateProgress.previewTheme, 'pb-prevtheme-btn px-2.5 py-1 rounded-[5px] text-[11px] font-medium transition cursor-pointer');

  highlightBgGroup('.pb-testbg-btn', 'data-pb-testbg', effectiveOuterBg);
  if (presetDropdownInstance) {
    presetDropdownInstance.update();
  }
}

function bindProgressEvents() {
  if (listenersBound) return;
  listenersBound = true;

  bindColorPair('pbTextPicker', 'pbTextHex', stateProgress, 'textColor', () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateProgressUiViews(false);
  });

  bindColorPair('pbBarPicker', 'pbBarHex', stateProgress, 'barColor', () => {
    if (presetDropdownInstance) presetDropdownInstance.update();
    updateProgressUiViews(false);
    debouncedRebuildProgressGif();
  });

  const lblInp = document.getElementById('pbLabelInput');
  if (lblInp) {
    lblInp.addEventListener('input', (e) => {
      stateProgress.labelText = sanitizeStr(e.target.value, 32, '');
      updateProgressUiViews(false);
    });
  }

  const pbCurRange = document.getElementById('pbCurrentRange');
  const pbCurNum = document.getElementById('pbCurrentNum');
  const pbMaxRange = document.getElementById('pbMaxRange');
  const pbMaxNum = document.getElementById('pbMaxNum');

  const syncMissionBounds = (newCur, newMax) => {
    const clampedMax = sanitizeInt(newMax, 1, 30, 7);
    const clampedCur = sanitizeInt(newCur, 0, clampedMax, 0);
    stateProgress.maxMissions = clampedMax;
    stateProgress.currentMission = clampedCur;

    if (pbMaxRange) pbMaxRange.value = clampedMax;
    if (pbMaxNum) pbMaxNum.value = clampedMax;
    if (pbCurRange) {
      pbCurRange.max = clampedMax;
      pbCurRange.value = clampedCur;
    }
    if (pbCurNum) {
      pbCurNum.max = clampedMax;
      pbCurNum.value = clampedCur;
    }

    updateProgressUiViews(false);
  };

  if (pbCurRange) {
    pbCurRange.addEventListener('input', (e) => {
      syncMissionBounds(parseInt(e.target.value, 10), stateProgress.maxMissions);
    });
  }
  if (pbCurNum) {
    pbCurNum.addEventListener('input', (e) => {
      syncMissionBounds(parseInt(e.target.value, 10), stateProgress.maxMissions);
    });
  }
  if (pbMaxRange) {
    pbMaxRange.addEventListener('input', (e) => {
      syncMissionBounds(stateProgress.currentMission, parseInt(e.target.value, 10));
    });
  }
  if (pbMaxNum) {
    pbMaxNum.addEventListener('input', (e) => {
      syncMissionBounds(stateProgress.currentMission, parseInt(e.target.value, 10));
    });
  }

  const padRange = document.getElementById('pbBottomPadRange');
  if (padRange) {
    padRange.addEventListener('input', (e) => {
      stateProgress.bottomPadding = sanitizeInt(e.target.value, 0, 36, 0);
      const padLabel = document.getElementById('pbBottomPadLabel');
      if (padLabel) padLabel.textContent = `${stateProgress.bottomPadding}px`;
      updateProgressUiViews(false);
    });
  }

  const demoChk = document.getElementById('pbIncludeDemoCopyChk');
  if (demoChk) {
    demoChk.addEventListener('change', (e) => {
      stateProgress.includeDemoCopy = Boolean(e.target.checked);
      updateProgressCodeOutput();
      saveProgressState();
    });
  }

  document.querySelectorAll('.pb-dur-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      debouncedRebuildProgressGif.cancel();
      stateProgress.frameCount = sanitizeEnum(
        parseInt(btn.getAttribute('data-pb-frames'), 10),
        VALID_FRAMES,
        84
      );
      stateProgress.speedName = sanitizeStr(btn.getAttribute('data-pb-speed'), 24, 'Спокойно');
      syncProgressControlsFromState();
      rebuildProgressGifAndRender();
    });
  });

  document.querySelectorAll('.pb-prevtheme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.previewTheme = sanitizeEnum(
        btn.getAttribute('data-pb-prevtheme'),
        VALID_PREVIEW_THEMES,
        'base'
      );
      syncProgressControlsFromState();
      updateProgressUiViews(false);
    });
  });

  document.querySelectorAll('.pb-testbg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.previewTheme = 'base';
      stateProgress.previewEmailBg = sanitizeHex(btn.getAttribute('data-pb-testbg'), '#1A1A22');
      syncProgressControlsFromState();
      updateProgressUiViews(false);
    });
  });

  const testBgCustom = document.getElementById('pbTestBgCustom');
  if (testBgCustom) {
    testBgCustom.addEventListener('input', (e) => {
      stateProgress.previewTheme = 'base';
      stateProgress.previewEmailBg = sanitizeHex(e.target.value, '#1A1A22');
      syncProgressControlsFromState();
      updateProgressUiViews(false);
    });
  }

document.querySelectorAll('.pb-wrap-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.wrapMode = sanitizeEnum(btn.getAttribute('data-pb-wrap'), VALID_WRAPS, 'table');
      syncProgressControlsFromState();
      updateProgressCodeOutput();
      saveProgressState();
    });
  });

  document.querySelectorAll('.pb-channel-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      stateProgress.channelMode = sanitizeEnum(btn.getAttribute('data-pb-channel'), VALID_CHANNELS, 'email');
      syncProgressControlsFromState();
      updateProgressCodeOutput();
      saveProgressState();
    });
  });

  const copyBtn = document.getElementById('pbCopyHtmlBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyTextToClipboard(
        buildProgressEmailHtml(false),
        document.getElementById('pbCopyBtnText')
      );
    });
  }
}

/* =========================================================================
   6. ПУБЛИЧНЫЙ КОНТРАКТ МОДУЛЯ ВКЛАДКИ (progressTab)
   ========================================================================= */

export const progressTab = {
  id: 'progress',
  workspaceId: 'workspaceProgress',

  getActiveSubtype() {
    return stateProgress.animStyle;
  },

  init() {
    syncSidebarAndLegacyPanelDom();
    loadProgressState();
    initProgressPresetDropdown();
    syncProgressControlsFromState();
    bindProgressEvents();
    rebuildProgressGifAndRender();
  },

  activate(sub) {
    debouncedRebuildProgressGif.cancel();
    const nextSub = normalizeSubtypeKey(sub);
    const changed = stateProgress.animStyle !== nextSub || !stateProgress.assets.bar;

    stateProgress.animStyle = nextSub;
    syncProgressControlsFromState();

    if (changed) {
      rebuildProgressGifAndRender();
    } else {
      updateProgressUiViews(true);
    }
    saveProgressState();
  }
};
