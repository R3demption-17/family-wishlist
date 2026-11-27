/**
 * Family Wishlist – Apps Script backend.
 *
 * Paste this file into Extensions > Apps Script of your (private) Google Sheet.
 * The sheet is the database; this script is the only thing that reads it on
 * behalf of family members, and it never tells someone what was claimed on
 * their own list.
 *
 * Deploy as web app:  Execute as = Me,  Who has access = Anyone.
 */

const SHEETS = {
  people: { name: 'People', headers: ['Id', 'Name', 'Code', 'Active', 'Link'] },
  items: {
    name: 'Items',
    headers: ['Id', 'OwnerId', 'Name', 'Price', 'Url', 'Remarks', 'Category', 'Created', 'Updated', 'Deleted', 'Multi'],
  },
  claims: { name: 'Claims', headers: ['ItemId', 'ClaimerId', 'ClaimedAt'] },
  // Gifts someone bought that are not on the recipient's list. Only the giver sees them.
  extras: {
    name: 'Extras',
    headers: ['Id', 'GiverId', 'RecipientId', 'Name', 'Price', 'Url', 'Remarks', 'Created', 'Updated'],
    autoCreate: true,
  },
};

const MAX_EXTRAS_PER_PERSON = 300;

const MAX_ITEMS_PER_PERSON = 200;

/* ------------------------------------------------------------------ */
/* Web app entry points                                                */
/* ------------------------------------------------------------------ */

function doGet() {
  return json_({ ok: true, service: 'family-wishlist' });
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = handle_(req);
  } catch (err) {
    if (err instanceof UserError) {
      out = { ok: false, error: err.message, code: err.code };
    } else {
      console.error(err && err.stack ? err.stack : err);
      out = { ok: false, error: 'Something went wrong on the server. Please try again.' };
    }
  }
  return json_(out);
}

