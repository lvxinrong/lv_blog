(() => {
    const modal = document.querySelector('.wk-viewer');
    if (!modal?.showModal) return;
    const prints = Array.from(document.querySelectorAll('.wk-print'));
    let current = 0;
    function show(index) {
        current = (index + prints.length) % prints.length;
        const link = prints[current];
        const caption = link.parentElement.querySelector('figcaption');
        const title = caption.querySelector('h3').textContent;
        modal.querySelector('h2').textContent = (current + 1) + ' / ' + prints.length + '　' + title;
        modal.querySelector('.wk-caption').textContent = caption.querySelector('p').textContent;
        modal.querySelector('img').alt = title;
        modal.querySelector('img').src = link.href;
        modal.querySelector('.wk-full').href = link.href;
        modal.querySelector('[data-original]').href = link.href;
        modal.querySelector('[data-note]').href = caption.querySelector('a').href;
    }
    prints.forEach((link, index) => link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        show(index);
        modal.showModal();
    }));
    modal.querySelector('[data-prev]').onclick = () => show(current - 1);
    modal.querySelector('[data-next]').onclick = () => show(current + 1);
    modal.querySelector('[data-close]').onclick = () => modal.close();
    modal.addEventListener('click', event => {
        if (event.target === modal) modal.close();
    });
    modal.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft') show(current - 1);
        if (event.key === 'ArrowRight') show(current + 1);
    });
})();
