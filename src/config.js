window.RM = window.RM || {};

window.RM.CONFIG = {
    JOB_CONFIG: {
        Magician:  { label: '法師 (INT)', short: '法師 INT', optCode: '20103', statKey: 'b3', jobOpt: '11307:2:2' },
        Warrior:   { label: '劍士 (STR)', short: '劍士 STR', optCode: '20101', statKey: 'b1', jobOpt: '11307:1:1' },
        Archer:    { label: '弓箭手 (DEX)', short: '弓箭手 DEX', optCode: '20102', statKey: 'b2', jobOpt: '11307:3:3' },
        Thief:     { label: '盜賊 (LUK)', short: '盜賊 LUK', optCode: '20104', statKey: 'b4', jobOpt: '11307:4:4' },
        PirateSTR: { label: '海盜 (STR)', short: '海盜 STR', optCode: '20101', statKey: 'b1', jobOpt: '11307:5:5' },
        PirateDEX: { label: '海盜 (DEX)', short: '海盜 DEX', optCode: '20102', statKey: 'b2', jobOpt: '11307:5:5' },
    },

    SUB_TYPE_ZH: {
        Helmet: '頭盔', Earring: '耳環', Cape: '披風', Gloves: '手套', Shoes: '鞋子',
        Longcoat: '套服', Top: '上衣', Bottom: '褲子', Pendant: '墜飾', Shield: '盾牌',
        OneHandedSword: '單手劍', TwoHandedSword: '雙手劍', TwohandedSword: '雙手劍',
        OneHandedAxe: '單手斧', TwoHandedAxe: '雙手斧', TwohandedAxe: '雙手斧',
        OneHandedBlunt: '單手棍', TwoHandedBlunt: '雙手棍', TwohandedBlunt: '雙手棍',
        Spear: '槍', Polearm: '矛',
        Bow: '弓', Crossbow: '弩', DualBowgun: '雙弩槍',
        Claw: '拳套', Dagger: '短劍', Blade: '雙刀',
        Knuckle: '指虎', Gun: '火槍',
        Wand: '短杖', Staff: '長杖', MagicArrow: '魔法箭矢',
    },

    JOB_ZH: {
        Warrior: '劍士', Magician: '法師', Archer: '弓箭手', Thief: '盜賊', Pirate: '海盜',
    },

    RECHARGE_PLANS: [
        { id: 'best',   label: 'NT$60/120 買 20萬點券（最省 · 53.33 點/NT$）', rate: 53.33 },
        { id: 'p50k',   label: 'NT$60/120 買 5萬點券（52.91 點/NT$）',         rate: 52.91 },
        { id: 'p1990',  label: 'NT$1,990 大包買 20萬點券（53.07 點/NT$）',     rate: 53.07 },
        { id: 'p30k',   label: 'NT$60/120 買 3萬以下（47.62 點/NT$）',         rate: 47.62 },
        { id: 'custom', label: '自訂比值（手動輸入）',                         rate: null  },
    ],

    WEAPON_POT_CODES: {
        PHYS_FLAT: '20011',   // 固定物攻
        PHYS_PCT:  '20111',   // 物攻 %
        MAG_PCT:   '20112',   // 魔攻 %
        HP_ABSORB: '20147',   // HP 吸收 %
        MP_ABSORB: '20148',   // MP 吸收 %
        BOSS_DMG:  '20149',   // BOSS 傷害 %
        FATAL_PVP: '20202',   // 武器致命傷 (PVP)
    },

    SUB_TYPES_ORDER: ['Helmet', 'Earring', 'Cape', 'Gloves', 'Shoes', 'Longcoat', 'Top', 'Bottom', 'Pendant', 'Shield'],
    COMMON_SUB_TYPES: ['Cape', 'Earring', 'Pendant'],
    PCT_TIERS: [9, 12, 15, 18, 21, 24],

    FALLBACK_MONSTERS_URL: '/assets/gameinfo-monsters-CXzqcEbO.json',
    FALLBACK_ITEMS_URL: '/assets/gameinfo-items-jBXTLEe7.json',

    CACHE_PREFIX: 'rm_dash_v131_',
    DEFAULT_TWD_TO_MILEAGE: 53.33,
    TS_TTL_MS: 2 * 60 * 60 * 1000,         // 7天成交價快取 2 小時
    LOCALE_TTL_MS: 24 * 60 * 60 * 1000,    // 繁中字典與BOSS清單快取 24 小時
    BOOK_PRICE_TTL_MS: 15 * 60 * 1000,     // 技能書市價快取 15 分鐘
};