function handle_(req) {
  const me = auth_(req.key);
  switch (req.action) {
    case 'session':
      return session_(me);
    case 'myItems':
      return { ok: true, items: myItems_(me) };
    case 'saveItem':
      return withLock_(() => {
        saveItem_(me, req.item || {});
        return { ok: true, items: myItems_(me) };
      });
    case 'deleteItem':
      return withLock_(() => {
        deleteItem_(me, String(req.id || ''));
        return { ok: true, items: myItems_(me) };
      });
    case 'browse':
      return { ok: true, ...browse_(me, String(req.personId || '')) };
    case 'claim':
      return withLock_(() => {
        claim_(me, String(req.itemId || ''));
        return { ok: true, claim: 'me' };
      });
    case 'unclaim':
      return withLock_(() => {
        unclaim_(me, String(req.itemId || ''));
        return { ok: true, claim: null };
      });
    case 'gifts':
      return { ok: true, gifts: gifts_(me) };
    case 'saveExtra':
      return withLock_(() => {
        saveExtra_(me, req.extra || {});
        return { ok: true, gifts: gifts_(me) };
      });
    case 'deleteExtra':
      return withLock_(() => {
        deleteExtra_(me, String(req.id || ''));
        return { ok: true, gifts: gifts_(me) };
      });
    default:
      throw new UserError('Unknown action.');
  }
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

function session_(me) {
  const people = listPeople_();
  const items = table_('items').rows.filter((r) => !r.Deleted);
  const claims = table_('claims').rows;
  const counts = {};
  items.forEach((r) => (counts[String(r.OwnerId)] = (counts[String(r.OwnerId)] || 0) + 1));
  return {
    ok: true,
    me: { id: me.id, name: me.name },
    stats: {
      myItems: counts[me.id] || 0,
      myGifts:
        claims.filter((c) => String(c.ClaimerId) === me.id).length +
        table_('extras').rows.filter((e) => String(e.GiverId) === me.id).length,
    },
    people: people
      .filter((p) => p.id !== me.id)
      .map((p) => ({ id: p.id, name: p.name, count: counts[p.id] || 0 })),
  };
}

function myItems_(me) {
  return table_('items')
    .rows.filter((r) => String(r.OwnerId) === me.id && !r.Deleted)
    .map(itemPub_);
}

function saveItem_(me, input) {
  const clean = cleanItem_(input);
  const t = table_('items');
  const now = new Date();
  if (input.id) {
    const r = t.rows.find((x) => String(x.Id) === String(input.id) && String(x.OwnerId) === me.id && !x.Deleted);
    if (!r) throw new UserError('That item no longer exists.');
    writeRow_(t, r._row, Object.assign({}, r, clean, { Updated: now }));
  } else {
    const mine = t.rows.filter((x) => String(x.OwnerId) === me.id && !x.Deleted).length;
    if (mine >= MAX_ITEMS_PER_PERSON) throw new UserError('Your list is full (' + MAX_ITEMS_PER_PERSON + ' items).');
    appendRow_(t, Object.assign({ Id: newId_(), OwnerId: me.id, Created: now, Updated: now, Deleted: '' }, clean));
  }
}

function deleteItem_(me, id) {
  const t = table_('items');
  const r = t.rows.find((x) => String(x.Id) === id && String(x.OwnerId) === me.id && !x.Deleted);
  if (!r) return; // already gone
  const claimed = table_('claims').rows.some((c) => String(c.ItemId) === id);
  if (claimed) {
    // Keep the row so the giver can see it was removed; the owner can't tell.
    writeRow_(t, r._row, Object.assign({}, r, { Deleted: new Date() }));
  } else {
    t.sh.deleteRow(r._row);
  }
}

function browse_(me, personId) {
  if (personId === me.id) throw new UserError("That's your own list – no peeking! 🙈");
  const person = listPeople_().find((p) => p.id === personId);
  if (!person) throw new UserError('This person is not on the list.');
  const claims = claimsByItem_();
  const items = table_('items')
    .rows.filter((r) => String(r.OwnerId) === personId && !r.Deleted)
    .map((r) => {
      const pub = itemPub_(r);
      const s = claimSummary_(claims[pub.id], me.id);
      let claim = null;
      if (s.mine) claim = 'me';
      else if (s.others && !pub.multi) claim = 'other';
      return Object.assign(pub, { claim: claim, others: pub.multi ? s.others : 0 });
    });
  return { person: { id: person.id, name: person.name }, items: items };
}

/** itemId -> [claimerId, ...] */
function claimsByItem_() {
  const map = {};
  table_('claims').rows.forEach((c) => {
    const id = String(c.ItemId);
    (map[id] = map[id] || []).push(String(c.ClaimerId));
  });
  return map;
}

function claimSummary_(claimers, meId) {
  const list = claimers || [];
  const mine = list.indexOf(meId) >= 0;
  const others = list.filter((x) => x !== meId).filter((x, i, a) => a.indexOf(x) === i).length;
  return { mine: mine, others: others };
}

function claim_(me, itemId) {
  const item = table_('items').rows.find((r) => String(r.Id) === itemId && !r.Deleted);
  if (!item) throw new UserError('This item was removed from the list.', 'gone');
  if (String(item.OwnerId) === me.id) throw new UserError("You can't claim your own wish.");
  const t = table_('claims');
  const claimers = t.rows.filter((c) => String(c.ItemId) === itemId).map((c) => String(c.ClaimerId));
  if (claimers.indexOf(me.id) >= 0) return;
  if (claimers.length && !isActive_(item.Multi)) throw new UserError('Someone else just claimed this one.', 'taken');
  appendRow_(t, { ItemId: itemId, ClaimerId: me.id, ClaimedAt: new Date() });
}

function unclaim_(me, itemId) {
  const t = table_('claims');
  const rows = t.rows
    .filter((c) => String(c.ItemId) === itemId && String(c.ClaimerId) === me.id)
    .map((c) => c._row)
    .sort((a, b) => b - a);
  rows.forEach((row) => t.sh.deleteRow(row));

  // If the owner already removed the item and nobody claims it anymore, clean it up.
  const stillClaimed = table_('claims').rows.some((c) => String(c.ItemId) === itemId);
  if (!stillClaimed) {
    const it = table_('items');
    const r = it.rows.find((x) => String(x.Id) === itemId && x.Deleted);
    if (r) it.sh.deleteRow(r._row);
  }
}

function gifts_(me) {
  const people = {};
  listPeople_(true).forEach((p) => (people[p.id] = p.name));
  const items = {};
  table_('items').rows.forEach((r) => (items[String(r.Id)] = r));
  const claims = claimsByItem_();
  const extras = table_('extras')
    .rows.filter((e) => String(e.GiverId) === me.id)
    .map((e) =>
      Object.assign(itemPub_(e), {
        extra: true,
        others: 0,
        ownerId: String(e.RecipientId),
        ownerName: people[String(e.RecipientId)] || 'Someone',
        removed: false,
      })
    );
  const claimed = table_('claims')
    .rows.filter((c) => String(c.ClaimerId) === me.id)
    .map((c) => {
      const r = items[String(c.ItemId)];
      const base = r
        ? itemPub_(r)
        : { id: String(c.ItemId), name: '(item no longer exists)', price: null, url: '', remarks: '', category: '', multi: false };
      return Object.assign(base, {
        others: base.multi ? claimSummary_(claims[base.id], me.id).others : 0,
        ownerId: r ? String(r.OwnerId) : '',
        ownerName: r ? people[String(r.OwnerId)] || 'Someone' : 'Someone',
        removed: !r || !!r.Deleted,
        claimedAt: c.ClaimedAt instanceof Date ? c.ClaimedAt.toISOString() : String(c.ClaimedAt || ''),
      });
    });
  return claimed.concat(extras);
}

/** Add or edit a gift that is not on the recipient's list (only the giver sees it). */
function saveExtra_(me, input) {
  const recipientId = String(input.recipientId || '');
  if (recipientId === me.id) throw new UserError('Choose someone else.');
  if (!listPeople_().some((p) => p.id === recipientId)) throw new UserError('This person is not on the list.');
  const clean = cleanItem_(input);
  const fields = { RecipientId: recipientId, Name: clean.Name, Price: clean.Price, Url: clean.Url, Remarks: clean.Remarks };
  const t = table_('extras');
  const now = new Date();
  if (input.id) {
    const r = t.rows.find((x) => String(x.Id) === String(input.id) && String(x.GiverId) === me.id);
    if (!r) throw new UserError('That gift no longer exists.');
    writeRow_(t, r._row, Object.assign({}, r, fields, { Updated: now }));
  } else {
    const mine = t.rows.filter((x) => String(x.GiverId) === me.id).length;
    if (mine >= MAX_EXTRAS_PER_PERSON) throw new UserError('Your gift list is full.');
    appendRow_(t, Object.assign({ Id: newId_(), GiverId: me.id, Created: now, Updated: now }, fields));
  }
}

function deleteExtra_(me, id) {
  const t = table_('extras');
  const r = t.rows.find((x) => String(x.Id) === id && String(x.GiverId) === me.id);
  if (r) t.sh.deleteRow(r._row);
}

/* ------------------------------------------------------------------ */
/* Auth & validation                                                   */
/* ------------------------------------------------------------------ */

function auth_(key) {
  key = String(key || '').trim();
  if (key.length < 16) throw new UserError('Missing or invalid personal link.', 'auth');
  const p = table_('people').rows.find((r) => r.Id && String(r.Code) === key && isActive_(r.Active));
  if (!p) throw new UserError('This link is not valid (anymore). Ask for a new one.', 'auth');
  return { id: String(p.Id), name: String(p.Name) };
}

/** The public shape of an item. Never includes claim information. */
function itemPub_(r) {
  const price = r.Price === '' || r.Price === null ? null : Number(r.Price);
  return {
    id: String(r.Id),
    name: String(r.Name),
    price: isFinite(price) && price !== null ? price : null,
    url: String(r.Url || ''),
    remarks: String(r.Remarks || ''),
    category: String(r.Category || ''),
    multi: isActive_(r.Multi),
  };
}

function listPeople_(includeInactive) {
  return table_('people')
    .rows.filter((r) => r.Id && r.Name && (includeInactive || isActive_(r.Active)))
    .map((r) => ({ id: String(r.Id), name: String(r.Name) }));
}

function cleanItem_(input) {
  const name = str_(input.name, 200);
  if (!name) throw new UserError('Name is required.');

  let price = input.price;
  if (price === null || price === undefined || String(price).trim() === '') {
    price = '';
  } else {
    price = Number(String(price).trim().replace(/[€\s]/g, '').replace(',', '.'));
    if (!isFinite(price) || price < 0 || price > 1e7) throw new UserError('Price must be a positive number.');
    price = Math.round(price * 100) / 100;
  }

  let url = str_(input.url, 2000);
  if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  if (url && /\s/.test(url)) throw new UserError('The URL looks invalid.');

  return {
    Name: name,
    Price: price,
    Url: url,
    Remarks: str_(input.remarks, 2000, true),
    Category: str_(input.category, 60),
    Multi: input.multi === true || /^(true|ja|yes|x|1|waar)$/i.test(String(input.multi || '').trim()),
  };
}

function str_(v, max, multiline) {
  let s = String(v === null || v === undefined ? '' : v);
  s = multiline ? s.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '') : s.replace(/[\u0000-\u001F\u007F]/g, ' ');
  return s.trim().slice(0, max);
}

