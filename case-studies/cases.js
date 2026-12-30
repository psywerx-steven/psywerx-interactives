/* Static, same-origin content. No third-party scripts or tracking. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const fields = ['setting', 'objectives', 'approach', 'period'];
  const mobile = matchMedia('(max-width: 800px)');
  const int = n => n.toLocaleString('en-US');
  const byId = new Map(), articles = new Map(), requests = new Map(), terms = new Map();
  let index, matches = [], current, limit = 30, timer, rendering = 0, indexing, indexed = false;
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const button = (cls, text, click) => {
    const el = make('button', cls, text);
    el.type = 'button';
    el.addEventListener('click', click);
    return el;
  };
  function prose(el, text) {
    text.split(/\*([^*\n]+)\*/g).forEach((s,i) => el.append(i % 2 ? make('em','',s) : s));
  }
  const fold = text => text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/[’'‘]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const tags = (e,key) => [e[key]].flat();
  async function json(path) {
    const response = await fetch('data/' + path);
    if (!response.ok) throw Error('Unavailable case data');
    return response.json();
  }
  function part(n) {
    if (requests.has(n)) return requests.get(n);
    const item = index.parts[n];
    const request = json(item.file + '?v=' + item.sha256.slice(0,12)).then(data => {
      for (const [id, detail] of Object.entries(data)) {
        if (byId.get(id)?.part !== n) throw Error('Collection changed');
        articles.set(id, detail);
        const body = [...detail.what.map(p=>p[0]), ...detail.how.flatMap(p=>p.slice(0,2))];
        terms.set(id, terms.get(id) + ' ' + fold(body.join(' ')));
      }
      return data;
    }).catch(e => { requests.delete(n); throw e; });
    requests.set(n, request);
    return request;
  }
  async function fullSearch() {
    if (indexed || indexing) return indexing;
    let next = 0;
    async function worker() {
      while (next < index.parts.length) await part(next++);
    }
    indexing = Promise.all(Array.from({length:4},worker)).then(() => {
      indexed = true;
      if (!$('catalog').hidden && $('query').value.trim()) refresh(false);
    }).catch(() => { $('warning').hidden = false; }).finally(() => { indexing = null; });
    return indexing;
  }
  const link = id => {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('case',id);
    return url.href;
  };
  // These links are also real routes, so filtered pages can be bookmarked or opened in a new tab.
  const views = {
    settings: ['setting','Browse by setting','Choose a field to see its cases in the catalog.'],
    objectives: ['objectives','What did they want people to do?','A case can have more than one behavioral objective.'],
    approaches: ['approach','How did they try to influence people?','A case can use several approaches at once.'],
    periods: ['period','When did it happen?','Dates on individual cases are more specific where the evidence allows.']
  };
  let topics, routeVersion = 0;
  function topicIcon(parts) {
    // Lucide SVG paths and license are shipped locally. No requests to an icon service.
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    for (const [tag, attrs] of parts) {
      if (!['path','circle','line','rect'].includes(tag)) continue;
      const node = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (/^(d|r|rx|ry|cx|cy|x[12]?|y[12]?|width|height)$/.test(k)) node.setAttribute(k, v);
      }
      svg.append(node);
    }
    return svg;
  }
  function showDirectory(view) {
    const [field, title, hint] = views[view];
    $('topic-title').textContent = title;
    $('topic-info').textContent = hint;
    const choices = Array.from($(field).options).slice(1).map(opt => opt.value);
    const counts = new Map(choices.map(key => [key, 0]));
    for (const e of index.entries) {
      for (const key of new Set(tags(e, field))) counts.set(key, counts.get(key) + 1);
    }
    const info = topics[field];
    const order = Object.keys(info);
    // Use editorial order for settings, chronological order for periods and alphabetical order otherwise.
    if (field === 'setting' || field === 'period') choices.sort((a,b) => order.indexOf(a) - order.indexOf(b));
    const grid = $('topics');
    grid.replaceChildren();
    grid.dataset.field = field;
    for (const key of choices) {
      const card = make('a', 'topic');
      card.href = '?' + new URLSearchParams({[field]:key});
      const count = counts.get(key);
      const stat = make('span', 'topic-count', int(count) + (count === 1 ? ' case' : ' cases'));
      const label = make('h3','',key);
      if (field === 'period') {
        card.append(label, stat);
      } else {
        const bar = make('div', 'topic-bar');
        const icon = make('span', 'topic-icon');
        icon.append(topicIcon(info[key]?.icon || [['circle',{cx:12,cy:12,r:9}]]));
        bar.append(icon, stat);
        card.append(bar, label);
      }
      const cta = make('span','topic-link','View cases');
      const arrow = make('span','','→');
      arrow.setAttribute('aria-hidden','true');
      cta.append(arrow);
      card.append(make('p','',info[key]?.description || 'Explore the cases tagged with this category.'),cta);
      grid.append(card);
    }
  }
  function navigate(ev) {
    const anchor = ev.target.closest('a');
    if (!anchor || ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.metaKey) return;
    ev.preventDefault();
    history.pushState(null,'',anchor.href);
    restore(true);
  }

  function remember(push) {
    const url = new URL(location.pathname, location.origin);
    if (current && document.body.classList.contains('reading')) url.searchParams.set('case',current.id);
    for (const id of ['query', ...fields]) {
      if ($(id).value) url.searchParams.set(id,$(id).value);
    }
    if (!url.search) url.searchParams.set('view','catalog');
    if (push) history.pushState(null,'',url);
    else history.replaceState(null,'',url);
  }
  function metadata(e) {
    const row = make('div','case-meta');
    row.append(make('span','meta',e.setting),make('span','date',e.date));
    return row;
  }
  function resultRow(e) {
    const a = make('a','result');
    a.href = link(e.id);
    a.dataset.id = e.id;
    if (e===current && (!mobile.matches || document.body.classList.contains('reading'))) a.setAttribute('aria-current','true');
    a.append(metadata(e),make('strong','',e.title));
    a.addEventListener('click', ev => {
      if (ev.ctrlKey || ev.shiftKey || ev.metaKey || ev.altKey) return;
      ev.preventDefault();
      select(e, true);
    });
    return a;
  }
  function renderList(appendFrom=0) {
    const list = $('results');
    if (!appendFrom) list.replaceChildren();
    list.querySelector('.more')?.remove();
    const frag = document.createDocumentFragment();
    for (const e of matches.slice(appendFrom,limit)) frag.append(resultRow(e));
    if (matches.length > limit) {
      frag.append(button('more','Show ' + Math.min(30,matches.length-limit) + ' more cases', () => {
        const at=limit;
        limit+=30;
        renderList(at);
        list.children[at]?.focus({preventScroll:true});
      }));
    }
    list.append(frag);
  }
  function updateActive() {
    const list = $('results');
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const n = matches.indexOf(current);
    if (n < 0) return;
    if (n >= limit) { limit = n + 30; renderList(); }
    const a = list.children[n];
    a.setAttribute('aria-current','true');
    if (mobile.matches) return;
    const box=list.getBoundingClientRect(), row=a.getBoundingClientRect();
    if (row.bottom>box.bottom || row.top<box.top) list.scrollTop+=row.top-box.top-6;
  }
  function showList() {
    document.body.classList.remove('reading');
    document.title='Case Study Explorer | PSYWERX';
    remember(false);
    const active = $('results').querySelector('[aria-current]');
    if (active) {
      active.removeAttribute('aria-current');
      active.focus({preventScroll:true});
      active.scrollIntoView({block:'center'});
    } else $('hits').focus();
  }
  function select(e,push) {
    if (!e) return;
    current = e;
    document.body.classList.add('reading');
    remember(push);
    updateActive();
    renderStory(true);
  }
  function navButton(n,forward) {
    const target=matches[n+(forward?1:-1)];
    const btn=button('',forward?'Next →':'← Previous',()=>select(target,!mobile.matches));
    btn.disabled=!target;
    btn.setAttribute('aria-label',forward?'Next case':'Previous case');
    return btn;
  }
  function toolbar(e,n) {
    const tools=make('div','reader-tools'), pager=make('div','pager'), actions=make('div','actions');
    const back=button('back','← All results',showList);
    pager.append(navButton(n,false),make('span','counter',int(n+1)+' of '+int(matches.length)),navButton(n,true));
    const sources=button('jump','Sources ↓',()=>jump('sources'));
    actions.append(sources);
    tools.append(back,pager,actions);
    return tools;
  }
  function jump(id) {
    const target=$(id);
    if (target) { target.focus({preventScroll:true}); target.scrollIntoView({block:'start'}); }
  }
  // Keep questions in this page only. Public actions get an ID and title, never the reader's URL or notes.
  const notes = new Map();
  const copyDialog = $('copy-dialog');
  const copyText = $('copy-text');
  let statusTimer, downloadName;
  function publicLink(id) {
    const address = new URL(document.querySelector('link[rel="canonical"]').href);
    address.searchParams.set('case', id);
    return address.href;
  }
  function exportText(e, detail, question) {
    const lines = ['PSYWERX | Case Study Explorer', e.title, publicLink(e.id),
      'Case ' + e.sequence + ' · ' + e.date + ' · ' + e.setting,
      'Behavioral objective — ' + e.objectives.join(', '), 'Approach — ' + e.approach.join(', '),
      '', 'WHAT HAPPENED', ''];
    const cite = ns => ns.map(n => '[' + n + ']').join(' ');
    for (const [text, refs] of detail.what) lines.push(text + ' ' + cite(refs), '');
    lines.push('HOW INFLUENCE COULD HAVE WORKED',
      'These are possible explanations. The sources document the case and may leave its effects uncertain.', '');
    for (const [concept, text, refs] of detail.how) {
      lines.push(concept.replace(/\.$/, '') + '. ' + text + ' ' + cite(refs), '');
    }
    lines.push('SOURCES', '');
    for (const [n, [name, href]] of Object.entries(detail.sources)) {
      lines.push('[' + n + '] ' + name, href, '');
    }
    lines.push('MY QUESTION OR CONTEXT', '', question.trim() || 'Which explanations best fit the evidence? What other factors could explain the outcome?', '');
    lines.push('Please distinguish documented facts from interpretation. Cite the numbered sources when relevant, identify any missing evidence and say which sources you actually consulted.');
    return lines.join('\n');
  }
  function preview(value, file, manual = false) {
    downloadName = file;
    $('save-text').hidden = !file;
    $('copy-title').textContent = file ? 'Prompt preview' : 'Copy case link';
    $('copy-hint').textContent = manual
      ? 'Automatic copying is unavailable. Use Ctrl+C, ⌘C or your device’s Copy command.'
      : int(value.length) + ' characters · Review the text before pasting it into another tool.';
    copyText.value = value;
    if (!copyDialog.open) copyDialog.showModal();
    copyText.scrollTop = 0;
    if (manual) { copyText.focus(); copyText.select(); }
  }
  async function copyValue(value, file) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      preview(value, file, true);
      return;
    }
    if (copyDialog.open) copyDialog.close();
    clearTimeout(statusTimer);
    $('copy-status').textContent = file ? 'Prompt and sources copied' : 'Case link copied';
    statusTimer = setTimeout(() => { $('copy-status').textContent = ''; }, 2400);
  }
  $('close-copy').onclick = () => copyDialog.close();
  copyDialog.onclose = () => { copyText.value = ''; };
  $('confirm-copy').onclick = () => copyValue(copyText.value, downloadName);
  $('save-text').onclick = () => {
    const a = make('a');
    a.href = URL.createObjectURL(new Blob([copyText.value], {type:'text/plain;charset=utf-8'}));
    a.download = downloadName;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  function sharing(e, detail) {
    const panels = $('case-actions').content.cloneNode(true);
    const pick = selector => panels.querySelector(selector);
    const url = publicLink(e.id);
    for (const b of panels.querySelectorAll('[data-share]')) {
      b.setAttribute('aria-label','Prepare a case card for ' + b.textContent);
      b.onclick = () => window.PsywerxCard.open(e, detail, url, b.dataset.share);
    }
    pick('.copy').onclick = () => copyValue(url, '');
    const field = pick('textarea');
    const file = 'PSYWERX-' + e.sequence + '-' + e.id + '.txt';
    const contents = () => exportText(e, detail, field.value);
    pick('.copy-case').onclick = () => copyValue(contents(), file);
    pick('.preview').onclick = () => preview(contents(), file);
    const clear = pick('.clear-note');
    function sync() {
      clear.disabled = !field.value.length;
      if (field.value.trim()) notes.set(e.id, field.value);
      else notes.delete(e.id);
    }
    clear.onclick = () => { field.value = ''; sync(); field.focus(); };
    field.value = notes.get(e.id) || '';
    field.oninput = sync;
    sync();
    return [pick('.share-row'),pick('.case-export')];
  }

  function paragraph(e,entry,science) {
    const p=make('p');
    if (science) p.append(make('b','',entry[0].replace(/\.$/,'')+'. '));
    prose(p,entry[science?1:0]);
    for (const n of entry.at(-1)) {
      const ref=make('a','cite',n);
      const dest='source-'+n;
      ref.href='#'+dest;
      ref.setAttribute('aria-label','Source '+n+' · '+articles.get(e.id).sources[n][0]);
      ref.addEventListener('click',ev=>{ev.preventDefault();jump(dest);});
      p.append(ref);
    }
    return p;
  }
  function references(detail) {
    const section=make('section','references'), title=make('h3','', 'Sources');
    title.id='sources';
    title.tabIndex=-1;
    const list=make('ol','sources');
    for (const [n,[label,url]] of Object.entries(detail.sources)) {
      const li=make('li'), a=make('a','',label);
      li.id='source-'+n;
      li.tabIndex=-1;
      if (new URL(url).protocol === 'https:') a.href=url;
      a.target='_blank';
      a.rel='noopener noreferrer';
      li.append(make('span','',n),a);
      list.append(li);
    }
    section.append(title,list);
    return section;
  }
  async function renderStory(focus) {
    const seq=++rendering, e=current, story=$('story');
    story.hidden=!e;
    if (!e) { story.replaceChildren(); document.title='Case Study Explorer | PSYWERX'; return; }
    const n=matches.indexOf(e);
    const reading=document.body.classList.contains('reading');
    document.title=reading ? e.title+' | PSYWERX' : 'Case Study Explorer | PSYWERX';
    const title=make('h2','',e.title), tagsBox=make('div','tags');
    title.id='case-title';title.tabIndex=-1;
    for (const [kind,words] of [['Objective',e.objectives],['Approach',e.approach]]) {
      for (const word of words) {
        const tag=make('span','tag',word);
        tag.title=kind;
        tagsBox.append(tag);
      }
    }
    story.replaceChildren(toolbar(e,n),metadata(e),title,tagsBox);
    if (focus) {
      title.focus({preventScroll:true});
      if (mobile.matches) window.scrollTo(0,0);
      else if (story.getBoundingClientRect().top<0 || story.getBoundingClientRect().top>innerHeight*.6) story.scrollIntoView({block:'start'});
    }
    const loading=make('p','','Loading story…');
    if (!articles.has(e.id)) story.append(loading);
    try {
      await part(e.part);
      if (rendering!==seq) return;
      loading.remove();
      const detail=articles.get(e.id);
      const narrative=make('section'), science=make('section','science');
      narrative.append(make('h3','','What happened'));
      for (const p of detail.what) narrative.append(paragraph(e,p,false));
      science.append(make('h3','','How influence could have worked'),
        make('p','note','These explanations describe how people might have responded. The evidence for what actually happened appears in the account above.'));
      for (const p of detail.how) science.append(paragraph(e,p,true));
      const bottom=make('div','bottom');
      bottom.append(navButton(n,false),button('','Back to top ↑',()=>story.scrollIntoView({block:'start'})),navButton(n,true));
      const [share, prompt] = sharing(e,detail);
      story.append(share,narrative,science,references(detail),prompt,bottom);
    } catch {
      if (seq!==rendering) return;
      loading.remove();
      $('warning').hidden=false;
      story.append(button('','Retry loading this case',()=>renderStory(false)));
    }
  }

  function refresh(reset=true,requested=null,restore=false) {
    if (!index) return;
    const query=fold($('query').value), words=query.split(' ').filter(Boolean);
    const active=fields.filter(k=>$(k).value);
    const old=current;
    matches=index.entries.filter(e=> active.every(k=>tags(e,k).includes($(k).value))
      && words.every(w=>terms.get(e.id).includes(w)));
    if (query) {
      const score=e=> e.id.toLowerCase()===query || e.sequence.toLowerCase()===query ? 0 :
        fold(e.title).includes(query) ? 1 : 2;
      matches.sort((a,b)=>score(a)-score(b));
    }
    const more=words.length && !indexed;
    if (more) fullSearch();
    $('filters-toggle').textContent='Filters'+(active.length?' ('+active.length+')':'');
    $('hits').textContent=(more?'Searching… ': '')+int(matches.length)+(matches.length===1?' case':' cases');
    $('random').disabled=!matches.length;
    $('skip-story').hidden=!matches.length;
    $('empty').hidden=!!matches.length||!!more;
    if (reset) {
      limit=30;
      document.body.classList.toggle('reading',!!requested && matches.includes(requested));
    }
    current=matches.includes(requested)?requested:(!reset && matches.includes(old)?old:matches[0]);
    if (!current) document.body.classList.remove('reading');
    limit=Math.max(limit,matches.indexOf(current)+1);
    const scroll=reset?0:$('results').scrollTop;
    renderList();
    $('results').scrollTop=scroll;
    if (document.body.classList.contains('reading')) updateActive();
    renderStory(false);
    if (!restore) remember(false);
  }
  async function restore(focus = false) {
    clearTimeout(timer);
    const version = ++routeVersion;
    const params = new URLSearchParams(location.search);
    const hasFilter = ['case','query',...fields].some(k => params.has(k));
    const tab = params.get('view');
    const view = hasFilter || tab === 'catalog' ? 'catalog' :
      Object.hasOwn(views, tab) ? tab : 'settings';
    const active = document.querySelector('.views [data-view="' + view + '"]');
    for (const a of document.querySelectorAll('.views a')) a.removeAttribute('aria-current');
    active.setAttribute('aria-current','page');
    const category = views[view]?.[0] || 'setting';
    $('settings').textContent = $(category).options.length-1;
    $('dimension').textContent = view === 'catalog' ? 'Settings' : active.textContent;
    $('catalog').hidden = view !== 'catalog';
    $('directory').hidden = view === 'catalog';
    document.body.classList.remove('reading');
    $('warning').hidden = true;
    $('warning-label').textContent = 'Some case studies couldn’t be loaded.';
    if (focus) $('explore').scrollIntoView({block:'start'});
    if (view !== 'catalog') {
      ++rendering;
      document.title = active.textContent + ' | Case Study Explorer | PSYWERX';
      try {
        if (!topics) {
          const resp = await fetch('topics.json?v=4');
          if (!resp.ok) throw Error('Topics unavailable');
          topics = await resp.json();
        }
        if (routeVersion !== version) return;
        showDirectory(view);
        if (focus) $('topic-title').focus({preventScroll:true});
      } catch {
        if (routeVersion === version) $('warning').hidden = false;
      }
      return;
    }
    const requested=byId.get(params.get('case'));
    for (const id of fields) $(id).value=params.get(id)||'';
    $('query').value=params.get('query')||'';
    if ($('query').value && requested && !indexed) await fullSearch();
    if (version !== routeVersion) return;
    $('filters').classList.toggle('open',mobile.matches && fields.some(k => $(k).value));
    $('filters-toggle').setAttribute('aria-expanded',String($('filters').classList.contains('open')));
    refresh(true,requested,true);
    if (params.has('case') && !requested) {
      $('warning').hidden=false;
      $('warning-label').textContent='This case link is unavailable. Browse the collection or search by title.';
    }
    if (mobile.matches && requested) window.scrollTo(0,0);
    if (focus) (hasFilter ? $('hits') : $('query')).focus({preventScroll:true});
  }
  function reset() {
    clearTimeout(timer);
    $('query').value='';
    fields.forEach(k=>$(k).value='');
    refresh();
  }
  async function init() {
    $('random').disabled=true;
    try {
      index=await json('index.json?v=5760e5ca07de');
      if(index.schema!==1 || index.entries.length!==index.count) throw Error('Invalid index');
      for (const e of index.entries) {
        byId.set(e.id,e);
        terms.set(e.id,fold([e.id,e.sequence,e.title,e.date,e.setting,...e.objectives,...e.approach,...e.period].join(' ')));
      }
      for (const id of fields) {
        const values=[...new Set(index.entries.flatMap(e=>tags(e,id)))];
        const rank=value=>value.startsWith('Before')?-1:parseInt(value,10)||9999;
        values.sort((a,b)=>id==='period'?rank(a)-rank(b):a.localeCompare(b));
        values.forEach(v=>$(id).add(new Option(v,v)));
        $(id).addEventListener('change',()=>refresh());
      }
      $('query').addEventListener('input',()=>{
        clearTimeout(timer); timer=setTimeout(()=>refresh(),125);
      });
      $('controls').addEventListener('reset',ev=>{ev.preventDefault();reset();});
      $('controls').addEventListener('submit',ev=>{ev.preventDefault();clearTimeout(timer);refresh();$('hits').focus();});
      $('total').textContent=int(index.count);
      $('settings').textContent=$('setting').options.length-1;
      $('filters-toggle').addEventListener('click',()=>{
        const open=$('filters').classList.toggle('open');
        $('filters-toggle').setAttribute('aria-expanded',String(open));
      });
      $('random').addEventListener('click',()=>{
        const count=matches.length;
        if (!count) return;
        const offset=count>1 ? 1+Math.floor(Math.random()*(count-1)) : 0;
        select(matches[(matches.indexOf(current)+offset)%count],true);
      });
      $('skip-story').addEventListener('click',ev=>{ev.preventDefault();jump('case-title');});
      document.querySelector('.views').addEventListener('click',navigate);
      $('topics').addEventListener('click',navigate);
      window.addEventListener('popstate', () => restore());
      await restore();
    } catch {
      $('warning').hidden=false;
      $('hits').textContent='Cases unavailable';
    }
  }
  $('retry').addEventListener('click',()=>location.reload());
  init();
})();
