/**
 * presets.js — Проектные цветовые пресеты (17 брендов + Festive), палитры Dark Mode,
 * вторичные HEX-токены карточек (без сырых rgba для синхронной адаптации в Gmail Dark Mode),
 * постоянные CDN-ссылки Customer.io и контроллер выпадающего меню пресетов.
 *
 * Чтобы не вставлять ссылки вручную каждый раз, пропишите постоянные URL
 * из медиатеки Customer.io в объекте `PRESET_CDN_URLS` нужного проекта ниже.
 */

import {
  hexToRgb,
  rgbToHex,
  lerpColor,
  escapeHtmlText
} from './core.js';

export const SUBTYPE_TITLES = {
  bonus: {
    1: 'Полная рамка',
    2: 'Акцент на коде'
  },
  progress: {
    wave: 'Бегущий импульс',
    tip: 'Свечение острия',
    plasma: 'Энергопоток'
  },
  advent: {
    spotlight: 'Сияние даты',
    showcase: 'Витрина оффера',
    festive: 'Festive'
  }
};

export const EMAIL_TEST_BACKGROUNDS = [
  '#1B1B33',
  '#1A1A22',
  '#151522',
  '#111D18'
];

export const PROJECT_PRESET_KEYS = [
  'spirit',
  'n1bet',
  'n1',
  'rollxo',
  'joo',
  'retrobet',
  'jet4bet',
  'goldex',
  'slotlords',
  'slotsmines',
  'hollywin',
  'slotlounge',
  'luckyhunter',
  'slotmafia',
  'slothunter',
  'mateslots',
  'vegashunter'
];

export const SPECIAL_PRESET_KEYS = ['festive'];
export const ALL_PRESET_KEYS = [...PROJECT_PRESET_KEYS, ...SPECIAL_PRESET_KEYS];

/* =========================================================================
   1. ПОСТОЯННЫЕ CDN-ССЫЛКИ CUSTOMER.IO ПО ПРОЕКТАМ
   ========================================================================= */

function createEmptyCdnSlot() {
  return {
    bonus: { v1Border: '', v2Divider: '', v2Sparkle: '' },
    progress: { wave: '', tip: '', plasma: '' },
    advent: {
      dayAura: '',
      divider: '',
      cardBorder: '',
      sparkle: '',
      festiveGarland: '',
      festiveIcon: ''
    }
  };
}

export const PRESET_CDN_URLS = {
  spirit: createEmptyCdnSlot(),
  n1bet: createEmptyCdnSlot(),
  n1: createEmptyCdnSlot(),
  rollxo: createEmptyCdnSlot(),
  joo: createEmptyCdnSlot(),
  retrobet: createEmptyCdnSlot(),
  jet4bet: createEmptyCdnSlot(),
  goldex: createEmptyCdnSlot(),
  slotlords: createEmptyCdnSlot(),
  slotsmines: createEmptyCdnSlot(),
  hollywin: createEmptyCdnSlot(),
  slotlounge: createEmptyCdnSlot(),
  luckyhunter: createEmptyCdnSlot(),
  slotmafia: createEmptyCdnSlot(),
  slothunter: createEmptyCdnSlot(),
  mateslots: createEmptyCdnSlot(),
  vegashunter: createEmptyCdnSlot(),
  festive: createEmptyCdnSlot()
};

/* =========================================================================
   2. ЕДИНАЯ БАЗА ПАЛИТР ПРОЕКТОВ + DARK THEME (ИЗ HTML-ПРИМЕРОВ ПИСЕМ)
   ========================================================================= */