function isActive_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

function UserError(message, code) {
  this.message = message;
  this.code = code || '';
}

/* ------------------------------------------------------------------ */
/* Sheet helpers                                                       */
/* ------------------------------------------------------------------ */

function table_(key) {
  const def = SHEETS[key];
  let sh = SpreadsheetApp.getActive().getSheetByName(def.name);
  if (!sh && def.autoCreate) {
    sh = SpreadsheetApp.getActive().insertSheet(def.name);
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  if (!sh) throw new UserError('The wishlist is not set up yet (missing "' + def.name + '" sheet).');
  const values = sh.getDataRange().getValues();
  let headers = (values.shift() || []).map(String);
  // Columns added in later versions (e.g. "Multi") are appended to an existing table.
  const missing = def.headers.filter((h) => headers.indexOf(h) < 0);
  if (missing.length && headers[0] === def.headers[0]) {
    const used = headers.length - [...headers].reverse().findIndex((h) => h !== '');
    sh.getRange(1, used + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
    headers = headers.slice(0, used).concat(missing);
  }
  const rows = values.map((r, i) => {
    const o = { _row: i + 2 };
    def.headers.forEach((h) => {
      const idx = headers.indexOf(h);
      o[h] = idx >= 0 && r[idx] !== undefined ? r[idx] : '';
    });
    return o;
  });
  return { def: def, sh: sh, rows: rows };
}

function rowValues_(def, obj) {
  return def.headers.map((h) => safe_(obj[h] === undefined ? '' : obj[h]));
}

function appendRow_(t, obj) {
  t.sh.appendRow(rowValues_(t.def, obj));
}

function writeRow_(t, row, obj) {
  t.sh.getRange(row, 1, 1, t.def.headers.length).setValues([rowValues_(t.def, obj)]);
}

/**
 * Store every text value as plain text. Without the leading apostrophe Sheets
 * would turn "87927519e7" into a number, "5-10" into a date and "=..." into a
 * formula. The apostrophe itself is not stored.
 */
function safe_(v) {
  if (typeof v === 'string' && v !== '') return "'" + v;
  return v;
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new UserError('The server is busy, please try again.');
  try {
    const out = fn();
    SpreadsheetApp.flush();
    return out;
  } finally {
    lock.releaseLock();
  }
}

function newId_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 10);
}

