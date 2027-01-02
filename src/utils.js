window.RM = window.RM || {};

(function () {
    const C = window.RM.CONFIG;
    const KEYS = {
        TS: C.CACHE_PREFIX + 'ts',
        LOCALE: C.CACHE_PREFIX + 'locale',
        BOSS: C.CACHE_PREFIX + 'bosses',
        BOOK_PRICE: C.CACHE_PREFIX + 'book_price',
        BOOK_TS: C.CACHE_PREFIX + 'book_ts',
        MILEAGE_TS: C.CACHE_PREFIX + 'mileage_ts',
        RATE: C.CACHE_PREFIX + 'twd_to_mileage',
        PLAN: C.CACHE_PREFIX + 'recharge_plan',
        TAX_ON: C.CACHE_PREFIX + 'tax_enabled',
        TAX_PCT: C.CACHE_PREFIX + 'tax_pct',
    };

    const sleep = ms => new Promise(r => setTimeout(r, ms));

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

    // 字典與資源偵測
    let localeByCode = {};
    let localeByName = {};
    let localeLoaded = false;

    function clearAllCache() {
        localStorage.removeItem(KEYS.TS);
        localStorage.removeItem(KEYS.LOCALE);
        localStorage.removeItem(KEYS.BOSS);
        localStorage.removeItem(KEYS.BOOK_PRICE);
        localStorage.removeItem(KEYS.BOOK_TS);
        localStorage.removeItem(KEYS.MILEAGE_TS);
        localeByCode = {};
        localeByName = {};
        localeLoaded = false;
    }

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
            monstersUrl: monstersUrl || C.FALLBACK_MONSTERS_URL,
            itemsUrl: itemsUrl || C.FALLBACK_ITEMS_URL,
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
        const cached = loadJsonStorage(KEYS.LOCALE, null);
        if (cached && Date.now() - cached.t < C.LOCALE_TTL_MS && cached.byName) {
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
            saveJsonStorage(KEYS.LOCALE, { t: Date.now(), byCode: localeByCode, byName: localeByName });
        } catch (err) {
            console.warn('[Rebirth Market] 官方字典載入失敗:', err);
        }
    }

    function getZhName(koName, itemCode) {
        return (itemCode && localeByCode[itemCode]) || (koName && localeByName[koName]) || koName || '未知物品';
    }

    function getSubTypeZh(subType) {
        if (!subType) return '其他';
        if (C.SUB_TYPE_ZH[subType]) return C.SUB_TYPE_ZH[subType];
        const found = Object.entries(C.SUB_TYPE_ZH).find(([k]) => k.toLowerCase() === String(subType).toLowerCase());
        return found ? found[1] : subType;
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
            .replace(/피해의\s*/g, '造成傷害的 ')
            .replace(/올스탯/g, '全屬性')
            .replace(/물리방어력/g, '物防')
            .replace(/마법방어력/g, '魔防')
            .replace(/공격력/g, '物攻')
            .replace(/마력/g, '魔攻')
            .replace(/최대\s*HP/gi, '最大HP')
            .replace(/최대\s*MP/gi, '最大MP')
            .replace(/크리티컬\s*확률/g, '暴擊率')
            .replace(/크리티컬\s*데미지/g, '暴擊傷害')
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
            .replace(/보스\s*몬스터\s*공격\s*시\s*데미지/g, 'BOSS傷害')
            .replace(/보스\s*데미지/g, 'BOSS傷害')
            .replace(/보스\s*總傷害/g, 'BOSS傷害')
            .replace(/공격\s*시\s*치명적\s*상처/g, '攻擊時 致命傷')
            .replace(/치명적\s*상처/g, '致命傷')
            .replace(/치명상/g, '致命傷')
            .replace(/흡수/g, '吸收')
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
        if (!C.COMMON_SUB_TYPES.includes(subType)) {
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
            if (rem > 0) remText = `<span class="rm-rem-tag">· 剩${rem}</span>`;
            else if (totalSlots > 0 && failed > 0) remText = `<span class="rm-end-tag">· 敗${failed}</span>`;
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
            ? `<div class="rm-scroll-wrap"><div class="rm-scroll-top">${statusPill}${scrollSection}</div>${barHtml}</div>`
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

        return { scrollHtml, statsText: parts.length ? parts.join(' · ') : '-' };
    }

    function calcMedian(sortedArr) {
        if (!sortedArr.length) return null;
        const mid = Math.floor(sortedArr.length / 2);
        return sortedArr.length % 2 === 0
            ? (sortedArr[mid - 1] + sortedArr[mid]) / 2
            : sortedArr[mid];
    }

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
        const cached = getCachedMap(KEYS.TS, cacheKey, C.TS_TTL_MS);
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
            setCachedMap(KEYS.TS, cacheKey, result, C.TS_TTL_MS);
            return { ...result, fromCache: false };
        } catch (err) {
            return { median: null, basis: null, error: err.message, fromCache: false };
        }
    }

    // 啟動時清理過期快取
    pruneExpiredMap(KEYS.TS, C.TS_TTL_MS);
    pruneExpiredMap(KEYS.BOOK_PRICE, C.BOOK_PRICE_TTL_MS);
    pruneExpiredMap(KEYS.BOOK_TS, C.TS_TTL_MS);
    pruneExpiredMap(KEYS.MILEAGE_TS, C.TS_TTL_MS);

    window.RM.KEYS = KEYS;
    window.RM.utils = {
        sleep, loadJsonStorage, saveJsonStorage, getCachedMap, setCachedMap, clearAllCache,
        detectAssetUrls, loadOfficialLocale, getZhName, getSubTypeZh, formatPotText,
        formatYi, formatEquipScrollAndStats, calcMedian, fetchJsonWithRetry, fetch7DayMedianOnDemand,
    };
})();