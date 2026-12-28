/**
 * presets.js — Проектные цветовые пресеты (17 брендов + Festive), режимы Dark Mode,
 * вторичные сплошные HEX-токены карточек, постоянные CDN-ссылки Customer.io
 * и контроллер выпадающего меню пресетов.
 *
 * Режимы поведения в Gmail / Apple Mail Dark Mode по проектам:
 *   - lockDarkSurface: true (RollXO, Jet4bet) — родительское письмо защищено от инверсии,
 *     поэтому поверхности блока удерживаются тёмными через linear-gradient(#hex, #hex).
 *   - lockDarkSurface: false (остальные 15 проектов) — блок синхронно адаптируется (инвертируется
 *     в светлую палитру в Gmail iOS/Android и остаётся в родной тёмной палитре в Apple Mail).
 *   - nativeDarkOverride (SlotLounge) — точечный @media (prefers-color-scheme: dark) только там,
 *     где он реально используется в шаблоне письма (.inner-card-fix -> #0F1014).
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
    bokeh: 'Мягкое боке',
    sparks: 'Звёздная пыль',
    aura: 'Сатиновая аура'
  },
  advent: {
    spotlight: 'Сияние даты',
    showcase: 'Витрина оффера',
    festive: 'Festive'
  },
  ornament: {
    snowfall: 'Снежная вуаль',
    bokeh: 'Звёздное боке',
    garland: 'Хвойный кант'
  },
  lootbox: {
    bokeh: 'Золотое боке'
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
    progress: {
      icon: '',
      bgBokeh: '',
      bgSparks: '',
      bgAura: ''
    },
    advent: {
      dayAura: '',
      divider: '',
      cardBorder: '',
      sparkle: '',
      festiveGarland: '',
      festiveIcon: '',
      festiveBg: ''
    },
    ornament: {
      toy: '',
      bgSnowfall: '',
      bgBokeh: '',
      bgGarland: ''
    },
    lootbox: {
      icon: '',
      bgBokeh: ''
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
   2. ЕДИНАЯ БАЗА ПАЛИТР 17 ПРОЕКТОВ + FESTIVE (ИЗ HTML-ПРИМЕРОВ ПИСЕМ)
   ========================================================================= */