function newCode_() {
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ */
/* Admin menu (only you see this, inside the Google Sheet)             */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🎁 Wishlist')
    .addItem('1. Set up sheets', 'setupSheets')
    .addItem('2. Add people…', 'addPeople')
    .addItem('3. Set website address…', 'setSiteUrl')
    .addSeparator()
    .addItem('Give someone a new link…', 'resetCode')
    .addItem('Refresh codes & links', 'refreshPeople')
    .addSeparator()
    .addItem('Import items from the "Import" tab', 'importItems')
    .addItem('Mark gift cards & contributions as group gifts', 'markGroupGifts')
    .addToUi();
}

/** Marks existing gift cards / vouchers / contributions as group gifts (Multi = TRUE). */
function markGroupGifts() {
  const ui = SpreadsheetApp.getUi();
  const re = /cadeaukaart|cadeaubon|giftcard|gift card|bijdrage|^bon voor een (overnachting|lekker diner)/i;
  const names = withLock_(() => {
    const t = table_('items');
    const hits = t.rows.filter((r) => !r.Deleted && !isActive_(r.Multi) && re.test(String(r.Name)));
    hits.forEach((r) => writeRow_(t, r._row, Object.assign({}, r, { Multi: true })));
    return hits.map((r) => String(r.Name));
  });
  ui.alert(
    names.length
      ? names.length + ' items are now group gifts:\n\n• ' + names.join('\n• ') + '\n\nOwners can untick this in the edit window.'
      : 'Nothing to change: no unmarked gift cards or contributions found.'
  );
}

