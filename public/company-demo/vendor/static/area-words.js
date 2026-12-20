const AREA = { zzz: 'ZZZ', 'zzz-automation': 'ZZZ', kaushos: 'KaushOS', nikke: 'NIKKE', 'brown-dust-2': 'BD2', jane: 'Jane', tv: 'TV', ui: 'UI', pc: 'PC', 'pc-upkeep': 'PC upkeep' };
export const areaWords = (a) => AREA[a] || String(a || '').replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