const BRAND_THEMES = {
  spirit: {
    name: 'Spirit',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#EAEAF2',
      cardBgColor: '#E3E3EE',
      subBgColor: '#ECEAF2',
      pillBgColor: '#EFE6DC',
      dividerColor: '#CACAD8',
      mainTextColor: '#1D1E26',
      mutedTextColor: '#6E6F82',
      subtitleColor: '#464759',
      trackColor: '#D6D6E4'
    }
  },

  n1bet: {
    name: 'N1Bet',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#ECEDF2',
      cardBgColor: '#E2E4ED',
      subBgColor: '#EAEBF2',
      pillBgColor: '#EFE0E2',
      dividerColor: '#CCCED8',
      mainTextColor: '#1C1D24',
      mutedTextColor: '#6E7180',
      subtitleColor: '#454854',
      trackColor: '#D5D8E2'
    }
  },

  n1: {
    name: 'N1',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#EFEFF4',
      cardBgColor: '#E6E6EE',
      subBgColor: '#ECECF3',
      pillBgColor: '#F0DFE2',
      dividerColor: '#CFD0DA',
      mainTextColor: '#1B1B22',
      mutedTextColor: '#696A78',
      subtitleColor: '#44444F',
      trackColor: '#D8D8E2'
    }
  },

  rollxo: {
    name: 'RollXO',
    lockDarkSurface: true,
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
      isLightInverted: false,
      emailBg: '#11111B',
      cardBgColor: '#1C1B29',
      subBgColor: '#171623',
      pillBgColor: '#292533',
      dividerColor: '#2E2D40',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#9C9CA3',
      subtitleColor: '#CFCFD6',
      trackColor: '#27263A'
    }
  },

  joo: {
    name: 'Joo',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#E6EAF4',
      cardBgColor: '#DFE5F2',
      subBgColor: '#E8ECF6',
      pillBgColor: '#ECE7DC',
      dividerColor: '#C5CEE0',
      mainTextColor: '#192036',
      mutedTextColor: '#626B85',
      subtitleColor: '#3E465E',
      trackColor: '#D0D7E8'
    }
  },

  retrobet: {
    name: 'Retrobet',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#ECECF3',
      cardBgColor: '#E2E2EE',
      subBgColor: '#EAEAF3',
      pillBgColor: '#EFE7DC',
      dividerColor: '#C9C9DA',
      mainTextColor: '#1B1B28',
      mutedTextColor: '#6C6C7E',
      subtitleColor: '#454557',
      trackColor: '#D5D5E4'
    }
  },

  jet4bet: {
    name: 'Jet4bet',
    lockDarkSurface: true,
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
      isLightInverted: false,
      emailBg: '#0B0D1F',
      cardBgColor: '#151830',
      subBgColor: '#0F1226',
      pillBgColor: '#1B2245',
      dividerColor: '#272D4D',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#8C8CA0',
      subtitleColor: '#C9C9D4',
      trackColor: '#1F2547'
    }
  },

  goldex: {
    name: 'Goldex',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#E9EFECE',
      cardBgColor: '#E1EAE5',
      subBgColor: '#E9F0EC',
      pillBgColor: '#EDE9DC',
      dividerColor: '#C4D2CB',
      mainTextColor: '#19241F',
      mutedTextColor: '#5F7068',
      subtitleColor: '#3E4D46',
      trackColor: '#D3DFD8'
    }
  },

  slotlords: {
    name: 'SlotLords',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#EBEEF3',
      cardBgColor: '#E2E6EF',
      subBgColor: '#EAEFF6',
      pillBgColor: '#F0E2E0',
      dividerColor: '#C9D0DE',
      mainTextColor: '#1B202B',
      mutedTextColor: '#687082',
      subtitleColor: '#434A59',
      trackColor: '#D4DAE6'
    }
  },

  slotsmines: {
    name: 'Slotsmines',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#ECEDF2',
      cardBgColor: '#E3E3EB',
      subBgColor: '#EBEBF2',
      pillBgColor: '#EFE8DC',
      dividerColor: '#CCCCD8',
      mainTextColor: '#1D1D24',
      mutedTextColor: '#6D6D7A',
      subtitleColor: '#464652',
      trackColor: '#D6D6E0'
    }
  },

  hollywin: {
    name: 'HollyWin',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#EFECEF',
      cardBgColor: '#E6E2EA',
      subBgColor: '#EEEBF1',
      pillBgColor: '#F0E8DC',
      dividerColor: '#CFCAD6',
      mainTextColor: '#211D25',
      mutedTextColor: '#706B78',
      subtitleColor: '#4B4652',
      trackColor: '#DAD5E0'
    }
  },

  slotlounge: {
    name: 'SlotLounge',
    lockDarkSurface: false,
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
    nativeDarkOverride: {
      cardBgColor: '#0F1014',
      subBgColor: '#141720',
      pillBgColor: '#162438',
      dividerColor: '#252C3D',
      mainTextColor: '#FFFFFF',
      mutedTextColor: '#8FA3C0',
      subtitleColor: '#C5D1E2',
      trackColor: '#1A2030',
      cardClass: 'inner-card-fix'
    },
    darkTheme: {
      isLightInverted: true,
      emailBg: '#ECECF2',
      cardBgColor: '#E0E5F0',
      subBgColor: '#E9EDF5',
      pillBgColor: '#DDE7F2',
      dividerColor: '#C6CFE0',
      mainTextColor: '#1A202E',
      mutedTextColor: '#5F708A',
      subtitleColor: '#3E4B61',
      trackColor: '#D2D9E8'
    }
  },

  luckyhunter: {
    name: 'LuckyHunter',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#E7EAF2',
      cardBgColor: '#DCE2EF',
      subBgColor: '#E5EAF4',
      pillBgColor: '#D6E4F5',
      dividerColor: '#C0CAE0',
      mainTextColor: '#182236',
      mutedTextColor: '#5C6880',
      subtitleColor: '#3B465C',
      trackColor: '#CFD6E6'
    }
  },

  slotmafia: {
    name: 'SlotMafia',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#EFECEEF',
      cardBgColor: '#E7E2E5',
      subBgColor: '#EFEBEC',
      pillBgColor: '#EFE6DC',
      dividerColor: '#D2C8C2',
      mainTextColor: '#221E21',
      mutedTextColor: '#706A6E',
      subtitleColor: '#4A4548',
      trackColor: '#DBD5D8'
    }
  },

  slothunter: {
    name: 'Slothunter',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#ECEDF1',
      cardBgColor: '#E3E4EC',
      subBgColor: '#EBEBF2',
      pillBgColor: '#DCECE2',
      dividerColor: '#CBCBD8',
      mainTextColor: '#1C1D24',
      mutedTextColor: '#696A78',
      subtitleColor: '#444552',
      trackColor: '#D6D7E2'
    }
  },

  mateslots: {
    name: 'Mateslots',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#ECEDF2',
      cardBgColor: '#E3E3EC',
      subBgColor: '#EBEBF2',
      pillBgColor: '#E3EDD8',
      dividerColor: '#CCCCDA',
      mainTextColor: '#1C1C24',
      mutedTextColor: '#6B6B78',
      subtitleColor: '#454552',
      trackColor: '#D6D6E2'
    }
  },

  vegashunter: {
    name: 'Vegashunter',
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#EFEFF3',
      cardBgColor: '#E6E6EC',
      subBgColor: '#EEEEF3',
      pillBgColor: '#EFE7D8',
      dividerColor: '#D0CBC2',
      mainTextColor: '#1D1D23',
      mutedTextColor: '#6C6C75',
      subtitleColor: '#46464F',
      trackColor: '#D9D9E2'
    }
  },

  // Праздничный пресет: меняет акценты и свечение, но наследует фон карточки и режим Dark Mode активного проекта
  festive: {
    name: 'Festive',
    isSpecial: true,
    preserveSurface: true,
    lockDarkSurface: false,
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
      isLightInverted: true,
      emailBg: '#EAEAF2',
      cardBgColor: '#E3E3EE',
      subBgColor: '#ECEAF2',
      pillBgColor: '#EFE6DC',
      dividerColor: '#CACAD8',
      mainTextColor: '#1D1E26',
      mutedTextColor: '#6E6F82',
      subtitleColor: '#464759',
      trackColor: '#D6D6E4'
    }
  }
};

