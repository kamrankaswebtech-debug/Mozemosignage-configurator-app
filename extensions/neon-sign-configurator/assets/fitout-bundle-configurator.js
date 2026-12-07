// Mozemo Signage - Fitout Bundle Configurator (multi-sign commercial neon bundles).
//
// Data: app Admin > Bulk & Bundle Deals (Fitout pages) -> app-data metafield mozemo_fitout.config,
// printed by the block as <script data-mzfb-config>. When Liquid has no value yet, the same data
// comes from the app proxy (/apps/neon-pricing/fitout-config). Fonts / neon colours come from the
// Neon Signs Admin. Ready-made designs are products of the collections chosen in Admin.
//
// Order: ONE cart line on this product at the bundle total (store currency) through the existing
// pricing proxy (Configuration = Config-<price> variant), every sign's details as line-item
// properties. Quote requests go to /apps/neon-pricing/fitout-quote (saved in the app, draft order,
// e-mails). All prices are calculated in the store currency; MozCurrency only changes how they show.
(function () {
    'use strict';

    var PROXY = '/apps/neon-pricing';
    var FALLBACK_FONTS = [
        { v: 'Pacifico', n: 'Pacifico' }, { v: 'Dancing Script', n: 'Dancing Script' }, { v: 'Great Vibes', n: 'Great Vibes' },
        { v: 'Yellowtail', n: 'Yellowtail' }, { v: 'Sacramento', n: 'Sacramento' }
    ];
    var FALLBACK_COLOURS = [
        { h: '#ff2fa0', n: 'Pink' }, { h: '#ffd9a0', n: 'Warm White' }, { h: '#eef4ff', n: 'Cool White' }, { h: '#ff2a2a', n: 'Red' },
        { h: '#ff8a1f', n: 'Orange' }, { h: '#ffe14a', n: 'Yellow' }, { h: '#2bff6a', n: 'Green' }, { h: '#4fd8ff', n: 'Ice Blue' },
        { h: '#2f6bff', n: 'Blue' }, { h: '#a24bff', n: 'Purple' }
    ];
    var GENERIC_FAMILIES = /^(serif|sans-serif|cursive|fantasy|monospace|system-ui|inherit)$/i;

    // Business-type line icons (24x24, stroke = currentColor). Same set as app/utils/fitout-icons.ts.
    var FITOUT_ICONS = {
        coffee: { label: "Coffee / café", svg: '<path d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3c-.8 1 .8 2 0 3M12 3c-.8 1 .8 2 0 3"/><path d="M3 21h15"/>' },
        restaurant: { label: "Restaurant", svg: '<path d="M6 3v6a3 3 0 0 0 6 0V3"/><path d="M9 3v18"/><path d="M18 21V3c-2 1.4-3 4-3 7h3"/>' },
        bar: { label: "Bar / cocktails", svg: '<path d="M5 4h14l-7 8z"/><path d="M12 12v8"/><path d="M8 20h8"/><path d="M14.5 4 17 1.5"/>' },
        gym: { label: "Gym / fitness", svg: '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>' },
        retail: { label: "Retail / shopping", svg: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>' },
        store: { label: "Shopfront", svg: '<path d="M4 10v10h16V10"/><path d="M3 10 5 4h14l2 6"/><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M10 20v-5h4v5"/>' },
        salon: { label: "Salon / barber", svg: '<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.5 8.8 20 18M8.5 15.2 20 6"/>' },
        hotel: { label: "Hotel / bed", svg: '<path d="M3 5v15M3 16h18v4M21 16v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="12.5" r="1.8"/>' },
        office: { label: "Office / business", svg: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>' },
        creative: { label: "Creative / art", svg: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.3s-.5-.8-.5-1.3c0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="14.5" cy="7" r="1"/><circle cx="17" cy="11" r="1"/>' },
        music: { label: "Music / nightlife", svg: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>' },
        car: { label: "Automotive", svg: '<path d="M5 17H3.5a.5.5 0 0 1-.5-.5V13l2-5.5A2 2 0 0 1 6.9 6h10.2a2 2 0 0 1 1.9 1.5L21 13v3.5a.5.5 0 0 1-.5.5H19"/><path d="M3 13h18M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>' },
        carwash: { label: "Car wash / detailing", svg: '<path d="M11 3S6 8.5 6 12a5 5 0 0 0 10 0c0-3.5-5-9-5-9z"/><path d="M19 3v4M17 5h4"/><path d="M9 13a2 2 0 0 0 2 2"/>' },
        medical: { label: "Medical / clinic", svg: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>' },
        wellness: { label: "Wellness / spa", svg: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19 14 10"/>' },
        gaming: { label: "Gaming", svg: '<path d="M6 9h12a4 4 0 0 1 3.9 4.9l-.6 2.6a2.5 2.5 0 0 1-4.3 1.1L15 15.5H9l-2 2.1a2.5 2.5 0 0 1-4.3-1.1l-.6-2.6A4 4 0 0 1 6 9z"/><path d="M8 11v3M6.5 12.5h3"/><circle cx="15.5" cy="12" r=".8"/><circle cx="17.5" cy="13.8" r=".8"/>' },
        rings: { label: "Wedding / events", svg: '<circle cx="9" cy="15" r="5"/><circle cx="15" cy="15" r="5"/><path d="M9 10 7.5 8 9 6l1.5 2z"/>' },
        celebration: { label: "Party / celebration", svg: '<path d="M4 20 8.5 8.5l7 7z"/><path d="M14 4c0 1.5 1 2 2 2M20 10c-1.5 0-2 1-2 2M17 3l.5 1.5M21 7l-1.5.5M13 9l3-3"/>' },
        house: { label: "Real estate / home", svg: '<path d="M3 11 12 4l9 7"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>' },
        school: { label: "School / education", svg: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/><path d="M22 9v6"/>' },
        flower: { label: "Florist / gifts", svg: '<path d="M12 14c-3 0-5-2-5-6l2.5 1.5L12 6l2.5 3.5L17 8c0 4-2 6-5 6z"/><path d="M12 14v7"/><path d="M12 18.5c-2 0-3.8-1-4.8-2.8M12 17.5c1.8 0 3.3-.8 4.3-2.3"/>' },
        trophy: { label: "Sports / clubs", svg: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5.5H5V7a3 3 0 0 0 3 3M16 5.5h3V7a3 3 0 0 1-3 3"/><path d="M12 13v3.5M8.5 20h7l-.8-3.5H9.3z"/>' },
        building: { label: "Commercial building", svg: '<path d="M4 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M16 9h3a1 1 0 0 1 1 1v11"/><path d="M2 21h20"/><path d="M8 7h.5M11.5 7h.5M8 11h.5M11.5 11h.5M8 15h.5M11.5 15h.5"/>' },
        camera: { label: "Photo / studio", svg: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l1.5-3h5L16 7"/><circle cx="12" cy="13.5" r="3.5"/>' },
        bulb: { label: "Ideas / lighting", svg: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.4.3.5.8.5 1.3V16h6v-.8c0-.5.2-1 .6-1.3A6 6 0 0 0 12 3z"/>' },
        heart: { label: "Heart / beauty", svg: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>' },
        star: { label: "Star / feature", svg: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>' },
        sparkle: { label: "Sparkle / other", svg: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15v4M17 17h4"/>' },
        tag: { label: "Promotion / tag", svg: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>' },
        crown: { label: "Crown / premium", svg: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>' },
        bolt: { label: "Lightning / fast", svg: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>' },
        diamond: { label: "Diamond", svg: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20"/><path d="M9 3 7.5 9 12 21l4.5-12L15 3"/>' },
        shield: { label: "Quality / warranty", svg: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>' },
        headset: { label: "Support", svg: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/><path d="M19 20a3 3 0 0 1-3 2h-2.5"/>' },
        pen: { label: "Custom design / edit", svg: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/><path d="m14.5 5.5 3 3"/>' },
        layers: { label: "Materials / layers", svg: '<path d="M12 3 2 8l10 5 10-5z"/><path d="m2 12.5 10 5 10-5"/><path d="m2 17 10 5 10-5"/>' },
        tools: { label: "Tools / custom work", svg: '<path d="M14 7a4 4 0 0 1 5.4-3.7L17 5.7l1.3 1.3 2.4-2.4A4 4 0 0 1 15.3 10L7 18.3a1.8 1.8 0 0 1-2.5-2.5z"/>' },
        laptop: { label: "Office / laptop", svg: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>' },
        plus: { label: "More / plus", svg: '<path d="M12 5v14M5 12h14"/>' },
};
    var EMOJI_TO_ICON = {
        "☕": "coffee", "🍔": "restaurant", "🍸": "bar", "🏋️": "gym", "🏋": "gym", "🛍️": "retail", "🛍": "retail", "✂️": "salon", "✂": "salon",
        "🏨": "hotel", "💼": "office", "🎨": "creative", "🎧": "music", "🚗": "car", "🧽": "carwash", "🦷": "medical", "🎮": "gaming",
        "💍": "rings", "🏠": "house", "🎓": "school", "💐": "flower", "🏆": "trophy", "🏢": "building", "✨": "sparkle", "🏪": "store",
}
    var ICON_RULES = [
        [/car ?wash|detailing/, "carwash"], [/auto|cars?|dealer|mechanic|vehicle/, "car"], [/caf|coffee|bakery|bakeries/, "coffee"],
        [/restaurant|takeaway|food|pizza|burger|dining/, "restaurant"], [/salon|barber|nail|beauty|hair|lash/, "salon"], [/bars?|pub|brewer|cocktail|wine/, "bar"],
        [/gym|fitness|yoga|pilates/, "gym"], [/hotel|accommodation|motel|resort/, "hotel"], [/office|cowork|corporate/, "office"],
        [/gaming|esport|games?/, "gaming"], [/night|music|dj|live/, "music"], [/sport|club/, "trophy"], [/tattoo|creative|art|design/, "creative"],
        [/medical|clinic|dental|health/, "medical"], [/wellness|spa|massage/, "wellness"], [/wedding|event|venue|party/, "rings"], [/real estate|home|property/, "house"],
        [/school|education|universit|learning/, "school"], [/florist|flower|gift/, "flower"], [/building|commercial/, "building"],
        [/retail|boutique|fashion|clothing|shop|store/, "retail"],
    ];
    // Interface icons.
    var UI_ICONS = {
        upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
        check: '<path d="M20 6 9 17l-5-5"/>',
        checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
        mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
        gem: '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M9 4l3 16 3-16"/>',
        star: FITOUT_ICONS.star.svg
    };
    function svgIcon(inner, size, width) {
        return '<svg viewBox="0 0 24 24" width="' + (size || 20) + '" height="' + (size || 20) + '" fill="none" stroke="currentColor" stroke-width="' + (width || 1.7) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
    }
    function uiIcon(name, size, width) { return svgIcon(UI_ICONS[name] || '', size, width); }
    // Custom icon image (Admin "Custom icon image URL") or the chosen line icon.
    function bizIconHtml(b, size) {
        if (b && b.iconUrl && /^https:\/\//i.test(b.iconUrl)) return '<img src="' + esc(b.iconUrl) + '" alt="" width="' + size + '" height="' + size + '" loading="lazy">';
        return svgIcon(FITOUT_ICONS[bizIconKey(b)].svg, size);
    }
    function bizIconKey(b) {
        var v = String((b && b.icon) || '').trim();
        if (FITOUT_ICONS[v]) return v;
        if (EMOJI_TO_ICON[v]) return EMOJI_TO_ICON[v];
        var n = String((b && b.name) || '').toLowerCase();
        var hit = ICON_RULES.find(function (r) { return r[0].test(n); });
        return hit ? hit[1] : 'store';
    }

    // ---- Small helpers -----------------------------------------------------------------------
    function routesRoot() { return (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/'; }
    function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
    function money(v, plus) {
        if (window.MozCurrency) return window.MozCurrency.money(v, plus);
        return (plus ? '+' : '') + '$' + (Number(v) || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function readJson(root, sel) {
        var el = root.querySelector(sel);
        if (!el) return null;
        try { return JSON.parse(el.textContent || 'null'); } catch (e) { return null; }
    }
    function showOn(so) {
        var list = String(so || '').toLowerCase().split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        return !list.length || list.indexOf('neon') > -1 || list.indexOf('bundle') > -1 || list.indexOf('fitout') > -1;
    }
    function familyOf(v) { return String(v || '').split(',')[0].replace(/["']/g, '').trim(); }
    function cssFamily(v) {
        var f = familyOf(v);
        return f ? '"' + f.replace(/"/g, '') + '", cursive' : 'cursive';
    }
    var loadedFamilies = {};
    function loadGoogleFont(v) {
        var fam = familyOf(v);
        if (!fam || /^moz-font-/.test(fam) || GENERIC_FAMILIES.test(fam) || loadedFamilies[fam]) return;
        loadedFamilies[fam] = true;
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(fam).replace(/%20/g, '+') + '&display=swap';
        document.head.appendChild(link);
    }
    function imgUrl(src, width) {
        if (!src) return '';
        try {
            var u = new URL(src, window.location.href);
            u.searchParams.set('width', String(width));
            return u.toString();
        } catch (e) {
            return src;
        }
    }
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

    async function loadConfig(root) {
        var cfg = readJson(root, '[data-mzfb-config]');
        if (typeof cfg === 'string') { try { cfg = JSON.parse(cfg); } catch (e) { cfg = null; } }
        if (cfg && Array.isArray(cfg.tiers)) return cfg;
        for (var attempt = 0; attempt < 2; attempt++) {
            try {
                var res = await fetch(PROXY + '/fitout-config', { headers: { Accept: 'application/json' } });
                if (res.ok) {
                    var data = await res.json();
                    if (data && data.config && Array.isArray(data.config.tiers)) return data.config;
                }
            } catch (e) { /* retry */ }
            await sleep(1200);
        }
        return null;
    }

    // Cart prices (cart.js / products/<handle>.js) are in the customer's currency (Shopify Markets),
    // the configured price is in the store currency: convert before comparing (moz-currency.js).
    function cartCents(storePrice) {
        var v = Number(storePrice) || 0;
        if (window.MozCurrency && window.MozCurrency.cartCents) return window.MozCurrency.cartCents(v);
        var c = window.Shopify && window.Shopify.currency;
        var r = c && Number(c.rate) > 0 ? Number(c.rate) : 1;
        return Math.round(v * r * 100);
    }
    function cartTolerance(cents) {
        if (window.MozCurrency && window.MozCurrency.cartTolerance) return window.MozCurrency.cartTolerance(cents);
        var c = window.Shopify && window.Shopify.currency;
        var converted = c && Number(c.rate) > 0 && Math.abs(Number(c.rate) - 1) > 1e-9;
        return converted ? Math.max(1, Math.round(Math.abs(cents) * 0.5)) : 1;
    }
    function lineCents(item) { return item ? Number(item.final_price != null ? item.final_price : item.price) || 0 : 0; }

    // ---- Reliable add of a configured-price line (same proven flow as the other configurators) ----
    async function addItemToCartWithRetry(variantId, properties, sectionIds, maxRetries) {
        var lastError;
        for (var attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                var response = await fetch(routesRoot() + 'cart/add.js', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify({ items: [{ id: parseInt(variantId, 10), quantity: 1, properties: properties }], sections: sectionIds.join(',') })
                });
                if (response.ok) return await response.json();
                lastError = new Error('Add to cart failed with status ' + response.status);
            } catch (err) {
                lastError = err;
            }
            if (attempt < maxRetries) await sleep(900 + attempt * 500);
        }
        throw lastError;
    }
    async function waitForVariantReady(variantId, expectedPrice) {
        var handle = (window.location.pathname.match(/\/products\/([^/?#]+)/) || [])[1];
        var want = cartCents(expectedPrice);
        if (!handle || !want) return;
        for (var attempt = 0; attempt < 12; attempt++) {
            try {
                var res = await fetch(routesRoot() + 'products/' + handle + '.js?_=' + Date.now(), { cache: 'no-store' });
                if (res.ok) {
                    var product = await res.json();
                    var variant = (product.variants || []).find(function (v) { return String(v.id) === String(variantId); });
                    if (variant && Math.abs(Number(variant.price) - want) <= cartTolerance(want)) return;
                }
            } catch (err) { /* keep waiting */ }
            await sleep(800);
        }
    }
    function linePriceOk(item, want) { return !!item && lineCents(item) >= want - cartTolerance(want); }
    async function cartLines(variantId) {
        try {
            var cart = await (await fetch(routesRoot() + 'cart.js', { cache: 'no-store' })).json();
            return (cart.items || []).filter(function (item) { return String(item.variant_id) === String(variantId); });
        } catch (err) {
            return null;
        }
    }
    async function removeLines(lines) {
        for (var i = 0; i < lines.length; i++) {
            try {
                await fetch(routesRoot() + 'cart/change.js', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: lines[i].key, quantity: 0 }) });
            } catch (err) { /* ignore */ }
        }
    }
    async function freshSections(sectionIds) {
        if (!sectionIds.length) return undefined;
        try {
            return await (await fetch(routesRoot() + '?sections=' + encodeURIComponent(sectionIds.join(',')) + '&_=' + Date.now(), { cache: 'no-store' })).json();
        } catch (err) {
            return undefined;
        }
    }
    function sectionsShowPrice(sections, cents) {
        if (!sections || typeof sections !== 'object') return false;
        var html = Object.keys(sections).map(function (k) { return String(sections[k] || ''); }).join(' ');
        if (!html) return false;
        var text = html.replace(/<[^>]*>/g, ' ');
        var whole = String(Math.floor(cents / 100));
        var dec = String(cents % 100).padStart(2, '0');
        var groups = [];
        for (var i = whole.length; i > 0; i -= 3) groups.unshift(whole.slice(Math.max(0, i - 3), i));
        var intPart = groups.join("[.,'\\s\\u00a0\\u202f]?");
        var decPart = dec === '00' ? '(?:[.,]00)?' : '[.,]' + dec;
        return new RegExp('(^|[^\\d])' + intPart + decPart + '(?![\\d])').test(text);
    }
    async function settleSections(sectionIds, addResult, cents) {
        if (!addResult || !sectionIds.length || !cents || sectionsShowPrice(addResult.sections, cents)) return addResult;
        for (var i = 0; i < 6; i++) {
            await sleep(1000);
            var fresh = await freshSections(sectionIds);
            if (sectionsShowPrice(fresh, cents)) { addResult.sections = fresh; break; }
        }
        return addResult;
    }
    async function addConfiguredLine(variantId, properties, sectionIds, isNewVariant, expectedPrice) {
        var want = cartCents(expectedPrice);
        if (isNewVariant) await waitForVariantReady(variantId, expectedPrice);
        for (var round = 0; round < 2; round++) {
            var addResult = await addItemToCartWithRetry(variantId, properties, sectionIds, isNewVariant ? 3 : 1);
            if (!want) return addResult;
            var added = Array.isArray(addResult && addResult.items)
                ? addResult.items.find(function (item) { return String(item.variant_id) === String(variantId); })
                : null;
            if (linePriceOk(added, want)) return await settleSections(sectionIds, addResult, lineCents(added));
            for (var check = 0; check < 6; check++) {
                await sleep(1000);
                var lines = await cartLines(variantId);
                if (lines && lines.length && lines.every(function (l) { return linePriceOk(l, want); })) {
                    addResult.sections = await freshSections(sectionIds);
                    return addResult;
                }
            }
            var wrong = await cartLines(variantId);
            if (wrong && wrong.length) await removeLines(wrong.filter(function (l) { return !linePriceOk(l, want); }));
            await waitForVariantReady(variantId, expectedPrice);
        }
        throw new Error('Configured price was not applied in the cart');
    }
    async function syncCartLinePrice(variantId, expectedPrice, sectionIds, addResult) {
        var want = cartCents(expectedPrice);
        if (!want) return;
        var added = addResult && Array.isArray(addResult.items)
            ? addResult.items.find(function (item) { return String(item.variant_id) === String(variantId); })
            : null;
        if (linePriceOk(added, want) && sectionsShowPrice(addResult && addResult.sections, lineCents(added))) return;
        for (var attempt = 0; attempt < 20; attempt++) {
            await sleep(attempt === 0 ? 700 : 1000);
            var cart;
            try { cart = await (await fetch(routesRoot() + 'cart.js', { cache: 'no-store' })).json(); } catch (err) { continue; }
            var lines = (cart.items || []).filter(function (item) { return String(item.variant_id) === String(variantId); });
            if (!lines.length || !lines.every(function (l) { return linePriceOk(l, want); })) continue;
            var sections;
            if (sectionIds.length) {
                sections = await freshSections(sectionIds);
                if (!sectionsShowPrice(sections, lineCents(lines[0])) && attempt < 19) continue;
            }
            try {
                var themeEvents = await import('@theme/events');
                var UpdateEvent = themeEvents.CartUpdateEvent || themeEvents.CartAddEvent;
                document.dispatchEvent(new UpdateEvent({}, 'fitout-bundle-configurator', { source: 'fitout-bundle-configurator', itemCount: cart.item_count, sections: sections }));
            } catch (e) { /* theme without these events */ }
            document.dispatchEvent(new CustomEvent('cart:refresh'));
            return;
        }
    }
    function cartSectionIds() {
        var ids = [];
        document.querySelectorAll('cart-items-component').forEach(function (el) {
            if (el.dataset && el.dataset.sectionId) ids.push(el.dataset.sectionId);
        });
        return ids;
    }

    // ---- Shared data (builder + landing) ---------------------------------------------------
    function normalizeData(rawCfg) {
        var S = rawCfg.settings || {};
        var sizes = (rawCfg.sizes || []).filter(function (s) { return s && s.cm > 0 && s.price > 0; });
        var sizeMap = {};
        sizes.forEach(function (s) { sizeMap[s.cm] = s; });
        var listPrice = function (cm) { return sizeMap[cm] ? Number(sizeMap[cm].price) || 0 : 0; };
        var sizeName = function (cm) { return sizeMap[cm] && sizeMap[cm].label ? sizeMap[cm].label : ''; };
        var tiers = (rawCfg.tiers || []).filter(function (t) { return t && t.enabled !== false; }).map(function (t) {
            var slots = (t.slots || []).map(function (s) {
                var allowed = (s.sizes || []).filter(function (cm) { return listPrice(cm) > 0; });
                return { role: s.role, sizes: allowed, def: allowed.indexOf(s.def) > -1 ? s.def : allowed[0], hero: !!s.hero };
            }).filter(function (s) { return s.sizes.length; });
            return Object.assign({}, t, { slots: slots, discount: Number(t.discount) || 0 });
        }).filter(function (t) { return t.slots.length; });
        var businesses = (rawCfg.businesses || []).filter(function (b) { return b && b.enabled !== false; });
        return { S: S, sizes: sizes, sizeMap: sizeMap, listPrice: listPrice, sizeName: sizeName, tiers: tiers, businesses: businesses };
    }
    function tierTotals(t, listPrice) {
        var list = t.slots.reduce(function (sum, s) { return sum + listPrice(s.def); }, 0);
        var save = Math.round(list * t.discount) / 100;
        return { list: list, save: save, total: round2(list - save) };
    }
    // Effect level 0..4: the later (bigger) the tier, the stronger the glow and animation.
    function tierLevel(i, n) { return n <= 1 ? 3 : Math.round((i / (n - 1)) * 4); }
    // "100cm, 80cm (x2), 60cm" from the default size of each sign.
    function sizesSummary(t) {
        var order = [];
        var count = {};
        t.slots.forEach(function (s) { if (!count[s.def]) { count[s.def] = 0; order.push(s.def); } count[s.def]++; });
        return order.map(function (cm) { return cm + 'cm' + (count[cm] > 1 ? ' (x' + count[cm] + ')' : ''); }).join(', ');
    }
    var TIER_ICON_DEFAULT = { bronze: 'coffee', silver: 'gym', gold: 'crown', platinum: 'bolt', diamond: 'diamond' };
    function tierIconKey(t) { return FITOUT_ICONS[t.icon] ? t.icon : (TIER_ICON_DEFAULT[t.key] || 'star'); }
    var CHEVRONS = '<svg viewBox="0 0 36 14" width="36" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 2 5 5-5 5M14 2l5 5-5 5M26 2l5 5-5 5"/></svg>';
    // One tier card (builder: button, landing: link). opts: level, tag, href, selected, recommended, cta.
    function tierCardHtml(t, totals, opts) {
        var isLink = opts.tag === 'a';
        var feats = Array.isArray(t.features) ? t.features : [];
        return (isLink ? '<a href="' + esc(opts.href) + '"' : '<button type="button"') +
            ' class="mzfb-tier mzfb-tier--l' + opts.level + (opts.selected ? ' is-selected' : '') + (opts.recommended ? ' is-recommended' : '') + '" data-tier="' + esc(t.key) + '" style="--c:' + esc(t.colour || '#ff1f9d') + '">' +
            '<span class="mzfb-tier__fx" aria-hidden="true"></span>' +
            (t.badge ? '<span class="mzfb-tier__badge">' + svgIcon(FITOUT_ICONS.crown.svg, 13, 2) + esc(t.badge) + '</span>' : '') +
            (opts.recommended ? '<span class="mzfb-tier__rec">' + uiIcon('star', 11, 2.2) + 'Recommended for you</span>' : '') +
            '<span class="mzfb-tier__top"><span class="mzfb-tier__titles"><span class="mzfb-tier__name">' + esc(String(t.name).toUpperCase()) + '</span>' +
            (t.kind ? '<span class="mzfb-tier__kind">' + esc(t.kind) + '</span>' : '') + '</span>' +
            (t.discount > 0 ? '<span class="mzfb-tier__off">' + t.discount + '% OFF</span>' : '') + '</span>' +
            '<span class="mzfb-tier__mid"><span class="mzfb-tier__count">' + t.slots.length + ' <small>' + (t.slots.length === 1 ? 'sign' : 'signs') + '</small></span>' +
            '<span class="mzfb-tier__icon">' + svgIcon(FITOUT_ICONS[tierIconKey(t)].svg, 44, 1.5) + '</span></span>' +
            (feats.length
                ? '<span class="mzfb-tier__feats">' + feats.map(function (f) { return '<span class="mzfb-tier__feat">' + uiIcon('check', 13, 2.8) + '<span>' + esc(f) + '</span></span>'; }).join('') + '</span>'
                : (t.description ? '<span class="mzfb-tier__desc">' + esc(t.description) + '</span>' : '')) +
            '<span class="mzfb-tier__sizes"><b>Recommended sizes:</b> ' + esc(sizesSummary(t)) + '</span>' +
            '<span class="mzfb-tier__prices">' + (totals.save > 0 ? '<span class="mzfb-tier__was">WAS ' + money(totals.list) + '</span>' : '') +
            '<span class="mzfb-tier__from">From</span><span class="mzfb-tier__price">' + money(totals.total) + '</span></span>' +
            '<span class="mzfb-tier__pick">' + opts.cta + '</span>' +
            (isLink ? '</a>' : '</button>');
    }

    // ---- Configurator (builder) ---------------------------------------------------------------
    function init(root, rawCfg) {
        var S = rawCfg.settings || {};
        // The block's @font-face rules (Admin font files) must survive the markup being replaced.
        root.querySelectorAll('style').forEach(function (el) { document.head.appendChild(el); });
        var productId = root.getAttribute('data-product-id') || '';
        var storeKey = 'mzfb:' + productId;

        var D = normalizeData(rawCfg);
        var listPrice = D.listPrice;
        var sizeName = D.sizeName;
        var tiers = D.tiers;
        var businesses = D.businesses;
        var extrasAll = (rawCfg.extras || []).filter(function (x) { return x && x.enabled !== false; });
        var signExtras = extrasAll.filter(function (x) { return x.scope === 'sign'; });
        var orderExtras = extrasAll.filter(function (x) { return x.scope === 'order'; });
        var extraSizes = (S.extraSignSizes || []).filter(function (cm) { return listPrice(cm) > 0; });
        var extraEnabled = !!S.extraSignsEnabled && extraSizes.length > 0 && (S.extraSignsMax || 0) > 0;

        var fonts = (readJson(root, '[data-mzfb-fonts]') || []).filter(function (f) { return f && f.v && showOn(f.so); })
            .sort(function (a, b) { return (a.o || 0) - (b.o || 0); });
        if (!fonts.length) fonts = FALLBACK_FONTS.slice();
        fonts.forEach(function (f) { if (!f.file) loadGoogleFont(f.v); });
        var colours = (readJson(root, '[data-mzfb-colours]') || []).filter(function (c) { return c && c.h && showOn(c.so); })
            .sort(function (a, b) { return (a.o || 0) - (b.o || 0); });
        if (!colours.length) colours = FALLBACK_COLOURS.slice();

        var modes = [];
        if (S.allowReadyMade !== false) modes.push('design');
        if (S.allowText !== false) modes.push('text');
        if (S.allowUpload !== false) modes.push('logo');
        // A business type / library tab has ready-made designs: a collection and/or picked products.
        function hasDesigns(x) { return !!(x && (x.collection || x.handle || (Array.isArray(x.designs) && x.designs.length))); }
        var anyDesigns = (S.designLibraries || []).some(hasDesigns) || businesses.some(hasDesigns);
        if (!anyDesigns) modes = modes.filter(function (m) { return m !== 'design'; });
        if (!modes.length) modes = ['text'];

        // Step 1 = bundle tier AND business type on the same page, then design, then review.
        var showBizStep = S.showBusinessStep !== false && businesses.length > 0;
        var steps = ['select', 'signs', 'review'];
        var STEP_INFO = {
            select: [showBizStep ? 'Bundle & business' : 'Bundle', tiers.length ? tiers[0].name + ' to ' + tiers[tiers.length - 1].name : 'Choose a bundle'],
            signs: ['Design signs', 'Size, design, colour'],
            review: ['Review', 'Cart or quote']
        };
        var landingCfg = rawCfg.landing || {};

        var st = { step: steps[0], biz: null, tier: null, signs: [], active: 0, orderExtras: {}, designTab: 0, quoteOpen: false, busy: false, done: null, confirms: {} };
        orderExtras.forEach(function (x) { if (x.preselected) st.orderExtras[x.id] = true; });
        var uid = 0;

        if (!tiers.length) {
            root.innerHTML = '<div class="mzfb-card"><h2>Bundles coming soon</h2><p class="mzfb-sub">No bundle is available right now. Please contact us for a quote.</p></div>';
            return;
        }

        // ---- Layout -----------------------------------------------------------------------
        var heading = esc(S.heading || 'Build your Neon Fitout Bundle');
        var hl = heading.replace(/(Neon Fitout Bundle|Fitout Bundle)/, '<span>$1</span>');
        root.innerHTML =
            '<div class="mzfb-head"><div class="mzfb-eyebrow">Commercial &amp; business signage</div>' +
            '<h2 class="mzfb-title">' + hl + '</h2>' +
            (S.subheading ? '<p class="mzfb-intro">' + esc(S.subheading) + '</p>' : '') +
            '<button type="button" class="mzfb-restart mzfb-hidden" data-restart>Start over</button></div>' +
            '<nav class="mzfb-stepper" style="--mzfb-steps:' + steps.length + '" aria-label="Steps">' +
            steps.map(function (k, i) {
                return '<button type="button" class="mzfb-pill" data-pill="' + k + '"><span class="mzfb-pill__n">' + (i + 1) + '</span><span><span class="mzfb-pill__t">' + STEP_INFO[k][0] + '</span><span class="mzfb-pill__s">' + esc(STEP_INFO[k][1]) + '</span></span></button>';
            }).join('') +
            '</nav>' +
            '<div class="mzfb-layout"><div class="mzfb-main">' +
            // Step 1: tier + business
            '<section class="mzfb-card mzfb-select" data-step="select">' +
            '<h2 class="mzfb-sec"><span class="mzfb-chev">' + CHEVRONS + '</span><span>' + esc(landingCfg.tiersTitle || 'Choose your neon fitout bundle') + '</span><span class="mzfb-chev is-rev">' + CHEVRONS + '</span></h2>' +
            '<p class="mzfb-sub mzfb-center">More signs, bigger sizes, bigger discount. Every sign is fully customisable in the next step.</p>' +
            '<div class="mzfb-tiers" data-tiers></div>' +
            '<details class="mzfb-compare"><summary>Compare bundles</summary><div class="mzfb-compare__wrap"><table class="mzfb-table"><thead><tr><th>Bundle</th><th>Signs</th><th>Discount</th><th class="num">List price</th><th class="num">You save</th><th class="num">Package from</th></tr></thead><tbody data-compare></tbody></table></div></details>' +
            (showBizStep
                ? '<div class="mzfb-biz-block" data-biz-block><h3 class="mzfb-sec2">What type of business is it for? <small>(optional)</small></h3>' +
                  '<p class="mzfb-sub">We\'ll suggest sign placements, wording ideas and ready-made designs for your premises.</p>' +
                  '<div class="mzfb-biz-grid" data-biz-grid></div><div class="mzfb-biz-info mzfb-hidden" data-biz-info></div></div>'
                : '') +
            '<div class="mzfb-actions mzfb-actions--select"><span class="mzfb-select-note" data-select-note></span>' +
            '<button type="button" class="mzfb-btn mzfb-btn--primary" data-go="signs" data-to-signs disabled>Design my signs →</button></div></section>' +
            // Signs
            '<section class="mzfb-card" data-step="signs"><h2 data-signs-title>Design your signs</h2>' +
            '<p class="mzfb-sub">Choose each sign\'s size within your bundle allowance, then pick a ready-made design, add your wording or upload your logo.</p>' +
            '<div class="mzfb-tabs" data-tabs></div><div class="mzfb-editor" data-editor></div>' +
            '<div class="mzfb-actions"><button type="button" class="mzfb-btn mzfb-btn--ghost" data-go="select">← Change bundle</button>' +
            '<button type="button" class="mzfb-btn mzfb-btn--primary" data-go="review">Review my bundle →</button></div></section>' +
            // Review
            '<section class="mzfb-card" data-step="review"><div data-review></div></section>' +
            '</div>' +
            '<aside class="mzfb-card mzfb-summary" data-summary></aside></div>' +
            '<div class="mzfb-mbar" data-mbar><div><div class="mzfb-mbar__t" data-mbar-t></div><div class="mzfb-mbar__p" data-mbar-p></div></div>' +
            '<button type="button" class="mzfb-btn mzfb-btn--primary mzfb-btn--small" data-mbar-next>Continue →</button></div>';

        var q = function (sel) { return root.querySelector(sel); };
        var qa = function (sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); };

        // ---- Data helpers -----------------------------------------------------------------
        function tierObj(key) { return tiers.find(function (t) { return t.key === (key || st.tier); }) || null; }
        function bizObj() { return businesses.find(function (b) { return b.key === st.biz; }) || null; }
        function is3d(s) { return !!(s && s.hero && s.heroType === '3d' && S.hero3dEnabled !== false); }
        function extraPct(t) {
            if (S.extraSignsDiscount === 'tier') return t.discount;
            if (S.extraSignsDiscount === 'custom') return Number(S.extraSignsPercent) || 0;
            return 0;
        }
        function placements() {
            var b = bizObj();
            var list = b && b.placements && b.placements.length ? b.placements : (S.genericPlacements || []);
            return list.concat(['Other (tell us)']);
        }
        function ideas() {
            var b = bizObj();
            return b && b.ideas && b.ideas.length ? b.ideas : (S.genericIdeas || []);
        }
        function defaultTotals(t) { return tierTotals(t, listPrice); }
        function fontName(v) { var f = fonts.find(function (x) { return x.v === v; }); return f ? f.n : familyOf(v); }
        function colourOf(s) { return s.colour >= 0 && colours[s.colour] ? colours[s.colour] : null; }
        function extraLabel(x) {
            if (x.type === 'quote') return 'Quote';
            if (x.type === 'free' || !(x.price > 0)) return 'Included';
            return money(x.price, true);
        }

        // Ready-made design first when this business has its own designs, else custom wording.
        function defaultMode() {
            var b = bizObj();
            if (modes.indexOf('design') > -1 && b && hasDesigns(b)) return 'design';
            return modes.indexOf('text') > -1 ? 'text' : modes[0];
        }
        function newSign(slot, isExtra, n) {
            var defColour = 0;
            return {
                uid: ++uid,
                role: isExtra ? 'Extra sign ' + n : slot.role,
                extra: !!isExtra,
                sizes: isExtra ? extraSizes.slice() : slot.sizes.slice(),
                def: isExtra ? extraSizes[0] : slot.def,
                size: isExtra ? extraSizes[0] : slot.def,
                hero: !isExtra && !!slot.hero,
                heroType: 'led',
                mode: defaultMode(),
                design: null,
                text: '',
                font: fonts[0].v,
                colour: defColour,
                placement: '',
                placementOther: '',
                extras: signExtras.reduce(function (o, x) { if (x.preselected) o[x.id] = true; return o; }, {}),
                notes: '',
                file: null
            };
        }

        // Changing the bundle keeps what the customer already designed for the signs that still exist.
        function selectTier(key, previous) {
            var t = tierObj(key);
            if (!t) return;
            var old = (previous || st.signs).filter(function (s) { return !s.extra; });
            var oldExtras = (previous || st.signs).filter(function (s) { return s.extra; });
            st.tier = t.key;
            st.signs = t.slots.map(function (slot, i) {
                var s = newSign(slot, false);
                var prev = old[i];
                if (prev) {
                    ['mode', 'design', 'text', 'font', 'colour', 'placement', 'placementOther', 'extras', 'notes', 'file', 'heroType'].forEach(function (k) { if (prev[k] !== undefined) s[k] = prev[k]; });
                    var picked = prev.def === undefined || prev.size !== prev.def;
                    if (picked && s.sizes.indexOf(prev.size) > -1) s.size = prev.size;
                    if (!s.hero) s.heroType = 'led';
                    if (modes.indexOf(s.mode) < 0) s.mode = modes[0];
                    if (fonts.every(function (f) { return f.v !== s.font; })) s.font = fonts[0].v;
                    if (s.colour >= colours.length) s.colour = 0;
                }
                return s;
            });
            if (extraEnabled) {
                oldExtras.slice(0, S.extraSignsMax).forEach(function (prev, i) {
                    var s = newSign(null, true, i + 1);
                    Object.keys(prev).forEach(function (k) { if (['uid', 'sizes', 'def', 'hero', 'extra', 'role'].indexOf(k) < 0) s[k] = prev[k]; });
                    if (s.sizes.indexOf(s.size) < 0) s.size = s.def;
                    st.signs.push(s);
                });
            }
            st.active = Math.min(st.active, st.signs.length - 1);
        }

        function isReady(s) {
            if (s.file && s.file.status === 'uploading') return false;
            if (is3d(s)) return !!(s.text.trim() || (s.file && s.file.status === 'done'));
            if (s.mode === 'design') return !!s.design;
            if (s.mode === 'logo') return !!(s.file && s.file.status === 'done');
            return !!s.text.trim();
        }

        // ---- Pricing (store currency) -----------------------------------------------------
        function calc() {
            var t = tierObj();
            var out = { rows: [], subtotal: 0, discount: 0, total: 0, quote3d: false, quoteExtras: [], pct: t ? t.discount : 0 };
            if (!t) return out;
            var groups = {};
            function add(amount, pct) {
                amount = Number(amount) || 0;
                if (amount <= 0) return;
                out.subtotal += amount;
                if (pct > 0) groups[pct] = (groups[pct] || 0) + amount;
            }
            st.signs.forEach(function (s, i) {
                var row = { s: s, i: i, list: 0, quote: false, extras: [] };
                if (is3d(s)) {
                    row.quote = true;
                    out.quote3d = true;
                } else {
                    var pct = s.extra ? extraPct(t) : t.discount;
                    var base = listPrice(s.size);
                    if (!s.extra && S.discountOnUpgrades === false) {
                        var covered = Math.min(base, listPrice(s.def));
                        add(covered, pct);
                        add(base - covered, 0);
                    } else {
                        add(base, pct);
                    }
                    row.list += base;
                    var c = colourOf(s);
                    if (S.colourSurcharge && c && Number(c.p) > 0) { add(Number(c.p), 0); row.list += Number(c.p); }
                    signExtras.forEach(function (x) {
                        if (!s.extras[x.id]) return;
                        row.extras.push(x);
                        if (x.type === 'price' && x.price > 0) { add(x.price, x.discountable ? pct : 0); row.list += Number(x.price); }
                        if (x.type === 'quote') out.quoteExtras.push(x.label + ' (sign ' + (i + 1) + ')');
                    });
                }
                out.rows.push(row);
            });
            orderExtras.forEach(function (x) {
                if (!st.orderExtras[x.id]) return;
                if (x.type === 'price' && x.price > 0) add(x.price, x.discountable ? t.discount : 0);
                if (x.type === 'quote') out.quoteExtras.push(x.label);
            });
            Object.keys(groups).forEach(function (p) { out.discount += Math.round(groups[p] * Number(p)) / 100; });
            out.subtotal = round2(out.subtotal);
            out.discount = round2(out.discount);
            out.total = round2(out.subtotal - out.discount);
            return out;
        }

        // How the bundle is submitted: 'cart' | 'quote' (whole bundle) | 'cart_quote3d' (cart + 3D quote).
        function submitMode(p) {
            if (p.quoteExtras.length || p.total <= 0) return 'quote';
            if (p.quote3d) return S.heroQuoteMode === 'cart_plus_quote' ? 'cart_quote3d' : 'quote';
            return 'cart';
        }

        // ---- Draft (keeps the customer's work after a refresh) ----------------------------
        var saveTimer = null;
        function saveDraft() {
            clearTimeout(saveTimer);
            saveTimer = setTimeout(function () {
                try {
                    if (!st.tier) { localStorage.removeItem(storeKey); return; }
                    var signs = st.signs.map(function (s) {
                        var c = Object.assign({}, s);
                        if (c.file) c.file = c.file.status === 'done' ? { name: c.file.name, url: c.file.url, status: 'done', image: c.file.image } : null;
                        return c;
                    });
                    localStorage.setItem(storeKey, JSON.stringify({ v: 1, at: Date.now(), biz: st.biz, tier: st.tier, signs: signs, orderExtras: st.orderExtras, step: st.step }));
                } catch (e) { /* storage unavailable */ }
            }, 300);
        }
        function restoreDraft() {
            try {
                var d = JSON.parse(localStorage.getItem(storeKey) || 'null');
                if (!d || d.v !== 1 || !tierObj(d.tier) || Date.now() - (d.at || 0) > 1000 * 60 * 60 * 24 * 14) return false;
                if (businesses.some(function (b) { return b.key === d.biz; })) st.biz = d.biz;
                selectTier(d.tier, Array.isArray(d.signs) ? d.signs : []);
                st.signs.forEach(function (s) { uid = Math.max(uid, s.uid || 0); });
                st.orderExtras = d.orderExtras && typeof d.orderExtras === 'object' ? d.orderExtras : st.orderExtras;
                st.step = steps.indexOf(d.step) > -1 ? d.step : (d.step === 'biz' || d.step === 'tier' ? 'select' : 'signs');
                return true;
            } catch (e) {
                return false;
            }
        }
        function clearDraft() { clearTimeout(saveTimer); try { localStorage.removeItem(storeKey); } catch (e) { /* ignore */ } }

        // ---- Navigation --------------------------------------------------------------------
        function go(step, noScroll) {
            if (step === 'biz' || step === 'tier') step = 'select'; // older links / drafts
            if (steps.indexOf(step) < 0) step = 'select';
            if ((step === 'signs' || step === 'review') && !st.tier) step = 'select';
            st.step = step;
            st.done = step === 'review' ? st.done : null;
            qa('[data-step]').forEach(function (el) { el.classList.toggle('mzfb-hidden', el.getAttribute('data-step') !== step); });
            var idx = steps.indexOf(step);
            qa('[data-pill]').forEach(function (el) {
                var k = el.getAttribute('data-pill');
                var i = steps.indexOf(k);
                el.classList.toggle('is-active', k === step);
                el.classList.toggle('is-done', i < idx);
                el.disabled = (k === 'signs' || k === 'review') && !st.tier;
            });
            var layout = q('.mzfb-layout');
            if (layout) layout.classList.toggle('is-wide', step === 'select');
            if (step === 'select') renderSelect();
            if (step === 'signs') renderSigns();
            if (step === 'review') renderReview();
            renderSummary();
            saveDraft();
            if (!noScroll) {
                var top = root.getBoundingClientRect().top;
                if (top < 0) window.scrollTo({ top: window.scrollY + top - 80, behavior: 'smooth' });
            }
        }

        // ---- Step: business ----------------------------------------------------------------
        function renderBiz() {
            var grid = q('[data-biz-grid]');
            if (!grid) return;
            grid.innerHTML = businesses.map(function (b) {
                return '<button type="button" class="mzfb-biz' + (st.biz === b.key ? ' is-selected' : '') + '" data-biz="' + esc(b.key) + '"><span class="mzfb-biz__ic">' + bizIconHtml(b, 24) + '</span><span class="mzfb-biz__nm">' + esc(b.name) + '</span></button>';
            }).join('');
            var info = q('[data-biz-info]');
            var b = bizObj();
            info.classList.toggle('mzfb-hidden', !b);
            if (!b) return;
            var rec = tierObj(b.tier);
            info.innerHTML =
                '<div class="mzfb-box"><h3>Recommended placements</h3><ul>' + (b.placements || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
                '<p class="mzfb-note">' + (b.typical ? 'Typical fitout: <b>' + esc(b.typical) + '</b>' : '') + (rec ? (b.typical ? ' · ' : '') + 'Recommended: <span class="mzfb-tag">' + esc(rec.name) + '</span>' : '') + '</p></div>' +
                '<div class="mzfb-box"><h3>Popular designs</h3><div class="mzfb-chips">' + (b.ideas || []).map(function (x) { return '<span class="mzfb-chip">' + esc(x) + '</span>'; }).join('') + '</div>' +
                '<p class="mzfb-note">' + (hasDesigns(b) && modes.indexOf('design') > -1 ? 'Ready-made ' + esc(b.name.toLowerCase()) + ' designs are available for every sign in step ' + (steps.indexOf('signs') + 1) + '.' : 'Use these ideas on any sign in step ' + (steps.indexOf('signs') + 1) + '.') + '</p></div>';
        }

        // ---- Step: tiers -------------------------------------------------------------------
        function renderTiers() {
            var b = bizObj();
            var rec = b && b.tier ? b.tier : null;
            q('[data-tiers]').innerHTML = tiers.map(function (t, i) {
                var sel = st.tier === t.key;
                return tierCardHtml(t, defaultTotals(t), {
                    level: tierLevel(i, tiers.length),
                    selected: sel,
                    recommended: rec === t.key,
                    cta: sel ? uiIcon('check', 14, 2.6) + ' Selected' : 'Choose ' + esc(t.name)
                });
            }).join('');
            q('[data-compare]').innerHTML = tiers.map(function (t) {
                var d = defaultTotals(t);
                return '<tr class="' + (st.tier === t.key ? 'is-selected' : '') + '"><td><b style="color:' + esc(t.colour) + '">' + esc(t.name) + '</b></td><td>' + t.slots.length + '</td><td>' + t.discount + '%</td><td class="num">' + money(d.list) + '</td><td class="num" style="color:var(--mzfb-good)">' + money(d.save) + '</td><td class="num"><b>' + money(d.total) + '</b></td></tr>';
            }).join('');
            q('[data-to-signs]').disabled = !st.tier;
        }

        // Step 1: tier cards, then the business boxes below them.
        function renderSelect() {
            renderTiers();
            renderBiz();
            var note = q('[data-select-note]');
            var t = tierObj();
            var b = bizObj();
            if (note) {
                note.innerHTML = t
                    ? '<b style="color:' + esc(t.colour) + '">' + esc(t.name) + '</b> · ' + t.slots.length + ' signs · ' + t.discount + '% off' + (b ? ' · ' + esc(b.name) : '')
                    : 'Choose a bundle to continue.';
            }
        }

        // ---- Step: signs -------------------------------------------------------------------
        function renderSigns() {
            var t = tierObj();
            if (!t) return;
            var extraCount = st.signs.filter(function (s) { return s.extra; }).length;
            q('[data-signs-title]').textContent = 'Design your ' + st.signs.length + ' ' + t.name + ' signs';
            q('[data-tabs]').innerHTML = st.signs.map(function (s, i) {
                return '<button type="button" class="mzfb-tab' + (i === st.active ? ' is-active' : '') + (isReady(s) ? ' is-ready' : '') + (s.hero ? ' is-hero' : '') + '" data-sign="' + i + '">' +
                    '<span class="mzfb-tab__a"><span class="mzfb-tab__dot"></span>Sign ' + (i + 1) + (s.hero ? ' · HERO' : '') + (s.extra ? ' · EXTRA' : '') + '</span>' +
                    '<span class="mzfb-tab__b">' + esc(s.role) + ' · ' + (is3d(s) ? '3D' : s.size + 'cm') + '</span></button>';
            }).join('') +
                (extraEnabled && extraCount < S.extraSignsMax ? '<button type="button" class="mzfb-tab mzfb-tab--add" data-add-extra>+ Add extra sign<span class="mzfb-tab__a">' + extraDiscountText(t) + '</span></button>' : '');
            renderEditor();
        }
        function extraDiscountText(t) {
            var pct = extraPct(t);
            return pct > 0 ? pct + '% off list price' : 'at list price';
        }

        function renderEditor() {
            var s = st.signs[st.active];
            if (!s) return;
            var threeD = is3d(s);
            var curModes = threeD ? modes.filter(function (m) { return m !== 'design'; }) : modes;
            if (!curModes.length) curModes = ['text'];
            if (curModes.indexOf(s.mode) < 0) s.mode = curModes[0];
            var c = colourOf(s);
            var html = '<div class="mzfb-preview-col"><div class="mzfb-preview" data-preview></div>' +
                '<p class="mzfb-note">Mock-up for a visual estimate only. Final artwork is sent to you for approval before manufacturing.</p></div><div data-form>';

            if (s.hero && S.hero3dEnabled !== false) {
                html += '<div class="mzfb-field"><span class="mzfb-lbl">Hero sign</span><div class="mzfb-hero-opts">' +
                    '<button type="button" class="mzfb-hero-opt' + (s.heroType !== '3d' ? ' is-on' : '') + '" data-hero="led"><b>' + esc(S.heroLedLabel || 'Oversized LED Neon') + '</b><span>' + esc(S.heroLedText || '') + '</span></button>' +
                    '<button type="button" class="mzfb-hero-opt' + (s.heroType === '3d' ? ' is-on' : '') + '" data-hero="3d"><b>' + esc(S.hero3dLabel || '3D Illuminated Storefront') + '</b><span>' + esc(S.hero3dText || '') + '</span></button>' +
                    '</div></div>';
            }
            if (!threeD) {
                html += '<div class="mzfb-field"><span class="mzfb-lbl">Sign size <small>(' + (s.extra ? 'extra sign, ' + extraDiscountText(tierObj()) : 'allowance ' + s.sizes[0] + ' to ' + s.sizes[s.sizes.length - 1] + ' cm') + ')</small></span><div class="mzfb-seg">' +
                    s.sizes.map(function (cm) {
                        var diff = listPrice(cm) - listPrice(s.sizes[0]);
                        return '<button type="button" data-size="' + cm + '" class="' + (cm === s.size ? 'is-on' : '') + '">' + cm + ' cm' + (sizeName(cm) ? ' · ' + esc(sizeName(cm)) : '') +
                            '<small>' + (diff > 0 ? money(diff, true) + ' list' : money(listPrice(cm)) + ' list') + '</small></button>';
                    }).join('') + '</div></div>';
            }
            if (curModes.length > 1) {
                var modeLabel = { design: 'Ready-made design', text: 'Custom wording', logo: 'Upload logo / artwork' };
                html += '<div class="mzfb-field"><span class="mzfb-lbl">Design</span><div class="mzfb-seg">' +
                    curModes.map(function (m) { return '<button type="button" data-mode="' + m + '" class="' + (s.mode === m ? 'is-on' : '') + '">' + modeLabel[m] + '</button>'; }).join('') +
                    '</div></div>';
            }
            if (s.mode === 'design' && !threeD) {
                html += '<div class="mzfb-field"><span class="mzfb-lbl">Choose a design' + (s.design ? ' <small>· selected: ' + esc(s.design.title) + '</small>' : '') + '</span><div data-designs></div></div>';
            }
            if (s.mode === 'text' || threeD) {
                var max = S.maxTextLength || 40;
                html += '<div class="mzfb-field"><label class="mzfb-lbl" for="mzfb-text-' + s.uid + '">' + (threeD ? 'Business name / lettering' : 'Wording') + ' <span class="mzfb-counter" data-counter>' + s.text.length + '/' + max + '</span></label>' +
                    '<input type="text" id="mzfb-text-' + s.uid + '" data-text maxlength="' + max + '" value="' + esc(s.text) + '" placeholder="e.g. ' + esc(ideas()[st.active % Math.max(1, ideas().length)] || 'Your Text') + '">' +
                    (ideas().length && !threeD ? '<div class="mzfb-chips" style="margin-top:8px">' + ideas().map(function (x) { return '<button type="button" class="mzfb-chip" data-idea="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' : '') +
                    '</div>';
                if (!threeD) {
                    html += '<div class="mzfb-field"><label class="mzfb-lbl" for="mzfb-font-' + s.uid + '">Font</label><select id="mzfb-font-' + s.uid + '" data-font>' +
                        fonts.map(function (f) { return '<option value="' + esc(f.v) + '"' + (f.v === s.font ? ' selected' : '') + '>' + esc(f.n) + '</option>'; }).join('') + '</select></div>';
                }
            }
            if (s.mode === 'logo' || threeD) {
                var f = s.file;
                var status = !f ? 'Click to upload your logo or artwork (JPG, PNG, SVG, PDF, AI, EPS · max 20 MB)'
                    : f.status === 'uploading' ? 'Uploading ' + esc(f.name) + '…'
                        : f.status === 'error' ? '<span class="mzfb-status-err">Upload failed: ' + esc(f.error || 'please try again') + '</span>'
                            : '<span class="mzfb-status-ok">' + uiIcon('check', 14, 2.4) + ' ' + esc(f.name) + '</span> · click to replace';
                html += '<div class="mzfb-field"><span class="mzfb-lbl">' + (threeD ? 'Logo / artwork (optional)' : 'Logo / artwork') + '</span>' +
                    '<label class="mzfb-upload' + (f && f.status === 'uploading' ? ' is-busy' : '') + '"><input type="file" data-file accept="image/*,.pdf,.ai,.eps,.svg"><span class="mzfb-upload__ic">' + uiIcon('upload', 20) + '</span><span>' + status + '</span></label></div>';
            }
            if (!threeD) {
                html += '<div class="mzfb-field"><span class="mzfb-lbl">Neon colour: <small>' + (c ? esc(c.n) : 'as shown in the design') + (S.colourSurcharge && c && Number(c.p) > 0 ? ' (' + money(c.p, true) + ')' : '') + '</small></span><div class="mzfb-swatches">' +
                    (s.mode === 'design' ? '<button type="button" class="mzfb-sw mzfb-sw--asis' + (s.colour < 0 ? ' is-on' : '') + '" data-colour="-1">As shown</button>' : '') +
                    colours.map(function (col, i) { return '<button type="button" class="mzfb-sw' + (i === s.colour ? ' is-on' : '') + '" data-colour="' + i + '" title="' + esc(col.n) + '" aria-label="' + esc(col.n) + '" style="--c:' + esc(col.h) + '"></button>'; }).join('') +
                    '</div></div>';
            }
            var pl = placements();
            if (!s.placement) s.placement = pl[Math.min(st.active, Math.max(0, pl.length - 2))];
            html += '<div class="mzfb-field"><label class="mzfb-lbl" for="mzfb-place-' + s.uid + '">Placement</label><select id="mzfb-place-' + s.uid + '" data-placement>' +
                pl.map(function (x) { return '<option' + (x === s.placement ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
                (s.placement === 'Other (tell us)' ? '<input type="text" style="margin-top:8px" data-placement-other maxlength="80" placeholder="Where will this sign go?" value="' + esc(s.placementOther) + '">' : '') + '</div>';
            if (signExtras.length && !threeD) {
                html += '<div class="mzfb-field"><span class="mzfb-lbl">Options for this sign</span>' +
                    signExtras.map(function (x) {
                        return '<label class="mzfb-check"><input type="checkbox" data-sign-extra="' + esc(x.id) + '"' + (s.extras[x.id] ? ' checked' : '') + '><span>' + esc(x.label) + ' <b>' + extraLabel(x) + '</b>' + (x.description ? '<small>' + esc(x.description) + '</small>' : '') + '</span></label>';
                    }).join('') + '</div>';
            }
            html += '<div class="mzfb-field"><label class="mzfb-lbl" for="mzfb-notes-' + s.uid + '">Notes for our designer <small>(optional)</small></label><textarea id="mzfb-notes-' + s.uid + '" data-notes maxlength="500" rows="2" placeholder="Colours per word, mounting, anything we should know">' + esc(s.notes) + '</textarea></div>';
            html += '<div class="mzfb-sign-nav"><button type="button" class="mzfb-btn mzfb-btn--ghost mzfb-btn--small" data-prev' + (st.active === 0 ? ' disabled' : '') + '>← Previous sign</button>' +
                (s.extra ? '<button type="button" class="mzfb-btn mzfb-btn--danger mzfb-btn--small" data-remove-extra>Remove this extra sign</button>' : '') +
                '<button type="button" class="mzfb-btn mzfb-btn--primary mzfb-btn--small" data-next>' + (st.active === st.signs.length - 1 ? 'Review my bundle →' : 'Next sign →') + '</button></div>';
            html += '</div>';
            q('[data-editor]').innerHTML = html;
            if (s.mode === 'design' && !threeD) renderDesigns();
            renderPreview();
        }

        function renderPreview() {
            var s = st.signs[st.active];
            var box = q('[data-preview]');
            if (!s || !box) return;
            var threeD = is3d(s);
            var c = colourOf(s);
            var glow = c ? c.h : '#ff1f9d';
            var place = s.placement === 'Other (tell us)' ? (s.placementOther || 'Your placement') : (s.placement || 'Placement');
            var inner = '';
            if (threeD) {
                inner = '<div class="mzfb-preview__3d">' + esc((s.text || 'YOUR BRAND').toUpperCase()) + '</div>';
            } else if (s.mode === 'design' && s.design) {
                inner = '<img class="mzfb-preview__img' + (c ? '' : ' is-plain') + '" style="--glow:' + esc(glow) + '" src="' + esc(imgUrl(s.design.image, 600)) + '" alt="' + esc(s.design.title) + '">';
            } else if (s.mode === 'logo' && s.file && (s.file.preview || s.file.image)) {
                inner = '<img class="mzfb-preview__img" style="--glow:' + esc(glow) + '" src="' + esc(s.file.preview || s.file.url) + '" alt="Your logo">';
            } else if (s.mode === 'logo') {
                inner = '<div class="mzfb-preview__file">' + (s.file ? esc(s.file.name) : 'Your logo here') + '</div>';
            } else if (s.mode === 'design') {
                inner = '<div class="mzfb-preview__file">Choose a ready-made design</div>';
            } else {
                var label = s.text || ideas()[st.active % Math.max(1, ideas().length)] || 'Your Text';
                var base = 22 + Math.min(40, (s.size - 40) / 6);
                var px = Math.max(18, base - Math.max(0, label.length - 12) * 0.9);
                inner = '<div class="mzfb-neon" style="font-family:' + esc(cssFamily(s.font)) + ';font-size:' + px.toFixed(1) + 'px;text-shadow:0 0 4px #fff,0 0 10px ' + esc(glow) + ',0 0 22px ' + esc(glow) + ',0 0 42px ' + esc(glow) + ',0 0 80px ' + esc(glow) + '">' + esc(label) + '</div>';
            }
            box.innerHTML = '<span class="mzfb-preview__wall">' + esc(place) + '</span>' + inner +
                '<span class="mzfb-preview__size">' + (threeD ? '3D storefront · custom size' : s.size + ' cm wide') + '</span>';
        }

        // Ready-made designs: products of the business collection + the design library collections.
        var designCache = {};
        function bizTab(x) { return { key: 'b:' + x.key, label: x.name, handle: x.collection || '', designs: x.designs || [] }; }
        function designTabs() {
            var tabs = [];
            var b = bizObj();
            if (hasDesigns(b)) tabs.push(bizTab(b));
            (S.designLibraries || []).forEach(function (l, i) {
                if (hasDesigns(l)) tabs.push({ key: 'l:' + i, label: l.label || l.handle || 'Designs', handle: l.handle || '', designs: l.designs || [] });
            });
            if (!tabs.length) businesses.forEach(function (x) { if (hasDesigns(x)) tabs.push(bizTab(x)); });
            return tabs;
        }
        // A product picked in Admin: refreshed from the storefront (title / image); a product that
        // no longer exists or is not on the Online Store (404) is left out.
        var productCache = {};
        function storefrontImage(src) {
            if (!src) return '';
            var u = typeof src === 'string' ? src : (src.src || src.url || '');
            return u.indexOf('//') === 0 ? 'https:' + u : u;
        }
        function fetchPicked(d) {
            if (!productCache[d.handle]) {
                var snapshot = d.image ? { id: d.id, title: d.title || d.handle, handle: d.handle, image: d.image } : null;
                productCache[d.handle] = fetch(routesRoot() + 'products/' + encodeURIComponent(d.handle) + '.js', { headers: { Accept: 'application/json' } })
                    .then(function (r) {
                        if (r.status === 404) return null;
                        if (!r.ok) return snapshot;
                        return r.json().then(function (pr) {
                            var img = storefrontImage(pr.featured_image) || storefrontImage(pr.images && pr.images[0]) || d.image;
                            return img ? { id: pr.id, title: pr.title || d.title, handle: pr.handle || d.handle, image: img } : null;
                        });
                    })
                    .catch(function () { return snapshot; });
            }
            return productCache[d.handle];
        }
        var tabCache = {};
        function fetchTab(tab) {
            if (!tabCache[tab.key]) {
                tabCache[tab.key] = Promise.all([
                    Promise.all((tab.designs || []).map(fetchPicked)),
                    tab.handle ? fetchCollection(tab.handle) : Promise.resolve([])
                ]).then(function (res) {
                    var seen = {};
                    return res[0].concat(res[1]).filter(function (item) {
                        if (!item || !item.handle || !item.image || seen[item.handle]) return false;
                        seen[item.handle] = true;
                        return true;
                    });
                });
            }
            return tabCache[tab.key];
        }
        function fetchCollection(handle) {
            if (!designCache[handle]) {
                designCache[handle] = fetch(routesRoot() + 'collections/' + encodeURIComponent(handle) + '/products.json?limit=250', { headers: { Accept: 'application/json' } })
                    .then(function (r) { return r.ok ? r.json() : { products: [] }; })
                    .then(function (d) {
                        return (d.products || []).map(function (p) {
                            return { id: p.id, title: p.title, handle: p.handle, image: p.images && p.images[0] ? p.images[0].src : '' };
                        }).filter(function (p) { return p.image; });
                    })
                    .catch(function () { return []; });
            }
            return designCache[handle];
        }
        function renderDesigns() {
            var box = q('[data-designs]');
            if (!box) return;
            var tabs = designTabs();
            if (!tabs.length) {
                box.innerHTML = '<div class="mzfb-empty">Ready-made designs are coming soon. Choose “Custom wording” or “Upload logo” instead.</div>';
                return;
            }
            if (st.designTab >= tabs.length) st.designTab = 0;
            var tab = tabs[st.designTab];
            box.innerHTML = (tabs.length > 1 ? '<div class="mzfb-dtabs">' + tabs.map(function (t, i) { return '<button type="button" class="mzfb-dtab' + (i === st.designTab ? ' is-on' : '') + '" data-dtab="' + i + '">' + esc(t.label) + '</button>'; }).join('') + '</div>' : '') +
                '<div data-design-list><div class="mzfb-empty">Loading designs…</div></div>';
            var signUid = st.signs[st.active].uid;
            fetchTab(tab).then(function (items) {
                var s = st.signs[st.active];
                var list = q('[data-design-list]');
                if (!list || !s || s.uid !== signUid) return;
                var search = '';
                function draw() {
                    var shown = items.filter(function (p) { return !search || p.title.toLowerCase().indexOf(search) > -1; });
                    list.querySelector('[data-design-grid]').innerHTML = shown.length ? shown.map(function (p) {
                        return '<button type="button" class="mzfb-design' + (s.design && s.design.handle === p.handle ? ' is-on' : '') + '" data-design="' + esc(p.handle) + '"><img loading="lazy" src="' + esc(imgUrl(p.image, 240)) + '" alt=""><span>' + esc(p.title) + '</span></button>';
                    }).join('') : '<div class="mzfb-empty">No designs found.</div>';
                }
                list.innerHTML = (items.length > 12 ? '<input type="text" data-design-search placeholder="Search designs" style="margin-bottom:8px">' : '') + '<div class="mzfb-designs" data-design-grid></div>';
                list._items = items;
                draw();
                var input = list.querySelector('[data-design-search]');
                if (input) input.addEventListener('input', function () { search = input.value.trim().toLowerCase(); draw(); });
            });
        }

        // ---- Step: review ------------------------------------------------------------------
        function designText(s) {
            if (is3d(s)) return '3D storefront: ' + esc(s.text || (s.file && s.file.name) || 'artwork to follow');
            if (s.mode === 'design') return s.design ? 'Ready-made: ' + esc(s.design.title) : '<span class="mzfb-missing">design not chosen yet</span>';
            if (s.mode === 'logo') return s.file && s.file.status === 'done' ? 'Logo: ' + esc(s.file.name) : '<span class="mzfb-missing">logo not uploaded yet</span>';
            return s.text.trim() ? '“' + esc(s.text) + '” · ' + esc(fontName(s.font)) : '<span class="mzfb-missing">wording not added yet</span>';
        }
        function colourText(s) {
            var c = colourOf(s);
            return c ? '<span class="mzfb-swatch-mini" style="background:' + esc(c.h) + '"></span>' + esc(c.n) : 'As shown';
        }
        function placeText(s) { return s.placement === 'Other (tell us)' ? (s.placementOther || 'Other') : s.placement; }

        function renderReview() {
            var t = tierObj();
            var box = q('[data-review]');
            if (!t || !box) return;
            if (st.done) {
                box.innerHTML = st.done;
                return;
            }
            var p = calc();
            var mode = submitMode(p);
            var b = bizObj();
            var html = '<h2>Review your fitout bundle</h2><p class="mzfb-sub"><b style="color:' + esc(t.colour) + '">' + esc(t.name) + ' bundle</b> · ' + st.signs.length + ' signs · ' + t.discount + '% bulk discount' + (b ? ' · ' + esc(b.name) : '') + '</p>';
            html += '<div class="mzfb-review-wrap"><table class="mzfb-table"><thead><tr><th>#</th><th>Sign</th><th>Design</th><th>Placement</th><th class="num">List price</th></tr></thead><tbody>' +
                p.rows.map(function (r) {
                    var s = r.s;
                    var extras = r.extras.map(function (x) { return esc(x.label); }).join(', ');
                    return '<tr><td>' + (r.i + 1) + '</td><td><b>' + esc(s.role) + '</b><div class="mzfb-review-sub">' + (is3d(s) ? '3D illuminated storefront' : s.size + ' cm' + (sizeName(s.size) ? ' ' + esc(sizeName(s.size)) : '') + ' LED neon') + (s.extra ? ' · extra' : '') + '</div></td>' +
                        '<td>' + designText(s) + (is3d(s) ? '' : '<div class="mzfb-review-sub">' + colourText(s) + (extras ? ' · ' + extras : '') + '</div>') + '</td>' +
                        '<td>' + esc(placeText(s)) + '</td><td class="num">' + (r.quote ? 'Quote' : money(r.list)) + '</td></tr>';
                }).join('') + '</tbody></table></div>';

            if (orderExtras.length) {
                html += '<div class="mzfb-section-title">Extras for the whole bundle</div>' + orderExtras.map(function (x) {
                    return '<label class="mzfb-check"><input type="checkbox" data-order-extra="' + esc(x.id) + '"' + (st.orderExtras[x.id] ? ' checked' : '') + '><span>' + esc(x.label) + ' <b>' + extraLabel(x) + '</b>' + (x.description ? '<small>' + esc(x.description) + '</small>' : '') + '</span></label>';
                }).join('');
            }

            html += '<table class="mzfb-table" style="margin-top:12px"><tbody>' +
                '<tr><td>List price</td><td class="num">' + money(p.subtotal) + '</td></tr>' +
                (p.discount > 0 ? '<tr class="mzfb-save-row"><td>Bulk discount</td><td class="num">-' + money(p.discount) + '</td></tr>' : '') +
                '<tr class="mzfb-total-row"><td>' + (mode === 'cart' ? 'Package total' : 'Estimated package total') + (p.quote3d ? ' (+ 3D hero sign quote)' : '') + (p.quoteExtras.length ? ' (+ quoted extras)' : '') + '</td><td class="num">' + money(p.total) + '</td></tr>' +
                '</tbody></table>' + (S.priceNote ? '<p class="mzfb-note">' + esc(S.priceNote) + '</p>' : '');

            var confirms = S.confirmations || [];
            if (confirms.length) html += '<div style="margin-top:14px">' + confirms.map(function (c, i) { return '<label class="mzfb-check"><input type="checkbox" data-confirm-box="' + i + '"' + (st.confirms[i] ? ' checked' : '') + '><span>' + esc(c) + '</span></label>'; }).join('') + '</div>';

            if (mode === 'quote') {
                html += '<p class="mzfb-alert mzfb-alert--info">' + (p.quote3d ? 'Your bundle includes a 3D storefront sign' : 'Your bundle includes ' + esc(p.quoteExtras.join(', '))) + ', so it is sent as a quote request. We\'ll review it and e-mail you a final quote — nothing is charged now.</p>';
            } else if (mode === 'cart_quote3d') {
                html += '<p class="mzfb-alert mzfb-alert--info">Your LED signs go to the cart at ' + money(p.total) + '. The 3D storefront hero sign is sent to our team as a quote request — we\'ll e-mail you its price.</p>';
            }
            var needForm = mode !== 'cart' || st.quoteOpen;
            html += '<div data-quote-form class="' + (needForm ? '' : 'mzfb-hidden') + '"><div class="mzfb-section-title">Your details</div><div class="mzfb-quote-form">' +
                '<label>Name *<input type="text" data-qf="name" autocomplete="name" maxlength="120"></label>' +
                '<label>E-mail *<input type="email" data-qf="email" autocomplete="email" maxlength="200"></label>' +
                '<label>Phone<input type="tel" data-qf="phone" autocomplete="tel" maxlength="40"></label>' +
                '<label>Business name<input type="text" data-qf="business" autocomplete="organization" maxlength="160"></label>' +
                '<label class="is-wide">Suburb / city<input type="text" data-qf="location" maxlength="200"></label>' +
                '<label class="is-wide">Anything else we should know?<textarea data-qf="notes" rows="3" maxlength="2000"></textarea></label>' +
                '<label class="mzfb-hp" aria-hidden="true">Website<input type="text" data-qf="website" tabindex="-1" autocomplete="off"></label>' +
                '</div></div>';
            html += '<p class="mzfb-alert mzfb-alert--err mzfb-hidden" data-error role="alert"></p>';

            var primary = mode === 'cart' && !st.quoteOpen ? 'Add bundle to cart · ' + money(p.total)
                : mode === 'cart_quote3d' ? 'Add signs to cart & request 3D quote'
                    : 'Send quote request';
            html += '<div class="mzfb-actions"><button type="button" class="mzfb-btn mzfb-btn--ghost" data-go="signs">← Edit signs</button><span style="display:flex;flex-wrap:wrap;gap:10px">' +
                (mode === 'cart' && S.quoteForAll !== false ? '<button type="button" class="mzfb-btn mzfb-btn--ghost" data-toggle-quote>' + esc(st.quoteOpen ? 'Add to cart instead' : (S.quoteButtonLabel || 'Request a formal quote instead')) + '</button>' : '') +
                '<button type="button" class="mzfb-btn mzfb-btn--primary" data-submit>' + primary + '</button></span></div>';
            box.innerHTML = html;
            restoreQuoteForm();
        }

        var quoteDraft = {};
        function rememberQuoteForm() { qa('[data-qf]').forEach(function (el) { quoteDraft[el.getAttribute('data-qf')] = el.value; }); }
        function restoreQuoteForm() { qa('[data-qf]').forEach(function (el) { var v = quoteDraft[el.getAttribute('data-qf')]; if (v) el.value = v; }); }

        // ---- Summary + upsell + mobile bar ------------------------------------------------
        function renderSummary() {
            var t = tierObj();
            var p = calc();
            var box = q('[data-summary]');
            var html = '<div class="mzfb-eyebrow">Your bundle</div><div class="mzfb-sum-tier" style="--c:' + esc(t ? t.colour : '') + '">' + (t ? uiIcon('gem', 15, 2) + ' ' + esc(t.name.toUpperCase()) + ' · ' + st.signs.length + ' signs' : 'No bundle selected') + '</div>' +
                '<div class="mzfb-sum-lines">' + p.rows.map(function (r) {
                    return '<div class="mzfb-sum-line"><span>' + (r.i + 1) + '. ' + esc(r.s.role) + ' <b>' + (is3d(r.s) ? '3D' : r.s.size + 'cm') + '</b></span><span>' + (r.quote ? 'Quote' : money(r.list)) + '</span></div>';
                }).join('') + '</div>' +
                '<div class="mzfb-sum-totals"><div class="mzfb-row"><span>List price</span><span>' + money(p.subtotal) + '</span></div>' +
                '<div class="mzfb-row mzfb-row--save"><span>Bulk discount' + (t ? ' (' + t.discount + '%)' : '') + '</span><span>-' + money(p.discount) + '</span></div>' +
                '<div class="mzfb-row mzfb-row--total"><span>Total</span><span>' + money(p.total) + '</span></div>' +
                (p.quote3d ? '<div class="mzfb-quote-note">+ 3D storefront hero sign: custom quote</div>' : '') +
                (p.quoteExtras.length ? '<div class="mzfb-quote-note">+ ' + esc(p.quoteExtras.join(', ')) + ': quote</div>' : '') +
                (S.priceNote ? '<div class="mzfb-note">' + esc(S.priceNote) + '</div>' : '') + '</div>';
            var idx = t ? tiers.indexOf(t) : -1;
            var next = idx > -1 && idx < tiers.length - 1 ? tiers[idx + 1] : null;
            if (next && t) {
                var nd = defaultTotals(next);
                var slotCount = st.signs.filter(function (s) { return !s.extra; }).length;
                var perNow = p.total / Math.max(1, st.signs.length);
                var perNext = nd.total / next.slots.length;
                var more = next.slots.length - slotCount;
                html += '<div class="mzfb-upsell"><b>Upgrade to ' + esc(next.name) + '</b>: ' + next.slots.length + ' signs' + (more > 0 ? ' (+' + more + ')' : '') + ' and <b>' + next.discount + '% off</b> instead of ' + t.discount + '%. ' +
                    (perNext < perNow ? 'Lower price per sign: ' + money(perNext) + ' vs ' + money(perNow) + '.' : 'Bigger signs and a bigger saving.') +
                    '<br><button type="button" class="mzfb-btn mzfb-btn--gold" data-upgrade="' + esc(next.key) + '">Upgrade to ' + esc(next.name) + ' →</button></div>';
            }
            box.innerHTML = html;
            q('[data-mbar-t]').textContent = t ? t.name + ' · ' + st.signs.length + ' signs · ' + t.discount + '% off' : 'Choose a bundle';
            q('[data-mbar-p]').textContent = money(p.total);
            var nextStep = steps[steps.indexOf(st.step) + 1];
            var mbBtn = q('[data-mbar-next]');
            mbBtn.textContent = nextStep ? 'Continue →' : 'Finish ↓';
            mbBtn.disabled = st.step === 'select' && !st.tier;
            q('[data-restart]').classList.toggle('mzfb-hidden', !st.tier);
        }

        // ---- Upload ------------------------------------------------------------------------
        async function uploadFile(s, file) {
            if (file.size > 20 * 1024 * 1024) {
                s.file = { name: file.name, status: 'error', error: 'file is larger than 20 MB' };
                renderSigns();
                return;
            }
            if (s.file && s.file.preview) { try { URL.revokeObjectURL(s.file.preview); } catch (e) { /* ignore */ } }
            var isImage = /^image\/(png|jpe?g|gif|webp|svg\+xml)$/i.test(file.type);
            s.file = { name: file.name, status: 'uploading', preview: isImage ? URL.createObjectURL(file) : '', image: isImage };
            renderSigns();
            renderSummary();
            try {
                var fd = new FormData();
                fd.append('file', file, file.name);
                var res = await fetch(PROXY, { method: 'POST', body: fd });
                var data = await res.json().catch(function () { return {}; });
                if (!res.ok || !data.fileUrl) throw new Error(data.error || 'upload failed');
                s.file.url = data.fileUrl;
                s.file.status = 'done';
            } catch (err) {
                s.file.status = 'error';
                s.file.error = (err && err.message) || 'please try again';
            }
            if (st.signs.indexOf(s) > -1 && st.step === 'signs') renderSigns();
            renderSummary();
            saveDraft();
        }

        // ---- Submit ------------------------------------------------------------------------
        function showError(msg) {
            var el = q('[data-error]');
            if (!el) return;
            el.textContent = msg;
            el.classList.toggle('mzfb-hidden', !msg);
            if (msg) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        function signLine(s) {
            var parts = [];
            if (is3d(s)) {
                parts.push('3D illuminated storefront (custom quote)');
                if (s.text) parts.push('Lettering: "' + s.text + '"');
                if (s.file && s.file.status === 'done') parts.push('Artwork: ' + s.file.name);
            } else {
                parts.push(s.size + ' cm' + (sizeName(s.size) ? ' ' + sizeName(s.size) : ''));
                if (s.mode === 'design' && s.design) parts.push('Ready-made design: ' + s.design.title);
                else if (s.mode === 'logo' && s.file) parts.push('Logo: ' + s.file.name);
                else parts.push('Wording: "' + s.text + '" · Font: ' + fontName(s.font));
                var c = colourOf(s);
                parts.push('Colour: ' + (c ? c.n : 'as shown'));
                var ex = signExtras.filter(function (x) { return s.extras[x.id]; }).map(function (x) { return x.label; });
                if (ex.length) parts.push('Options: ' + ex.join(', '));
            }
            parts.push('Placement: ' + placeText(s));
            return parts.join(' · ');
        }

        function buildProperties(p, only3d) {
            var t = tierObj();
            var b = bizObj();
            var props = {};
            var slotCount = st.signs.filter(function (s) { return !s.extra; }).length;
            var extraCount = st.signs.length - slotCount;
            props['Bundle'] = t.name + ' · ' + slotCount + ' signs' + (extraCount ? ' + ' + extraCount + ' extra' : '') + ' · ' + t.discount + '% off';
            if (b) props['Business Type'] = b.name;
            st.signs.forEach(function (s, i) {
                if (only3d && !is3d(s)) return;
                var n = 'Sign ' + (i + 1);
                props[n + ' · ' + s.role] = signLine(s) + (!only3d && is3d(s) && submitMode(p) === 'cart_quote3d' ? ' · quoted separately' : '');
                var art = s.mode === 'design' && s.design && !is3d(s) ? s.design.image : (s.file && s.file.status === 'done' && (s.mode === 'logo' || is3d(s)) ? s.file.url : '');
                if (art) props[n + ' Artwork'] = art;
                if (s.mode === 'design' && s.design && !is3d(s)) props[n + ' Design Link'] = window.location.origin + routesRoot() + 'products/' + s.design.handle;
                if (s.notes.trim()) props[n + ' Notes'] = s.notes.trim();
            });
            if (!only3d) {
                var ox = orderExtras.filter(function (x) { return st.orderExtras[x.id]; }).map(function (x) { return x.label + (x.type === 'price' && x.price > 0 ? ' (' + money(x.price) + ')' : x.type === 'quote' ? ' (quote)' : ''); });
                if (ox.length) props['Bundle Extras'] = ox.join(', ');
                props['List Price'] = money(p.subtotal);
                if (p.discount > 0) props['Bulk Discount'] = '-' + money(p.discount);
                props['Configured Total'] = money(p.total);
            }
            props['_fitout_tier'] = t.key;
            return props;
        }

        function validate() {
            var missing = st.signs.findIndex(function (s) { return !isReady(s); });
            if (missing > -1) {
                var s = st.signs[missing];
                return { msg: 'Sign ' + (missing + 1) + ' (' + s.role + ') ' + (s.file && s.file.status === 'uploading' ? 'is still uploading — please wait a moment.' : 'still needs ' + (s.mode === 'design' ? 'a ready-made design' : s.mode === 'logo' ? 'a logo upload' : 'wording') + '.'), sign: missing };
            }
            var unticked = qa('[data-confirm-box]').some(function (el) { return !el.checked; });
            if (unticked) return { msg: 'Please tick the confirmation box' + (qa('[data-confirm-box]').length > 1 ? 'es' : '') + ' above.' };
            return null;
        }

        function contactDetails() {
            var c = {};
            qa('[data-qf]').forEach(function (el) { c[el.getAttribute('data-qf')] = el.value.trim(); });
            return c;
        }

        async function sendQuote(lines, p, mode) {
            var c = contactDetails();
            var t = tierObj();
            var b = bizObj();
            var res = await fetch(PROXY + '/fitout-quote', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    contact: { name: c.name, email: c.email, phone: c.phone, business: c.business, location: c.location, notes: c.notes },
                    website: c.website || '',
                    mode: mode === 'cart_quote3d' ? 'hero_3d' : 'quote',
                    tier: t.name,
                    business: b ? b.name : '',
                    summary: t.name + ' bundle · ' + st.signs.length + ' signs',
                    totalText: money(p.total) + (p.quote3d || p.quoteExtras.length ? ' + quoted items' : ''),
                    currency: window.MozCurrency ? window.MozCurrency.code() : '',
                    lines: lines
                })
            });
            var data = await res.json().catch(function () { return {}; });
            if (!res.ok || !data.ok) throw new Error(data.error || 'We couldn\'t send your request. Please try again.');
            return data;
        }

        async function addBundleToCart(p, props) {
            if (!productId) throw new Error('This configurator must be placed on the bundle product page.');
            var proxyRes = await fetch(PROXY, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ productId: productId, price: p.total })
            });
            if (!proxyRes.ok) throw new Error('Pricing sync failed');
            var proxyData = await proxyRes.json();
            if (proxyData.error || !proxyData.variantId) throw new Error(proxyData.error || 'No variant returned');
            if (proxyData.price !== undefined && Math.abs(Number(proxyData.price) - Number(p.total.toFixed(2))) > 0.005) {
                throw new Error('Variant price does not match the configured total');
            }
            var isNew = proxyData.reused === false || proxyData.fixed === true;
            var sectionIds = cartSectionIds();
            setSubmitText(isNew ? 'Preparing your price…' : 'Adding to cart…');
            var addResult = await addConfiguredLine(proxyData.variantId, props, sectionIds, isNew, p.total);
            try {
                var themeEvents = await import('@theme/events');
                document.dispatchEvent(new themeEvents.CartAddEvent({}, 'fitout-bundle-configurator', { source: 'product-form-component', itemCount: 1, productId: productId, sections: addResult.sections }));
            } catch (e) { /* theme without these events */ }
            syncCartLinePrice(proxyData.variantId, p.total, sectionIds, addResult);
            document.dispatchEvent(new CustomEvent('cart:refresh'));
        }

        function setSubmitText(text) {
            var btn = q('[data-submit]');
            if (btn) btn.innerHTML = '<span class="mzfb-spinner"></span><span>' + esc(text) + '</span>';
        }

        async function submit() {
            if (st.busy) return;
            var p = calc();
            var mode = submitMode(p);
            var asQuote = mode !== 'cart' || st.quoteOpen;
            var problem = validate();
            if (problem) {
                showError(problem.msg);
                return;
            }
            if (asQuote) {
                rememberQuoteForm();
                var c = contactDetails();
                if (!c.name) { showError('Please enter your name.'); return; }
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email || '')) { showError('Please enter a valid e-mail address.'); return; }
            }
            showError('');
            st.busy = true;
            var btn = q('[data-submit]');
            if (btn) btn.disabled = true;
            var t = tierObj();
            try {
                if (mode === 'cart' && !st.quoteOpen) {
                    setSubmitText('Syncing price…');
                    await addBundleToCart(p, buildProperties(p, false));
                    finish('cart', p);
                } else if (mode === 'cart_quote3d') {
                    setSubmitText('Sending 3D quote request…');
                    var heroProps = buildProperties(p, true);
                    await sendQuote([{ title: '3D Illuminated Storefront hero sign — ' + t.name + ' bundle (price to be confirmed)', price: 0, properties: heroProps }], p, mode);
                    setSubmitText('Syncing price…');
                    await addBundleToCart(p, buildProperties(p, false));
                    finish('cart_quote3d', p);
                } else {
                    setSubmitText('Sending your quote request…');
                    var lines = [{ title: 'Neon Fitout Bundle — ' + t.name + ' (' + st.signs.length + ' signs)', price: p.total, properties: buildProperties(p, false) }];
                    st.signs.forEach(function (s, i) {
                        if (is3d(s)) lines.push({ title: '3D Illuminated Storefront hero sign (price to be confirmed)', price: 0, properties: { ['Sign ' + (i + 1) + ' · ' + s.role]: signLine(s) } });
                    });
                    p.quoteExtras.forEach(function (label) { lines.push({ title: label + ' (price to be confirmed)', price: 0, properties: { Bundle: t.name } }); });
                    await sendQuote(lines.slice(0, 6), p, 'quote');
                    finish('quote', p);
                }
            } catch (err) {
                console.error('Fitout Bundle Configurator:', err);
                st.busy = false;
                renderReview();
                var msg = err && err.message ? String(err.message) : '';
                showError(msg && !/status|variant|sync|fetch|json|network/i.test(msg) ? msg : 'Something went wrong. Please try again.');
                return;
            }
            st.busy = false;
        }

        function finish(kind, p) {
            var t = tierObj();
            var title = kind === 'quote' ? 'Quote request sent' : 'Bundle added to your cart';
            var text = kind === 'quote' ? (S.quoteSuccess || 'Thank you! We\'ll e-mail you a quote soon.')
                : kind === 'cart_quote3d' ? 'Your LED signs are in the cart (' + money(p.total) + '). ' + (S.quoteSuccess || 'We\'ll e-mail you the 3D sign quote soon.')
                    : 'Your ' + t.name + ' bundle (' + st.signs.length + ' signs) is in the cart at ' + money(p.total) + '.';
            st.done = '<div class="mzfb-success"><div class="mzfb-success__ic">' + uiIcon(kind === 'quote' ? 'mail' : 'checkCircle', 30, 1.8) + '</div><h2>' + esc(title) + '</h2><p class="mzfb-sub">' + esc(text) + '</p>' +
                '<div class="mzfb-actions" style="justify-content:center">' +
                (kind !== 'quote' ? '<a class="mzfb-btn mzfb-btn--primary" href="' + esc(routesRoot()) + 'cart">View cart & checkout</a>' : '') +
                '<button type="button" class="mzfb-btn mzfb-btn--ghost" data-restart>Start a new bundle</button></div></div>';
            clearDraft();
            renderReview();
        }

        function restart() {
            clearDraft();
            st.biz = null;
            st.tier = null;
            st.signs = [];
            st.active = 0;
            st.done = null;
            st.quoteOpen = false;
            st.orderExtras = {};
            orderExtras.forEach(function (x) { if (x.preselected) st.orderExtras[x.id] = true; });
            go(steps[0]);
        }

        // ---- Events ------------------------------------------------------------------------
        root.addEventListener('click', function (e) {
            var el = e.target.closest('button, [data-restart]');
            if (!el || !root.contains(el) || el.disabled) return;
            var s = st.signs[st.active];
            if (el.hasAttribute('data-go')) { go(el.getAttribute('data-go')); return; }
            if (el.hasAttribute('data-pill')) { go(el.getAttribute('data-pill')); return; }
            if (el.hasAttribute('data-restart')) { restart(); return; }
            if (el.hasAttribute('data-biz')) {
                var key = el.getAttribute('data-biz');
                st.biz = st.biz === key ? null : key;
                renderSelect();
                saveDraft();
                return;
            }
            if (el.hasAttribute('data-tier')) {
                selectTier(el.getAttribute('data-tier'));
                go(st.step, true);
                // Next: the business boxes below (if not chosen yet), else the Continue button.
                var nextEl = !st.biz && q('[data-biz-block]') ? q('[data-biz-block]') : q('[data-to-signs]');
                if (nextEl) setTimeout(function () { nextEl.scrollIntoView({ behavior: 'smooth', block: nextEl.hasAttribute('data-biz-block') ? 'start' : 'center' }); }, 60);
                return;
            }
            if (el.hasAttribute('data-upgrade')) {
                selectTier(el.getAttribute('data-upgrade'));
                go(st.step, true);
                return;
            }
            if (el.hasAttribute('data-sign')) { st.active = Number(el.getAttribute('data-sign')); renderSigns(); return; }
            if (el.hasAttribute('data-add-extra')) {
                var n = st.signs.filter(function (x) { return x.extra; }).length + 1;
                st.signs.push(newSign(null, true, n));
                st.active = st.signs.length - 1;
                renderSigns(); renderSummary(); saveDraft();
                return;
            }
            if (el.hasAttribute('data-remove-extra') && s && s.extra) {
                st.signs.splice(st.active, 1);
                var k = 0;
                st.signs.forEach(function (x) { if (x.extra) x.role = 'Extra sign ' + (++k); });
                st.active = Math.max(0, st.active - 1);
                renderSigns(); renderSummary(); saveDraft();
                return;
            }
            if (el.hasAttribute('data-prev')) { if (st.active > 0) { st.active--; renderSigns(); } return; }
            if (el.hasAttribute('data-next')) {
                if (st.active < st.signs.length - 1) { st.active++; renderSigns(); } else go('review');
                return;
            }
            if (el.hasAttribute('data-dtab')) { st.designTab = Number(el.getAttribute('data-dtab')); renderDesigns(); return; }
            if (el.hasAttribute('data-design') && s) {
                var handle = el.getAttribute('data-design');
                var list = el.closest('[data-design-list]');
                var item = list && list._items ? list._items.find(function (x) { return x.handle === handle; }) : null;
                if (item) {
                    s.design = { title: item.title, handle: item.handle, image: item.image };
                    if (s.colour >= 0 && !s._colourTouched) s.colour = -1;
                }
                renderSigns(); renderSummary(); saveDraft();
                return;
            }
            if (el.hasAttribute('data-toggle-quote')) { rememberQuoteForm(); st.quoteOpen = !st.quoteOpen; renderReview(); return; }
            if (el.hasAttribute('data-submit')) { submit(); return; }
            if (el.hasAttribute('data-mbar-next')) {
                var nextStep = steps[steps.indexOf(st.step) + 1];
                if (nextStep) go(nextStep);
                else (q('[data-submit]') || root).scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
            }
            if (!s) return;
            var changed = false;
            if (el.hasAttribute('data-size')) { s.size = Number(el.getAttribute('data-size')); changed = true; }
            if (el.hasAttribute('data-mode')) {
                s.mode = el.getAttribute('data-mode');
                if (s.mode !== 'design' && s.colour < 0) s.colour = 0;
                changed = true;
            }
            if (el.hasAttribute('data-colour')) { s.colour = Number(el.getAttribute('data-colour')); s._colourTouched = true; changed = true; }
            if (el.hasAttribute('data-hero')) { s.heroType = el.getAttribute('data-hero'); changed = true; }
            if (el.hasAttribute('data-idea')) { s.text = el.getAttribute('data-idea').slice(0, S.maxTextLength || 40); s.mode = 'text'; if (s.colour < 0) s.colour = 0; changed = true; }
            if (changed) { renderSigns(); renderSummary(); saveDraft(); }
        });

        root.addEventListener('input', function (e) {
            var s = st.signs[st.active];
            var el = e.target;
            if (el.hasAttribute('data-text') && s) {
                s.text = el.value;
                var counter = q('[data-counter]');
                if (counter) counter.textContent = s.text.length + '/' + (S.maxTextLength || 40);
                renderPreview();
                var tab = qa('.mzfb-tab')[st.active];
                if (tab) tab.classList.toggle('is-ready', isReady(s));
                saveDraft();
            } else if (el.hasAttribute('data-notes') && s) {
                s.notes = el.value; saveDraft();
            } else if (el.hasAttribute('data-placement-other') && s) {
                s.placementOther = el.value; renderPreview(); saveDraft();
            } else if (el.hasAttribute('data-qf')) {
                quoteDraft[el.getAttribute('data-qf')] = el.value;
            }
        });

        root.addEventListener('change', function (e) {
            var s = st.signs[st.active];
            var el = e.target;
            if (el.hasAttribute('data-font') && s) { s.font = el.value; renderPreview(); saveDraft(); }
            else if (el.hasAttribute('data-placement') && s) { s.placement = el.value; renderSigns(); saveDraft(); }
            else if (el.hasAttribute('data-sign-extra') && s) { s.extras[el.getAttribute('data-sign-extra')] = el.checked; renderSummary(); saveDraft(); }
            else if (el.hasAttribute('data-order-extra')) { rememberQuoteForm(); st.orderExtras[el.getAttribute('data-order-extra')] = el.checked; renderReview(); renderSummary(); saveDraft(); }
            else if (el.hasAttribute('data-file') && s && el.files && el.files[0]) { uploadFile(s, el.files[0]); }
            else if (el.hasAttribute('data-confirm-box')) { st.confirms[el.getAttribute('data-confirm-box')] = el.checked; }
        });

        // Mobile price bar: only while the configurator is on screen.
        var bar = q('[data-mbar]');
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (entries) {
                bar.classList.toggle('is-visible', entries[0].isIntersecting && !st.done);
            }, { threshold: 0.05 }).observe(root);
        } else {
            bar.classList.add('is-visible');
        }
        // Prices printed in the customer's currency once moz-currency.js has loaded.
        if (!window.MozCurrency) {
            var waited = 0;
            var timer = setInterval(function () {
                waited += 200;
                if (window.MozCurrency || waited > 4000) {
                    clearInterval(timer);
                    if (window.MozCurrency) go(st.step, true);
                }
            }, 200);
        }

        restoreDraft();
        // Arrival from the landing page: ?tier=gold / ?biz=cafes / ?pick=business preselect step 1.
        var params = null;
        try { params = new URLSearchParams(window.location.search); } catch (e) { params = null; }
        var pTier = params ? params.get('tier') : null;
        var pBiz = params ? params.get('biz') : null;
        var pPick = params ? params.get('pick') : null;
        var fromLink = false;
        if (pBiz && businesses.some(function (b) { return b.key === pBiz; })) { st.biz = pBiz; fromLink = true; }
        if (pTier && tierObj(pTier)) { selectTier(pTier); fromLink = true; }
        if (fromLink || pPick) {
            st.step = 'select';
            st.done = null;
            try {
                ['tier', 'biz', 'pick'].forEach(function (k) { params.delete(k); });
                var qs = params.toString();
                window.history.replaceState(window.history.state, '', window.location.pathname + (qs ? '?' + qs : '') + window.location.hash);
            } catch (e) { /* keep the URL */ }
        }
        go(st.step, true);
        if (fromLink || pPick) {
            setTimeout(function () {
                var target = (pPick === 'business' || (pTier && !pBiz)) && q('[data-biz-block]') ? q('[data-biz-block]') : root;
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 150);
        }
    }

    // ---- Landing page (Bulk Bundles home) --------------------------------------------------
    // Texts come from Admin > Landing Page (config.landing); these defaults cover a config saved
    // before the landing page existed.
    var LANDING_DEFAULTS = {
        eyebrow: 'Commercial & business signage', title1: 'Neon Fitout', title2: 'Bundles',
        text: 'Complete signage packages designed for your business. More signs. Bigger impact. Better value.',
        primaryLabel: 'Get a custom quote', primaryUrl: '', secondaryLabel: 'Explore designs', secondaryUrl: '',
        neonLine1: 'Your Brand', neonLine2: 'Your space', neonLine3: 'Your impact',
        showPerfectFor: true, perfectForTitle: 'Perfect for', showFeatures: true,
        features: [
            { icon: 'tag', title: 'Bulk discounts', text: 'The more you choose, the more you save.' },
            { icon: 'pen', title: 'Fully customisable', text: 'Your logo, colours, fonts and designs.' },
            { icon: 'bolt', title: 'Fast turnaround', text: 'Priority production for business orders.' },
            { icon: 'shield', title: 'Premium quality', text: 'Built to last with industry-leading materials.' }
        ],
        tiersTitle: 'Choose your neon fitout bundle', tierButton: 'Customise bundle',
        showBusinesses: true, businessesTitle: 'Bundles for every business', businessCount: 9, moreLabel: 'More industries',
        showIncluded: true, includedTitle: "What's included in every bundle",
        included: [{ icon: 'tools', title: 'Custom designs' }, { icon: 'creative', title: 'Choice of colours' }, { icon: 'layers', title: 'Premium materials' }, { icon: 'shield', title: '1 year warranty' }],
        showSizes: true, sizesTitle: 'LED neon sign size & price reference',
        showHeroOptions: true, heroOptionsTitle: 'Diamond hero sign options'
    };

    function initLanding(root, rawCfg) {
        var D = normalizeData(rawCfg);
        var S = D.S;
        var L = Object.assign({}, LANDING_DEFAULTS, rawCfg.landing || {});
        var builderUrl = root.getAttribute('data-builder-url') || (routesRoot() + 'products/neon-fitout-bundle');
        var heroImage = root.getAttribute('data-hero-image') || '';
        var uid = root.id || 'mzfb';
        loadGoogleFont('Pacifico');

        function link(param) { return param ? builderUrl + (builderUrl.indexOf('?') > -1 ? '&' : '?') + param : builderUrl; }
        function icon(key, size, width) { return svgIcon((FITOUT_ICONS[key] || FITOUT_ICONS.star).svg, size, width); }
        function safeUrl(u) { return /^(\/|https:\/\/|#)/.test(String(u || '')) ? u : ''; }

        function render() {
            var html = '';
            // Hero
            html += '<section class="mzfl-hero">' +
                '<div class="mzfl-hero__copy"><div class="mzfb-eyebrow">' + esc(L.eyebrow) + '</div>' +
                '<h2 class="mzfl-title">' + esc(L.title1) + (L.title2 ? ' <span>' + esc(L.title2) + '</span>' : '') + '</h2>' +
                (L.text ? '<p class="mzfl-text">' + esc(L.text) + '</p>' : '') +
                '<div class="mzfl-btns">' +
                (L.primaryLabel ? '<a class="mzfb-btn mzfb-btn--primary" href="' + esc(safeUrl(L.primaryUrl) || builderUrl) + '">' + esc(L.primaryLabel) + ' →</a>' : '') +
                (L.secondaryLabel
                    ? (safeUrl(L.secondaryUrl)
                        ? '<a class="mzfb-btn mzfb-btn--ghost" href="' + esc(L.secondaryUrl) + '">' + esc(L.secondaryLabel) + '</a>'
                        : '<button type="button" class="mzfb-btn mzfb-btn--ghost" data-scroll-tiers>' + esc(L.secondaryLabel) + '</button>')
                    : '') +
                '</div></div>' +
                '<div class="mzfl-hero__visual' + (heroImage ? ' has-image' : '') + '"' + (heroImage ? ' style="background-image:url(\'' + esc(heroImage) + '\')"' : '') + '>' +
                '<div class="mzfl-neon">' +
                (L.neonLine1 ? '<span class="mzfl-neon__1">' + esc(L.neonLine1) + '</span>' : '') +
                (L.neonLine2 ? '<span class="mzfl-neon__2">' + esc(L.neonLine2) + '</span>' : '') +
                (L.neonLine3 ? '<span class="mzfl-neon__3">' + esc(L.neonLine3) + '</span>' : '') +
                '</div></div>';
            if (L.showPerfectFor && D.businesses.length) {
                html += '<div class="mzfl-perfect"><h3>' + esc(L.perfectForTitle) + '</h3><ul>' +
                    D.businesses.slice(0, 7).map(function (b) {
                        return '<li><a href="' + esc(link('biz=' + encodeURIComponent(b.key))) + '"><span class="mzfl-perfect__ic">' + bizIconHtml(b, 18) + '</span>' + esc(b.name) + '</a></li>';
                    }).join('') +
                    (D.businesses.length > 7 ? '<li><a href="' + esc(link('pick=business')) + '"><span class="mzfl-perfect__ic">' + icon('heart', 18) + '</span>And more…</a></li>' : '') +
                    '</ul></div>';
            }
            html += '</section>';

            // Feature row
            var features = Array.isArray(L.features) ? L.features.filter(function (f) { return f && f.title; }) : [];
            if (L.showFeatures && features.length) {
                html += '<div class="mzfl-features">' + features.map(function (f) {
                    return '<div class="mzfl-feature"><span class="mzfl-feature__ic">' + icon(f.icon, 26, 1.6) + '</span><span><b>' + esc(f.title) + '</b>' + (f.text ? '<small>' + esc(f.text) + '</small>' : '') + '</span></div>';
                }).join('') + '</div>';
            }

            // Tier cards
            if (D.tiers.length) {
                html += '<h2 class="mzfb-sec" id="' + esc(uid) + '-tiers"><span class="mzfb-chev">' + CHEVRONS + '</span><span>' + esc(L.tiersTitle) + '</span><span class="mzfb-chev is-rev">' + CHEVRONS + '</span></h2>' +
                    '<div class="mzfb-tiers mzfl-tiers">' + D.tiers.map(function (t, i) {
                        return tierCardHtml(t, tierTotals(t, D.listPrice), {
                            tag: 'a',
                            href: link('tier=' + encodeURIComponent(t.key)),
                            level: tierLevel(i, D.tiers.length),
                            cta: esc(L.tierButton || 'Customise bundle') + ' →'
                        });
                    }).join('') + '</div>';
            }

            // Business boxes
            if (L.showBusinesses && D.businesses.length) {
                var count = Math.max(1, Number(L.businessCount) || 9);
                var shown = D.businesses.slice(0, count);
                html += '<div class="mzfl-bizrow"><h3 class="mzfl-bizrow__title">' + esc(L.businessesTitle) + '</h3><div class="mzfl-bizgrid">' +
                    shown.map(function (b) {
                        return '<a class="mzfl-biz" href="' + esc(link('biz=' + encodeURIComponent(b.key))) + '"><span class="mzfl-biz__ic">' + bizIconHtml(b, 26) + '</span><span>' + esc(b.name) + '</span></a>';
                    }).join('') +
                    (D.businesses.length > shown.length || L.moreLabel ? '<a class="mzfl-biz mzfl-biz--more" href="' + esc(link('pick=business')) + '"><span class="mzfl-biz__ic">' + icon('plus', 26) + '</span><span>' + esc(L.moreLabel || 'More') + '</span></a>' : '') +
                    '</div></div>';
            }

            // Bottom row: included / size price reference / hero options
            var panels = '';
            var included = Array.isArray(L.included) ? L.included.filter(function (x) { return x && x.title; }) : [];
            if (L.showIncluded && included.length) {
                panels += '<div class="mzfl-panel"><h3>' + esc(L.includedTitle) + '</h3><div class="mzfl-included">' + included.map(function (x) {
                    return '<div class="mzfl-included__item"><span class="mzfl-included__ic">' + icon(x.icon, 30, 1.5) + '</span><span>' + esc(x.title) + '</span></div>';
                }).join('') + '</div></div>';
            }
            if (L.showSizes && D.sizes.length) {
                var code = window.MozCurrency ? window.MozCurrency.code() : '';
                // Column width follows the longest price, so long currency formats (e.g. "Dh 12,336.28") never overflow.
                var sizeLabels = D.sizes.map(function (z) { return money(z.price).replace(/\s+[A-Z]{3}$/, '').replace(/([.,])00(?!\d)/, ''); });
                var longest = sizeLabels.reduce(function (n, s) { return Math.max(n, s.length); }, 4);
                panels += '<div class="mzfl-panel"><h3>' + esc(L.sizesTitle) + (code ? ' <small>(' + esc(code) + ')</small>' : '') + '</h3><div class="mzfl-sizes" style="--mzfl-cell:' + Math.round(longest * 8.8 + 18) + 'px">' + D.sizes.map(function (z, zi) {
                    return '<div class="mzfl-size"><span>' + z.cm + 'cm</span><b>' + esc(sizeLabels[zi]) + '</b></div>';
                }).join('') + '</div></div>';
            }
            var heroTier = D.tiers.find(function (t) { return t.slots.some(function (x) { return x.hero; }); });
            if (L.showHeroOptions && heroTier) {
                var tierHref = esc(link('tier=' + encodeURIComponent(heroTier.key)));
                panels += '<div class="mzfl-panel mzfl-panel--hero"><h3>' + icon('crown', 22, 1.8) + ' ' + esc(L.heroOptionsTitle) + '</h3><div class="mzfl-heroopts">' +
                    '<a class="mzfl-heroopt" href="' + tierHref + '"><span class="mzfl-heroopt__art mzfl-heroopt__art--led">LED Neon</span><b>' + esc(S.heroLedLabel || 'Option A: Oversized LED Neon') + '</b><small>' + esc(S.heroLedText || '') + '</small></a>' +
                    (S.hero3dEnabled !== false ? '<a class="mzfl-heroopt" href="' + tierHref + '"><span class="mzfl-heroopt__art mzfl-heroopt__art--3d">3D SIGN</span><b>' + esc(S.hero3dLabel || 'Option B: 3D Illuminated Storefront') + '</b><small>' + esc(S.hero3dText || '') + '</small></a>' : '') +
                    '</div></div>';
            }
            if (panels) html += '<div class="mzfl-bottom">' + panels + '</div>';
            root.innerHTML = html;
            fitBizLabels();
        }

        // Business box labels: shrink the font (down to 9.5px) until the longest word fits the box,
        // so names like "accommodation" never spill out or break mid-word. Works for any font / name.
        function fitBizLabels() {
            root.querySelectorAll('.mzfl-biz > span:last-child').forEach(function (s) {
                s.style.fontSize = '';
                s.classList.remove('is-tight');
                var size = parseFloat(getComputedStyle(s).fontSize) || 12.5;
                while (s.scrollWidth > s.clientWidth + 1 && size > 9.5) {
                    size -= 0.5;
                    s.style.fontSize = size + 'px';
                }
                if (s.scrollWidth > s.clientWidth + 1) s.classList.add('is-tight');
            });
            // Size & price grid: column width = the widest rendered price (real font), so no price overflows its box.
            var sizes = root.querySelector('.mzfl-sizes');
            if (sizes) {
                var widest = 0;
                sizes.querySelectorAll('.mzfl-size b').forEach(function (b) { widest = Math.max(widest, b.getBoundingClientRect().width); });
                if (widest > 0) sizes.style.setProperty('--mzfl-cell', Math.ceil(widest + 16) + 'px');
            }
        }
        var fitTimer = null;
        window.addEventListener('resize', function () { clearTimeout(fitTimer); fitTimer = setTimeout(fitBizLabels, 120); });
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBizLabels);

        root.addEventListener('click', function (e) {
            var b = e.target.closest('[data-scroll-tiers]');
            if (!b) return;
            var target = document.getElementById(uid + '-tiers');
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        render();
        // Prices in the customer's currency once moz-currency.js has loaded.
        if (!window.MozCurrency) {
            var waited = 0;
            var timer = setInterval(function () {
                waited += 200;
                if (window.MozCurrency || waited > 4000) {
                    clearInterval(timer);
                    if (window.MozCurrency) render();
                }
            }, 200);
        }
    }

    async function boot(root) {
        if (root.getAttribute('data-mzfb-ready') === '1') return;
        root.setAttribute('data-mzfb-ready', '1');
        var cfg = await loadConfig(root);
        if (!cfg) {
            var bootEl = root.querySelector('.mzfb__boot');
            if (bootEl) bootEl.textContent = 'The configurator could not load. Please refresh the page.';
            return;
        }
        try {
            if (root.getAttribute('data-layout') === 'landing') initLanding(root, cfg);
            else init(root, cfg);
        } catch (err) {
            console.error('Fitout Bundle Configurator: init failed', err);
            root.innerHTML = '<div class="mzfb-card"><h2>Something went wrong</h2><p class="mzfb-sub">Please refresh the page.</p></div>';
        }
    }

    // Section background "Full width": stretch the wrapper to the viewport, even inside a page-width section.
    function fitBleed() {
        var cw = document.documentElement.clientWidth;
        document.querySelectorAll('.mzfb-bg[data-full]').forEach(function (w) {
            w.style.marginLeft = '';
            w.style.width = '';
            var left = w.getBoundingClientRect().left;
            w.style.marginLeft = (-left) + 'px';
            w.style.width = cw + 'px';
        });
    }
    var bleedTimer = null;
    function queueBleed() { clearTimeout(bleedTimer); bleedTimer = setTimeout(fitBleed, 80); }
    window.addEventListener('resize', queueBleed);
    window.addEventListener('load', fitBleed);
    if (window.ResizeObserver) { try { new ResizeObserver(queueBleed).observe(document.documentElement); } catch (e) { } }

    function bootAll() { fitBleed(); document.querySelectorAll('[data-mzfb]').forEach(boot); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootAll);
    else bootAll();
    document.addEventListener('shopify:section:load', bootAll);
})();
