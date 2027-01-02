window.RM = window.RM || {};

window.RM.initWeaponModule = function (panel) {
    const C = window.RM.CONFIG;
    const U = window.RM.utils;
    const CODES = C.WEAPON_POT_CODES;

    const statusEl = panel.querySelector('#rm-status');
    const wpCatBarEl = panel.querySelector('#rm-wp-cat-bar');
    const wpTsBarEl = panel.querySelector('#rm-wp-ts-bar');
    const wpTableWrapEl = panel.querySelector('#rm-wp-table-wrap');

    const wpControls = {
        hp:    { chk: panel.querySelector('#rm-wp-c-hp'),    val: panel.querySelector('#rm-wp-v-hp'),    code: CODES.HP_ABSORB, isFlag: false },
        mp:    { chk: panel.querySelector('#rm-wp-c-mp'),    val: panel.querySelector('#rm-wp-v-mp'),    code: CODES.MP_ABSORB, isFlag: false },
        boss:  { chk: panel.querySelector('#rm-wp-c-boss'),  val: panel.querySelector('#rm-wp-v-boss'),  code: CODES.BOSS_DMG,  isFlag: false },
        pvp:   { chk: panel.querySelector('#rm-wp-c-pvp'),   val: null,                                  code: CODES.FATAL_PVP, isFlag: true  },
        mag:   { chk: panel.querySelector('#rm-wp-c-mag'),   val: panel.querySelector('#rm-wp-v-mag'),   code: CODES.MAG_PCT,   isFlag: false },
        physf: { chk: panel.querySelector('#rm-wp-c-physf'), val: panel.querySelector('#rm-wp-v-physf'), code: CODES.PHYS_FLAT, isFlag: false },
        physp: { chk: panel.querySelector('#rm-wp-c-physp'), val: panel.querySelector('#rm-wp-v-physp'), code: CODES.PHYS_PCT,  isFlag: false },
    };

    let currentWeaponScanToken = 0;
    let activeWpCat = 'ALL';
    let lastWpListings = [];
    let lastWpSignature = '';
    let lastWpMinFetched = {};
    let autoLoadedOnce = false;
    
function parseWeaponFeatures(g2Obj, isFromPvpQuery = false) {
        const res = { hasFatal: false, bossDmg: 0, bossLines: 0, hpAbsorb: 0, mpAbsorb: 0, physFlat: 0, physPct: 0, magPct: 0 };
        if (!g2Obj || typeof g2Obj !== 'object') {
            if (isFromPvpQuery) res.hasFatal = true;
            return res;
        }
        Object.values(g2Obj).forEach(line => {
            const zh = U.formatPotText(line);
            const raw = String(line?.text || '');
            const idStr = String(line?.id || '');
            const combined = `${zh} ${raw}`;

            if (idStr === CODES.FATAL_PVP || /致命傷|치명상|치명적|fatal/i.test(combined)) res.hasFatal = true;

            const bossMatch = combined.match(/(?:BOSS傷害|보스)[^0-9]{0,16}(\d+)\s*%/i);
            if (bossMatch || idStr === CODES.BOSS_DMG) {
                res.bossLines += 1;
                if (bossMatch) res.bossDmg += Number(bossMatch[1]) || 0;
            }

            const hpMatch = combined.match(/HP\s*(?:吸收|흡수)[^0-9]{0,8}(\d+)/i);
            if (hpMatch) res.hpAbsorb += Number(hpMatch[1]) || 0;

            const mpMatch = combined.match(/MP\s*(?:吸收|흡수)[^0-9]{0,8}(\d+)/i);
            if (mpMatch) res.mpAbsorb += Number(mpMatch[1]) || 0;

            // 容錯中間有冒號與空格的情況，例如 "魔攻 : +6%"、"공격력 : +12"
            const magPctMatch = combined.match(/(?:魔攻|마력)\s*[:：]?\s*\+?\s*(\d+)\s*%/i);
            if (magPctMatch) res.magPct += Number(magPctMatch[1]) || 0;

            const physPctMatch = combined.match(/(?:物攻|공격력)\s*[:：]?\s*\+?\s*(\d+)\s*%/i);
            if (physPctMatch) res.physPct += Number(physPctMatch[1]) || 0;

            const physFlatMatch = combined.match(/(?:物攻|공격력)\s*[:：]?\s*\+?\s*(\d+)(?!\s*%)/i);
            if (physFlatMatch && !/魔攻|마력/.test(combined)) res.physFlat += Number(physFlatMatch[1]) || 0;
        });
        if (isFromPvpQuery) res.hasFatal = true;
        return res;
    }

    function buildWeaponBadgesHtml(f) {
        const badges = [];
        if (f.hasFatal) badges.push(`<span class="rm-wp-badge fatal">致命傷</span>`);
        if (f.bossLines >= 2) badges.push(`<span class="rm-wp-badge boss">雙B傷 ${f.bossDmg > 0 ? `+${f.bossDmg}%` : ''}</span>`);
        else if (f.bossLines === 1 || f.bossDmg > 0) badges.push(`<span class="rm-wp-badge boss">B傷 ${f.bossDmg > 0 ? `+${f.bossDmg}%` : ''}</span>`);
        if (f.hpAbsorb > 0) badges.push(`<span class="rm-wp-badge hp">HP吸 ${f.hpAbsorb}%</span>`);
        if (f.mpAbsorb > 0) badges.push(`<span class="rm-wp-badge mp">MP吸 ${f.mpAbsorb}%</span>`);
        if (f.physFlat > 0) badges.push(`<span class="rm-wp-badge flat">物攻 +${f.physFlat}</span>`);
        if (f.physPct > 0) badges.push(`<span class="rm-wp-badge pct">物攻 +${f.physPct}%</span>`);
        if (f.magPct > 0) badges.push(`<span class="rm-wp-badge mag">魔攻 +${f.magPct}%</span>`);
        return badges.length ? badges.join('') : `<span style="color:#52525b;">-</span>`;
    }

    function getWpState() {
        const state = {};
        Object.entries(wpControls).forEach(([k, c]) => {
            state[k] = { on: !!c.chk.checked, v: c.isFlag ? 1 : Math.max(1, Number(c.val?.value) || 1) };
        });
        return state;
    }

    function filterWpListingsLocal(listings, state) {
        return listings.filter(item => {
            const f = item.feats;
            if (state.hp.on    && f.hpAbsorb < state.hp.v)    return false;
            if (state.mp.on    && f.mpAbsorb < state.mp.v)    return false;
            if (state.boss.on  && f.bossDmg  < state.boss.v)  return false;
            if (state.pvp.on   && !f.hasFatal)                return false;
            if (state.mag.on   && f.magPct   < state.mag.v)   return false;
            if (state.physf.on && f.physFlat < state.physf.v) return false;
            if (state.physp.on && f.physPct  < state.physp.v) return false;
            return true;
        });
    }

    function renderWeaponCatBar(listings) {
        const counts = new Map();
        listings.forEach(it => counts.set(it.subZh, (counts.get(it.subZh) || 0) + 1));
        const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
        if (entries.length <= 1) { wpCatBarEl.style.display = 'none'; return; }

        wpCatBarEl.style.display = 'flex';
        wpCatBarEl.innerHTML = `<span style="font-size:11px; color:#71717a;">種類秒篩：</span>
            <button class="rm-wp-pill cat ${activeWpCat === 'ALL' ? 'active' : ''}" data-cat="ALL">全部 (${listings.length})</button>
            ${entries.map(([cat, cnt]) => `<button class="rm-wp-pill cat ${activeWpCat === cat ? 'active' : ''}" data-cat="${cat}">${cat} (${cnt})</button>`).join('')}`;
        wpCatBarEl.querySelectorAll('.rm-wp-pill.cat').forEach(btn => {
            btn.onclick = () => {
                activeWpCat = btn.dataset.cat;
                wpCatBarEl.querySelectorAll('.rm-wp-pill.cat').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                renderWeaponTable(listings);
            };
        });
    }

    function renderWeaponTable(listings) {
        const filtered = activeWpCat === 'ALL' ? listings : listings.filter(it => it.subZh === activeWpCat);
        if (!filtered.length) {
            wpTableWrapEl.innerHTML = `<div class="rm-wp-empty">此武器種類目前沒有符合條件的掛單。</div>`;
            return;
        }
        const rows = filtered.map((item, idx) => {
            const { scrollHtml, statsText } = U.formatEquipScrollAndStats(item.itemOption, item.itemSubType);
            const badgesHtml = buildWeaponBadgesHtml(item.feats);
            const pots = item.potLines.map(t => `<span class="rm-badge">${t}</span>`).join('');
            return `
                <tr class="rm-list-row" data-idx="${idx}">
                    <td class="rm-mono" style="color:#71717a;">#${idx + 1}</td>
                    <td style="font-weight:600; color:#fafafa;">${item.zhName}<div style="font-size:10px; color:#71717a; font-weight:400;">${item.subZh}</div></td>
                    <td>${badgesHtml}</td>
                    <td>${scrollHtml}<div class="rm-stats-line">${statsText}</div></td>
                    <td>${pots || '-'}</td>
                    <td class="rm-mono" style="font-weight:700; color:${idx === 0 ? '#4ade80' : '#f4f4f5'}; white-space:nowrap;">${U.formatYi(item.minPrice)}</td>
                </tr>`;
        }).join('');

        wpTableWrapEl.innerHTML = `
            <table class="rm-rate-table">
                <thead><tr><th style="width:44px;">#</th><th style="width:155px;">武器名稱</th><th style="width:205px;">關鍵詞條徽章</th><th style="width:240px;">加工狀態 / 卷軸 / 屬性</th><th>三排潛能</th><th style="width:120px;">掛單價</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>`;

        wpTableWrapEl.querySelectorAll('.rm-list-row').forEach(row => {
            row.onclick = async () => {
                wpTableWrapEl.querySelectorAll('.rm-list-row').forEach(r => r.classList.remove('active'));
                row.classList.add('active');
                const item = filtered[Number(row.dataset.idx)];
                if (!item) return;
                wpTsBarEl.classList.add('show');
                wpTsBarEl.innerHTML = `正在查詢 <strong style="color:#fafafa;">${item.zhName}</strong> 的 7 天成交中位數...`;
                const ts = await U.fetch7DayMedianOnDemand(item);
                if (ts.error) wpTsBarEl.innerHTML = `${item.zhName} · 7 天成交查詢失敗：<span style="color:#f87171;">${ts.error}</span>`;
                else if (ts.median) {
                    const cacheTag = ts.fromCache ? ' [快取]' : '';
                    const basisTag = ts.basis === 'POTENTIAL_GRADE' ? '（註：官方按潛能等級混算，僅供參考）' : '';
                    wpTsBarEl.innerHTML = `<strong style="color:#fafafa;">${item.zhName}</strong> · 掛價 <strong class="rm-mono" style="color:#4ade80;">${U.formatYi(item.minPrice)}</strong> · 7天成交中位數：<strong class="rm-mono" style="color:#fafafa;">${U.formatYi(ts.median)}</strong>（30天共 ${ts.samples} 筆${cacheTag}）<span style="color:#71717a; font-size:11px;"> ${basisTag}</span>`;
                } else wpTsBarEl.innerHTML = `<strong style="color:#fafafa;">${item.zhName}</strong> · 7天成交中位數：<span style="color:#71717a;">無成交紀錄${ts.fromCache ? ' [快取]' : ''}</span>`;
            };
        });
    }

    async function fetchWeaponGroups(optionParam, maxPages = 4) {
        let allItems = [], cursor = null;
        for (let page = 0; page < maxPages; page++) {
            let url = `/api/marketplace/items/grouped?itemCategory=EQUIPMENT_WEAPON&size=20`;
            if (optionParam) url += `&option=${encodeURIComponent(optionParam)}`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            const json = await U.fetchJsonWithRetry(url, 2);
            allItems = allItems.concat(json?.data?.items || []);
            if (!json?.data?.hasNext || !json?.data?.nextCursor) break;
            cursor = json.data.nextCursor;
            await U.sleep(80);
        }
        return allItems;
    }

    async function fetchWeaponOptions(itemCode, itemMainType, subType, optionParam) {
        let url = `/api/marketplace/items/grouped/options?itemCode=${encodeURIComponent(itemCode)}&itemMainType=${encodeURIComponent(itemMainType || 'WEAPON')}&itemSubType=${encodeURIComponent(subType)}&size=100`;
        if (optionParam) url += `&option=${encodeURIComponent(optionParam)}`;
        try {
            const json = await U.fetchJsonWithRetry(url, 1);
            return json?.data?.items || [];
        } catch { return []; }
    }

async function scanWeaponMarket() {
        const myToken = ++currentWeaponScanToken;
        wpTsBarEl.classList.remove('show');
        wpCatBarEl.style.display = 'none';

        const state = getWpState();
        const opts = [];
        const fetchedMin = {};
        const API_MIN_OVERRIDE = {
            mag: 3,     // 查三排魔攻%總和時，先跟 API 抓單排 >= 3% 的
            physf: 6,   // 查三排固定物攻總和時，先跟 API 抓單排 >= 6 的
            physp: 3,   // 查三排物攻%總和時，先跟 API 抓單排 >= 3% 的
            boss: 20,   // 查雙 B 傷總和 40%+ 時，先跟 API 抓單排 >= 20% 的
        };

        Object.entries(wpControls).forEach(([k, c]) => {
            if (!state[k].on) return;
            const apiMin = API_MIN_OVERRIDE[k] !== undefined ? Math.min(state[k].v, API_MIN_OVERRIDE[k]) : state[k].v;
            fetchedMin[k] = apiMin;
            opts.push(c.isFlag ? `${c.code}:1:1` : `${c.code}:${apiMin}:`);
        });

        const optionParam = opts.join(',');
        lastWpSignature = Object.entries(state).filter(([, s]) => s.on).map(([k]) => k).join(',');
        lastWpMinFetched = fetchedMin;

        statusEl.textContent = '0/2 載入繁中字典...';
        try {
            await U.loadOfficialLocale();
            if (myToken !== currentWeaponScanToken) return;

            statusEl.textContent = '1/2 抓取符合條件的武器清單...';
            const groups = await fetchWeaponGroups(optionParam, 4);
            if (myToken !== currentWeaponScanToken) return;

            if (!groups.length) {
                lastWpListings = [];
                wpTableWrapEl.innerHTML = `<div class="rm-wp-empty">目前沒有同時符合上述條件的在售武器，建議放寬條件或降低數值。</div>`;
                statusEl.textContent = '完成 · 0 把符合條件';
                return;
            }

            const allListings = [];
            const BATCH_SIZE = 4;
            for (let i = 0; i < groups.length; i += BATCH_SIZE) {
                if (myToken !== currentWeaponScanToken) return;
                const batch = groups.slice(i, i + BATCH_SIZE);
                statusEl.textContent = `2/2 並發展開掛單 (${Math.min(i + BATCH_SIZE, groups.length)}/${groups.length})...`;
                const results = await Promise.all(batch.map(g => fetchWeaponOptions(g.itemCode, g.itemMainType, g.itemSubType, optionParam)));
                results.forEach(items => {
                    items.forEach(item => {
                        if (!item || !item.minPrice) return;
                        const feats = parseWeaponFeatures(item.itemOption?.g2, state.pvp.on);
                        allListings.push({
                            ...item,
                            zhName: U.getZhName(item.itemName, item.itemCode),
                            subZh: U.getSubTypeZh(item.itemSubType),
                            feats,
                            potLines: Object.values(item.itemOption?.g2 || {}).map(l => U.formatPotText(l)).filter(Boolean),
                        });
                    });
                });
                await U.sleep(60);
            }

            if (myToken !== currentWeaponScanToken) return;
            allListings.sort((a, b) => a.minPrice - b.minPrice);
            lastWpListings = allListings;

            const filtered = filterWpListingsLocal(allListings, state);
            if (!filtered.length) {
                wpTableWrapEl.innerHTML = `<div class="rm-wp-empty">目前沒有同時符合上述條件的在售武器，建議放寬條件或降低數值。</div>`;
                statusEl.textContent = '完成 · 0 把符合條件';
                return;
            }
            renderWeaponCatBar(filtered);
            renderWeaponTable(filtered);
            statusEl.textContent = `完成 · 共找到 ${filtered.length} 把武器 · ${new Date().toLocaleTimeString()}`;
        } catch (err) {
            if (myToken === currentWeaponScanToken) statusEl.textContent = `查詢失敗: ${err.message}`;
        }
    }

    function applyWpFilterOrRefetch() {
        const state = getWpState();
        const sig = Object.entries(state).filter(([, s]) => s.on).map(([k]) => k).join(',');
        const canLocalFilter = sig === lastWpSignature && lastWpListings.length > 0 &&
            Object.entries(state).every(([k, s]) => !s.on || s.v >= (lastWpMinFetched[k] || 0));

        if (canLocalFilter) {
            const filtered = filterWpListingsLocal(lastWpListings, state);
            renderWeaponCatBar(filtered);
            renderWeaponTable(filtered);
            statusEl.textContent = `秒篩完成 · 共 ${filtered.length} 把武器符合條件`;
        } else {
            scanWeaponMarket();
        }
    }

    Object.values(wpControls).forEach(c => {
        c.chk.onchange = () => { activeWpCat = 'ALL'; scanWeaponMarket(); };
        if (c.val) c.val.oninput = () => applyWpFilterOrRefetch();
    });
    panel.querySelector('#rm-wp-search-btn').onclick = () => scanWeaponMarket();

    return {
        onShow: () => {
            if (!autoLoadedOnce) { autoLoadedOnce = true; scanWeaponMarket(); }
            else statusEl.textContent = lastWpListings.length ? `已快取 ${lastWpListings.length} 把武器結果` : '勾選條件自動查詢';
        },
    };
};