// Санитизация опечаток длины HEX в таблице тем
Object.values(BRAND_THEMES).forEach(theme => {
  if (theme.darkTheme && typeof theme.darkTheme.emailBg === 'string' && theme.darkTheme.emailBg.length > 7) {
    theme.darkTheme.emailBg = theme.darkTheme.emailBg.slice(0, 7);
  }
});

/* =========================================================================
   3. СБОРКА ПРЕСЕТОВ ДЛЯ МОДУЛЕЙ СТУДИИ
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
  lockDarkSurface: Boolean(t.lockDarkSurface),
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
  nativeDarkOverride: t.nativeDarkOverride ? { ...t.nativeDarkOverride } : null,
  darkTheme: { ...t.darkTheme },
  cdnUrls: PRESET_CDN_URLS[key].bonus
}));

export const PROGRESS_PRESETS = buildModulePresets((key, t) => ({
  key,
  name: t.name,
  isSpecial: Boolean(t.isSpecial),
  preserveSurface: Boolean(t.preserveSurface),
  lockDarkSurface: Boolean(t.lockDarkSurface),
  dotColor: t.dotColor,
  accentColor: t.accentColor,
  shimmerColor: t.shimmerColor,
  borderDarkColor: t.borderDarkColor,
  cardBgColor: t.cardBgColor,
  titleColor: t.mainTextColor,
  highlightColor: t.promoColor,
  textColor: t.promoColor,
  barColor: t.accentColor,
  previewEmailBg: t.previewEmailBg,
  subBgColor: t.subBgColor,
  pillBgColor: t.pillBgColor,
  dividerColor: t.dividerColor,
  trackColor: t.trackColor,
  mutedTextColor: t.mutedTextColor,
  subtitleColor: t.subtitleColor,
  nativeDarkOverride: t.nativeDarkOverride ? { ...t.nativeDarkOverride } : null,
  darkTheme: { ...t.darkTheme },
  cdnUrls: PRESET_CDN_URLS[key].progress
}));

export const ADVENT_PRESETS = buildModulePresets((key, t) => ({
  key,
  name: t.name,
  isSpecial: Boolean(t.isSpecial),
  preserveSurface: Boolean(t.preserveSurface),
  lockDarkSurface: Boolean(t.lockDarkSurface),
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
  nativeDarkOverride: t.nativeDarkOverride ? { ...t.nativeDarkOverride } : null,
  darkTheme: { ...t.darkTheme },
  cdnUrls: PRESET_CDN_URLS[key].advent
}));

export const ORNAMENT_PRESETS = buildModulePresets((key, t) => ({
  key,
  name: t.name,
  isSpecial: Boolean(t.isSpecial),
  preserveSurface: Boolean(t.preserveSurface),
  lockDarkSurface: Boolean(t.lockDarkSurface),
  dotColor: t.dotColor,
  accentColor: t.accentColor,
  shimmerColor: t.shimmerColor,
  borderDarkColor: t.borderDarkColor,
  cardBgColor: t.cardBgColor,
  titleColor: t.mainTextColor,
  highlightColor: t.promoColor,
  previewEmailBg: t.previewEmailBg,
  subBgColor: t.subBgColor,
  pillBgColor: t.pillBgColor,
  dividerColor: t.dividerColor,
  mutedTextColor: t.mutedTextColor,
  subtitleColor: t.subtitleColor,
  nativeDarkOverride: t.nativeDarkOverride ? { ...t.nativeDarkOverride } : null,
  darkTheme: { ...t.darkTheme },
  cdnUrls: PRESET_CDN_URLS[key].ornament
}));

export const LOOTBOX_PRESETS = buildModulePresets((key, t) => ({
  key,
  name: t.name,
  isSpecial: Boolean(t.isSpecial),
  preserveSurface: Boolean(t.preserveSurface),
  lockDarkSurface: Boolean(t.lockDarkSurface),
  dotColor: t.dotColor,
  accentColor: t.accentColor,
  shimmerColor: t.shimmerColor,
  borderDarkColor: t.borderDarkColor,
  cardBgColor: t.cardBgColor,
  titleColor: t.mainTextColor,
  highlightColor: t.promoColor,
  previewEmailBg: t.previewEmailBg,
  subBgColor: t.subBgColor,
  pillBgColor: t.pillBgColor,
  dividerColor: t.dividerColor,
  mutedTextColor: t.mutedTextColor,
  subtitleColor: t.subtitleColor,
  nativeDarkOverride: t.nativeDarkOverride ? { ...t.nativeDarkOverride } : null,
  darkTheme: { ...t.darkTheme },
  cdnUrls: PRESET_CDN_URLS[key].lootbox
}));

/* =========================================================================
   4. ХЕЛПЕРЫ ПОВЕРХНОСТЕЙ, АНТИ-ИНВЕРСИИ И РЕЗОЛВА DARK MODE
   ========================================================================= */

