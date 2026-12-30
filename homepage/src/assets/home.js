/* PSYWERX homepage interactions. No external dependencies or trackers. */
(function () {
  'use strict';
  const data = window.PSYWERX_HOME;
  if (!data || !Array.isArray(data.platform)) return;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const areaById = new Map(data.platform.map(area => [area.id, area]));
  const selected = new Set();
  const validFilters = new Set(data.feedCategories.map(category => category.id));
  const filterButtons = $$('[data-filter]');
  const dialog = $('#detail-dialog');
  const loadOlderButton = $('#load-older');
  const loadedIds = new Set($$('.feed-item').map(card => card.dataset.feedId));
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const liveResearchUrl = 'https://raw.githubusercontent.com/psywerx-steven/psywerx-interactives/research-data/data/research-stream/explorer.json';
  let nextPage = data.feedPagination && data.feedPagination.nextPage;
  let lastFocus = null;

  function node(tag, text, cls) {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  }

  function safeExternalUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
    } catch (_) {
      return null;
    }
  }

  function safeFeedPageUrl(value) {
    if (!value) return null;
    try {
      const url = new URL(value, location.href);
      const validPath = /\/data\/research-stream\/public_feed_pages\/page-\d{4}\.json$/.test(url.pathname);
      return url.origin === location.origin && validPath && !url.search && !url.hash ? url.href : null;
    } catch (_) {
      return null;
    }
  }

  function validIsoDate(value, nullable = false) {
    if (value === null) return nullable;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }

  function formatDate(value) {
    if (value === null) return 'date unavailable';
    const [year, month, day] = value.split('-').map(Number);
    return `${monthNames[month - 1]} ${day}, ${year}`;
  }

  function openDialog(eyebrow, title, children) {
    lastFocus = document.activeElement;
    $('#dialog-eyebrow').textContent = eyebrow;
    $('#dialog-title').textContent = title;
    $('#dialog-body').replaceChildren(...children);
    dialog.showModal();
  }

  function closeDialog() { dialog.close(); }
  $('.dialog-close').addEventListener('click', closeDialog);
  dialog.addEventListener('close', () => {
    if (lastFocus && lastFocus.isConnected) lastFocus.focus({preventScroll: true});
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeDialog();
  });

  function selectArea(id) {
    const area = areaById.get(id);
    if (!area) return;
    $$('[data-area]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.area === id)));
    const content = node('div');
    content.append(node('span', area.label.toUpperCase(), 'eyebrow'), node('h3', area.question), node('p', area.description));
    const link = node('a', 'View this area →', 'map-detail-link');
    link.href = '#area-' + id;
    $('#map-detail').replaceChildren(content, link);
  }
  $$('[data-area]').forEach(button => button.addEventListener('click', () => selectArea(button.dataset.area)));

  function revealHashArea() {
    if (!location.hash.startsWith('#area-')) return;
    const element = document.getElementById(location.hash.slice(1));
    if (element && element.matches('details.area-card')) element.open = true;
  }

  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor) return;
    const hash = anchor.getAttribute('href');
    if (hash.startsWith('#area-')) {
      const area = document.getElementById(hash.slice(1));
      if (area) area.open = true;
    }
  });
  window.addEventListener('hashchange', revealHashArea);
  revealHashArea();

  function syncFilterUrl() {
    try {
      const url = new URL(location.href);
      if (selected.size) url.searchParams.set('feed', Array.from(selected).sort().join(','));
      else url.searchParams.delete('feed');
      history.replaceState(null, '', url.href);
    } catch (_) {}
  }

  const more = $('#front-more');
  let feedLimit = 3;
  if (more) more.addEventListener('click', () => {
    feedLimit += 3;
    applyFilters(false);
  });

  function applyFilters(updateUrl = true) {
    if (more && updateUrl) feedLimit = 3;
    const cards = $$('.feed-item');
    let visible = 0;
    cards.forEach(card => {
      const categories = (card.dataset.categories || '').split(' ');
      card.hidden = selected.size > 0 && !categories.some(id => selected.has(id));
      if (card.hidden) return;
      visible += 1;
      if (!more) return;
      card.hidden = visible > feedLimit;
      const heading = card.querySelector('h3');
      if (!card.hidden && heading && !heading.querySelector('a') && /^research-[0-9a-f]{20}$/.test(card.dataset.feedId)) {
        const link = node('a', heading.textContent);
        link.href = '/research/?item=' + encodeURIComponent(card.dataset.feedId);
        heading.replaceChildren(link);
      }
    });
    filterButtons.forEach(button => {
      const active = button.dataset.filter === 'all' ? selected.size === 0 : selected.has(button.dataset.filter);
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    $('#feed-result-count').textContent = visible + ' ' + (visible === 1 ? 'selection' : 'selections');
    if (more) {
      more.hidden = visible <= feedLimit;
      loadOlderButton.hidden = !more.hidden || !safeFeedPageUrl(nextPage);
      $('#feed-result-count').textContent = 'Showing ' + Math.min(visible, feedLimit) + ' of ' + visible + ' selections';
    }
    $('#feed-empty').hidden = visible > 0 || cards.length === 0;
    $('.feed-scroll').scrollTop = 0;
    if (updateUrl) syncFilterUrl();
  }

  filterButtons.forEach(button => button.addEventListener('click', () => {
    const id = button.dataset.filter;
    if (id === 'all') selected.clear();
    else if (selected.has(id)) selected.delete(id);
    else if (validFilters.has(id)) selected.add(id);
    applyFilters();
  }));
  $('#clear-feed').addEventListener('click', () => { selected.clear(); applyFilters(); });

  function loadFilterUrl() {
    selected.clear();
    const saved = (new URL(location.href).searchParams.get('feed') || '').split(',');
    saved.forEach(id => { if (validFilters.has(id)) selected.add(id); });
    applyFilters(false);
  }
  window.addEventListener('popstate', loadFilterUrl);
  loadFilterUrl();

  function validPublicItem(item) {
    return item && typeof item.itemId === 'string' && /^research-[0-9a-f]{20}$/.test(item.itemId) &&
      typeof item.streamTitle === 'string' && item.streamTitle.trim() &&
      typeof item.streamSummary === 'string' && item.streamSummary.trim() &&
      typeof item.attribution === 'string' && item.attribution.trim() && safeExternalUrl(item.sourceUrl) &&
      Array.isArray(item.categories) && item.categories.length > 0 && item.categories.every(category => validFilters.has(category)) &&
      validIsoDate(item.sourcePublishedAt, true) && validIsoDate(item.dateAdded);
  }

  function renderFeedCard(item) {
    const article = node('article', null, 'feed-item');
    article.dataset.categories = item.categories.join(' ');
    article.dataset.feedId = item.itemId;
    const meta = node('div', null, 'feed-meta');
    meta.append(node('span', 'Published ' + formatDate(item.sourcePublishedAt)), node('span', 'Added ' + formatDate(item.dateAdded)));
    const title = node('h3', item.streamTitle);
    const summary = node('p', item.streamSummary);
    const source = node('div', null, 'feed-source');
    const link = node('a', item.attribution);
    link.href = safeExternalUrl(item.sourceUrl); link.target = '_blank'; link.rel = 'noopener noreferrer';
    const arrow = node('span', '↗', 'arrow'); arrow.setAttribute('aria-hidden', 'true');
    source.append(link, arrow); article.append(meta, title, summary, source); return article;
  }

  function syncLoadOlder() { loadOlderButton.hidden = !!(more && !more.hidden) || !safeFeedPageUrl(nextPage); }

  loadOlderButton.addEventListener('click', async () => {
    const url = safeFeedPageUrl(nextPage); if (!url) return;
    loadOlderButton.disabled = true; loadOlderButton.textContent = 'Loading…';
    try {
      const response = await fetch(url, {credentials: 'same-origin'});
      if (!response.ok) throw new Error('Research page request failed');
      const page = await response.json();
      if (page.schemaVersion !== 'psywerx-public-research-stream-v1' || !Array.isArray(page.items) || !page.items.every(validPublicItem)) throw new Error('Research page is invalid');
      const container = $('#feed-items'); const initialEmpty = container.querySelector('.feed-empty'); if (initialEmpty) initialEmpty.remove();
      page.items.forEach(item => { if (loadedIds.has(item.itemId)) return; loadedIds.add(item.itemId); container.append(renderFeedCard(item)); });
      if (more) feedLimit += 3;
      nextPage = page.nextPage ? new URL(page.nextPage, new URL('../', url)).href : null; applyFilters(false);
    } catch (_) { $('#feed-result-count').textContent = 'Older selections could not be loaded'; }
    finally { loadOlderButton.disabled = false; loadOlderButton.textContent = 'Load older selections →'; syncLoadOlder(); }
  });
  syncLoadOlder();

  $$('[data-open-dialog]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.openDialog !== 'feed-info') return;
    openDialog('RESEARCH & DISCUSSION', 'From the Daily Brief to the research stream.', [
      node('p', 'Each Daily Brief contributes verified research items to the PSYWERX research database for retrieval, source tracking, deduplication, and later analysis.'),
      node('p', 'Verified items appear in the public stream automatically. Hold and reject decisions suppress an item without deleting it from the research database.'),
      node('p', 'Published identifies the source publication date when known; Added identifies the Daily Brief date when PSYWERX first added the item.')
    ]);
  }));

  async function refreshLiveResearch() {
    try {
      const response = await fetch(liveResearchUrl, {cache: 'no-store', credentials: 'omit'});
      if (!response.ok) return;
      const live = await response.json();
      if (live.schemaVersion !== 'psywerx-research-explorer-v1' || !Array.isArray(live.items)) return;
      const items = live.items.filter(validPublicItem).slice(0, 24);
      if (!items.length) return;
      const container = $('#feed-items'); container.replaceChildren(); loadedIds.clear();
      items.forEach(item => { loadedIds.add(item.itemId); container.append(renderFeedCard(item)); });
      nextPage = null; syncLoadOlder(); applyFilters(false);
      const snapshot = $('.feed-bottom > span'); if (snapshot) snapshot.textContent = 'Verified items from the PSYWERX Daily Brief';
    } catch (_) {}
  }

  $$('a[href="#research"]').forEach(anchor => {
    if ((anchor.textContent || '').toLowerCase().includes('research')) anchor.href = '/research/';
  });
  const streamLink = $$('.tool-link').find(anchor => (anchor.textContent || '').includes('View research stream'));
  if (streamLink) { streamLink.href = '/research/'; streamLink.textContent = 'Explore research archive →'; }
  const feedActions = $('.feed-actions');
  if (feedActions && !more && !feedActions.querySelector('a[href="/research/"]')) {
    const archiveLink = node('a', 'Explore full archive →', 'text-button'); archiveLink.href = '/research/'; feedActions.prepend(archiveLink);
  }
  refreshLiveResearch();

  // Use the same calendar date for all visitors, including during daylight saving transitions.
  async function mountArchive() {
    const section = $('#from-the-archive');
    if (!section) return;
    const path = data.mode === 'preview' ? '../case-studies/' : './case-studies/';
    const response = await fetch(path + 'archive.json');
    if (!response.ok) return;
    const {start, days} = await response.json();
    const epoch = Date.parse(start + 'T00:00:00Z');
    if (!Number.isFinite(epoch) || !Array.isArray(days) || days.length < 3) return;
    const calendar = new Intl.DateTimeFormat('en-US', {
      timeZone:'America/Chicago', year:'numeric', month:'2-digit', day:'2-digit'
    });
    const display = new Intl.DateTimeFormat('en-US', {
      timeZone:'America/Chicago', month:'long', day:'numeric'
    });
    let lastDay, position;
    const entry = offset => days[((position + offset) % days.length + days.length) % days.length];
    const link = item => path + '?case=' + encodeURIComponent(item.id);
    function randomLink() {
      const target = $('#archive-random');
      const offset = 1 + Math.floor(Math.random() * (days.length - 2));
      target.href = link(entry(offset));
    }
    function refreshDay() {
      const now = new Date();
      const parts = Object.fromEntries(calendar.formatToParts(now).map(p => [p.type,p.value]));
      const today = [parts.year, parts.month, parts.day].join('-');
      if (today === lastDay) return;
      position = (Date.parse(today + 'T00:00:00Z') - epoch) / 86400000;
      const item = entry(0);
      $('#archive-today').dateTime = today;
      $('#archive-today').textContent = display.format(now);
      $('#archive-setting').textContent = item.setting;
      $('#archive-era').textContent = item.date;
      $('#archive-title').textContent = item.title;
      $('#archive-excerpt').textContent = item.lead;
      $('#archive-title').href = $('#archive-read').href = link(item);
      $('#archive-previous').href = link(entry(-1));
      // A regular link also works with keyboard navigation and Open in New Tab.
      randomLink();
      section.hidden = false;
      if (!lastDay && location.hash === '#from-the-archive') section.scrollIntoView();
      lastDay = today;
    }
    refreshDay();
    setInterval(refreshDay, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDay(); });
    window.addEventListener('pageshow', () => { refreshDay(); randomLink(); });
    $('#archive-random').addEventListener('click', () => setTimeout(randomLink, 0));
  }
  // The featured explorer and normal navigation remain available if the archive is offline.
  mountArchive().catch(() => {});

})();
