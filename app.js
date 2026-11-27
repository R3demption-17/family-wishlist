(() => {
  'use strict';

  const cfg = window.WL_CONFIG || {};
  const I18N = window.WL_I18N;
  const t = I18N.t;
  const MOCK = new URLSearchParams(location.search).has('mock');
  const KEY_STORE = MOCK ? 'wl.mock.key' : 'wl.key';

  /* ---------------- storage ---------------- */
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  };

  let key = null;
  let session = null; // { me, people, stats }
  const cache = new Map();
  let routeToken = 0;

  function extractKey(text) {
    const s = String(text || '').trim();
    const m = s.match(/#k=([A-Za-z0-9_-]{16,128})/) || s.match(/^([A-Za-z0-9_-]{16,128})$/);
    return m ? m[1] : null;
  }

  (function captureKeyFromUrl() {
    const k = extractKey(location.hash);
    if (k) {
      key = k;
      store.set(KEY_STORE, k);
      history.replaceState(null, '', location.pathname + location.search + '#/');
    } else {
      key = store.get(KEY_STORE);
    }
  })();

  /* ---------------- API ---------------- */
  class ApiError extends Error {
    constructor(message, code) { super(message); this.code = code || ''; }
  }

  async function api(action, payload = {}) {
    const body = Object.assign({ action, key }, payload);
    let data;
    if (MOCK) {
      data = await window.WL_MOCK.call(body);
    } else {
      if (!cfg.apiUrl || !/^https:\/\/script\.google\.com\//.test(cfg.apiUrl)) {
        throw new ApiError(t('err.config'), 'config');
      }
      let res;
      try {
        res = await fetch(cfg.apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(body),
          redirect: 'follow',
        });
      } catch {
        throw new ApiError(t('err.network'));
      }
      try { data = await res.json(); } catch { throw new ApiError(t('err.response')); }
    }
    if (!data || !data.ok) {
      throw new ApiError(data && data.error ? I18N.server(data.error) : t('err.generic'), data && data.code);
    }
    return data;
  }

  /* ---------------- DOM helpers ---------------- */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    append(el, kids);
    return el;
  }
  function append(el, kids) {
    for (const c of [].concat(kids).flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  // Icons are constant, trusted markup.
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.2 2.4 3.5 5.2"/>',
    gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7M12 8v13"/><path d="M12 8C10 4 6.5 3.5 6.5 6S10 8 12 8zm0 0c2-4 5.5-4.5 5.5-2S14 8 12 8z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    chev: '<path d="m9 5 7 7-7 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  };
  function icon(name, cls) {
    const span = document.createElement('span');
    span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    const svg = span.firstChild;
    if (cls) svg.classList.add(cls);
    return svg;
  }

  const money = (() => {
    let f;
    try { f = new Intl.NumberFormat(cfg.locale || 'nl-NL', { style: 'currency', currency: cfg.currency || 'EUR' }); }
    catch { f = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }); }
    return (n) => f.format(n);
  })();

  function safeUrl(u) {
    return typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null;
  }
  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'link'; }
  }

  /* Text with http(s) links turned into safe <a> elements showing the shop name. */
  function linkify(text) {
    const parts = [];
    const re = /https?:\/\/[^\s<>"]+/gi;
    let last = 0, m;
    while ((m = re.exec(text))) {
      let url = m[0];
      const trail = url.match(/[.,;:!?)\]]+$/);
      if (trail) url = url.slice(0, -trail[0].length);
      if (m.index > last) parts.push(text.slice(last, m.index));
      parts.push(h('a', { class: 'inline-link', href: url, target: '_blank', rel: 'noopener noreferrer', title: url }, hostOf(url), ' ↗'));
      last = m.index + url.length;
    }
    if (last < text.length) parts.push(text.slice(last));
    return parts;
  }

  const AVATAR_COLORS = ['#ff8a95', '#ffd36b', '#6be0a8', '#7cc4ff', '#c3a6ff', '#ffb27a', '#5fe0d6', '#f29be0'];
  function avatar(name, small) {
    let hsh = 0;
    for (const ch of String(name)) hsh = (hsh * 31 + ch.codePointAt(0)) >>> 0;
    const el = h('span', { class: 'avatar' + (small ? ' sm' : ''), 'aria-hidden': 'true' }, Array.from(String(name))[0] || '?');
    el.style.background = AVATAR_COLORS[hsh % AVATAR_COLORS.length];
    return el;
  }

  function toast(msg, kind) {
    const el = h('div', { class: 'toast ' + (kind || ''), role: kind === 'error' ? 'alert' : 'status' }, msg);
    document.getElementById('toasts').append(el);
    setTimeout(() => el.remove(), kind === 'error' ? 5000 : 2800);
  }

  async function busy(btn, fn) {
    if (btn) { btn.disabled = true; btn.classList.add('is-busy'); }
    try { return await fn(); }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('is-busy'); } }
  }

  function handleError(e) {
    if (e && e.code === 'auth') { logout(e.message); return true; }
    toast(e && e.message ? e.message : t('err.generic'), 'error');
    return false;
  }

  /* ---------------- Language switch ---------------- */
  function langSwitch() {
    return h('div', { class: 'lang-switch', role: 'group', 'aria-label': t('lang.label') },
      I18N.langs.map((l) =>
        h('button', {
          type: 'button',
          class: 'lang-btn',
          lang: l.code,
          title: l.name,
          'aria-pressed': I18N.lang === l.code ? 'true' : 'false',
          onclick: () => {
            if (I18N.lang === l.code) return;
            I18N.setLang(l.code);
            rerender();
          },
        }, l.label)));
  }

  /* Re-render the current screen in place (no refetch, no scroll jump). */
  function rerender() {
    const y = window.scrollY;
    route({ keepScroll: true });
    window.scrollTo(0, y);
  }

  /* ---------------- Grouping ---------------- */
  function groupBy(items, keyFn) {
    const map = new Map();
    for (const it of items) {
      const k = keyFn(it);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(it);
    }
    return map;
  }
  function categoryGroups(items) {
    const groups = groupBy(items, (it) => (it.category || '').trim());
    return [...groups.entries()].sort(([a], [b]) => {
      if (!a) return 1;
      if (!b) return -1;
      return a.localeCompare(b, undefined, { sensitivity: 'base' });
    });
  }
  function sumPrices(items) {
    return items.reduce((s, it) => s + (typeof it.price === 'number' ? it.price : 0), 0);
  }

  /* ---------------- Shell / nav ---------------- */
  const NAV = [
    { route: 'home', href: '#/', label: 'nav.home', icon: 'home' },
    { route: 'mine', href: '#/mine', label: 'nav.mine', icon: 'list' },
    { route: 'browse', href: '#/browse', label: 'nav.browse', icon: 'users' },
    { route: 'gifts', href: '#/gifts', label: 'nav.gifts', icon: 'gift' },
  ];

  function renderShell(active) {
    const top = document.getElementById('topbar');
    top.hidden = !session;
    if (!session) return;
    const tabs = document.getElementById('tabs');
    tabs.setAttribute('aria-label', t('nav.main'));
    document.getElementById('brand-text').textContent = t('nav.brand');
    tabs.replaceChildren(
      ...NAV.map((n) =>
        h('a', { class: 'tab', href: n.href, 'aria-current': n.route === active ? 'page' : null }, icon(n.icon), h('span', null, t(n.label)))
      )
    );
    document.getElementById('lang-slot').replaceChildren(langSwitch());
    document.getElementById('me-chip').replaceChildren(avatar(session.me.name, true), h('span', { class: 'me-name' }, session.me.name));
  }

  function view() { return document.getElementById('view'); }
  function show(...nodes) {
    view().replaceChildren(...nodes.flat());
  }
  function skeleton(rows = 4) {
    return h('div', { class: 'skeleton', 'aria-busy': 'true', 'aria-label': t('common.loading') },
      h('div', { class: 'sk-title' }), Array.from({ length: rows }, () => h('div')));
  }

  /* Render cached data instantly, then refresh from the server. */
  async function load(ck, fetcher, renderFn, opts = {}) {
    const token = routeToken;
    if (cache.has(ck)) renderFn(cache.get(ck));
    else show(skeleton());
    if (opts.cacheOnly && cache.has(ck)) return;
    try {
      const d = await fetcher();
      cache.set(ck, d);
      if (token === routeToken) renderFn(d);
    } catch (e) {
      if (token !== routeToken) return;
      if (handleError(e)) return;
      if (!cache.has(ck)) show(errorBox(e, () => route()));
    }
  }

  function errorBox(e, retry) {
    return h('div', { class: 'empty' },
      h('div', { class: 'big' }, '😕'),
      h('h2', null, t('err.loadTitle')),
      h('p', null, e.message || t('err.generic')),
      retry ? h('button', { class: 'btn', onclick: retry }, t('err.retry')) : null);
  }

  /* ---------------- Router ---------------- */
  function parseRoute() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((p) => {
      try { return decodeURIComponent(p); } catch { return p; }
    });
    if (!parts.length) return { name: 'home' };
    if (parts[0] === 'mine') return { name: 'mine' };
    if (parts[0] === 'gifts') return { name: 'gifts' };
    if (parts[0] === 'browse') return parts[1] ? { name: 'person', id: parts[1] } : { name: 'browse' };
    return { name: 'home' };
  }

  async function route(opts = {}) {
    routeToken++;
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    if (!key) return renderLogin();
    if (!session) {
      renderShell(null);
      show(skeleton(3));
      try { session = await api('session'); }
      catch (e) {
        if (e.code === 'auth') return logout(e.message);
        return show(errorBox(e, () => route()));
      }
    }
    const r = parseRoute();
    const nav = r.name === 'person' ? 'browse' : r.name;
    renderShell(nav);
    const titles = { home: 'title.home', mine: 'title.mine', browse: 'title.browse', gifts: 'title.gifts' };
    document.title = (titles[r.name] ? t(titles[r.name]) : t('title.home')) + ' · ' + t('app.title');
    if (!opts.keepScroll) window.scrollTo(0, 0);
    const lo = { cacheOnly: !!opts.keepScroll };
    if (r.name === 'home') return renderHome();
    if (r.name === 'mine') return renderMine(lo);
    if (r.name === 'browse') return renderBrowse();
    if (r.name === 'gifts') return renderGifts(lo);
    if (r.name === 'person') return renderPerson(r.id, lo);
  }

  async function refreshSession() {
    try { session = await api('session'); } catch { /* keep old */ }
  }

  function logout(message) {
    key = null;
    session = null;
    cache.clear();
    store.del(KEY_STORE);
    renderLogin(message);
  }

  /* ---------------- Login ---------------- */
  let loginMessage = '';
  function renderLogin(message) {
    if (message !== undefined) loginMessage = message || '';
    renderShell(null);
    document.title = t('app.title');
    const input = h('input', { class: 'input', id: 'login-link', placeholder: t('login.placeholder'), autocomplete: 'off', spellcheck: 'false', 'aria-label': t('login.placeholder') });
    const err = h('div', { class: 'field-error', role: 'alert' }, loginMessage);
    const form = h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        const k = extractKey(input.value);
        if (!k) { err.textContent = t('login.invalid'); return; }
        key = k;
        loginMessage = '';
        store.set(KEY_STORE, k);
        session = null;
        history.replaceState(null, '', location.pathname + location.search + '#/');
        route();
      },
    },
    input,
    err,
    h('button', { class: 'btn btn-primary', type: 'submit' }, t('login.button')));
    show(h('div', { class: 'login' },
      h('div', { class: 'login-card' },
        h('div', { class: 'login-lang' }, langSwitch()),
        h('div', { class: 'big', 'aria-hidden': 'true' }, '🎁'),
        h('h1', null, t('login.title')),
        h('p', null, t('login.text')),
        form)));
  }

  /* ---------------- Home ---------------- */
  function renderHome() {
    const s = session.stats || {};
    const card = (href, ic, title, desc, stat) =>
      h('a', { class: 'card', href },
        h('span', { class: 'card-icon' }, icon(ic)),
        h('div', { class: 'card-text' }, h('h2', null, title), h('p', null, desc)),
        stat ? h('div', { class: 'card-stat' }, stat) : null);
    show(
      h('section', { class: 'hero' },
        h('p', { class: 'eyebrow' }, t('home.eyebrow')),
        h('h1', null, t('home.hi', { name: session.me.name })),
        h('p', null, t('home.question'))),
      h('div', { class: 'cards' },
        card('#/mine', 'list', t('home.mine.title'), t('home.mine.desc'), t('home.mine.stat', { n: s.myItems || 0 })),
        card('#/browse', 'users', t('home.browse.title'), t('home.browse.desc'), t('home.browse.stat', { n: session.people.length })),
        card('#/gifts', 'gift', t('home.gifts.title'), t('home.gifts.desc'), t('home.gifts.stat', { n: s.myGifts || 0 }))),
      h('div', { class: 'home-foot' },
        t('home.notMe', { name: session.me.name }), ' ',
        h('button', { class: 'btn-link', onclick: () => confirmDialog({
          title: t('home.forgetTitle'),
          body: t('home.forgetBody'),
          confirm: t('home.forget'),
        }).then((ok) => ok && logout('')) }, t('home.forget')))
    );
  }

  /* ---------------- Item rendering ---------------- */
  function itemRow(it, actions, extraClass) {
    const url = safeUrl(it.url);
    const meta = [];
    if (it.multi) meta.push(h('span', { class: 'pill pill-group', title: t('group.hint') }, icon('users'), t('group.label')));
    if (typeof it.price === 'number') meta.push(h('span', { class: 'price' }, money(it.price)));
    if (url) {
      meta.push(h('a', { class: 'item-link', href: url, target: '_blank', rel: 'noopener noreferrer' },
        icon('ext'), h('span', null, hostOf(url))));
    }
    return h('article', { class: 'item' + (extraClass ? ' ' + extraClass : '') },
      h('div', { class: 'item-main' },
        h('div', { class: 'item-title' }, it.name),
        meta.length ? h('div', { class: 'item-meta' }, meta) : null,
        it.remarks ? h('p', { class: 'item-remarks' }, linkify(it.remarks)) : null),
      actions && actions.length ? h('div', { class: 'item-actions' }, actions) : null);
  }

  function groupedList(items, rowFn) {
    return categoryGroups(items).map(([cat, list]) =>
      h('section', { class: 'group' },
        h('h2', { class: 'group-head' }, cat || t('common.noCategory'), h('span', { class: 'count' }, String(list.length))),
        h('div', { class: 'list' }, list.map(rowFn))));
  }

  /* ---------------- My wishlist ---------------- */
  function renderMine(lo) {
    load('mine', () => api('myItems').then((d) => d.items), (items) => {
      const addBtn = h('button', { class: 'btn btn-primary btn-add', onclick: () => openItemDialog(null, items) }, icon('plus'), t('mine.add'));
      const body = items.length
        ? groupedList(items, (it) => itemRow(it, [
            h('button', { class: 'btn btn-ghost', onclick: () => openItemDialog(it, items), 'aria-label': t('mine.editAria', { name: it.name }) }, icon('edit'), t('mine.edit')),
            h('button', { class: 'btn btn-ghost btn-danger', onclick: (ev) => removeItem(it, ev.currentTarget), 'aria-label': t('mine.removeAria', { name: it.name }) }, icon('trash'), t('mine.remove')),
          ]))
        : h('div', { class: 'empty' },
            h('div', { class: 'big' }, '📝'),
            h('h2', null, t('mine.emptyTitle')),
            h('p', null, t('mine.emptyText')));
      show(
        h('div', { class: 'page-head' },
          h('div', null,
            h('h1', null, t('mine.title')),
            h('p', null, t('mine.sub')))),
        addBtn,
        body);
    }, lo);
  }

  async function removeItem(it, btn) {
    const ok = await confirmDialog({ title: t('mine.removeTitle'), body: t('mine.removeBody', { name: it.name }), confirm: t('mine.remove') });
    if (!ok) return;
    await busy(btn, async () => {
      try {
        const d = await api('deleteItem', { id: it.id });
        cache.set('mine', d.items);
        if (parseRoute().name === 'mine') renderMine({ cacheOnly: true });
        toast(t('mine.removed'), 'success');
        refreshSession();
      } catch (e) { handleError(e); }
    });
  }

  function openItemDialog(item, allItems) {
    const editing = !!item;
    const cats = [...new Set(allItems.map((i) => (i.category || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    const current = item ? (item.category || '').trim() : '';
    const opt = () => h('span', { class: 'opt' }, t('common.optional'));

    const name = h('input', { class: 'input', id: 'f-name', maxlength: '200', required: true, autocomplete: 'off', placeholder: t('form.namePh') });
    const price = h('input', { class: 'input', id: 'f-price', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' });
    const url = h('input', { class: 'input', id: 'f-url', type: 'url', maxlength: '2000', autocomplete: 'off', placeholder: 'https://…' });
    const remarks = h('textarea', { class: 'textarea', id: 'f-remarks', maxlength: '2000', placeholder: t('form.remarksPh') });
    const catSelect = h('select', { class: 'select', id: 'f-cat' },
      h('option', { value: '' }, t('common.noCategory')),
      cats.map((c) => h('option', { value: c }, c)),
      h('option', { value: '__new' }, t('form.newCategory')));
    const catNew = h('input', { class: 'input', id: 'f-cat-new', maxlength: '60', placeholder: t('form.newCategoryPh'), hidden: true, autocomplete: 'off', 'aria-label': t('form.newCategoryPh') });
    const multi = h('input', { type: 'checkbox', id: 'f-multi' });
    multi.checked = !!(item && item.multi);
    const nameErr = h('div', { class: 'field-error', role: 'alert' });
    const formErr = h('div', { class: 'field-error', role: 'alert' });

    if (item) {
      name.value = item.name || '';
      price.value = typeof item.price === 'number' ? String(item.price).replace('.', ',') : '';
      url.value = item.url || '';
      remarks.value = item.remarks || '';
    }
    catSelect.value = current && cats.includes(current) ? current : '';
    catSelect.addEventListener('change', () => {
      catNew.hidden = catSelect.value !== '__new';
      if (!catNew.hidden) catNew.focus();
    });

    const saveBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, editing ? t('form.save') : t('form.add'));
    const dlg = h('dialog', { class: 'modal', 'aria-labelledby': 'dlg-title' });
    const form = h('form', {
      novalidate: true,
      onsubmit: async (ev) => {
        ev.preventDefault();
        nameErr.textContent = ''; formErr.textContent = '';
        name.classList.remove('is-invalid'); price.classList.remove('is-invalid');
        if (!name.value.trim()) { nameErr.textContent = t('form.nameRequired'); name.classList.add('is-invalid'); name.focus(); return; }
        const p = price.value.trim().replace(/[€\s]/g, '').replace(',', '.');
        if (p && !(Number(p) >= 0)) { formErr.textContent = t('form.priceInvalid'); price.classList.add('is-invalid'); price.focus(); return; }
        const category = catSelect.value === '__new' ? catNew.value.trim() : catSelect.value;
        const payload = { id: item ? item.id : undefined, name: name.value.trim(), price: p, url: url.value.trim(), remarks: remarks.value.trim(), category, multi: multi.checked };
        await busy(saveBtn, async () => {
          try {
            const d = await api('saveItem', { item: payload });
            cache.set('mine', d.items);
            dlg.close();
            if (parseRoute().name === 'mine') renderMine({ cacheOnly: true });
            toast(editing ? t('form.saved') : t('form.added'), 'success');
            refreshSession();
          } catch (e) {
            if (e.code === 'auth') { dlg.close(); handleError(e); } else formErr.textContent = e.message;
          }
        });
      },
    },
    h('div', { class: 'modal-head' },
      h('h2', { id: 'dlg-title' }, editing ? t('form.editTitle') : t('form.addTitle')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('common.close'), onclick: () => dlg.close() }, icon('x'))),
    h('div', { class: 'modal-body' },
      h('div', { class: 'field' }, h('label', { for: 'f-name' }, t('form.name')), name, nameErr),
      h('div', { class: 'field-row' },
        h('div', { class: 'field' }, h('label', { for: 'f-price' }, t('form.price'), ' ', opt()),
          h('div', { class: 'input-prefix' }, h('span', null, '€'), price)),
        h('div', { class: 'field' }, h('label', { for: 'f-cat' }, t('form.category')), catSelect, catNew)),
      h('div', { class: 'field' }, h('label', { for: 'f-url' }, t('form.link'), ' ', opt()), url),
      h('div', { class: 'field' }, h('label', { for: 'f-remarks' }, t('form.remarks'), ' ', opt()), remarks),
      h('label', { class: 'check-field', for: 'f-multi' }, multi,
        h('div', null, h('strong', null, t('form.multi')), h('span', null, t('group.hint')))),
      formErr),
    h('div', { class: 'modal-foot' },
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => dlg.close() }, t('common.cancel')),
      saveBtn));

    dlg.append(form);
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    name.focus();
  }

  function confirmDialog({ title, body, confirm }) {
    return new Promise((resolve) => {
      let result = false;
      const dlg = h('dialog', { class: 'modal', 'aria-labelledby': 'cf-title' },
        h('div', { class: 'modal-head' }, h('h2', { id: 'cf-title' }, title)),
        h('div', { class: 'modal-body' }, h('p', null, body)),
        h('div', { class: 'modal-foot' },
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => dlg.close() }, t('common.cancel')),
          h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { result = true; dlg.close(); } }, confirm)));
      dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
      document.body.append(dlg);
      dlg.showModal();
    });
  }

  /* ---------------- Browse ---------------- */
  function renderBrowse() {
    const people = session.people;
    show(
      h('div', { class: 'page-head' },
        h('div', null, h('h1', null, t('browse.title')), h('p', null, t('browse.sub')))),
      people.length
        ? h('div', { class: 'people' }, people.map((p) =>
            h('a', { class: 'person', href: '#/browse/' + encodeURIComponent(p.id) },
              avatar(p.name),
              h('div', null,
                h('div', { class: 'person-name' }, p.name),
                h('div', { class: 'person-sub' }, t('browse.count', { n: p.count }))),
              icon('chev', 'chev'))))
        : h('div', { class: 'empty' }, h('div', { class: 'big' }, '👀'), h('h2', null, t('browse.nobody')))
    );
    refreshSession().then(() => {
      if (parseRoute().name === 'browse' && session && JSON.stringify(session.people) !== JSON.stringify(people)) renderBrowse();
    });
  }

  function renderPerson(id, lo) {
    const ck = 'person:' + id;
    load(ck, () => api('browse', { personId: id }), (d) => {
      const name = d.person.name;
      document.title = t('title.person', { name }) + ' · ' + t('app.title');
      const rowFn = (it) => {
        let actions, cls = '';
        const othersNote = it.multi && it.others ? h('span', { class: 'claim-note' }, t('group.others', { n: it.others })) : null;
        if (it.claim === 'me') {
          cls = 'is-mine';
          actions = [
            othersNote,
            h('span', { class: 'pill pill-green' }, icon('check'), it.multi ? t('group.joined') : t('claim.byYou')),
            h('button', { class: 'btn btn-ghost', onclick: (ev) => setClaim(d, it, false, ev.currentTarget) }, icon('undo'), t('claim.undo')),
          ];
        } else if (it.multi) {
          actions = [
            othersNote,
            h('button', { class: 'btn btn-primary', onclick: (ev) => setClaim(d, it, true, ev.currentTarget) }, icon('users'), t('group.join')),
          ];
        } else if (it.claim === 'other') {
          cls = 'is-taken';
          actions = [h('span', { class: 'pill' }, icon('lock'), t('claim.taken'))];
        } else {
          actions = [h('button', { class: 'btn btn-primary', onclick: (ev) => setClaim(d, it, true, ev.currentTarget) }, icon('gift'), t('claim.claim'))];
        }
        return itemRow(it, actions, cls);
      };
      const open = d.items.filter((i) => !i.claim).length;
      show(
        h('a', { class: 'back-link', href: '#/browse' }, icon('back'), t('person.back')),
        h('div', { class: 'page-head' },
          h('div', { class: 'person-head' },
            avatar(name),
            h('div', null,
              h('h1', null, t('person.title', { name })),
              h('p', null, d.items.length ? t('person.summary', { n: d.items.length, open }) : t('person.none'))))),
        d.items.length
          ? groupedList(d.items, rowFn)
          : h('div', { class: 'empty' }, h('div', { class: 'big' }, '🤷'), h('h2', null, t('person.emptyTitle', { name })), h('p', null, t('person.emptyText')))
      );
    }, lo);
  }

  async function setClaim(data, it, claim, btn) {
    await busy(btn, async () => {
      try {
        await api(claim ? 'claim' : 'unclaim', { itemId: it.id });
        it.claim = claim ? 'me' : null;
        cache.delete('gifts');
        toast(claim ? t(it.multi ? 'group.done' : 'claim.done', { name: it.name }) : t('claim.undone'), 'success');
        refreshSession();
      } catch (e) {
        if (e.code === 'taken') it.claim = 'other';
        if (e.code === 'gone') data.items = data.items.filter((x) => x.id !== it.id);
        handleError(e);
      }
      const r = parseRoute();
      if (r.name === 'person' && cache.get('person:' + r.id) === data) renderPerson(r.id, { cacheOnly: true });
    });
  }

  /* ---------------- My gifts ---------------- */
  function renderGifts(lo) {
    load('gifts', () => api('gifts').then((d) => d.gifts), (gifts) => {
      const head = h('div', { class: 'page-head' },
        h('div', null, h('h1', null, t('gifts.title')), h('p', null, t('gifts.sub'))),
        session.people.length ? h('button', { class: 'btn btn-primary', onclick: () => openExtraDialog(null) }, icon('plus'), t('extra.add')) : null);
      if (!gifts.length) {
        return show(head, h('div', { class: 'empty' },
          h('div', { class: 'big' }, '🎁'),
          h('h2', null, t('gifts.emptyTitle')),
          h('p', null, t('gifts.emptyText')),
          h('a', { class: 'btn btn-primary', href: '#/browse' }, t('gifts.browse'))));
      }
      const total = sumPrices(gifts.filter((g) => !g.removed));
      const groups = [...groupBy(gifts, (g) => g.ownerId + '\u0000' + g.ownerName).entries()]
        .sort(([a], [b]) => a.split('\u0000')[1].localeCompare(b.split('\u0000')[1]));
      show(
        head,
        h('div', { class: 'summary' },
          h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, t('gifts.count')), h('div', { class: 'stat-value' }, String(gifts.length))),
          h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, t('gifts.people')), h('div', { class: 'stat-value' }, String(groups.length))),
          h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, t('gifts.total')), h('div', { class: 'stat-value price' }, money(total)))),
        groups.map(([k, list]) => {
          const [ownerId, rawName] = k.split('\u0000');
          const ownerName = ownerId ? rawName : t('common.someone');
          const sub = sumPrices(list.filter((g) => !g.removed));
          return h('section', { class: 'group' },
            h('h2', { class: 'group-head' },
              ownerId ? h('a', { href: '#/browse/' + encodeURIComponent(ownerId) }, t('gifts.for', { name: ownerName })) : t('gifts.for', { name: ownerName }),
              h('span', { class: 'count' }, String(list.length)),
              sub ? h('span', { class: 'subtotal' }, money(sub)) : null),
            h('div', { class: 'list' }, list.map((g) => {
              if (g.extra) {
                return itemRow(g, [
                  h('span', { class: 'pill pill-group' }, t('extra.pill')),
                  h('button', { class: 'btn btn-ghost', onclick: () => openExtraDialog(g), 'aria-label': t('mine.editAria', { name: g.name }) }, icon('edit'), t('mine.edit')),
                  h('button', { class: 'btn btn-ghost btn-danger', onclick: (ev) => removeExtra(g, ev.currentTarget), 'aria-label': t('mine.removeAria', { name: g.name }) }, icon('trash'), t('mine.remove')),
                ]);
              }
              const shown = g.ownerId ? g : Object.assign({}, g, { name: t('gifts.unknownItem') });
              return itemRow(shown, [
                g.removed ? h('span', { class: 'pill pill-warn' }, t('gifts.removedPill')) : null,
                !g.removed && g.multi && g.others ? h('span', { class: 'claim-note' }, t('group.others', { n: g.others })) : null,
                h('button', { class: 'btn btn-ghost', onclick: (ev) => unclaimGift(gifts, g, ev.currentTarget) }, icon('undo'), g.removed ? t('gifts.dismiss') : t('gifts.undo')),
              ], g.removed ? 'is-removed' : '');
            })));
        })
      );
    }, lo);
  }

  async function unclaimGift(gifts, g, btn) {
    await busy(btn, async () => {
      try {
        await api('unclaim', { itemId: g.id });
        const idx = gifts.indexOf(g);
        if (idx >= 0) gifts.splice(idx, 1);
        cache.delete('person:' + g.ownerId);
        toast(g.removed ? t('gifts.dismissed') : t('claim.undone'), 'success');
        refreshSession();
        if (parseRoute().name === 'gifts') renderGifts({ cacheOnly: true });
      } catch (e) { handleError(e); }
    });
  }

  /* Gifts bought outside anyone's list: private to the giver. */
  function openExtraDialog(extra) {
    const editing = !!extra;
    const opt = () => h('span', { class: 'opt' }, t('common.optional'));
    const people = [...session.people].sort((a, b) => a.name.localeCompare(b.name));
    const forSel = h('select', { class: 'select', id: 'x-for' },
      h('option', { value: '' }, t('extra.forPh')),
      people.map((p) => h('option', { value: p.id }, p.name)));
    const name = h('input', { class: 'input', id: 'x-name', maxlength: '200', autocomplete: 'off' });
    const price = h('input', { class: 'input', id: 'x-price', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' });
    const url = h('input', { class: 'input', id: 'x-url', type: 'url', maxlength: '2000', autocomplete: 'off', placeholder: 'https://…' });
    const remarks = h('textarea', { class: 'textarea', id: 'x-remarks', maxlength: '2000' });
    const forErr = h('div', { class: 'field-error', role: 'alert' });
    const nameErr = h('div', { class: 'field-error', role: 'alert' });
    const formErr = h('div', { class: 'field-error', role: 'alert' });
    if (extra) {
      forSel.value = extra.ownerId;
      name.value = extra.name || '';
      price.value = typeof extra.price === 'number' ? String(extra.price).replace('.', ',') : '';
      url.value = extra.url || '';
      remarks.value = extra.remarks || '';
    }
    const saveBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, editing ? t('form.save') : t('extra.add'));
    const dlg = h('dialog', { class: 'modal', 'aria-labelledby': 'xdlg-title' });
    const form = h('form', {
      novalidate: true,
      onsubmit: async (ev) => {
        ev.preventDefault();
        forErr.textContent = ''; nameErr.textContent = ''; formErr.textContent = '';
        [forSel, name, price].forEach((el) => el.classList.remove('is-invalid'));
        if (!forSel.value) { forErr.textContent = t('extra.forRequired'); forSel.classList.add('is-invalid'); forSel.focus(); return; }
        if (!name.value.trim()) { nameErr.textContent = t('form.nameRequired'); name.classList.add('is-invalid'); name.focus(); return; }
        const p = price.value.trim().replace(/[€\s]/g, '').replace(',', '.');
        if (p && !(Number(p) >= 0)) { formErr.textContent = t('form.priceInvalid'); price.classList.add('is-invalid'); price.focus(); return; }
        const payload = { id: extra ? extra.id : undefined, recipientId: forSel.value, name: name.value.trim(), price: p, url: url.value.trim(), remarks: remarks.value.trim() };
        await busy(saveBtn, async () => {
          try {
            const d = await api('saveExtra', { extra: payload });
            cache.set('gifts', d.gifts);
            dlg.close();
            if (parseRoute().name === 'gifts') renderGifts({ cacheOnly: true });
            toast(editing ? t('extra.saved') : t('extra.added'), 'success');
            refreshSession();
          } catch (e) {
            if (e.code === 'auth') { dlg.close(); handleError(e); } else formErr.textContent = e.message;
          }
        });
      },
    },
    h('div', { class: 'modal-head' },
      h('h2', { id: 'xdlg-title' }, editing ? t('extra.editTitle') : t('extra.title')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('common.close'), onclick: () => dlg.close() }, icon('x'))),
    h('div', { class: 'modal-body' },
      h('p', { class: 'modal-intro' }, t('extra.intro')),
      h('div', { class: 'field' }, h('label', { for: 'x-for' }, t('extra.for')), forSel, forErr),
      h('div', { class: 'field' }, h('label', { for: 'x-name' }, t('form.name')), name, nameErr),
      h('div', { class: 'field' }, h('label', { for: 'x-price' }, t('form.price'), ' ', opt()),
        h('div', { class: 'input-prefix' }, h('span', null, '€'), price)),
      h('div', { class: 'field' }, h('label', { for: 'x-url' }, t('form.link'), ' ', opt()), url),
      h('div', { class: 'field' }, h('label', { for: 'x-remarks' }, t('form.remarks'), ' ', opt()), remarks),
      formErr),
    h('div', { class: 'modal-foot' },
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => dlg.close() }, t('common.cancel')),
      saveBtn));
    dlg.append(form);
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    (extra ? name : forSel).focus();
  }

  async function removeExtra(g, btn) {
    const ok = await confirmDialog({ title: t('extra.removeTitle'), body: t('extra.removeBody', { name: g.name }), confirm: t('mine.remove') });
    if (!ok) return;
    await busy(btn, async () => {
      try {
        const d = await api('deleteExtra', { id: g.id });
        cache.set('gifts', d.gifts);
        toast(t('extra.removed'), 'success');
        refreshSession();
        if (parseRoute().name === 'gifts') renderGifts({ cacheOnly: true });
      } catch (e) { handleError(e); }
    });
  }

  /* ---------------- Boot ---------------- */
  window.addEventListener('hashchange', () => {
    const k = extractKey(location.hash);
    if (k) {
      key = k; store.set(KEY_STORE, k); session = null; cache.clear();
      history.replaceState(null, '', location.pathname + location.search + '#/');
    }
    route();
  });
  route();
})();
