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

function categoryCard(category, index) {
  return `<button type="button" class="library-card" data-card="${index}" aria-label="${html(category.title)}">
    <span class="library-card-art">${cover(category.cover)}</span>
    <span class="library-card-label" lang="en">${html(category.title)}</span>
  </button>`;
}

function workCard(work) {
  return `<li><button type="button" class="library-work" data-work="${html(work.id)}" title="${html(work.title)}">
    <span class="library-work-cover">${cover(work.cover)}</span>
    <span class="library-work-title">${html(work.title)}</span>
  </button></li>`;
}

async function reviewTemplate(work, form) {
  let text = '';
  try {
    text = await fs.readFile(path.join(hexo.source_dir, '_library', work.id + '.md'), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const markdownPages = text.trim()
    ? text.trim().split(/^<!--\s*pagebreak\s*-->\s*$/gm).map(page => page.trim()).filter(Boolean)
    : [];
  const pages = markdownPages.length ? await Promise.all(markdownPages.map(markdown =>
    hexo.render.render({ text: markdown, engine: 'md' })
  )) : ['<p>评价待补充。</p>'];
  const rating = work.rating;
  const band = rating == null ? '' : rating >= 7 ? 'high' : rating >= 4 ? 'mid' : 'low';
  return `<template id="library-review-${html(work.id)}">
    <div class="library-reader-model" data-form="${form}">
      <div class="library-object">
        ${form === 'disc' ? `<div class="library-case" aria-hidden="true">
          <div class="library-case-tray"></div>
          <span class="library-disc"></span>
          <div class="library-case-lid">
            <div class="library-face library-case-front">${cover(work.cover)}</div>
            <div class="library-face library-face--back library-case-back"></div>
          </div>
        </div>` : ''}
        <div class="library-binding">
          <div class="library-reader-spread">
            <div class="library-leaf library-leaf--left" data-page-slot="0"></div>
            ${form === 'disc' ? `<div class="library-manual-hinge">
              <div class="library-face library-leaf library-leaf--right" data-page-slot="1"></div>
              <div class="library-face library-face--back library-manual-back" aria-hidden="true"></div>
            </div>` : '<div class="library-leaf library-leaf--right" data-page-slot="1"></div>'}
          </div>
          ${form === 'book' ? `<div class="library-book-lid" inert aria-hidden="true">
            <div class="library-face library-book-front">${cover(work.cover)}</div>
            <div class="library-face library-face--back library-leaf library-leaf--left" data-lid-back></div>
          </div>` : ''}
        </div>
      </div>
      <nav class="library-reader-nav" aria-label="翻页">
        <button type="button" class="library-control" data-page-step="-1" aria-label="上一页">${arrow('left')}</button>
        <output aria-live="polite"></output>
        <button type="button" class="library-control" data-page-step="1" aria-label="下一页">${arrow('right')}</button>
      </nav>
      <template data-review-page>
        <div class="library-reader-info">
          <div class="library-reader-art">${cover(work.cover, 'library-reader-cover')}</div>
          <h2>${html(work.title)}</h2>
          <p>${html(work.creator)}</p>
          <ul class="library-tags" aria-label="类型">${(work.tags || []).map(tag => `<li>${html(tag)}</li>`).join('')}</ul>
          <p class="library-score" data-band="${band}">${rating == null ? '暂未评分' : `${html(rating)}<span> / 10</span>`}</p>
        </div>
      </template>
      ${pages.map(page => `<template data-review-page><div class="library-review-page" tabindex="0" aria-label="评价正文">${page}</div></template>`).join('')}
    </div>
  </template>`;
}

function musicContent(music) {
  if (!music.fullCount) return '<p>歌单数据待同步。</p>';
  const groups = music.groups.map(group => ({
    ...group, ratio: (group.count / music.fullCount * 100).toFixed(1) + '%'
  }));
  return `<div class="library-music" data-music>
    <div class="library-music-sources" lang="en">
      <a href="https://music.163.com/playlist?id=${html(music.fullId)}">Full playlist</a>
      <a href="https://music.163.com/playlist?id=${html(music.curatedId)}">Highlights</a>
    </div>
    <div class="library-music-layout">
      <div class="library-treemap" aria-label="曲风占比图">
        ${groups.map((group, index) => `<button class="library-tile" type="button" data-genre="${index}"
          data-count="${group.count}" aria-label="${html(group.label)}" title="${html(group.label)} · ${group.ratio}"
          aria-controls="library-music-${index}" aria-pressed="false" lang="en"><span class="library-tile-label">${html(group.tile || group.label)}</span>
          <small class="library-tile-ratio">${group.ratio}</small></button>`).join('')}
      </div>
      <div class="library-music-lists" hidden>
        ${groups.map((group, index) => `<section class="library-track-panel" id="library-music-${index}" hidden>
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
  const panels = await Promise.all(categories.map(async (category, index) => `<div data-category="${index}" data-id="${html(category.id)}" hidden>
    <div class="library-scroll">
      <div class="library-scroll-paper">
        <button class="library-control library-back" type="button" aria-label="返回 Library">${arrow('left')}</button>
        <h2 tabindex="-1" lang="en">${html(category.title)}</h2>
        <p>${html(category.intro)}</p>
      </div>
      <span class="library-scroll-roll" aria-hidden="true"></span>
    </div>
    ${category.id === 'music' ? musicContent(music) : `
      <ul class="library-work-grid" aria-label="${html(category.label)}作品">
        ${category.works.map(workCard).join('')}
      </ul>
      ${(await Promise.all(category.works.map(work => reviewTemplate(work, category.form)))).join('')}`}
  </div>`));

  return {
    path: 'library/index.html',
    layout: ['page'],
    data: {
      title: 'Library',
      content: `<link rel="stylesheet" href="${url('css/library.css')}">
      <link rel="stylesheet" href="${url('css/library/reader.css')}">
      <link rel="stylesheet" href="${url('css/library/music.css')}">
      <script type="module" src="${url('js/library.js')}"></script>
      <section class="library" data-library aria-label="Library">
        <div class="library-stage" aria-label="选择 Library 分类">
          <div class="library-deck">${cards}</div>
          <button class="library-control library-deck-arrow" type="button" data-step="-1" aria-label="上一分类">${arrow('left')}</button>
          <button class="library-control library-deck-arrow" type="button" data-step="1" aria-label="下一分类">${arrow('right')}</button>
          <div class="library-scroll-slot"></div>
        </div>
        <div class="library-collections">${panels.join('')}</div>
        <dialog class="library-reader" aria-label="作品评价">
          <div class="library-reader-body"></div>
        </dialog>
      </section>`
    }
  };
});
