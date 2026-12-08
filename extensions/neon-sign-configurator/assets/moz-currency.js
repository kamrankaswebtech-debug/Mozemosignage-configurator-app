// Mozemo Signage - customer (local) currency for every configurator.
//
// All configurator prices are calculated in the STORE currency (e.g. AUD) and the cart variant is
// created at that store-currency price, exactly as before. Shopify Markets then converts that price
// into the customer's local currency in the cart / checkout. This helper shows the configurator
// prices converted the same way, with the currency code next to them (e.g. "$1,529.37 NZD"), so the
// configurator price and the cart price match.
//
// How the conversion rate is found (most exact first):
//   1. Shopify's own conversions on this product: every "Configuration = Config-<price>" variant's
//      name holds its store-currency price, and Liquid `variant.price` is that same price already
//      converted by Shopify into the customer's currency. Any rate that reproduces all of them is
//      the rate Shopify uses (window.Shopify.currency.rate is preferred when it fits them).
//   2. window.Shopify.currency.rate (set by Shopify on every storefront page).
//   3. No rate available: prices stay in the store currency, labelled with its code (never a
//      wrong converted number).
// Data comes from the moz-currency.liquid snippet: <script type="application/json" data-moz-currency>.
(function () {
    'use strict';
    if (window.MozCurrency) return;

    var state = null;

    function readJson() {
        var el = document.querySelector('script[data-moz-currency]');
        if (!el) return {};
        try { return JSON.parse(el.textContent || '{}') || {}; } catch (e) { return {}; }
    }

    // Decimal places of a currency (JPY 0, AUD 2, ...).
    function currencyPrecision(code) {
        try {
            var p = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
            return (p >= 0 && p <= 4) ? p : 2;
        } catch (e) {
            return 2;
        }
    }

    // Reads the store's money format from a sample rendered by Liquid ({{ 123456789 | money_with_currency }}),
    // e.g. "$1,234,567.89 NZD", "1.234.567,89 € EUR", "¥1,234,568 JPY". Returns the parts around the number.
    function parseFormat(sample, code) {
        var text = String(sample || '').replace(/\s+/g, ' ').trim();
        var m = text.match(/\d[\d.,'’\s  ]*\d/);
        var fmt = { prefix: '$', suffix: '', decimals: 2, dec: '.', thou: ',' };
        if (m) {
            var chunk = m[0];
            var digits = chunk.replace(/\D/g, '');
            if (digits === '123456789') {
                fmt.decimals = 2;
                fmt.dec = chunk.charAt(chunk.length - 3);
            } else if (digits === '1234568' || digits === '1234567') {
                fmt.decimals = 0;
                fmt.dec = '.';
            } else {
                m = null;
            }
            if (m) {
                var afterOne = chunk.charAt(1);
                fmt.thou = /\d/.test(afterOne) ? '' : afterOne;
                fmt.prefix = text.slice(0, m.index);
                fmt.suffix = text.slice(m.index + chunk.length);
            }
        }
        // Always show the currency code next to the price (client request).
        if (code && (fmt.prefix + fmt.suffix).toUpperCase().indexOf(code) === -1) {
            fmt.suffix = fmt.suffix.replace(/\s+$/, '') + ' ' + code;
        }
        return fmt;
    }

    function formatNumber(value, fmt) {
        var fixed = Math.abs(value).toFixed(fmt.decimals);
        var parts = fixed.split('.');
        var whole = parts[0];
        if (fmt.thou) whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, fmt.thou);
        return (value < 0 ? '-' : '') + whole + (fmt.decimals > 0 ? fmt.dec + parts[1] : '');
    }

    // [["858.10", 583700], ...] (store price text, customer-currency price x100) -> [{ store, local }].
    function parsePairs(pairs) {
        return (pairs || []).map(function (p) {
            return { store: parseFloat(p && p[0]), local: Number(p && p[1]) / 100 }; // Liquid / .js prices are x100.
        }).filter(function (p) { return p.store > 0 && p.local > 0; });
    }

    // Shopify's rate (with / without the conversion fee), then the same with a whole-percent
    // Markets catalog price adjustment (-50% ... +100%).
    function rateCandidates(shopRate) {
        var candidates = [];
        if (shopRate > 0) {
            [1, 1.02, 1.015].forEach(function (fee) { candidates.push(shopRate * fee); });
            for (var k = -50; k <= 100; k++) {
                if (k === 0) continue;
                [1, 1.02, 1.015].forEach(function (fee) { candidates.push(shopRate * fee * (1 + k / 100)); });
            }
        }
        return candidates;
    }

    // Finds the rate (and the Markets price-rounding rule, if any) Shopify uses for this customer
    // currency, from Shopify's own converted prices of this product's "Config-<price>" variants.
    // The rate comes from those prices, so it already includes the currency conversion fee and any
    // Markets price adjustment. window.Shopify.currency.rate (with or without the conversion fee)
    // is used when it reproduces them. rateOverride: a fresher Shopify rate to use instead.
    function findRate(pairs, precision, code, quiet, rateOverride) {
        var list = parsePairs(pairs);
        var shop = window.Shopify && window.Shopify.currency;
        var shopRate = Number(rateOverride) > 0 ? Number(rateOverride)
            : (shop && String(shop.active || '').toUpperCase() === code ? Number(shop.rate) : NaN);
        if (!list.length) {
            // No known Shopify price on this page yet: Shopify's rate alone (no rounding known).
            return shopRate > 0 ? { rate: shopRate, exact: true } : { rate: 0, exact: false };
        }
        var candidates = rateCandidates(shopRate);
        // null = plain conversion (no price rounding), then each "round up to the nearest" rule.
        var rules = [null].concat(ROUNDING_RULES);
        // Pass 1: Shopify's own rate with some rule reproduces every known price (most reliable).
        // Pass 2: a rate from the known prices alone (when Shopify's rate doesn't fit, e.g. a
        // Markets price adjustment is on).
        for (var pass = 1; pass <= 2; pass++) {
            for (var i = 0; i < rules.length; i++) {
                var found = rateForRule(list, rules[i], precision, pass === 1 ? candidates : null);
                if (found) return found;
            }
        }
        if (!quiet) console.warn('MozCurrency: configurator prices for ' + code + ' may differ slightly from the cart (Shopify Markets price rounding together with a price adjustment). Turn price rounding off for this market for an exact match.');
        return shopRate > 0 ? { rate: shopRate, exact: false } : { rate: 0, exact: false };
    }

    // Converts like Shopify: to the currency's decimals, then the rounding rule (if any).
    function convertWith(amount, rate, rule, precision) {
        if (rule) return applyRule(amount * rate, rule, precision);
        var f = Math.pow(10, precision);
        return Math.round(amount * rate * f + 1e-9) / f;
    }

    // The range of rates that turns every known store price into exactly Shopify's price with
    // this rule. Returns { rate, exact, rule } or null when the rule can't explain the prices.
    function rateForRule(list, rule, precision, candidates) {
        var unit = Math.pow(10, -precision);
        var lo = 0;
        var hi = Infinity;
        for (var i = 0; i < list.length; i++) {
            var p = list[i];
            if (rule) {
                // Shopify's price must be a value this rule can produce (e.g. x.99 for ".99").
                if (Math.abs(applyRule(p.local, rule, precision) - p.local) >= unit / 2) return null;
                lo = Math.max(lo, (p.local - rule.step + unit / 2) / p.store);
                hi = Math.min(hi, (p.local + unit / 2) / p.store);
            } else {
                lo = Math.max(lo, (p.local - unit / 2) / p.store);
                hi = Math.min(hi, (p.local + unit / 2) / p.store);
            }
        }
        if (!(lo < hi)) return null;
        var fits = function (rate) {
            return list.every(function (p) { return Math.abs(convertWith(p.store, rate, rule, precision) - p.local) < unit / 2; });
        };
        if (candidates) {
            for (var c = 0; c < candidates.length; c++) {
                if (candidates[c] > 0 && fits(candidates[c])) return { rate: candidates[c], exact: true, rule: rule, proven: true };
            }
            return null;
        }
        var mid = (lo + hi) / 2;
        if (fits(mid)) return { rate: mid, exact: true, rule: rule, proven: true };
        return null;
    }

    // Rounds a converted price UP to the nearest step (+ ending), e.g. step 1 / ending 0.99 -> x.99.
    function applyRule(amount, rule, precision) {
        var f = Math.pow(10, precision);
        var x = Math.round(amount * f) / f;
        var r = Math.ceil((x - rule.end) / rule.step - 1e-9) * rule.step + rule.end;
        return Math.round(r * f) / f;
    }

    // Markets price rounding options ("Round up to the nearest ..."), larger steps first.
    var ROUNDING_RULES = [
        { step: 1000, end: 0 }, { step: 100, end: 0 }, { step: 50, end: 0 }, { step: 10, end: 0 },
        { step: 5, end: 0 }, { step: 1, end: 0.99 }, { step: 1, end: 0.95 }, { step: 1, end: 0.9 },
        { step: 1, end: 0 }, { step: 0.5, end: 0 }, { step: 0.25, end: 0 }, { step: 0.1, end: 0 },
        { step: 0.05, end: 0 }
    ];

    function init() {
        if (state) return state;
        var raw = readJson();
        var shopCode = String(raw.shop || '').trim().toUpperCase();
        var code = String(raw.cur || '').trim().toUpperCase() || shopCode;
        var precision = currencyPrecision(code || 'AUD');
        var fmt = parseFormat(raw.fmt, code);
        var rate = 1;
        var exact = true;
        var rule = null;
        var proven = false;
        var cartCode = code; // the currency of the cart / checkout (Liquid cart.currency)
        var convert = !!(code && shopCode && code !== shopCode);
        if (convert) {
            var found = findRate(raw.pairs, precision, code);
            rate = found.rate;
            exact = found.exact;
            rule = found.rule || null;
            proven = !!found.proven;
        }
        if (convert && !(rate > 0)) {
            // No way to convert: keep the store currency (labelled) rather than show a wrong number.
            code = shopCode;
            precision = currencyPrecision(shopCode);
            fmt = { prefix: '$', suffix: ' ' + shopCode, decimals: 2, dec: '.', thou: ',' };
            rate = 1;
            convert = false;
        }
        state = { shop: shopCode, code: code, cartCode: cartCode, rate: rate, rule: convert ? rule : null, convert: convert, exact: exact, proven: convert && proven, precision: precision, fmt: fmt };
        return state;
    }

    // Store-currency amount -> customer-currency amount (rounded like Shopify, to the currency's decimals).
    function convert(value) {
        var s = init();
        var store = Math.round((Number(value) || 0) * 100) / 100; // the variant price (2 decimals)
        if (!s.convert) return store;
        return convertWith(store, s.rate, s.rule, s.precision);
    }

    // Shopify's rate for the cart currency (window.Shopify.currency), when it belongs to that currency.
    function shopifyRate(code) {
        var c = window.Shopify && window.Shopify.currency;
        var r = c && String(c.active || '').toUpperCase() === code ? Number(c.rate) : NaN;
        return r > 0 ? r : 0;
    }

    // A store-currency price as cart.js / products/<handle>.js report it: in the cart currency,
    // in subunits (x100 for every currency, as Shopify does). Used by the Add to Cart checks.
    function cartCents(value) {
        var s = init();
        var store = Math.round((Number(value) || 0) * 100) / 100;
        if (s.convert) return Math.round(convertWith(store, s.rate, s.rule, s.precision) * 100);
        if (s.cartCode && s.shop && s.cartCode !== s.shop) {
            var r = shopifyRate(s.cartCode);
            if (r) return Math.round(store * r * 100);
        }
        return Math.round(store * 100);
    }

    // How far the cart price may be from cartCents(): 1 cent in the store currency; a small margin
    // when Shopify's own prices confirmed the conversion; otherwise a wide margin (the check only
    // has to tell a real price from the $0.00 / old price of a variant that isn't ready yet).
    function cartTolerance(cents) {
        var s = init();
        var c = Math.abs(Number(cents) || 0);
        if (!(s.cartCode && s.shop && s.cartCode !== s.shop)) return 1;
        if (s.convert && s.proven) return Math.max(1, Math.round(c * 0.05));
        return Math.max(1, Math.round(c * 0.5));
    }

    // Shopify updates its exchange rates a few times a day, so a page left open can hold an older
    // rate than the cart. These re-check the rate against Shopify's CURRENT prices of this product,
    // e.g. the "Config-<price>" variants of a fresh /products/<handle>.js:
    // pairs = [["858.10", 583700], ...] (store price text, customer-currency price x100).

    // true when the current rate still gives exactly these Shopify prices (nothing to refresh).
    function verify(pairs) {
        var s = init();
        if (!s.convert) return true;
        var list = parsePairs(pairs);
        var unit = Math.pow(10, -s.precision);
        return list.every(function (p) { return Math.abs(convertWith(p.store, s.rate, s.rule, s.precision) - p.local) < unit / 2; });
    }

    // Replaces the rate with one Shopify's current prices prove. freshRate (optional): Shopify's
    // current rate (window.Shopify.currency.rate of a freshly loaded page), for an exact match of
    // every price, not only of the given ones. Returns true when the shown prices change.
    function refresh(pairs, freshRate) {
        var s = init();
        if (!s.convert || !Array.isArray(pairs) || !pairs.length) return false;
        var list = parsePairs(pairs);
        if (!list.length) return false;
        var fresh = Number(freshRate) > 0 ? Number(freshRate) : 0;
        var ok = function (f) { return f && f.proven && f.rate > 0 ? f : null; };
        // The market's price rounding doesn't change with the exchange rate: when Shopify's prices on
        // the page proved it, keep that rule (current rate, then Shopify's fresh rate).
        var found = s.proven ? ok(rateForRule(list, s.rule, s.precision, [s.rate])) : null;
        if (!found && fresh && s.proven) found = ok(rateForRule(list, s.rule, s.precision, rateCandidates(fresh)));
        if (!found && fresh) found = ok(findRate(pairs, s.precision, s.code, true, fresh));
        // No fresh rate: a rate from the fresh prices alone (exact for those prices).
        if (!found && s.proven) found = ok(rateForRule(list, s.rule, s.precision, null));
        if (!found) found = ok(findRate(pairs, s.precision, s.code, true));
        if (!found) return false;
        var before = [convert(1000), convert(99.99), convert(12345.67)].join('|');
        s.rate = found.rate;
        s.rule = found.rule || null;
        s.exact = true;
        s.proven = true;
        var changed = before !== [convert(1000), convert(99.99), convert(12345.67)].join('|');
        if (changed) renderAll(document);
        return changed;
    }

    // Shopify's current rate for the cart currency, read from a freshly loaded copy of this page
    // (only needed after verify() found a rate change: one page request). Resolves 0 if unknown.
    function freshRate() {
        var s = init();
        if (!s.convert || !window.fetch) return Promise.resolve(0);
        return fetch(window.location.pathname + '?_mzc=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' })
            .then(function (r) { return r.ok ? r.text() : ''; })
            .then(function (html) {
                var m = /Shopify\.currency\s*=\s*(\{[^{}]*\})/.exec(html || '');
                var c = m ? JSON.parse(m[1]) : null;
                var rate = c && String(c.active || '').toUpperCase() === s.code ? Number(c.rate) : 0;
                return rate > 0 ? rate : 0;
            })
            .catch(function () { return 0; });
    }

    // An amount that is already in the customer currency, formatted like money().
    function format(localValue, plus) {
        var s = init();
        return (plus ? '+' : '') + s.fmt.prefix + formatNumber(Number(localValue) || 0, s.fmt) + s.fmt.suffix;
    }

    // Formatted customer-currency price, e.g. "$1,529.37 NZD" (plus = true: "+$20.00 NZD").
    function money(value, plus) {
        var s = init();
        var text = s.fmt.prefix + formatNumber(convert(value), s.fmt) + s.fmt.suffix;
        return (plus ? '+' : '') + text;
    }

    // Converts prices printed by Liquid: <span data-moz-money="20" data-moz-plus>+$20</span>.
    function renderAll(scope) {
        var rootEl = scope && scope.querySelectorAll ? scope : document;
        rootEl.querySelectorAll('[data-moz-money]').forEach(function (el) {
            var v = parseFloat(el.getAttribute('data-moz-money'));
            if (!Number.isFinite(v)) return;
            el.textContent = money(v, el.hasAttribute('data-moz-plus'));
        });
    }

    window.MozCurrency = {
        money: money,
        convert: convert,
        cartCents: cartCents,
        cartTolerance: cartTolerance,
        renderAll: renderAll,
        verify: verify,
        refresh: refresh,
        freshRate: freshRate,
        format: format,
        code: function () { return init().code; },
        info: function () { return init(); }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { renderAll(document); });
    } else {
        renderAll(document);
    }
})();
