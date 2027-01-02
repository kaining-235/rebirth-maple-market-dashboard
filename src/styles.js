window.RM = window.RM || {};

window.RM.injectStyles = function () {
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
        #rm-fab .rm-fab-icon { width: 24px; height: 24px; object-fit: contain; image-rendering: pixelated; transition: transform 0.2s ease; }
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
            padding: 5px 14px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; transition: all 0.15s ease;
        }
        .rm-tab-btn:hover { color: #d4d4d8; }
        .rm-tab-btn.active { background: #fafafa; color: #09090b; }

        .rm-header-actions { display: flex; align-items: center; gap: 10px; }
        #rm-clear-cache {
            background: #0f0f12; color: #a1a1aa; border: 1px solid #27272a;
            padding: 5px 12px; border-radius: 7px; font-size: 12px; cursor: pointer; transition: all 0.15s;
        }
        #rm-clear-cache:hover { color: #fafafa; border-color: #52525b; background: #18181b; }
        #rm-close { background: transparent; color: #71717a; border: none; font-size: 22px; line-height: 1; cursor: pointer; padding: 0 4px; }
        #rm-close:hover { color: #fafafa; }

        #rm-body { flex: 1; overflow-y: auto; padding: 16px 18px; font-size: 13px; background: #000000; }
        .rm-view { display: none; }
        .rm-view.active { display: block; }
        .rm-toolbar { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; align-items: center; }

        .rm-btn {
            background: #0e0e11; color: #d4d4d8; border: 1px solid #27272a;
            padding: 7px 14px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; transition: all 0.15s ease;
        }
        .rm-btn:hover { background: #18181b; border-color: #3f3f46; color: #fafafa; }
        .rm-btn.primary { background: #fafafa; border-color: #fafafa; color: #09090b; }
        .rm-btn.primary:hover { background: #e4e4e7; border-color: #e4e4e7; }
        .rm-btn.scanning { background: rgba(248, 113, 113, 0.12); border-color: rgba(248, 113, 113, 0.5); color: #fca5a5; }
        .rm-btn.scanning:hover { background: rgba(248, 113, 113, 0.2); border-color: #f87171; color: #fecaca; }
        .rm-status-text { color: #71717a; font-size: 12px; margin-left: auto; font-variant-numeric: tabular-nums; }

        /* 裝備矩陣切換鈕與武器篩選列 */
        .rm-sub-switch { display: inline-flex; gap: 3px; background: #121215; border: 1px solid #27272a; border-radius: 8px; padding: 3px; }
        .rm-sub-btn { background: transparent; color: #71717a; border: none; border-radius: 6px; padding: 5px 14px; font-size: 12px; font-weight: 600; cursor: pointer; transition: all 0.15s; }
        .rm-sub-btn:hover { color: #e4e4e7; }
        .rm-sub-btn.active { background: #27272a; color: #fafafa; }

        .rm-wp-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
        .rm-wp-pill {
            background: #0c0c0f; color: #a1a1aa; border: 1px solid #27272a; border-radius: 6px;
            padding: 3px 10px; font-size: 11px; font-weight: 600; cursor: pointer; transition: all 0.15s;
        }
        .rm-wp-pill:hover { color: #fafafa; border-color: #52525b; }
        .rm-wp-pill.cat.active { background: rgba(245, 158, 11, 0.2); color: #fcd34d; border-color: rgba(245, 158, 11, 0.5); }

        .rm-wp-badge { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; margin-right: 4px; margin-bottom: 2px; border: 1px solid transparent; }
        .rm-wp-badge.fatal { background: rgba(239, 68, 68, 0.18); color: #fca5a5; border-color: rgba(239, 68, 68, 0.4); }
        .rm-wp-badge.boss  { background: rgba(245, 158, 11, 0.16); color: #fcd34d; border-color: rgba(245, 158, 11, 0.4); }
        .rm-wp-badge.hp    { background: rgba(34, 197, 94, 0.15); color: #86efac; border-color: rgba(34, 197, 94, 0.4); }
        .rm-wp-badge.mp    { background: rgba(56, 189, 248, 0.15); color: #7dd3fc; border-color: rgba(56, 189, 248, 0.4); }
        .rm-wp-badge.flat  { background: #18181b; color: #fafafa; border-color: #3f3f46; }
        .rm-wp-badge.pct   { background: #18181b; color: #e4e4e7; border-color: #3f3f46; }
        .rm-wp-badge.mag   { background: rgba(168, 85, 247, 0.16); color: #d8b4fe; border-color: rgba(168, 85, 247, 0.4); }
        .rm-wp-ts-bar { margin: 10px 0; padding: 10px 14px; background: #09090b; border: 1px solid #222226; border-radius: 10px; font-size: 12px; color: #a1a1aa; display: none; }
        .rm-wp-ts-bar.show { display: block; }
        .rm-wp-empty { background: #09090b; border: 1px solid #1e1e22; border-radius: 10px; padding: 20px; color: #a1a1aa; }
        .rm-wp-panel {
            background: #09090b; border: 1px solid #1e1e22; border-radius: 12px;
            padding: 12px 14px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 10px;
        }
        .rm-wp-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 0; }
        .rm-wp-row-label {
            font-size: 11px; color: #71717a; width: 58px; flex-shrink: 0; font-weight: 600;
        }
        .rm-wp-chip {
            display: inline-flex; align-items: center; gap: 6px;
            height: 34px; box-sizing: border-box; padding: 0 11px;
            font-size: 12px; color: #d4d4d8;
            background: #121216; border: 1px solid #27272a; border-radius: 8px;
            cursor: pointer; user-select: none; transition: border-color 0.15s, background 0.15s;
        }
        .rm-wp-chip:hover { border-color: #3f3f46; background: #16161b; }
        .rm-wp-chip input[type="checkbox"] { margin: 0; width: 14px; height: 14px; cursor: pointer; }
        .rm-wp-chip .rm-tax-input {
            height: 22px; line-height: 22px; padding: 0 4px; width: 42px;
        }
        #rm-wp-search-btn {
            height: 34px; padding: 0 16px; margin-left: auto;
            display: inline-flex; align-items: center; justify-content: center;
        }

        /* 三幣值換算 & 表格共用 */
        .rm-rate-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 16px; }
        .rm-kpi-card { background: #09090b; border: 1px solid #1e1e22; border-radius: 12px; padding: 14px 16px; }
        .rm-kpi-card.best { border-color: rgba(74, 222, 128, 0.45); background: #07120c; }
        .rm-kpi-label { font-size: 11px; color: #71717a; margin-bottom: 6px; letter-spacing: 0.03em; }
        .rm-kpi-value { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 20px; font-weight: 700; color: #fafafa; }
        .rm-kpi-card.best .rm-kpi-value { color: #4ade80; }
        .rm-kpi-sub { font-size: 11px; color: #a1a1aa; margin-top: 4px; }

        .rm-calc-box { background: #09090b; border: 1px solid #1e1e22; border-radius: 12px; padding: 16px; margin-bottom: 16px; }
        .rm-calc-top { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid #1a1a1e; }
        .rm-calc-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; align-items: end; }
        .rm-input-group label { display: block; font-size: 11px; color: #a1a1aa; margin-bottom: 6px; }
        .rm-input, .rm-select { background: #121216; color: #fafafa; border: 1px solid #27272a; border-radius: 8px; padding: 8px 12px; font-size: 13px; outline: none; box-sizing: border-box; }
        .rm-input { width: 100%; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 14px; }
        .rm-select { min-width: 260px; cursor: pointer; }
        .rm-input:focus, .rm-select:focus { border-color: #52525b; }
        .rm-tax-wrap { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #d4d4d8; background: #121216; border: 1px solid #27272a; border-radius: 8px; padding: 5px 10px; }
        .rm-tax-input { width: 46px; background: #09090b; color: #fafafa; border: 1px solid #3f3f46; border-radius: 5px; padding: 2px 5px; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; text-align: center; }

        .rm-sec-title { font-size: 12px; font-weight: 700; color: #a1a1aa; letter-spacing: 0.04em; margin: 18px 0 8px; }
        .rm-rate-table { width: 100%; border-collapse: collapse; font-size: 13px; background: #09090b; border: 1px solid #1e1e22; border-radius: 10px; overflow: hidden; }
        .rm-rate-table th, .rm-rate-table td { padding: 12px 14px; border-bottom: 1px solid #1a1a1e; text-align: left; vertical-align: middle; }
        .rm-rate-table th { background: #0e0e11; color: #a1a1aa; font-size: 12px; font-weight: 600; }
        .rm-rate-table tr.is-best { background: rgba(22, 94, 70, 0.22); }
        .rm-best-badge { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; background: #165e46; color: #86efac; margin-left: 6px; }

        /* BOSS 卡片牆 */
        .rm-boss-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 14px; }
        .rm-boss-card { background: #09090b; border: 1px solid #1e1e22; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; transition: border-color 0.18s ease, box-shadow 0.18s ease; }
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
        .rm-book-item { display: flex; align-items: center; gap: 10px; padding: 7px 9px; background: #050507; border: 1px solid #18181b; border-radius: 8px; cursor: pointer; transition: background 0.12s ease, border-color 0.12s ease; }
        .rm-book-item:hover { background: #121216; border-color: #3f3f46; }
        .rm-book-icon { width: 28px; height: 28px; object-fit: contain; flex-shrink: 0; background: #121216; border-radius: 6px; padding: 2px; }
        .rm-book-info { flex: 1; min-width: 0; }
        .rm-book-title { font-size: 12px; font-weight: 600; color: #f4f4f5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .rm-book-sub { font-size: 10px; color: #71717a; margin-top: 2px; display: flex; gap: 6px; align-items: center; }
        .rm-book-price-col { text-align: right; flex-shrink: 0; }
        .rm-book-price { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; font-weight: 700; color: #f4f4f5; }
        .rm-book-diff { font-size: 10px; font-family: ui-monospace, SFMono-Regular, monospace; margin-top: 1px; }

        /* 裝備行情熱力圖 */
        .rm-job-tabs { display: flex; gap: 22px; border-bottom: 1px solid #1c1c20; margin-bottom: 16px; align-items: center; padding-left: 4px; }
        .rm-job-tab { background: transparent; color: #71717a; border: none; padding: 10px 2px; font-size: 13px; font-weight: 600; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; transition: all 0.15s ease; }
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
        .rm-hm-cell { display: flex; flex-direction: column; justify-content: center; align-items: flex-end; padding: 12px 14px; min-height: 58px; cursor: pointer; transition: filter 0.12s ease, box-shadow 0.12s ease; }
        .rm-hm-cell:hover { filter: brightness(1.18); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.28); }
        .rm-hm-cell.selected { box-shadow: inset 0 0 0 2px #fafafa; }
        .rm-hm-empty { text-align: right; padding: 12px 14px; color: #3f3f46; font-size: 13px; background: #0a0a0c; }

        .hm-flat { background: #141418; } .hm-cheap-1 { background: #122922; } .hm-cheap-2 { background: #154032; } .hm-cheap-3 { background: #165e46; }
        .hm-exp-1 { background: #2c161a; } .hm-exp-2 { background: #461c22; } .hm-exp-3 { background: #64212a; }

        .rm-hm-price { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 15px; font-weight: 700; color: #fafafa; line-height: 1.2; }
        .rm-hm-sub { font-size: 11px; color: rgba(255,255,255,0.68); margin-top: 3px; font-variant-numeric: tabular-nums; }
        .rm-hm-sub.cheap { color: #86efac; } .rm-hm-sub.exp { color: #fca5a5; }
        .rm-diff-cheap { color: #4ade80; font-family: ui-monospace, SFMono-Regular, monospace; font-weight: 600; }
        .rm-diff-exp { color: #f87171; font-family: ui-monospace, SFMono-Regular, monospace; font-weight: 600; }
        .rm-allstat-tag { font-size: 10px; color: #a1a1aa; font-family: ui-monospace, SFMono-Regular, monospace; }

        /* 卷軸進度條與明細 */
        .rm-scroll-wrap { display: flex; flex-direction: column; gap: 5px; max-width: 215px; }
        .rm-scroll-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .rm-proc-pill { display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; border-radius: 999px; font-size: 10px; font-weight: 600; white-space: nowrap; }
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
        .rm-scroll-seg.ok { background: #4ade80; } .rm-scroll-seg.fail { background: #7f1d1d; } .rm-scroll-seg.rem { background: #27272a; }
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
};