/**
 * Adds items from a tab named "Import" with the columns
 * Person | Name | Price | Link | Remarks | Category.
 * Safe to run twice: an item with the same person, name and link is skipped.
 */
function importItems() {
  const ui = SpreadsheetApp.getUi();
  const sh = SpreadsheetApp.getActive().getSheetByName('Import');
  if (!sh) {
    ui.alert('No "Import" tab found. Use File > Import > Upload with Import.csv and choose "Insert new sheet(s)".');
    return;
  }
  const values = sh.getDataRange().getDisplayValues();
  const head = (values.shift() || []).map((h) => String(h).trim().toLowerCase());
  const need = ['person', 'name', 'price', 'link', 'remarks', 'category'];
  const missing = need.filter((n) => head.indexOf(n) < 0);
  if (missing.length) {
    ui.alert('The Import tab is missing these columns: ' + missing.join(', '));
    return;
  }
  const col = {};
  need.forEach((n) => (col[n] = head.indexOf(n)));
  const multiCol = head.indexOf('multi'); // optional column
  const people = {};
  listPeople_(true).forEach((p) => (people[p.name.toLowerCase()] = p.id));

  const result = withLock_(() => {
    const items = table_('items');
    const key = (owner, name, url) => [owner, String(name).trim().toLowerCase(), String(url || '').trim()].join('\u0000');
    const existing = {};
    items.rows.filter((r) => !r.Deleted).forEach((r) => (existing[key(String(r.OwnerId), r.Name, r.Url)] = true));
    const out = [];
    const unknown = {};
    const errors = [];
    let skipped = 0;
    const now = new Date();
    values.forEach((r, i) => {
      const person = String(r[col.person] || '').trim();
      if (!person && !String(r[col.name] || '').trim()) return; // empty row
      const ownerId = people[person.toLowerCase()];
      if (!ownerId) {
        unknown[person || '(empty)'] = (unknown[person || '(empty)'] || 0) + 1;
        return;
      }
      let clean;
      try {
        clean = cleanItem_({
          name: r[col.name],
          price: r[col.price],
          url: r[col.link],
          remarks: r[col.remarks],
          category: r[col.category],
          multi: multiCol >= 0 ? r[multiCol] : '',
        });
      } catch (e) {
        errors.push('Row ' + (i + 2) + ': ' + (e.message || e));
        return;
      }
      const k = key(ownerId, clean.Name, clean.Url);
      if (existing[k]) {
        skipped++;
        return;
      }
      existing[k] = true;
      out.push(rowValues_(SHEETS.items, Object.assign({ Id: newId_(), OwnerId: ownerId, Created: now, Updated: now, Deleted: '' }, clean)));
    });
    if (out.length) {
      items.sh.getRange(items.sh.getLastRow() + 1, 1, out.length, SHEETS.items.headers.length).setValues(out);
    }
    return { added: out.length, skipped: skipped, unknown: unknown, errors: errors };
  });

  let msg = result.added + ' items imported.';
  if (result.skipped) msg += '\n' + result.skipped + ' skipped (already on the list).';
  const unk = Object.keys(result.unknown);
  if (unk.length) msg += '\nUnknown people (not in the People tab): ' + unk.map((n) => n + ' (' + result.unknown[n] + ')').join(', ');
  if (result.errors.length) msg += '\nProblems:\n' + result.errors.slice(0, 10).join('\n');
  msg += '\n\nYou can delete the Import tab now.';
  ui.alert(msg);
}