/**
 * Смешивает два HEX-цвета в сплошной #RRGGBB (замена rgba(...) для предсказуемого Gmail Dark Mode).
 */
export function deriveSolidTintHex(baseHex, tintHex, amount = 0.10) {
  return rgbToHex(lerpColor(hexToRgb(baseHex), hexToRgb(tintHex), amount));
}

/**
 * Возвращает inline CSS-заливку поверхности:
 * - при lockDarkSurface === true (RollXO, Jet4bet) добавляет linear-gradient(#HEX, #HEX),
 *   удерживая блок тёмным в Gmail Dark Mode вместе с неинвертируемым родительским письмом;
 * - при lockDarkSurface === false оставляет чистый background-color для синхронной адаптации с письмом.
 */
export function surfaceBgStyle(hex, lockDarkSurface = false) {
  const clean = String(hex || '#1A1A2E').toUpperCase();
  return lockDarkSurface
    ? `background-color: ${clean}; background-image: linear-gradient(${clean}, ${clean});`
    : `background-color: ${clean};`;
}

/**
 * Симулирует автоматическое приглушение слишком ярких жёлтых/лаймовых акцентов в Gmail iOS
 * при инверсии тёмной карточки в светлую (для честного режима Dark в превью генератора).
 */
export function adaptAccentForLightBg(hex) {
  const rgb = hexToRgb(hex);
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  if (lum <= 0.52) return rgbToHex(rgb);
  const pull = Math.min(0.54, (lum - 0.52) * 1.15);
  const darkAnchor = [
    Math.round(rgb[0] * 0.32),
    Math.round(rgb[1] * 0.32),
    Math.round(rgb[2] * 0.32)
  ];
  return rgbToHex(lerpColor(rgb, darkAnchor, pull));
}