const BRAND_THEMES = {
  spirit: {
    name: 'Spirit',
    dotColor: '#FCB853',
    accentColor: '#FCB853',
    shimmerColor: '#FFF7D6',
    borderDarkColor: '#8C4A27',
    promoColor: '#FCB853',
    bonusTextColor: '#FCB853',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#1A1A2E',
    previewEmailBg: '#1B1B33',
    subBgColor: '#211F33',
    pillBgColor: '#292538',
    dividerColor: '#383852',
    mutedTextColor: '#888899',
    subtitleColor: '#C2C3D4',
    trackColor: '#262640',
    darkTheme: {
      emailBg: '#141429',
      cardBgColor: '#161627',
      subBgColor: '#1C1B2E',
      pillBgColor: '#252133',
      dividerColor: '#32324A',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#8E8EA0',
      subtitleColor: '#C2C3D4',
      trackColor: '#22223A',
      cardClass: ''
    }
  },

  n1bet: {
    name: 'N1Bet',
    dotColor: '#FF230A',
    accentColor: '#FF230A',
    shimmerColor: '#FFD2CC',
    borderDarkColor: '#7A0B00',
    promoColor: '#FF3B24',
    bonusTextColor: '#FF3B24',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#22242E',
    previewEmailBg: '#1A1A22',
    subBgColor: '#1D1F28',
    pillBgColor: '#2E2228',
    dividerColor: '#35363E',
    mutedTextColor: '#9496A3',
    subtitleColor: '#D3D4DE',
    trackColor: '#282A36',
    darkTheme: {
      emailBg: '#0F0F14',
      cardBgColor: '#191B23',
      subBgColor: '#15161D',
      pillBgColor: '#261C21',
      dividerColor: '#2F3038',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#9496A3',
      subtitleColor: '#D3D4DE',
      trackColor: '#22242E',
      cardClass: ''
    }
  },

  n1: {
    name: 'N1',
    dotColor: '#FF1E1E',
    accentColor: '#FF1E1E',
    shimmerColor: '#FFD6D6',
    borderDarkColor: '#6E080D',
    promoColor: '#FF4D4D',
    bonusTextColor: '#FF3B3B',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#16161D',
    previewEmailBg: '#121218',
    subBgColor: '#1B1B24',
    pillBgColor: '#2B171D',
    dividerColor: '#2A2A35',
    mutedTextColor: '#AFAFB8',
    subtitleColor: '#D5D2D3',
    trackColor: '#24242F',
    darkTheme: {
      emailBg: '#0C0C10',
      cardBgColor: '#14141A',
      subBgColor: '#181820',
      pillBgColor: '#27151A',
      dividerColor: '#262630',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#AFAFB8',
      subtitleColor: '#D5D2D3',
      trackColor: '#20202A',
      cardClass: ''
    }
  },

  rollxo: {
    name: 'RollXO',
    dotColor: '#F7C649',
    accentColor: '#F7C649',
    shimmerColor: '#FFF6D6',
    borderDarkColor: '#7A5612',
    promoColor: '#F7C649',
    bonusTextColor: '#F7C649',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#1C1B29',
    previewEmailBg: '#1B1B2C',
    subBgColor: '#171623',
    pillBgColor: '#292533',
    dividerColor: '#2E2D40',
    mutedTextColor: '#9C9CA3',
    subtitleColor: '#CFCFD6',
    trackColor: '#27263A',
    darkTheme: {
      emailBg: '#11111B',
      cardBgColor: '#171623',
      subBgColor: '#13121E',
      pillBgColor: '#24202D',
      dividerColor: '#2A293B',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#9C9CA3',
      subtitleColor: '#CFCFD6',
      trackColor: '#222133',
      cardClass: ''
    }
  },

  joo: {
    name: 'Joo',
    dotColor: '#FFD653',
    accentColor: '#FFD653',
    shimmerColor: '#FFF8DC',
    borderDarkColor: '#8A6514',
    promoColor: '#FFD653',
    bonusTextColor: '#FFD653',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#141B34',
    previewEmailBg: '#1B2341',
    subBgColor: '#11172D',
    pillBgColor: '#2C3558',
    dividerColor: '#2C3558',
    mutedTextColor: '#A3A8BD',
    subtitleColor: '#DBDADA',
    trackColor: '#263052',
    darkTheme: {
      emailBg: '#0F1325',
      cardBgColor: '#12182E',
      subBgColor: '#0E1426',
      pillBgColor: '#242C4A',
      dividerColor: '#262F4F',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#9EA4BA',
      subtitleColor: '#DBDADA',
      trackColor: '#212A48',
      cardClass: ''
    }
  },

  retrobet: {
    name: 'Retrobet',
    dotColor: '#FFB84D',
    accentColor: '#FFB84D',
    shimmerColor: '#FFF6D1',
    borderDarkColor: '#8F4B10',
    promoColor: '#FAD961',
    bonusTextColor: '#FAD961',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#1B1B33',
    previewEmailBg: '#151522',
    subBgColor: '#161629',
    pillBgColor: '#25253D',
    dividerColor: '#2E2E4A',
    mutedTextColor: '#8F8F9A',
    subtitleColor: '#C9C9D4',
    trackColor: '#25253D',
    darkTheme: {
      emailBg: '#0F0F14',
      cardBgColor: '#18182E',
      subBgColor: '#131324',
      pillBgColor: '#222238',
      dividerColor: '#2A2A44',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#8F8F9A',
      subtitleColor: '#C9C9D4',
      trackColor: '#222238',
      cardClass: ''
    }
  },

  jet4bet: {
    name: 'Jet4bet',
    dotColor: '#3758FF',
    accentColor: '#3758FF',
    shimmerColor: '#DCE6FF',
    borderDarkColor: '#17237A',
    promoColor: '#6682FF',
    bonusTextColor: '#6682FF',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#151830',
    previewEmailBg: '#111328',
    subBgColor: '#0F1226',
    pillBgColor: '#1B2245',
    dividerColor: '#272D4D',
    mutedTextColor: '#8C8CA0',
    subtitleColor: '#C9C9D4',
    trackColor: '#1F2547',
    darkTheme: {
      emailBg: '#0B0D1F',
      cardBgColor: '#12152B',
      subBgColor: '#0D0F21',
      pillBgColor: '#181F40',
      dividerColor: '#242A47',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#8C8CA0',
      subtitleColor: '#C9C9D4',
      trackColor: '#1B203F',
      cardClass: ''
    }
  },

  goldex: {
    name: 'Goldex',
    dotColor: '#F7C649',
    accentColor: '#F7C649',
    shimmerColor: '#FFF7D6',
    borderDarkColor: '#7D5B10',
    promoColor: '#F7C649',
    bonusTextColor: '#F7C649',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#16211C',
    previewEmailBg: '#111D18',
    subBgColor: '#0E1713',
    pillBgColor: '#222D23',
    dividerColor: '#263830',
    mutedTextColor: '#8A9992',
    subtitleColor: '#C8C8C8',
    trackColor: '#0E1713',
    darkTheme: {
      emailBg: '#0A1611',
      cardBgColor: '#131D18',
      subBgColor: '#0C1410',
      pillBgColor: '#1E281F',
      dividerColor: '#22332B',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#8A9992',
      subtitleColor: '#C8C8C8',
      trackColor: '#0C1410',
      cardClass: ''
    }
  },

  slotlords: {
    name: 'SlotLords',
    dotColor: '#F34624',
    accentColor: '#F34624',
    shimmerColor: '#FFE0C8',
    borderDarkColor: '#7C1D0B',
    promoColor: '#FF5938',
    bonusTextColor: '#FF5938',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#1B202C',
    previewEmailBg: '#151923',
    subBgColor: '#161A24',
    pillBgColor: '#2B2226',
    dividerColor: '#2A3142',
    mutedTextColor: '#8E95A5',
    subtitleColor: '#C8C8C8',
    trackColor: '#232938',
    darkTheme: {
      emailBg: '#0D1017',
      cardBgColor: '#171B26',
      subBgColor: '#12161F',
      pillBgColor: '#261E22',
      dividerColor: '#252C3B',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#8E95A5',
      subtitleColor: '#C8C8C8',
      trackColor: '#1F2533',
      cardClass: ''
    }
  },

  slotsmines: {
    name: 'Slotsmines',
    dotColor: '#FFC736',
    accentColor: '#FFC736',
    shimmerColor: '#FFF5D1',
    borderDarkColor: '#8A5E00',
    promoColor: '#FFC736',
    bonusTextColor: '#FFC736',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#22222B',
    previewEmailBg: '#1A1A22',
    subBgColor: '#1C1C24',
    pillBgColor: '#2F2C2A',
    dividerColor: '#333340',
    mutedTextColor: '#9A9AA6',
    subtitleColor: '#C8C8C8',
    trackColor: '#2A2A35',
    darkTheme: {
      emailBg: '#0F0F14',
      cardBgColor: '#1D1D25',
      subBgColor: '#17171E',
      pillBgColor: '#2A2725',
      dividerColor: '#2D2D39',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#9A9AA6',
      subtitleColor: '#C8C8C8',
      trackColor: '#252530',
      cardClass: ''
    }
  },

  hollywin: {
    name: 'HollyWin',
    dotColor: '#FFC736',
    accentColor: '#FFC736',
    shimmerColor: '#FFF5D1',
    borderDarkColor: '#964605',
    promoColor: '#FFC736',
    bonusTextColor: '#FFC736',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#26222B',
    previewEmailBg: '#18161A',
    subBgColor: '#1E1B22',
    pillBgColor: '#332C2D',
    dividerColor: '#393340',
    mutedTextColor: '#A29FA8',
    subtitleColor: '#C8C8C8',
    trackColor: '#2E2934',
    darkTheme: {
      emailBg: '#141216',
      cardBgColor: '#211E26',
      subBgColor: '#1A171E',
      pillBgColor: '#2D2627',
      dividerColor: '#332E3A',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#A29FA8',
      subtitleColor: '#C8C8C8',
      trackColor: '#29252F',
      cardClass: ''
    }
  },

  slotlounge: {
    name: 'SlotLounge',
    dotColor: '#7FB6E4',
    accentColor: '#7FB6E4',
    shimmerColor: '#E6F4FF',
    borderDarkColor: '#2F5575',
    promoColor: '#7FB6E4',
    bonusTextColor: '#7FB6E4',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#1E2535',
    previewEmailBg: '#1A1A24',
    subBgColor: '#171D2B',
    pillBgColor: '#1A2B42',
    dividerColor: '#2A3347',
    mutedTextColor: '#8FA3C0',
    subtitleColor: '#C5D1E2',
    trackColor: '#252E42',
    darkTheme: {
      emailBg: '#1A1A24',
      cardBgColor: '#0F1014',
      subBgColor: '#141720',
      pillBgColor: '#162438',
      dividerColor: '#252C3D',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#8FA3C0',
      subtitleColor: '#C5D1E2',
      trackColor: '#1E2535',
      cardClass: 'inner-card-fix'
    }
  },

  luckyhunter: {
    name: 'LuckyHunter',
    dotColor: '#00ABF4',
    accentColor: '#00ABF4',
    shimmerColor: '#E0F6FF',
    borderDarkColor: '#003EB5',
    promoColor: '#5FC4F5',
    bonusTextColor: '#5FC4F5',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#28344D',
    previewEmailBg: '#242A38',
    subBgColor: '#212B40',
    pillBgColor: '#2D4377',
    dividerColor: '#3D4F73',
    mutedTextColor: '#B2B8C6',
    subtitleColor: '#CFD2DA',
    trackColor: '#1B2230',
    darkTheme: {
      emailBg: '#1D222E',
      cardBgColor: '#222C42',
      subBgColor: '#1B2436',
      pillBgColor: '#263966',
      dividerColor: '#354566',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#B2B8C6',
      subtitleColor: '#CFD2DA',
      trackColor: '#161C28',
      cardClass: ''
    }
  },

  slotmafia: {
    name: 'SlotMafia',
    dotColor: '#FFD18E',
    accentColor: '#E5A04D',
    shimmerColor: '#FFF3DC',
    borderDarkColor: '#6B4A2D',
    promoColor: '#FFD18E',
    bonusTextColor: '#FFD18E',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#272326',
    previewEmailBg: '#1B181B',
    subBgColor: '#201C1F',
    pillBgColor: '#352C28',
    dividerColor: '#4A382B',
    mutedTextColor: '#AFAFB8',
    subtitleColor: '#D6D4DA',
    trackColor: '#312B2F',
    darkTheme: {
      emailBg: '#141214',
      cardBgColor: '#211D20',
      subBgColor: '#1A1719',
      pillBgColor: '#2E2622',
      dividerColor: '#403025',
      mainTextColor: '#F2F2F7',
      mutedTextColor: '#AFAFB8',
      subtitleColor: '#D6D4DA',
      trackColor: '#2A2528',
      cardClass: ''
    }
  },

  slothunter: {
    name: 'Slothunter',
    dotColor: '#78DE8C',
    accentColor: '#78DE8C',
    shimmerColor: '#E4FBE8',
    borderDarkColor: '#1F6E35',
    promoColor: '#78DE8C',
    bonusTextColor: '#78DE8C',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#22222B',
    previewEmailBg: '#1A1A20',
    subBgColor: '#1D1D24',
    pillBgColor: '#202E28',
    dividerColor: '#343442',
    mutedTextColor: '#B4B4BE',
    subtitleColor: '#C8C8C8',
    trackColor: '#2B2B36',
    darkTheme: {
      emailBg: '#131318',
      cardBgColor: '#1D1D25',
      subBgColor: '#18181F',
      pillBgColor: '#1C2823',
      dividerColor: '#2E2E3B',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#B4B4BE',
      subtitleColor: '#C8C8C8',
      trackColor: '#252530',
      cardClass: ''
    }
  },

  mateslots: {
    name: 'Mateslots',
    dotColor: '#AAF100',
    accentColor: '#AAF100',
    shimmerColor: '#F2FFD1',
    borderDarkColor: '#3F6600',
    promoColor: '#AAF100',
    bonusTextColor: '#AAF100',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#20202B',
    previewEmailBg: '#1A1A22',
    subBgColor: '#1B1B24',
    pillBgColor: '#262E22',
    dividerColor: '#323242',
    mutedTextColor: '#AFAFB8',
    subtitleColor: '#DBDADA',
    trackColor: '#292937',
    darkTheme: {
      emailBg: '#0F0F14',
      cardBgColor: '#1B1B24',
      subBgColor: '#16161E',
      pillBgColor: '#21281D',
      dividerColor: '#2B2B3A',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#AFAFB8',
      subtitleColor: '#DBDADA',
      trackColor: '#232330',
      cardClass: ''
    }
  },

  vegashunter: {
    name: 'Vegashunter',
    dotColor: '#ECA304',
    accentColor: '#ECA304',
    shimmerColor: '#FFF2CC',
    borderDarkColor: '#8A5A00',
    promoColor: '#ECA304',
    bonusTextColor: '#ECA304',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#19191F',
    previewEmailBg: '#121217',
    subBgColor: '#15151A',
    pillBgColor: '#27221A',
    dividerColor: '#3A3329',
    mutedTextColor: '#AFAFB5',
    subtitleColor: '#CBCBD2',
    trackColor: '#25252E',
    darkTheme: {
      emailBg: '#0F0F14',
      cardBgColor: '#16161C',
      subBgColor: '#121217',
      pillBgColor: '#221E17',
      dividerColor: '#332D24',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#AFAFB5',
      subtitleColor: '#CBCBD2',
      trackColor: '#212129',
      cardClass: ''
    }
  },

  // Праздничный пресет: меняет акценты и свечение, но наследует фон карточки и Dark Mode активного проекта
  festive: {
    name: 'Festive',
    isSpecial: true,
    preserveSurface: true,
    dotColor: '#EF4444',
    accentColor: '#EF4444',
    shimmerColor: '#FFF4CC',
    borderDarkColor: '#7F1D1D',
    promoColor: '#FFD166',
    bonusTextColor: '#FFD166',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#1A1A2E',
    previewEmailBg: '#1B1B33',
    subBgColor: '#211F33',
    pillBgColor: '#2B2435',
    dividerColor: '#383852',
    mutedTextColor: '#8E8EA0',
    subtitleColor: '#C9CAD8',
    trackColor: '#262640',
    darkTheme: {
      emailBg: '#141429',
      cardBgColor: '#161627',
      subBgColor: '#1C1B2E',
      pillBgColor: '#262030',
      dividerColor: '#32324A',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#8E8EA0',
      subtitleColor: '#C9CAD8',
      trackColor: '#22223A',
      cardClass: ''
    }
  }
};

