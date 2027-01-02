window.RM = window.RM || {};

window.RM.initCurrencyModule = function (panel) {
    const C = window.RM.CONFIG;
    const K = window.RM.KEYS;
    const U = window.RM.utils;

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

    let rateItems = [], cashItems = [];
    let bestMesoPerPoint = null, bestMesoPerTwd = null;

    const savedPlan = localStorage.getItem(K.PLAN) || 'best';
    const savedRate = Number(localStorage.getItem(K.RATE));
    planSelect.value = C.RECHARGE_PLANS.some(p => p.id === savedPlan) ? savedPlan : 'best';
    rateBaseInput.value = (!isNaN(savedRate) && savedRate > 0) ? savedRate : C.DEFAULT_TWD_TO_MILEAGE;
    taxToggle.checked = localStorage.getItem(K.TAX_ON) === '1';
    const savedTax = Number(localStorage.getItem(K.TAX_PCT));
    taxPctInput.value = (!isNaN(savedTax) && savedTax >= 0 && savedTax <= 50) ? savedTax : 5;

    function getTwdToMileage() {
        const v = Number(rateBaseInput.value);
        return (!isNaN(v) && v > 0) ? v : C.DEFAULT_TWD_TO_MILEAGE;
    }

    function getTaxMultiplier() {
        if (!taxToggle.checked) return 1;
        return 1 - Math.min(50, Math.max(0, Number(taxPctInput.value) || 0)) / 100;
    }

    function parseVoucherDenomination(name) {
        const m = String(name || '').match(/([\d,]+)/);
        return m ? Number(m[1].replace(/,/g, '')) : null;
    }

    function parsePackCount(name) {
        const m = String(name || '').match(/(\d+)\s*개/);
        return m ? Number(m[1]) : 1;
    }

    async function fetchItem7DayMedian(itemCode, mainType, subType) {
        const cached = U.getCachedMap(K.MILEAGE_TS, itemCode, C.TS_TTL_MS);
        if (cached !== undefined) return { ...cached, fromCache: true };

        const url = `/api/marketplace/items/stats/timeseries?itemCode=${encodeURIComponent(itemCode)}&itemMainType=${encodeURIComponent(mainType || 'CONSUME')}&itemSubType=${encodeURIComponent(subType || 'Consume')}&days=30`;
        try {
            const json = await U.fetchJsonWithRetry(url, 2);
            const points = json?.data?.points || [];
            const valid = points.filter(p => p.sampleCount > 0 && p.medianPrice > 0).slice(-7).map(p => p.medianPrice).sort((a, b) => a - b);
            const result = { median: U.calcMedian(valid), samples: points.reduce((s, p) => s + (p.sampleCount || 0), 0) };
            U.setCachedMap(K.MILEAGE_TS, itemCode, result, C.TS_TTL_MS);
            return { ...result, fromCache: false };
        } catch (err) {
            return { median: null, samples: 0, error: err.message, fromCache: false };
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
            bestMesoPerPoint = null; bestMesoPerTwd = null;
        } else {
            const twdToMileage = getTwdToMileage();
            const best = rateItems[0];
            bestMesoPerPoint = best.mesoPerPointGross * taxMul;
            bestMesoPerTwd = bestMesoPerPoint * twdToMileage;
            const twdPerYi = 1e8 / bestMesoPerTwd;

            rateKpisEl.innerHTML = `
                <div class="rm-kpi-card best"><div class="rm-kpi-label">目前最划算面額${isNet ? ' (扣稅實拿)' : ''}</div><div class="rm-kpi-value">${best.denom.toLocaleString()} 點</div><div class="rm-kpi-sub">最低 ${U.formatYi(best.minPrice)} · 在售 ${best.count} 筆</div></div>
                <div class="rm-kpi-card"><div class="rm-kpi-label">當前比值 (1 億楓幣 ≈ 台幣)</div><div class="rm-kpi-value">NT$ ${twdPerYi.toFixed(2)}</div><div class="rm-kpi-sub">1 台幣 ≈ ${U.formatYi(bestMesoPerTwd)}</div></div>
                <div class="rm-kpi-card"><div class="rm-kpi-label">里程 7 天價格波動</div><div class="rm-kpi-value" style="font-size:18px;">${formatWaveBadge(best.minPrice, best.ts)}</div><div class="rm-kpi-sub">${best.ts?.median ? `7天均價 ${U.formatYi(best.ts.median)}` : '正在查詢波動...'}</div></div>`;

            const rows = rateItems.map((it, idx) => {
                const effMesoPerPoint = it.mesoPerPointGross * taxMul;
                const twdCost = it.denom / twdToMileage;
                const yiPerTwd = (effMesoPerPoint * twdToMileage) / 1e8;
                const twdPerYiRow = 1e8 / (effMesoPerPoint * twdToMileage);
                return `
                    <tr class="${idx === 0 ? 'is-best' : ''}">
                        <td style="font-weight:600; color:#fafafa;">${it.name}${idx === 0 ? '<span class="rm-best-badge">最划算</span>' : ''}</td>
                        <td class="rm-mono">${it.count} 筆</td>
                        <td class="rm-mono" style="color:${idx === 0 ? '#4ade80' : '#f4f4f5'}; font-weight:700;">${U.formatYi(it.minPrice)}</td>
                        <td class="rm-mono">${it.ts?.median ? U.formatYi(it.ts.median) : '-'}</td>
                        <td>${formatWaveBadge(it.minPrice, it.ts)}</td>
                        <td class="rm-mono">${U.formatYi(effMesoPerPoint * 1000)}</td>
                        <td class="rm-mono">NT$ ${twdPerYiRow.toFixed(2)}<div style="font-size:10px; color:#71717a;">1NT$=${yiPerTwd.toFixed(2)}億 · 單張NT$${twdCost.toFixed(0)}</div></td>
                    </tr>`;
            }).join('');

            rateTableWrapEl.innerHTML = `<table class="rm-rate-table"><thead><tr><th>兌換券面額</th><th>在售</th><th>最低掛價</th><th>7天中位數</th><th>波動狀態</th><th>每 1,000 點 ≈ 楓幣${isNet ? ' (實拿)' : ''}</th><th>折合 1 億台幣成本</th></tr></thead><tbody>${rows}</tbody></table>`;
        }

        if (!cashItems.length) {
            cashTableWrapEl.innerHTML = `<p style="color:#71717a;">目前交易所沒有在售的奇幻方塊或每週成長禮包。</p>`;
        } else {
            const cashRows = cashItems.map(it => {
                const netMeso = it.unitPrice * taxMul;
                const unitSuffix = it.subType === 'Cube' ? ' / 顆' : ' / 份';
                const twdUnitTxt = bestMesoPerTwd ? `NT$ ${(netMeso / bestMesoPerTwd).toFixed(2)}${unitSuffix}` : '-';
                const packNote = it.pack > 1 ? `（單顆 ${U.formatYi(it.unitPrice)}）` : '';
                return `
                    <tr>
                        <td style="font-weight:600; color:#fafafa;">${it.name}</td>
                        <td class="rm-mono">${it.count} 筆</td>
                        <td class="rm-mono" style="color:#f4f4f5; font-weight:700;">${U.formatYi(it.minPrice)}<span style="font-size:11px; color:#a1a1aa; font-weight:400;">${packNote}</span></td>
                        <td class="rm-mono">${it.ts?.median ? U.formatYi(it.ts.median) : '-'}</td>
                        <td>${formatWaveBadge(it.minPrice, it.ts)}</td>
                        <td class="rm-mono" style="color:#4ade80; font-weight:700;">${twdUnitTxt}</td>
                    </tr>`;
            }).join('');
            cashTableWrapEl.innerHTML = `<table class="rm-rate-table"><thead><tr><th>道具名稱</th><th>在售</th><th>最低掛價</th><th>7天中位數</th><th>波動狀態</th><th>折合台幣單價${isNet ? ' (扣稅後)' : ''}</th></tr></thead><tbody>${cashRows}</tbody></table>`;
        }
    }

    async function scanMileageRates() {
        rateStatusEl.textContent = '1/2 正在抓取宇宙里程兌換券與現金道具...';
        try {
            const [mileageJson, cubeJson, pkgJson] = await Promise.all([
                U.fetchJsonWithRetry(`/api/marketplace/items/grouped?itemName=${encodeURIComponent('유니버스마일리지')}&size=20`, 2),
                U.fetchJsonWithRetry(`/api/marketplace/items/grouped?itemName=${encodeURIComponent('미라클 큐브')}&size=20`, 2),
                U.fetchJsonWithRetry(`/api/marketplace/items/grouped?itemName=${encodeURIComponent('주간 성장 패키지')}&size=20`, 2),
            ]);

            rateItems = (mileageJson?.data?.items || []).map(x => {
                const denom = parseVoucherDenomination(x.itemName);
                return denom && x.minPrice > 0 ? {
                    code: x.itemCode, mainType: x.itemMainType || 'CONSUME', subType: x.itemSubType || 'Consume',
                    name: U.getZhName(x.itemName, x.itemCode), denom, minPrice: x.minPrice, count: x.onSaleCount || 0,
                    mesoPerPointGross: x.minPrice / denom, ts: null,
                } : null;
            }).filter(Boolean).sort((a, b) => a.mesoPerPointGross - b.mesoPerPointGross);

            const rawCubes = (cubeJson?.data?.items || []).filter(x => x && x.minPrice > 0).map(x => {
                const pack = parsePackCount(x.itemName);
                return {
                    code: x.itemCode, mainType: x.itemMainType || 'CONSUME', subType: x.itemSubType || 'Cube',
                    name: U.getZhName(x.itemName, x.itemCode), pack, minPrice: x.minPrice, unitPrice: x.minPrice / pack, count: x.onSaleCount || 0, ts: null,
                };
            }).sort((a, b) => a.unitPrice - b.unitPrice);

            const rawPkgs = (pkgJson?.data?.items || []).filter(x => x && x.minPrice > 0).map(x => ({
                code: x.itemCode, mainType: x.itemMainType || 'CONSUME', subType: x.itemSubType || 'Consume',
                name: U.getZhName(x.itemName, x.itemCode), pack: 1, minPrice: x.minPrice, unitPrice: x.minPrice, count: x.onSaleCount || 0, ts: null,
            })).sort((a, b) => a.unitPrice - b.unitPrice);

            cashItems = [...rawCubes, ...rawPkgs];
            renderMileageRates();

            const allToFetch = [...rateItems, ...cashItems];
            for (let i = 0; i < allToFetch.length; i++) {
                rateStatusEl.textContent = `2/2 查詢 7 天成交波動 (${i + 1}/${allToFetch.length})...`;
                allToFetch[i].ts = await fetchItem7DayMedian(allToFetch[i].code, allToFetch[i].mainType, allToFetch[i].subType);
                renderMileageRates();
                if (!allToFetch[i].ts.fromCache) await U.sleep(90);
            }
            rateStatusEl.textContent = `完成 · 里程券 ${rateItems.length} 種 / 現金道具 ${cashItems.length} 項 · ${new Date().toLocaleTimeString()}`;
        } catch (err) {
            rateStatusEl.textContent = `抓取失敗: ${err.message}`;
        }
    }

    function updateFromTwd() {
        const twd = Number(calcTwdInput.value);
        if (!bestMesoPerTwd || isNaN(twd) || twd < 0 || calcTwdInput.value === '') { calcMileageInput.value = ''; calcMesoInput.value = ''; return; }
        calcMileageInput.value = Math.round(twd * getTwdToMileage());
        calcMesoInput.value = ((twd * bestMesoPerTwd) / 1e8).toFixed(2);
    }

    function updateFromMileage() {
        const mileage = Number(calcMileageInput.value);
        if (!bestMesoPerPoint || isNaN(mileage) || mileage < 0 || calcMileageInput.value === '') { calcTwdInput.value = ''; calcMesoInput.value = ''; return; }
        calcTwdInput.value = Math.round(mileage / getTwdToMileage());
        calcMesoInput.value = ((mileage * bestMesoPerPoint) / 1e8).toFixed(2);
    }

    function updateFromMeso() {
        const yi = Number(calcMesoInput.value);
        if (!bestMesoPerTwd || !bestMesoPerPoint || isNaN(yi) || yi < 0 || calcMesoInput.value === '') { calcTwdInput.value = ''; calcMileageInput.value = ''; return; }
        const meso = yi * 1e8;
        calcTwdInput.value = Math.round(meso / bestMesoPerTwd);
        calcMileageInput.value = Math.round(meso / bestMesoPerPoint);
    }

    panel.querySelector('#rm-scan-rate').onclick = () => scanMileageRates();
    planSelect.onchange = () => {
        const plan = C.RECHARGE_PLANS.find(p => p.id === planSelect.value);
        localStorage.setItem(K.PLAN, planSelect.value);
        if (plan && plan.rate !== null) { rateBaseInput.value = plan.rate; localStorage.setItem(K.RATE, String(plan.rate)); }
        renderMileageRates(); if (calcTwdInput.value) updateFromTwd();
    };
    rateBaseInput.oninput = () => {
        const v = Number(rateBaseInput.value);
        if (!isNaN(v) && v > 0) { localStorage.setItem(K.RATE, String(v)); planSelect.value = 'custom'; localStorage.setItem(K.PLAN, 'custom'); }
        renderMileageRates(); if (calcTwdInput.value) updateFromTwd();
    };
    taxToggle.onchange = () => { localStorage.setItem(K.TAX_ON, taxToggle.checked ? '1' : '0'); renderMileageRates(); if (calcTwdInput.value) updateFromTwd(); };
    taxPctInput.oninput = () => { localStorage.setItem(K.TAX_PCT, taxPctInput.value); if (taxToggle.checked) { renderMileageRates(); if (calcTwdInput.value) updateFromTwd(); } };
    calcTwdInput.oninput = updateFromTwd;
    calcMileageInput.oninput = updateFromMileage;
    calcMesoInput.oninput = updateFromMeso;

    return {
        onShow: () => { if (!rateItems.length && !cashItems.length) scanMileageRates(); },
    };
};