// Colors follow the descending treemap layout. Avoid repeating adjacent swatches.
const swatches = [
  'lagoon', 'blue', 'lilac', 'slate', 'mint', 'rose', 'lilac', 'blue',
  'mint', 'slate', 'lagoon', 'lagoon', 'rose', 'blue', 'slate', 'rose', 'mint', 'lilac'
];

function layout(items, x, y, width, height) {
  if (items.length === 1) {
    const { button } = items[0];
    Object.assign(button.style, { left: x + '%', top: y + '%', width: width + '%', height: height + '%' });
    const label = button.querySelector('.library-tile-label').textContent;
    button.style.setProperty('--columns', Math.max(3, label.length * .53));
    button.classList.toggle('is-small', width * height < 200);
    return;
  }
  const total = items.reduce((sum, item) => sum + item.count, 0);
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

export function setUpMusic(music) {
  const chart = music.querySelector('.library-treemap');
  const tip = chart.querySelector('.library-tile-tip');
  const tiles = [...chart.querySelectorAll('[data-genre]')];
  const panels = [...music.querySelectorAll('.library-track-panel')];
  if (!tiles.length) return;
  const groups = tiles.map((button, index) => {
    button.dataset.color = swatches[index % swatches.length];
    return { count: Number(button.dataset.count), button };
  });
  layout(groups, 0, 0, 100, 100);
  chart.classList.add('is-ready');

  function showTip(event) {
    const tile = event.target.closest('[data-genre]');
    if (!tile?.classList.contains('is-small')) {
      tip.hidden = true;
      return;
    }
    tip.textContent = tile.getAttribute('aria-label');
    tip.hidden = false;
    const center = tile.offsetLeft + (tile.offsetWidth - tip.offsetWidth) / 2;
    tip.style.left = Math.max(0, Math.min(chart.clientWidth - tip.offsetWidth, center)) + 'px';
    tip.style.top = (tile.offsetTop > tip.offsetHeight + 6
      ? tile.offsetTop - tip.offsetHeight - 6
      : tile.offsetTop + tile.offsetHeight + 6) + 'px';
  }
  chart.addEventListener('pointerover', showTip);
  chart.addEventListener('focusin', showTip);
  chart.addEventListener('pointerleave', () => { tip.hidden = true; });
  chart.addEventListener('focusout', () => { tip.hidden = true; });
  chart.addEventListener('click', event => {
    const button = event.target.closest('[data-genre]');
    if (!button) return;
    const index = Number(button.dataset.genre);
    for (const [position, panel] of panels.entries()) {
      panel.hidden = position !== index;
      tiles[position].setAttribute('aria-pressed', String(position === index));
    }
    panels[index].scrollTop = 0;
    if (matchMedia('(max-width: 640px)').matches) {
      panels[index].scrollIntoView({ block: 'nearest' });
    }
  });
}
