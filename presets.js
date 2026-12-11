/**
 * presets.js — Бренды (Spirit, N1Bet и др.), цветовые схемы, тестовые фоны писем
 * и постоянные CDN-ссылки Customer.io.
 *
 * Чтобы не вставлять ссылки вручную каждый раз, пропишите постоянные URL
 * из медиатеки Customer.io в объектах `cdnUrls` нужного бренда ниже.
 */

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
  '#0F0F14',
  '#0B132B'
];

/* =========================================================================
   1. ПРЕСЕТЫ БЛОКА БОНУСА (tab-border.js)
   ========================================================================= */

export const BONUS_PRESETS = {
  spirit: {
    name: 'Spirit',
    dotColor: '#FCB853',
    borderColor: '#FCB853',
    shimmerColor: '#FFF7D6',
    borderDarkColor: '#8C4A27',
    promoColor: '#FCB853',
    bonusTextColor: '#FCB853',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#1A1A2E',
    previewEmailBg: '#1B1B33',
    cdnUrls: {
      v1Border: '',
      v2Divider: '',
      v2Sparkle: ''
    }
  },
  n1: {
    name: 'N1Bet',
    dotColor: '#FF230A',
    borderColor: '#FF230A',
    shimmerColor: '#FFD0C7',
    borderDarkColor: '#7A0B00',
    promoColor: '#FF230A',
    bonusTextColor: '#FF3B24',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#20202A',
    previewEmailBg: '#1A1A22',
    cdnUrls: {
      v1Border: '',
      v2Divider: '',
      v2Sparkle: ''
    }
  },
  cyber: {
    name: 'Cyber',
    dotColor: '#A855F7',
    borderColor: '#A855F7',
    shimmerColor: '#F3E8FF',
    borderDarkColor: '#4C1D95',
    promoColor: '#C084FC',
    bonusTextColor: '#A855F7',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#19162B',
    previewEmailBg: '#0F0F14',
    cdnUrls: {
      v1Border: '',
      v2Divider: '',
      v2Sparkle: ''
    }
  },
  emerald: {
    name: 'Emerald',
    dotColor: '#10B981',
    borderColor: '#10B981',
    shimmerColor: '#D1FAE5',
    borderDarkColor: '#065F46',
    promoColor: '#34D399',
    bonusTextColor: '#10B981',
    mainTextColor: '#FFFFFF',
    cardBgColor: '#132226',
    previewEmailBg: '#0B132B',
    cdnUrls: {
      v1Border: '',
      v2Divider: '',
      v2Sparkle: ''
    }
  }
};

/* =========================================================================
   2. ПРЕСЕТЫ ПРОГРЕСС-БАРА (tab-progress.js)
   ========================================================================= */

export const PROGRESS_PRESETS = {
  n1: {
    name: 'N1Bet',
    dotColor: '#FF3324',
    textColor: '#FF3324',
    barColor: '#FF3324',
    previewEmailBg: '#1A1A22',
    cdnUrls: {
      wave: '',
      tip: '',
      plasma: ''
    }
  },
  spirit: {
    name: 'Spirit',
    dotColor: '#FCB853',
    textColor: '#FCB853',
    barColor: '#FCB853',
    previewEmailBg: '#1B1B33',
    cdnUrls: {
      wave: '',
      tip: '',
      plasma: ''
    }
  },
  crimson: {
    name: 'Crimson',
    dotColor: '#E11D48',
    textColor: '#FB7185',
    barColor: '#E11D48',
    previewEmailBg: '#1A1A22',
    cdnUrls: {
      wave: '',
      tip: '',
      plasma: ''
    }
  },
  emerald: {
    name: 'Emerald',
    dotColor: '#10B981',
    textColor: '#34D399',
    barColor: '#10B981',
    previewEmailBg: '#0B132B',
    cdnUrls: {
      wave: '',
      tip: '',
      plasma: ''
    }
  },
  cyber: {
    name: 'Cyber',
    dotColor: '#A855F7',
    textColor: '#C084FC',
    barColor: '#A855F7',
    previewEmailBg: '#0F0F14',
    cdnUrls: {
      wave: '',
      tip: '',
      plasma: ''
    }
  }
};

/* =========================================================================
   3. ПРЕСЕТЫ АДВЕНТ-КАЛЕНДАРЯ (tab-advent.js)
   ========================================================================= */

export const ADVENT_PRESETS = {
  spirit: {
    name: 'Spirit',
    dotColor: '#FCB853',
    accentColor: '#FCB853',
    shimmerColor: '#FFF7D6',
    borderDarkColor: '#8C4A27',
    cardBgColor: '#1A1A2E',
    offerTitleColor: '#FFFFFF',
    highlightColor: '#FCB853',
    previewEmailBg: '#1B1B33',
    cdnUrls: {
      dayAura: '',
      divider: '',
      cardBorder: '',
      sparkle: '',
      festiveGarland: '',
      festiveIcon: ''
    }
  },
  n1: {
    name: 'N1Bet',
    dotColor: '#FF3324',
    accentColor: '#FF3324',
    shimmerColor: '#FFD2CC',
    borderDarkColor: '#7A0B00',
    cardBgColor: '#20202A',
    offerTitleColor: '#FFFFFF',
    highlightColor: '#FF3B24',
    previewEmailBg: '#1A1A22',
    cdnUrls: {
      dayAura: '',
      divider: '',
      cardBorder: '',
      sparkle: '',
      festiveGarland: '',
      festiveIcon: ''
    }
  },
  crimson: {
    name: 'Crimson',
    dotColor: '#E11D48',
    accentColor: '#E11D48',
    shimmerColor: '#FFE4E6',
    borderDarkColor: '#881337',
    cardBgColor: '#1F1724',
    offerTitleColor: '#FFFFFF',
    highlightColor: '#FB7185',
    previewEmailBg: '#1A1A22',
    cdnUrls: {
      dayAura: '',
      divider: '',
      cardBorder: '',
      sparkle: '',
      festiveGarland: '',
      festiveIcon: ''
    }
  },
  cyber: {
    name: 'Cyber',
    dotColor: '#A855F7',
    accentColor: '#A855F7',
    shimmerColor: '#F3E8FF',
    borderDarkColor: '#4C1D95',
    cardBgColor: '#19162B',
    offerTitleColor: '#FFFFFF',
    highlightColor: '#C084FC',
    previewEmailBg: '#0F0F14',
    cdnUrls: {
      dayAura: '',
      divider: '',
      cardBorder: '',
      sparkle: '',
      festiveGarland: '',
      festiveIcon: ''
    }
  },
  emerald: {
    name: 'Emerald',
    dotColor: '#10B981',
    accentColor: '#10B981',
    shimmerColor: '#D1FAE5',
    borderDarkColor: '#065F46',
    cardBgColor: '#132226',
    offerTitleColor: '#FFFFFF',
    highlightColor: '#34D399',
    previewEmailBg: '#0B132B',
    cdnUrls: {
      dayAura: '',
      divider: '',
      cardBorder: '',
      sparkle: '',
      festiveGarland: '',
      festiveIcon: ''
    }
  }
};

/* =========================================================================
   4. ХЕЛПЕРЫ ПРИМЕНЕНИЯ ПОСТОЯННЫХ CDN-ССЫЛОК ИЗ ПРЕСЕТОВ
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