/**
 * Синхронизирует демонстрационный текст-обвязку вокруг слота превью при симуляции светлой инверсии Gmail.
 */
export function syncPreviewOuterDemoText(outerEl, slotId, isLightInverted) {
  if (!outerEl) return;
  const slotEl = slotId ? document.getElementById(slotId) : null;

  outerEl.querySelectorAll('span, p, div').forEach(node => {
    if (slotEl && (node === slotEl || slotEl.contains(node))) return;
    const inlineColor = node.style && node.style.color;
    if (!inlineColor && !node.dataset.ghOrigColor) return;

    if (!node.dataset.ghOrigColor) {
      node.dataset.ghOrigColor = inlineColor;
    }
    const orig = node.dataset.ghOrigColor;
    const lower = orig.toLowerCase().replace(/\s+/g, '');

    if (!isLightInverted) {
      node.style.color = orig;
      return;
    }

    if (lower === '#ffffff' || lower === '#fff' || lower === 'rgb(255,255,255)') {
      node.style.color = '#1C1D24';
    } else if (
      lower === '#c4c3cb' ||
      lower === '#afafb5' ||
      lower === '#b0b1ba' ||
      lower === 'rgb(196,195,203)' ||
      lower === 'rgb(175,175,181)' ||
      lower === 'rgb(176,177,186)'
    ) {
      node.style.color = '#555868';
    }
  });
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
 * Возвращает полную цветовую тему пресета (Base + Dark Mode + флаги анти-инверсии).
 * Если выбран `festive`, акценты берутся из Festive, а поверхности и режим Dark Mode — из `baseProjectKey`.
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
      nativeDarkOverride: selected.nativeDarkOverride ? { ...selected.nativeDarkOverride } : null,
      darkTheme: { ...selected.darkTheme },
      activeKey: validActiveKey,
      baseProjectKey: validActiveKey,
      baseProjectName: selected.name
    };
  }

  const festiveTintHex = selected.promoColor || selected.highlightColor || selected.dotColor || '#FFD166';
  const mergedPillBg = deriveSolidTintHex(baseProject.cardBgColor, festiveTintHex, 0.11);
  const mergedDarkPillBg = deriveSolidTintHex(baseProject.darkTheme.cardBgColor, festiveTintHex, 0.11);
  const mergedNativeOverride = baseProject.nativeDarkOverride
    ? {
        ...baseProject.nativeDarkOverride,
        pillBgColor: deriveSolidTintHex(baseProject.nativeDarkOverride.cardBgColor, festiveTintHex, 0.11)
      }
    : null;

  return {
    ...selected,
    lockDarkSurface: Boolean(baseProject.lockDarkSurface),
    cardBgColor: baseProject.cardBgColor,
    previewEmailBg: baseProject.previewEmailBg,
    subBgColor: baseProject.subBgColor,
    pillBgColor: mergedPillBg,
    dividerColor: baseProject.dividerColor,
    mutedTextColor: baseProject.mutedTextColor,
    subtitleColor: baseProject.subtitleColor,
    trackColor: baseProject.trackColor,
    nativeDarkOverride: mergedNativeOverride,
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