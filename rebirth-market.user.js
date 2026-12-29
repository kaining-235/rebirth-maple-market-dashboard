// ==UserScript==
// @name         Rebirth Maple 交易所增強儀表板
// @namespace    https://github.com/kaining-235/rebirth-maple-market-dashboard
// @version      1.5.2
// @description  純黑極簡風格 · BOSS 技能書自動加載卡片牆 + 裝備行情熱力圖 + 三幣值聯動換算 & 現金道具行情(奇幻方塊/每週成長禮包)
// @match        https://rebirth-maple.com/*
// @updateURL    https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/rebirth-market.user.js
// @downloadURL  https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/rebirth-market.user.js
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // === 1. 設定與常數 ===
    const JOB_CONFIG = {
        Magician:  { label: '法師 (INT)', short: '法師 INT', optCode: '20103', statKey: 'b3', jobOpt: '11307:2:2' },
        Warrior:   { label: '劍士 (STR)', short: '劍士 STR', optCode: '20101', statKey: 'b1', jobOpt: '11307:1:1' },
        Archer:    { label: '弓箭手 (DEX)', short: '弓箭手 DEX', optCode: '20102', statKey: 'b2', jobOpt: '11307:3:3' },
        Thief:     { label: '盜賊 (LUK)', short: '盜賊 LUK', optCode: '20104', statKey: 'b4', jobOpt: '11307:4:4' },
        PirateSTR: { label: '海盜 (STR)', short: '海盜 STR', optCode: '20101', statKey: 'b1', jobOpt: '11307:5:5' },
        PirateDEX: { label: '海盜 (DEX)', short: '海盜 DEX', optCode: '20102', statKey: 'b2', jobOpt: '11307:5:5' },
    };

    const SUB_TYPE_ZH = {
        Helmet: '頭盔', Earring: '耳環', Cape: '披風', Gloves: '手套', Shoes: '鞋子',
        Longcoat: '套服', Top: '上衣', Bottom: '褲子', Pendant: '墜飾', Shield: '盾牌',
    };

    const JOB_ZH = {
        Warrior: '劍士', Magician: '法師', Archer: '弓箭手', Thief: '盜賊', Pirate: '海盜',
    };

    const RECHARGE_PLANS = [
        { id: 'best',   label: 'NT$60/120 買 20萬點券（最省 · 53.33 點/NT$）', rate: 53.33 },
        { id: 'p50k',   label: 'NT$60/120 買 5萬點券（52.91 點/NT$）',         rate: 52.91 },
        { id: 'p1990',  label: 'NT$1,990 大包買 20萬點券（53.07 點/NT$）',     rate: 53.07 },
        { id: 'p30k',   label: 'NT$60/120 買 3萬以下（47.62 點/NT$）',         rate: 47.62 },
        { id: 'custom', label: '自訂比值（手動輸入）',                         rate: null  },
    ];

    const SUB_TYPES_ORDER = ['Helmet', 'Earring', 'Cape', 'Gloves', 'Shoes', 'Longcoat', 'Top', 'Bottom', 'Pendant', 'Shield'];
    const COMMON_SUB_TYPES = ['Cape', 'Earring', 'Pendant'];
    const PCT_TIERS = [9, 12, 15, 18, 21, 24];

    const FALLBACK_MONSTERS_URL = '/assets/gameinfo-monsters-CXzqcEbO.json';
    const FALLBACK_ITEMS_URL = '/assets/gameinfo-items-jBXTLEe7.json';

    const CACHE_PREFIX = 'rm_dash_v131_';
    const TS_CACHE_KEY = CACHE_PREFIX + 'ts';
    const LOCALE_CACHE_KEY = CACHE_PREFIX + 'locale';
    const BOSS_CACHE_KEY = CACHE_PREFIX + 'bosses';
    const BOOK_PRICE_CACHE_KEY = CACHE_PREFIX + 'book_price';
    const BOOK_TS_CACHE_KEY = CACHE_PREFIX + 'book_ts';
    const MILEAGE_TS_CACHE_KEY = CACHE_PREFIX + 'mileage_ts';
    const RATE_KEY = CACHE_PREFIX + 'twd_to_mileage';
    const PLAN_KEY = CACHE_PREFIX + 'recharge_plan';
    const TAX_ON_KEY = CACHE_PREFIX + 'tax_enabled';
    const TAX_PCT_KEY = CACHE_PREFIX + 'tax_pct';

    const DEFAULT_TWD_TO_MILEAGE = 53.33;
    const TS_TTL_MS = 2 * 60 * 60 * 1000;         // 7天成交價快取 2 小時
    const LOCALE_TTL_MS = 24 * 60 * 60 * 1000;    // 繁中字典與BOSS清單快取 24 小時
    const BOOK_PRICE_TTL_MS = 15 * 60 * 1000;     // 技能書市價快取 15 分鐘

    const sleep = ms => new Promise(r => setTimeout(r, ms));

    // === 2. localStorage 快取工具 ===
    function loadJsonStorage(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch {
            return fallback;
        }
    }

    function saveJsonStorage(key, val) {
        try {
            localStorage.setItem(key, JSON.stringify(val));
        } catch (err) {
            console.warn('[Rebirth Market] localStorage 寫入失敗:', err);
        }
    }

    function pruneExpiredMap(storageKey, ttlMs) {
        const store = loadJsonStorage(storageKey, {});
        const now = Date.now();
        let changed = false;
        Object.keys(store).forEach(k => {
            if (!store[k] || typeof store[k].t !== 'number' || now - store[k].t > ttlMs) {
                delete store[k];
                changed = true;
            }
        });
        if (changed) saveJsonStorage(storageKey, store);
    }

    function getCachedMap(storageKey, itemKey, ttlMs) {
        const store = loadJsonStorage(storageKey, {});
        const entry = store[itemKey];
        if (!entry) return undefined;
        if (Date.now() - entry.t > ttlMs) {
            delete store[itemKey];
            saveJsonStorage(storageKey, store);
            return undefined;
        }
        return entry.v;
    }

    function setCachedMap(storageKey, itemKey, val, ttlMs) {
        const store = loadJsonStorage(storageKey, {});
        const now = Date.now();
        if (ttlMs) {
            Object.keys(store).forEach(k => {
                if (!store[k] || typeof store[k].t !== 'number' || now - store[k].t > ttlMs) {
                    delete store[k];
                }
            });
        }
        store[itemKey] = { t: now, v: val };
        saveJsonStorage(storageKey, store);
    }

    function clearAllCache() {
        localStorage.removeItem(TS_CACHE_KEY);
        localStorage.removeItem(LOCALE_CACHE_KEY);
        localStorage.removeItem(BOSS_CACHE_KEY);
        localStorage.removeItem(BOOK_PRICE_CACHE_KEY);
        localStorage.removeItem(BOOK_TS_CACHE_KEY);
        localStorage.removeItem(MILEAGE_TS_CACHE_KEY);
        localeByCode = {};
        localeByName = {};
        localeLoaded = false;
        bossListCache = null;
        bookPriceMap = {};
    }

    pruneExpiredMap(TS_CACHE_KEY, TS_TTL_MS);
    pruneExpiredMap(BOOK_PRICE_CACHE_KEY, BOOK_PRICE_TTL_MS);
    pruneExpiredMap(BOOK_TS_CACHE_KEY, TS_TTL_MS);
    pruneExpiredMap(MILEAGE_TS_CACHE_KEY, TS_TTL_MS);

    // === 3. 字典與靜態資源偵測 ===
    let localeByCode = {};
    let localeByName = {};
    let localeLoaded = false;

    function detectAssetUrls() {
        let monstersUrl = null;
        let itemsUrl = null;
        try {
            const entries = performance.getEntriesByType('resource').map(e => e.name);
            for (const n of entries) {
                if (!monstersUrl && /\/assets\/gameinfo-monsters-[^"']+\.json/.test(n)) monstersUrl = n;
                if (!itemsUrl && /\/assets\/gameinfo-items-[^"']+\.json/.test(n)) itemsUrl = n;
            }
        } catch { /* ignore */ }
        return {
            monstersUrl: monstersUrl || FALLBACK_MONSTERS_URL,
            itemsUrl: itemsUrl || FALLBACK_ITEMS_URL,
        };
    }

    function parseLocaleData(data) {
        const byCode = {};
        const byName = {};
        Object.entries(data).forEach(([k, v]) => {
            if (typeof v === 'string') { byCode[k] = v; byName[k] = v; }
            else if (v && typeof v === 'object') {
                const zh = v.zhTw || v['zh-tw'] || v['zh-TW'] || v.zh || v.zhCn;
                if (typeof zh === 'string') {
                    byCode[k] = zh; byName[k] = zh;
                    if (typeof v.ko === 'string') byName[v.ko] = zh;
                    if (typeof v.name === 'string') byName[v.name] = zh;
                }
            }
        });
        return { byCode, byName };
    }

    async function loadOfficialLocale() {
        if (localeLoaded) return;
        const cached = loadJsonStorage(LOCALE_CACHE_KEY, null);
        if (cached && Date.now() - cached.t < LOCALE_TTL_MS && cached.byName) {
            localeByCode = cached.byCode || {};
            localeByName = cached.byName;
            localeLoaded = true;
            return;
        }
        try {
            const res = await fetch('/gameinfo/name-locale.json', { credentials: 'include' });
            if (!res.ok) return;
            const data = await res.json();
            const parsed = parseLocaleData(data);
            localeByCode = parsed.byCode;
            localeByName = parsed.byName;
            localeLoaded = true;
            saveJsonStorage(LOCALE_CACHE_KEY, { t: Date.now(), byCode: localeByCode, byName: localeByName });
        } catch (err) {
            console.warn('[Rebirth Market] 官方字典載入失敗:', err);
        }
    }

    function getZhName(koName, itemCode) {
        return (itemCode && localeByCode[itemCode]) || (koName && localeByName[koName]) || koName || '未知物品';
    }

    function formatPotText(lineOrText) {
        const isObj = lineOrText && typeof lineOrText === 'object';
        const rawText = isObj ? lineOrText.text : lineOrText;
        const id = isObj ? lineOrText.id : null;
        if (!rawText && !id) return '';

        if (id && localeByCode[id]) return localeByCode[id];
        if (rawText && localeByName[rawText]) return localeByName[rawText];
        if (!rawText) return '';

        return rawText
            .replace(/올스탯/g, '全屬性')
            .replace(/물리방어력/g, '物防')
            .replace(/마법방어력/g, '魔防')
            .replace(/공격력/g, '物攻')
            .replace(/마력/g, '魔攻')
            .replace(/최대\s*HP/gi, '最大HP')
            .replace(/최대\s*MP/gi, '最大MP')
            .replace(/크리티컬\s*확률/g, '暴擊率')
            .replace(/크리티컬\s*데미지/g, '暴擊傷害')
            .replace(/보스\s*몬스터\s*공격\s*시\s*데미지/g, 'BOSS傷害')
            .replace(/몬스터\s*방어율\s*무시/g, '無視防禦')
            .replace(/방어율\s*무시/g, '無視防禦')
            .replace(/데미지/g, '總傷害')
            .replace(/명중률|명중치|명중/g, '命中')
            .replace(/회피율|회피치|회피/g, '迴避')
            .replace(/이동속도|이속/g, '移動速度')
            .replace(/점프력|점프/g, '跳躍力')
            .replace(/아이템\s*드롭률|드롭률/g, '掉寶率')
            .replace(/메소\s*획득량/g, '楓幣獲得')
            .replace(/재사용\s*대기시간\s*감소/g, '冷卻減少')
            .replace(/모든\s*스킬\s*레벨/g, '所有技能等級')
            .replace(/피격\s*시/g, '被擊中時')
            .replace(/일정\s*확률로/g, '一定機率')
            .replace(/무적시간/g, '無敵時間')
            .replace(/물약\s*회복량/g, '藥水回復')
            .replace(/HP\s*회복/gi, 'HP回復')
            .replace(/MP\s*회복/gi, 'MP回復')
            .replace(/초당/g, '每秒')
            .replace(/감소/g, '減少')
            .replace(/증가/g, '增加')
            .replace(/무시/g, '無視')
            .replace(/확률/g, '機率')
            .replace(/PK 빙결 무시/g, 'PK冰凍免疫')
            .replace(/빙결/g, '冰凍')
            .replace(/기절/g, '暈眩')
            .replace(/암흑/g, '黑暗')
            .replace(/봉인/g, '封印')
            .replace(/중독/g, '中毒')
            .replace(/초/g, '秒');
    }

    function formatYi(num) {
        if (typeof num !== 'number' || isNaN(num)) return '-';
        if (num >= 1e8) return (num / 1e8).toFixed(2) + '億';
        if (num >= 1e4) return (num / 1e4).toFixed(0) + '萬';
        return num.toLocaleString();
    }

    function formatEquipScrollAndStats(opt, subType) {
        if (!opt || typeof opt !== 'object') return { scrollHtml: '-', statsText: '-' };

        let statusPill = '';
        if (!COMMON_SUB_TYPES.includes(subType)) {
            const m1Count = opt.m1 && typeof opt.m1 === 'object' ? Object.keys(opt.m1).length : 0;
            const m2Val = opt.m2 !== undefined && opt.m2 !== null ? Number(opt.m2) : 0;
            const isProcessed = m1Count > 0 || m2Val > 0;
            statusPill = isProcessed
                ? `<span class="rm-proc-pill processed"><i class="rm-dot"></i>已加工</span>`
                : `<span class="rm-proc-pill available"><i class="rm-dot"></i>可加工</span>`;
        }

        const used = opt.e1 !== undefined && opt.e1 !== null ? Number(opt.e1) : 0;
        const max = opt.e2 !== undefined && opt.e2 !== null ? Number(opt.e2) : null;
        const rem = opt.e3 !== undefined && opt.e3 !== null ? Number(opt.e3) : 0;

        const hasScrollData = (max !== null) || (opt.e3 !== undefined && opt.e3 !== null) || (used > 0);
        const totalSlots = max !== null ? max : (used + rem);
        const failed = Math.max(0, totalSlots - used - rem);

        let scrollSection = '';
        let barHtml = '';
        if (hasScrollData) {
            const countText = totalSlots > 0 ? `${used}/${totalSlots}` : `${used}`;
            let remText = '';
            if (rem > 0) {
                remText = `<span class="rm-rem-tag">· 剩${rem}</span>`;
            } else if (totalSlots > 0 && failed > 0) {
                remText = `<span class="rm-end-tag">· 敗${failed}</span>`;
            }
            scrollSection = `<span class="rm-scroll-num">卷軸 ${countText}${remText}</span>`;

            if (totalSlots > 0) {
                const segs = [];
                for (let i = 0; i < used; i++) segs.push('<span class="rm-scroll-seg ok" style="flex:1"></span>');
                for (let i = 0; i < failed; i++) segs.push('<span class="rm-scroll-seg fail" style="flex:1"></span>');
                for (let i = 0; i < rem; i++) segs.push('<span class="rm-scroll-seg rem" style="flex:1"></span>');
                barHtml = `<div class="rm-scroll-bar" title="過 ${used} / 敗 ${failed} / 剩 ${rem}">${segs.join('')}</div>`;
            }
        }

        const scrollHtml = (statusPill || scrollSection)
            ? `
                <div class="rm-scroll-wrap">
                    <div class="rm-scroll-top">
                        ${statusPill}
                        ${scrollSection}
                    </div>
                    ${barHtml}
                </div>
            `
            : '-';

        const statDefs = [
            ['c1', '物攻'], ['c2', '魔攻'],
            ['b1', 'STR'], ['b2', 'DEX'], ['b3', 'INT'], ['b4', 'LUK'],
            ['c3', '物防'], ['c4', '魔防'],
        ];
        const parts = [];
        statDefs.forEach(([k, label]) => {
            const v = Number(opt[k]);
            if (!isNaN(v) && v > 0) parts.push(`${label}+${v}`);
        });

        return {
            scrollHtml,
            statsText: parts.length ? parts.join(' · ') : '-',
        };
    }

    function calcMainStatPct(g2Obj, statKey) {
        if (!g2Obj) return { totalPct: 0, allStatPct: 0 };
        let mainPct = 0;
        let allStatPct = 0;
        Object.values(g2Obj).forEach(line => {
            const val = line?.gr?.[statKey];
            if (typeof val === 'number') mainPct += val;

            const allVal = line?.gr?.b5;
            if (typeof allVal === 'number') {
                allStatPct += allVal;
            } else if (typeof line?.text === 'string' && /(올스탯|全屬性)\s*\+?(\d+)\s*%/.test(line.text)) {
                const m = line.text.match(/(올스탯|全屬性)\s*\+?(\d+)\s*%/);
                if (m) {
                    const parsed = Number(m[2]) || 0;
                    if (typeof val !== 'number') allStatPct += parsed;
                }
            }
        });
        return { totalPct: mainPct + allStatPct, allStatPct };
    }

    function getPctTier(totalPct) {
        if (totalPct >= 24) return 24;
        if (totalPct >= 21) return 21;
        if (totalPct >= 18) return 18;
        if (totalPct >= 15) return 15;
        if (totalPct >= 12) return 12;
        if (totalPct >= 9) return 9;
        return 0;
    }

    function calcMedian(sortedArr) {
        if (!sortedArr.length) return null;
        const mid = Math.floor(sortedArr.length / 2);
        return sortedArr.length % 2 === 0
            ? (sortedArr[mid - 1] + sortedArr[mid]) / 2
            : sortedArr[mid];
    }

    function getHeatClass(discountPct) {
        if (discountPct === null || discountPct === 0) return 'hm-flat';
        if (discountPct <= -30) return 'hm-cheap-3';
        if (discountPct <= -15) return 'hm-cheap-2';
        if (discountPct < 0) return 'hm-cheap-1';
        if (discountPct >= 30) return 'hm-exp-3';
        if (discountPct >= 15) return 'hm-exp-2';
        return 'hm-exp-1';
    }

    // === 4. 純黑極簡風格 + 行情熱力圖 + 三幣值換算 ===
    const style = document.createElement('style');
    style.textContent = `
        #rm-fab {
            position: fixed; right: 20px; bottom: 76px; z-index: 99999;
            display: inline-flex; align-items: center; gap: 8px;
            background: rgba(12, 12, 15, 0.86); color: #f4f4f5;
            backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 999px;
            padding: 6px 14px 6px 10px; font-size: 12px; font-weight: 600; letter-spacing: 0.04em;
            cursor: pointer; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.65);
            transition: all 0.18s ease;
        }
        #rm-fab:hover {
            background: rgba(20, 24, 30, 0.94);
            border-color: rgba(56, 189, 248, 0.6);
            box-shadow: 0 8px 28px rgba(0, 0, 0, 0.85), 0 0 14px rgba(56, 189, 248, 0.25);
            transform: translateY(-2px);
        }
        #rm-fab .rm-fab-icon {
            width: 24px; height: 24px; object-fit: contain;
            image-rendering: pixelated;
            transition: transform 0.2s ease;
        }
        #rm-fab:hover .rm-fab-icon { transform: scale(1.12) rotate(-6deg); }

        #rm-panel {
            position: fixed; inset: 2.5vh 2.5vw; z-index: 100000;
            background: #000000; color: #e4e4e7; border: 1px solid #222226;
            border-radius: 14px; display: none; flex-direction: column;
            box-shadow: 0 24px 64px rgba(0,0,0,0.95);
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
            overflow: hidden;
        }
        #rm-panel.open { display: flex; }

        #rm-panel ::-webkit-scrollbar { width: 6px; height: 6px; }
        #rm-panel ::-webkit-scrollbar-track { background: #000000; }
        #rm-panel ::-webkit-scrollbar-thumb { background: #27272a; border-radius: 999px; }
        #rm-panel ::-webkit-scrollbar-thumb:hover { background: #3f3f46; }

        #rm-header {
            display: flex; align-items: center; justify-content: space-between;
            padding: 12px 18px; background: #08080a; border-bottom: 1px solid #1c1c20; gap: 14px;
        }
        #rm-title { font-size: 13px; font-weight: 700; color: #fafafa; letter-spacing: 0.04em; white-space: nowrap; }
        .rm-tabs { display: flex; gap: 4px; margin-right: auto; margin-left: 8px; background: #121215; padding: 3px; border-radius: 9px; border: 1px solid #1f1f24; }
        .rm-tab-btn {
            background: transparent; color: #71717a; border: none;
            padding: 5px 14px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer;
            transition: all 0.15s ease;
        }
        .rm-tab-btn:hover { color: #d4d4d8; }
        .rm-tab-btn.active { background: #fafafa; color: #09090b; }

        .rm-header-actions { display: flex; align-items: center; gap: 10px; }
        #rm-clear-cache {
            background: #0f0f12; color: #a1a1aa; border: 1px solid #27272a;
            padding: 5px 12px; border-radius: 7px; font-size: 12px; cursor: pointer; transition: all 0.15s;
        }
        #rm-clear-cache:hover { color: #fafafa; border-color: #52525b; background: #18181b; }
        #rm-close {
            background: transparent; color: #71717a; border: none; font-size: 22px; line-height: 1;
            cursor: pointer; padding: 0 4px; transition: color 0.15s;
        }
        #rm-close:hover { color: #fafafa; }

        #rm-body { flex: 1; overflow-y: auto; padding: 16px 18px; font-size: 13px; background: #000000; }
        .rm-view { display: none; }
        .rm-view.active { display: block; }
        .rm-toolbar { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; align-items: center; }

        .rm-btn {
            background: #0e0e11; color: #d4d4d8; border: 1px solid #27272a;
            padding: 7px 14px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer;
            transition: all 0.15s ease;
        }
        .rm-btn:hover { background: #18181b; border-color: #3f3f46; color: #fafafa; }
        .rm-btn.primary { background: #fafafa; border-color: #fafafa; color: #09090b; }
        .rm-btn.primary:hover { background: #e4e4e7; border-color: #e4e4e7; }
        .rm-btn.scanning {
            background: rgba(248, 113, 113, 0.12);
            border-color: rgba(248, 113, 113, 0.5);
            color: #fca5a5;
        }
        .rm-btn.scanning:hover {
            background: rgba(248, 113, 113, 0.2);
            border-color: #f87171;
            color: #fecaca;
        }
        .rm-status-text { color: #71717a; font-size: 12px; margin-left: auto; font-variant-numeric: tabular-nums; }

        /* === 三幣值換算 & 現金道具分頁樣式 === */
        .rm-rate-grid {
            display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 16px;
        }
        .rm-kpi-card {
            background: #09090b; border: 1px solid #1e1e22; border-radius: 12px; padding: 14px 16px;
        }
        .rm-kpi-card.best { border-color: rgba(74, 222, 128, 0.45); background: #07120c; }
        .rm-kpi-label { font-size: 11px; color: #71717a; margin-bottom: 6px; letter-spacing: 0.03em; }
        .rm-kpi-value { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 20px; font-weight: 700; color: #fafafa; }
        .rm-kpi-card.best .rm-kpi-value { color: #4ade80; }
        .rm-kpi-sub { font-size: 11px; color: #a1a1aa; margin-top: 4px; }

        .rm-calc-box {
            background: #09090b; border: 1px solid #1e1e22; border-radius: 12px; padding: 16px; margin-bottom: 16px;
        }
        .rm-calc-top {
            display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 14px;
            padding-bottom: 12px; border-bottom: 1px solid #1a1a1e;
        }
        .rm-calc-grid {
            display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; align-items: end;
        }
        .rm-input-group label { display: block; font-size: 11px; color: #a1a1aa; margin-bottom: 6px; }
        .rm-input, .rm-select {
            background: #121216; color: #fafafa; border: 1px solid #27272a; border-radius: 8px;
            padding: 8px 12px; font-size: 13px; outline: none; box-sizing: border-box;
        }
        .rm-input { width: 100%; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 14px; }
        .rm-select { min-width: 260px; cursor: pointer; }
        .rm-input:focus, .rm-select:focus { border-color: #52525b; }
        .rm-tax-wrap {
            display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #d4d4d8;
            background: #121216; border: 1px solid #27272a; border-radius: 8px; padding: 5px 10px;
        }
        .rm-tax-input {
            width: 46px; background: #09090b; color: #fafafa; border: 1px solid #3f3f46;
            border-radius: 5px; padding: 2px 5px; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; text-align: center;
        }

        .rm-sec-title {
            font-size: 12px; font-weight: 700; color: #a1a1aa; letter-spacing: 0.04em;
            margin: 18px 0 8px; display: flex; align-items: center; gap: 8px;
        }
        .rm-rate-table { width: 100%; border-collapse: collapse; font-size: 13px; background: #09090b; border: 1px solid #1e1e22; border-radius: 10px; overflow: hidden; }
        .rm-rate-table th, .rm-rate-table td { padding: 12px 14px; border-bottom: 1px solid #1a1a1e; text-align: left; }
        .rm-rate-table th { background: #0e0e11; color: #a1a1aa; font-size: 12px; font-weight: 600; }
        .rm-rate-table tr.is-best { background: rgba(22, 94, 70, 0.22); }
        .rm-best-badge { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; background: #165e46; color: #86efac; margin-left: 6px; }

        /* === 純黑 BOSS 卡片牆 === */
        .rm-boss-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 14px; }
        .rm-boss-card {
            background: #09090b; border: 1px solid #1e1e22; border-radius: 12px;
            overflow: hidden; display: flex; flex-direction: column;
            transition: border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .rm-boss-card:hover { border-color: #3f3f46; box-shadow: 0 8px 28px rgba(0,0,0,0.65); }
        .rm-boss-card-head { display: flex; align-items: center; gap: 12px; padding: 14px; background: #0c0c0f; border-bottom: 1px solid #1a1a1e; }
        .rm-boss-img { width: 56px; height: 56px; object-fit: contain; background: #121216; border: 1px solid #27272a; border-radius: 10px; padding: 4px; flex-shrink: 0; }
        .rm-boss-meta { flex: 1; min-width: 0; }
        .rm-boss-name { font-size: 15px; font-weight: 700; color: #fafafa; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .rm-boss-sub { font-size: 11px; color: #71717a; margin-top: 3px; font-variant-numeric: tabular-nums; }
        .rm-boss-top-badge { text-align: right; flex-shrink: 0; background: #121215; border: 1px solid #27272a; border-radius: 8px; padding: 6px 10px; }
        .rm-boss-top-badge.empty { opacity: 0.55; }
        .rm-boss-top-label { font-size: 10px; color: #71717a; letter-spacing: 0.04em; }
        .rm-boss-top-price { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 14px; font-weight: 700; color: #4ade80; }
        .rm-boss-top-badge.empty .rm-boss-top-price { color: #71717a; }
        .rm-book-list { padding: 8px; display: flex; flex-direction: column; gap: 5px; max-height: 290px; overflow-y: auto; }
        .rm-book-item {
            display: flex; align-items: center; gap: 10px; padding: 7px 9px;
            background: #050507; border: 1px solid #18181b; border-radius: 8px;
            cursor: pointer; transition: background 0.12s ease, border-color 0.12s ease;
        }
        .rm-book-item:hover { background: #121216; border-color: #3f3f46; }
        .rm-book-icon { width: 28px; height: 28px; object-fit: contain; flex-shrink: 0; background: #121216; border-radius: 6px; padding: 2px; }
        .rm-book-info { flex: 1; min-width: 0; }
        .rm-book-title { font-size: 12px; font-weight: 600; color: #f4f4f5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .rm-book-sub { font-size: 10px; color: #71717a; margin-top: 2px; display: flex; gap: 6px; align-items: center; }
        .rm-book-price-col { text-align: right; flex-shrink: 0; }
        .rm-book-price { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; font-weight: 700; color: #f4f4f5; }
        .rm-book-diff { font-size: 10px; font-family: ui-monospace, SFMono-Regular, monospace; margin-top: 1px; }

        /* === 裝備行情熱力圖樣式 === */
        .rm-job-tabs { display: flex; gap: 22px; border-bottom: 1px solid #1c1c20; margin-bottom: 16px; align-items: center; padding-left: 4px; }
        .rm-job-tab {
            background: transparent; color: #71717a; border: none;
            padding: 10px 2px; font-size: 13px; font-weight: 600; cursor: pointer;
            border-bottom: 2px solid transparent; margin-bottom: -1px; transition: all 0.15s ease;
        }
        .rm-job-tab:hover { color: #e4e4e7; }
        .rm-job-tab.active { color: #fafafa; border-bottom-color: #f59e0b; }

        .rm-hm-card { background: #0a0a0c; border: 1px solid #1e1e22; border-radius: 10px; overflow: hidden; }
        .rm-hm-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: #0e0e11; border-bottom: 1px solid #1e1e22; }
        .rm-hm-title { font-size: 13px; font-weight: 700; color: #fafafa; }
        .rm-hm-legend { display: flex; align-items: center; gap: 8px; font-size: 11px; color: #a1a1aa; }
        .rm-hm-scale { display: flex; gap: 2px; }
        .rm-hm-scale span { width: 12px; height: 10px; display: inline-block; border-radius: 1px; }

        .rm-heatmap { width: 100%; border-collapse: collapse; table-layout: fixed; }
        .rm-heatmap th, .rm-heatmap td { border-bottom: 1px solid #1a1a1e; border-right: 1px solid #1a1a1e; padding: 0; vertical-align: middle; }
        .rm-heatmap th:last-child, .rm-heatmap td:last-child { border-right: none; }
        .rm-heatmap tbody tr:last-child td { border-bottom: none; }
        .rm-heatmap th { background: #0e0e11; color: #a1a1aa; font-size: 12px; font-weight: 600; padding: 10px 14px; text-align: right; }
        .rm-heatmap th.rm-slot-col { text-align: left; width: 100px; }
        .rm-heatmap td.rm-slot-col { background: #0e0e11; color: #e4e4e7; font-size: 13px; font-weight: 600; padding: 14px 16px; text-align: left; }
        .rm-hm-cell {
            display: flex; flex-direction: column; justify-content: center; align-items: flex-end;
            padding: 12px 14px; min-height: 58px; cursor: pointer;
            transition: filter 0.12s ease, box-shadow 0.12s ease;
        }
        .rm-hm-cell:hover { filter: brightness(1.18); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.28); }
        .rm-hm-cell.selected { box-shadow: inset 0 0 0 2px #fafafa; }
        .rm-hm-empty { text-align: right; padding: 12px 14px; color: #3f3f46; font-size: 13px; background: #0a0a0c; }

        .hm-flat    { background: #141418; }
        .hm-cheap-1 { background: #122922; }
        .hm-cheap-2 { background: #154032; }
        .hm-cheap-3 { background: #165e46; }
        .hm-exp-1   { background: #2c161a; }
        .hm-exp-2   { background: #461c22; }
        .hm-exp-3   { background: #64212a; }

        .rm-hm-price { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 15px; font-weight: 700; color: #fafafa; line-height: 1.2; }
        .rm-hm-sub { font-size: 11px; color: rgba(255,255,255,0.68); margin-top: 3px; font-variant-numeric: tabular-nums; }
        .rm-hm-sub.cheap { color: #86efac; }
        .rm-hm-sub.exp   { color: #fca5a5; }

        .rm-diff-cheap { color: #4ade80; font-family: ui-monospace, SFMono-Regular, monospace; font-weight: 600; }
        .rm-diff-exp   { color: #f87171; font-family: ui-monospace, SFMono-Regular, monospace; font-weight: 600; }
        .rm-allstat-tag { font-size: 10px; color: #a1a1aa; font-family: ui-monospace, SFMono-Regular, monospace; }

        /* === 三色分段卷軸進度條與獨立加工狀態膠囊 === */
        .rm-scroll-wrap { display: flex; flex-direction: column; gap: 5px; max-width: 215px; }
        .rm-scroll-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .rm-proc-pill {
            display: inline-flex; align-items: center; gap: 4px;
            padding: 1px 7px; border-radius: 999px; font-size: 10px; font-weight: 600; letter-spacing: 0.02em;
            white-space: nowrap;
        }
        .rm-proc-pill .rm-dot { width: 5px; height: 5px; border-radius: 999px; display: inline-block; }
        .rm-proc-pill.processed { background: #141418; color: #e4e4e7; border: 1px solid #34343c; }
        .rm-proc-pill.processed .rm-dot { background: #4ade80; box-shadow: 0 0 6px rgba(74, 222, 128, 0.6); }
        .rm-proc-pill.available { background: #0c0c0f; color: #71717a; border: 1px solid #222226; }
        .rm-proc-pill.available .rm-dot { background: transparent; border: 1px solid #52525b; }
        .rm-scroll-num { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 10px; color: #a1a1aa; white-space: nowrap; }
        .rm-rem-tag { color: #e4e4e7; font-weight: 600; margin-left: 3px; }
        .rm-end-tag { color: #71717a; margin-left: 3px; }
        .rm-scroll-bar { display: flex; gap: 2px; width: 100%; height: 3px; border-radius: 999px; overflow: hidden; }
        .rm-scroll-seg { height: 100%; border-radius: 1px; }
        .rm-scroll-seg.ok   { background: #4ade80; }
        .rm-scroll-seg.fail { background: #7f1d1d; }
        .rm-scroll-seg.rem  { background: #27272a; }
        .rm-stats-line { font-size: 11px; color: #8c8c96; margin-top: 5px; font-family: ui-monospace, SFMono-Regular, monospace; }

        #rm-detail { margin-top: 14px; padding: 14px 16px; background: #09090b; border: 1px solid #222226; border-radius: 10px; display: none; }
        #rm-detail.show { display: block; }
        .rm-detail-row { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 6px; align-items: center; }
        .rm-badge { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 10px; background: #18181b; color: #a1a1aa; border: 1px solid #27272a; margin-right: 4px; margin-bottom: 2px; }
        .rm-list-row { border-bottom: 1px solid #18181b; cursor: pointer; transition: background 0.1s; }
        .rm-list-row:hover { background: #121216; }
        .rm-list-row.active { background: #18181d; }
        .rm-mono { font-family: ui-monospace, SFMono-Regular, monospace; }
    `;
    document.head.appendChild(style);

    // === 5. 建立面板 DOM ===
    const fab = document.createElement('button');
    fab.id = 'rm-fab';
    fab.innerHTML = `<img class="rm-fab-icon" src="https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/images/bubble-fish.png" alt=""><span>市場面板</span>`;
    document.body.appendChild(fab);

    const panel = document.createElement('div');
    panel.id = 'rm-panel';
    panel.innerHTML = `
        <div id="rm-header">
            <span id="rm-title">REBIRTH MARKET · v1.5.2</span>
            <div class="rm-tabs">
                <button class="rm-tab-btn active" data-tab="boss">BOSS 技能書</button>
                <button class="rm-tab-btn" data-tab="equip">裝備矩陣</button>
                <button class="rm-tab-btn" data-tab="rate">幣值換算</button>
            </div>
            <div class="rm-header-actions">
                <button id="rm-clear-cache" title="快取會自動過期（字典/BOSS 24h · 成交價/波動 2h · 技能書 15m）">清除快取</button>
                <button id="rm-close">×</button>
            </div>
        </div>
        <div id="rm-body">
            <!-- 分頁 1：BOSS 技能書卡片牆 -->
            <div id="rm-view-boss" class="rm-view active">
                <div class="rm-toolbar">
                    <button id="rm-scan-all-bosses" class="rm-btn primary">掃描全部市價並排序</button>
                    <label style="font-size:12px; color:#a1a1aa; display:flex; align-items:center; gap:5px; cursor:pointer; user-select:none;">
                        <input type="checkbox" id="rm-hide-nosale" checked style="accent-color:#fafafa;" /> 隱藏無在售技能書
                    </label>
                    <span id="rm-boss-status" class="rm-status-text">開啟面板自動載入 BOSS 與技能書圖鑑...</span>
                </div>
                <div id="rm-boss-cards" class="rm-boss-cards"></div>
            </div>

            <!-- 分頁 2：裝備矩陣 -->
            <div id="rm-view-equip" class="rm-view">
                <div class="rm-job-tabs">
                    ${Object.entries(JOB_CONFIG).map(([k, v]) => `<button class="rm-job-tab" data-job="${k}">${v.label}</button>`).join('')}
                    <span id="rm-status" class="rm-status-text">點選上方職業開始掃描</span>
                </div>
                <div id="rm-content">
                    <p style="color:#71717a;">點擊上方任一職業，以行情熱力圖呈現職業防具與通用飾品（披風/耳環/墜飾）各 % 數最低掛價，並自動併入<strong>全屬性 %</strong>。</p>
                </div>
                <div id="rm-detail"></div>
            </div>

            <!-- 分頁 3：三幣值聯動換算 & 波動追蹤 & 現金道具 -->
            <div id="rm-view-rate" class="rm-view">
                <div class="rm-toolbar">
                    <button id="rm-scan-rate" class="rm-btn primary">重新抓取最新市價與波動</button>
                    <label class="rm-tax-wrap" title="勾選後將以賣方實拿楓幣計算匯率">
                        <input type="checkbox" id="rm-tax-toggle" style="accent-color:#4ade80;" />
                        <span>扣除手續費</span>
                        <input id="rm-tax-pct" class="rm-tax-input" type="number" step="0.5" min="0" max="50" value="5" />
                        <span>%</span>
                    </label>
                    <span id="rm-rate-status" class="rm-status-text">點擊按鈕或切換至此分頁自動掃描在售兌換券與現金道具</span>
                </div>

                <div id="rm-rate-kpis" class="rm-rate-grid"></div>

                <div class="rm-calc-box">
                    <div class="rm-calc-top">
                        <span style="font-size:12px; font-weight:600; color:#fafafa;">儲值方案</span>
                        <select id="rm-plan-select" class="rm-select">
                            ${RECHARGE_PLANS.map(p => `<option value="${p.id}">${p.label}</option>`).join('')}
                        </select>
                        <div style="display:flex; align-items:center; gap:6px;">
                            <span style="font-size:11px; color:#a1a1aa;">NT$1 ≈</span>
                            <input id="rm-rate-base" class="rm-input" style="width:92px; padding:6px 8px; font-size:13px;" type="number" step="0.01" min="0.1" />
                            <span style="font-size:11px; color:#a1a1aa;">宇宙點數</span>
                        </div>
                    </div>
                    <div class="rm-calc-grid">
                        <div class="rm-input-group">
                            <label>台幣 (NT$)</label>
                            <input id="rm-calc-twd" class="rm-input" type="number" placeholder="輸入台幣，例如 1000" />
                        </div>
                        <div class="rm-input-group">
                            <label>宇宙點數 (里程)</label>
                            <input id="rm-calc-mileage" class="rm-input" type="number" placeholder="輸入點數，例如 50000" />
                        </div>
                        <div class="rm-input-group">
                            <label id="rm-calc-meso-label">楓幣 (億)</label>
                            <input id="rm-calc-meso" class="rm-input" type="number" step="0.1" placeholder="輸入億數，例如 100" />
                        </div>
                    </div>
                </div>

                <div class="rm-sec-title">宇宙里程兌換券行情</div>
                <div id="rm-rate-table-wrap"></div>

                <div class="rm-sec-title">現金道具行情（奇幻方塊 / 每週成長禮包）</div>
                <div id="rm-cash-table-wrap"></div>
            </div>
        </div>
    `;
    document.body.appendChild(panel);

    const bossCardsEl = panel.querySelector('#rm-boss-cards');
    const bossStatusEl = panel.querySelector('#rm-boss-status');
    const hideNoSaleChk = panel.querySelector('#rm-hide-nosale');
    const scanAllBtn = panel.querySelector('#rm-scan-all-bosses');

    const contentEl = panel.querySelector('#rm-content');
    const detailEl = panel.querySelector('#rm-detail');
    const statusEl = panel.querySelector('#rm-status');
    const jobBtns = panel.querySelectorAll('.rm-job-tab[data-job]');

    const rateStatusEl = panel.querySelector('#rm-rate-status');
    const rateKpisEl = panel.querySelector('#rm-rate-kpis');
    const rateTableWrapEl = panel.querySelector('#rm-rate-table-wrap');
    const cashTableWrapEl = panel.querySelector('#rm-cash-table-wrap');
    const planSelect = panel.querySelector('#rm-plan-select');
    const rateBaseInput = panel.querySelector('#rm-rate-base');
    const taxToggle = panel.querySelector('#rm-tax-toggle');
    const taxPctInput = panel.querySelector('#rm-tax-pct');
    const calcTwdInput = panel.querySelector('#rm-calc-twd');
    const calcMileageInput = panel.querySelector('#rm-calc-mileage');
    const calcMesoInput = panel.querySelector('#rm-calc-meso');
    const calcMesoLabel = panel.querySelector('#rm-calc-meso-label');

    let bossListCache = null;
    let bookPriceMap = {};
    let currentJobScanToken = 0;
    let currentBossScanToken = 0;
    let isBossScanning = false;
    let bossAutoScannedOnce = false;
    let rateItems = [];
    let cashItems = [];
    let bestMesoPerPoint = null;
    let bestMesoPerTwd = null;

    // 還原儲值方案與手續費設定
    const savedPlan = localStorage.getItem(PLAN_KEY) || 'best';
    const savedRate = Number(localStorage.getItem(RATE_KEY));
    planSelect.value = RECHARGE_PLANS.some(p => p.id === savedPlan) ? savedPlan : 'best';
    rateBaseInput.value = (!isNaN(savedRate) && savedRate > 0) ? savedRate : DEFAULT_TWD_TO_MILEAGE;
    taxToggle.checked = localStorage.getItem(TAX_ON_KEY) === '1';
    const savedTax = Number(localStorage.getItem(TAX_PCT_KEY));
    taxPctInput.value = (!isNaN(savedTax) && savedTax >= 0 && savedTax <= 50) ? savedTax : 5;

    function getTwdToMileage() {
        const v = Number(rateBaseInput.value);
        return (!isNaN(v) && v > 0) ? v : DEFAULT_TWD_TO_MILEAGE;
    }

    function getTaxMultiplier() {
        if (!taxToggle.checked) return 1;
        const pct = Math.min(50, Math.max(0, Number(taxPctInput.value) || 0));
        return 1 - pct / 100;
    }

    function setBossScanningUI(scanning) {
        isBossScanning = scanning;
        if (scanning) {
            scanAllBtn.textContent = '停止掃描';
            scanAllBtn.classList.remove('primary');
            scanAllBtn.classList.add('scanning');
        } else {
            scanAllBtn.textContent = '掃描全部市價並排序';
            scanAllBtn.classList.remove('scanning');
            scanAllBtn.classList.add('primary');
        }
    }

    panel.querySelectorAll('.rm-tab-btn').forEach(btn => {
        btn.onclick = () => {
            panel.querySelectorAll('.rm-tab-btn').forEach(b => b.classList.remove('active'));
            panel.querySelectorAll('.rm-view').forEach(v => v.classList.remove('active'));
            btn.classList.add('active');
            panel.querySelector(`#rm-view-${btn.dataset.tab}`).classList.add('active');
            if (btn.dataset.tab === 'boss') initBossTab();
            if (btn.dataset.tab === 'rate' && !rateItems.length && !cashItems.length) scanMileageRates();
        };
    });

    fab.onclick = () => {
        panel.classList.toggle('open');
        if (panel.classList.contains('open')) {
            loadOfficialLocale();
            initBossTab().then(() => {
                if (!bossAutoScannedOnce && !isBossScanning) {
                    bossAutoScannedOnce = true;
                    scanAllBossSkillBooks();
                }
            });
        }
    };
    panel.querySelector('#rm-close').onclick = () => panel.classList.remove('open');
    panel.querySelector('#rm-clear-cache').onclick = () => {
        currentBossScanToken++;
        setBossScanningUI(false);
        clearAllCache();
        statusEl.textContent = '已清除所有 localStorage 快取';
        bossStatusEl.textContent = '已清除所有快取，重新載入中...';
        initBossTab();
    };

    scanAllBtn.onclick = () => {
        if (isBossScanning) {
            currentBossScanToken++;
            setBossScanningUI(false);
            renderBossCards();
            bossStatusEl.textContent = `已手動停止掃描 · 保留目前進度 · ${new Date().toLocaleTimeString()}`;
        } else {
            scanAllBossSkillBooks();
        }
    };

    hideNoSaleChk.onchange = () => { if (bossListCache) renderBossCards(); };

    jobBtns.forEach(btn => {
        btn.onclick = () => {
            jobBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            scanJobMatrix(btn.dataset.job);
        };
    });

    // 幣值換算互動事件
    panel.querySelector('#rm-scan-rate').onclick = () => scanMileageRates();

    planSelect.onchange = () => {
        const plan = RECHARGE_PLANS.find(p => p.id === planSelect.value);
        localStorage.setItem(PLAN_KEY, planSelect.value);
        if (plan && plan.rate !== null) {
            rateBaseInput.value = plan.rate;
            localStorage.setItem(RATE_KEY, String(plan.rate));
        }
        renderMileageRates();
        if (calcTwdInput.value) updateFromTwd();
    };

    rateBaseInput.oninput = () => {
        const v = Number(rateBaseInput.value);
        if (!isNaN(v) && v > 0) {
            localStorage.setItem(RATE_KEY, String(v));
            planSelect.value = 'custom';
            localStorage.setItem(PLAN_KEY, 'custom');
        }
        renderMileageRates();
        if (calcTwdInput.value) updateFromTwd();
    };

    taxToggle.onchange = () => {
        localStorage.setItem(TAX_ON_KEY, taxToggle.checked ? '1' : '0');
        renderMileageRates();
        if (calcTwdInput.value) updateFromTwd();
    };

    taxPctInput.oninput = () => {
        localStorage.setItem(TAX_PCT_KEY, taxPctInput.value);
        if (taxToggle.checked) {
            renderMileageRates();
            if (calcTwdInput.value) updateFromTwd();
        }
    };

    function updateFromTwd() {
        const twd = Number(calcTwdInput.value);
        if (!bestMesoPerTwd || isNaN(twd) || twd < 0 || calcTwdInput.value === '') {
            calcMileageInput.value = '';
            calcMesoInput.value = '';
            return;
        }
        const mileage = twd * getTwdToMileage();
        calcMileageInput.value = Math.round(mileage);
        calcMesoInput.value = ((twd * bestMesoPerTwd) / 1e8).toFixed(2);
    }

    function updateFromMileage() {
        const mileage = Number(calcMileageInput.value);
        if (!bestMesoPerPoint || isNaN(mileage) || mileage < 0 || calcMileageInput.value === '') {
            calcTwdInput.value = '';
            calcMesoInput.value = '';
            return;
        }
        calcTwdInput.value = Math.round(mileage / getTwdToMileage());
        calcMesoInput.value = ((mileage * bestMesoPerPoint) / 1e8).toFixed(2);
    }

    function updateFromMeso() {
        const yi = Number(calcMesoInput.value);
        if (!bestMesoPerTwd || !bestMesoPerPoint || isNaN(yi) || yi < 0 || calcMesoInput.value === '') {
            calcTwdInput.value = '';
            calcMileageInput.value = '';
            return;
        }
        const meso = yi * 1e8;
        calcTwdInput.value = Math.round(meso / bestMesoPerTwd);
        calcMileageInput.value = Math.round(meso / bestMesoPerPoint);
    }

    calcTwdInput.oninput = updateFromTwd;
    calcMileageInput.oninput = updateFromMileage;
    calcMesoInput.oninput = updateFromMeso;

    // === 6. 共用 Fetch 重試 ===
    async function fetchJsonWithRetry(url, retries = 2) {
        for (let attempt = 0; attempt <= retries; attempt++) {
            const res = await fetch(url, { credentials: 'include' });
            if (res.status === 429 && attempt < retries) {
                await sleep(1200 * (attempt + 1));
                continue;
            }
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return await res.json();
        }
        throw new Error('HTTP 429');
    }

    // === 7. 三幣值換算、7 天波動追蹤 & 現金道具模組 ===
    function parseVoucherDenomination(name) {
        const m = String(name || '').match(/([\d,]+)/);
        return m ? Number(m[1].replace(/,/g, '')) : null;
    }

    function parsePackCount(name) {
        const m = String(name || '').match(/(\d+)\s*개/);
        return m ? Number(m[1]) : 1;
    }

    async function fetchItem7DayMedian(itemCode, mainType, subType) {
        const cached = getCachedMap(MILEAGE_TS_CACHE_KEY, itemCode, TS_TTL_MS);
        if (cached !== undefined) return { ...cached, fromCache: true };

        const url = `/api/marketplace/items/stats/timeseries?itemCode=${encodeURIComponent(itemCode)}&itemMainType=${encodeURIComponent(mainType || 'CONSUME')}&itemSubType=${encodeURIComponent(subType || 'Consume')}&days=30`;
        try {
            const json = await fetchJsonWithRetry(url, 2);
            const points = json?.data?.points || [];
            const valid = points.filter(p => p.sampleCount > 0 && p.medianPrice > 0).slice(-7).map(p => p.medianPrice).sort((a, b) => a - b);
            const result = { median: calcMedian(valid), samples: points.reduce((s, p) => s + (p.sampleCount || 0), 0) };
            setCachedMap(MILEAGE_TS_CACHE_KEY, itemCode, result, TS_TTL_MS);
            return { ...result, fromCache: false };
        } catch (err) {
            return { median: null, samples: 0, error: err.message, fromCache: false };
        }
    }

    async function scanMileageRates() {
        rateStatusEl.textContent = '1/2 正在抓取宇宙里程兌換券與現金道具...';
        try {
            const mileageUrl = `/api/marketplace/items/grouped?itemName=${encodeURIComponent('유니버스마일리지')}&size=20`;
            const cubeUrl = `/api/marketplace/items/grouped?itemName=${encodeURIComponent('미라클 큐브')}&size=20`;
            const pkgUrl = `/api/marketplace/items/grouped?itemName=${encodeURIComponent('주간 성장 패키지')}&size=20`;
            const [mileageJson, cubeJson, pkgJson] = await Promise.all([
                fetchJsonWithRetry(mileageUrl, 2),
                fetchJsonWithRetry(cubeUrl, 2),
                fetchJsonWithRetry(pkgUrl, 2),
            ]);

            const rawMileage = mileageJson?.data?.items || [];
            rateItems = rawMileage
                .map(x => {
                    const denom = parseVoucherDenomination(x.itemName);
                    return denom && x.minPrice > 0 ? {
                        code: x.itemCode,
                        mainType: x.itemMainType || 'CONSUME',
                        subType: x.itemSubType || 'Consume',
                        name: getZhName(x.itemName, x.itemCode),
                        denom,
                        minPrice: x.minPrice,
                        count: x.onSaleCount || 0,
                        mesoPerPointGross: x.minPrice / denom,
                        ts: null,
                    } : null;
                })
                .filter(Boolean)
                .sort((a, b) => a.mesoPerPointGross - b.mesoPerPointGross);

            const rawCubes = (cubeJson?.data?.items || [])
                .filter(x => x && x.minPrice > 0)
                .map(x => {
                    const pack = parsePackCount(x.itemName);
                    return {
                        code: x.itemCode,
                        mainType: x.itemMainType || 'CONSUME',
                        subType: x.itemSubType || 'Cube',
                        name: getZhName(x.itemName, x.itemCode),
                        pack,
                        minPrice: x.minPrice,
                        unitPrice: x.minPrice / pack,
                        count: x.onSaleCount || 0,
                        ts: null,
                    };
                })
                .sort((a, b) => a.unitPrice - b.unitPrice);

            const rawPkgs = (pkgJson?.data?.items || [])
                .filter(x => x && x.minPrice > 0)
                .map(x => ({
                    code: x.itemCode,
                    mainType: x.itemMainType || 'CONSUME',
                    subType: x.itemSubType || 'Consume',
                    name: getZhName(x.itemName, x.itemCode),
                    pack: 1,
                    minPrice: x.minPrice,
                    unitPrice: x.minPrice,
                    count: x.onSaleCount || 0,
                    ts: null,
                }))
                .sort((a, b) => a.unitPrice - b.unitPrice);

            cashItems = [...rawCubes, ...rawPkgs];

            renderMileageRates();

            const allToFetch = [...rateItems, ...cashItems];
            for (let i = 0; i < allToFetch.length; i++) {
                const target = allToFetch[i];
                rateStatusEl.textContent = `2/2 查詢 7 天成交波動 (${i + 1}/${allToFetch.length})...`;
                target.ts = await fetchItem7DayMedian(target.code, target.mainType, target.subType);
                renderMileageRates();
                if (!target.ts.fromCache) await sleep(90);
            }
            rateStatusEl.textContent = `完成 · 里程券 ${rateItems.length} 種 / 現金道具 ${cashItems.length} 項 · ${new Date().toLocaleTimeString()}`;
        } catch (err) {
            rateStatusEl.textContent = `抓取失敗: ${err.message}`;
        }
    }

    function formatWaveBadge(minPrice, ts) {
        if (!ts) return `<span style="color:#71717a;">讀取中...</span>`;
        if (ts.error) return `<span style="color:#f87171;">${ts.error}</span>`;
        if (!ts.median) return `<span style="color:#52525b;">無 7 天紀錄</span>`;
        const pct = ((minPrice - ts.median) / ts.median) * 100;
        const absPct = Math.abs(pct).toFixed(1);
        if (pct < -0.1) return `<span class="rm-diff-cheap">便宜 -${absPct}%</span>`;
        if (pct > 0.1) return `<span class="rm-diff-exp">漲價 +${absPct}%</span>`;
        return `<span style="color:#a1a1aa;">平盤 0.0%</span>`;
    }

    function renderMileageRates() {
        const taxMul = getTaxMultiplier();
        const isNet = taxToggle.checked;
        calcMesoLabel.textContent = isNet ? `楓幣 (億 · 已扣 ${taxPctInput.value}% 稅)` : '楓幣 (億)';

        if (!rateItems.length) {
            rateKpisEl.innerHTML = '';
            rateTableWrapEl.innerHTML = `<p style="color:#71717a;">目前交易所沒有在售的宇宙里程兌換券。</p>`;
            bestMesoPerPoint = null;
            bestMesoPerTwd = null;
        } else {
            const twdToMileage = getTwdToMileage();
            const best = rateItems[0];
            bestMesoPerPoint = best.mesoPerPointGross * taxMul;
            bestMesoPerTwd = bestMesoPerPoint * twdToMileage;
            const twdPerYi = 1e8 / bestMesoPerTwd;

            const bestWave = formatWaveBadge(best.minPrice, best.ts);
            const bestMedianTxt = best.ts?.median ? `7天均價 ${formatYi(best.ts.median)}` : '正在查詢波動...';

            rateKpisEl.innerHTML = `
                <div class="rm-kpi-card best">
                    <div class="rm-kpi-label">目前最划算面額${isNet ? ' (扣稅實拿)' : ''}</div>
                    <div class="rm-kpi-value">${best.denom.toLocaleString()} 點</div>
                    <div class="rm-kpi-sub">最低 ${formatYi(best.minPrice)} · 在售 ${best.count} 筆</div>
                </div>
                <div class="rm-kpi-card">
                    <div class="rm-kpi-label">當前比值 (1 億楓幣 ≈ 台幣)</div>
                    <div class="rm-kpi-value">NT$ ${twdPerYi.toFixed(2)}</div>
                    <div class="rm-kpi-sub">1 台幣 ≈ ${formatYi(bestMesoPerTwd)}</div>
                </div>
                <div class="rm-kpi-card">
                    <div class="rm-kpi-label">里程 7 天價格波動</div>
                    <div class="rm-kpi-value" style="font-size:18px;">${bestWave}</div>
                    <div class="rm-kpi-sub">${bestMedianTxt}</div>
                </div>
            `;

            const rows = rateItems.map((it, idx) => {
                const effMesoPerPoint = it.mesoPerPointGross * taxMul;
                const mesoPer1k = effMesoPerPoint * 1000;
                const twdCost = it.denom / twdToMileage;
                const yiPerTwd = (effMesoPerPoint * twdToMileage) / 1e8;
                const twdPerYiRow = 1e8 / (effMesoPerPoint * twdToMileage);
                const medianTxt = it.ts?.median ? formatYi(it.ts.median) : '-';
                return `
                    <tr class="${idx === 0 ? 'is-best' : ''}">
                        <td style="font-weight:600; color:#fafafa;">${it.name}${idx === 0 ? '<span class="rm-best-badge">最划算</span>' : ''}</td>
                        <td class="rm-mono">${it.count} 筆</td>
                        <td class="rm-mono" style="color:${idx === 0 ? '#4ade80' : '#f4f4f5'}; font-weight:700;">${formatYi(it.minPrice)}</td>
                        <td class="rm-mono">${medianTxt}</td>
                        <td>${formatWaveBadge(it.minPrice, it.ts)}</td>
                        <td class="rm-mono">${formatYi(mesoPer1k)}</td>
                        <td class="rm-mono">NT$ ${twdPerYiRow.toFixed(2)}<div style="font-size:10px; color:#71717a;">1NT$=${yiPerTwd.toFixed(2)}億 · 單張NT$${twdCost.toFixed(0)}</div></td>
                    </tr>
                `;
            }).join('');

            rateTableWrapEl.innerHTML = `
                <table class="rm-rate-table">
                    <thead>
                        <tr>
                            <th>兌換券面額</th>
                            <th>在售</th>
                            <th>最低掛價</th>
                            <th>7天中位數</th>
                            <th>波動狀態</th>
                            <th>每 1,000 點 ≈ 楓幣${isNet ? ' (實拿)' : ''}</th>
                            <th>折合 1 億台幣成本</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            `;
        }

        // 渲染現金道具行情（奇幻方塊 / 每週成長禮包）
        if (!cashItems.length) {
            cashTableWrapEl.innerHTML = `<p style="color:#71717a;">目前交易所沒有在售的奇幻方塊或每週成長禮包。</p>`;
        } else {
            const cashRows = cashItems.map(it => {
                const medianTxt = it.ts?.median ? formatYi(it.ts.median) : '-';
                const netMeso = it.unitPrice * taxMul;
                const unitSuffix = it.subType === 'Cube' ? ' / 顆' : ' / 份';
                const twdUnitTxt = bestMesoPerTwd
                    ? `NT$ ${(netMeso / bestMesoPerTwd).toFixed(2)}${unitSuffix}`
                    : '-';
                const packNote = it.pack > 1 ? `（單顆 ${formatYi(it.unitPrice)}）` : '';
                return `
                    <tr>
                        <td style="font-weight:600; color:#fafafa;">${it.name}</td>
                        <td class="rm-mono">${it.count} 筆</td>
                        <td class="rm-mono" style="color:#f4f4f5; font-weight:700;">${formatYi(it.minPrice)}<span style="font-size:11px; color:#a1a1aa; font-weight:400;">${packNote}</span></td>
                        <td class="rm-mono">${medianTxt}</td>
                        <td>${formatWaveBadge(it.minPrice, it.ts)}</td>
                        <td class="rm-mono" style="color:#4ade80; font-weight:700;">${twdUnitTxt}</td>
                    </tr>
                `;
            }).join('');

            cashTableWrapEl.innerHTML = `
                <table class="rm-rate-table">
                    <thead>
                        <tr>
                            <th>道具名稱</th>
                            <th>在售</th>
                            <th>最低掛價</th>
                            <th>7天中位數</th>
                            <th>波動狀態</th>
                            <th>折合台幣單價${isNet ? ' (扣稅後)' : ''}</th>
                        </tr>
                    </thead>
                    <tbody>${cashRows}</tbody>
                </table>
            `;
        }
    }

    // === 8. BOSS 卡片牆模組 ===
    async function initBossTab() {
        if (bossListCache) { renderBossCards(); return; }

        const cached = loadJsonStorage(BOSS_CACHE_KEY, null);
        if (cached && Date.now() - cached.t < LOCALE_TTL_MS && Array.isArray(cached.list) && cached.list.length > 0) {
            bossListCache = cached.list;
            hydrateBookPricesFromCache();
            renderBossCards();
            bossStatusEl.textContent = `已載入 ${bossListCache.length} 隻 BOSS [快取] · 自動掃描最新市價中...`;
            return;
        }

        bossStatusEl.textContent = '正在載入官網怪物與物品圖鑑...';
        try {
            const { monstersUrl, itemsUrl } = detectAssetUrls();
            const [monstersJson, itemsJson] = await Promise.all([
                fetchJsonWithRetry(monstersUrl, 1),
                fetchJsonWithRetry(itemsUrl, 1),
            ]);
            const rawMonsters = Array.isArray(monstersJson) ? monstersJson : (monstersJson.monsters || monstersJson.data || Object.values(monstersJson));
            const rawItems = Array.isArray(itemsJson) ? itemsJson : (itemsJson.items || itemsJson.data || Object.values(itemsJson));

            const masteryBookMap = new Map();
            rawItems.forEach(item => {
                if (item && item.catType === 'MasteryBook' && item.itemId) {
                    const zhName = item.loc?.zhTw || item.loc?.zhCn || item.name || item.itemId;
                    const jobsArr = Array.isArray(item.jobs) ? item.jobs : [];
                    masteryBookMap.set(item.itemId, {
                        itemId: item.itemId, name: zhName, img: item.img || '',
                        jobsText: jobsArr.map(j => JOB_ZH[j] || j).join('/'),
                    });
                }
            });

            const bosses = [];
            rawMonsters.forEach(m => {
                if (!m || !m.boss || !Array.isArray(m.drops)) return;
                const skillBooks = [];
                const seen = new Set();
                m.drops.forEach(d => {
                    if (!d.itemId || seen.has(d.itemId)) return;
                    const book = masteryBookMap.get(d.itemId);
                    if (book) { seen.add(d.itemId); skillBooks.push(book); }
                });
                if (skillBooks.length > 0) {
                    bosses.push({
                        monsterId: m.monsterId,
                        name: m.loc?.zhTw || m.loc?.zhCn || m.name || '未知BOSS',
                        level: m.level || 0, img: m.img || '', books: skillBooks,
                    });
                }
            });

            bosses.sort((a, b) => b.level - a.level);
            bossListCache = bosses;
            saveJsonStorage(BOSS_CACHE_KEY, { t: Date.now(), list: bosses });
            hydrateBookPricesFromCache();
            renderBossCards();
            bossStatusEl.textContent = `共載入 ${bosses.length} 隻 BOSS · 正在背景掃描市價...`;
        } catch (err) {
            bossStatusEl.textContent = `載入失敗: ${err.message}`;
        }
    }

    function hydrateBookPricesFromCache() {
        if (!bossListCache) return;
        bossListCache.forEach(boss => {
            boss.books.forEach(book => {
                const p = getCachedMap(BOOK_PRICE_CACHE_KEY, book.itemId, BOOK_PRICE_TTL_MS);
                const t = getCachedMap(BOOK_TS_CACHE_KEY, book.itemId, TS_TTL_MS);
                if (p !== undefined) {
                    bookPriceMap[book.itemId] = { ...p, ts: t ? { ...t, fromCache: true } : null };
                }
            });
        });
    }

    async function fetchSkillBookPrice(itemId, retries = 2) {
        const cached = getCachedMap(BOOK_PRICE_CACHE_KEY, itemId, BOOK_PRICE_TTL_MS);
        if (cached !== undefined) return { ...cached, fromCache: true };

        const url = `/api/marketplace/items/grouped/options?itemCode=${encodeURIComponent(itemId)}&itemMainType=CONSUME&itemSubType=Consume&size=100`;
        try {
            const json = await fetchJsonWithRetry(url, retries);
            const items = json?.data?.items || [];
            const prices = items.map(x => x.minPrice).filter(p => typeof p === 'number' && p > 0).sort((a, b) => a - b);
            const result = {
                minPrice: prices.length ? prices[0] : null,
                count: items.reduce((sum, x) => sum + (typeof x.onSaleCount === 'number' ? x.onSaleCount : 1), 0),
            };
            setCachedMap(BOOK_PRICE_CACHE_KEY, itemId, result, BOOK_PRICE_TTL_MS);
            return { ...result, fromCache: false };
        } catch (err) {
            return { minPrice: null, count: 0, error: err.message, fromCache: false };
        }
    }

    async function fetchSkillBook7DayMedian(itemId, retries = 2) {
        const cached = getCachedMap(BOOK_TS_CACHE_KEY, itemId, TS_TTL_MS);
        if (cached !== undefined) return { ...cached, fromCache: true };

        const url = `/api/marketplace/items/stats/timeseries?itemCode=${encodeURIComponent(itemId)}&itemMainType=CONSUME&itemSubType=Consume&days=30`;
        try {
            const json = await fetchJsonWithRetry(url, retries);
            const points = json?.data?.points || [];
            const valid = points.filter(p => p.sampleCount > 0 && p.medianPrice > 0).slice(-7).map(p => p.medianPrice).sort((a, b) => a - b);
            const result = { median: calcMedian(valid), samples: points.reduce((s, p) => s + (p.sampleCount || 0), 0) };
            setCachedMap(BOOK_TS_CACHE_KEY, itemId, result, TS_TTL_MS);
            return { ...result, fromCache: false };
        } catch (err) {
            return { median: null, samples: 0, error: err.message, fromCache: false };
        }
    }

    async function scanAllBossSkillBooks() {
        if (!bossListCache) await initBossTab();
        if (!bossListCache || !bossListCache.length) return;

        const myToken = ++currentBossScanToken;
        setBossScanningUI(true);

        const uniqueBookIds = new Set();
        bossListCache.forEach(boss => boss.books.forEach(b => uniqueBookIds.add(b.itemId)));
        const ids = Array.from(uniqueBookIds);

        try {
            for (let i = 0; i < ids.length; i++) {
                if (myToken !== currentBossScanToken) return;
                const itemId = ids[i];
                bossStatusEl.textContent = `掃描技能書市價 (${i + 1}/${ids.length})`;
                const p = await fetchSkillBookPrice(itemId);
                if (myToken !== currentBossScanToken) return;
                const t = getCachedMap(BOOK_TS_CACHE_KEY, itemId, TS_TTL_MS);
                bookPriceMap[itemId] = { ...p, ts: t ? { ...t, fromCache: true } : null };

                if (!p.fromCache) {
                    if ((i + 1) % 8 === 0 || i === ids.length - 1) renderBossCards();
                    await sleep(90);
                }
            }
            if (myToken === currentBossScanToken) {
                renderBossCards();
                bossStatusEl.textContent = `完成 · 已依最高價排序 ${bossListCache.length} 隻 BOSS（共 ${ids.length} 本不重複技能書）· ${new Date().toLocaleTimeString()}`;
            }
        } finally {
            if (myToken === currentBossScanToken) setBossScanningUI(false);
        }
    }

    function formatShortDiff(minPrice, ts) {
        if (!ts) return minPrice ? `<span style="color:#71717a;">點查比價</span>` : '';
        if (ts.error) return `<span style="color:#f87171;">${ts.error}</span>`;
        if (!minPrice || !ts.median) return `<span style="color:#52525b;">無成交</span>`;
        const pct = Math.round(((minPrice - ts.median) / ts.median) * 100);
        if (pct < 0) return `<span class="rm-diff-cheap">便宜 ${Math.abs(pct)}%</span>`;
        if (pct > 0) return `<span class="rm-diff-exp">溢價 +${pct}%</span>`;
        return `<span style="color:#a1a1aa;">平價 0%</span>`;
    }

    function renderBossCards() {
        if (!bossListCache) return;
        const hideNoSale = hideNoSaleChk.checked;

        const cardsData = bossListCache.map(boss => {
            const books = boss.books
                .map(b => {
                    const p = bookPriceMap[b.itemId] || {};
                    return { ...b, minPrice: p.minPrice ?? null, count: p.count ?? 0, ts: p.ts ?? null, error: p.error ?? null };
                })
                .filter(b => !(hideNoSale && b.minPrice === null))
                .sort((a, b) => (b.minPrice || 0) - (a.minPrice || 0));

            const topPrice = books.length && books[0].minPrice ? books[0].minPrice : 0;
            return { ...boss, displayBooks: books, topPrice };
        });

        const visibleCards = cardsData
            .filter(c => c.displayBooks.length > 0 || !hideNoSale)
            .sort((a, b) => b.topPrice - a.topPrice || b.level - a.level);

        if (!visibleCards.length) {
            bossCardsEl.innerHTML = `<p style="color:#71717a;">目前沒有符合條件的 BOSS 技能書（請點「掃描全部市價並排序」或取消勾選「隱藏無在售技能書」）。</p>`;
            return;
        }

        bossCardsEl.innerHTML = visibleCards.map(boss => {
            const booksHtml = boss.displayBooks.map(b => {
                const priceText = b.minPrice ? formatYi(b.minPrice) : (b.error ? '錯誤' : '無在售');
                const priceColor = b.minPrice >= 1e8 ? '#4ade80' : (b.minPrice ? '#f4f4f5' : '#52525b');
                const iconHtml = b.img ? `<img class="rm-book-icon" src="${b.img}" loading="lazy" alt="">` : '';
                return `
                    <div class="rm-book-item" data-id="${b.itemId}">
                        ${iconHtml}
                        <div class="rm-book-info">
                            <div class="rm-book-title" title="${b.name}">${b.name}</div>
                            <div class="rm-book-sub">
                                ${b.jobsText ? `<span class="rm-badge">${b.jobsText}</span>` : ''}
                                <span>在售 ${b.count} 筆</span>
                            </div>
                        </div>
                        <div class="rm-book-price-col">
                            <div class="rm-book-price" style="color:${priceColor};">${priceText}</div>
                            <div class="rm-book-diff">${formatShortDiff(b.minPrice, b.ts)}</div>
                        </div>
                    </div>
                `;
            }).join('');

            const bossImgHtml = boss.img ? `<img class="rm-boss-img" src="${boss.img}" loading="lazy" alt="${boss.name}">` : '';
            const hasTop = boss.topPrice > 0;
            return `
                <div class="rm-boss-card">
                    <div class="rm-boss-card-head">
                        ${bossImgHtml}
                        <div class="rm-boss-meta">
                            <div class="rm-boss-name">${boss.name}</div>
                            <div class="rm-boss-sub">Lv.${boss.level} · 掉落 ${boss.displayBooks.length} 本</div>
                        </div>
                        <div class="rm-boss-top-badge ${hasTop ? '' : 'empty'}">
                            <div class="rm-boss-top-label">最高價</div>
                            <div class="rm-boss-top-price">${hasTop ? formatYi(boss.topPrice) : '-'}</div>
                        </div>
                    </div>
                    <div class="rm-book-list">${booksHtml}</div>
                </div>
            `;
        }).join('');

        bossCardsEl.querySelectorAll('.rm-book-item').forEach(el => {
            el.onclick = async () => {
                const itemId = el.dataset.id;
                const entry = bookPriceMap[itemId];
                if (!entry || !entry.minPrice) return;
                const diffEls = bossCardsEl.querySelectorAll(`.rm-book-item[data-id="${itemId}"] .rm-book-diff`);
                diffEls.forEach(d => d.innerHTML = `<span style="color:#71717a;">查詢中...</span>`);
                const ts = await fetchSkillBook7DayMedian(itemId);
                entry.ts = ts;
                const html = formatShortDiff(entry.minPrice, ts);
                diffEls.forEach(d => d.innerHTML = html);
            };
        });
    }

    // === 9. 裝備熱力圖 API 與流程 ===
    async function fetchGroupedByJob(jobOpt, optCode, minPct, maxPages = 5) {
        let allItems = [];
        let cursor = null;
        for (let page = 0; page < maxPages; page++) {
            const optionParam = `${jobOpt},${optCode}:${minPct}:`;
            let url = `/api/marketplace/items/grouped?itemCategory=EQUIPMENT_ARMOUR&size=20&option=${encodeURIComponent(optionParam)}`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            const json = await fetchJsonWithRetry(url, 2);
            allItems = allItems.concat(json?.data?.items || []);
            if (!json?.data?.hasNext || !json?.data?.nextCursor) break;
            cursor = json.data.nextCursor;
            await sleep(100);
        }
        return allItems;
    }

    async function fetchGroupedCommon(subType, optCode, minPct, maxPages = 3) {
        let allItems = [];
        let cursor = null;
        for (let page = 0; page < maxPages; page++) {
            const optionParam = `${optCode}:${minPct}:`;
            let url = `/api/marketplace/items/grouped?itemMainType=ACCESSORY&itemSubType=${encodeURIComponent(subType)}&size=20&option=${encodeURIComponent(optionParam)}`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            try {
                const json = await fetchJsonWithRetry(url, 1);
                allItems = allItems.concat(json?.data?.items || []);
                if (!json?.data?.hasNext || !json?.data?.nextCursor) break;
                cursor = json.data.nextCursor;
                await sleep(100);
            } catch { break; }
        }
        return allItems;
    }

    async function fetchOptions(itemCode, itemMainType, subType, optCode, minPct, retries = 1) {
        const mainType = itemMainType || 'ACCESSORY';
        const url = `/api/marketplace/items/grouped/options?itemCode=${encodeURIComponent(itemCode)}&itemMainType=${encodeURIComponent(mainType)}&itemSubType=${encodeURIComponent(subType)}&size=100&option=${optCode}:${minPct}:`;
        try {
            const json = await fetchJsonWithRetry(url, retries);
            return json?.data?.items || [];
        } catch { return []; }
    }

    function normalizeG2Line(line) {
        const out = {};
        ['go', 'gr', 'ge'].forEach(type => {
            if (line && line[type] && typeof line[type] === 'object') {
                const sub = {};
                Object.keys(line[type]).sort().forEach(k => { sub[k] = String(line[type][k]); });
                out[type] = sub;
            }
        });
        if (line?.id !== undefined) out.id = String(line.id);
        if (line?.text !== undefined) out.text = String(line.text);
        return out;
    }

    async function fetch7DayMedianOnDemand(listing, retries = 2) {
        const opt = listing.itemOption || {};
        const g2Keys = Object.keys(opt.g2 || {}).sort((a, b) => Number(a) - Number(b));
        const g2Arr = g2Keys.map(k => normalizeG2Line(opt.g2[k]));
        const cacheKey = `${listing.itemCode}_${opt.g1 || ''}_${JSON.stringify(g2Arr.map(x => x.id))}`;
        const cached = getCachedMap(TS_CACHE_KEY, cacheKey, TS_TTL_MS);
        if (cached !== undefined) return { ...cached, fromCache: true };

        const params = new URLSearchParams({
            itemCode: listing.itemCode, itemMainType: listing.itemMainType, itemSubType: listing.itemSubType, days: '30',
        });
        ['c3', 'c4', 'b3', 'e1', 'e2', 'e3', 'g1'].forEach(k => {
            if (opt[k] !== undefined && opt[k] !== null) params.append(`extra[${k}]`, String(opt[k]));
        });
        if (g2Arr.length > 0) params.append('extra[g2]', JSON.stringify(g2Arr));

        const url = `/api/marketplace/items/stats/timeseries?${params.toString()}`;
        try {
            const json = await fetchJsonWithRetry(url, retries);
            const points = json?.data?.points || [];
            const valid = points.filter(p => p.sampleCount > 0 && p.medianPrice > 0).slice(-7).map(p => p.medianPrice).sort((a, b) => a - b);
            const result = {
                median: calcMedian(valid),
                samples: points.reduce((s, p) => s + (p.sampleCount || 0), 0),
                basis: json?.data?.priceBasis || null,
            };
            setCachedMap(TS_CACHE_KEY, cacheKey, result, TS_TTL_MS);
            return { ...result, fromCache: false };
        } catch (err) {
            return { median: null, basis: null, error: err.message, fromCache: false };
        }
    }

    async function scanJobMatrix(jobKey) {
        const myToken = ++currentJobScanToken;
        const cfg = JOB_CONFIG[jobKey];
        detailEl.classList.remove('show');
        statusEl.textContent = '0/3 正在載入官網繁中字典...';

        try {
            await loadOfficialLocale();
            if (myToken !== currentJobScanToken) return;

            statusEl.textContent = `1/3 正在抓取 ${cfg.label} 職業防具清單...`;
            const jobGroups = await fetchGroupedByJob(cfg.jobOpt, cfg.optCode, 9, 5);
            if (myToken !== currentJobScanToken) return;

            let commonGroups = [];
            for (const st of COMMON_SUB_TYPES) {
                if (myToken !== currentJobScanToken) return;
                statusEl.textContent = `1/3 補抓通用部位: ${SUB_TYPE_ZH[st] || st}...`;
                commonGroups = commonGroups.concat(await fetchGroupedCommon(st, cfg.optCode, 9, 3));
                await sleep(100);
            }

            const groupMap = new Map();
            [...jobGroups, ...commonGroups].forEach(g => {
                if (g && g.itemCode && !groupMap.has(g.itemCode)) groupMap.set(g.itemCode, g);
            });
            const allGroups = Array.from(groupMap.values());
            const buckets = {};
            SUB_TYPES_ORDER.forEach(st => { buckets[st] = {}; });

            for (let i = 0; i < allGroups.length; i++) {
                if (myToken !== currentJobScanToken) return;
                const g = allGroups[i];
                statusEl.textContent = `2/3 展開掛單 (${i + 1}/${allGroups.length}): ${getZhName(g.itemName, g.itemCode)}`;
                const items = await fetchOptions(g.itemCode, g.itemMainType, g.itemSubType, cfg.optCode, 9);
                items.forEach(item => {
                    const st = item.itemSubType;
                    if (!buckets[st]) buckets[st] = {};
                    const { totalPct, allStatPct } = calcMainStatPct(item.itemOption?.g2, cfg.statKey);
                    const tier = getPctTier(totalPct);
                    if (tier === 0 || !item.minPrice) return;
                    if (!buckets[st][tier]) buckets[st][tier] = [];
                    buckets[st][tier].push({
                        ...item, totalPct, allStatPct, tier,
                        zhName: getZhName(item.itemName, item.itemCode),
                        potLines: Object.values(item.itemOption?.g2 || {}).map(l => formatPotText(l)).filter(Boolean),
                    });
                });
                await sleep(100);
            }

            if (myToken !== currentJobScanToken) return;
            const matrix = {};
            let cellCount = 0;
            Object.entries(buckets).forEach(([st, tiers]) => {
                matrix[st] = {};
                Object.entries(tiers).forEach(([tier, list]) => {
                    if (!list.length) return;
                    list.sort((a, b) => a.minPrice - b.minPrice);
                    const cheapest = list[0];
                    const prices = list.map(x => x.minPrice);
                    const listingMedian = prices.length >= 2 ? calcMedian(prices) : null;
                    const discountPct = (listingMedian && listingMedian > 0)
                        ? Math.round(((cheapest.minPrice - listingMedian) / listingMedian) * 100)
                        : null;
                    matrix[st][tier] = { ...cheapest, allListings: list, listingMedian, listingCount: prices.length, discountPct };
                    cellCount++;
                });
            });
            renderMatrix(matrix, cfg.short);
            statusEl.textContent = `完成 · ${cfg.label} 共統計 ${cellCount} 個區間 · ${new Date().toLocaleTimeString()}`;
        } catch (err) {
            if (myToken === currentJobScanToken) statusEl.textContent = `掃描失敗: ${err.message}`;
        }
    }

    async function loadTsIntoDetail(item) {
        const tsEl = detailEl.querySelector('#rm-ts-result');
        const nameEl = detailEl.querySelector('#rm-selected-name');
        if (nameEl) {
            const allNote = item.allStatPct > 0 ? ` (含全屬 ${item.allStatPct}%)` : '';
            nameEl.innerHTML = `${item.zhName} <span style="color:#e4e4e7; margin-left:6px; font-weight:500;">主屬 ${item.totalPct}%${allNote} · 掛價 ${formatYi(item.minPrice)}</span>`;
        }
        if (tsEl) tsEl.innerHTML = `<span style="color:#71717a;">正在查詢 ${item.zhName} 的 7 天成交價...</span>`;
        const ts = await fetch7DayMedianOnDemand(item);
        if (!tsEl) return;
        if (ts.error) tsEl.innerHTML = `7天成交查詢失敗：<span style="color:#f87171;">${ts.error}</span>`;
        else if (ts.median) {
            const cacheTag = ts.fromCache ? ' [快取]' : '';
            const basisTag = ts.basis === 'POTENTIAL_GRADE' ? '（註：官方按潛能等級混算，僅供參考）' : '';
            tsEl.innerHTML = `7天成交中位數：<strong class="rm-mono" style="color:#fafafa;">${formatYi(ts.median)}</strong>（30天共 ${ts.samples} 筆${cacheTag}）<span style="color:#71717a; font-size:11px;"> ${basisTag}</span>`;
        } else tsEl.innerHTML = `7天成交中位數：<span style="color:#71717a;">無成交紀錄${ts.fromCache ? ' [快取]' : ''}</span>`;
    }

    function showCellDetail(entry, cellEl) {
        panel.querySelectorAll('.rm-hm-cell.selected').forEach(el => el.classList.remove('selected'));
        cellEl.classList.add('selected');
        const median = entry.listingMedian;

        const listRows = (entry.allListings || []).map((item, idx) => {
            const pots = item.potLines.map(t => `<span class="rm-badge">${t}</span>`).join('');
            const allNote = item.allStatPct > 0 ? `<div class="rm-allstat-tag">含全${item.allStatPct}%</div>` : '';
            const { scrollHtml, statsText } = formatEquipScrollAndStats(item.itemOption, item.itemSubType);

            let diffBadge = '';
            if (median && median > 0) {
                const pct = Math.round(((item.minPrice - median) / median) * 100);
                if (pct < 0) diffBadge = ` <span class="rm-diff-cheap" style="font-size:11px;">(便宜 ${Math.abs(pct)}%)</span>`;
                else if (pct > 0) diffBadge = ` <span class="rm-diff-exp" style="font-size:11px;">(貴 +${pct}%)</span>`;
                else diffBadge = ` <span style="color:#71717a; font-size:11px;">(0%)</span>`;
            }

            return `
                <tr class="rm-list-row ${idx === 0 ? 'active' : ''}" data-idx="${idx}">
                    <td style="padding:10px 8px; color:#71717a;">#${idx + 1}</td>
                    <td style="padding:10px 8px; font-weight:600; color:#f4f4f5;">${item.zhName}</td>
                    <td style="padding:10px 8px;" class="rm-mono">${item.totalPct}%${allNote}</td>
                    <td style="padding:10px 8px;">
                        ${scrollHtml}
                        <div class="rm-stats-line">${statsText}</div>
                    </td>
                    <td style="padding:10px 8px;">${pots || '-'}</td>
                    <td style="padding:10px 8px; font-weight:700; color:${idx === 0 ? '#4ade80' : '#e4e4e7'}; white-space:nowrap;" class="rm-mono">${formatYi(item.minPrice)}${diffBadge}</td>
                </tr>
            `;
        }).join('');

        detailEl.classList.add('show');
        detailEl.innerHTML = `
            <div style="font-weight:700; font-size:14px; color:#fafafa;">
                ${SUB_TYPE_ZH[entry.itemSubType] || entry.itemSubType} · ${entry.tier}% 區間 — <span id="rm-selected-name"></span>
            </div>
            <div class="rm-detail-row" style="font-size:13px; margin-bottom:10px; color:#a1a1aa;">
                <span>同區間在售中位數：<strong class="rm-mono" style="color:#fafafa;">${entry.listingMedian ? formatYi(entry.listingMedian) : '樣本不足'}</strong> (${entry.listingCount} 筆在售)</span>
                <span id="rm-ts-result"></span>
            </div>
            <div style="margin-top:8px; border-top:1px solid #1c1c20; padding-top:8px; max-height:300px; overflow-y:auto;">
                <div style="font-size:12px; color:#71717a; margin-bottom:6px;">同區間所有在售裝備（點擊任意一列查詢 7 天成交價）：</div>
                <table style="width:100%; border-collapse:collapse; font-size:12px; text-align:left;">
                    <thead>
                        <tr style="color:#71717a; border-bottom:1px solid #27272a;">
                            <th style="padding:6px 8px; width:40px;">#</th>
                            <th style="padding:6px 8px; width:135px;">裝備名稱</th>
                            <th style="padding:6px 8px; width:65px;">主屬%</th>
                            <th style="padding:6px 8px; width:245px;">加工狀態 / 卷軸 / 屬性</th>
                            <th style="padding:6px 8px;">三排潛能</th>
                            <th style="padding:6px 8px; width:155px;">掛單價</th>
                        </tr>
                    </thead>
                    <tbody>${listRows}</tbody>
                </table>
            </div>
        `;
        loadTsIntoDetail(entry.allListings[0]);
        detailEl.querySelectorAll('.rm-list-row').forEach(row => {
            row.onclick = () => {
                detailEl.querySelectorAll('.rm-list-row').forEach(r => r.classList.remove('active'));
                row.classList.add('active');
                const item = entry.allListings[Number(row.dataset.idx)];
                if (item) loadTsIntoDetail(item);
            };
        });
    }

    function renderMatrix(matrix, jobShortTitle) {
        const activeSubTypes = SUB_TYPES_ORDER.filter(st => Object.keys(matrix[st] || {}).length > 0);
        if (!activeSubTypes.length) {
            contentEl.innerHTML = `<p style="color:#71717a;">此職業目前沒有 ≥9% 的在售裝備。</p>`;
            return;
        }
        const headerCols = PCT_TIERS.map(t => `<th>${t}%${t === 24 ? '+' : ''}</th>`).join('');
        const rows = activeSubTypes.map(st => {
            const cells = PCT_TIERS.map(tier => {
                const entry = matrix[st][tier];
                if (!entry) return `<td class="rm-hm-empty">-</td>`;
                const heatCls = getHeatClass(entry.discountPct);
                let subCls = '', subText = `${entry.listingCount} 筆`;
                if (entry.discountPct !== null) {
                    if (entry.discountPct < 0) { subCls = 'cheap'; subText = `${entry.listingCount} 筆 · 便宜 ${Math.abs(entry.discountPct)}%`; }
                    else if (entry.discountPct > 0) { subCls = 'exp'; subText = `${entry.listingCount} 筆 · 貴 ${entry.discountPct}%`; }
                    else { subText = `${entry.listingCount} 筆 · 貴 0%`; }
                }
                const tip = `${entry.zhName}${entry.allStatPct > 0 ? ` (含全${entry.allStatPct}%)` : ''} · 最低 ${formatYi(entry.minPrice)}`;
                return `
                    <td>
                        <div class="rm-hm-cell ${heatCls}" data-st="${st}" data-tier="${tier}" title="${tip}">
                            <div class="rm-hm-price">${formatYi(entry.minPrice)}</div>
                            <div class="rm-hm-sub ${subCls}">${subText}</div>
                        </div>
                    </td>
                `;
            }).join('');
            return `<tr><td class="rm-slot-col">${SUB_TYPE_ZH[st] || st}</td>${cells}</tr>`;
        }).join('');

        contentEl.innerHTML = `
            <div class="rm-hm-card">
                <div class="rm-hm-head">
                    <span class="rm-hm-title">${jobShortTitle} % 最低掛價</span>
                    <div class="rm-hm-legend">
                        <span>比中位便宜</span>
                        <div class="rm-hm-scale">
                            <span style="background:#165e46;"></span>
                            <span style="background:#154032;"></span>
                            <span style="background:#141418;"></span>
                            <span style="background:#461c22;"></span>
                            <span style="background:#64212a;"></span>
                        </div>
                        <span>比中位貴</span>
                    </div>
                </div>
                <table class="rm-heatmap">
                    <thead><tr><th class="rm-slot-col">部位</th>${headerCols}</tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;
        contentEl.querySelectorAll('.rm-hm-cell').forEach(cell => {
            cell.onclick = () => {
                const entry = matrix[cell.dataset.st]?.[cell.dataset.tier];
                if (entry) showCellDetail(entry, cell);
            };
        });
    }
})();