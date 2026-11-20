import { bookFoldFrames } from './book-fold.js';
import { libraryPageSize, paginateLibraryReview } from './pagination.js';

export function setUpReader(library) {
  const reader = library.querySelector('.library-reader');
  const readerBody = reader.querySelector('.library-reader-body');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let review = null;
  let turn = null;
  let pressOutside = false;

  function putPage(slot, index) {
    const source = review.pages[index];
    if (source) slot.replaceChildren(source.cloneNode(true));
    else slot.replaceChildren();
  }

  function paintSpread(offset) {
    for (const [side, slot] of review.slots.entries()) putPage(slot, offset + side);
  }

  function renderSpread(offset) {
    paintSpread(offset);
    review.offset = offset;
    const end = offset + 2;
    review.nav.querySelector('output').textContent = `${offset + 1}–${end} / ${review.total}`;
    const previous = review.nav.querySelector('[data-page-step="-1"]');
    const next = review.nav.querySelector('[data-page-step="1"]');
    const focused = document.activeElement;
    previous.disabled = offset === 0;
    next.disabled = end === review.total;
    if (focused === previous && previous.disabled) next.focus({ preventScroll: true });
    if (focused === next && next.disabled) previous.focus({ preventScroll: true });
    review.nav.hidden = review.total === 2;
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
      left: sheet.offsetLeft + 'px', top: sheet.offsetTop + 'px', width: width + 'px', height: height + 'px'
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
    const layer = review.binding.querySelector('.library-reader-spread').cloneNode(true);
    layer.classList.add('library-turn-manual');
    layer.querySelectorAll('[data-page-slot]').forEach(slot => slot.removeAttribute('data-page-slot'));
    paintSpread(offset);
    review.binding.append(layer);
    return { layer, parts: [[layer, [
      { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
      { transform: `translate(${direction * 47}px, -18px) rotate(${direction * 3}deg)`, opacity: 1, offset: 0.46 },
      { transform: 'translate(7px, 7px) rotate(0deg) scale(.99)', opacity: .68, offset: 0.81 },
      { transform: 'translate(4px, 5px) rotate(0deg) scale(.988)', opacity: 0 }
    ]]] };
  }

  function turnSpread(direction) {
    if (!review || review.closing || turn) return;
    const target = review.offset + direction * 2;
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
      duration, easing: 'cubic-bezier(.32,.08,.26,1)', fill: 'forwards'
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
    current.total = current.pages.length + current.pages.length % 2;
    renderSpread(Math.max(0, Math.min(current.offset, current.total - 2)));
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
      model, templates, pages: templates.map(page => page.content), offset: 0,
      total: templates.length + templates.length % 2, imageSizes: new Map(),
      slots: [...model.querySelectorAll('[data-page-slot]')],
      binding: model.querySelector('.library-binding'),
      nav: model.querySelector('.library-reader-nav'), trigger: button, closing: false
    };
    model.classList.add('is-entering');
    reader.setAttribute('aria-label', button.title);
    reader.showModal();
    layOutReview(review);
    const lid = model.querySelector('[data-lid-back]');
    if (lid) putPage(lid, 0);
    model.getBoundingClientRect();
    model.classList.add('is-open');
    model.classList.remove('is-entering');
    reader.focus({ preventScroll: true });
    trackReviewLayout(review);
  }

  async function closeReview() {
    if (!review || review.closing) return;
    const current = review;
    current.closing = true;
    current.resize?.disconnect();
    cancelAnimationFrame(current.layoutPending);
    finishTurn();
    const lid = current.model.querySelector('[data-lid-back]');
    if (lid) {
      putPage(lid, current.offset);
      for (const element of lid.querySelectorAll('[id]')) element.removeAttribute('id');
    }
    reader.focus({ preventScroll: true });
    current.model.classList.add('is-closing');
    current.model.classList.remove('is-open');
    current.model.getBoundingClientRect();
    if (!reducedMotion.matches) {
      const animations = current.model.getAnimations({ subtree: true });
      await Promise.allSettled(animations.map(animation => animation.finished));
    }
    if (!reader.open) return;
    reader.close();
  }

  library.querySelector('.library-collections').addEventListener('click', event => {
    const work = event.target.closest('[data-work]');
    if (work) openReview(work);
  });

  reader.addEventListener('pointerdown', event => {
    pressOutside = !event.target.closest('.library-binding, .library-case, .library-reader-nav');
  });
  reader.addEventListener('click', event => {
    const step = event.target.closest('[data-page-step]');
    if (step) turnSpread(Number(step.dataset.pageStep));
    if (pressOutside && !event.target.closest('.library-binding, .library-case, .library-reader-nav')) closeReview();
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
    review = null;
    if (trigger?.offsetParent) trigger.focus({ preventScroll: true });
  });

  return closeReview;
}
