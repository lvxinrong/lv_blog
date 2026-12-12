/* 无脚本时版本和旧记录按顺序完整输出。使用原生链接，允许直接分享版本与时刻。 */
(() => {
    const root = document.querySelector('.wk');
    if (!root) return;
    const picker = root.querySelector('[data-choices]');
    const panes = Array.from(root.querySelectorAll('[data-pane]'));
    const links = Array.from(root.querySelectorAll('[data-option]'));
    const fold = root.querySelector('.wk-evolution');
    if (fold) {
        const small = window.matchMedia('(max-width: 768px)');
        if (small.matches) fold.open = false;
        small.addEventListener('change', () => { if (!small.matches) fold.open = true; });
    }
    const journal = root.querySelector('#journal');
    const filters = root.querySelector('.wk-filters');
    const entries = Array.from(root.querySelectorAll('#journal .timeline-entry'));
    const buttons = Array.from(root.querySelectorAll('[data-filter]'));
    const matches = (item, phase) => phase === 'all' || item.dataset.phase === phase;

    function filter(phase) {
        if (!filters) return;
        buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === phase)));
        entries.forEach(entry => entry.hidden = !matches(entry, phase));
        journal.querySelectorAll('.timeline-year, .timeline-month').forEach(group => {
            const count = group.querySelectorAll('.timeline-entry:not([hidden])').length;
            group.hidden = !count;
            group.querySelector('.timeline-count').textContent = count + ' 篇';
        });
        filters.querySelector('[role=status]').textContent =
            entries.filter(entry => !entry.hidden).length + ' 篇';
    }
    if (filters) {
        buttons.forEach(button => {
            button.hidden = !entries.some(entry => matches(entry, button.dataset.filter));
            button.addEventListener('click', () => filter(button.dataset.filter));
        });
        filter('all');
        filters.hidden = false;
    }
    function select(id) {
        if (!picker || !panes.length) return;
        const current = panes.find(p => p.id === id) || panes.find(p => p.id === picker.dataset.default) || panes[0];
        panes.forEach(p => p.hidden = p !== current);
        links.forEach(link => {
            if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
        });
    }
    function locate() {
        let id;
        try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
        const target = document.getElementById(id);
        if (!id || target?.matches('[data-pane]')) select(id);
        if (!target || !root.contains(target)) return;
        if (target.closest('[hidden]') && journal?.contains(target)) filter('all');
        for (let node = target; node && node !== root; node = node.parentElement) {
            if (node.tagName === 'DETAILS') node.open = true;
        }
        (target.matches('[data-pane]') ? picker : target).scrollIntoView({block: 'start', behavior: 'instant'});
    }
    links.forEach(link => link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (fold) fold.open = true;
        select(link.hash.slice(1));
        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    }));
    root.querySelectorAll('a[href="#original"]').forEach(a => a.addEventListener('click', event => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
            root.querySelector('#original').open = true;
    }));
    select(location.hash.slice(1));
    window.addEventListener('hashchange', locate);
    if (location.hash) locate();
})();
