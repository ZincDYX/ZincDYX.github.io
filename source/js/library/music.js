export function setUpMusic(music) {
  const chart = music.querySelector('.library-treemap');
  const list = music.querySelector('.library-music-lists');
  const tiles = [...chart.querySelectorAll('[data-genre]')];
  const panels = [...list.querySelectorAll('.library-track-panel')];
  const groups = tiles.map(button => ({ count: Number(button.dataset.count), button }));

  function layout(items, x, y, width, height) {
    const total = items.reduce((sum, item) => sum + item.count, 0);
    if (items.length === 1) {
      const { button } = items[0];
      Object.assign(button.style, { left: x + '%', top: y + '%', width: width + '%', height: height + '%' });
      button.style.setProperty('--label-columns', Math.max(2, button.querySelector('.library-tile-label').textContent.length * .66));
      if (width < 18 || height < 11) button.classList.add('is-small');
      if (width < 8 && height >= 9) button.classList.add('is-narrow');
      return;
    }
    let sum = items[0].count;
    let split = 1;
    while (split < items.length - 1 && Math.abs(total / 2 - sum - items[split].count) < Math.abs(total / 2 - sum)) {
      sum += items[split].count;
      split++;
    }
    const first = items.slice(0, split);
    const second = items.slice(split);
    if (width >= height) {
      const slice = width * sum / total;
      layout(first, x, y, slice, height);
      layout(second, x + slice, y, width - slice, height);
    } else {
      const slice = height * sum / total;
      layout(first, x, y, width, slice);
      layout(second, x, y + slice, width, height - slice);
    }
  }

  if (groups.length) {
    layout([...groups].sort((a, b) => b.count - a.count), 0, 0, 100, 100);
    chart.classList.add('is-ready');
  }
  chart.addEventListener('click', event => {
    const button = event.target.closest('[data-genre]');
    if (!button) return;
    const index = Number(button.dataset.genre);
    list.hidden = false;
    for (const [position, panel] of panels.entries()) {
      const selected = position === index;
      panel.hidden = !selected;
      tiles[position].setAttribute('aria-pressed', String(selected));
    }
    list.scrollTop = 0;
    if (matchMedia('(max-width: 640px)').matches) {
      list.scrollIntoView({ block: 'nearest' });
    }
  });
}
