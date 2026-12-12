import { bookFoldFrames } from './book-fold.js';
import { libraryPageSize, paginateLibraryReview } from './pagination.js';

function pageNumber(number) {
  return String(number).padStart(2, '0');
}

export function setUpReader(library) {
  const reader = library.querySelector('.library-reader');
  const readerBody = reader.querySelector('.library-reader-body');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let review = null;
  let turn = null;
  let pressOutside = false;

  function putPage(slot, index) {
    const source = review.pages[index];
    if (source) {
      slot.dataset.folio = pageNumber(index + 1);
      slot.replaceChildren(source.cloneNode(true));
    } else {
      delete slot.dataset.folio;
      slot.replaceChildren();
    }
  }

  function paintSpread(offset) {
    if (review.sheet) review.sheet.dataset.number = pageNumber(offset / review.slots.length + 1);
    for (const [side, slot] of review.slots.entries()) putPage(slot, offset + side);
  }

  function renderSpread(offset) {
    paintSpread(offset);
    review.offset = offset;
    const step = review.slots.length;
    const position = offset / step + 1;
    const count = review.total / step;
    const unit = review.sheet ? '张' : '组双页';
    const output = review.nav.querySelector('output');
    output.textContent = `${pageNumber(position)} / ${pageNumber(count)}`;
    output.setAttribute('aria-label', `第 ${position} ${unit}，共 ${count} ${unit}`);
    const previous = review.nav.querySelector('[data-page-step="-1"]');
    const next = review.nav.querySelector('[data-page-step="1"]');
    const focused = document.activeElement;
    previous.disabled = offset === 0;
    next.disabled = position === count;
    if (focused === previous && previous.disabled) next.focus({ preventScroll: true });
    if (focused === next && next.disabled) previous.focus({ preventScroll: true });
  }

  function finishTurn() {
    if (!turn) return;
    const finished = turn;
    turn = null;
    finished.animations.forEach(animation => animation.cancel());
    finished.layer.remove();
    renderSpread(finished.offset);
  }

  function bookTurn(offset, direction) {
    const side = direction > 0 ? 1 : 0;
    const sheet = review.slots[side];
    const reverse = review.slots[1 - side];
    const width = sheet.offsetWidth;
    const height = sheet.offsetHeight;
    const layer = document.createElement('div');
    layer.className = 'library-turn-leaf';
    Object.assign(layer.style, {
      left: side * width + 'px', top: 0, width: width + 'px', height: height + 'px'
    });

    const front = sheet.cloneNode(true);
    front.classList.add('library-turn-front');
    front.removeAttribute('data-page-slot');
    const back = reverse.cloneNode(false);
    back.classList.add('library-turn-back');
    back.removeAttribute('data-page-slot');
    putPage(back, offset + 1 - side);

    const shadowMask = document.createElement('div');
    shadowMask.className = 'library-turn-shadow-mask';
    const shadow = document.createElement('div');
    shadow.className = 'library-turn-shadow';
    const sheen = document.createElement('div');
    sheen.className = 'library-turn-sheen';
    for (const stripe of [shadow, sheen]) stripe.style.height = height * 3 + 'px';
    shadowMask.append(shadow);
    back.append(sheen);
    layer.append(front, shadowMask, back);

    const frames = bookFoldFrames(width, height, side);
    putPage(sheet, offset + side);
    review.binding.querySelector('.library-reader-spread').append(layer);
    return { layer, parts: [[front, frames.front], [back, frames.back], [shadow, frames.shadow], [sheen, frames.sheen]] };
  }

  function manualTurn(offset, direction) {
    const sheet = review.sheet;
    const layer = sheet.cloneNode(true);
    layer.classList.add('library-turn-manual');
    layer.querySelectorAll('[data-page-slot]').forEach(slot => slot.removeAttribute('data-page-slot'));
    paintSpread(offset);
    review.binding.append(layer);

    // Exchange two flat sheets when their inner corners are clear of each other.
    const parked = 'translate(3px, 3px) rotate(.2deg)';
    const apart = side => `translate(${side * 44}%, ${side * 4}%) rotate(${side * 4}deg) scale(.81)`;
    const easing = 'ease-in-out';
    const parts = [
      [layer, [
        { transform: 'none', zIndex: 3, easing },
        { transform: apart(-direction), zIndex: 3, offset: .49 },
        { transform: apart(-direction), zIndex: 0, offset: .51, easing },
        { transform: parked, zIndex: 0 }
      ]],
      [sheet, [
        { transform: parked, easing },
        { transform: apart(direction), easing },
        { transform: 'none' }
      ]]
    ];
    return { layer, parts };
  }

  function turnSpread(direction) {
    if (!review || review.closing || turn) return;
    if (review.binding.getAnimations({ subtree: true }).some(animation =>
      animation instanceof CSSTransition && animation.transitionProperty === 'transform')) return;
    const target = review.offset + direction * review.slots.length;
    if (target < 0 || target >= review.total) return;
    if (reducedMotion.matches) {
      renderSpread(target);
      return;
    }
    const motion = review.model.dataset.form === 'book'
      ? bookTurn(target, direction)
      : manualTurn(target, direction);
    motion.layer.inert = true;
    motion.layer.setAttribute('aria-hidden', 'true');
    for (const element of motion.layer.querySelectorAll('[id]')) element.removeAttribute('id');
    const duration = parseFloat(getComputedStyle(review.model).getPropertyValue('--reader-motion'));
    const animations = motion.parts.map(([element, frames]) => element.animate(frames, {
      duration, easing: review.sheet ? 'linear' : 'cubic-bezier(.32,.08,.26,1)', fill: 'forwards'
    }));
    const pending = { layer: motion.layer, animations, offset: target };
    turn = pending;
    Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (turn === pending) finishTurn();
    });
  }

  function layOutReview(current) {
    if (current !== review || current.closing) return;
    const size = libraryPageSize(current.slots);
    if (size.some(value => value <= 0)) return;
    finishTurn();
    current.size = size;
    current.pages = paginateLibraryReview(current.model, current.templates, size, current.imageSizes);
    if (current.art) current.pages.unshift(current.art);
    const step = current.slots.length;
    current.total = Math.ceil(current.pages.length / step) * step;
    renderSpread(Math.min(current.offset, current.total - step));
  }

  function scheduleReviewLayout(current) {
    if (current !== review || current.closing || current.layoutPending) return;
    current.layoutPending = requestAnimationFrame(() => {
      current.layoutPending = null;
      layOutReview(current);
    });
  }

  function trackReviewLayout(current) {
    current.resize = new ResizeObserver(() => {
      const size = libraryPageSize(current.slots);
      if (!current.size || size.some((value, axis) => value !== current.size[axis])) scheduleReviewLayout(current);
    });
    current.slots.forEach(slot => current.resize.observe(slot));
    const paths = new Set(current.templates.slice(1).flatMap(template =>
      [...template.content.querySelectorAll('img[src]')].map(image => image.getAttribute('src'))
    ));
    for (const path of paths) {
      const image = new Image();
      image.onload = () => {
        current.imageSizes.set(path, [image.naturalWidth, image.naturalHeight]);
        scheduleReviewLayout(current);
      };
      image.src = path;
    }
    document.fonts.ready.then(() => scheduleReviewLayout(current));
  }

  function openReview(button) {
    if (reader.open) return;
    const template = document.getElementById('library-review-' + button.dataset.work);
    readerBody.replaceChildren(template.content.cloneNode(true));
    const model = readerBody.firstElementChild;
    const templates = [...model.querySelectorAll('[data-review-page]')];
    review = {
      model, templates, offset: 0, imageSizes: new Map(),
      sheet: model.querySelector('.library-manual-sheet'),
      art: model.querySelector('[data-manual-art]')?.content,
      slots: [...model.querySelectorAll('[data-page-slot]')]
        .sort((a, b) => a.dataset.pageSlot - b.dataset.pageSlot),
      binding: model.querySelector('.library-binding'),
      nav: model.querySelector('.library-reader-nav'), trigger: button, closing: false
    };
    model.classList.add('is-entering');
    reader.setAttribute('aria-label', button.title);
    reader.showModal();
    layOutReview(review);
    model.getBoundingClientRect();
    model.classList.add('is-open');
    model.classList.remove('is-entering');
    trackReviewLayout(review);
  }

  async function closeReview() {
    if (!review || review.closing) return;
    const current = review;
    current.closing = true;
    current.resize?.disconnect();
    cancelAnimationFrame(current.layoutPending);
    finishTurn();
    current.model.classList.add('is-closing');
    current.model.classList.remove('is-open');
    current.model.getBoundingClientRect();
    if (!reducedMotion.matches) {
      const animations = current.model.getAnimations({ subtree: true })
        .filter(animation => animation instanceof CSSTransition);
      await Promise.allSettled(animations.map(animation => animation.finished));
    }
    if (!reader.open) return;
    reader.close();
  }

  library.querySelector('.library-collections').addEventListener('click', event => {
    const work = event.target.closest('[data-work]');
    if (work) openReview(work);
  });

  const inside = '.library-binding, .library-close, .library-reader-nav';
  reader.querySelector('.library-close').addEventListener('click', closeReview);
  reader.addEventListener('pointerdown', event => {
    pressOutside = !event.target.closest(inside);
  });
  reader.addEventListener('click', event => {
    const step = event.target.closest('[data-page-step]');
    if (step) turnSpread(Number(step.dataset.pageStep));
    if (pressOutside && !event.target.closest(inside)) closeReview();
    pressOutside = false;
  });
  reader.addEventListener('cancel', event => {
    event.preventDefault();
    closeReview();
  });
  reader.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      turnSpread(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  reader.addEventListener('close', () => {
    const trigger = review?.trigger;
    readerBody.replaceChildren();
    pressOutside = false;
    review = null;
    if (trigger?.offsetParent) trigger.focus({ preventScroll: true });
  });

  return closeReview;
}