/* =========================================================================
   3. СБОРКА ПРЕСЕТОВ ДЛЯ ТРЁХ МОДУЛЕЙ (BONUS, PROGRESS, ADVENT)
   ========================================================================= */

function buildModulePresets(mapperFn) {
  const result = {};
  ALL_PRESET_KEYS.forEach(key => {
    const t = BRAND_THEMES[key];
    result[key] = mapperFn(key, t);
  });
  return result;
}

export const BONUS_PRESETS = buildModulePresets((key, t) => ({
  key,
  name: t.name,
  isSpecial: Boolean(t.isSpecial),
  preserveSurface: Boolean(t.preserveSurface),
  dotColor: t.dotColor,
  borderColor: t.accentColor,
  shimmerColor: t.shimmerColor,
  borderDarkColor: t.borderDarkColor,
  promoColor: t.promoColor,
  bonusTextColor: t.bonusTextColor,
  mainTextColor: t.mainTextColor,
  cardBgColor: t.cardBgColor,
  previewEmailBg: t.previewEmailBg,
  subBgColor: t.subBgColor,
  pillBgColor: t.pillBgColor,
  dividerColor: t.dividerColor,
  mutedTextColor: t.mutedTextColor,
  subtitleColor: t.subtitleColor,
  darkTheme: { ...t.darkTheme },
  cdnUrls: PRESET_CDN_URLS[key].bonus
}));

