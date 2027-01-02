window.RM = window.RM || {};

window.RM.initArmourModule = function (panel) {
    const C = window.RM.CONFIG;
    const U = window.RM.utils;

    const contentEl = panel.querySelector('#rm-content');
    const detailEl = panel.querySelector('#rm-detail');
    const statusEl = panel.querySelector('#rm-status');
    const jobBtns = panel.querySelectorAll('.rm-job-tab[data-job]');
    let currentJobScanToken = 0;

    function calcMainStatPct(g2Obj, statKey) {
        if (!g2Obj) return { totalPct: 0, allStatPct: 0 };
        let mainPct = 0, allStatPct = 0;
        Object.values(g2Obj).forEach(line => {
            const val = line?.gr?.[statKey];
            if (typeof val === 'number') mainPct += val;
            const allVal = line?.gr?.b5;
            if (typeof allVal === 'number') {
                allStatPct += allVal;
            } else if (typeof line?.text === 'string' && /(올스탯|全屬性)\s*\+?(\d+)\s*%/.test(line.text)) {
                const m = line.text.match(/(올스탯|全屬性)\s*\+?(\d+)\s*%/);
                if (m && typeof val !== 'number') allStatPct += Number(m[2]) || 0;
            }
        });
        return { totalPct: mainPct + allStatPct, allStatPct };
    }

    function getPctTier(totalPct) {
        if (totalPct >= 24) return 24; if (totalPct >= 21) return 21; if (totalPct >= 18) return 18;
        if (totalPct >= 15) return 15; if (totalPct >= 12) return 12; if (totalPct >= 9) return 9;
        return 0;
    }

    function getHeatClass(discountPct) {
        if (discountPct === null || discountPct === 0) return 'hm-flat';
        if (discountPct <= -30) return 'hm-cheap-3'; if (discountPct <= -15) return 'hm-cheap-2'; if (discountPct < 0) return 'hm-cheap-1';
        if (discountPct >= 30) return 'hm-exp-3'; if (discountPct >= 15) return 'hm-exp-2'; return 'hm-exp-1';
    }

    async function fetchGroupedByJob(jobOpt, optCode, minPct, maxPages = 5) {
        let allItems = [], cursor = null;
        for (let page = 0; page < maxPages; page++) {
            const optionParam = `${jobOpt},${optCode}:${minPct}:`;
            let url = `/api/marketplace/items/grouped?itemCategory=EQUIPMENT_ARMOUR&size=20&option=${encodeURIComponent(optionParam)}`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            const json = await U.fetchJsonWithRetry(url, 2);
            allItems = allItems.concat(json?.data?.items || []);
            if (!json?.data?.hasNext || !json?.data?.nextCursor) break;
            cursor = json.data.nextCursor;
            await U.sleep(100);
        }
        return allItems;
    }

    async function fetchGroupedCommon(subType, optCode, minPct, maxPages = 3) {
        let allItems = [], cursor = null;
        for (let page = 0; page < maxPages; page++) {
            const optionParam = `${optCode}:${minPct}:`;
            let url = `/api/marketplace/items/grouped?itemMainType=ACCESSORY&itemSubType=${encodeURIComponent(subType)}&size=20&option=${encodeURIComponent(optionParam)}`;
            if (cursor) url += `&cursor=${encodeURIComponent(cursor)}`;
            try {
                const json = await U.fetchJsonWithRetry(url, 1);
                allItems = allItems.concat(json?.data?.items || []);
                if (!json?.data?.hasNext || !json?.data?.nextCursor) break;
                cursor = json.data.nextCursor;
                await U.sleep(100);
            } catch { break; }
        }
        return allItems;
    }

    async function fetchOptions(itemCode, itemMainType, subType, optCode, minPct) {
        const url = `/api/marketplace/items/grouped/options?itemCode=${encodeURIComponent(itemCode)}&itemMainType=${encodeURIComponent(itemMainType || 'ACCESSORY')}&itemSubType=${encodeURIComponent(subType)}&size=100&option=${optCode}:${minPct}:`;
        try {
            const json = await U.fetchJsonWithRetry(url, 1);
            return json?.data?.items || [];
        } catch { return []; }
    }

    async function loadTsIntoDetail(item) {
        const tsEl = detailEl.querySelector('#rm-ts-result');
        const nameEl = detailEl.querySelector('#rm-selected-name');
        if (nameEl) {
            const allNote = item.allStatPct > 0 ? ` (含全屬 ${item.allStatPct}%)` : '';
            nameEl.innerHTML = `${item.zhName} <span style="color:#e4e4e7; margin-left:6px; font-weight:500;">主屬 ${item.totalPct}%${allNote} · 掛價 ${U.formatYi(item.minPrice)}</span>`;
        }
        if (tsEl) tsEl.innerHTML = `<span style="color:#71717a;">正在查詢 ${item.zhName} 的 7 天成交價...</span>`;
        const ts = await U.fetch7DayMedianOnDemand(item);
        if (!tsEl) return;
        if (ts.error) tsEl.innerHTML = `7天成交查詢失敗：<span style="color:#f87171;">${ts.error}</span>`;
        else if (ts.median) {
            const cacheTag = ts.fromCache ? ' [快取]' : '';
            const basisTag = ts.basis === 'POTENTIAL_GRADE' ? '（註：官方按潛能等級混算，僅供參考）' : '';
            tsEl.innerHTML = `7天成交中位數：<strong class="rm-mono" style="color:#fafafa;">${U.formatYi(ts.median)}</strong>（30天共 ${ts.samples} 筆${cacheTag}）<span style="color:#71717a; font-size:11px;"> ${basisTag}</span>`;
        } else tsEl.innerHTML = `7天成交中位數：<span style="color:#71717a;">無成交紀錄${ts.fromCache ? ' [快取]' : ''}</span>`;
    }

    function showCellDetail(entry, cellEl) {
        panel.querySelectorAll('.rm-hm-cell.selected').forEach(el => el.classList.remove('selected'));
        cellEl.classList.add('selected');
        const median = entry.listingMedian;

        const listRows = (entry.allListings || []).map((item, idx) => {
            const pots = item.potLines.map(t => `<span class="rm-badge">${t}</span>`).join('');
            const allNote = item.allStatPct > 0 ? `<div class="rm-allstat-tag">含全${item.allStatPct}%</div>` : '';
            const { scrollHtml, statsText } = U.formatEquipScrollAndStats(item.itemOption, item.itemSubType);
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
                    <td style="padding:10px 8px;">${scrollHtml}<div class="rm-stats-line">${statsText}</div></td>
                    <td style="padding:10px 8px;">${pots || '-'}</td>
                    <td style="padding:10px 8px; font-weight:700; color:${idx === 0 ? '#4ade80' : '#e4e4e7'}; white-space:nowrap;" class="rm-mono">${U.formatYi(item.minPrice)}${diffBadge}</td>
                </tr>`;
        }).join('');

        detailEl.classList.add('show');
        detailEl.innerHTML = `
            <div style="font-weight:700; font-size:14px; color:#fafafa;">${U.getSubTypeZh(entry.itemSubType)} · ${entry.tier}% 區間 — <span id="rm-selected-name"></span></div>
            <div class="rm-detail-row" style="font-size:13px; margin-bottom:10px; color:#a1a1aa;">
                <span>同區間在售中位數：<strong class="rm-mono" style="color:#fafafa;">${entry.listingMedian ? U.formatYi(entry.listingMedian) : '樣本不足'}</strong> (${entry.listingCount} 筆在售)</span>
                <span id="rm-ts-result"></span>
            </div>
            <div style="margin-top:8px; border-top:1px solid #1c1c20; padding-top:8px; max-height:300px; overflow-y:auto;">
                <div style="font-size:12px; color:#71717a; margin-bottom:6px;">同區間所有在售裝備（點擊任意一列查詢 7 天成交價）：</div>
                <table style="width:100%; border-collapse:collapse; font-size:12px; text-align:left;">
                    <thead><tr style="color:#71717a; border-bottom:1px solid #27272a;"><th style="padding:6px 8px; width:40px;">#</th><th style="padding:6px 8px; width:135px;">裝備名稱</th><th style="padding:6px 8px; width:65px;">主屬%</th><th style="padding:6px 8px; width:245px;">加工狀態 / 卷軸 / 屬性</th><th style="padding:6px 8px;">三排潛能</th><th style="padding:6px 8px; width:155px;">掛單價</th></tr></thead>
                    <tbody>${listRows}</tbody>
                </table>
            </div>`;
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
        const activeSubTypes = C.SUB_TYPES_ORDER.filter(st => Object.keys(matrix[st] || {}).length > 0);
        if (!activeSubTypes.length) {
            contentEl.innerHTML = `<p style="color:#71717a;">此職業目前沒有 ≥9% 的在售裝備。</p>`;
            return;
        }
        const headerCols = C.PCT_TIERS.map(t => `<th>${t}%${t === 24 ? '+' : ''}</th>`).join('');
        const rows = activeSubTypes.map(st => {
            const cells = C.PCT_TIERS.map(tier => {
                const entry = matrix[st][tier];
                if (!entry) return `<td class="rm-hm-empty">-</td>`;
                const heatCls = getHeatClass(entry.discountPct);
                let subCls = '', subText = `${entry.listingCount} 筆`;
                if (entry.discountPct !== null) {
                    if (entry.discountPct < 0) { subCls = 'cheap'; subText = `${entry.listingCount} 筆 · 便宜 ${Math.abs(entry.discountPct)}%`; }
                    else if (entry.discountPct > 0) { subCls = 'exp'; subText = `${entry.listingCount} 筆 · 貴 ${entry.discountPct}%`; }
                    else subText = `${entry.listingCount} 筆 · 貴 0%`;
                }
                const tip = `${entry.zhName}${entry.allStatPct > 0 ? ` (含全${entry.allStatPct}%)` : ''} · 最低 ${U.formatYi(entry.minPrice)}`;
                return `<td><div class="rm-hm-cell ${heatCls}" data-st="${st}" data-tier="${tier}" title="${tip}"><div class="rm-hm-price">${U.formatYi(entry.minPrice)}</div><div class="rm-hm-sub ${subCls}">${subText}</div></div></td>`;
            }).join('');
            return `<tr><td class="rm-slot-col">${U.getSubTypeZh(st)}</td>${cells}</tr>`;
        }).join('');

        contentEl.innerHTML = `
            <div class="rm-hm-card">
                <div class="rm-hm-head">
                    <span class="rm-hm-title">${jobShortTitle} % 最低掛價</span>
                    <div class="rm-hm-legend"><span>比中位便宜</span><div class="rm-hm-scale"><span style="background:#165e46;"></span><span style="background:#154032;"></span><span style="background:#141418;"></span><span style="background:#461c22;"></span><span style="background:#64212a;"></span></div><span>比中位貴</span></div>
                </div>
                <table class="rm-heatmap"><thead><tr><th class="rm-slot-col">部位</th>${headerCols}</tr></thead><tbody>${rows}</tbody></table>
            </div>`;
        contentEl.querySelectorAll('.rm-hm-cell').forEach(cell => {
            cell.onclick = () => {
                const entry = matrix[cell.dataset.st]?.[cell.dataset.tier];
                if (entry) showCellDetail(entry, cell);
            };
        });
    }

    async function scanJobMatrix(jobKey) {
        const myToken = ++currentJobScanToken;
        const cfg = C.JOB_CONFIG[jobKey];
        detailEl.classList.remove('show');
        statusEl.textContent = '0/3 正在載入官網繁中字典...';
        try {
            await U.loadOfficialLocale();
            if (myToken !== currentJobScanToken) return;
            statusEl.textContent = `1/3 正在抓取 ${cfg.label} 職業防具清單...`;
            const jobGroups = await fetchGroupedByJob(cfg.jobOpt, cfg.optCode, 9, 5);
            if (myToken !== currentJobScanToken) return;

            let commonGroups = [];
            for (const st of C.COMMON_SUB_TYPES) {
                if (myToken !== currentJobScanToken) return;
                statusEl.textContent = `1/3 補抓通用部位: ${U.getSubTypeZh(st)}...`;
                commonGroups = commonGroups.concat(await fetchGroupedCommon(st, cfg.optCode, 9, 3));
                await U.sleep(100);
            }
            const groupMap = new Map();
            [...jobGroups, ...commonGroups].forEach(g => { if (g && g.itemCode && !groupMap.has(g.itemCode)) groupMap.set(g.itemCode, g); });
            const allGroups = Array.from(groupMap.values());
            const buckets = {};
            C.SUB_TYPES_ORDER.forEach(st => { buckets[st] = {}; });

            for (let i = 0; i < allGroups.length; i++) {
                if (myToken !== currentJobScanToken) return;
                const g = allGroups[i];
                statusEl.textContent = `2/3 展開掛單 (${i + 1}/${allGroups.length}): ${U.getZhName(g.itemName, g.itemCode)}`;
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
                        zhName: U.getZhName(item.itemName, item.itemCode),
                        potLines: Object.values(item.itemOption?.g2 || {}).map(l => U.formatPotText(l)).filter(Boolean),
                    });
                });
                await U.sleep(100);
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
                    const listingMedian = prices.length >= 2 ? U.calcMedian(prices) : null;
                    const discountPct = (listingMedian && listingMedian > 0) ? Math.round(((cheapest.minPrice - listingMedian) / listingMedian) * 100) : null;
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

    jobBtns.forEach(btn => {
        btn.onclick = () => {
            jobBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            scanJobMatrix(btn.dataset.job);
        };
    });
};