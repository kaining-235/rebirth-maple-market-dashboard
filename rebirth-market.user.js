// ==UserScript==
// @name         Rebirth Maple 交易所增強儀表板
// @namespace    https://github.com/kaining-235/rebirth-maple-market-dashboard
// @version      1.6
// @description  純黑極簡風格 · BOSS 技能書自動加載卡片牆 + 裝備矩陣(防具熱力圖 / 武器全自訂篩選) + 三幣值聯動換算 & 現金道具行情
// @match        https://rebirth-maple.com/*
// @require      https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/src/config.js
// @require      https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/src/utils.js
// @require      https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/src/styles.js
// @require      https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/src/boss.js
// @require      https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/src/armour.js
// @require      https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/src/weapon.js
// @require      https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/src/currency.js
// @updateURL    https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/rebirth-market.user.js
// @downloadURL  https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/rebirth-market.user.js
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const RM = window.RM;
    const C = RM.CONFIG;
    const U = RM.utils;

    RM.injectStyles();

    const fab = document.createElement('button');
    fab.id = 'rm-fab';
    fab.innerHTML = `<img class="rm-fab-icon" src="https://raw.githubusercontent.com/kaining-235/rebirth-maple-market-dashboard/main/images/bubble-fish.png" alt=""><span>市場面板</span>`;
    document.body.appendChild(fab);

    const panel = document.createElement('div');
    panel.id = 'rm-panel';
    panel.innerHTML = `
        <div id="rm-header">
            <span id="rm-title">REBIRTH MARKET · v1.6</span>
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
            <!-- 分頁 1：BOSS 技能書 -->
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

            <!-- 分頁 2：裝備矩陣（防具熱力圖 / 武器市場） -->
            <div id="rm-view-equip" class="rm-view">
                <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
                    <div class="rm-sub-switch">
                        <button class="rm-sub-btn active" data-eqmode="armour">防具熱力圖</button>
                        <button class="rm-sub-btn" data-eqmode="weapon">武器市場</button>
                    </div>
                    <span id="rm-status" class="rm-status-text">點選上方職業開始掃描</span>
                </div>

                <div id="rm-eq-armour">
                    <div class="rm-job-tabs">
                        ${Object.entries(C.JOB_CONFIG).map(([k, v]) => `<button class="rm-job-tab" data-job="${k}">${v.label}</button>`).join('')}
                    </div>
                    <div id="rm-content"><p style="color:#71717a;">點擊上方任一職業，以行情熱力圖呈現職業防具與通用飾品（披風/耳環/墜飾）各 % 數最低掛價，並自動併入<strong>全屬性 %</strong>。</p></div>
                    <div id="rm-detail"></div>
                </div>

                    <div id="rm-eq-weapon" style="display:none;">
                    <div class="rm-wp-panel">
                        <div class="rm-wp-row">
                            <span class="rm-wp-row-label">特殊詞條</span>
                            <label class="rm-wp-chip">
                                <input type="checkbox" id="rm-wp-c-hp" checked style="accent-color:#4ade80;" />
                                <span>HP 吸收 ≥</span>
                                <input type="number" id="rm-wp-v-hp" class="rm-tax-input" min="1" max="10" value="1" />
                                <span>%</span>
                            </label>
                            <label class="rm-wp-chip">
                                <input type="checkbox" id="rm-wp-c-mp" style="accent-color:#38bdf8;" />
                                <span>MP 吸收 ≥</span>
                                <input type="number" id="rm-wp-v-mp" class="rm-tax-input" min="1" max="10" value="1" />
                                <span>%</span>
                            </label>
                            <label class="rm-wp-chip">
                                <input type="checkbox" id="rm-wp-c-boss" style="accent-color:#f59e0b;" />
                                <span>BOSS 傷 ≥</span>
                                <input type="number" id="rm-wp-v-boss" class="rm-tax-input" min="1" max="200" value="20" />
                                <span>%</span>
                            </label>
                            <label class="rm-wp-chip">
                                <input type="checkbox" id="rm-wp-c-pvp" style="accent-color:#f87171;" />
                                <span>PVP 致命傷</span>
                            </label>
                        </div>
                        <div class="rm-wp-row">
                            <span class="rm-wp-row-label">輸出屬性</span>
                            <label class="rm-wp-chip">
                                <input type="checkbox" id="rm-wp-c-mag" style="accent-color:#a855f7;" />
                                <span>魔攻 % ≥</span>
                                <input type="number" id="rm-wp-v-mag" class="rm-tax-input" min="1" max="100" value="6" />
                                <span>%</span>
                            </label>
                            <label class="rm-wp-chip">
                                <input type="checkbox" id="rm-wp-c-physf" style="accent-color:#fafafa;" />
                                <span>固定物攻 ≥</span>
                                <input type="number" id="rm-wp-v-physf" class="rm-tax-input" min="1" max="200" value="12" />
                            </label>
                            <label class="rm-wp-chip">
                                <input type="checkbox" id="rm-wp-c-physp" style="accent-color:#e4e4e7;" />
                                <span>物攻 % ≥</span>
                                <input type="number" id="rm-wp-v-physp" class="rm-tax-input" min="1" max="100" value="6" />
                                <span>%</span>
                            </label>
                            <button id="rm-wp-search-btn" class="rm-btn primary">重新抓取</button>
                        </div>
                    </div>
                    <div class="rm-wp-row" id="rm-wp-cat-bar" style="display:none; margin-bottom:10px;"></div>
                    <div id="rm-wp-ts-bar" class="rm-wp-ts-bar"></div>
                    <div id="rm-wp-table-wrap"></div>
                </div>
            </div>

            <!-- 分頁 3：三幣值聯動換算 & 現金道具 -->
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
                        <select id="rm-plan-select" class="rm-select">${C.RECHARGE_PLANS.map(p => `<option value="${p.id}">${p.label}</option>`).join('')}</select>
                        <div style="display:flex; align-items:center; gap:6px;">
                            <span style="font-size:11px; color:#a1a1aa;">NT$1 ≈</span>
                            <input id="rm-rate-base" class="rm-input" style="width:92px; padding:6px 8px; font-size:13px;" type="number" step="0.01" min="0.1" />
                            <span style="font-size:11px; color:#a1a1aa;">宇宙點數</span>
                        </div>
                    </div>
                    <div class="rm-calc-grid">
                        <div class="rm-input-group"><label>台幣 (NT$)</label><input id="rm-calc-twd" class="rm-input" type="number" placeholder="輸入台幣，例如 1000" /></div>
                        <div class="rm-input-group"><label>宇宙點數 (里程)</label><input id="rm-calc-mileage" class="rm-input" type="number" placeholder="輸入點數，例如 50000" /></div>
                        <div class="rm-input-group"><label id="rm-calc-meso-label">楓幣 (億)</label><input id="rm-calc-meso" class="rm-input" type="number" step="0.1" placeholder="輸入億數，例如 100" /></div>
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

    const bossMod = RM.initBossModule(panel);
    RM.initArmourModule(panel);
    const weaponMod = RM.initWeaponModule(panel);
    const currencyMod = RM.initCurrencyModule(panel);

    let bossAutoScannedOnce = false;

    panel.querySelectorAll('.rm-tab-btn').forEach(btn => {
        btn.onclick = () => {
            panel.querySelectorAll('.rm-tab-btn').forEach(b => b.classList.remove('active'));
            panel.querySelectorAll('.rm-view').forEach(v => v.classList.remove('active'));
            btn.classList.add('active');
            panel.querySelector(`#rm-view-${btn.dataset.tab}`).classList.add('active');
            if (btn.dataset.tab === 'boss') bossMod.initBossTab();
            if (btn.dataset.tab === 'rate') currencyMod.onShow();
        };
    });

    const eqArmourEl = panel.querySelector('#rm-eq-armour');
    const eqWeaponEl = panel.querySelector('#rm-eq-weapon');
    const statusEl = panel.querySelector('#rm-status');

    panel.querySelectorAll('.rm-sub-btn[data-eqmode]').forEach(btn => {
        btn.onclick = () => {
            panel.querySelectorAll('.rm-sub-btn[data-eqmode]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const isWeapon = btn.dataset.eqmode === 'weapon';
            eqArmourEl.style.display = isWeapon ? 'none' : 'block';
            eqWeaponEl.style.display = isWeapon ? 'block' : 'none';
            if (isWeapon) weaponMod.onShow();
            else statusEl.textContent = '點選上方職業開始掃描';
        };
    });

    fab.onclick = () => {
        panel.classList.toggle('open');
        if (panel.classList.contains('open')) {
            U.loadOfficialLocale();
            bossMod.initBossTab().then(() => {
                if (!bossAutoScannedOnce && !bossMod.isScanning()) {
                    bossAutoScannedOnce = true;
                    bossMod.scanAllBossSkillBooks();
                }
            });
        }
    };

    panel.querySelector('#rm-close').onclick = () => panel.classList.remove('open');
    panel.querySelector('#rm-clear-cache').onclick = () => {
        U.clearAllCache();
        statusEl.textContent = '已清除所有 localStorage 快取';
        bossMod.reset();
    };
})();