export const PROGRESS_PRESETS = buildModulePresets((key, t) => ({
  key,
  name: t.name,
  isSpecial: Boolean(t.isSpecial),
  preserveSurface: Boolean(t.preserveSurface),
  dotColor: t.dotColor,
  textColor: t.promoColor,
  barColor: t.accentColor,
  cardBgColor: t.cardBgColor,
  previewEmailBg: t.previewEmailBg,
  trackColor: t.trackColor,
  mutedTextColor: t.mutedTextColor,
  subtitleColor: t.subtitleColor,
  darkTheme: { ...t.darkTheme },
  cdnUrls: PRESET_CDN_URLS[key].progress
}));

export const ADVENT_PRESETS = buildModulePresets((key, t) => ({
  key,
  name: t.name,
  isSpecial: Boolean(t.isSpecial),
  preserveSurface: Boolean(t.preserveSurface),
  dotColor: t.dotColor,
  accentColor: t.accentColor,
  shimmerColor: t.shimmerColor,
  borderDarkColor: t.borderDarkColor,
  cardBgColor: t.cardBgColor,
  offerTitleColor: t.mainTextColor,
  highlightColor: t.promoColor,
  previewEmailBg: t.previewEmailBg,
  subBgColor: t.subBgColor,
  pillBgColor: t.pillBgColor,
  dividerColor: t.dividerColor,
  mutedTextColor: t.mutedTextColor,
  subtitleColor: t.subtitleColor,
  darkTheme: { ...t.darkTheme },
  cdnUrls: PRESET_CDN_URLS[key].advent
}));

