/*
 * Demo backend that runs entirely in your browser (localStorage).
 * Only used when the page is opened with ?mock in the address, e.g.
 *   index.html?mock#k=demo-alex-0000000000
 * Demo links: demo-alex-0000000000, demo-sam-00000000000, demo-kim-00000000000
 */
(() => {
  'use strict';
  const DB_KEY = 'wl.mock.db';

  function seed() {
    return {
      people: [
        { id: 'p1', name: 'Alex', code: 'demo-alex-0000000000' },
        { id: 'p2', name: 'Sam', code: 'demo-sam-00000000000' },
        { id: 'p3', name: 'Kim', code: 'demo-kim-00000000000' },
        { id: 'p4', name: 'Jordan', code: 'demo-jordan-00000000' },
      ],
      items: [
        { id: 'i1', ownerId: 'p2', name: 'Wireless headphones', price: 89.99, url: 'https://www.example.com/headphones', remarks: 'Black or dark blue', category: 'Tech' },
        { id: 'i2', ownerId: 'p2', name: 'Cookbook: Italian classics', price: 29.5, url: '', remarks: '', category: 'Books' },
        { id: 'i3', ownerId: 'p2', name: 'Cozy socks', price: null, url: '', remarks: 'Size 42', category: '' },
        { id: 'i4', ownerId: 'p3', name: 'Board game', price: 45, url: 'https://example.org/game', remarks: '', category: 'Games' },
        { id: 'i5', ownerId: 'p3', name: 'Scented candle', price: 15, url: '', remarks: '', category: '' },
        { id: 'i7', ownerId: 'p3', name: 'Gift card for a weekend away', price: null, url: 'https://example.com/giftcard', remarks: 'Any amount is welcome.', category: '', multi: true },
        { id: 'i6', ownerId: 'p1', name: 'Mechanical keyboard', price: 120, url: 'https://example.com/kb', remarks: 'Brown switches please', category: 'Tech' },
      ],
      claims: [{ itemId: 'i4', claimerId: 'p2' }, { itemId: 'i6', claimerId: 'p3' }, { itemId: 'i7', claimerId: 'p4' }],
      nextId: 100,
    };
  }

  function load() {
    try { const d = JSON.parse(localStorage.getItem(DB_KEY)); if (d && d.people) return d; } catch { /* ignore */ }
    return seed();
  }
  function save(db) { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch { /* ignore */ } }

  const err = (error, code) => ({ ok: false, error, code: code || '' });
  const pub = (it) => ({ id: it.id, name: it.name, price: it.price, url: it.url, remarks: it.remarks, category: it.category, multi: !!it.multi });

  function handle(req) {
    const db = load();
    const me = db.people.find((p) => p.code === req.key);
    if (!me) return err('This link is not valid (anymore). Ask for a new one.', 'auth');
    const live = db.items.filter((i) => !i.deleted);
    const mine = () => live.filter((i) => i.ownerId === me.id).map(pub);
    db.extras = db.extras || [];
    const nameOf = (id) => (db.people.find((p) => p.id === id) || {}).name || 'Someone';
    const gifts = () => db.claims.filter((c) => c.claimerId === me.id).map((c) => {
      const it = db.items.find((i) => i.id === c.itemId);
      return Object.assign(it ? pub(it) : { id: c.itemId, name: '(item no longer exists)', price: null, url: '', remarks: '', category: '' }, {
        ownerId: it ? it.ownerId : '', ownerName: it ? nameOf(it.ownerId) : 'Someone', removed: !it || !!it.deleted,
        others: it && it.multi ? db.claims.filter((x) => x.itemId === it.id && x.claimerId !== me.id).length : 0,
      });
    }).concat(db.extras.filter((e) => e.giverId === me.id).map((e) => ({
      id: e.id, name: e.name, price: e.price, url: e.url, remarks: e.remarks, category: '', multi: false,
      extra: true, others: 0, ownerId: e.recipientId, ownerName: nameOf(e.recipientId), removed: false,
    })));

    switch (req.action) {
      case 'session': {
        const count = (id) => db.items.filter((i) => i.ownerId === id && !i.deleted).length;
        return {
          ok: true,
          me: { id: me.id, name: me.name },
          stats: { myItems: count(me.id), myGifts: db.claims.filter((c) => c.claimerId === me.id).length + db.extras.filter((e) => e.giverId === me.id).length },
          people: db.people.filter((p) => p.id !== me.id).map((p) => ({ id: p.id, name: p.name, count: count(p.id) })),
        };
      }
      case 'myItems':
        return { ok: true, items: mine() };
      case 'saveItem': {
        const x = req.item || {};
        const name = String(x.name || '').trim();
        if (!name) return err('Name is required.');
        let price = String(x.price ?? '').trim() === '' ? null : Number(String(x.price).replace(',', '.'));
        if (price !== null && !(price >= 0)) return err('Price must be a positive number.');
        let url = String(x.url || '').trim();
        if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
        const fields = { name, price, url, remarks: String(x.remarks || '').trim(), category: String(x.category || '').trim(), multi: x.multi === true };
        if (x.id) {
          const it = db.items.find((i) => i.id === x.id && i.ownerId === me.id && !i.deleted);
          if (!it) return err('That item no longer exists.');
          Object.assign(it, fields);
        } else {
          db.items.push(Object.assign({ id: 'i' + db.nextId++, ownerId: me.id }, fields));
        }
        save(db);
        return { ok: true, items: db.items.filter((i) => i.ownerId === me.id && !i.deleted).map(pub) };
      }
      case 'deleteItem': {
        const it = db.items.find((i) => i.id === req.id && i.ownerId === me.id);
        if (it) {
          if (db.claims.some((c) => c.itemId === it.id)) it.deleted = true;
          else db.items.splice(db.items.indexOf(it), 1);
        }
        save(db);
        return { ok: true, items: db.items.filter((i) => i.ownerId === me.id && !i.deleted).map(pub) };
      }
      case 'browse': {
        if (req.personId === me.id) return err("That's your own list – no peeking! 🙈");
        const person = db.people.find((p) => p.id === req.personId);
        if (!person) return err('This person is not on the list.');
        return {
          ok: true,
          person: { id: person.id, name: person.name },
          items: live.filter((i) => i.ownerId === person.id).map((i) => {
            const cs = db.claims.filter((cl) => cl.itemId === i.id);
            const mine = cs.some((c) => c.claimerId === me.id);
            const others = cs.filter((c) => c.claimerId !== me.id).length;
            return Object.assign(pub(i), { claim: mine ? 'me' : others && !i.multi ? 'other' : null, others: i.multi ? others : 0 });
          }),
        };
      }
      case 'claim': {
        const it = live.find((i) => i.id === req.itemId);
        if (!it) return err('This item was removed from the list.', 'gone');
        if (it.ownerId === me.id) return err("You can't claim your own wish.");
        const cs = db.claims.filter((cl) => cl.itemId === it.id);
        if (cs.some((c) => c.claimerId === me.id)) return { ok: true, claim: 'me' };
        if (cs.length && !it.multi) return err('Someone else just claimed this one.', 'taken');
        db.claims.push({ itemId: it.id, claimerId: me.id });
        save(db);
        return { ok: true, claim: 'me' };
      }
      case 'unclaim': {
        db.claims = db.claims.filter((c) => !(c.itemId === req.itemId && c.claimerId === me.id));
        if (!db.claims.some((c) => c.itemId === req.itemId)) db.items = db.items.filter((i) => !(i.id === req.itemId && i.deleted));
        save(db);
        return { ok: true, claim: null };
      }
      case 'gifts':
        return { ok: true, gifts: gifts() };
      case 'saveExtra': {
        const x = req.extra || {};
        if (x.recipientId === me.id) return err('Choose someone else.');
        if (!db.people.some((p) => p.id === x.recipientId)) return err('This person is not on the list.');
        const name = String(x.name || '').trim();
        if (!name) return err('Name is required.');
        const price = String(x.price ?? '').trim() === '' ? null : Number(String(x.price).replace(',', '.'));
        if (price !== null && !(price >= 0)) return err('Price must be a positive number.');
        let url = String(x.url || '').trim();
        if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
        const fields = { recipientId: x.recipientId, name, price, url, remarks: String(x.remarks || '').trim() };
        if (x.id) {
          const e = db.extras.find((e) => e.id === x.id && e.giverId === me.id);
          if (!e) return err('That gift no longer exists.');
          Object.assign(e, fields);
        } else {
          db.extras.push(Object.assign({ id: 'x' + db.nextId++, giverId: me.id }, fields));
        }
        save(db);
        return { ok: true, gifts: gifts() };
      }
      case 'deleteExtra':
        db.extras = db.extras.filter((e) => !(e.id === req.id && e.giverId === me.id));
        save(db);
        return { ok: true, gifts: gifts() };
      default:
        return err('Unknown action.');
    }
  }

  window.WL_MOCK = {
    call(req) {
      return new Promise((resolve) => setTimeout(() => resolve(handle(JSON.parse(JSON.stringify(req)))), 250));
    },
    reset() { localStorage.removeItem(DB_KEY); },
  };
})();
