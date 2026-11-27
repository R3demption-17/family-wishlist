/* Translations. Add a language by adding a block to DICT (and to LANGS). */
window.WL_I18N = (() => {
  'use strict';

  const LANGS = [
    { code: 'en', label: 'EN', name: 'English' },
    { code: 'nl', label: 'NL', name: 'Nederlands' },
  ];
  const STORE = 'wl.lang';
  const plural = (n, one, many) => (n === 1 ? one : many);

  const DICT = {
    en: {
      'app.title': 'Family Wishlist',
      'nav.brand': 'Wishlist',
      'nav.home': 'Home',
      'nav.mine': 'My wishlist',
      'nav.browse': 'Browse',
      'nav.gifts': 'My gifts',
      'nav.main': 'Main',
      'lang.label': 'Language',

      'title.home': 'Wishlist',
      'title.mine': 'My wishlist',
      'title.browse': 'Browse wishlists',
      'title.gifts': 'My gifts',
      'title.person': ({ name }) => `${name}’s wishlist`,

      'common.loading': 'Loading',
      'common.cancel': 'Cancel',
      'common.close': 'Close',
      'common.optional': '(optional)',
      'common.someone': 'Someone',
      'common.noCategory': 'No category',

      'err.generic': 'Something went wrong.',
      'err.config': 'This site is not connected to its backend yet (config.js).',
      'err.network': 'Could not reach the server. Check your connection and try again.',
      'err.response': 'Unexpected answer from the server.',
      'err.loadTitle': 'Could not load this page',
      'err.retry': 'Try again',

      'login.title': 'Family Wishlist',
      'login.text': 'Open the personal link you received, or paste it below. No link? Ask whoever organises the list.',
      'login.placeholder': 'Paste your personal link here',
      'login.button': 'Open my wishlist',
      'login.invalid': 'That doesn’t look like a wishlist link.',

      'home.eyebrow': 'Holiday wishlist',
      'home.hi': ({ name }) => `Hi ${name} 👋`,
      'home.question': 'What would you like to do?',
      'home.mine.title': 'Manage my wishlist',
      'home.mine.desc': 'Add, edit or remove the things you’d like.',
      'home.mine.stat': ({ n }) => `${n} ${plural(n, 'item', 'items')} on your list`,
      'home.browse.title': 'Browse wishlists',
      'home.browse.desc': 'See what the others wish for and claim a gift.',
      'home.browse.stat': ({ n }) => `${n} ${plural(n, 'person', 'people')}`,
      'home.gifts.title': 'My gifts',
      'home.gifts.desc': 'Everything you’ve claimed, and who it’s for.',
      'home.gifts.stat': ({ n }) => `${n} ${plural(n, 'gift', 'gifts')} claimed`,
      'home.notMe': ({ name }) => `Not ${name}?`,
      'home.forget': 'Forget this device',
      'home.forgetTitle': 'Forget this device?',
      'home.forgetBody': 'You’ll need your personal link again to get back in.',

      'mine.title': 'My wishlist',
      'mine.sub': 'Everyone else can see these items. You’ll never see what has been claimed.',
      'mine.add': 'Add new item',
      'mine.edit': 'Edit',
      'mine.remove': 'Remove',
      'mine.editAria': ({ name }) => `Edit ${name}`,
      'mine.removeAria': ({ name }) => `Remove ${name}`,
      'mine.emptyTitle': 'Your list is still empty',
      'mine.emptyText': 'Add the first thing you’d love to get. Only the name is required.',
      'mine.removeTitle': 'Remove item?',
      'mine.removeBody': ({ name }) => `“${name}” will be removed from your wishlist.`,
      'mine.removed': 'Item removed',

      'form.addTitle': 'Add new item',
      'form.editTitle': 'Edit item',
      'form.name': 'Name',
      'form.namePh': 'e.g. Wireless headphones',
      'form.price': 'Estimated price',
      'form.category': 'Category',
      'form.newCategory': '+ New category…',
      'form.newCategoryPh': 'New category name',
      'form.link': 'Link',
      'form.remarks': 'Remarks',
      'form.remarksPh': 'Size, colour, any alternative is fine, …',
      'form.save': 'Save changes',
      'form.add': 'Add to my list',
      'form.nameRequired': 'Please give your wish a name.',
      'form.priceInvalid': 'The price should be a number, like 24,95.',
      'form.saved': 'Changes saved',
      'form.added': 'Added to your list',

      'browse.title': 'Browse wishlists',
      'browse.sub': 'Pick someone to see their wishes. Claimed gifts stay secret from them.',
      'browse.count': ({ n }) => `${n} ${plural(n, 'wish', 'wishes')}`,
      'browse.nobody': 'Nobody else here yet',

      'person.back': 'All wishlists',
      'person.title': ({ name }) => `${name}’s wishlist`,
      'person.summary': ({ n, open }) => `${n} ${plural(n, 'wish', 'wishes')} · ${open} still available`,
      'person.none': 'No wishes yet',
      'person.emptyTitle': ({ name }) => `${name} hasn’t added anything yet`,
      'person.emptyText': 'Check back later!',
      'claim.byYou': 'Claimed by you',
      'claim.undo': 'Undo',
      'claim.taken': 'Already claimed',
      'claim.claim': 'Claim',
      'claim.done': ({ name }) => `Claimed “${name}” 🎉`,
      'claim.undone': 'Claim undone',
      'form.multi': 'Several people can give this',
      'group.hint': 'For example a gift card or a contribution to something bigger.',
      'group.label': 'Group gift',
      'group.join': 'Join in',
      'group.joined': 'You’re in',
      'group.others': ({ n }) => (n === 1 ? '1 other joined' : `${n} others joined`),
      'group.done': ({ name }) => `You joined “${name}” 🎉`,

      'gifts.title': 'My gifts',
      'gifts.sub': 'Everything you’ve claimed. Only you can see this list.',
      'gifts.emptyTitle': 'No gifts claimed yet',
      'gifts.emptyText': 'Browse the wishlists and claim something to give, or add a gift you bought that isn’t on a list.',
      'extra.add': 'Add gift',
      'extra.title': 'Add a gift',
      'extra.editTitle': 'Edit gift',
      'extra.intro': 'For a gift you bought that isn’t on their list. Only you can see this.',
      'extra.for': 'For',
      'extra.forPh': 'Choose a person…',
      'extra.forRequired': 'Choose who the gift is for.',
      'extra.pill': 'Not on their list',
      'extra.added': 'Gift added',
      'extra.saved': 'Gift saved',
      'extra.removeTitle': 'Remove gift?',
      'extra.removeBody': ({ name }) => `“${name}” will be removed from your gifts.`,
      'extra.removed': 'Gift removed',
      'gifts.browse': 'Browse wishlists',
      'gifts.count': 'Gifts',
      'gifts.people': 'People',
      'gifts.total': 'Estimated total',
      'gifts.for': ({ name }) => `For ${name}`,
      'gifts.removedPill': 'Removed from their list',
      'gifts.dismiss': 'Dismiss',
      'gifts.undo': 'Undo claim',
      'gifts.dismissed': 'Removed',
      'gifts.unknownItem': '(item no longer exists)',
    },

    nl: {
      'app.title': 'Familie-verlanglijst',
      'nav.brand': 'Verlanglijst',
      'nav.home': 'Home',
      'nav.mine': 'Mijn lijst',
      'nav.browse': 'Bekijken',
      'nav.gifts': 'Mijn cadeaus',
      'nav.main': 'Hoofdmenu',
      'lang.label': 'Taal',

      'title.home': 'Verlanglijst',
      'title.mine': 'Mijn verlanglijst',
      'title.browse': 'Verlanglijsten bekijken',
      'title.gifts': 'Mijn cadeaus',
      'title.person': ({ name }) => `Verlanglijst van ${name}`,

      'common.loading': 'Laden',
      'common.cancel': 'Annuleren',
      'common.close': 'Sluiten',
      'common.optional': '(optioneel)',
      'common.someone': 'Iemand',
      'common.noCategory': 'Geen categorie',

      'err.generic': 'Er ging iets mis.',
      'err.config': 'Deze site is nog niet gekoppeld aan de backend (config.js).',
      'err.network': 'Kan de server niet bereiken. Controleer je verbinding en probeer het opnieuw.',
      'err.response': 'Onverwacht antwoord van de server.',
      'err.loadTitle': 'Deze pagina kon niet worden geladen',
      'err.retry': 'Opnieuw proberen',

      'login.title': 'Familie-verlanglijst',
      'login.text': 'Open de persoonlijke link die je hebt gekregen, of plak hem hieronder. Geen link? Vraag het aan degene die de lijst regelt.',
      'login.placeholder': 'Plak hier je persoonlijke link',
      'login.button': 'Open mijn verlanglijst',
      'login.invalid': 'Dat lijkt geen verlanglijst-link.',

      'home.eyebrow': 'Verlanglijstjes',
      'home.hi': ({ name }) => `Hoi ${name} 👋`,
      'home.question': 'Wat wil je doen?',
      'home.mine.title': 'Mijn verlanglijst beheren',
      'home.mine.desc': 'Voeg toe, bewerk of verwijder wat je graag zou willen.',
      'home.mine.stat': ({ n }) => `${n} ${plural(n, 'item', 'items')} op je lijst`,
      'home.browse.title': 'Verlanglijsten bekijken',
      'home.browse.desc': 'Bekijk wat de anderen willen en claim een cadeau.',
      'home.browse.stat': ({ n }) => `${n} ${plural(n, 'persoon', 'personen')}`,
      'home.gifts.title': 'Mijn cadeaus',
      'home.gifts.desc': 'Alles wat je hebt geclaimd, en voor wie het is.',
      'home.gifts.stat': ({ n }) => `${n} ${plural(n, 'cadeau', 'cadeaus')} geclaimd`,
      'home.notMe': ({ name }) => `Niet ${name}?`,
      'home.forget': 'Dit apparaat vergeten',
      'home.forgetTitle': 'Dit apparaat vergeten?',
      'home.forgetBody': 'Je hebt je persoonlijke link dan opnieuw nodig om weer in te loggen.',

      'mine.title': 'Mijn verlanglijst',
      'mine.sub': 'Alle andere deelnemers kunnen deze items zien. Jij ziet nooit wat er geclaimd is.',
      'mine.add': 'Nieuw item toevoegen',
      'mine.edit': 'Bewerken',
      'mine.remove': 'Verwijderen',
      'mine.editAria': ({ name }) => `${name} bewerken`,
      'mine.removeAria': ({ name }) => `${name} verwijderen`,
      'mine.emptyTitle': 'Je lijst is nog leeg',
      'mine.emptyText': 'Voeg het eerste toe dat je graag zou krijgen. Alleen de naam is verplicht.',
      'mine.removeTitle': 'Item verwijderen?',
      'mine.removeBody': ({ name }) => `“${name}” wordt van je verlanglijst verwijderd.`,
      'mine.removed': 'Item verwijderd',

      'form.addTitle': 'Nieuw item toevoegen',
      'form.editTitle': 'Item bewerken',
      'form.name': 'Naam',
      'form.namePh': 'bijv. Draadloze koptelefoon',
      'form.price': 'Geschatte prijs',
      'form.category': 'Categorie',
      'form.newCategory': '+ Nieuwe categorie…',
      'form.newCategoryPh': 'Naam van de nieuwe categorie',
      'form.link': 'Link',
      'form.remarks': 'Opmerkingen',
      'form.remarksPh': 'Maat, kleur, een alternatief mag ook, …',
      'form.save': 'Wijzigingen opslaan',
      'form.add': 'Op mijn lijst zetten',
      'form.nameRequired': 'Geef je wens een naam.',
      'form.priceInvalid': 'De prijs moet een getal zijn, zoals 24,95.',
      'form.saved': 'Wijzigingen opgeslagen',
      'form.added': 'Toegevoegd aan je lijst',

      'browse.title': 'Verlanglijsten bekijken',
      'browse.sub': 'Kies iemand om de wensen te bekijken. Geclaimde cadeaus blijven voor die persoon geheim.',
      'browse.count': ({ n }) => `${n} ${plural(n, 'wens', 'wensen')}`,
      'browse.nobody': 'Er is hier nog niemand anders',

      'person.back': 'Alle verlanglijsten',
      'person.title': ({ name }) => `Verlanglijst van ${name}`,
      'person.summary': ({ n, open }) => `${n} ${plural(n, 'wens', 'wensen')} · nog ${open} beschikbaar`,
      'person.none': 'Nog geen wensen',
      'person.emptyTitle': ({ name }) => `${name} heeft nog niets toegevoegd`,
      'person.emptyText': 'Kijk later nog eens!',
      'claim.byYou': 'Door jou geclaimd',
      'claim.undo': 'Ongedaan maken',
      'claim.taken': 'Al geclaimd',
      'claim.claim': 'Claimen',
      'claim.done': ({ name }) => `“${name}” geclaimd 🎉`,
      'claim.undone': 'Claim ongedaan gemaakt',
      'form.multi': 'Meerdere mensen kunnen dit geven',
      'group.hint': 'Bijvoorbeeld een cadeaubon of een bijdrage aan iets groters.',
      'group.label': 'Groepscadeau',
      'group.join': 'Doe mee',
      'group.joined': 'Je doet mee',
      'group.others': ({ n }) => (n === 1 ? '1 ander doet mee' : `${n} anderen doen mee`),
      'group.done': ({ name }) => `Je doet mee met “${name}” 🎉`,

      'gifts.title': 'Mijn cadeaus',
      'gifts.sub': 'Alles wat je hebt geclaimd. Alleen jij kunt deze lijst zien.',
      'gifts.emptyTitle': 'Nog geen cadeaus geclaimd',
      'gifts.emptyText': 'Bekijk de verlanglijsten en claim iets om te geven, of voeg een cadeau toe dat je hebt gekocht en dat niet op een lijst staat.',
      'extra.add': 'Cadeau toevoegen',
      'extra.title': 'Cadeau toevoegen',
      'extra.editTitle': 'Cadeau bewerken',
      'extra.intro': 'Voor een cadeau dat je hebt gekocht en dat niet op de lijst staat. Alleen jij ziet dit.',
      'extra.for': 'Voor',
      'extra.forPh': 'Kies een persoon…',
      'extra.forRequired': 'Kies voor wie het cadeau is.',
      'extra.pill': 'Niet op de lijst',
      'extra.added': 'Cadeau toegevoegd',
      'extra.saved': 'Cadeau opgeslagen',
      'extra.removeTitle': 'Cadeau verwijderen?',
      'extra.removeBody': ({ name }) => `“${name}” wordt uit je cadeaus verwijderd.`,
      'extra.removed': 'Cadeau verwijderd',
      'gifts.browse': 'Verlanglijsten bekijken',
      'gifts.count': 'Cadeaus',
      'gifts.people': 'Personen',
      'gifts.total': 'Geschat totaal',
      'gifts.for': ({ name }) => `Voor ${name}`,
      'gifts.removedPill': 'Van de lijst gehaald',
      'gifts.dismiss': 'Weghalen',
      'gifts.undo': 'Claim ongedaan maken',
      'gifts.dismissed': 'Weggehaald',
      'gifts.unknownItem': '(item bestaat niet meer)',
    },
  };

  // The backend answers in English; translate its known messages here.
  const SERVER = {
    nl: [
      [/^Something went wrong on the server/, 'Er ging iets mis op de server. Probeer het opnieuw.'],
      [/^Unknown action/, 'Onbekende actie.'],
      [/^That item no longer exists/, 'Dit item bestaat niet meer.'],
      [/^Your list is full \((\d+) items\)/, 'Je lijst is vol ($1 items).'],
      [/^That's your own list/, 'Dat is je eigen lijst – niet spieken! 🙈'],
      [/^This person is not on the list/, 'Deze persoon staat niet op de lijst.'],
      [/^This item was removed from the list/, 'Dit item is van de lijst gehaald.'],
      [/^You can't claim your own wish/, 'Je kunt je eigen wens niet claimen.'],
      [/^Someone else just claimed this one/, 'Iemand anders heeft dit net geclaimd.'],
      [/^Missing or invalid personal link/, 'Ontbrekende of ongeldige persoonlijke link.'],
      [/^This link is not valid/, 'Deze link is niet (meer) geldig. Vraag om een nieuwe.'],
      [/^Name is required/, 'Een naam is verplicht.'],
      [/^Price must be a positive number/, 'De prijs moet een positief getal zijn.'],
      [/^The URL looks invalid/, 'De link lijkt ongeldig.'],
      [/^The server is busy/, 'De server is even bezig, probeer het opnieuw.'],
      [/^The wishlist is not set up yet/, 'De verlanglijst is nog niet ingesteld.'],
      [/^Choose someone else/, 'Kies iemand anders.'],
      [/^That gift no longer exists/, 'Dit cadeau bestaat niet meer.'],
      [/^Your gift list is full/, 'Je cadeaulijst is vol.'],
    ],
  };

  function detect() {
    let saved = null;
    try { saved = localStorage.getItem(STORE); } catch { /* ignore */ }
    if (saved && DICT[saved]) return saved;
    const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
    return /^nl\b/i.test(nav) ? 'nl' : 'en';
  }

  let lang = detect();
  document.documentElement.lang = lang;

  function t(key, vars) {
    let v = DICT[lang][key];
    if (v === undefined) v = DICT.en[key];
    if (v === undefined) return key;
    return typeof v === 'function' ? v(vars || {}) : v;
  }

  function server(msg) {
    const rules = SERVER[lang];
    if (!rules || typeof msg !== 'string') return msg;
    for (const [re, out] of rules) {
      const m = msg.match(re);
      if (m) return out.replace('$1', m[1] || '');
    }
    return msg;
  }

  function setLang(code) {
    if (!DICT[code]) return;
    lang = code;
    document.documentElement.lang = code;
    try { localStorage.setItem(STORE, code); } catch { /* ignore */ }
  }

  return { t, server, setLang, langs: LANGS, get lang() { return lang; } };
})();