/* =========================================================================
   4. ХЕЛПЕРЫ СПЛОШНЫХ HEX-ТОНОВ, РЕЗОЛВА ТЕМЫ И DARK MODE
   ========================================================================= */

/**
 * Смешивает два HEX-цвета в сплошной #RRGGBB (замена rgba(...) для предсказуемого Gmail Dark Mode).
 */
export function deriveSolidTintHex(baseHex, tintHex, amount = 0.10) {
  return rgbToHex(lerpColor(hexToRgb(baseHex), hexToRgb(tintHex), amount));
}

/**
 * Определяет ключ проекта по фону карточки/письма (для мягкой миграции старого состояния localStorage).
 */
export function inferProjectKeyByBg(presetsMap, cardBgHex, previewBgHex, fallbackKey = 'spirit') {
  const cleanCard = String(cardBgHex || '').toUpperCase();
  const cleanEmail = String(previewBgHex || '').toUpperCase();

  if (cleanCard === '#20202A') return 'n1bet';

  for (let i = 0; i < PROJECT_PRESET_KEYS.length; i++) {
    const k = PROJECT_PRESET_KEYS[i];
    const p = presetsMap[k];
    if (p && String(p.cardBgColor).toUpperCase() === cleanCard) {
      if (!cleanEmail || String(p.previewEmailBg).toUpperCase() === cleanEmail) {
        return k;
      }
    }
  }

  for (let i = 0; i < PROJECT_PRESET_KEYS.length; i++) {
    const k = PROJECT_PRESET_KEYS[i];
    const p = presetsMap[k];
    if (p && String(p.cardBgColor).toUpperCase() === cleanCard) {
      return k;
    }
  }

  for (let i = 0; i < PROJECT_PRESET_KEYS.length; i++) {
    const k = PROJECT_PRESET_KEYS[i];
    const p = presetsMap[k];
    if (p && String(p.previewEmailBg).toUpperCase() === cleanEmail) {
      return k;
    }
  }

  return PROJECT_PRESET_KEYS.includes(fallbackKey) ? fallbackKey : 'spirit';
}

