/* ToughBag cart drawer: tier progress bar, grouped case quantities, auto pack pricing,
   per-item purchase option, upgrade nudges, subtotal with savings, trust badges. */
(function () {
  if (window.TBCart) return;
  var root = (window.Shopify && Shopify.routes && Shopify.routes.root) || '/';
  var busy = false, lastRepack = '';
  // Spanish storefront (/es): <html lang="es">
  var ES = /^es/i.test(document.documentElement.lang || '');
  function tr(en, es) { return ES ? es : en; }
  function cs(n) { return n + (ES ? (n === 1 ? ' caja' : ' cajas') : (n === 1 ? ' case' : ' cases')); }
  var nativeFetch = window.fetch.bind(window);

  function drawer() { return document.querySelector('cart-drawer'); }
  function container() { var d = drawer(); return d && d.querySelector('[data-tbc-root]'); }
  function data() {
    var c = container(); if (!c) return null;
    var d = JSON.parse(c.querySelector('[data-tbc-data]').textContent);
    d.items = d.items.filter(Boolean).map(function (i) { i.variants = i.variants.filter(Boolean); i.plans = i.plans.filter(Boolean); i.disc = (i.disc || []).filter(Boolean); return i; });
    return d;
  }
  function money(c, cur, digits) {
    var n = digits == null ? 2 : digits;
    return (c / 100).toLocaleString(undefined, { style: 'currency', currency: cur || 'USD', minimumFractionDigits: n, maximumFractionDigits: n });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function post(url, body) {
    return nativeFetch(root + url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  }

  // Bulk tiers: must match the automatic discounts in Shopify admin (Discounts > "Bulk discount (10%)" / "(13%)").
  var TIERS = [{ min: 3, pct: 10 }, { min: 10, pct: 13 }];

  // ---- pack model -------------------------------------------------------
  // Case packs (option value "N Cases" / "N Cajas"); pallets are read from "Pallet (N Cases)" below.
  var PACKS = [1, 2, 3, 4, 10, 12, 20, 50].map(function (n) { return [new RegExp('^' + n + ' (?:Cases?|Cajas?)$', 'i'), n]; });
  function packOf(opts) {
    for (var i = 0; i < PACKS.length; i++) if (opts.some(function (o) { return PACKS[i][0].test(String(o).trim()); })) return { cases: PACKS[i][1], pallet: false };
    var p = opts.join(' ').match(/Pal(?:let|é)\s*\((\d+)\s*(?:Cases?|Cajas?)\)/i);
    return p ? { cases: +p[1], pallet: true } : null;
  }
  function packsFor(item) {
    var list = [];
    item.variants.forEach(function (v) { var p = packOf(v.options); if (p) list.push({ v: v, cases: p.cases, pallet: p.pallet }); });
    return list.sort(function (a, b) { return a.cases - b.cases; });
  }
  function bestPlan(packs, n) {
    var use = packs.filter(function (p) { return !p.pallet && p.v.available; });
    var cost = [0], pick = [null];
    for (var i = 1; i <= n; i++) {
      cost[i] = Infinity;
      use.forEach(function (p) { if (p.cases <= i && cost[i - p.cases] + p.v.price < cost[i]) { cost[i] = cost[i - p.cases] + p.v.price; pick[i] = p; } });
    }
    if (!isFinite(cost[n])) return null;
    var qty = {}, k = n;
    while (k > 0) { qty[pick[k].v.id] = (qty[pick[k].v.id] || 0) + 1; k -= pick[k].cases; }
    return { cost: cost[n], qty: qty };
  }
  function perCaseBags(title) { return parseInt((title.match(/(\d+)\s*(?:\/|por)\s*(?:Case|Caja)/i) || [0, 0])[1], 10) || 0; }

  function groups(d) {
    var out = [], byPid = {};
    d.items.forEach(function (it) {
      var p = packOf(it.options);
      if (p && !p.pallet) {
        var g = byPid[it.pid];
        if (!g) {
          var packs = packsFor(it), one = packs.find(function (x) { return x.cases === 1; });
          g = byPid[it.pid] = { type: 'cases', pid: it.pid, title: it.title, url: it.url, img: it.img, sku: one ? one.v.sku : it.sku,
            tiered: !!it.tiered, packs: packs, one: one, base: one ? one.v.price : it.line / it.qty / p.cases, lines: [], cases: 0, cost: 0, orig: 0, disc: {}, plan: it.plan, plans: it.plans };
          out.push(g);
        }
        g.lines.push(it); g.cases += it.qty * p.cases; g.cost += it.line; g.orig += it.orig;
        it.disc.forEach(function (a) { g.disc[a.title] = (g.disc[a.title] || 0) + a.amount; });
        if (it.plan) g.plan = it.plan;
      } else if (p && p.pallet) {
        var packs2 = packsFor(it), one2 = packs2.find(function (x) { return x.cases === 1; });
        out.push({ type: 'pallet', item: it, pid: it.pid, title: it.title, url: it.url, img: it.img, sku: it.sku, palletCases: p.cases, tiered: !!it.tiered, packs: packs2,
          base: one2 ? one2.v.price : null, cost: it.line, qty: it.qty, plan: it.plan, plans: it.plans });
      } else {
        out.push({ type: 'single', item: it, title: it.title, url: it.url, img: it.img, sku: it.sku, cost: it.line, qty: it.qty, plan: it.plan, plans: it.plans });
      }
    });
    return out;
  }
  function tiers(g) {
    if (!g.tiered) return g.packs.filter(function (p) { return p.cases > 1 && p.v.available; }).map(function (p) {
      return { cases: p.cases, pallet: p.pallet, pct: Math.max(0, Math.round((1 - p.v.price / p.cases / g.base) * 100)) };
    }).filter(function (t, i, a) { return t.pallet || !a.slice(0, i).some(function (u) { return u.pct >= t.pct; }); });
    var t = TIERS.map(function (x) { return { cases: x.min, pallet: false, pct: x.pct }; });
    var pal = g && g.packs.find(function (p) { return p.pallet && p.v.available; });
    if (pal) t.push({ cases: pal.cases, pallet: true, pct: Math.max(0, Math.round((1 - pal.v.price / pal.cases / g.base) * 100)) });
    return t;
  }
  // Tiered products count together across the cart (like the Shopify discount); pack-priced products count per product.
  function countFor(g) {
    if (g.type === 'pallet') return g.qty * g.palletCases;
    return g.tiered ? state.g.reduce(function (s, x) { return s + (x.type === 'cases' && x.tiered ? x.cases : 0); }, 0) : g.cases; }

  // ---- rendering ---------------------------------------------------------
  var ICON = {
    close: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    trash: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    tag: '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8L3 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="7.5" cy="8.5" r="1.5" fill="currentColor"/></svg>',
    lock: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    ret: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    card: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18" stroke="currentColor" stroke-width="2"/></svg>',
    clock: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    truck: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="7" cy="18" r="2" fill="#fff" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="18" r="2" fill="#fff" stroke="currentColor" stroke-width="2"/></svg>'
  };

  function progressHtml(g, cur) {
    var ts = tiers(g);
    if (!ts.length) return '';
    var n0 = countFor(g);
    // The pallet is the last step: the bar keeps filling past the last case tier up to a full pallet
    var got = ts.filter(function (t) { return n0 >= t.cases; }).pop();
    var next = ts.find(function (t) { return n0 < t.cases; });
    var msg = '';
    if (got) msg += '<div class="tbc__congrats">' + tr('Congratulations! You got ' + got.pct + '% off', '¡Felicidades! Obtuviste un ' + got.pct + '% de descuento') + '</div>';
    if (next) {
      var n = next.cases - n0;
      msg += '<div class="tbc__goal">' + (next.pallet
        ? tr('Add <b>' + cs(n) + ' more</b> for a full pallet and <b>' + next.pct + '% off</b>', 'Agrega <b>' + cs(n) + ' más</b> para un palé completo y <b>' + next.pct + '% de descuento</b>')
        : tr('Add <b>' + cs(n) + ' more</b> to unlock <b>' + next.pct + '% off</b>', 'Agrega <b>' + cs(n) + ' más</b> para obtener <b>' + next.pct + '% de descuento</b>')) + '</div>';
    }
    var steps = ts.map(function (t, i) {
      var prev = i === 0 ? 0 : ts[i - 1].cases, fill;
      fill = n0 >= t.cases ? 100 : Math.max(0, Math.min(100, (n0 - prev) / (t.cases - prev) * 100));
      // Case count above the bar, discount below it
      return '<div class="tbc__step' + (fill >= 100 ? ' is-done' : '') + '"><div class="tbc__stepcases">' + (t.pallet ? tr('Pallet', 'Palé') : cs(t.cases)) + '</div>' +
        '<div class="tbc__bar"><span style="width:' + fill + '%"></span></div><div class="tbc__steplabel">' + t.pct + tr('% off', '% desc.') + '</div></div>';
    }).join('');
    return '<div class="tbc__progress">' + msg + '<div class="tbc__steps">' + steps + '</div></div>';
  }

  function planSelect(g, idx) {
    var opts = '<option value="">' + tr('One-Time Purchase', 'Compra única') + '</option>';
    if (g.plans.length) opts += g.plans.map(function (p) { return '<option value="' + p.id + '"' + (String(g.plan) === String(p.id) ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('');
    else opts += '<option disabled>' + tr('Subscribe &amp; save: coming soon', 'Suscríbete y ahorra: próximamente') + '</option>';
    return '<label class="tbc__plan"><select data-plan="' + idx + '">' + opts + '</select></label>';
  }

  function casesOf(g) { return g.type === 'cases' ? g.cases : g.type === 'pallet' ? g.qty * g.palletCases : g.qty; }

  // Lead-time notice under the quantity of any item with 6+ cases
  var LEAD_MIN_CASES = 6;
  function leadHtml(g) {
    if (casesOf(g) < LEAD_MIN_CASES) return '';
    return '<div class="tbc__lead" role="note">' + ICON.clock + '<span>' + tr('Orders with 6+ cases of any item ship in about 3 weeks. Your whole order ships together.', 'Las órdenes de 6+ cajas de cualquier artículo se envían en unas 3 semanas. Toda tu orden se envía junta.') + '</span></div>';
  }

  // ---- freight delivery form (any item with 50+ cases) --------------------
  // Answers are saved as cart attributes, so they show on the order and in order emails.
  var FREIGHT_MIN_CASES = 50;
  var FATTR = { recv: 'Freight - Can receive pallet', needs: 'Freight - Delivery needs', notes: 'Freight - Receiving hours and notes' };
  var RECV = [
    ['Yes, we have a loading dock or forklift', 'S\u00ed, tenemos muelle de carga o montacargas'],
    ['Yes, but we need a liftgate truck (no dock)', 'S\u00ed, pero necesitamos un cami\u00f3n con plataforma elevadora (sin muelle)'],
    ['No, please call me to arrange delivery', 'No, ll\u00e1menme para coordinar la entrega']
  ];
  var NEEDS = [
    ['Liftgate delivery', 'Entrega con plataforma elevadora'], ['Inside delivery', 'Entrega en interior'],
    ['Limited access delivery', 'Entrega con acceso limitado'], ['Notify consignee delivery', 'Aviso al destinatario antes de la entrega'],
    ['Military access delivery', 'Entrega en instalaci\u00f3n militar'], ['Residential delivery', 'Entrega residencial'],
    ['Appointment delivery', 'Entrega con cita'], ['Airport delivery', 'Entrega en aeropuerto'],
    ['Grocery warehouse delivery', 'Entrega en almac\u00e9n de comestibles'], ['Container freight station delivery', 'Entrega en estaci\u00f3n de carga de contenedores'],
    ['Tradeshow delivery', 'Entrega en feria comercial'], ['School delivery', 'Entrega en escuela']
  ];
  var freight = { recv: '', needs: [], notes: '', saved: false }, freightTimer = null;
  function needsFreight() { return state.g.some(function (g) { return casesOf(g) >= FREIGHT_MIN_CASES; }); }
  function freightDone() { return !!freight.recv; }
  function saveFreight(clear) {
    var a = {};
    a[FATTR.recv] = clear ? '' : freight.recv;
    a[FATTR.needs] = clear ? '' : freight.needs.join('; ');
    a[FATTR.notes] = clear ? '' : freight.notes;
    freight.saved = !clear;
    return post('cart/update.js', { attributes: a });
  }
  function freightHtml() {
    return '<div class="tbc__freight" data-freight>' +
      '<h3>' + tr('Freight delivery details', 'Detalles de entrega por flete') + '</h3>' +
      '<p class="tbc__freight-sub">' + tr('Orders of 50+ cases ship on a pallet by freight truck. Answer these so we can book the right truck.', 'Las \u00f3rdenes de 50+ cajas se env\u00edan en pal\u00e9 por cami\u00f3n de carga. Responde estas preguntas para reservar el cami\u00f3n adecuado.') + '</p>' +
      '<fieldset><legend>' + tr('Can you receive a pallet at this address?', '\u00bfPuedes recibir un pal\u00e9 en esta direcci\u00f3n?') + ' <span class="tbc__req" aria-hidden="true">*</span></legend>' +
        RECV.map(function (o) { return '<label><input type="radio" name="tbc-freight-recv" value="' + esc(o[0]) + '" data-freight-field="recv"' + (freight.recv === o[0] ? ' checked' : '') + ' required><span>' + tr(o[0], o[1]) + '</span></label>'; }).join('') +
      '</fieldset>' +
      '<fieldset><legend>' + tr('Delivery needs (check all that apply)', 'Necesidades de entrega (marca todas las que apliquen)') + '</legend><div class="tbc__freight-grid">' +
        NEEDS.map(function (o) { return '<label><input type="checkbox" value="' + esc(o[0]) + '" data-freight-field="needs"' + (freight.needs.indexOf(o[0]) >= 0 ? ' checked' : '') + '><span>' + tr(o[0], o[1]) + '</span></label>'; }).join('') +
      '</div></fieldset>' +
      '<label class="tbc__freight-notes"><span>' + tr('Receiving hours and notes (optional)', 'Horario de recepci\u00f3n y notas (opcional)') + '</span>' +
        '<textarea rows="2" maxlength="500" data-freight-field="notes" placeholder="' + tr('Mon\u2013Fri 8am\u20133pm, ring at back door', 'Lun\u2013Vie 8am\u20133pm, tocar en la puerta trasera') + '">' + esc(freight.notes) + '</textarea></label>' +
    '</div>';
  }
  // Short review of the freight answers, shown just above the checkout button
  function labelFor(list, v) { var o = list.filter(function (x) { return x[0] === v; })[0]; return o ? tr(o[0], o[1]) : v; }
  function freightSumHtml() {
    if (!freightDone()) return '';
    var rows = '<li>' + esc(labelFor(RECV, freight.recv)) + '</li>';
    if (freight.needs.length) rows += '<li>' + esc(freight.needs.map(function (v) { return labelFor(NEEDS, v); }).join(', ')) + '</li>';
    if (freight.notes.trim()) rows += '<li>' + esc(freight.notes.trim()) + '</li>';
    return '<div class="tbc__freight-sum-head"><b>' + tr('Your freight delivery details', 'Tus detalles de entrega por flete') + '</b><button type="button" class="tbc__freight-edit" data-freight-edit>' + tr('Edit', 'Editar') + '</button></div><ul>' + rows + '</ul>';
  }
  // The answers also go on each item of a product with 50+ cases as line properties: Shopify lists line
  // properties in the checkout order summary (custom checkout content needs Shopify Plus).
  var FPROP_KEYS = ['Can receive pallet', 'Delivery needs', 'Receiving hours and notes', 'Puede recibir pal\u00e9', 'Necesidades de entrega', 'Horario de recepci\u00f3n y notas'];
  function freightProps() {
    var p = {};
    p[tr('Can receive pallet', 'Puede recibir pal\u00e9')] = labelFor(RECV, freight.recv);
    if (freight.needs.length) p[tr('Delivery needs', 'Necesidades de entrega')] = freight.needs.map(function (v) { return labelFor(NEEDS, v); }).join(', ');
    if (freight.notes.trim()) p[tr('Receiving hours and notes', 'Horario de recepci\u00f3n y notas')] = freight.notes.trim();
    return p;
  }
  function propsKey(o) { return JSON.stringify(Object.keys(o || {}).sort().map(function (k) { return [k, o[k]]; })); }
  // add = true: put the answers on the 50+ case items; add = false: take them off every item
  function syncFreightProps(add) {
    var tries = 0;
    function step() {
      return nativeFetch(root + 'cart.js').then(function (r) { return r.json(); }).then(function (cart) {
        var cases = {}, line = null, want = null;
        cart.items.forEach(function (l) { var p = packOf(l.variant_options || []); cases[l.product_id] = (cases[l.product_id] || 0) + l.quantity * (p ? p.cases : 1); });
        cart.items.some(function (l) {
          var p = {};
          // Shopify ignores an empty properties object, so old answers are blanked instead (checkout hides blank ones)
          Object.keys(l.properties || {}).forEach(function (k) { p[k] = FPROP_KEYS.indexOf(k) < 0 ? l.properties[k] : ''; });
          if (add && cases[l.product_id] >= FREIGHT_MIN_CASES) { var f = freightProps(); Object.keys(f).forEach(function (k) { p[k] = f[k]; }); }
          if (propsKey(p) !== propsKey(l.properties)) { line = l; want = p; return true; }
        });
        if (!line || ++tries > 10) return;
        return post('cart/change.js', { id: line.key, quantity: line.quantity, properties: want }).then(step);
      });
    }
    try { if (add) localStorage.setItem('tbFreightProps', '1'); } catch (e) {}
    return step().then(function () { if (!add) { try { localStorage.removeItem('tbFreightProps'); } catch (e) {} } });
  }
  function hadFreightProps() { try { return !!localStorage.getItem('tbFreightProps'); } catch (e) { return false; } }
  // Checkout stays dark and inactive until the required freight question is answered
  function syncCheckout() {
    var c = container(), btn = c && c.querySelector('[data-checkout]');
    if (!btn) return;
    var off = needsFreight() && !freightDone();
    btn.classList.toggle('is-disabled', off);
    btn.setAttribute('aria-disabled', off ? 'true' : 'false');
    var hint = c.querySelector('[data-freight-hint]');
    if (hint) hint.hidden = !off;
    var sum = c.querySelector('[data-freight-sum]');
    if (sum) { sum.innerHTML = needsFreight() ? freightSumHtml() : ''; sum.hidden = !sum.innerHTML; }
  }
  function freightChange(t) {
    var box = t.closest('[data-freight]'), f = t.getAttribute('data-freight-field');
    if (f === 'recv') freight.recv = t.value;
    if (f === 'needs') freight.needs = [].slice.call(box.querySelectorAll('[data-freight-field="needs"]:checked')).map(function (x) { return x.value; });
    if (f === 'notes') freight.notes = t.value;
    box.classList.remove('is-missing');
    syncCheckout();
    clearTimeout(freightTimer);
    freightTimer = setTimeout(function () { saveFreight(false); }, f === 'notes' ? 600 : 0);
  }

  function rowHtml(g, idx, cur) {
    var qty, per, compare = 0, nudge = '';
    if (g.type === 'cases') {
      qty = g.cases; per = g.cost / g.cases; compare = Math.max(g.orig, g.base * g.cases);
      var tc = countFor(g);
      var next = tiers(g).find(function (t) { return tc < t.cases; });
      if (next && next.pallet) {
        // Past the last case tier: offer to swap these cases for a full pallet
        var np = next.cases - tc;
        nudge = '<div class="tbc__nudge"><span>' + tr('You are <b>' + cs(np) + '</b> away from a full pallet and <b>' + next.pct + '% off</b>', 'Te faltan <b>' + cs(np) + '</b> para un palé completo y <b>' + next.pct + '% de descuento</b>') + '</span><button type="button" class="tbc__upgrade" data-pallet="' + idx + '">' + tr('Upgrade', 'Mejorar') + '</button></div>';
      } else if (next) {
        var n = next.cases - tc;
        next = { cases: g.cases + n, pct: next.pct };
        nudge = '<div class="tbc__nudge"><span>' + tr('You are <b>' + cs(n) + '</b> away from <b>' + next.pct + '% off</b>', 'Te faltan <b>' + cs(n) + '</b> para obtener <b>' + next.pct + '% de descuento</b>') + '</span><button type="button" class="tbc__upgrade" data-upgrade="' + idx + '" data-to="' + next.cases + '">' + tr('Upgrade', 'Mejorar') + '</button></div>';
      }
    } else if (g.type === 'pallet') {
      qty = g.qty; per = g.cost / (g.qty * g.palletCases); compare = g.base ? g.base * g.palletCases * g.qty : 0;
    } else { qty = g.qty; per = g.cost / g.qty; }
    var unit = g.type === 'cases' ? 'case' : g.type === 'pallet' ? 'pallet' : 'each';
    var perLabel = g.type === 'single' ? money(per, cur) + tr(' each', ' c/u') : money(per, cur) + tr('/case', '/caja');
    var bags = g.type === 'cases' ? qty * perCaseBags(g.title) : g.type === 'pallet' ? qty * g.palletCases * perCaseBags(g.title) : 0;
    return '<div class="tbc__item">' +
      '<a class="tbc__img" href="' + esc(g.url) + '">' + (g.img ? '<img src="' + esc(g.img) + '" alt="" loading="lazy">' : '<span>&nbsp;</span>') + '</a>' +
      '<div class="tbc__info">' +
        '<a class="tbc__title" href="' + esc(g.url) + '">' + esc(g.title) + (g.type === 'pallet' ? ' <em>' + tr('Pallet', 'Palé') + ' (' + cs(g.palletCases) + ')</em>' : '') + '</a>' +
        (g.sku ? '<div class="tbc__sku">SKU: ' + esc(g.sku) + '</div>' : '') +
        '<div class="tbc__price"><b>' + money(g.cost, cur) + '</b>' + (compare > g.cost + 1 ? ' <s>' + money(compare, cur) + '</s>' : '') + '</div>' +
        (g.disc ? Object.keys(g.disc).map(function (t) { return '<div class="tbc__disc">' + ICON.tag + esc(t) + ' (\u2212' + money(g.disc[t], cur) + ')</div>'; }).join('') : '') +
        '<div class="tbc__qtyrow"><div class="tbc__stepper"><button type="button" data-step="-1" data-row="' + idx + '" aria-label="' + tr('Fewer', 'Menos') + '">−</button><input type="number" min="0" value="' + qty + '" data-qty="' + idx + '" aria-label="' + tr('Quantity', 'Cantidad') + '"><button type="button" data-step="1" data-row="' + idx + '" aria-label="' + tr('More', 'Más') + '">+</button></div>' +
        '<span class="tbc__per">(' + perLabel + ')' + (bags ? ' · ' + bags.toLocaleString() + tr(' bags', ' bolsas') : '') + '</span></div>' +
      '</div>' +
      '<button type="button" class="tbc__remove" data-remove="' + idx + '" aria-label="' + tr('Remove ', 'Eliminar ') + esc(g.title) + '">' + ICON.trash + '</button>' +
      '<div class="tbc__below">' + leadHtml(g) + planSelect(g, idx) + nudge + '</div>' +
    '</div>';
  }

  var state = { d: null, g: [] };
  function render() {
    var c = container(); if (!c) return;
    var d = data(); state.d = d; state.g = groups(d);
    var view = c.querySelector('[data-tbc-view]'), cur = d.currency;
    var cases = state.g.reduce(function (s, g) { return s + (g.type === 'cases' ? g.cases : g.type === 'pallet' ? g.qty * g.palletCases : g.qty); }, 0);
    var head = '<div class="tbc__head"><h2>' + tr('Your Cart', 'Tu carrito') + ' <small>' + cs(cases) + '</small></h2><button type="button" class="tbc__close" data-tbc-close>' + tr('Continue Shopping', 'Seguir comprando') + '</button></div>';
    var trust = '<div class="tbc__trust"><span>' + ICON.ret + tr('30-Day Returns', 'Devoluciones en 30 días') + '</span><span>' + ICON.card + tr('Secure Payments', 'Pagos seguros') + '</span><span>' + ICON.truck + tr('Free Shipping', 'Envío gratis') + '</span></div>';
    if (!d.items.length) {
      view.innerHTML = head + '<div class="tbc__empty"><p>' + tr('Your cart is empty.', 'Tu carrito está vacío.') + '</p><a class="tbc__checkout" href="' + root + 'collections/all">' + tr('Shop trash bags', 'Comprar bolsas de basura') + '</a></div>' + trust;
      syncCount(0); return;
    }
    // The tier bar follows the product with the most cases (a full pallet shows as completed)
    var lead = state.g.filter(function (g) { return g.type === 'cases' || (g.type === 'pallet' && g.packs.length); })
      .sort(function (a, b) { return countFor(b) - countFor(a); })[0];
    var compareTotal = state.g.reduce(function (s, g) {
      if (g.type === 'cases') return s + Math.max(g.cost, g.orig, g.base * g.cases);
      if (g.type === 'pallet' && g.base) return s + Math.max(g.cost, g.base * g.palletCases * g.qty);
      return s + g.cost;
    }, 0);
    var freightOn = needsFreight();
    view.innerHTML =
      (lead ? progressHtml(lead, cur) : '') + head +
      '<div class="tbc__items">' + state.g.map(function (g, i) { return rowHtml(g, i, cur); }).join('') + (freightOn ? freightHtml() : '') + '</div>' +
      '<div class="tbc__foot">' +
        '<div class="tbc__sub"><span>Subtotal</span><span><b>' + money(d.total, cur) + '</b>' + (compareTotal > d.total + 1 ? ' <s>' + money(compareTotal, cur) + '</s>' : '') + '</span></div>' +
        (compareTotal > d.total + 1 ? '<div class="tbc__saved">' + tr('Total savings ', 'Ahorro total ') + money(compareTotal - d.total, cur) + '</div>' : '') +
        (d.b2b ? '<label class="tbc__po"><span>' + tr('PO number <small>(optional)</small>', 'Número de orden de compra <small>(opcional)</small>') + '</span><input type="text" maxlength="60" data-po value="' + esc(d.po) + '" placeholder="' + tr('For your purchase order records', 'Para sus registros de compra') + '"></label>' : '') +
        (freightOn ? '<div class="tbc__freight-sum" data-freight-sum hidden></div>' : '') +
        (freightOn ? '<p class="tbc__freight-hint" data-freight-hint>' + tr('Answer the freight delivery question above to check out.', 'Responde la pregunta de entrega por flete para pagar.') + '</p>' : '') +
        '<a class="tbc__checkout" href="' + root + 'checkout" data-checkout>' + ICON.lock + ' ' + tr('Checkout Securely', 'Pagar de forma segura') + '</a>' + trust +
      '</div>';
    syncCount(d.count);
    syncCheckout();
    // Cart no longer has a 50+ case item: drop any saved freight answers from the order
    if (!freightOn && freight.saved) saveFreight(true);
    if (!freightOn && hadFreightProps() && !busy) syncFreightProps(false).then(function () { refresh(false); });
    autoRepack();
  }

  function syncCount(n) {
    document.querySelectorAll('cart-count').forEach(function (el) {
      el.textContent = el.classList.contains('cart-count--blank') ? '(' + n + ')' : n;
      el.hidden = false;
    });
  }

  // ---- actions -----------------------------------------------------------
  function refresh(open) {
    var d = drawer(); if (!d) { window.location.href = root + 'cart'; return Promise.resolve(); }
    var id = d.dataset.sectionId;
    return nativeFetch(root + '?sections=' + encodeURIComponent(id)).then(function (r) { return r.json(); }).then(function (j) {
      var doc = new DOMParser().parseFromString(j[id], 'text/html');
      var fresh = doc.querySelector('[data-tbc-root]'), c = container();
      if (fresh && c) c.innerHTML = fresh.innerHTML;
      render();
      if (open && typeof d.show === 'function') d.show();
    });
  }
  function withBusy(p) {
    var d = drawer(); busy = true; d && d.classList.add('tbc-busy');
    return p.catch(function (e) { alert((e && (e.description || e.message)) || tr('Could not update the cart.', 'No se pudo actualizar el carrito.')); })
      .then(function () { return refresh(false); })
      .then(function () { busy = false; d && d.classList.remove('tbc-busy'); });
  }
  function applyPlan(variantIds, planId) {
    return nativeFetch(root + 'cart.js').then(function (r) { return r.json(); }).then(function (cart) {
      var chain = Promise.resolve();
      cart.items.filter(function (i) { return variantIds.indexOf(i.variant_id) >= 0; }).forEach(function (i) {
        var has = i.selling_plan_allocation ? String(i.selling_plan_allocation.selling_plan.id) : '';
        if (has === String(planId || '')) return;
        chain = chain.then(function () {
          return nativeFetch(root + 'cart.js').then(function (r) { return r.json(); }).then(function (c2) {
            var line = c2.items.find(function (x) { return x.variant_id === i.variant_id; });
            if (line) return post('cart/change.js', { id: line.key, quantity: line.quantity, selling_plan: planId ? +planId : null });
          });
        });
      });
      return chain;
    });
  }
  function setCases(g, n) {
    var ids = g.packs.filter(function (p) { return !p.pallet; }).map(function (p) { return p.v.id; });
    var updates = {};
    ids.forEach(function (id) { updates[id] = 0; });
    if (n > 0) {
      if (g.tiered && !g.plan && g.one && g.one.v.available) updates[g.one.v.id] = n;
      else {
        var plan = bestPlan(g.packs, n);
        if (!plan) return Promise.reject({ message: tr('That quantity is not available right now.', 'Esa cantidad no está disponible en este momento.') });
        Object.keys(plan.qty).forEach(function (id) { updates[id] = plan.qty[id]; });
      }
    }
    return post('cart/update.js', { updates: updates }).then(function () { return g.plan && n > 0 ? applyPlan(ids, g.plan) : null; });
  }
  // Swap a product's case packs for one full pallet (Upgrade past the last case tier)
  function toPallet(g) {
    var pal = g.packs.find(function (p) { return p.pallet && p.v.available; });
    if (!pal) return Promise.reject({ message: tr('That quantity is not available right now.', 'Esa cantidad no está disponible en este momento.') });
    var updates = {};
    g.packs.forEach(function (p) { if (!p.pallet) updates[p.v.id] = 0; });
    return post('cart/update.js', { updates: updates })
      .then(function () { return post('cart/add.js', { items: [{ id: pal.v.id, quantity: 1 }] }); })
      .then(function () { return g.plan ? applyPlan([pal.v.id], g.plan) : null; });
  }
  function setQty(g, n) {
    if (g.type === 'cases') return setCases(g, n);
    return post('cart/change.js', { id: g.item.key, quantity: n });
  }
  function autoRepack() {
    if (busy) return;
    var todo = state.g.filter(function (g) {
      if (g.type !== 'cases') return false;
      if (g.tiered && !g.plan) return g.one && g.one.v.available && g.lines.some(function (l) { return l.vid !== g.one.v.id; });
      var p = bestPlan(g.packs, g.cases);
      return p && p.cost < g.cost - 1;
    });
    var sig = todo.map(function (g) { return g.pid + ':' + g.cases + ':' + (g.plan || ''); }).join('|');
    if (!todo.length || sig === lastRepack) return;
    lastRepack = sig;
    withBusy(todo.reduce(function (ch, g) { return ch.then(function () { return setCases(g, g.cases); }); }, Promise.resolve()));
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t.closest || !t.closest('[data-tbc-root]') || busy) return;
    var g, el;
    if ((el = t.closest('[data-checkout]'))) {
      var po = t.closest('[data-tbc-root]').querySelector('[data-po]');
      var poChanged = po && po.value.trim() !== (state.d.po || '');
      if (needsFreight() && !freightDone()) {
        e.preventDefault();
        var box = t.closest('[data-tbc-root]').querySelector('[data-freight]');
        if (box) { box.classList.add('is-missing'); box.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        return;
      }
      if (poChanged || needsFreight() || hadFreightProps()) {
        e.preventDefault();
        clearTimeout(freightTimer);
        var go = function () { window.location.href = el.href; };
        Promise.all([poChanged ? savePO(po.value.trim()) : null, needsFreight() ? saveFreight(false) : null])
          .then(function () { return needsFreight() || hadFreightProps() ? syncFreightProps(needsFreight()) : null; })
          .then(go, go);
      }
      return;
    }
    if ((el = t.closest('[data-freight-edit]'))) { var fb = t.closest('[data-tbc-root]').querySelector('[data-freight]'); if (fb) fb.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if ((el = t.closest('[data-tbc-close]'))) { var d = drawer(); d && typeof d.hide === 'function' && d.hide(); return; }
    if ((el = t.closest('[data-step]'))) { g = state.g[+el.dataset.row]; var q = g.type === 'cases' ? g.cases : g.qty; withBusy(setQty(g, Math.max(0, q + +el.dataset.step))); return; }
    if ((el = t.closest('[data-remove]'))) { withBusy(setQty(state.g[+el.dataset.remove], 0)); return; }
    if ((el = t.closest('[data-pallet]'))) { withBusy(toPallet(state.g[+el.dataset.pallet])); return; }
    if ((el = t.closest('[data-upgrade]'))) { withBusy(setCases(state.g[+el.dataset.upgrade], +el.dataset.to)); return; }
  });
  function savePO(v) { return post('cart/update.js', { attributes: { 'PO Number': v } }); }
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.matches && t.matches('[data-freight-field="notes"]')) freightChange(t);
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t.closest || !t.closest('[data-tbc-root]') || busy) return;
    if (t.matches('[data-po]')) { savePO(t.value.trim()); return; }
    if (t.matches('[data-freight-field]')) { freightChange(t); return; }
    if (t.matches('[data-qty]')) { var g = state.g[+t.dataset.qty]; withBusy(setQty(g, Math.max(0, parseInt(t.value, 10) || 0))); }
    if (t.matches('[data-plan]')) {
      var g2 = state.g[+t.dataset.plan];
      var ids = g2.type === 'cases' ? g2.lines.map(function (l) { return l.vid; }) : [g2.item.vid];
      withBusy(applyPlan(ids, t.value || null));
    }
  });

  // Re-draw whenever the theme swaps in fresh drawer HTML (e.g. after its own add-to-cart).
  var mo = new MutationObserver(function () {
    var c = container();
    if (c && !c.querySelector('[data-tbc-view]').childElementCount) render();
  });
  // Any cart change made elsewhere on the page (theme product forms, quick add, apps) -> redraw.
  var pending = null;
  function soon() { clearTimeout(pending); pending = setTimeout(function () { if (!busy) refresh(false); }, 150); }
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var p = nativeFetch(input, init);
    if (/\/cart\/(add|change|update|clear)/.test(url)) p.then(soon, soon);
    return p;
  };
  var wasOpen = false;
  var openWatch = new MutationObserver(function () {
    var d = drawer(), isOpen = !!(d && d.hasAttribute('open'));
    if (isOpen && !wasOpen && !busy) refresh(false);
    wasOpen = isOpen;
  });
  function boot() {
    var d = drawer(); if (!d) return;
    mo.observe(d, { childList: true, subtree: true });
    openWatch.observe(d, { attributes: true, attributeFilter: ['open'] });
    render();
    // Restore freight answers already saved on this cart
    nativeFetch(root + 'cart.js').then(function (r) { return r.json(); }).then(function (cart) {
      var a = cart.attributes || {};
      if (!a[FATTR.recv] && !a[FATTR.needs] && !a[FATTR.notes]) return;
      freight.recv = a[FATTR.recv] || '';
      freight.needs = a[FATTR.needs] ? a[FATTR.needs].split('; ') : [];
      freight.notes = a[FATTR.notes] || '';
      freight.saved = true;
      render();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.TBCart = { refresh: refresh, render: render, open: function () { return refresh(true); } };
})();