function setupSheets() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach((key) => {
    const def = SHEETS[key];
    let sh = ss.getSheetByName(def.name);
    if (!sh) sh = ss.insertSheet(def.name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
  const people = ss.getSheetByName(SHEETS.people.name);
  people.getRange('C:C').setNumberFormat('@'); // codes as plain text
  people.setColumnWidth(3, 120);
  people.setColumnWidth(5, 420);
  refreshPeople();
  SpreadsheetApp.getUi().alert('Sheets are ready. Next: 🎁 Wishlist > Add people…');
}

function addPeople() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('Add people', 'Names, separated by commas (e.g. Papa, Mama, Robin)', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const names = res
    .getResponseText()
    .split(',')
    .map((s) => str_(s, 40))
    .filter(Boolean);
  const t = table_('people');
  const existing = t.rows.map((r) => String(r.Name).toLowerCase());
  let added = 0;
  names.forEach((n) => {
    if (existing.indexOf(n.toLowerCase()) >= 0) return;
    existing.push(n.toLowerCase());
    appendRow_(t, { Id: newId_(), Name: n, Code: newCode_(), Active: true, Link: '' });
    added++;
  });
  refreshPeople();
  ui.alert(added + ' people added.' + (getSiteUrl_() ? '' : ' Next: 🎁 Wishlist > Set website address…'));
}

function setSiteUrl() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt(
    'Website address',
    'The GitHub Pages address of the wishlist, e.g. https://yourname.github.io/family-wishlist/',
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  let url = res.getResponseText().trim();
  if (!/^https:\/\//i.test(url)) return ui.alert('The address must start with https://');
  url = url.replace(/[#?].*$/, '');
  if (!/\/$/.test(url) && !/\.html?$/i.test(url)) url += '/';
  PropertiesService.getScriptProperties().setProperty('SITE_URL', url);
  refreshPeople();
  ui.alert('Done. Everyone’s personal link is now in the "Link" column of the People sheet.');
}

function resetCode() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('New link', 'Whose link should be replaced? (name)', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const name = res.getResponseText().trim().toLowerCase();
  const t = table_('people');
  const r = t.rows.find((x) => String(x.Name).toLowerCase() === name);
  if (!r) return ui.alert('No person with that name.');
  writeRow_(t, r._row, Object.assign({}, r, { Code: newCode_() }));
  refreshPeople();
  ui.alert('New link created for ' + r.Name + '. Their old link stopped working.');
}

function refreshPeople() {
  const t = table_('people');
  if (!t.rows.length) return;
  const site = getSiteUrl_();
  const values = t.rows.map((r) => {
    const id = r.Id ? String(r.Id) : newId_();
    const code = r.Code ? String(r.Code) : newCode_();
    const active = r.Active === '' ? true : isActive_(r.Active);
    const link = site ? site + '#k=' + code : '(set the website address first)';
    return [safe_(id), safe_(String(r.Name)), safe_(code), active, link];
  });
  t.sh.getRange(2, 1, values.length, 5).setValues(values);
  t.sh.getRange(2, 4, values.length, 1).insertCheckboxes();
}

function getSiteUrl_() {
  return PropertiesService.getScriptProperties().getProperty('SITE_URL') || '';
}
