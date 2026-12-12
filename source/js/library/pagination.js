export function libraryPageSize(slots) {
  const sizes = slots.map(slot => {
    const style = getComputedStyle(slot);
    return [
      slot.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      slot.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
    ];
  });
  return [
    Math.floor(Math.min(...sizes.map(size => size[0]))) - 1,
    Math.floor(Math.min(...sizes.map(size => size[1]))) - 4
  ];
}

export function paginateLibraryReview(model, templates, size, imageSizes) {
  const [width, height] = size;
  const probe = document.createElement('div');
  probe.className = 'library-pagination-probe';
  probe.setAttribute('aria-hidden', 'true');
  probe.inert = true;
  probe.style.width = width + 'px';
  const page = document.createElement('div');
  page.className = 'library-review-page';
  probe.append(page);
  model.append(probe);
  const result = [templates[0].content];
  const measuredHeight = () => Math.max(page.offsetHeight, page.scrollHeight);

  function flush() {
    if (!page.hasChildNodes()) return;
    const fragment = document.createDocumentFragment();
    const leaf = page.cloneNode(true);
    leaf.classList.toggle('is-short', measuredHeight() < height * .6);
    leaf.setAttribute('aria-label', '评价正文');
    fragment.append(leaf);
    result.push(fragment);
    page.replaceChildren();
  }

  function fitBlock(block, emptySpace) {
    const images = reviewImages(block);
    for (const image of images) image.style.maxHeight = height - 18 + 'px';
    const overflow = measuredHeight() - height;
    if (overflow <= 0) return true;
    const sizes = images.map(image => image.offsetHeight);
    const total = sizes.reduce((sum, value) => sum + value, 0);
    const budget = total - overflow - 2;
    const minimum = Math.min(105, height * .26);
    if (!total || budget < minimum || emptySpace < minimum) return false;
    for (const [index, image] of images.entries()) {
      image.style.maxHeight = Math.floor(sizes[index] * budget / total) + 'px';
    }
    return measuredHeight() <= height;
  }

  function place(block) {
    let remainder = block;
    while (remainder) {
      const before = measuredHeight();
      page.append(remainder);
      if (fitBlock(remainder, height - before)) return;
      const enoughRoom = height - before >= Math.min(66, height * .23);
      const split = enoughRoom ? splitLibraryBlock(remainder, page, height) : null;
      if (split) {
        remainder.replaceWith(split[0]);
        flush();
        remainder = split[1];
        continue;
      }
      if (before) {
        remainder.remove();
        flush();
        continue;
      }
      // Text has already been split. Fit a single indivisible embed on its own leaf.
      remainder.style.zoom = Math.min(1, height / page.scrollHeight, width / page.scrollWidth);
      flush();
      return;
    }
  }

  try {
    for (const template of templates.slice(1)) {
      for (const source of template.content.firstElementChild.childNodes) {
        if (source.nodeType === Node.TEXT_NODE && !source.textContent.trim()) continue;
        if (source.nodeType !== Node.ELEMENT_NODE && source.nodeType !== Node.TEXT_NODE) continue;
        const block = source.nodeType === Node.TEXT_NODE
          ? Object.assign(document.createElement('p'), { textContent: source.textContent })
          : source.cloneNode(true);
        for (const image of reviewImages(block)) {
          const dimensions = imageSizes.get(image.getAttribute('src'));
          if (dimensions && dimensions[0]) [image.width, image.height] = dimensions;
          image.loading = 'eager';
        }
        place(block);
      }
      flush();
    }
  } finally {
    probe.remove();
  }
  return result;
}

function reviewImages(block) {
  return block.matches('img') ? [block] : [...block.querySelectorAll('img')];
}

function reviewSplitPoints(block) {
  const points = [];
  const segmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

  const walker = document.createTreeWalker(block, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      let offset = 0;
      const segments = segmenter ? segmenter.segment(node.data) : Array.from(node.data, segment => ({ segment }));
      for (const { segment } of segments) {
        offset += segment.length;
        points.push({ node, offset });
      }
    } else if (node.matches('img, br, hr, input, video, audio')) {
      points.push({ node });
    }
  }
  return points;
}

function splitLibraryBlock(block, page, height) {
  const points = reviewSplitPoints(block);
  if (!points.length) return null;
  const range = document.createRange();

  function copySide(point, prefix) {
    range.selectNodeContents(block);
    if (point.offset === undefined) {
      if (prefix) range.setEndAfter(point.node);
      else range.setStartAfter(point.node);
    } else if (prefix) {
      range.setEnd(point.node, point.offset);
    } else {
      range.setStart(point.node, point.offset);
    }
    const element = block.cloneNode(false);
    element.append(range.cloneContents());
    return element;
  }

  let low = 0;
  let high = points.length - 1;
  let best = -1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const prefix = copySide(points[middle], true);
    block.replaceWith(prefix);
    const fits = page.scrollHeight <= height && page.offsetHeight <= height;
    prefix.replaceWith(block);
    if (fits) {
      best = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  if (best < 0) return null;
  const point = points[best];
  const head = copySide(point, true);
  const tail = copySide(point, false);
  if (!tail.textContent.trim() && !tail.querySelector('img, hr, video, audio, input')) return null;

  const seenIds = new Set([...head.querySelectorAll('[id]')].map(element => element.id));
  tail.removeAttribute('id');
  for (const element of tail.querySelectorAll('[id]')) {
    if (seenIds.has(element.id)) element.removeAttribute('id');
  }
  if (block.matches('ol')) {
    const item = point.node.parentElement?.closest('li');
    const rank = Array.from(block.children).indexOf(item);
    if (rank >= 0) tail.start = block.start + rank;
  }
  return [head, tail];
}
