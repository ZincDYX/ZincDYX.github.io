export function setUpShelves(library, onCategoryChange) {
  const stage = library.querySelector('.library-stage');
  const deck = stage.querySelector('.library-deck');
  const cards = [...stage.querySelectorAll('[data-card]')];
  const panels = [...library.querySelectorAll('[data-category]')];
  const slot = stage.querySelector('.library-scroll-slot');
  let active = 0;
  let open = null;
  let returning = null;
  let swipe = null;
  let consumedSwipe = false;
  let wheelAt = -Infinity;

  function select(index) {
    active = (index + cards.length) % cards.length;
    const middle = Math.floor(cards.length / 2);
    for (const [position, card] of cards.entries()) {
      const offset = (position - active + middle + cards.length) % cards.length - middle;
      card.style.setProperty('--offset', offset);
      card.style.setProperty('--distance', Math.abs(offset));
      card.dataset.position = offset;
      card.setAttribute('aria-current', String(position === active));
    }
  }

  function category(index, focus = false) {
    returning = null;
    if (open !== null) {
      const previous = panels[open];
      const previousScroll = slot.firstElementChild;
      previousScroll.classList.remove('is-unrolled');
      previous.prepend(previousScroll);
      previous.hidden = true;
      cards[open].removeAttribute('aria-expanded');
    }
    open = index;
    stage.classList.toggle('is-open', open !== null);
    for (const card of cards) card.inert = open !== null;
    if (open === null) {
      if (focus) cards[active].focus({ preventScroll: true });
      return;
    }
    select(open);
    const panel = panels[open];
    const scroll = panel.querySelector('.library-scroll');
    slot.append(scroll);
    panel.hidden = false;
    scroll.getBoundingClientRect();
    scroll.classList.add('is-unrolled');
    cards[open].setAttribute('aria-expanded', 'true');
    if (focus) scroll.querySelector('h2').focus({ preventScroll: true });
  }

  async function showCategory(index) {
    if (index === null && open !== null) {
      if (returning) return;
      const scroll = slot.firstElementChild;
      returning = scroll;
      scroll.classList.remove('is-unrolled');
      scroll.getBoundingClientRect();
      const animations = scroll.getAnimations({ subtree: true });
      await Promise.allSettled(animations.map(animation => animation.finished));
      if (returning !== scroll) return;
    }
    category(index, true);
    const hash = index === null ? '' : '#' + panels[index].dataset.id;
    if (location.hash !== hash) history.pushState(null, '', location.pathname + location.search + hash);
    if (index === null) stage.scrollIntoView({ block: 'nearest' });
  }

  function restoreAddress() {
    const index = panels.findIndex(panel => '#' + panel.dataset.id === location.hash);
    const selected = index < 0 ? null : index;
    if (selected !== open) {
      onCategoryChange();
      category(selected);
    }
  }

  stage.addEventListener('keydown', event => {
    if (open !== null) {
      if (event.key === 'Escape') showCategory(null);
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    select(active + (event.key === 'ArrowLeft' ? -1 : 1));
    cards[active].focus({ preventScroll: true });
  });

  deck.addEventListener('pointerdown', event => {
    if (open === null && event.isPrimary && event.button === 0) {
      swipe = { x: event.clientX, y: event.clientY };
      consumedSwipe = false;
    }
  });
  deck.addEventListener('pointercancel', () => { swipe = null; });
  window.addEventListener('pointerup', event => {
    if (!swipe) return;
    const distance = event.clientX - swipe.x;
    if (Math.abs(distance) > 36 && Math.abs(distance) > Math.abs(event.clientY - swipe.y)) {
      consumedSwipe = true;
      select(active + (distance < 0 ? 1 : -1));
    }
    swipe = null;
  });
  deck.addEventListener('wheel', event => {
    if (open !== null || !event.deltaX || Math.abs(event.deltaX) < Math.abs(event.deltaY)) return;
    event.preventDefault();
    const now = performance.now();
    if (now - wheelAt < 250) return;
    wheelAt = now;
    select(active + Math.sign(event.deltaX));
  }, { passive: false });

  stage.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('[data-card]')) {
      if (consumedSwipe && event.detail !== 0) {
        consumedSwipe = false;
        return;
      }
      if (open === null) showCategory(Number(button.dataset.card));
    } else if (button.matches('[data-step]')) {
      select(active + Number(button.dataset.step));
    } else if (button.matches('.library-back')) {
      showCategory(null);
    }
  });

  window.addEventListener('hashchange', restoreAddress);
  window.addEventListener('popstate', restoreAddress);
  select(active);
  restoreAddress();
}
