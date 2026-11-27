(() => {
  'use strict';

  const cfg = window.WL_CONFIG || {};
  const MOCK = new URLSearchParams(location.search).has('mock');
  const KEY_STORE = MOCK ? 'wl.mock.key' : 'wl.key';
  const NO_CAT = 'No category';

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
        throw new ApiError('This site is not connected to its backend yet (config.js).', 'config');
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
        throw new ApiError('Could not reach the server. Check your connection and try again.');
      }
      try { data = await res.json(); } catch { throw new ApiError('Unexpected answer from the server.'); }
    }
    if (!data || !data.ok) throw new ApiError((data && data.error) || 'Something went wrong.', data && data.code);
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
  function icon(name) {
    const span = document.createElement('span');
    span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    return span.firstChild;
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

  const AVATAR_COLORS = ['#ff8a95', '#ffd36b', '#6be0a8', '#7cc4ff', '#c3a6ff', '#ffb27a', '#5fe0d6', '#f29be0'];
  function avatar(name, small) {
    let hsh = 0;
    for (const ch of String(name)) hsh = (hsh * 31 + ch.codePointAt(0)) >>> 0;
    const el = h('span', { class: 'avatar' + (small ? ' sm' : ''), 'aria-hidden': 'true' }, Array.from(String(name))[0] || '?');
    el.style.background = AVATAR_COLORS[hsh % AVATAR_COLORS.length];
    return el;
  }

  function toast(msg, kind) {
    const t = h('div', { class: 'toast ' + (kind || ''), role: kind === 'error' ? 'alert' : 'status' }, msg);
    document.getElementById('toasts').append(t);
    setTimeout(() => t.remove(), kind === 'error' ? 5000 : 2800);
  }

  async function busy(btn, fn) {
    if (btn) { btn.disabled = true; btn.classList.add('is-busy'); }
    try { return await fn(); }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('is-busy'); } }
  }

  function handleError(e) {
    if (e && e.code === 'auth') { logout(e.message); return true; }
    toast(e && e.message ? e.message : 'Something went wrong.', 'error');
    return false;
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
    const groups = groupBy(items, (it) => (it.category || '').trim() || NO_CAT);
    return [...groups.entries()].sort(([a], [b]) => {
      if (a === NO_CAT) return 1;
      if (b === NO_CAT) return -1;
      return a.localeCompare(b, undefined, { sensitivity: 'base' });
    });
  }
  function sumPrices(items) {
    return items.reduce((s, it) => s + (typeof it.price === 'number' ? it.price : 0), 0);
  }

  /* ---------------- Shell / nav ---------------- */
  const NAV = [
    { route: 'home', href: '#/', label: 'Home', icon: 'home' },
    { route: 'mine', href: '#/mine', label: 'My wishlist', icon: 'list' },
    { route: 'browse', href: '#/browse', label: 'Browse', icon: 'users' },
    { route: 'gifts', href: '#/gifts', label: 'My gifts', icon: 'gift' },
  ];

  function renderShell(active) {
    const top = document.getElementById('topbar');
    top.hidden = !session;
    if (!session) return;
    const tabs = document.getElementById('tabs');
    tabs.replaceChildren(
      ...NAV.map((n) =>
        h('a', { class: 'tab', href: n.href, 'aria-current': n.route === active ? 'page' : null }, icon(n.icon), h('span', null, n.label))
      )
    );
    document.getElementById('me-chip').replaceChildren(avatar(session.me.name, true), h('span', null, session.me.name));
  }

  function view() { return document.getElementById('view'); }
  function show(...nodes) {
    view().replaceChildren(...nodes.flat());
  }
  function skeleton(rows = 4) {
    return h('div', { class: 'skeleton', 'aria-busy': 'true', 'aria-label': 'Loading' },
      h('div', { class: 'sk-title' }), Array.from({ length: rows }, () => h('div')));
  }

  /* Render cached data instantly, then refresh from the server. */
  async function load(ck, fetcher, renderFn, rows) {
    const token = routeToken;
    if (cache.has(ck)) renderFn(cache.get(ck));
    else show(skeleton(rows));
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
      h('h2', null, 'Could not load this page'),
      h('p', null, e.message || 'Something went wrong.'),
      retry ? h('button', { class: 'btn', onclick: retry }, 'Try again') : null);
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

  async function route() {
    routeToken++;
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    if (!key) return renderLogin();
    if (!session) {
      show(skeleton(3));
      try { session = await api('session'); }
      catch (e) {
        if (e.code === 'auth') return logout(e.message);
        renderShell(null);
        return show(errorBox(e, () => route()));
      }
    }
    const r = parseRoute();
    const nav = r.name === 'person' ? 'browse' : r.name;
    renderShell(nav);
    const titles = { home: 'Wishlist', mine: 'My wishlist', browse: 'Browse wishlists', gifts: 'My gifts', person: 'Wishlist' };
    document.title = (titles[r.name] || 'Wishlist') + ' · Family Wishlist';
    window.scrollTo(0, 0);
    if (r.name === 'home') return renderHome();
    if (r.name === 'mine') return renderMine();
    if (r.name === 'browse') return renderBrowse();
    if (r.name === 'gifts') return renderGifts();
    if (r.name === 'person') return renderPerson(r.id);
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
  function renderLogin(message) {
    renderShell(null);
    document.title = 'Family Wishlist';
    const input = h('input', { class: 'input', id: 'login-link', placeholder: 'Paste your personal link here', autocomplete: 'off', spellcheck: 'false' });
    const err = h('div', { class: 'field-error', role: 'alert' }, message || '');
    const form = h('form', {
      onsubmit: async (ev) => {
        ev.preventDefault();
        const k = extractKey(input.value);
        if (!k) { err.textContent = "That doesn't look like a wishlist link."; return; }
        key = k;
        store.set(KEY_STORE, k);
        session = null;
        history.replaceState(null, '', location.pathname + location.search + '#/');
        route();
      },
    },
    h('label', { class: 'field', for: 'login-link' }, input),
    err,
    h('button', { class: 'btn btn-primary', type: 'submit' }, 'Open my wishlist'));
    show(h('div', { class: 'login' },
      h('div', { class: 'login-card' },
        h('div', { class: 'big', 'aria-hidden': 'true' }, '🎁'),
        h('h1', null, 'Family Wishlist'),
        h('p', null, 'Open the personal link you received, or paste it below. No link? Ask whoever organises the list.'),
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
    const n = (count, one, many) => `${count} ${count === 1 ? one : many}`;
    show(
      h('section', { class: 'hero' },
        h('p', { class: 'eyebrow' }, 'Holiday wishlist'),
        h('h1', null, `Hi ${session.me.name} 👋`),
        h('p', null, 'What would you like to do?')),
      h('div', { class: 'cards' },
        card('#/mine', 'list', 'Manage my wishlist', 'Add, edit or remove the things you’d like.', n(s.myItems || 0, 'item on your list', 'items on your list')),
        card('#/browse', 'users', 'Browse wishlists', 'See what the others wish for and claim a gift.', n(session.people.length, 'person', 'people')),
        card('#/gifts', 'gift', 'My gifts', 'Everything you’ve claimed, and who it’s for.', n(s.myGifts || 0, 'gift claimed', 'gifts claimed'))),
      h('div', { class: 'home-foot' },
        `Not ${session.me.name}? `,
        h('button', { class: 'btn-link', onclick: () => confirmDialog({
          title: 'Forget this device?',
          body: 'You’ll need your personal link again to get back in.',
          confirm: 'Forget device',
        }).then((ok) => ok && logout()) }, 'Forget this device'))
    );
  }

  /* ---------------- Item rendering ---------------- */
  function itemRow(it, actions, extraClass) {
    const url = safeUrl(it.url);
    const meta = [];
    if (typeof it.price === 'number') meta.push(h('span', { class: 'price' }, money(it.price)));
    if (url) {
      meta.push(h('a', { class: 'item-link', href: url, target: '_blank', rel: 'noopener noreferrer' },
        icon('ext'), h('span', null, hostOf(url))));
    }
    return h('article', { class: 'item' + (extraClass ? ' ' + extraClass : '') },
      h('div', { class: 'item-main' },
        h('div', { class: 'item-title' }, it.name),
        meta.length ? h('div', { class: 'item-meta' }, meta) : null,
        it.remarks ? h('p', { class: 'item-remarks' }, it.remarks) : null),
      actions && actions.length ? h('div', { class: 'item-actions' }, actions) : null);
  }

  function groupedList(items, rowFn) {
    return categoryGroups(items).map(([cat, list]) =>
      h('section', { class: 'group' },
        h('h2', { class: 'group-head' }, cat, h('span', { class: 'count' }, String(list.length))),
        h('div', { class: 'list' }, list.map(rowFn))));
  }

  /* ---------------- My wishlist ---------------- */
  function renderMine() {
    load('mine', () => api('myItems').then((d) => d.items), (items) => {
      const addBtn = h('button', { class: 'btn btn-primary btn-add', onclick: () => openItemDialog(null, items) }, icon('plus'), 'Add new item');
      const body = items.length
        ? groupedList(items, (it) => itemRow(it, [
            h('button', { class: 'btn btn-ghost', onclick: () => openItemDialog(it, items), 'aria-label': `Edit ${it.name}` }, icon('edit'), 'Edit'),
            h('button', { class: 'btn btn-ghost btn-danger', onclick: (ev) => removeItem(it, ev.currentTarget), 'aria-label': `Remove ${it.name}` }, icon('trash'), 'Remove'),
          ]))
        : h('div', { class: 'empty' },
            h('div', { class: 'big' }, '📝'),
            h('h2', null, 'Your list is still empty'),
            h('p', null, 'Add the first thing you’d love to get. Only the name is required.'));
      show(
        h('div', { class: 'page-head' },
          h('div', null,
            h('h1', null, 'My wishlist'),
            h('p', null, 'Everyone else can see these items. You’ll never see what has been claimed.'))),
        addBtn,
        body);
    });
  }

  async function removeItem(it, btn) {
    const ok = await confirmDialog({ title: 'Remove item?', body: `“${it.name}” will be removed from your wishlist.`, confirm: 'Remove', danger: true });
    if (!ok) return;
    await busy(btn, async () => {
      try {
        const d = await api('deleteItem', { id: it.id });
        cache.set('mine', d.items);
        if (parseRoute().name === 'mine') renderMine();
        toast('Item removed', 'success');
        refreshSession();
      } catch (e) { handleError(e); }
    });
  }

  function openItemDialog(item, allItems) {
    const editing = !!item;
    const cats = [...new Set(allItems.map((i) => (i.category || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    const current = item ? (item.category || '').trim() : '';

    const name = h('input', { class: 'input', id: 'f-name', maxlength: '200', required: true, autocomplete: 'off', placeholder: 'e.g. Wireless headphones' });
    const price = h('input', { class: 'input', id: 'f-price', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' });
    const url = h('input', { class: 'input', id: 'f-url', type: 'url', maxlength: '2000', autocomplete: 'off', placeholder: 'https://…' });
    const remarks = h('textarea', { class: 'textarea', id: 'f-remarks', maxlength: '2000', placeholder: 'Size, colour, any alternative is fine, …' });
    const catSelect = h('select', { class: 'select', id: 'f-cat' },
      h('option', { value: '' }, NO_CAT),
      cats.map((c) => h('option', { value: c }, c)),
      h('option', { value: '__new' }, '+ New category…'));
    const catNew = h('input', { class: 'input', id: 'f-cat-new', maxlength: '60', placeholder: 'New category name', hidden: true, autocomplete: 'off' });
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

    const saveBtn = h('button', { class: 'btn btn-primary', type: 'submit' }, editing ? 'Save changes' : 'Add to my list');
    const dlg = h('dialog', { class: 'modal', 'aria-labelledby': 'dlg-title' });
    const form = h('form', {
      novalidate: true,
      onsubmit: async (ev) => {
        ev.preventDefault();
        nameErr.textContent = ''; formErr.textContent = '';
        name.classList.remove('is-invalid'); price.classList.remove('is-invalid');
        if (!name.value.trim()) { nameErr.textContent = 'Please give your wish a name.'; name.classList.add('is-invalid'); name.focus(); return; }
        const p = price.value.trim().replace(/[€\s]/g, '').replace(',', '.');
        if (p && !(Number(p) >= 0)) { formErr.textContent = 'The price should be a number, like 24,95.'; price.classList.add('is-invalid'); price.focus(); return; }
        const category = catSelect.value === '__new' ? catNew.value.trim() : catSelect.value;
        const payload = { id: item ? item.id : undefined, name: name.value.trim(), price: p, url: url.value.trim(), remarks: remarks.value.trim(), category };
        await busy(saveBtn, async () => {
          try {
            const d = await api('saveItem', { item: payload });
            cache.set('mine', d.items);
            dlg.close();
            if (parseRoute().name === 'mine') renderMine();
            toast(editing ? 'Changes saved' : 'Added to your list', 'success');
            refreshSession();
          } catch (e) {
            if (e.code === 'auth') { dlg.close(); handleError(e); } else formErr.textContent = e.message;
          }
        });
      },
    },
    h('div', { class: 'modal-head' },
      h('h2', { id: 'dlg-title' }, editing ? 'Edit item' : 'Add new item'),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: () => dlg.close() }, icon('x'))),
    h('div', { class: 'modal-body' },
      h('div', { class: 'field' }, h('label', { for: 'f-name' }, 'Name'), name, nameErr),
      h('div', { class: 'field-row' },
        h('div', { class: 'field' }, h('label', { for: 'f-price' }, 'Estimated price ', h('span', { class: 'opt' }, '(optional)')),
          h('div', { class: 'input-prefix' }, h('span', null, '€'), price)),
        h('div', { class: 'field' }, h('label', { for: 'f-cat' }, 'Category'), catSelect, catNew)),
      h('div', { class: 'field' }, h('label', { for: 'f-url' }, 'Link ', h('span', { class: 'opt' }, '(optional)')), url),
      h('div', { class: 'field' }, h('label', { for: 'f-remarks' }, 'Remarks ', h('span', { class: 'opt' }, '(optional)')), remarks),
      formErr),
    h('div', { class: 'modal-foot' },
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => dlg.close() }, 'Cancel'),
      saveBtn));

    dlg.append(form);
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    name.focus();
  }

  function confirmDialog({ title, body, confirm, danger }) {
    return new Promise((resolve) => {
      let result = false;
      const dlg = h('dialog', { class: 'modal', 'aria-labelledby': 'cf-title' },
        h('div', { class: 'modal-head' }, h('h2', { id: 'cf-title' }, title)),
        h('div', { class: 'modal-body' }, h('p', null, body)),
        h('div', { class: 'modal-foot' },
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => dlg.close() }, 'Cancel'),
          h('button', { class: 'btn ' + (danger ? 'btn-primary' : 'btn-primary'), type: 'button', onclick: () => { result = true; dlg.close(); } }, confirm || 'OK')));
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
        h('div', null, h('h1', null, 'Browse wishlists'), h('p', null, 'Pick someone to see their wishes. Claimed gifts stay secret from them.'))),
      people.length
        ? h('div', { class: 'people' }, people.map((p) =>
            h('a', { class: 'person', href: '#/browse/' + encodeURIComponent(p.id) },
              avatar(p.name),
              h('div', null,
                h('div', { class: 'person-name' }, p.name),
                h('div', { class: 'person-sub' }, p.count === 1 ? '1 wish' : `${p.count} wishes`)),
              icon('chev'))))
        : h('div', { class: 'empty' }, h('div', { class: 'big' }, '👀'), h('h2', null, 'Nobody else here yet'))
    );
    const chev = view().querySelectorAll('.person > svg');
    chev.forEach((s) => s.classList.add('chev'));
    refreshSession().then(() => {
      if (parseRoute().name === 'browse' && session && JSON.stringify(session.people) !== JSON.stringify(people)) renderBrowse();
    });
  }

  function renderPerson(id) {
    const ck = 'person:' + id;
    load(ck, () => api('browse', { personId: id }), (d) => {
      const name = d.person.name;
      document.title = `${name}’s wishlist · Family Wishlist`;
      const rowFn = (it) => {
        let actions, cls = '';
        if (it.claim === 'me') {
          cls = 'is-mine';
          actions = [
            h('span', { class: 'pill pill-green' }, icon('check'), 'Claimed by you'),
            h('button', { class: 'btn btn-ghost', onclick: (ev) => setClaim(d, it, false, ev.currentTarget) }, icon('undo'), 'Undo'),
          ];
        } else if (it.claim === 'other') {
          cls = 'is-taken';
          actions = [h('span', { class: 'pill' }, icon('lock'), 'Already claimed')];
        } else {
          actions = [h('button', { class: 'btn btn-primary', onclick: (ev) => setClaim(d, it, true, ev.currentTarget) }, icon('gift'), 'Claim')];
        }
        return itemRow(it, actions, cls);
      };
      const open = d.items.filter((i) => !i.claim).length;
      show(
        h('a', { class: 'back-link', href: '#/browse' }, icon('back'), 'All wishlists'),
        h('div', { class: 'page-head' },
          h('div', { style: 'display:flex;align-items:center;gap:14px' },
            avatar(name),
            h('div', null,
              h('h1', null, `${name}’s wishlist`),
              h('p', null, d.items.length ? `${d.items.length} ${d.items.length === 1 ? 'wish' : 'wishes'} · ${open} still available` : 'No wishes yet')))),
        d.items.length
          ? groupedList(d.items, rowFn)
          : h('div', { class: 'empty' }, h('div', { class: 'big' }, '🤷'), h('h2', null, `${name} hasn’t added anything yet`), h('p', null, 'Check back later!'))
      );
    });
  }

  async function setClaim(data, it, claim, btn) {
    await busy(btn, async () => {
      try {
        await api(claim ? 'claim' : 'unclaim', { itemId: it.id });
        it.claim = claim ? 'me' : null;
        cache.delete('gifts');
        toast(claim ? `Claimed “${it.name}” 🎉` : 'Claim undone', 'success');
        refreshSession();
      } catch (e) {
        if (e.code === 'taken') it.claim = 'other';
        if (e.code === 'gone') data.items = data.items.filter((x) => x.id !== it.id);
        handleError(e);
      }
      const r = parseRoute();
      if (r.name === 'person' && cache.get('person:' + r.id) === data) renderPerson(r.id);
    });
  }

  /* ---------------- My gifts ---------------- */
  function renderGifts() {
    load('gifts', () => api('gifts').then((d) => d.gifts), (gifts) => {
      const head = h('div', { class: 'page-head' },
        h('div', null, h('h1', null, 'My gifts'), h('p', null, 'Everything you’ve claimed. Only you can see this list.')));
      if (!gifts.length) {
        return show(head, h('div', { class: 'empty' },
          h('div', { class: 'big' }, '🎁'),
          h('h2', null, 'No gifts claimed yet'),
          h('p', null, 'Browse the wishlists and claim something to give.'),
          h('a', { class: 'btn btn-primary', href: '#/browse' }, 'Browse wishlists')));
      }
      const total = sumPrices(gifts.filter((g) => !g.removed));
      const groups = [...groupBy(gifts, (g) => g.ownerId + '\u0000' + g.ownerName).entries()]
        .sort(([a], [b]) => a.split('\u0000')[1].localeCompare(b.split('\u0000')[1]));
      show(
        head,
        h('div', { class: 'summary' },
          h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, 'Gifts'), h('div', { class: 'stat-value' }, String(gifts.length))),
          h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, 'People'), h('div', { class: 'stat-value' }, String(groups.length))),
          h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, 'Estimated total'), h('div', { class: 'stat-value price' }, money(total)))),
        groups.map(([k, list]) => {
          const [ownerId, ownerName] = k.split('\u0000');
          const sub = sumPrices(list.filter((g) => !g.removed));
          return h('section', { class: 'group' },
            h('h2', { class: 'group-head' },
              ownerId ? h('a', { href: '#/browse/' + encodeURIComponent(ownerId) }, `For ${ownerName}`) : `For ${ownerName}`,
              h('span', { class: 'count' }, String(list.length)),
              sub ? h('span', { class: 'subtotal' }, money(sub)) : null),
            h('div', { class: 'list' }, list.map((g) => itemRow(g, [
              g.removed ? h('span', { class: 'pill pill-warn' }, 'Removed from their list') : null,
              h('button', { class: 'btn btn-ghost', onclick: (ev) => unclaimGift(gifts, g, ev.currentTarget) }, icon('undo'), g.removed ? 'Dismiss' : 'Undo claim'),
            ], g.removed ? 'is-removed' : ''))));
        })
      );
    });
  }

  async function unclaimGift(gifts, g, btn) {
    await busy(btn, async () => {
      try {
        await api('unclaim', { itemId: g.id });
        const idx = gifts.indexOf(g);
        if (idx >= 0) gifts.splice(idx, 1);
        cache.delete('person:' + g.ownerId);
        toast(g.removed ? 'Removed' : 'Claim undone', 'success');
        refreshSession();
        if (parseRoute().name === 'gifts') renderGifts();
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
