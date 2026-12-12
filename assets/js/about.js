/* 联系方式仍由原文提供。复制不可用时保留可选择的文字。 */
(() => {
    const code = document.querySelector('.memoir-contact li code');
    if (!code || !navigator.clipboard?.writeText) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '复制微信号';
    btn.setAttribute('aria-live', 'polite');
    let timer;
    btn.addEventListener('click', async () => {
        clearTimeout(timer);
        try {
            await navigator.clipboard.writeText(code.textContent);
            btn.textContent = '已复制';
        } catch {
            btn.textContent = '请手动复制';
        }
        timer = setTimeout(() => { btn.textContent = '复制微信号'; }, 2200);
    });
    code.after(btn);
})();
