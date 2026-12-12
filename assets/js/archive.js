/* 原始 HTML 是完整归档。筛选只改可见性，保留旧年月锚点与原文地址。 */
(() => {
    const root = document.querySelector('.shelf');
    if (!root) return;
    const controls = root.querySelector('.shelf-tools');
    const search = controls.querySelector('input[type=search]');
    const abstracts = controls.querySelector('input[type=checkbox]');
    const menu = controls.querySelector('select');
    const picks = Array.from(controls.querySelectorAll('[data-pick]'));
    const normal = value => value.normalize('NFKC').toLowerCase().trim();
    const records = Array.from(root.querySelectorAll('article'), row => ({
        row, series: row.dataset.series, keywords: normal(row.dataset.keywords)
    }));
    const years = Array.from(root.querySelectorAll('.shelf-year'));
    const status = controls.querySelector('[role=status]');
    function render(updateURL = true) {
        const words = normal(search.value).split(/\s+/);
        const chosen = menu.value;
        let total = 0;
        for (const {row, series, keywords} of records) {
            row.hidden = (chosen && chosen !== series) || !words.every(word => keywords.includes(word));
            if (!row.hidden) total++;
        }
        for (const year of years) {
            const sum = year.querySelectorAll('article:not([hidden])').length;
            year.hidden = sum === 0;
            year.querySelector('.shelf-total').textContent = sum + ' 篇';
            const stats = Array.from(year.querySelectorAll('[data-month]'), link => {
                const group = document.getElementById('timeline-' + link.dataset.month);
                const count = group.querySelectorAll('article:not([hidden])').length;
                group.hidden = !count;
                group.querySelector('header span').textContent = count + ' 篇';
                return {link, count};
            });
            const peak = Math.max(1, ...stats.map(item => item.count));
            for (const {link, count} of stats) {
                const target = '#timeline-' + link.dataset.month;
                if (count) link.href = target;
                else link.removeAttribute('href');
                link.setAttribute('aria-label', link.querySelector('time').textContent + ' ' + count + ' 篇');
                link.querySelector('b').style.setProperty('--level', (100 * count / peak) + '%');
                link.querySelector('b span').textContent = count || '';
            }
        }
        picks.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pick === chosen)));
        root.classList.toggle('shelf-abstracts', abstracts.checked);
        root.querySelector('.shelf-empty').hidden = total !== 0;
        status.textContent = (chosen || search.value) ? '筛选结果　' + total + ' 篇' : '';
        if (updateURL) {
            const url = new URL(location.href);
            if (chosen) url.searchParams.set('section', chosen);
            else url.searchParams.delete('section');
            // 搜索词留在本页，不写入分享地址。
            url.hash = '';
            if (url.href !== location.href) history.replaceState(history.state, '', url);
            const top = root.querySelector('.shelf-body');
            if (top.getBoundingClientRect().top < 0) top.scrollIntoView({behavior:'instant'});
        }
    }
    function load() {
        const section = new URL(location.href).searchParams.get('section');
        menu.value = picks.some(b => b.dataset.pick === section) ? section : '';
        render(false);
    }
    picks.forEach(b => b.addEventListener('click', () => {
        menu.value = b.dataset.pick === menu.value ? '' : b.dataset.pick;
        render();
    }));
    menu.addEventListener('change', () => render());
    search.addEventListener('input', () => render());
    abstracts.addEventListener('change', () => render(false));
    root.querySelectorAll('[data-reset]').forEach(b => b.addEventListener('click', () => {
        menu.value = '';
        search.value = '';
        abstracts.checked = false;
        render();
        search.focus();
    }));
    controls.hidden = false;
    load();
    window.addEventListener('pageshow', load);
})();
