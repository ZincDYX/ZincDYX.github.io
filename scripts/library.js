'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

function html(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function url(value) {
  if (!value) return '';
  if (/^https:\/\//i.test(value)) return html(value);
  return html(hexo.config.root + value.replace(/^\/+/, ''));
}

function cover(src, className = '') {
  return src ? `<img class="${className}" src="${url(src)}" alt="" decoding="async" draggable="false">` : '';
}

function arrow(direction) {
  return `<i aria-hidden="true" class="library-arrow library-arrow--${direction}"></i>`;
}

function categoryCard(category, index, categories) {
  // Render the initial carousel before the browser loads the interactive modules.
  const offset = index < categories.length / 2 ? index : index - categories.length;
  return `<button type="button" class="library-card" data-card="${index}" aria-label="${html(category.title)}"
    aria-current="${index === 0}" data-position="${offset}" style="--offset: ${offset}; --distance: ${Math.abs(offset)}">
    <span class="library-card-art">${cover(category.cover)}</span>
    <span class="library-card-label" lang="en">${html(category.title)}</span>
  </button>`;
}

function score(rating) {
  const band = rating == null ? '' : rating >= 7 ? 'high' : rating >= 4 ? 'mid' : 'low';
  return `<span class="library-score" data-band="${band}">${rating == null ? '暂未评分' : `${html(rating)}<span> / 10</span>`}</span>`;
}

function tags(work) {
  return `<span class="library-tags" aria-label="类型">${(work.tags || []).map(tag => `<span>${html(tag)}</span>`).join('')}</span>`;
}

function workCard(work, index) {
  return `<li style="--order: ${Math.min(index, 6)}">
    <button type="button" class="library-work" data-work="${html(work.id)}" title="${html(work.title)}" aria-haspopup="dialog">
      <span class="library-work-cover">${cover(work.cover)}</span>
      <span class="library-work-title">${html(work.title)}</span>
    </button>
  </li>`;
}

async function reviewPages(work) {
  let text = '';
  try {
    text = await fs.readFile(path.join(hexo.source_dir, '_library', work.id + '.md'), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const markdown = text.split(/^<!--\s*pagebreak\s*-->\s*$/gm).map(page => page.trim()).filter(Boolean);
  const pages = markdown.length ? await Promise.all(markdown.map(text =>
    hexo.render.render({ text, engine: 'md' })
  )) : ['<p class="library-pending">评价待补充。</p>'];
  const completed = work.completed?.replaceAll('-', '/') || 'yyyy/mm/dd';
  pages[0] = `<p class="library-completed"><strong>Completion date: <span class="library-completion-date">${html(completed)}</span></strong></p>${pages[0]}`;
  return pages;
}

function discCase(work) {
  return `<div class="library-case" aria-hidden="true">
    <div class="library-case-tray"><span class="library-disc"></span></div>
    <div class="library-case-lid">
      <div class="library-case-front">${cover(work.cover)}</div>
      <div class="library-reverse library-case-back"></div>
    </div>
  </div>`;
}

function bookSpread(work) {
  return `<div class="library-reader-spread">
    <div class="library-hinge library-book-lid">
      <div class="library-leaf library-leaf--left" data-page-slot="0"></div>
      <div class="library-reverse library-book-front" aria-hidden="true">${cover(work.cover)}</div>
    </div>
    <div class="library-leaf library-leaf--right" data-page-slot="1"></div>
  </div>`;
}

function manualSheet(work) {
  // Read down each column. Fold the right panels over the left, then the bottom row up.
  return `<div class="library-manual-sheet">
    ${[0, 1].map(row => `<div class="library-manual-row">
      <div class="library-row-face">
        <div class="library-manual-panel" data-page-slot="${row}"></div>
        <div class="library-manual-flap">
          <div class="library-manual-panel" data-page-slot="${row + 2}"></div>
          <div class="library-reverse library-flap-back" aria-hidden="true"></div>
        </div>
      </div>
      ${row ? `<div class="library-packet" aria-hidden="true"><span>${html(work.title)}</span></div>` : ''}
    </div>`).join('')}
  </div>`;
}

async function reviewTemplate(work, form) {
  const pages = await reviewPages(work);
  const manual = form === 'disc';
  const art = `<div class="library-reader-art">${cover(work.cover, 'library-reader-cover')}</div>`;
  return `<template id="library-review-${html(work.id)}">
    <div class="library-reader-model" data-form="${form}">
      <div class="library-object">
        ${manual ? discCase(work) : ''}
        <div class="library-binding">
          ${manual ? manualSheet(work) : bookSpread(work)}
        </div>
      </div>
      <nav class="library-reader-nav" aria-label="翻页">
        <button type="button" class="library-control" data-page-step="-1" aria-label="上一页">${arrow('left')}</button>
        <output aria-live="polite"></output>
        <button type="button" class="library-control" data-page-step="1" aria-label="下一页">${arrow('right')}</button>
      </nav>
      ${manual ? `<template data-manual-art>${art}</template>` : ''}
      <template data-review-page>
        <div class="library-reader-info">
          ${manual ? '' : art}
          <h2>${html(work.title)}</h2>
          <p>${html(work.creator)}</p>
          ${tags(work)}
          ${score(work.rating)}
        </div>
      </template>
      ${pages.map(page => `<template data-review-page><div class="library-review-page" aria-label="评价正文">${page}</div></template>`).join('')}
    </div>
  </template>`;
}

function musicContent(music) {
  if (!music.fullCount) return '<p>歌单数据待同步。</p>';
  const groups = music.groups.filter(group => group.count > 0).sort((a, b) => b.count - a.count)
    .map(group => ({ ...group, ratio: (group.count / music.fullCount * 100).toFixed(1) + '%' }));
  return `<div class="library-music" data-music>
    <div class="library-music-sources" lang="en">
      <a href="https://music.163.com/playlist?id=${html(music.fullId)}" target="_blank" rel="noopener">Full playlist <span aria-hidden="true">↗</span></a>
      <a href="https://music.163.com/playlist?id=${html(music.curatedId)}" target="_blank" rel="noopener">Highlights <span aria-hidden="true">↗</span></a>
    </div>
    <div class="library-music-layout">
      <div class="library-treemap" aria-label="曲风占比图">
        ${groups.map((group, index) => `<button class="library-tile" type="button" data-genre="${index}"
          data-count="${group.count}" aria-label="${html(group.label)} · ${group.ratio}"
          aria-controls="library-music-${index}" aria-pressed="${index === 0}" lang="en"><span class="library-tile-label">${html(group.tile || group.label)}</span>
          <small class="library-tile-ratio">${group.ratio}</small></button>`).join('')}
        <span class="library-tile-tip" aria-hidden="true" hidden></span>
      </div>
      <div class="library-music-lists">
        ${groups.map((group, index) => `<section class="library-track-panel" id="library-music-${index}" tabindex="0" ${index ? 'hidden' : ''}>
          <h3 lang="en">${html(group.label)}</h3>
          ${group.tracks.length ? `<ol>${group.tracks.map(track => `<li>
            <a href="https://music.163.com/song?id=${html(track[0])}">${html(track[1])}</a>
            <span>${html(track[2])}</span>
          </li>`).join('')}</ol>` : '<p>精华版中暂无此类曲目。</p>'}
        </section>`).join('')}
      </div>
    </div>
  </div>`;
}

async function categoryPanel(category, index, music) {
  const { works, form } = category;
  const reviews = await Promise.all(works.map(work => reviewTemplate(work, form)));
  return `<div data-category="${index}" data-id="${html(category.id)}" hidden>
    <header class="library-banner">
      <span class="library-badge" aria-hidden="true"></span>
      <h2 tabindex="-1" lang="en">${html(category.title)}</h2>
      <p>${html(category.intro)}</p>
      <button class="library-control library-back" type="button" aria-label="返回 Library" lang="en">« BACK</button>
    </header>
    ${category.id === 'music' ? musicContent(music) : `
      <ul class="library-work-grid" data-form="${form}" aria-label="${html(category.label)}作品">
        ${works.map(workCard).join('')}
      </ul>
      ${reviews.join('')}`}
  </div>`;
}

hexo.extend.generator.register('library', async function generateLibrary(locals) {
  const catalog = locals.data.library;
  if (!catalog) return;
  const music = locals.data.library_music || {};
  const categories = catalog.categories.map(category => {
    const works = catalog.works.filter(work => work.category === category.id)
      .sort((left, right) => right.updated.localeCompare(left.updated));
    return { ...category, works, cover: category.id === 'music' ? music.cover : works[0]?.cover };
  });
  const cards = categories.map(categoryCard).join('');
  const panels = await Promise.all(categories.map((category, index) => categoryPanel(category, index, music)));
  return {
    path: 'library/index.html',
    layout: ['page'],
    data: {
      title: 'Library',
      content: `<link rel="stylesheet" href="${url('css/library.css')}">
      <link rel="stylesheet" href="${url('css/library/reader.css')}">
      <link rel="stylesheet" href="${url('css/library/manual.css')}">
      <link rel="stylesheet" href="${url('css/library/music.css')}">
      <script type="module" src="${url('js/library.js')}"></script>
      <section class="library" data-library aria-label="Library">
        <div class="library-stage" aria-label="选择 Library 分类">
          <div class="library-deck">${cards}</div>
          <button class="library-control library-deck-arrow" type="button" data-step="-1" aria-label="上一分类">${arrow('left')}</button>
          <button class="library-control library-deck-arrow" type="button" data-step="1" aria-label="下一分类">${arrow('right')}</button>
        </div>
        <div class="library-collections">${panels.join('')}</div>
        <dialog class="library-reader" aria-label="作品评价">
          <button type="button" class="library-control library-close" aria-label="关闭评价" title="关闭 (Esc)" autofocus>×</button>
          <div class="library-reader-body"></div>
        </dialog>
      </section>`
    }
  };
});
