export function setUpShelves(library, onCategoryChange) {
  const stage = library.querySelector('.library-stage');
  const deck = stage.querySelector('.library-deck');
  const cards = [...stage.querySelectorAll('[data-card]')];
  const panels = [...library.querySelectorAll('[data-category]')];
  let active = 0;
  let open = null;
  let pending = null;
  let swipe = null;
  let consumedSwipe = false;
  let wheelAt = -Infinity;

  function select(index) {
    active = (index + cards.length) % cards.length;
    const middle = Math.floor(cards.length / 2);
    for (const [position, card] of cards.entries()) {
      const offset = (position - active + middle + cards.length) % cards.length - middle;
      // Wrap behind the deck instead of passing through the selected cover.
      const wrapped = Math.abs(Number(card.dataset.position) - offset) > middle;
      card.classList.toggle('is-wrapping', wrapped);
      card.style.setProperty('--offset', offset);
      card.style.setProperty('--distance', Math.abs(offset));
      card.dataset.position = offset;
      card.setAttribute('aria-current', String(position === active));
    }
  }

  function display(index, focus) {
    pending = null;
    if (open !== null) {
      panels[open].classList.remove('is-leaving');
      panels[open].hidden = true;
    }
    open = index;
    stage.hidden = index !== null;
    if (index !== null) {
      select(index);
      panels[index].hidden = false;
    }
    if (focus) {
      const target = index === null ? cards[active] : panels[index].querySelector('h2');
      target.focus({ preventScroll: true });
      if (library.getBoundingClientRect().top < 0) library.scrollIntoView({ block: 'start' });
    }
  }

  async function showCategory(index) {
    if (pending || index === open) return;
    const request = {};
    pending = request;
    let moving;
    if (index === null) {
      moving = panels[open];
      moving.classList.add('is-leaving');
    } else if (index !== active) {
      select(index);
      moving = cards[index];
    }
    if (moving) {
      await Promise.allSettled(moving.getAnimations().map(animation => animation.finished));
      if (pending !== request) return;
    }
    display(index, true);
    const hash = index === null ? '' : '#' + panels[index].dataset.id;
    if (location.hash !== hash) history.pushState(null, '', location.pathname + location.search + hash);
  }

  function restoreAddress() {
    const index = panels.findIndex(panel => '#' + panel.dataset.id === location.hash);
    const selected = index < 0 ? null : index;
    if (selected !== open || pending) {
      onCategoryChange();
      display(selected, false);
    }
  }

  library.addEventListener('keydown', event => {
    if (pending || event.target.closest('dialog')) return;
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
    if (!pending && event.isPrimary && event.button === 0) {
      swipe = { x: event.clientX, y: event.clientY };
      consumedSwipe = false;
    }
  });
  deck.addEventListener('pointercancel', () => { swipe = null; });
  window.addEventListener('pointerup', event => {
    if (!swipe) return;
    const distance = event.clientX - swipe.x;
    if (!pending && open === null && Math.abs(distance) > 36 && Math.abs(distance) > Math.abs(event.clientY - swipe.y)) {
      consumedSwipe = true;
      select(active + (distance < 0 ? 1 : -1));
    }
    swipe = null;
  });
  deck.addEventListener('wheel', event => {
    if (!event.deltaX || Math.abs(event.deltaX) < Math.abs(event.deltaY)) return;
    event.preventDefault();
    const now = performance.now();
    if (pending || now - wheelAt < 190) return;
    wheelAt = now;
    select(active + Math.sign(event.deltaX));
  }, { passive: false });

  library.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || pending) return;
    if (button.matches('[data-card]')) {
      if (consumedSwipe && event.detail !== 0) {
        consumedSwipe = false;
        return;
      }
      showCategory(Number(button.dataset.card));
    } else if (button.matches('[data-step]')) {
      select(active + Number(button.dataset.step));
    } else if (button.matches('.library-back')) {
      showCategory(null);
    }
  });

  window.addEventListener('hashchange', restoreAddress);
  select(active);
  restoreAddress();
}