/**
 * Возвращает полную цветовую тему пресета (Light + Dark Mode).
 * Если выбран `festive`, акценты берутся из Festive, а все фоновые/dark-поверхности — из активного `baseProjectKey`.
 */
export function resolvePresetTheme(presetsMap, presetKey, baseProjectKey, fallbackProjectKey = 'spirit') {
  const safeFallback = PROJECT_PRESET_KEYS.includes(fallbackProjectKey) ? fallbackProjectKey : 'spirit';
  const validActiveKey = (presetKey && presetsMap[presetKey]) ? presetKey : safeFallback;
  const validBaseKey = PROJECT_PRESET_KEYS.includes(baseProjectKey)
    ? baseProjectKey
    : (PROJECT_PRESET_KEYS.includes(validActiveKey) ? validActiveKey : safeFallback);

  const selected = presetsMap[validActiveKey];
  const baseProject = presetsMap[validBaseKey] || presetsMap[safeFallback];

  if (!selected.preserveSurface) {
    return {
      ...selected,
      darkTheme: { ...selected.darkTheme },
      activeKey: validActiveKey,
      baseProjectKey: validActiveKey,
      baseProjectName: selected.name
    };
  }

  const festiveTintHex = selected.promoColor || selected.highlightColor || selected.dotColor || '#FFD166';
  const mergedPillBg = deriveSolidTintHex(baseProject.cardBgColor, festiveTintHex, 0.11);
  const mergedDarkPillBg = deriveSolidTintHex(baseProject.darkTheme.cardBgColor, festiveTintHex, 0.11);

  return {
    ...selected,
    cardBgColor: baseProject.cardBgColor,
    previewEmailBg: baseProject.previewEmailBg,
    subBgColor: baseProject.subBgColor,
    pillBgColor: mergedPillBg,
    dividerColor: baseProject.dividerColor,
    mutedTextColor: baseProject.mutedTextColor,
    subtitleColor: baseProject.subtitleColor,
    trackColor: baseProject.trackColor,
    darkTheme: {
      ...baseProject.darkTheme,
      pillBgColor: mergedDarkPillBg
    },
    activeKey: validActiveKey,
    baseProjectKey: validBaseKey,
    baseProjectName: baseProject.name
  };
}

/* =========================================================================
   5. ХЕЛПЕРЫ ПРИМЕНЕНИЯ ПОСТОЯННЫХ CDN-ССЫЛОК ИЗ ПРЕСЕТОВ
   ========================================================================= */

export function applyPresetCdnUrls(targetCdnUrls, presetCdnUrls, allPresetsMap) {
  if (!targetCdnUrls || !presetCdnUrls) return;

  const knownPresetUrls = new Set();
  if (allPresetsMap && typeof allPresetsMap === 'object') {
    Object.values(allPresetsMap).forEach(preset => {
      if (preset && preset.cdnUrls && typeof preset.cdnUrls === 'object') {
        Object.values(preset.cdnUrls).forEach(url => {
          const trimmed = String(url || '').trim();
          if (trimmed) knownPresetUrls.add(trimmed);
        });
      }
    });
  }

  Object.keys(presetCdnUrls).forEach(key => {
    const incoming = String(presetCdnUrls[key] || '').trim();
    const current = String(targetCdnUrls[key] || '').trim();
    if (incoming) {
      targetCdnUrls[key] = incoming;
    } else if (knownPresetUrls.has(current)) {
      targetCdnUrls[key] = '';
    }
  });
}

export function seedDefaultCdnUrls(targetCdnUrls, defaultPreset) {
  if (!targetCdnUrls || !defaultPreset || !defaultPreset.cdnUrls) return;
  Object.keys(defaultPreset.cdnUrls).forEach(key => {
    const current = String(targetCdnUrls[key] || '').trim();
    const fallback = String(defaultPreset.cdnUrls[key] || '').trim();
    if (!current && fallback) {
      targetCdnUrls[key] = fallback;
    }
  });
}

