/* 渐进增强：只组织 Hugo 已生成的卡片，保留原始内容、内部链接与锚点。 */
(() => {
    const page = document.querySelector('.roadmap-page');
    const guide = page.querySelector('.route');
    const source = page.querySelector(':scope > .post-content');
    const stages = Array.from(guide.querySelectorAll('.route-stage'));
    const consoles = Array.from(source.querySelectorAll('section.roadmap-console'));
    const active = consoles.find(c => c.classList.contains('is-phase-active'));
    // 新阶段尚未配置导读时直接保留原文，避免把新记录藏起来。
    if (!active || stages.length !== consoles.length ||
        stages.some((s, i) => s.dataset.phase !== consoles[i].id)) return;

    if (source.querySelector('.roadmap-phase-drawer-body > :not(.ms-card)')) return;
    const cards = JSON.parse(guide.dataset.cards);
    const grid = guide.querySelector('.route-grid');
    const path = guide.querySelector('.route-path');
    const matrix = guide.querySelector('#matrix');
    const phaseName = {done: '已收官', active: '当前', planning: '规划'};
    const state = c => c.classList.contains('is-phase-done') ? 'done' :
        c.classList.contains('is-phase-active') ? 'active' : 'planning';
    const text = (node, selector) => node.querySelector(selector)?.textContent.trim() || '';
    const el = (type, cls, label) => {
        const node = document.createElement(type);
        node.className = cls;
        if (label) node.textContent = label;
        return node;
    };
    const link = (id, name, cls) => {
        const a = el('a', cls, name);
        a.href = '#' + id;
        return a;
    };
    const activeId = active.id;
    const stamp = text(consoles[0], '.roadmap-phase-dates').match(/\d+年\d+月\d+日/);
    if (stamp) guide.querySelector('[data-start]').textContent = stamp[0].replace(/[年月]/g, '.').replace('日','') + ' 启程';

    /* 新旧阶段之间有时先写说明，再放控制台。以分隔线和控制台共同划分归属。 */
    const groups = consoles.map(() => []);
    let group = 0;
    for (const node of Array.from(source.children)) {
        if (node.matches('.roadmap-north-star, .roadmap-macro-bar')) {
            guide.querySelector('#purpose .md-content').append(node);
        } else if (node.matches('hr')) {
            group = Math.min(group + 1, stages.length);
        } else if (node.matches('h2') && node.textContent.includes('支线探索')) {
            group = stages.length;
            guide.querySelector('#branches .md-content').append(node);
        } else if (group === stages.length) {
            guide.querySelector('#branches .md-content').append(node);
        } else {
            if (consoles.includes(node)) group = consoles.indexOf(node);
            groups[group].push(node);
        }
    }

    const aliases = {
        's-pre': '前置', 's-goal': '目标', 'mini-vllm': '主干', 's3-long-context': 'S3.5',
        'h-ref': '参考', 'i2-windows': 'I2', 'i3-model-v4': 'I3', 'i3-qwen-lineage': '番外',
        'v4-pro-flash-comparison': '对照', 'agent-team-stock-delivery': '支线'
    };
    function milestone(card, mainNames) {
        const id = card.id;
        const code = aliases[id] || text(card, '.ms-code').replace(/^↳\s*/, '');
        const original = text(card, '.ms-title');
        const [short, ask] = cards[id] || [];
        const status = text(card, '.ms-status').replace(/^[✓◎◌]\s*/, '').split(/[ ·（]/)[0];
        const kind = card.classList.contains('is-done') ? 'done' : card.classList.contains('is-next') ? 'next' : 'planning';
        const row = el('details', 'route-step');
        row.id = id;
        row.dataset.state = kind;
        if (!mainNames.has(id)) row.classList.add('minor');
        const summary = el('summary', '');
        const name = el('span', 'route-topic', short || mainNames.get(id) || original.split('：')[0]);
        const question = ask || text(card, '.ms-question-text');
        if (question) name.append(el('small', '', question));
        const badge = el('span', 'route-status', status);
        badge.title = text(card, '.ms-status');
        summary.append(el('span', 'route-code', code), name, badge);
        row.append(summary);
        const detail = el('div', 'post-content md-content route-detail');
        // 只保留一层折叠，旧标题、日期、边界、笔记和验收全文原样保留。
        const inner = card.querySelector(':scope > details.ms-details');
        if (inner) inner.replaceWith(inner.querySelector('.ms-card-body'));
        card.removeAttribute('id');
        card.append(link(id, '本条固定链接 #', 'route-permalink'));
        detail.append(card);
        row.append(detail);
        return row;
    }

    stages.forEach((panel, i) => {
        const c = consoles[i];
        const id = c.id;
        const st = state(c);
        const nav = path.children[i];
        const name = text(nav, '.route-name');
        const number = text(nav, '.route-no');
        const count = text(c, '.roadmap-console-stat strong');
        const dates = text(c, '.roadmap-phase-dates');
        const stepLinks = Array.from(c.querySelectorAll('a.roadmap-step'));
        const mainNames = new Map(stepLinks.map(a => [a.hash.slice(1), text(a, '.roadmap-step-name')]));
        nav.dataset.state = st;
        nav.querySelector('.route-state').textContent = phaseName[st];
        const node = guide.querySelector('.route-node[href="#' + id + '"]');
        node.dataset.state = st;
        const segment = guide.querySelector('[data-to="' + id + '"]');
        if (segment) segment.dataset.state = st;
        panel.dataset.state = st;
        panel.querySelector('.route-stage-meta strong').textContent =
            '阶段 ' + number + '  ·  ' + (st === 'active' ? '正在探索' : phaseName[st]);
        panel.querySelector('.route-stage-meta span').textContent = count ? '主里程碑  ' + count : '方向与依赖';
        if (dates) panel.querySelector('.route-stage-meta strong').append(el('small','', dates));
        const detail = panel.querySelector('.route-record .md-content');
        const steps = panel.querySelector('.route-steps');
        const links = panel.querySelector('.route-links');
        const all = [];
        for (const part of groups[i]) {
            if (part.matches('.roadmap-phase-drawer')) {
                all.push(...part.querySelectorAll('.ms-card'));
            } else if (part.matches('.ms-card')) {
                all.push(part);
            } else {
                detail.append(part);
            }
        }

        const byId = new Map(all.map(card => [card.id, card]));
        panel.querySelectorAll('.route-focus a').forEach(a => {
            const target = byId.get(a.hash.slice(1));
            if (!target || (a.dataset.when && !target.classList.contains('is-' + a.dataset.when))) a.remove();
        });
        // 同日验收时，取正文中排在后面的子任务及其最后一篇实录。
        const latest = all.slice().reverse().filter(card => card.matches('.is-done') && card.querySelector('.ms-note-link'))
            .sort((a,b) => text(b, '.ms-date').localeCompare(text(a, '.ms-date')))[0];
        if (latest) {
            const note = Array.from(latest.querySelectorAll('.ms-note-link')).pop();
            const a = el('a', '', '最近的笔记 ↗');
            a.href = note.href;
            a.title = note.textContent;
            links.append(a);
        }
        c.querySelectorAll('a.roadmap-meta-link').forEach(a => links.append(a.cloneNode(true)));
        const record = panel.querySelector('.route-record');
        if (!mainNames.size) {
            record.open = true;
            record.querySelector('summary').textContent = '规划与前置依赖';
            panel.insertBefore(record, steps);
        }
        if (all.length) steps.append(el('h3','',mainNames.size ? '里程碑与验收' : '专项与支线'));
        let later;
        for (const card of all) {
            // 当前阶段的中远期计划可展开，锚点会自动打开所有上层容器。
            if (id === 'phase-03' && card.id === 's3' && card.matches('.is-planning')) {
                later = el('details','route-later');
                later.append(el('summary','', '后续规划与交付边界'));
                steps.append(later);
            }
            const row = milestone(card, mainNames);
            (later || steps).append(row);
        }
        c.removeAttribute('id');
        panel.id = id;
        const line = el('div','route-matrix-row');
        const title = link(id, number + '　' + name, 'route-matrix-title');
        title.append(el('span','',count || phaseName[st]));
        line.append(title);
        const cells = el('div','route-cells');
        for (const step of stepLinks) {
            const cell = link(step.hash.slice(1), text(step,'.roadmap-step-code'), 'route-cell');
            const row = document.getElementById(cell.hash.slice(1));
            cell.dataset.state = row?.dataset.state || 'planning';
            const label = text(step,'.roadmap-step-name');
            const status = row ? text(row, '.route-status') : phaseName[st];
            cell.title = label + ' · ' + status;
            cell.setAttribute('aria-label', cell.textContent + ' ' + cell.title);
            if (cell.dataset.state === 'next' || status === '收官') {
                cell.append(el('small', '', status));
            }
            cell.append(el('span','', label));
            cells.append(cell);
        }
        if (!stepLinks.length) cells.append(link(id,'查看方向与依赖 →','route-plan'));
        line.append(cells);
        matrix.append(line);
    });

    guide.hidden = false;
    source.hidden = true;
    page.classList.add('route-ready');
    let selected = activeId;
    const views = guide.querySelectorAll('[data-view]');
    function select(id, matrixMode) {
        selected = id;
        grid.hidden = matrixMode;
        matrix.hidden = !matrixMode;
        stages.forEach(p => p.hidden = p.id !== id);
        for (const a of guide.querySelectorAll('.route-path a, .route-node')) {
            if (!matrixMode && a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'location');
            else a.removeAttribute('aria-current');
        }
        const mark = path.querySelector('[aria-current]');
        if (mark && path.scrollWidth > path.clientWidth) {
            path.scrollLeft += mark.getBoundingClientRect().left - path.getBoundingClientRect().left
                + (mark.offsetWidth - path.clientWidth) / 2;
        }
        views.forEach(a => a.setAttribute('aria-current', String((a.dataset.view === 'matrix') === matrixMode)));
    }
    function follow(hash, scroll) {
        let id;
        try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
        const target = document.getElementById(id);
        if (!target || !guide.contains(target)) {
            if (!id || id === 'top') select(activeId, false);
            return;
        }
        const stage = target.closest('.route-stage');
        if (stage || target === matrix || id === 'route') select(stage?.id || selected, target === matrix);
        for (let p = target; p && p !== guide; p = p.parentElement) {
            if (p.tagName === 'DETAILS') p.open = true;
        }
        if (scroll) {
            const dest = target === stage || id === 'route' ? grid : target;
            dest.scrollIntoView({block: 'start', behavior: 'instant'});
        }
    }
    guide.addEventListener('click', event => {
        const a = event.target.closest('a[href^="#"]');
        if (!a || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        const withinView = a.closest('.route-path, .route-views') && guide.querySelector('.route-hero').getBoundingClientRect().bottom >= parseFloat(getComputedStyle(guide.querySelector('#route')).top);
        const hash = a.getAttribute('href');
        if (location.hash !== hash) history.pushState(null, '', hash);
        follow(hash, !withinView);
    });
    window.addEventListener('hashchange', () => follow(location.hash, true));
    select(activeId, false);
    follow(location.hash, Boolean(location.hash));
})();
