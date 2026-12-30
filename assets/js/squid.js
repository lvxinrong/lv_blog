(() => {
  const root = document.querySelector('.sq');
  const links = [...root.querySelectorAll('.sq-index a')];
  const sections = links.map(a => document.querySelector(a.hash));
  const nav = root.querySelector('.sq-index');
  function mark() {
    if (!nav || !links.length) return;
    const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
    const line = nav.getBoundingClientRect().bottom + 70;
    let current = 0;
    sections.forEach((section, i) => {
      if (end || section.getBoundingClientRect().top <= line) current = i;
    });
    if (links[current].hasAttribute('aria-current')) return;
    for (const link of links) link.removeAttribute('aria-current');
    links[current].setAttribute('aria-current','location');
  }
  function reveal() {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.matches('.sq details')) target.open = true;
    mark();
  }
  window.addEventListener('hashchange', reveal);
  if (nav) {
    window.addEventListener('scroll', mark, {passive:true});
    window.addEventListener('resize', mark);
  }
  reveal();

  // 无脚本或旧浏览器直接打开链接里的原图。
  const viewer = root.querySelector('dialog');
  if (!viewer?.showModal) return;
  const area = viewer.querySelector('.sq-scroll');
  const image = area.querySelector('img');
  const original = viewer.querySelector('a');
  const label = viewer.querySelector('p');
  const zoom = viewer.querySelector('[data-zoom]');
  const prev = viewer.querySelector('[data-prev]');
  const next = viewer.querySelector('[data-next]');
  const pictures = [...root.querySelectorAll('a[data-view]')];
  let group, position;
  function magnify(on) {
    area.classList.toggle('zoomed', on);
    zoom.textContent = on ? '适合窗口' : '放大';
    area.scrollTo(0,0);
  }
  function move(delta) {
    position = (position + delta + group.length) % group.length;
    const target = group[position];
    image.alt = target.querySelector('img').alt;
    image.src = original.href = target.href;
    prev.hidden = next.hidden = group.length === 1;
    const caption = target.parentElement.querySelector('figcaption p')?.textContent;
    label.textContent = (group.length > 1 ? (position + 1) + ' / ' + group.length + '　' : '') +
      image.alt + (caption ? '　' + caption : '');
    magnify(false);
  }
  for (const a of pictures) a.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    group = pictures.filter(el => el.dataset.view === a.dataset.view);
    position = group.indexOf(a);
    viewer.showModal();
    move(0);
  });
  viewer.querySelector('[data-close]').onclick = () => viewer.close();
  prev.onclick = () => move(-1);
  next.onclick = () => move(1);
  zoom.onclick = image.onclick = () => magnify(!area.classList.contains('zoomed'));
  let start;
  area.addEventListener('touchstart', e => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, { passive:true });
  area.addEventListener('touchend', e => {
    if (!start || group.length < 2 || area.classList.contains('zoomed')) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(55, Math.abs(dy) * 1.5)) move(dx < 0 ? 1 : -1);
    start = null;
  }, { passive:true });
  viewer.addEventListener('keydown', e => {
    if (area.classList.contains('zoomed')) return;
    if (e.key === 'ArrowLeft') move(-1);
    if (e.key === 'ArrowRight') move(1);
  });
})();