/* =========================================================================
   6. ВЫПАДАЮЩЕЕ МЕНЮ ПРЕСЕТОВ (17 ПРОЕКТОВ + FESTIVE)
   ========================================================================= */

let globalDropdownEventsBound = false;
const mountedDropdownInstances = [];

function closeAllPresetDropdowns(exceptRoot = null) {
  mountedDropdownInstances.forEach(inst => {
    if (inst.rootEl !== exceptRoot) {
      inst.close();
    }
  });
}

function ensureGlobalDropdownListeners() {
  if (globalDropdownEventsBound || typeof document === 'undefined') return;
  globalDropdownEventsBound = true;

  document.addEventListener('click', (e) => {
    mountedDropdownInstances.forEach(inst => {
      if (inst.isOpen && inst.rootEl && !inst.rootEl.contains(e.target)) {
        inst.close();
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllPresetDropdowns(null);
    }
  });
}

/**
 * Монтирует кастомное выпадающее меню пресетов (17 брендов в 2 колонки + Festive) в контейнер.
 * @param {Object} config
 * @param {string} config.containerId — ID DOM-контейнера
 * @param {Object} config.presetsMap — BONUS_PRESETS | PROGRESS_PRESETS | ADVENT_PRESETS
 * @param {Function} config.getState — () => ({ presetKey, baseProjectKey, isCustom, accentHex, surfaceHex })
 * @param {Function} config.onSelect — (selectedKey) => void
 */
export function mountPresetDropdown(config) {
  const rootEl = document.getElementById(config.containerId);
  if (!rootEl) {
    return { update() {}, close() {} };
  }

  ensureGlobalDropdownListeners();

  const projectButtonsHtml = PROJECT_PRESET_KEYS.map(key => {
    const p = config.presetsMap[key];
    if (!p) return '';
    const safeName = escapeHtmlText(p.name);
    const safeDot = escapeHtmlText(p.dotColor);
    const safeSurf = escapeHtmlText(p.cardBgColor || p.previewEmailBg);
    return `
      <button type="button" data-preset-option="${escapeHtmlText(key)}" class="gh-preset-opt group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs font-medium border transition cursor-pointer">
        <span class="flex items-center gap-2 min-w-0">
          <span class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/15" style="background-color: ${safeDot};"></span>
          <span class="truncate">${safeName}</span>
        </span>
        <span class="w-3 h-3 rounded-[4px] shrink-0 border border-white/15" style="background-color: ${safeSurf};" title="Фон блока: ${safeSurf}"></span>
      </button>`;
  }).join('');

  const festivePreset = config.presetsMap.festive;
  const festiveOptionHtml = festivePreset ? `
    <div class="my-1.5 border-t border-[#1E202B]"></div>
    <div class="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#5E6275]">
      Праздничный акцент (сохраняет фон проекта)
    </div>
    <button type="button" data-preset-option="festive" class="gh-preset-opt w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-medium border transition cursor-pointer">
      <span class="flex items-center gap-2 min-w-0">
        <span class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/20" style="background: linear-gradient(135deg, #EF4444 0%, #FFD166 100%);"></span>
        <span class="truncate">Festive</span>
        <span class="text-[10.5px] text-[#7D8194] font-normal truncate">· под фон письма</span>
      </span>
      <span data-festive-surf-preview class="w-3 h-3 rounded-[4px] shrink-0 border border-white/15" style="background-color: #1A1A2E;"></span>
    </button>` : '';

  rootEl.innerHTML = `
    <div class="flex items-center gap-2">
      <span class="text-[11px] text-[#6C7082] select-none">Проект:</span>
      <div class="relative">
        <button type="button" data-preset-trigger aria-expanded="false" class="h-9 min-w-[205px] px-3 rounded-lg bg-[#101116] hover:bg-[#151720] border border-[#242736] text-xs font-medium text-white flex items-center justify-between gap-2.5 shadow-sm transition cursor-pointer">
          <span class="flex items-center gap-2 min-w-0">
            <span data-trigger-dot class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/15" style="background-color: #FCB853;"></span>
            <span data-trigger-label class="truncate">Spirit</span>
            <span data-trigger-custom class="hidden px-1.5 py-0.5 rounded text-[10px] font-normal bg-[#1C1F2B] text-[#9CA0B0]">свой тон</span>
          </span>
          <span class="flex items-center gap-1.5 shrink-0">
            <span data-trigger-surf class="w-3 h-3 rounded-[4px] border border-white/15" style="background-color: #1A1A2E;" title="Фон блока из пресета"></span>
            <svg data-trigger-chevron class="w-3.5 h-3.5 text-[#7D8194] transition-transform duration-150" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </span>
        </button>

        <div data-preset-popover class="gh-preset-popover hidden absolute right-0 top-[calc(100%+6px)] w-[308px] sm:w-[336px] max-h-[72vh] overflow-y-auto rounded-xl bg-[#101219] border border-[#252838] shadow-[0_18px_44px_rgba(0,0,0,0.78)] p-2 z-50">
          <div class="px-2 pb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.06em] text-[#5E6275]">
            <span>Пресеты проектов (${PROJECT_PRESET_KEYS.length})</span>
            <span>Фон</span>
          </div>
          <div class="grid grid-cols-2 gap-1">
            ${projectButtonsHtml}
          </div>
          ${festiveOptionHtml}
        </div>
      </div>
    </div>`;

  const triggerBtn = rootEl.querySelector('[data-preset-trigger]');
  const popoverEl = rootEl.querySelector('[data-preset-popover]');
  const dotEl = rootEl.querySelector('[data-trigger-dot]');
  const labelEl = rootEl.querySelector('[data-trigger-label]');
  const customBadgeEl = rootEl.querySelector('[data-trigger-custom]');
  const surfEl = rootEl.querySelector('[data-trigger-surf]');
  const chevronEl = rootEl.querySelector('[data-trigger-chevron]');
  const festiveSurfEl = rootEl.querySelector('[data-festive-surf-preview]');

  const instance = {
    rootEl,
    isOpen: false,
    open() {
      closeAllPresetDropdowns(rootEl);
      instance.isOpen = true;
      popoverEl.classList.remove('hidden');
      triggerBtn.setAttribute('aria-expanded', 'true');
      if (chevronEl) chevronEl.style.transform = 'rotate(180deg)';
    },
    close() {
      instance.isOpen = false;
      popoverEl.classList.add('hidden');
      triggerBtn.setAttribute('aria-expanded', 'false');
      if (chevronEl) chevronEl.style.transform = 'rotate(0deg)';
    },
    update() {
      const st = config.getState();
      const resolved = resolvePresetTheme(
        config.presetsMap,
        st.presetKey,
        st.baseProjectKey
      );

      if (dotEl) {
        if (resolved.activeKey === 'festive' && !st.isCustom) {
          dotEl.style.background = 'linear-gradient(135deg, #EF4444 0%, #FFD166 100%)';
        } else {
          dotEl.style.background = '';
          dotEl.style.backgroundColor = st.accentHex || resolved.dotColor;
        }
      }

      if (labelEl) {
        labelEl.textContent = resolved.activeKey === 'festive'
          ? `Festive · ${resolved.baseProjectName}`
          : resolved.name;
      }

      if (customBadgeEl) {
        customBadgeEl.classList.toggle('hidden', !st.isCustom);
      }

      const currentSurf = st.surfaceHex || resolved.cardBgColor || resolved.previewEmailBg;
      if (surfEl) {
        surfEl.style.backgroundColor = currentSurf;
        surfEl.title = `Фон блока (${resolved.baseProjectName}): ${currentSurf}`;
      }
      if (festiveSurfEl) {
        festiveSurfEl.style.backgroundColor = resolved.cardBgColor || currentSurf;
        festiveSurfEl.title = `Наследуемый фон (${resolved.baseProjectName}): ${resolved.cardBgColor || currentSurf}`;
      }

      rootEl.querySelectorAll('.gh-preset-opt').forEach(optBtn => {
        const optKey = optBtn.getAttribute('data-preset-option');
        const isSelected = optKey === resolved.activeKey;
        const isBaseForFestive = resolved.activeKey === 'festive' && optKey === resolved.baseProjectKey;

        if (isSelected) {
          optBtn.className = `${optKey === 'festive' ? 'w-full' : ''} gh-preset-opt group flex items-center justify-between gap-2 px-2.5 ${optKey === 'festive' ? 'py-2' : 'py-1.5'} rounded-lg text-left text-xs font-medium border border-[#3B82F6]/60 bg-[#181D2C] text-white transition cursor-pointer`;
        } else if (isBaseForFestive) {
          optBtn.className = 'gh-preset-opt group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs font-medium border border-[#2B3042] bg-[#141620] text-[#D4D7E3] transition cursor-pointer';
        } else {
          optBtn.className = `${optKey === 'festive' ? 'w-full' : ''} gh-preset-opt group flex items-center justify-between gap-2 px-2.5 ${optKey === 'festive' ? 'py-2' : 'py-1.5'} rounded-lg text-left text-xs font-medium border border-transparent bg-transparent hover:bg-[#161822] hover:border-[#222534] text-[#A8ACB8] hover:text-white transition cursor-pointer`;
        }
      });
    }
  };

  triggerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (instance.isOpen) {
      instance.close();
    } else {
      instance.open();
    }
  });

  rootEl.querySelectorAll('.gh-preset-opt').forEach(optBtn => {
    optBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const chosenKey = optBtn.getAttribute('data-preset-option');
      instance.close();
      if (chosenKey && typeof config.onSelect === 'function') {
        config.onSelect(chosenKey);
      }
    });
  });

  mountedDropdownInstances.push(instance);
  instance.update();
  return instance;
}
