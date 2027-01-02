window.RM = window.RM || {};

window.RM.initBossModule = function (panel) {
    const C = window.RM.CONFIG;
    const K = window.RM.KEYS;
    const U = window.RM.utils;

    const bossCardsEl = panel.querySelector('#rm-boss-cards');
    const bossStatusEl = panel.querySelector('#rm-boss-status');
    const hideNoSaleChk = panel.querySelector('#rm-hide-nosale');
    const scanAllBtn = panel.querySelector('#rm-scan-all-bosses');

    let bossListCache = null;
    let bookPriceMap = {};
    let currentBossScanToken = 0;
    let isBossScanning = false;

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

    function hydrateBookPricesFromCache() {
        if (!bossListCache) return;
        bossListCache.forEach(boss => {
            boss.books.forEach(book => {
                const p = U.getCachedMap(K.BOOK_PRICE, book.itemId, C.BOOK_PRICE_TTL_MS);
                const t = U.getCachedMap(K.BOOK_TS, book.itemId, C.TS_TTL_MS);
                if (p !== undefined) bookPriceMap[book.itemId] = { ...p, ts: t ? { ...t, fromCache: true } : null };
            });
        });
    }

    async function fetchSkillBookPrice(itemId) {
        const cached = U.getCachedMap(K.BOOK_PRICE, itemId, C.BOOK_PRICE_TTL_MS);
        if (cached !== undefined) return { ...cached, fromCache: true };

        const url = `/api/marketplace/items/grouped/options?itemCode=${encodeURIComponent(itemId)}&itemMainType=CONSUME&itemSubType=Consume&size=100`;
        try {
            const json = await U.fetchJsonWithRetry(url, 2);
            const items = json?.data?.items || [];
            const prices = items.map(x => x.minPrice).filter(p => typeof p === 'number' && p > 0).sort((a, b) => a - b);
            const result = {
                minPrice: prices.length ? prices[0] : null,
                count: items.reduce((sum, x) => sum + (typeof x.onSaleCount === 'number' ? x.onSaleCount : 1), 0),
            };
            U.setCachedMap(K.BOOK_PRICE, itemId, result, C.BOOK_PRICE_TTL_MS);
            return { ...result, fromCache: false };
        } catch (err) {
            return { minPrice: null, count: 0, error: err.message, fromCache: false };
        }
    }

    async function fetchSkillBook7DayMedian(itemId) {
        const cached = U.getCachedMap(K.BOOK_TS, itemId, C.TS_TTL_MS);
        if (cached !== undefined) return { ...cached, fromCache: true };

        const url = `/api/marketplace/items/stats/timeseries?itemCode=${encodeURIComponent(itemId)}&itemMainType=CONSUME&itemSubType=Consume&days=30`;
        try {
            const json = await U.fetchJsonWithRetry(url, 2);
            const points = json?.data?.points || [];
            const valid = points.filter(p => p.sampleCount > 0 && p.medianPrice > 0).slice(-7).map(p => p.medianPrice).sort((a, b) => a - b);
            const result = { median: U.calcMedian(valid), samples: points.reduce((s, p) => s + (p.sampleCount || 0), 0) };
            U.setCachedMap(K.BOOK_TS, itemId, result, C.TS_TTL_MS);
            return { ...result, fromCache: false };
        } catch (err) {
            return { median: null, samples: 0, error: err.message, fromCache: false };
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
                const priceText = b.minPrice ? U.formatYi(b.minPrice) : (b.error ? '錯誤' : '無在售');
                const priceColor = b.minPrice >= 1e8 ? '#4ade80' : (b.minPrice ? '#f4f4f5' : '#52525b');
                const iconHtml = b.img ? `<img class="rm-book-icon" src="${b.img}" loading="lazy" alt="">` : '';
                return `
                    <div class="rm-book-item" data-id="${b.itemId}">
                        ${iconHtml}
                        <div class="rm-book-info">
                            <div class="rm-book-title" title="${b.name}">${b.name}</div>
                            <div class="rm-book-sub">${b.jobsText ? `<span class="rm-badge">${b.jobsText}</span>` : ''}<span>在售 ${b.count} 筆</span></div>
                        </div>
                        <div class="rm-book-price-col">
                            <div class="rm-book-price" style="color:${priceColor};">${priceText}</div>
                            <div class="rm-book-diff">${formatShortDiff(b.minPrice, b.ts)}</div>
                        </div>
                    </div>`;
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
                            <div class="rm-boss-top-price">${hasTop ? U.formatYi(boss.topPrice) : '-'}</div>
                        </div>
                    </div>
                    <div class="rm-book-list">${booksHtml}</div>
                </div>`;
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

    async function initBossTab() {
        if (bossListCache) { renderBossCards(); return; }
        const cached = U.loadJsonStorage(K.BOSS, null);
        if (cached && Date.now() - cached.t < C.LOCALE_TTL_MS && Array.isArray(cached.list) && cached.list.length > 0) {
            bossListCache = cached.list;
            hydrateBookPricesFromCache();
            renderBossCards();
            bossStatusEl.textContent = `已載入 ${bossListCache.length} 隻 BOSS [快取] · 自動掃描最新市價中...`;
            return;
        }
        bossStatusEl.textContent = '正在載入官網怪物與物品圖鑑...';
        try {
            const { monstersUrl, itemsUrl } = U.detectAssetUrls();
            const [monstersJson, itemsJson] = await Promise.all([
                U.fetchJsonWithRetry(monstersUrl, 1),
                U.fetchJsonWithRetry(itemsUrl, 1),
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
                        jobsText: jobsArr.map(j => C.JOB_ZH[j] || j).join('/'),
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
                        monsterId: m.monsterId, name: m.loc?.zhTw || m.loc?.zhCn || m.name || '未知BOSS',
                        level: m.level || 0, img: m.img || '', books: skillBooks,
                    });
                }
            });
            bosses.sort((a, b) => b.level - a.level);
            bossListCache = bosses;
            U.saveJsonStorage(K.BOSS, { t: Date.now(), list: bosses });
            hydrateBookPricesFromCache();
            renderBossCards();
            bossStatusEl.textContent = `共載入 ${bosses.length} 隻 BOSS · 正在背景掃描市價...`;
        } catch (err) {
            bossStatusEl.textContent = `載入失敗: ${err.message}`;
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
                const t = U.getCachedMap(K.BOOK_TS, itemId, C.TS_TTL_MS);
                bookPriceMap[itemId] = { ...p, ts: t ? { ...t, fromCache: true } : null };
                if (!p.fromCache) {
                    if ((i + 1) % 8 === 0 || i === ids.length - 1) renderBossCards();
                    await U.sleep(90);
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

    return {
        initBossTab,
        scanAllBossSkillBooks,
        isScanning: () => isBossScanning,
        reset: () => {
            currentBossScanToken++;
            setBossScanningUI(false);
            bossListCache = null;
            bookPriceMap = {};
            bossStatusEl.textContent = '已清除所有快取，重新載入中...';
            initBossTab();
        },
    };
};