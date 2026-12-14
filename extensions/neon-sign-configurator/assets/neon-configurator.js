// Mozemo Signage - Neon Configurator: live preview + dynamic pricing

// This extension's assets folder (ready-made product layout files live next to this file).
// "var" on purpose: the file can run once per block on the same page.
var NEON_ASSET_BASE = ((document.currentScript && document.currentScript.src) || '').replace(/[^/]*$/, '');

// Price text in the customer's local currency with its code (moz-currency.js, e.g. "$1,529.37 NZD").
// Prices are calculated in the store currency; this only changes how they are shown. Without the
// helper the original text (legacy) is used.
function mozMoney(value, plus, legacy) {
    if (window.MozCurrency) return window.MozCurrency.money(value, plus);
    return legacy !== undefined ? legacy : (plus ? '+$' : '$') + (Number(value) || 0).toFixed(2);
}
function initAllNeonConfigurators() {
    document.querySelectorAll('.neon-configurator').forEach((root) => {
        if (root.dataset.neonConfiguratorInitialized === 'true') return;
        try {
            initConfigurator(root);
            root.dataset.neonConfiguratorInitialized = 'true';
        } catch (err) {
            console.error('Neon Configurator: init failed for this block:', err, root);
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllNeonConfigurators);
} else {
    // Script loaded after DOMContentLoaded already fired (e.g. dynamic section re-render)
    initAllNeonConfigurators();
}

// Re-run whenever theme dynamically swaps content (variant change, section re-render, etc.)
document.addEventListener('shopify:section:load', initAllNeonConfigurators);
document.addEventListener('cart:refresh', initAllNeonConfigurators);

// Shopify can take a brief moment to make a brand-new variant (created via the Admin API)
// fully available to the storefront cart endpoint. Retrying a couple of times with a short
// delay — only for freshly-created variants — avoids showing the customer a false error.
async function addItemToCartWithRetry(routesRoot, variantId, properties, sectionIds, maxRetries) {
    let lastError;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch(routesRoot + 'cart/add.js', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    items: [{ id: parseInt(variantId, 10), quantity: 1, properties }],
                    sections: sectionIds.join(',')
                })
            });
            if (response.ok) {
                return await response.json();
            }
            lastError = new Error('Add to cart failed with status ' + response.status);
        } catch (err) {
            lastError = err;
        }
        if (attempt < maxRetries) {
            // Wait a bit longer each retry (900ms, then 1400ms, then 1900ms) —
            // a brand-new variant needs a moment to fully propagate to the storefront cart endpoint.
            const delay = 900 + (attempt * 500);
            await new Promise((resolve) => setTimeout(resolve, delay));
        }
    }
    throw lastError;
}

// ---- Reliable add of a configured-price line ----
// A brand-new "Config-<price>" variant takes a few seconds before the storefront sells it at
// its real price. Adding it straight away either failed (first click) or put the line in the
// cart at $0.00. So: wait until the storefront lists the new variant at the configured price,
// add it, then check the line's price in the cart — re-adding once if needed. A line at the
// wrong price is never left in the cart.
// A function declaration (not const) so loading Neon + 3D on the same page can't clash.
function CONFIG_SLEEP(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

// Cart prices (cart.js / products/<handle>.js) are in the customer's currency (Shopify Markets),
// while the configured price is in the store currency. These convert before comparing.
function mozCartCents(storePrice) {
    const v = Number(storePrice) || 0;
    if (window.MozCurrency && window.MozCurrency.cartCents) return window.MozCurrency.cartCents(v);
    const c = window.Shopify && window.Shopify.currency;
    const r = c && Number(c.rate) > 0 ? Number(c.rate) : 1;
    return Math.round(v * r * 100);
}
function mozCartTolerance(cents) {
    if (window.MozCurrency && window.MozCurrency.cartTolerance) return window.MozCurrency.cartTolerance(cents);
    const c = window.Shopify && window.Shopify.currency;
    const converted = c && Number(c.rate) > 0 && Math.abs(Number(c.rate) - 1) > 1e-9;
    return converted ? Math.max(1, Math.round(Math.abs(cents) * 0.5)) : 1;
}
function mozLineCents(item) { return item ? Number(item.final_price != null ? item.final_price : item.price) || 0 : 0; }
async function waitForVariantReady(routesRoot, variantId, expectedPrice) {
    const handle = (window.location.pathname.match(/\/products\/([^/?#]+)/) || [])[1];
    const want = mozCartCents(expectedPrice);
    if (!handle || !want) return;
    for (let attempt = 0; attempt < 12; attempt++) {
        try {
            const res = await fetch(routesRoot + 'products/' + handle + '.js?_=' + Date.now(), { cache: 'no-store' });
            if (res.ok) {
                const product = await res.json();
                const variant = (product.variants || []).find((v) => String(v.id) === String(variantId));
                if (variant && Math.abs(Number(variant.price) - want) <= mozCartTolerance(want)) return;
            }
        } catch (err) {
            /* keep waiting */
        }
        await CONFIG_SLEEP(800);
    }
}

function configLinePriceOk(item, want) {
    return !!item && Number(item.final_price != null ? item.final_price : item.price) >= want - mozCartTolerance(want);
}

async function configCartLines(routesRoot, variantId) {
    try {
        const cart = await (await fetch(routesRoot + 'cart.js', { cache: 'no-store' })).json();
        return (cart.items || []).filter((item) => String(item.variant_id) === String(variantId));
    } catch (err) {
        return null;
    }
}

async function configRemoveLines(routesRoot, lines) {
    for (const line of lines) {
        try {
            await fetch(routesRoot + 'cart/change.js', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: line.key, quantity: 0 })
            });
        } catch (err) {
            /* ignore */
        }
    }
}

async function configFreshSections(routesRoot, sectionIds) {
    if (!sectionIds.length) return undefined;
    try {
        return await (await fetch(routesRoot + '?sections=' + encodeURIComponent(sectionIds.join(',')), { cache: 'no-store' })).json();
    } catch (err) {
        return undefined;
    }
}

// ---------- Pricing proxy with retries (shared by all configurators) ----------
// The app proxy can briefly fail (Shopify API throttling, a cold server, a slow network). Instead of
// showing "Something went wrong" straight away, the call is retried a few times. Returns a
// Response-like object so the existing code (ok / json()) keeps working unchanged.
async function mozPricingFetch(url, opts) {
    let wantPrice = null;
    try { wantPrice = Number(JSON.parse(opts.body).price); } catch (e) { wantPrice = null; }
    let lastStatus = 0;
    let lastData = null;
    for (let attempt = 0; attempt < 4; attempt++) {
        try {
            const res = await fetch(url, Object.assign({}, opts, { cache: 'no-store' }));
            lastStatus = res.status;
            const text = await res.text();
            let data = null;
            try { data = JSON.parse(text); } catch (e) { data = null; }
            lastData = data;
            const priceOk = !data || data.price === undefined || wantPrice === null || Math.abs(Number(data.price) - Number(wantPrice.toFixed(2))) <= 0.005;
            if (res.ok && data && data.variantId && !data.error && priceOk) {
                return { ok: true, status: res.status, json: async () => data };
            }
            // A clear client error (bad request / not authorised) will not change on retry.
            if (res.status === 400 || res.status === 401 || res.status === 403) break;
        } catch (err) {
            lastStatus = 0;
        }
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
    }
    console.error('Mozemo pricing proxy failed after retries', lastStatus, lastData);
    return { ok: false, status: lastStatus, json: async () => (lastData || { error: 'Pricing sync failed' }) };
}

// Back / forward from checkout restores this page from the browser cache with an old cart drawer
// (e.g. "Your cart is empty"). Reload it so the cart always shows its real contents.
if (!window.__mozCartBfcacheFix) {
    window.__mozCartBfcacheFix = true;
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) window.location.reload();
    });
}


// Returns the add result (with up-to-date sections) once the line is in the cart at the
// configured price; throws when that can't be achieved.
async function addConfiguredLine(routesRoot, variantId, properties, sectionIds, isNewVariant, expectedPrice) {
    const want = mozCartCents(expectedPrice);
    if (isNewVariant) await waitForVariantReady(routesRoot, variantId, expectedPrice);

    for (let round = 0; round < 2; round++) {
        const addResult = await addItemToCartWithRetry(routesRoot, variantId, properties, sectionIds, isNewVariant ? 3 : 1);
        if (!want) return addResult;
        const added = Array.isArray(addResult && addResult.items)
            ? addResult.items.find((item) => String(item.variant_id) === String(variantId))
            : null;
        if (configLinePriceOk(added, want)) return await mozSettleSections(routesRoot, sectionIds, addResult, mozLineCents(added));

        // Line went in at the wrong price: give Shopify a moment to apply the real price.
        for (let check = 0; check < 6; check++) {
            await CONFIG_SLEEP(1000);
            const lines = await configCartLines(routesRoot, variantId);
            if (lines && lines.length && lines.every((line) => configLinePriceOk(line, want))) {
                addResult.sections = await configFreshSections(routesRoot, sectionIds);
                return addResult;
            }
        }

        // Still wrong: take the wrong-priced line(s) out and try once more.
        const lines = await configCartLines(routesRoot, variantId);
        if (lines && lines.length) await configRemoveLines(routesRoot, lines.filter((line) => !configLinePriceOk(line, want)));
        await waitForVariantReady(routesRoot, variantId, expectedPrice);
    }
    throw new Error('Configured price was not applied in the cart');
}

// Before the cart drawer opens: when the drawer drawn by the add still shows an old price (see
// mozSectionsShowPrice), fetch it again for a few seconds so the customer sees the right price
// straight away. Returns addResult (with the newer sections when they arrived in time).
async function mozSettleSections(routesRoot, sectionIds, addResult, cents) {
    if (!addResult || !sectionIds.length || !cents || mozSectionsShowPrice(addResult.sections, cents)) return addResult;
    for (let i = 0; i < 6; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        try {
            const fresh = await (await fetch(routesRoot + '?sections=' + encodeURIComponent(sectionIds.join(',')) + '&_=' + Date.now(), { cache: 'no-store' })).json();
            if (mozSectionsShowPrice(fresh, cents)) { addResult.sections = fresh; break; }
        } catch (err) {
            /* keep the sections from the add */
        }
    }
    return addResult;
}

// Does the theme's freshly rendered cart (sections HTML) show the configured price? Shopify can
// render the cart drawer from an older copy of a brand-new / just re-priced variant for a few
// seconds — the cart itself (cart.js, checkout) already has the right price, but the drawer
// would show $0.00. Looks for the amount in any usual money format (1,690.00 / 1690 / 1.690,00).
function mozSectionsShowPrice(sections, cents) {
    if (!sections || typeof sections !== 'object') return false;
    const html = Object.keys(sections).map((k) => String(sections[k] || '')).join(' ');
    if (!html) return false;
    const text = html.replace(/<[^>]*>/g, ' ');
    const whole = String(Math.floor(cents / 100));
    const dec = String(cents % 100).padStart(2, '0');
    const groups = [];
    for (let i = whole.length; i > 0; i -= 3) groups.unshift(whole.slice(Math.max(0, i - 3), i));
    const intPart = groups.join("[.,'\\s\\u00a0\\u202f]?");
    const decPart = dec === '00' ? '(?:[.,]00)?' : '[.,]' + dec;
    return new RegExp('(^|[^\\d])' + intPart + decPart + '(?![\\d])').test(text);
}

// A brand-new / just re-priced variant can show as $0.00 in the cart drawer for a few seconds
// while Shopify finishes setting it up (a refresh / checkout always shows the right price). Until
// the cart line has the configured price AND the theme's re-rendered cart shows it, keep checking
// (about 20 seconds); then redraw the theme's cart (drawer, totals, icon) with those sections.
async function syncCartLinePrice(routesRoot, variantId, expectedPrice, sectionIds, addResult, sourceId) {
    const want = mozCartCents(expectedPrice);
    if (!want) return;
    const lineOk = (item) => !!item && Number(item.final_price != null ? item.final_price : item.price) >= want - mozCartTolerance(want);
    const added = addResult && Array.isArray(addResult.items)
        ? addResult.items.find((item) => String(item.variant_id) === String(variantId))
        : null;
    // The cart drawer drawn by the add itself already shows the right price: nothing to fix.
    if (lineOk(added) && mozSectionsShowPrice(addResult && addResult.sections, mozLineCents(added))) return;

    const ATTEMPTS = 20;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 700 : 1000));
        let cart;
        try {
            cart = await (await fetch(routesRoot + 'cart.js', { cache: 'no-store' })).json();
        } catch (err) {
            continue;
        }
        const lines = (cart.items || []).filter((item) => String(item.variant_id) === String(variantId));
        if (!lines.length || !lines.every(lineOk)) continue;

        let sections;
        if (sectionIds.length) {
            try {
                sections = await (await fetch(routesRoot + '?sections=' + encodeURIComponent(sectionIds.join(',')) + '&_=' + Date.now(), { cache: 'no-store' })).json();
            } catch (err) {
                sections = undefined;
            }
            // Drawer still drawn with the old price: wait and fetch it again (last try: use it anyway).
            if (!mozSectionsShowPrice(sections, mozLineCents(lines[0])) && attempt < ATTEMPTS - 1) continue;
        }
        try {
            const themeEvents = await import('@theme/events');
            const UpdateEvent = themeEvents.CartUpdateEvent || themeEvents.CartAddEvent;
            // Not "product-form-component": itemCount is the cart's real total here, not an addition.
            document.dispatchEvent(new UpdateEvent({}, sourceId, {
                source: sourceId,
                itemCount: cart.item_count,
                sections
            }));
        } catch (themeEventError) {
            console.warn('Configurator: could not refresh the theme cart UI.', themeEventError);
        }
        document.dispatchEvent(new CustomEvent('cart:refresh'));
        return;
    }
}

// Admin "Show On": an entry with a list of configurator keys only shows where "neon" is listed.
// Empty = shown (previous behaviour).
function neonShowOn(item) {
    if (!item || typeof item !== 'object' || !item.so) return true;
    const keys = String(item.so).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    return !keys.length || keys.indexOf('neon') > -1;
}

// Shows a spinning loader inside the button next to the given text.
function setButtonLoadingText(button, text) {
    button.innerHTML = '<span class="neon-configurator__spinner"></span><span>' + text + '</span>';
}

// Shows a status message under the button, then clears it automatically after a few seconds.
function showTemporaryStatus(statusEl, text, durationMs) {
    if (!statusEl) return;
    statusEl.textContent = text;
    clearTimeout(statusEl._clearTimeoutId);
    statusEl._clearTimeoutId = setTimeout(() => {
        statusEl.textContent = '';
    }, durationMs);
}

// Builds Font cards + Quick Symbol buttons from compact JSON (instead of large repeated
// Liquid markup) — keeps the .liquid file's byte size well under the Theme App Extension's
// 100KB total limit while keeping everything fully dynamic from the same metaobject data.
function renderNeonFontsAndSymbols(root) {
    const fontsDataEl = root.querySelector('[data-neon-fonts-data]');
    const symbolsDataEl = root.querySelector('[data-neon-symbols-data]');
    const fontSelectEl = root.querySelector('[data-font-select]');
    const fontCardsEl = root.querySelector('[data-font-cards]');
    const fontPreviewEl = root.querySelector('[data-font-dropdown-preview]');
    const symbolButtonsEl = root.querySelector('[data-symbol-buttons]');

    if (fontsDataEl && fontSelectEl && fontCardsEl) {
        let fonts = [];
        try { fonts = (JSON.parse(fontsDataEl.textContent) || []).filter(neonShowOn); } catch (err) { console.error('Neon Configurator: failed to parse fonts JSON.', err); }
        fonts.forEach((font, i) => {
            const option = document.createElement('option');
            option.value = font.value;
            option.dataset.name = font.name;
            option.textContent = font.name;
            if (i === 0) option.selected = true;
            fontSelectEl.appendChild(option);

            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'neon-configurator__font-card' + (i === 0 ? ' is-selected' : '');
            card.dataset.fontValue = font.value;
            let inner = '';
            if (font.isNew) inner += '<span class="neon-configurator__font-card-badge">NEW</span>';
            inner += '<span class="neon-configurator__font-card-thumb">';
            inner += font.previewImage
                ? '<img src="' + font.previewImage + '" alt="' + font.name + '" width="100" height="40" loading="lazy">'
                : '<span class="neon-configurator__font-card-sample" style="font-family: ' + font.value + ';">Your Text</span>';
            inner += '</span><span class="neon-configurator__font-card-label">' + font.name + '</span>';
            card.innerHTML = inner;
            fontCardsEl.appendChild(card);
        });
        if (fontPreviewEl && fonts.length) {
            fontPreviewEl.textContent = fonts[0].name;
            fontPreviewEl.style.fontFamily = fonts[0].value;
        }
    }

    if (symbolsDataEl && symbolButtonsEl) {
        let symbols = [];
        try { symbols = (JSON.parse(symbolsDataEl.textContent) || []).filter(neonShowOn); } catch (err) { console.error('Neon Configurator: failed to parse symbols JSON.', err); }
        symbols.forEach((sym) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'neon-configurator__symbol-btn';
            btn.dataset.symbolUrl = sym.url;
            btn.dataset.symbolLabel = sym.label;
            btn.dataset.iconTransparentBg = sym.transparentBg ? 'true' : 'false';
            btn.title = sym.label;
            btn.setAttribute('aria-label', sym.label);
            btn.innerHTML = '<img src="' + sym.url + '" alt="' + sym.label + '" width="18" height="18" loading="lazy">';
            symbolButtonsEl.appendChild(btn);
        });
    }
}

// Re-orders a container's children by their data-sort-order (Admin "Sort Order"), because
// Liquid returns metaobjects in creation order, not sort order. Stable; blank = last.
function sortBySortOrder(container) {
    if (!container) return;
    const items = Array.from(container.children);
    items
        .map((el, idx) => ({ el, idx, so: Number(el.dataset.sortOrder) }))
        .map((x) => ({ ...x, so: Number.isFinite(x.so) ? x.so : 999999 }))
        .sort((a, b) => (a.so - b.so) || (a.idx - b.idx))
        .forEach((x) => container.appendChild(x.el));
}

// Size cards + preview dimensions are stored in cm (Admin "Sizes"); these convert them
// into whichever measurement unit tab (Admin "Size Units") the customer has selected.
// The lookup tables live inside the function on purpose: initAllNeonConfigurators() runs at
// the top of this file (before any top-level const below it is initialised), so a top-level
// const here would throw "Cannot access before initialization" and abort the whole init.
function neonFormatLength(cm, unit, separator) {
    const unitToCm = { cm: 1, mm: 0.1, inch: 2.54, in: 2.54, ft: 30.48 };
    const unitSuffix = { cm: 'cm', mm: 'mm', inch: 'in', in: 'in', ft: 'ft' };
    const u = String(unit || 'cm').toLowerCase();
    const value = Number(((Number(cm) || 0) / (unitToCm[u] || 1)).toFixed(1));
    return value + (separator || '') + (unitSuffix[u] || u);
}

// Rewrites every "<number>cm" inside an Admin size label (e.g. "Small - 40cm") into the
// selected unit, keeping the rest of the Admin-entered text untouched.
function neonConvertLabelUnits(label, unit) {
    return String(label || '').replace(/(\d+(?:\.\d+)?)\s*cm\b/gi, (_m, num) => neonFormatLength(parseFloat(num), unit));
}

// Decides the acrylic finish for a Backboard Colour option: clear / gloss / shiny / frosted.
// Admin "Finish Type" wins; otherwise auto-detected from the colour name.
function resolveBackboardFinish(option) {
    if (!option) return 'gloss';
    if (option.dataset.isClear === 'true') return 'clear';
    const explicit = (option.dataset.finish || '').trim().toLowerCase();
    if (['clear', 'gloss', 'shiny', 'frosted'].indexOf(explicit) > -1) return explicit;
    const label = (option.textContent || '').toLowerCase();
    if (label.indexOf('frost') > -1 || label.indexOf('matte') > -1) return 'frosted';
    if (label.indexOf('shiny') > -1 || label.indexOf('mirror') > -1 || label.indexOf('chrome') > -1) return 'shiny';
    return 'gloss';
}

// Builds the 4 SVG filters used for Cut Around / Cut to Letter / Acrylic Stand.
// Clear = thin grey outline with a faint glass tint. Gloss = reflective edge highlights.
// Shiny = mirror-like (two lights + sheen). Frosted = dull/matte with fine grain.
function buildBackboardFilters(blockId, hex, finish, fontSize) {

    // never gets clipped at the SVG filter's own bounding box.
    const fs = fontSize || 48;
    const outlineInner = Math.min(120, Math.max(10, fs * 0.30));
    const outlineOuter = outlineInner + Math.min(26, Math.max(3, fs * 0.07));
    const outlineRingTight = Math.min(18, Math.max(2, fs * 0.045));
    const fillRadiusLoose = Math.min(150, Math.max(16, fs * 0.42));
    const regionLoose = Math.min(140, Math.max(60, fs * 1.3));
    const regionTight = Math.min(110, Math.max(45, fs * 1.0));

    // Cut to Letter = true custom-fit contour (client request): instead of one big square
    // dilate (which made it look like a smaller Cut Around with boxy corners and large
    // unused areas), the mask is built in 3 steps, all relative to the current font size:
    //  1. Horizontal then vertical "closing" (dilate then erode by the same radius) —
    //     bridges word gaps (and the gap between lines of 2-line text) ONLY where both sides
    //     have ink, so the sign stays one connected piece without growing outward or
    //     filling the space above short letters. Two separate 1-D passes (not one 2-D box)
    //     so no small holes are left between lines.
    //  2. Small dilate — guarantees thin script strokes survive step 3.
    //  3. Gaussian blur + alpha threshold — rounded, smooth edge that follows each letter's
    //     contour at a tight, even margin (~0.08em) instead of square corners.
    const tightBridgeX = Math.min(60, Math.max(6, fs * 0.30));
    const tightBridgeY = Math.min(80, Math.max(6, fs * 0.5));
    const tightGrow = Math.min(24, Math.max(2, fs * 0.05));
    const tightBlur = Math.min(12, Math.max(1.5, fs * 0.035));
    const tightMask = (result) =>
        '<feMorphology in="SourceAlpha" operator="dilate" radius="' + tightBridgeX + ' 1" result="tbDilX"/>' +
        '<feMorphology in="tbDilX" operator="erode" radius="' + tightBridgeX + ' 1" result="tbClosedX"/>' +
        '<feMorphology in="tbClosedX" operator="dilate" radius="1 ' + tightBridgeY + '" result="tbDilY"/>' +
        '<feMorphology in="tbDilY" operator="erode" radius="1 ' + tightBridgeY + '" result="tbClosed"/>' +
        '<feMorphology in="tbClosed" operator="dilate" radius="' + tightGrow + '" result="tbGrown"/>' +
        '<feGaussianBlur in="tbGrown" stdDeviation="' + tightBlur + '" result="tbBlur"/>' +
        '<feComponentTransfer in="tbBlur" result="' + result + '"><feFuncA type="linear" slope="8" intercept="-2"/></feComponentTransfer>';
    const dilateMask = (radius, result) =>
        '<feMorphology in="SourceAlpha" operator="dilate" radius="' + radius + '" result="' + result + '"/>';

    const region = (p) => 'x="-' + p + '%" y="-' + p + '%" width="' + (100 + p * 2) + '%" height="' + (100 + p * 2) + '%"';

    const outline = (id, innerMask, outerMask, p) =>
        '<filter id="' + id + '" ' + region(p) + ' color-interpolation-filters="sRGB">' +
        innerMask + outerMask +
        '<feComposite in="outer" in2="inner" operator="out" result="ring"/>' +
        '<feFlood flood-color="#9a9a9a" result="ringFlood"/>' +
        '<feComposite in="ringFlood" in2="ring" operator="in" result="ringColour"/>' +
        '<feFlood flood-color="#ffffff" flood-opacity="0.07" result="tint"/>' +
        '<feComposite in="tint" in2="inner" operator="in" result="tintIn"/>' +
        '<feMerge><feMergeNode in="tintIn"/><feMergeNode in="ringColour"/></feMerge>' +
        '</filter>';

    const fill = (id, shapeMask, p) => {
        let s = '<filter id="' + id + '" ' + region(p) + ' color-interpolation-filters="sRGB">' +
            shapeMask +
            '<feFlood flood-color="' + hex + '" result="col"/>' +
            '<feComposite in="col" in2="shape" operator="in" result="base"/>';

        if (finish === 'frosted') {
            s += '<feFlood flood-color="#ffffff" flood-opacity="0.10" result="sheen"/>' +
                '<feComposite in="sheen" in2="shape" operator="in" result="sheenIn"/>' +
                '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="noise"/>' +
                '<feColorMatrix in="noise" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.6 -0.12" result="grain"/>' +
                '<feComposite in="grain" in2="shape" operator="in" result="grainIn"/>' +
                '<feMerge><feMergeNode in="base"/><feMergeNode in="sheenIn"/><feMergeNode in="grainIn"/></feMerge>';
        } else {
            // GLOSS + SHINY: realistic metallic/acrylic sheen using the SAME recipe already
            // proven on the CSS-driven Rectangle/Open Box backboards (soft-light highlight +
            // multiply shadow, via diagonal gradient bands) — now reproduced inside the SVG
            // filter so Cut Around / Cut to Letter / Acrylic Stand get an identical,
            // hue-preserving look. The previous feSpecularLighting + "arithmetic add" approach
            // washed most of the interior toward white, leaving only the dilated edge/ring
            // showing the true colour (the client's "gold only on the border" bug) and made
            // the overall shape look flat. soft-light/multiply can only ever subtly
            // lighten/darken — they can never wash the base colour out — so Gold (or any
            // colour) now stays visible and solid across the WHOLE filled shape, with a
            // gentle, premium-looking sheen on top.
            const isShiny = finish === 'shiny';
            const hlStops = isShiny
                ? "<stop offset='0%25' stop-color='white' stop-opacity='0'/><stop offset='14%25' stop-color='white' stop-opacity='0.55'/><stop offset='28%25' stop-color='white' stop-opacity='0'/><stop offset='45%25' stop-color='white' stop-opacity='0'/><stop offset='60%25' stop-color='white' stop-opacity='0.45'/><stop offset='76%25' stop-color='white' stop-opacity='0'/><stop offset='92%25' stop-color='white' stop-opacity='0.3'/>"
                : "<stop offset='0%25' stop-color='white' stop-opacity='0.5'/><stop offset='32%25' stop-color='white' stop-opacity='0.06'/><stop offset='55%25' stop-color='white' stop-opacity='0'/>";
            const shStops = isShiny
                ? "<stop offset='0%25' stop-color='black' stop-opacity='0.4'/><stop offset='14%25' stop-color='black' stop-opacity='0'/><stop offset='28%25' stop-color='black' stop-opacity='0.3'/><stop offset='45%25' stop-color='black' stop-opacity='0.5'/><stop offset='60%25' stop-color='black' stop-opacity='0'/><stop offset='76%25' stop-color='black' stop-opacity='0.35'/><stop offset='100%25' stop-color='black' stop-opacity='0.25'/>"
                : "<stop offset='45%25' stop-color='black' stop-opacity='0'/><stop offset='78%25' stop-color='black' stop-opacity='0.28'/><stop offset='100%25' stop-color='black' stop-opacity='0.5'/>";
            const svgGrad = (stops, gid) =>
                "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'>" +
                "<defs><linearGradient id='" + gid + "' x1='0%25' y1='0%25' x2='90%25' y2='100%25'>" + stops + "</linearGradient></defs>" +
                "<rect width='100' height='100' fill='url(%23" + gid + ")'/></svg>";

            s += '<feImage href="' + svgGrad(hlStops, 'h') + '" result="hlImg" preserveAspectRatio="none"/>' +
                '<feComposite in="hlImg" in2="shape" operator="in" result="hlIn"/>' +
                '<feBlend in="base" in2="hlIn" mode="soft-light" result="lit"/>' +
                '<feImage href="' + svgGrad(shStops, 's') + '" result="shImg" preserveAspectRatio="none"/>' +
                '<feComposite in="shImg" in2="shape" operator="in" result="shIn"/>' +
                '<feBlend in="lit" in2="shIn" mode="multiply"/>';
        }

        return s + '</filter>';
    };

    return outline('moz-outline-loose-' + blockId, dilateMask(outlineInner, 'inner'), dilateMask(outlineOuter, 'outer'), regionLoose) +
        outline('moz-outline-tight-' + blockId, tightMask('inner'),
            '<feMorphology in="inner" operator="dilate" radius="' + outlineRingTight + '" result="outer"/>', regionTight) +
        fill('moz-solid-fill-loose-' + blockId, dilateMask(fillRadiusLoose, 'shape'), regionLoose) +
        fill('moz-solid-fill-tight-' + blockId, tightMask('shape'), regionTight);
}

// Builds Colour swatches, Backboard Colour/Style options, Size cards, and Add-ons from
// compact JSON instead of large repeated Liquid markup — same purpose as
// renderNeonFontsAndSymbols above, needed to stay under the extension's 100KB Liquid cap.
function renderNeonDynamicOptions(root) {
    const coloursDataEl = root.querySelector('[data-neon-colours-data]');
    const swatchesEl = root.querySelector('[data-colour-swatches]');
    const colourNameLabelEl = root.querySelector('[data-colour-name-label]');
    if (coloursDataEl && swatchesEl) {
        let colours = [];
        try { colours = (JSON.parse(coloursDataEl.textContent) || []).filter(neonShowOn); } catch (err) { console.error('Neon Configurator: failed to parse colours JSON.', err); }
        // Show colours in Admin "Sort Order" (ascending). Colours without a sort order go last,
        // keeping their original relative order (stable tiebreak on original index).
        colours = colours
            .map((c, idx) => ({ c, idx, so: (typeof c.sortOrder === 'number' && isFinite(c.sortOrder)) ? c.sortOrder : null }))
            .sort((a, b) => {
                if (a.so === null && b.so === null) return a.idx - b.idx;
                if (a.so === null) return 1;
                if (b.so === null) return -1;
                return (a.so - b.so) || (a.idx - b.idx);
            })
            .map((x) => x.c);
        colours.forEach((c, i) => {
            const item = document.createElement('div');
            item.className = 'neon-configurator__swatch-item';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'neon-configurator__swatch' + (i === 0 ? ' is-selected' : '');
            btn.style.backgroundColor = c.hex;
            btn.dataset.colourHex = c.hex;
            btn.dataset.colourPrice = c.price;
            btn.dataset.colourName = c.name;
            btn.title = c.name;
            btn.setAttribute('aria-label', c.name);
            item.appendChild(btn);
            if (typeof c.sortOrder === 'number' && isFinite(c.sortOrder)) {
                const numSpan = document.createElement('span');
                numSpan.className = 'neon-configurator__swatch-number';
                numSpan.textContent = c.sortOrder;
                item.appendChild(numSpan);
            }
            const nameSpan = document.createElement('span');
            nameSpan.className = 'neon-configurator__swatch-name';
            nameSpan.textContent = c.name;
            item.appendChild(nameSpan);
            swatchesEl.appendChild(item);
        });
        if (colourNameLabelEl && colours.length) {
            colourNameLabelEl.textContent = 'Selected: ' + colours[0].name;
        }
    }

    const backboardColoursDataEl = root.querySelector('[data-neon-backboard-colours-data]');
    const backboardColourSelectEl = root.querySelector('[data-backboard-colour-select]');
    if (backboardColoursDataEl && backboardColourSelectEl) {
        let bColours = [];
        try { bColours = (JSON.parse(backboardColoursDataEl.textContent) || []).filter(neonShowOn); } catch (err) { console.error('Neon Configurator: failed to parse backboard colours JSON.', err); }
        let defaultLabel = null;
        let minSort = Infinity;
        bColours.forEach((c) => { if (c.sortOrder < minSort) { minSort = c.sortOrder; defaultLabel = c.label; } });
        bColours.forEach((c) => {
            const option = document.createElement('option');
            option.value = c.label;
            option.dataset.price = c.price;
            option.dataset.hex = c.hex;
            option.dataset.isClear = c.isClear ? 'true' : 'false';
            option.dataset.finish = c.finish;
            option.dataset.sortOrder = c.sortOrder;
            option.textContent = c.label;
            if (c.label === defaultLabel) option.selected = true;
            backboardColourSelectEl.appendChild(option);
        });
    }

    const sizesDataEl = root.querySelector('[data-neon-sizes-data]');
    const sizeCardsEl = root.querySelector('[data-size-cards]');
    const sizeSelectEl = root.querySelector('[data-size-select]');
    if (sizesDataEl && sizeCardsEl && sizeSelectEl) {
        let sizes = [];
        try { sizes = (JSON.parse(sizesDataEl.textContent) || []).filter(neonShowOn); } catch (err) { console.error('Neon Configurator: failed to parse sizes JSON.', err); }
        let defaultWidth = null;
        let minSort = Infinity;
        sizes.forEach((s) => { if (s.sortOrder < minSort) { minSort = s.sortOrder; defaultWidth = s.width; } });
        sizes.forEach((s) => {
            const isDefault = s.width === defaultWidth;
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'neon-configurator__size-card' + (isDefault ? ' is-selected' : '');
            card.dataset.sortOrder = s.sortOrder;
            card.dataset.sizeWidth = s.width;
            card.dataset.sizeLabel = s.label;
            let inner = '';
            if (s.badge) inner += '<span class="neon-configurator__size-card-badge">' + s.badge + '</span>';
            inner += '<span class="neon-configurator__size-card-label" data-size-card-label>' + s.label + '</span>';
            inner += '<span class="neon-configurator__size-card-price">' + mozMoney(s.price, false, '$' + s.price) + '</span>';
            inner += '<span class="neon-configurator__size-card-meta" data-size-card-meta>Length: ' + s.width + 'cm</span>';
            card.innerHTML = inner;
            sizeCardsEl.appendChild(card);

            const option = document.createElement('option');
            option.value = s.width;
            option.dataset.price = s.price;
            option.dataset.height = s.height;
            option.dataset.sortOrder = s.sortOrder;
            option.textContent = s.label;
            if (isDefault) option.selected = true;
            sizeSelectEl.appendChild(option);
        });
    }

    const stylesDataEl = root.querySelector('[data-neon-backboard-styles-data]');
    const styleCardsEl = root.querySelector('[data-backboard-style-cards]');
    const styleSelectEl = root.querySelector('[data-backboard-style-select]');
    if (stylesDataEl && styleCardsEl && styleSelectEl) {
        let styles = [];
        try { styles = (JSON.parse(stylesDataEl.textContent) || []).filter(neonShowOn); } catch (err) { console.error('Neon Configurator: failed to parse backboard styles JSON.', err); }
        let defaultLabel = null;
        let minSort = Infinity;
        styles.forEach((s) => { if (s.sortOrder < minSort) { minSort = s.sortOrder; defaultLabel = s.label; } });
        styles.forEach((s) => {
            const isDefault = s.label === defaultLabel;
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'neon-configurator__style-card' + (isDefault ? ' is-selected' : '');
            card.dataset.sortOrder = s.sortOrder;
            card.dataset.styleLabel = s.label;
            const thumb = s.previewImage
                ? '<img src="' + s.previewImage + '" alt="' + s.label + '" width="80" height="60" loading="lazy">'
                : '<span class="neon-configurator__style-card-fallback" data-shape-fallback="' + s.shape + '">Hello</span>';
            card.innerHTML = '<span class="neon-configurator__style-card-thumb">' + thumb + '</span>' +
                '<span class="neon-configurator__style-card-label">' + s.label + '</span>' +
                '<span class="neon-configurator__style-card-price">' + (s.price ? mozMoney(s.price, true, '+$' + s.price) : 'FREE') + '</span>';
            styleCardsEl.appendChild(card);

            const option = document.createElement('option');
            option.value = s.label;
            option.dataset.price = s.price;
            option.dataset.shape = s.shape;
            option.dataset.sortOrder = s.sortOrder;
            option.dataset.shelfImage = s.shelfImage || '';
            option.textContent = s.label;
            if (isDefault) option.selected = true;
            styleSelectEl.appendChild(option);
        });
    }

    const addonsDataEl = root.querySelector('[data-neon-addons-data]');
    const optionalField = root.querySelector('[data-optional-addons-field]');
    const optionalList = root.querySelector('[data-optional-addons-list]');
    const includedListEl = root.querySelector('[data-included-list]');
    if (addonsDataEl) {
        let addons = [];
        try { addons = (JSON.parse(addonsDataEl.textContent) || []).filter(neonShowOn); } catch (err) { console.error('Neon Configurator: failed to parse addons JSON.', err); }
        const paidAddons = addons.filter((a) => !a.isFree);
        const freeAddons = addons.filter((a) => a.isFree);

        if (paidAddons.length && optionalField && optionalList) {
            optionalField.hidden = false;
            paidAddons.forEach((a) => {
                const label = document.createElement('label');
                label.className = 'neon-configurator__checkbox-row';
                label.innerHTML = '<input type="checkbox" data-addon-checkbox data-addon-label="' + a.label + '" data-price="' + a.price + '"><span>' + a.label + ' (' + mozMoney(a.price, true, '+$' + a.price) + ')</span>';
                optionalList.appendChild(label);
            });
        }

        if (includedListEl) {
            freeAddons.forEach((a) => {
                const li = document.createElement('li');
                li.textContent = a.label;
                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.setAttribute('data-addon-checkbox', '');
                cb.dataset.addonLabel = a.label;
                cb.dataset.price = a.price;
                cb.checked = true;
                cb.disabled = true;
                cb.hidden = true;
                li.appendChild(cb);
                includedListEl.appendChild(li);
            });
        }
    }
}

// Measures the theme's sticky/fixed header (stuck position + height) so the preview can sit
// exactly below it instead of hiding its top part under the header. Returns 0 if none found.
function detectStickyHeaderHeight() {
    const selectors = 'header, header-component, .header-wrapper, .shopify-section-group-header-group, [id*="header" i]';
    let maxBottom = 0;
    document.querySelectorAll(selectors).forEach((el) => {
        if (el.closest('.neon-configurator')) return;
        const cs = window.getComputedStyle(el);
        if (cs.position !== 'sticky' && cs.position !== 'fixed') return;
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const height = el.getBoundingClientRect().height;
        if (height <= 0 || height > window.innerHeight / 2) return;
        const stuckTop = parseFloat(cs.top) || 0;
        maxBottom = Math.max(maxBottom, stuckTop + height);
    });
    return Math.round(maxBottom);
}

// Only runs when "Auto-detect sticky header height" is ON in the block settings.
// When OFF, the manual "Sticky header height" setting (set in Liquid) is used as-is.
function setupAutoHeaderOffset(root) {
    if (root.dataset.autoHeaderOffset !== 'true') return;
    const apply = () => {
        root.style.setProperty('--moz-header-offset', detectStickyHeaderHeight() + 'px');
    };
    apply();
    window.addEventListener('load', apply);
    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(apply, 150);
    });
}

// Absolute URL for order properties ("//cdn..." and "/products/..." become full links).
function neonAbsUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (u.indexOf('//') === 0) return 'https:' + u;
    if (u.charAt(0) === '/') return window.location.origin + u;
    return u;
}

// Ready-made design products (block setting "Mode" = Ready-made design): the product's own image
// is the design, so only the options are shown next to the theme's product gallery. Text, font,
// quick symbols and colour effect are hidden. Colour starts on "As shown in image", with the neon
// colour list below it and a note for where the colour should change. Returns null for custom signs.
// Ready-made product layout (gallery + title + live price around the options panel).
function neonLoadReadyMade(assetBase, cb) {
    if (window.MozReadyMade) { cb(window.MozReadyMade); return; }
    if (!assetBase) return;
    (window.__mozRmQueue = window.__mozRmQueue || []).push(cb);
    if (window.__mozRmLoading) return;
    window.__mozRmLoading = true;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = assetBase + 'moz-ready-made.css';
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src = assetBase + 'moz-ready-made.js';
    js.async = true;
    document.head.appendChild(js);
}

function setupNeonReadyMade(root) {
    if (!root.hasAttribute('data-rm')) return null;
    root.classList.add('is-ready-made');
    const rm = {
        img: neonAbsUrl(root.dataset.rm),
        title: root.dataset.rmTitle || '',
        url: neonAbsUrl(root.dataset.rmUrl),
        aspect: 0,
        notes: null,
        // true while "As shown in image" is the selected colour
        asShown() {
            const sel = root.querySelector('[data-colour-swatches] .neon-configurator__swatch.is-selected');
            return !sel || sel.dataset.rmDefault === 'true';
        },
        colourName() {
            const sel = root.querySelector('[data-colour-swatches] .neon-configurator__swatch.is-selected');
            return sel ? String(sel.dataset.colourName || '').trim() : 'As shown in image';
        }
    };
    // Real width : height of the design, for the blueprint height.
    if (rm.img) {
        const probe = new Image();
        probe.onload = () => { if (probe.naturalWidth && probe.naturalHeight) rm.aspect = probe.naturalWidth / probe.naturalHeight; };
        probe.src = rm.img;
    }
    ['[data-text-input]', '[data-font-select]', '[data-symbol-buttons]', '[data-effect-modes]'].forEach((sel) => {
        const node = root.querySelector(sel);
        const field = node && node.closest('.neon-configurator__field');
        if (field) field.setAttribute('data-rm-hide', '');
    });

    const colourField = root.querySelector('[data-colour-field]');
    const swatchesEl = root.querySelector('[data-colour-swatches]');
    if (colourField && swatchesEl) {
        swatchesEl.querySelectorAll('.neon-configurator__swatch').forEach((b) => b.classList.remove('is-selected'));
        const item = document.createElement('div');
        item.className = 'neon-configurator__swatch-item';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'neon-configurator__swatch neon-configurator__swatch--as-shown is-selected';
        btn.dataset.colourHex = '#ffffff';
        btn.dataset.colourPrice = '0';
        btn.dataset.colourName = 'As shown in image';
        btn.dataset.rmDefault = 'true';
        btn.title = 'As shown in image';
        btn.setAttribute('aria-label', 'As shown in image');
        if (rm.img) btn.style.backgroundImage = 'url("' + rm.img.replace(/"/g, '%22') + '")';
        item.appendChild(btn);
        const name = document.createElement('span');
        name.className = 'neon-configurator__swatch-name';
        name.textContent = 'As shown in image';
        item.appendChild(name);
        swatchesEl.insertBefore(item, swatchesEl.firstChild);
        const nameLabel = root.querySelector('[data-colour-name-label]');
        if (nameLabel) nameLabel.textContent = 'Selected: As shown in image';

        const label = document.createElement('label');
        label.className = 'neon-configurator__label';
        label.textContent = '1. Neon Colour';
        const hint = document.createElement('p');
        hint.className = 'neon-configurator__rm-hint';
        hint.textContent = 'Keep the colours shown in the image, or choose a neon colour and tell us where to use it.';
        colourField.insertBefore(hint, colourField.firstChild);
        colourField.insertBefore(label, colourField.firstChild);

        const notesWrap = document.createElement('div');
        notesWrap.className = 'neon-configurator__rm-notes';
        notesWrap.hidden = true;
        const notesLabel = document.createElement('label');
        notesLabel.className = 'neon-configurator__label';
        notesLabel.textContent = 'Where should we change the neon colour?';
        const notes = document.createElement('textarea');
        notes.className = 'neon-configurator__text-input neon-configurator__text-input--textarea';
        notes.rows = 3;
        notes.maxLength = 500;
        notes.placeholder = 'Example: Make the word "Coffee" blue and keep everything else as shown.';
        notesLabel.htmlFor = notes.id = 'neon-rm-notes-' + (root.dataset.blockId || Math.random().toString(36).slice(2));
        notesWrap.appendChild(notesLabel);
        notesWrap.appendChild(notes);
        colourField.appendChild(notesWrap);
        rm.notes = notes;
        // Swatch buttons handle their own click first; this runs after (bubbling).
        swatchesEl.addEventListener('click', () => { notesWrap.hidden = rm.asShown(); });
    }

    // Visible steps numbered 1, 2, 3...; the power adapter step is the plug choice.
    const power = root.querySelector('[data-power-adapter-select]');
    const powerLabel = power && power.closest('.neon-configurator__field') && power.closest('.neon-configurator__field').querySelector('.neon-configurator__label');
    if (powerLabel) powerLabel.textContent = '0. Plug / Power Adapter';
    let n = 0;
    root.querySelectorAll('.neon-configurator__panel .neon-configurator__label').forEach((l) => {
        if (l.closest('[data-rm-hide]') || !/^\d+\.\s/.test(l.textContent.trim())) return;
        n += 1;
        l.textContent = l.textContent.trim().replace(/^\d+\.\s*/, n + '. ');
    });
    neonLoadReadyMade(NEON_ASSET_BASE, (api) => api.mount(root, { kind: 'neon', img: rm.img, title: rm.title, url: rm.url, total: '[data-total-price]' }));
    return rm;
}

function initConfigurator(root) {
    renderNeonFontsAndSymbols(root);
    renderNeonDynamicOptions(root);
    const readyMade = setupNeonReadyMade(root);
    // Admin "Sort Order" drives the on-screen order (first item = default).
    sortBySortOrder(root.querySelector('[data-backboard-style-cards]'));
    sortBySortOrder(root.querySelector('[data-backboard-style-select]'));
    sortBySortOrder(root.querySelector('[data-backboard-colour-select]'));
    sortBySortOrder(root.querySelector('[data-unit-tabs]'));
    sortBySortOrder(root.querySelector('[data-effect-modes]'));
    sortBySortOrder(root.querySelector('[data-size-cards]'));
    sortBySortOrder(root.querySelector('[data-size-select]'));
    (function sortPowerAdapter() {
        const select = root.querySelector('[data-power-adapter-select]');
        if (!select) return;
        sortBySortOrder(select);
        // Default to the first option in the Admin-defined "most popular first" order
        // (e.g. Australia, then USA) after reordering.
        select.selectedIndex = 0;
    })();
    const textFlex = root.querySelector('[data-text-flex]');
    const textInput = root.querySelector('[data-text-input]');
    const fontSelect = root.querySelector('[data-font-select]');
    const fontCards = root.querySelectorAll('[data-font-cards] .neon-configurator__font-card');
    const fontDropdownTrigger = root.querySelector('[data-font-dropdown-trigger]');
    const fontDropdownPanel = root.querySelector('[data-font-dropdown-panel]');
    const fontDropdownPreview = root.querySelector('[data-font-dropdown-preview]');
    const symbolDropdownTrigger = root.querySelector('[data-symbol-dropdown-trigger]');
    const symbolDropdownPanel = root.querySelector('[data-symbol-dropdown-panel]');
    const symbolDropdownPreview = root.querySelector('[data-symbol-dropdown-preview]');
    const symbolPositionRadios = root.querySelectorAll('[data-symbol-position-radio]');
    const contentFlex = root.querySelector('[data-content-flex]');
    const shapeText = root.querySelector('[data-shape-text]');
    const shapeIcons = root.querySelector('[data-shape-icons]');
    const sizeCards = root.querySelectorAll('[data-size-cards] .neon-configurator__size-card');
    const oversizedNotice = root.querySelector('[data-oversized-notice]');
    const outdoorWarningModal = root.querySelector('[data-outdoor-warning-modal]');
    const outdoorWarningCloseBtn = root.querySelector('[data-outdoor-warning-close]');
    let outdoorUnavailableShown = false;

    // Outdoor acrylic neon only fits 60cm+. Indoor (flex neon) works at every size.
    function isOutdoorAllowed() { return currentWidthCm >= 60; }

    function updateOutdoorAvailability() {
        const allowed = isOutdoorAllowed();
        neonTypeCards.forEach((card) => {
            if (card.dataset.neonTypeKey === 'outdoor') {
                card.disabled = !allowed;
                card.classList.toggle('is-disabled', !allowed);
            }
        });
        if (allowed) {
            outdoorUnavailableShown = false;
            return;
        }
        if (currentNeonType === 'outdoor') {
            const indoorCard = Array.from(neonTypeCards).find((c) => c.dataset.neonTypeKey === 'indoor');
            if (indoorCard) {
                neonTypeCards.forEach((c) => c.classList.remove('is-selected'));
                indoorCard.classList.add('is-selected');
                currentNeonType = 'indoor';
                currentNeonTypePrice = parseFloat(indoorCard.dataset.neonTypePrice) || 0;
                updateOutdoorThicknessVisibility();
                updateSizeFieldsVisibility();
                calculateTotal();
            }
            if (outdoorWarningModal && !outdoorUnavailableShown) {
                outdoorWarningModal.hidden = false;
                outdoorUnavailableShown = true;
            }
        }
    }
    if (outdoorWarningCloseBtn && outdoorWarningModal) {
        outdoorWarningCloseBtn.addEventListener('click', () => { outdoorWarningModal.hidden = true; });
    }
    const includedPowerAdapterLi = root.querySelector('[data-included-power-adapter]');
    let currentSymbolPosition = 'left';
    const swatches = root.querySelectorAll('[data-colour-swatches] .neon-configurator__swatch');
    const colourNameLabel = root.querySelector('[data-colour-name-label]');
    const sizeSelect = root.querySelector('[data-size-select]');
    const backboardStyleSelect = root.querySelector('[data-backboard-style-select]');
    const backboardStyleCards = root.querySelectorAll('[data-backboard-style-cards] .neon-configurator__style-card');
    const backboardColourSelect = root.querySelector('[data-backboard-colour-select]');
    const backboardColourCardsEl = root.querySelector('[data-backboard-colour-cards]');
    const addonCheckboxes = root.querySelectorAll('[data-addon-checkbox]');
    const totalPriceEl = root.querySelector('[data-total-price]');
    const previewInner = root.querySelector('[data-preview-inner]');
    const shapeSource = root.querySelector('[data-shape-source]');
    const backboardDefs = root.querySelector('[data-backboard-defs]');
    let shapeFilterValue = 'none';
    // State for applyShapeFilter() (declared up here so any early call is safe).
    let shapeFilterFlip = false;
    let shapeFilterSignature = '';
    const textWrap = root.querySelector('[data-text-wrap]');
    const BACKBOARD_SOLID_SHAPES = ['rectangle', 'open-box', 'acrylic-stand-middle'];
    const previewStage = root.querySelector('[data-preview-stage]');
    const widthLabel = root.querySelector('[data-width-label]');
    const heightLabel = root.querySelector('[data-height-label]');
    const widthDimLine = root.querySelector('.neon-configurator__dim-line--width');
    const heightDimLine = root.querySelector('.neon-configurator__dim-line--height');
    const powerToggle = root.querySelector('[data-power-toggle]');
    const powerLabel = root.querySelector('[data-power-label]');
    const measurementsToggle = root.querySelector('[data-measurements-toggle]');
    const measurementsLabel = root.querySelector('[data-measurements-label]');
    const wallpaperToggle = root.querySelector('[data-wallpaper-toggle]');
    const wallpaperLabel = root.querySelector('[data-wallpaper-label]');
    const unitTabsEl = root.querySelector('[data-unit-tabs]');
    const unitTabs = root.querySelectorAll('[data-unit-tab]');
    // Default unit = first tab in Admin sort order (already sorted above).
    let currentUnit = unitTabs.length ? (unitTabs[0].dataset.unit || 'cm') : 'cm';
    const rotationSlider = root.querySelector('[data-rotation-slider]');
    const rotationValueLabel = root.querySelector('[data-rotation-value]');
    const effectModeRadios = root.querySelectorAll('[data-effect-mode-radio]');
    const colourField = root.querySelector('[data-colour-field]');
    // Read whichever radio is actually checked in the DOM — not just the first one in loop order —
    // so JS state always matches what the customer visually sees.
    const initiallyCheckedRadio = root.querySelector('[data-effect-mode-radio]:checked');
    let currentEffectMode = initiallyCheckedRadio ? initiallyCheckedRadio.value : (effectModeRadios.length ? effectModeRadios[0].value : 'single');
    let letterColours = [];
    let iconColours = [];
    const symbolButtons = root.querySelectorAll('[data-symbol-buttons] .neon-configurator__symbol-btn');
    const iconsContainer = root.querySelector('[data-preview-icons]');
    let selectedSymbols = [];
    const previewBox = root.querySelector('[data-preview-box]');
    const bgThumbs = root.querySelectorAll('[data-bg-thumbs] .neon-configurator__bg-thumb');
    let selectedColourHex = swatches.length ? swatches[0].dataset.colourHex : '#ffffff';
    let selectedColourPrice = swatches.length ? parseFloat(swatches[0].dataset.colourPrice) || 0 : 0;
    let currentTotal = 0;
    let currentWidthCm = 0;
    let currentHeightCm = 0;
    const BACKBOARD_SHAPES = ['rectangle', 'cut-around', 'cut-to-letter', 'naked', 'open-box', 'acrylic-stand-middle'];

    const powerAdapterSelect = root.querySelector('[data-power-adapter-select]');
    const addToCartBtn = root.querySelector('[data-add-to-cart]');
    const addToCartStatus = root.querySelector('[data-add-to-cart-status]');
    let textRotation = 0;

    // --- Installation Option + Booking ---
    const installRadios = root.querySelectorAll('[data-install-radio]');
    const installBooking = root.querySelector('[data-install-booking]');
    const installDateInput = root.querySelector('[data-install-date]');
    const installTimeSelect = root.querySelector('[data-install-time]');
    const installAddressInput = root.querySelector('[data-install-address]');
    let installationSelected = false;
    let installationPrice = 0;

    function populateInstallTimeSlots() {
        if (!installTimeSelect || !installBooking) return;
        const earliest = installBooking.dataset.earliestTime || '10:00';
        const latest = installBooking.dataset.latestTime || '17:00';
        const interval = parseInt(installBooking.dataset.slotInterval, 10) || 60;

        const [startH, startM] = earliest.split(':').map(Number);
        const [endH, endM] = latest.split(':').map(Number);
        const startMinutes = startH * 60 + startM;
        const endMinutes = endH * 60 + endM;

        installTimeSelect.innerHTML = '';
        for (let m = startMinutes; m <= endMinutes; m += interval) {
            const h24 = Math.floor(m / 60);
            const mm = m % 60;
            const period = h24 >= 12 ? 'PM' : 'AM';
            const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
            const label = h12 + ':' + String(mm).padStart(2, '0') + ' ' + period;
            const option = document.createElement('option');
            option.value = label;
            option.textContent = label;
            installTimeSelect.appendChild(option);
        }
    }

    function setInstallMinDate() {
        if (!installDateInput || !installBooking) return;
        const leadDays = parseInt(installBooking.dataset.minLeadDays, 10) || 14;
        const minDate = new Date();
        minDate.setDate(minDate.getDate() + leadDays);
        const isoMin = minDate.toISOString().split('T')[0];
        installDateInput.min = isoMin;
        if (!installDateInput.value) installDateInput.value = isoMin;
    }

    installRadios.forEach((radio) => {
        radio.addEventListener('change', () => {
            installationSelected = radio.value === 'yes';
            installationPrice = installationSelected ? (parseFloat(radio.dataset.installPrice) || 0) : 0;
            if (installBooking) installBooking.hidden = !installationSelected;
            if (installationSelected) {
                setInstallMinDate();
                if (installTimeSelect && !installTimeSelect.options.length) populateInstallTimeSlots();
            }
            calculateTotal();
        });
    });

    if (installBooking) populateInstallTimeSlots();

    // Shared booking module (installation-booking.js): address/100km check, live slot
    // availability and slot holds. Null if the module didn't load — the original
    // installation behaviour above then keeps working unchanged.
    const installCtrl = (installBooking && window.MozemoInstall) ? window.MozemoInstall.attach(root) : null;

    // --- Neon Type (Indoor/Outdoor) + Outdoor Thickness + Size Visibility ---
    const neonTypeCards = root.querySelectorAll('[data-neon-type-cards] .neon-configurator__neon-type-card');
    const outdoorThicknessField = root.querySelector('[data-outdoor-thickness-field]');
    const outdoorThicknessSelect = root.querySelector('[data-outdoor-thickness-select]');
    const sizeVisibilityFields = root.querySelectorAll('[data-size-field]');
    const initiallySelectedNeonTypeCard = Array.from(neonTypeCards).find((c) => c.classList.contains('is-selected'));
    let currentNeonType = initiallySelectedNeonTypeCard ? initiallySelectedNeonTypeCard.dataset.neonTypeKey : 'indoor';
    let currentNeonTypePrice = initiallySelectedNeonTypeCard ? (parseFloat(initiallySelectedNeonTypeCard.dataset.neonTypePrice) || 0) : 0;

    function updateOutdoorThicknessVisibility() {
        if (!outdoorThicknessField) return;
        outdoorThicknessField.hidden = currentNeonType !== 'outdoor';
    }

    function updateSizeFieldsVisibility() {
        sizeVisibilityFields.forEach((field) => {
            const attr = currentNeonType === 'outdoor' ? 'visibleOutdoor' : 'visibleIndoor';
            const isVisible = field.dataset[attr] !== 'false';
            field.hidden = !isVisible;
        });
    }

    function selectNeonType(card) {
        if (card.dataset.neonTypeKey === 'outdoor' && !isOutdoorAllowed()) {
            if (outdoorWarningModal) outdoorWarningModal.hidden = false;
            return;
        }
        neonTypeCards.forEach((c) => c.classList.remove('is-selected'));
        card.classList.add('is-selected');
        currentNeonType = card.dataset.neonTypeKey;
        currentNeonTypePrice = parseFloat(card.dataset.neonTypePrice) || 0;
        updateOutdoorThicknessVisibility();
        updateSizeFieldsVisibility();
        calculateTotal();
    }

    neonTypeCards.forEach((card) => {
        card.addEventListener('click', () => selectNeonType(card));
    });

    if (outdoorThicknessSelect) {
        outdoorThicknessSelect.addEventListener('change', calculateTotal);
    }

    const selectionBox = root.querySelector('[data-selection-box]');
    let groupOffsetX = 0;
    let groupOffsetY = 0;
    let letterOffsets = [];
    let letterScales = [];
    let groupScale = 1;
    let baseFontSize = 48;
    let selectedLetterIndex = null;
    // Keeps Quick Symbol icon size proportional to the current text size — same ratio as
    // the original fixed 48px font / 42px icon default — so icons scale up/down together
    // with Choose Size / the custom slider / whole-group resize, instead of staying fixed.
    const ICON_SIZE_RATIO = 42 / 48;
    function updateIconSize() {
        const size = Math.max(16, baseFontSize * groupScale * ICON_SIZE_RATIO);
        root.style.setProperty('--neon-icon-size', size + 'px');
    }

    // 'letter' | 'icon' | null — tracks which system currently owns the shared selection box
    let activeSelectionKind = null;
    let iconOffsets = [];
    let iconScales = [];
    let iconGroupScale = 1;
    let selectedIconIndex = null;

    const letterPopup = root.querySelector('[data-letter-popup]');
    const letterPopupTitle = root.querySelector('[data-letter-popup-title]');
    const letterPopupSwatches = root.querySelector('[data-letter-popup-swatches]');
    let activeLetterIndex = null;
    let activeLetterSpan = null;
    let activeIconIndex = null;
    let activeIconSpan = null;

    function showColourJumpPin(targetEl) {
        if (!targetEl || !previewInner) return;
        const innerRect = previewInner.getBoundingClientRect();
        const elRect = targetEl.getBoundingClientRect();
        const pin = document.createElement('span');
        pin.className = 'neon-configurator__colour-pin';
        pin.textContent = '📍';
        pin.style.left = (elRect.left - innerRect.left + elRect.width / 2) + 'px';
        pin.style.top = (elRect.top - innerRect.top - 22) + 'px';
        previewInner.appendChild(pin);
        setTimeout(() => { pin.remove(); }, 550);
    }

    function closeLetterPopup() {
        if (letterPopup) letterPopup.hidden = true;
        activeLetterIndex = null;
        activeLetterSpan = null;
        activeIconIndex = null;
        activeIconSpan = null;
    }

    function openLetterPopup(index, span, ch) {
        if (!letterPopup || !letterPopupSwatches || !previewStage) return;
        activeLetterIndex = index;
        activeLetterSpan = span;

        if (letterPopupTitle) {
            letterPopupTitle.textContent = 'Set colour for ' + ch;
        }

        const hexList = swatches.length ? Array.from(swatches).map((s) => s.dataset.colourHex) : ['#ffffff'];
        letterPopupSwatches.innerHTML = '';
        hexList.forEach((hex) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'neon-configurator__letter-popup-swatch';
            btn.style.backgroundColor = hex;
            if (letterColours[index] === hex) btn.classList.add('is-selected');
            btn.addEventListener('click', (event) => {
                event.stopPropagation();
                letterColours[index] = hex;
                if (activeLetterSpan) {
                    activeLetterSpan.style.color = hex;
                    showColourJumpPin(activeLetterSpan);
                }
                closeLetterPopup();
            });
            letterPopupSwatches.appendChild(btn);
        });

        const stageRect = previewStage.getBoundingClientRect();
        const letterRect = span.getBoundingClientRect();
        letterPopup.style.left = (letterRect.left - stageRect.left + letterRect.width / 2) + 'px';
        letterPopup.style.top = (letterRect.top - stageRect.top) + 'px';
        letterPopup.hidden = false;
    }

    // Same shared popup, used when Multicoloured Text is active and the customer clicks a
    // Quick Symbol icon instead of a letter — lets each symbol also get its own colour.
    function openIconColourPopup(index, span) {
        if (!letterPopup || !letterPopupSwatches || !previewStage) return;
        activeLetterIndex = null;
        activeLetterSpan = null;
        activeIconIndex = index;
        activeIconSpan = span;

        if (letterPopupTitle) {
            letterPopupTitle.textContent = 'Set colour for symbol';
        }

        const hexList = swatches.length ? Array.from(swatches).map((s) => s.dataset.colourHex) : ['#ffffff'];
        letterPopupSwatches.innerHTML = '';
        hexList.forEach((hex) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'neon-configurator__letter-popup-swatch';
            btn.style.backgroundColor = hex;
            if (iconColours[index] === hex) btn.classList.add('is-selected');
            btn.addEventListener('click', (event) => {
                event.stopPropagation();
                iconColours[index] = hex;
                if (activeIconSpan) {
                    activeIconSpan.style.color = hex;
                    showColourJumpPin(activeIconSpan);
                }
                closeLetterPopup();
            });
            letterPopupSwatches.appendChild(btn);
        });

        const stageRect = previewStage.getBoundingClientRect();
        const iconRect = span.getBoundingClientRect();
        letterPopup.style.left = (iconRect.left - stageRect.left + iconRect.width / 2) + 'px';
        letterPopup.style.top = (iconRect.top - stageRect.top) + 'px';
        letterPopup.hidden = false;
    }

    document.addEventListener('click', (event) => {
        if (!letterPopup || letterPopup.hidden) return;
        if (letterPopup.contains(event.target)) return;
        if (activeLetterSpan && activeLetterSpan.contains(event.target)) return;
        if (activeIconSpan && activeIconSpan.contains(event.target)) return;
        closeLetterPopup();
    });

    function computeLetterTransform(i) {
        const off = letterOffsets[i] || { x: 0, y: 0 };
        const scale = letterScales[i] || 1;
        return 'translate(' + (groupOffsetX + off.x) + 'px, ' + (groupOffsetY + off.y) + 'px) scale(' + scale + ')';
    }

    function applyLetterTransform(span, i) {
        const transformStr = computeLetterTransform(i);
        span.style.transform = transformStr;
        // Keep the hidden shape-source clone's matching letter perfectly aligned —
        // same index, same transform — so the outline always hugs the real letter's
        // exact position, even after dragging/resizing an individual letter.
        if (shapeText && shapeText.children[i]) {
            shapeText.children[i].style.transform = transformStr;
        }
    }

    function hideSelectionBox() {
        if (selectionBox) selectionBox.hidden = true;
        if (textFlex) {
            textFlex.querySelectorAll('.neon-configurator__letter').forEach((s) => s.classList.remove('is-selected'));
        }
        if (iconsContainer) {
            iconsContainer.querySelectorAll('.neon-configurator__preview-icon').forEach((s) => s.classList.remove('is-selected'));
        }
        activeSelectionKind = null;
    }

    function showSelectionBoxAround(el) {
        if (!selectionBox || !previewInner || !el) return;
        // Positioned relative to previewInner, NOT previewStage — selectionBox is a direct
        // DOM child of previewInner (its real containing block, since previewInner has
        // position:relative). Using a different, non-parent ancestor here was what produced
        // the fixed offset between the box and the actually-clicked letter/icon.
        const innerRect = previewInner.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        selectionBox.style.left = (elRect.left - innerRect.left - 6) + 'px';
        selectionBox.style.top = (elRect.top - innerRect.top - 6) + 'px';
        selectionBox.style.width = (elRect.width + 12) + 'px';
        selectionBox.style.height = (elRect.height + 12) + 'px';
        selectionBox.hidden = false;
    }

    function selectLetter(index) {
        hideSelectionBox();
        activeSelectionKind = 'letter';
        selectedLetterIndex = index;
        textFlex.querySelectorAll('.neon-configurator__letter').forEach((s) => {
            s.classList.toggle('is-selected', Number(s.dataset.letterIndex) === index);
        });
        const target = textFlex.querySelector('[data-letter-index="' + index + '"]');
        showSelectionBoxAround(target);
    }

    function selectGroup() {
        hideSelectionBox();
        activeSelectionKind = 'letter';
        selectedLetterIndex = null;
        showSelectionBoxAround(textFlex);
    }

    function applyIconTransform(span, i) {
        const off = iconOffsets[i] || { x: 0, y: 0 };
        const scale = iconScales[i] || 1;
        span.style.transform = 'translate(' + off.x + 'px, ' + off.y + 'px) scale(' + scale + ')';
    }

    function updateIconsContainerTransform() {
        if (!iconsContainer) return;
        iconsContainer.style.transform = 'rotate(' + textRotation + 'deg) scale(' + iconGroupScale + ')';
    }

    function selectIcon(index) {
        hideSelectionBox();
        activeSelectionKind = 'icon';
        selectedIconIndex = index;
        iconsContainer.querySelectorAll('.neon-configurator__preview-icon').forEach((s) => {
            s.classList.toggle('is-selected', Number(s.dataset.iconIndex) === index);
        });
        const target = iconsContainer.querySelector('[data-icon-index="' + index + '"]');
        showSelectionBoxAround(target);
    }


























    function attachIconDrag(span, i) {
        let startX = 0;
        let startY = 0;
        let startOffX = 0;
        let startOffY = 0;
        let moved = false;

        span.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            event.stopPropagation();
            span.setPointerCapture(event.pointerId);
            moved = false;
            const off = iconOffsets[i] || { x: 0, y: 0 };
            startOffX = off.x;
            startOffY = off.y;
            startX = event.clientX;
            startY = event.clientY;
        });

        span.addEventListener('pointermove', () => {
            // "Move Sign" removed per client request — icons stay fixed.
            return;
        });

        span.addEventListener('pointerup', (event) => {
            if (span.hasPointerCapture(event.pointerId)) span.releasePointerCapture(event.pointerId);
            if (!moved) {
                if (currentEffectMode === 'multicolour') {
                    openIconColourPopup(i, span);
                    return;
                }
                selectIcon(i);
            }
        });
    }

    function attachLetterDrag(span, i, ch) {
        let startX = 0;
        let startY = 0;
        let startOffX = 0;
        let startOffY = 0;
        let moved = false;
        let draggingWholeGroup = false;

        span.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            event.stopPropagation();
            span.setPointerCapture(event.pointerId);
            moved = false;
            draggingWholeGroup = selectedLetterIndex !== i;
            startX = event.clientX;
            startY = event.clientY;
            if (draggingWholeGroup) {
                startOffX = groupOffsetX;
                startOffY = groupOffsetY;
            } else {
                const off = letterOffsets[i] || { x: 0, y: 0 };
                startOffX = off.x;
                startOffY = off.y;
            }
        });

        span.addEventListener('pointermove', () => {
            // "Move Sign" removed per client request — letters stay fixed; dragging no
            // longer repositions anything. Click (pointerup below, moved===false) still
            // opens the Multicoloured Text colour popup as before.
            return;
        });

        span.addEventListener('pointerup', (event) => {
            if (span.hasPointerCapture(event.pointerId)) span.releasePointerCapture(event.pointerId);
            if (!moved) {
                if (currentEffectMode === 'multicolour') {
                    openLetterPopup(i, span, ch);
                    return;
                }
                if (selectedLetterIndex === i) {
                    selectGroup();
                } else {
                    selectLetter(i);
                }
            }
        });
    }

    function renderLetters() {
        if (!textFlex) return;
        const value = textInput.value.trim() || 'Your Text';

        if (letterOffsets.length !== value.length) {
            letterOffsets = value.split('').map(() => ({ x: 0, y: 0 }));
            letterScales = value.split('').map(() => 1);
            letterColours = value.split('').map((_, i) => letterColours[i] || (swatches.length ? swatches[0].dataset.colourHex : '#ffffff'));
            selectedLetterIndex = null;
        }

        textFlex.innerHTML = '';
        if (shapeText) shapeText.innerHTML = '';

        value.split('').forEach((ch, i) => {
            const span = document.createElement('span');
            span.className = 'neon-configurator__letter';
            span.textContent = ch === ' ' ? '\u00A0' : ch;
            span.dataset.letterIndex = i;
            span.style.color = currentEffectMode === 'multicolour' ? letterColours[i] : '';
            applyLetterTransform(span, i);
            attachLetterDrag(span, i, ch);
            textFlex.appendChild(span);

            if (shapeText) {
                const shapeSpan = document.createElement('span');
                shapeSpan.className = 'neon-configurator__shape-letter';
                shapeSpan.textContent = ch === ' ' ? '\u00A0' : ch;
                shapeSpan.style.transform = computeLetterTransform(i);
                shapeText.appendChild(shapeSpan);
            }
        });

        hideSelectionBox();
        closeLetterPopup();
        syncShapeSourceStyle();
    }

    function updatePreviewText() {
        renderLetters();
        updateBackboardPanel();
    }

    function updatePreviewFont() {
        if (textFlex) textFlex.style.fontFamily = fontSelect.value;
        syncShapeSourceStyle();
        updateBackboardPanel();
    }

    function updatePreviewTransform() {
        // Rotating the shared wrapper (text-wrap) rotates BOTH the real text and the hidden
        // outline clone together as one unit — simpler and guaranteed in sync.
        if (textWrap) textWrap.style.transform = 'rotate(' + textRotation + 'deg)';
        updateIconsContainerTransform();
    }

    // Keeps the hidden shape-source clone's font/size in sync with the REAL text — purely so
    // the outline always hugs the customer's actual current text/font/size. The clone's WIDTH
    // is no longer copied manually here: it lives inside .neon-configurator__text-wrap (CSS
    // Grid), which forces shape-source and text-flex to always share the identical rendered
    // width automatically — this is what guarantees identical text wrapping between the two
    // (fixes ghost/misaligned outline on wrapped multi-line text). Fully dynamic: called
    // automatically whenever text, font, size, or scale changes.
    function syncShapeSourceStyle() {
        if (!shapeText) return;
        shapeText.style.fontFamily = fontSelect.value;
        shapeText.style.fontSize = (baseFontSize * groupScale) + 'px';
    }

    // The backboard copy (shape-source) is absolutely positioned exactly over the REAL text box,
    // with the identical pixel width, so both always wrap into the same lines (any text length,
    // spaces included). It no longer takes part in the grid sizing.
    function syncShapeSourceBox() {
        if (!shapeSource || !contentFlex || !textWrap) return;
        const c = contentFlex.getBoundingClientRect();
        const w = textWrap.getBoundingClientRect();
        if (!c.width) return;
        shapeSource.style.width = c.width + 'px';
        shapeSource.style.left = (c.left - w.left) + 'px';
        shapeSource.style.top = (c.top - w.top) + 'px';
    }

    // Re-applies the SVG filter so the browser recomputes it against the current layout.
    // Some browsers cache an SVG filter's region against the element's PREVIOUS size, so
    // whenever the backboard box, the filter or its definitions change, the `filter` value
    // is switched between two visually identical forms (`url(#id)` and
    // `url(#id) opacity(1)`). A changed value forces a fresh filter computation in the SAME
    // frame. The old approach (filter -> 'none', then re-apply on the next frame) painted
    // frames with no backboard at all and rendered the heavy filter twice per change,
    // which made size changes blink and lag. Nothing relevant changed -> nothing is done,
    // so unrelated updates (price, options, etc.) never re-run the filter.
    function applyShapeFilter() {
        if (!shapeSource) return;
        if (shapeFilterValue === 'none') {
            shapeSource.style.filter = 'none';
            shapeFilterSignature = '';
            return;
        }
        const signature = shapeFilterValue + '|' + (backboardDefs ? backboardDefs.dataset.key : '') +
            '|' + shapeSource.style.width + '|' + shapeSource.offsetHeight;
        if (signature === shapeFilterSignature && shapeSource.style.filter) return;
        shapeFilterSignature = signature;
        shapeFilterFlip = !shapeFilterFlip;
        shapeSource.style.filter = shapeFilterFlip ? shapeFilterValue + ' opacity(1)' : shapeFilterValue;
    }

    // ResizeObserver callbacks run after layout but BEFORE paint, so re-syncing the
    // backboard box here lands in the same frame as the text change (no one-frame lag and
    // no extra filter render). shape-source is absolutely positioned, so resizing it can
    // never resize contentFlex again (no observer loop).
    function setupShapeSourceObserver() {
        if (!contentFlex || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => {
            syncShapeSourceBox();
            applyShapeFilter();
        });
        ro.observe(contentFlex);
    }

    function updateRotationLabel() {
        if (rotationValueLabel) rotationValueLabel.textContent = textRotation + '°';
    }

    if (previewInner) {
        previewInner.addEventListener('pointerdown', (event) => {
            if (event.target === previewInner || event.target === textFlex || event.target === textWrap) {
                selectGroup();
            }
        });
        document.addEventListener('pointerdown', (event) => {
            if (!previewInner.contains(event.target)) {
                hideSelectionBox();
            }
        });
    }

    function attachResizeHandles() {
        if (!selectionBox) return;
        const handles = selectionBox.querySelectorAll('[data-resize-handle]');
        handles.forEach((handle) => {
            handle.addEventListener('pointerdown', (event) => {
                event.preventDefault();
                event.stopPropagation();
                handle.setPointerCapture(event.pointerId);

                const boxRect = selectionBox.getBoundingClientRect();
                const centerX = boxRect.left + boxRect.width / 2;
                const centerY = boxRect.top + boxRect.height / 2;
                const startDist = Math.hypot(event.clientX - centerX, event.clientY - centerY) || 1;
                const startScale = activeSelectionKind === 'icon'
                    ? (selectedIconIndex !== null ? (iconScales[selectedIconIndex] || 1) : iconGroupScale)
                    : (selectedLetterIndex !== null ? (letterScales[selectedLetterIndex] || 1) : groupScale);

                const onMove = (moveEvent) => {
                    const dist = Math.hypot(moveEvent.clientX - centerX, moveEvent.clientY - centerY) || 1;
                    const factor = dist / startDist;
                    const newScale = Math.min(3, Math.max(0.3, startScale * factor));

                    if (activeSelectionKind === 'icon') {
                        if (selectedIconIndex !== null) {
                            iconScales[selectedIconIndex] = newScale;
                            const span = iconsContainer.querySelector('[data-icon-index="' + selectedIconIndex + '"]');
                            applyIconTransform(span, selectedIconIndex);
                            showSelectionBoxAround(span);
                        } else {
                            iconGroupScale = newScale;
                            updateIconsContainerTransform();
                            showSelectionBoxAround(iconsContainer);
                        }
                    } else if (selectedLetterIndex !== null) {
                        letterScales[selectedLetterIndex] = newScale;
                        const span = textFlex.querySelector('[data-letter-index="' + selectedLetterIndex + '"]');
                        applyLetterTransform(span, selectedLetterIndex);
                        showSelectionBoxAround(span);
                    } else {
                        groupScale = newScale;
                        if (textFlex) textFlex.style.fontSize = (baseFontSize * groupScale) + 'px';
                        showSelectionBoxAround(textFlex);
                        syncShapeSourceStyle();
                        updateIconSize();
                        updateBackboardPanel();
                    }
                };

                const onUp = (upEvent) => {
                    handle.releasePointerCapture(upEvent.pointerId);
                    handle.removeEventListener('pointermove', onMove);
                    handle.removeEventListener('pointerup', onUp);
                };

                handle.addEventListener('pointermove', onMove);
                handle.addEventListener('pointerup', onUp);
            });
        });
    }

    function updatePreviewColour() {
        if (currentEffectMode !== 'multicolour' && textFlex) {
            textFlex.style.color = selectedColourHex;
        }
        if (currentEffectMode !== 'multicolour' && iconsContainer) {
            iconsContainer.querySelectorAll('.neon-configurator__preview-icon').forEach((el) => {
                el.style.color = selectedColourHex;
            });
        }
    }

    function renderIcons() {
        if (!iconsContainer) return;

        if (iconOffsets.length !== selectedSymbols.length) {
            iconOffsets = selectedSymbols.map(() => ({ x: 0, y: 0 }));
            iconScales = selectedSymbols.map(() => 1);
            iconColours = selectedSymbols.map((_, i) => iconColours[i] || (swatches.length ? swatches[0].dataset.colourHex : '#ffffff'));
            selectedIconIndex = null;
        }

        iconsContainer.innerHTML = '';
        if (shapeIcons) shapeIcons.innerHTML = '';

        selectedSymbols.forEach((sym, i) => {
            const iconSpan = document.createElement('span');
            iconSpan.className = 'neon-configurator__preview-icon';
            iconSpan.dataset.iconIndex = i;
            iconSpan.style.webkitMaskImage = 'url("' + sym.url + '")';
            iconSpan.style.maskImage = 'url("' + sym.url + '")';
            iconSpan.style.color = currentEffectMode === 'multicolour' ? (iconColours[i] || selectedColourHex) : selectedColourHex;
            iconSpan.title = sym.label;
            applyIconTransform(iconSpan, i);
            attachIconDrag(iconSpan, i);
            iconsContainer.appendChild(iconSpan);

            // Mirror into shape-icons (solid black, no glow/mask-position offset) so the
            // backboard outline/fill silhouette also wraps around the icons, not just text.
            if (shapeIcons) {
                const shapeIconSpan = document.createElement('span');
                shapeIconSpan.className = 'neon-configurator__preview-icon';
                shapeIconSpan.style.webkitMaskImage = 'url("' + sym.url + '")';
                shapeIconSpan.style.maskImage = 'url("' + sym.url + '")';
                shapeIconSpan.style.backgroundColor = '#050505';
                shapeIconSpan.style.filter = 'none';
                shapeIconSpan.style.transform = 'translate(' + (iconOffsets[i]?.x || 0) + 'px, ' + (iconOffsets[i]?.y || 0) + 'px) scale(' + (iconScales[i] || 1) + ')';
                shapeIcons.appendChild(shapeIconSpan);
            }
        });

        if (activeSelectionKind === 'icon') hideSelectionBox();
        updatePowerState();
        updateIconSize();
        updateBackboardPanel();
    }

    function updateSymbolPositionClass() {
        [contentFlex, shapeSource].forEach((el) => {
            if (!el) return;
            ['symbols-left', 'symbols-right', 'symbols-top', 'symbols-bottom'].forEach((cls) => el.classList.remove(cls));
            el.classList.add('symbols-' + currentSymbolPosition);
        });
    }

    symbolPositionRadios.forEach((radio) => {
        radio.addEventListener('change', () => {
            if (!radio.checked) return;
            currentSymbolPosition = radio.value;
            updateSymbolPositionClass();
        });
    });

    // ---- Fit the sign to the screen ----
    // sizeFontSize = font size from the chosen sign size (unchanged rule). It's designed for a
    // ~640px-wide sign area; on smaller screens / narrower preview areas the sign shrinks in
    // proportion (never below half), so it always sits nicely centred in the visible wallpaper
    // instead of crowding the panel. Visual only — order data uses the cm values.
    let sizeFontSize = baseFontSize;
    const FIT_REFERENCE_WIDTH = 640;

    function stageFitFactor() {
        if (!previewStage) return 1;
        const cs = getComputedStyle(previewStage);
        const availW = previewStage.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
        if (!(availW > 0)) return 1;
        return Math.min(1, Math.max(0.5, availW / FIT_REFERENCE_WIDTH));
    }

    function applyFittedFontSize() {
        baseFontSize = Math.max(18, sizeFontSize * stageFitFactor());
        if (textFlex) textFlex.style.fontSize = (baseFontSize * groupScale) + 'px';
    }

    // Screen / preview area resized: refit only (no size, price or option changes).
    let lastFitWidth = 0;
    function refitToStage() {
        if (!previewStage) return;
        const w = previewStage.clientWidth;
        if (!w || w === lastFitWidth) return;
        lastFitWidth = w;
        const before = baseFontSize;
        applyFittedFontSize();
        if (baseFontSize === before) return;
        syncShapeSourceStyle();
        updateIconSize();
        updateBackboardPanel();
        updateDimensionLines();
    }

    if (previewStage && typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(refitToStage).observe(previewStage);
    }

    function updatePreviewScale() {
        // The selected size card (via the hidden size select) is the only size source.
        // Sizes are stored in cm; currentUnit only changes how they are displayed.
        const sizeOption = sizeSelect.options[sizeSelect.selectedIndex];
        const widthValue = parseFloat(sizeOption?.value) || 60;
        const heightValue = parseFloat(sizeOption?.dataset.height) || Math.round(widthValue / 2.6);

        // Non-linear (sqrt-based) scaling instead of a flat multiplier: keeps very small
        // sizes (e.g. 40cm) readable in the preview — the client flagged 40cm text as too
        // tiny to read — while still growing sensibly for large signs without the text
        // becoming huge relative to the fixed-size preview stage.
        sizeFontSize = Math.min(130, Math.max(34, Math.sqrt(widthValue) * 6.3));
        applyFittedFontSize();
        syncShapeSourceStyle();
        updateIconSize();

        if (widthLabel) {
            widthLabel.textContent = neonFormatLength(widthValue, currentUnit, ' ');
        }
        if (heightLabel) {
            heightLabel.textContent = neonFormatLength(heightValue, currentUnit, ' ');
        }

        // The manufacturer blueprint PDF always expects width/height in centimetres,
        // regardless of which display unit the customer selected.
        currentWidthCm = Math.round(widthValue * 10) / 10;
        currentHeightCm = Math.round(heightValue * 10) / 10;

        if (oversizedNotice) oversizedNotice.hidden = currentWidthCm <= 200;
        updateBackboardPanel();
        updateOutdoorAvailability();
    }

    // Keeps the Width/Height dimension lines hugging the ACTUAL rendered sign box
    // (previewInner) instead of a fixed CSS position — so the width line grows/shrinks
    // exactly with the customer's real text length (including after wrapping to a new
    // line), and the height line reflects the real rendered height instead of a fixed
    // oversized line. Driven by a ResizeObserver on previewInner so it stays correct
    // automatically for every cause of a size change (typing, font, wrap, backboard
    // style/padding, size slider) without needing a manual call at every call site.
    function updateDimensionLines() {
        if (!previewStage || !previewInner) return;
        const stageRect = previewStage.getBoundingClientRect();
        const innerRect = previewInner.getBoundingClientRect();
        if (!innerRect.width || !innerRect.height) return;

        if (widthDimLine) {
            widthDimLine.style.left = (innerRect.left - stageRect.left) + 'px';
            widthDimLine.style.width = innerRect.width + 'px';
            widthDimLine.style.top = (innerRect.bottom - stageRect.top + 14) + 'px';
        }
        if (heightDimLine) {
            heightDimLine.style.top = (innerRect.top - stageRect.top) + 'px';
            heightDimLine.style.height = innerRect.height + 'px';
            heightDimLine.style.left = (innerRect.right - stageRect.left + 14) + 'px';
        }
    }

    let dimResizeObserver = null;
    function setupDimensionObserver() {
        if (!previewInner || typeof ResizeObserver === 'undefined') return;
        dimResizeObserver = new ResizeObserver(() => updateDimensionLines());
        dimResizeObserver.observe(previewInner);
        window.addEventListener('resize', updateDimensionLines);
    }

    let wallShelfEl = null;
    function ensureWallShelf() {
        if (wallShelfEl || !previewInner) return;
        wallShelfEl = document.createElement('div');
        wallShelfEl.className = 'neon-configurator__wall-shelf';
        wallShelfEl.setAttribute('aria-hidden', 'true');
        wallShelfEl.hidden = true;
        previewInner.appendChild(wallShelfEl);
    }

    function updateBackboardPanel() {
        if (!previewInner) return;

        const styleOption = backboardStyleSelect?.options[backboardStyleSelect.selectedIndex];
        const shape = styleOption?.dataset.shape || 'rectangle';

        BACKBOARD_SHAPES.forEach((s) => previewInner.classList.remove('backboard--' + s));
        previewInner.classList.add('backboard--' + shape);

        const colourOption = backboardColourSelect?.options[backboardColourSelect.selectedIndex];
        const hex = colourOption?.dataset.hex || '#e8e8e8';
        const isClear = colourOption?.dataset.isClear === 'true';

        // Clear/Transparent -> forced neutral grey outline (never the stored hex, so a
        // wrongly-entered admin colour on the "Clear" row can never show as bold/pink).
        // Any other colour -> its real hex, used for a SOLID filled backing.
        root.style.setProperty('--moz-backboard-color', isClear ? '#9a9a9a' : hex);
        previewInner.classList.toggle('is-solid-fill', !isClear && BACKBOARD_SOLID_SHAPES.includes(shape));

        const finish = resolveBackboardFinish(colourOption);
        ['clear', 'gloss', 'shiny', 'frosted'].forEach((f) => previewInner.classList.remove('finish--' + f));
        previewInner.classList.add('finish--' + finish);

        const blockId = root.dataset.blockId;
        // Rounded to the nearest 4px so tiny drag-resize movements don't rebuild the SVG
        // filter on every pointermove — only rebuilds when the size changes enough to
        // actually matter for how far the connecting shape needs to bridge.
        const currentFontSizePx = Math.round((baseFontSize * groupScale) / 4) * 4;
        // Lets the Acrylic Stand base block + floating shelf (CSS) scale with the sign size.
        previewInner.style.setProperty('--moz-stand-unit', currentFontSizePx + 'px');
        if (backboardDefs) {
            const defsHex = isClear ? '#9a9a9a' : hex;
            const defsKey = blockId + '|' + finish + '|' + defsHex + '|' + currentFontSizePx;
            if (backboardDefs.dataset.key !== defsKey) {
                backboardDefs.innerHTML = buildBackboardFilters(blockId, defsHex, finish, currentFontSizePx);
                backboardDefs.dataset.key = defsKey;
            }
        }
        let filterValue = 'none';
        let isActive = false;

        // The SVG outline/fill filter is ONLY for the shape-hugging styles (Cut Around, Cut
        // to Letter, Acrylic Stand). It must NEVER apply to Rectangle/Open Box/Naked, which
        // already render their own backboard entirely via CSS (border or solid background).
        // Previously `isClear` was checked BEFORE the shape, so selecting Clear Colour on
        // Rectangle also painted the Cut Around-style outline underneath it, making it look
        // like two backboard styles were selected at once.
        const isShapeHugging = shape === 'cut-around' || shape === 'cut-to-letter' || shape === 'acrylic-stand-middle';

        if (shape === 'naked' || !isShapeHugging) {
            filterValue = 'none';
            isActive = false;
        } else if (isClear) {
            // Thin outline only, hugging text + icons together.
            const filterId = shape === 'cut-to-letter' ? 'moz-outline-tight-' : 'moz-outline-loose-';
            filterValue = 'url(#' + filterId + blockId + ')';
            isActive = true;
        } else {
            // Solid coloured backing following the exact silhouette of text + icons.
            const fillId = shape === 'cut-to-letter' ? 'moz-solid-fill-tight-' : 'moz-solid-fill-loose-';
            filterValue = 'url(#' + fillId + blockId + ')';
            isActive = true;
        }

        shapeFilterValue = filterValue;
        if (shapeSource) {
            shapeSource.classList.toggle('is-active', isActive);
            shapeSource.style.display = isActive ? '' : 'none';
            syncShapeSourceBox();
            applyShapeFilter();
        }

        // Floating wood shelf under the sign — only for Acrylic Stand. The shelf shape is
        // CSS-built; the Admin-uploaded photo (Backboard Style -> Stand Shelf Photo), if any,
        // is passed as --moz-shelf-photo and used as the wood texture of its surfaces.
        ensureWallShelf();
        if (wallShelfEl) {
            const isStand = shape === 'acrylic-stand-middle';
            wallShelfEl.hidden = !isStand;
            const shelfUrl = styleOption?.dataset.shelfImage || '';
            if (isStand && shelfUrl) {
                wallShelfEl.style.setProperty('--moz-shelf-photo', "url('" + shelfUrl + "')");
            } else {
                wallShelfEl.style.removeProperty('--moz-shelf-photo');
            }
        }
    }

    function updatePowerState() {
        if (!previewInner) return;
        const isOn = !powerToggle || powerToggle.checked;
        previewInner.classList.toggle('is-off', !isOn);
        if (powerLabel) powerLabel.textContent = isOn ? 'LED On' : 'LED Off';

        // Defensive redundancy: also set glow directly via inline style on every
        // symbol icon currently in the preview, so the on/off difference is
        // guaranteed to apply immediately even for icons added after this toggle
        // was last changed (e.g. a symbol clicked while LED was already off).
        if (iconsContainer) {
            iconsContainer.querySelectorAll('.neon-configurator__preview-icon').forEach((el) => {
                if (isOn) {
                    // Written out explicitly (not just cleared to '') so the glow is
                    // GUARANTEED to render exactly like the text's glow, regardless
                    // of any other CSS on the page — inline styles set here always win.
                    // Same blur radii as the text's own text-shadow (5/15/30/60px).
                    el.style.filter = 'drop-shadow(0 0 5px #ffffff) drop-shadow(0 0 15px #ffffff) drop-shadow(0 0 30px currentColor) drop-shadow(0 0 60px currentColor)';
                    el.style.opacity = '1';
                } else {
                    // Off = plain colour only, no dimming — matches the text's off state exactly.
                    el.style.filter = 'none';
                    el.style.opacity = '1';
                }
            });
        }
    }

    // Measurements toggle: shows/hides the dimension lines and the selection box.
    function updateMeasurementsState() {
        if (!previewStage) return;
        const isOn = !measurementsToggle || measurementsToggle.checked;
        previewStage.classList.toggle('no-measurements', !isOn);
        if (measurementsLabel) measurementsLabel.textContent = isOn ? 'Measurements On' : 'Measurements Off';
        if (!isOn) hideSelectionBox();
    }

    // Wallpaper toggle: hides the selected background photo behind a clean, professional
    // gradient fallback. Toggling back ON restores the photo instantly — the inline
    // background-image set by applyDefaultBackground()/the bg-thumb clicks is never
    // removed, just visually overridden by CSS while this class is present.
    function updateWallpaperState() {
        if (!previewBox) return;
        const isOn = !wallpaperToggle || wallpaperToggle.checked;
        previewBox.classList.toggle('no-wallpaper', !isOn);
        // Content strip goes back to the dark default while the wallpaper is off.
        root.classList.toggle('moz-no-wallpaper', !isOn);
        if (wallpaperLabel) wallpaperLabel.textContent = isOn ? 'Wallpaper On' : 'Wallpaper Off';
    }

    function calculateTotal() {
        let total = 0;

        const sizeOption = sizeSelect.options[sizeSelect.selectedIndex];
        total += parseFloat(sizeOption?.dataset.price) || 0;

        total += selectedColourPrice;

        total += currentNeonTypePrice;
        if (currentNeonType === 'outdoor' && outdoorThicknessSelect) {
            const thicknessOption = outdoorThicknessSelect.options[outdoorThicknessSelect.selectedIndex];
            total += parseFloat(thicknessOption?.dataset.price) || 0;
        }

        const styleOption = backboardStyleSelect.options[backboardStyleSelect.selectedIndex];
        total += parseFloat(styleOption?.dataset.price) || 0;

        const backboardColourOption = backboardColourSelect.options[backboardColourSelect.selectedIndex];
        total += parseFloat(backboardColourOption?.dataset.price) || 0;

        addonCheckboxes.forEach((checkbox) => {
            if (checkbox.checked) {
                total += parseFloat(checkbox.dataset.price) || 0;
            }
        });

        const selectedEffectRadio = root.querySelector('[data-effect-mode-radio]:checked');
        total += parseFloat(selectedEffectRadio?.dataset.price) || 0;

        total += installationPrice;

        totalPriceEl.textContent = mozMoney(total, false, '$' + total.toFixed(2));
        currentTotal = total;
    }

    if (rotationSlider) {
        rotationSlider.addEventListener('input', () => {
            textRotation = Number(rotationSlider.value) || 0;
            updateRotationLabel();
            updatePreviewTransform();
        });
    }

    // attachResizeHandles(); // "Move Sign" / resize feature removed per client request.

    textInput.addEventListener('input', () => {
        updatePreviewText();
    });
    // The text field is now a <textarea> (2 lines tall, per client request) purely for a
    // more comfortable typing box — it should still behave as one line of neon text, so
    // Enter is swallowed instead of inserting a newline that would render as a broken
    // "letter" in the preview.
    textInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') event.preventDefault();
    });

    function syncFontCards() {
        const selectedValue = fontSelect.value;
        fontCards.forEach((card) => {
            card.classList.toggle('is-selected', card.dataset.fontValue === selectedValue);
        });
    }

    fontCards.forEach((card) => {
        card.addEventListener('click', () => {
            const value = card.dataset.fontValue;
            const options = Array.from(fontSelect.options);
            const matchIndex = options.findIndex((opt) => opt.value === value);
            if (matchIndex === -1) return;
            fontSelect.selectedIndex = matchIndex;
            fontSelect.dispatchEvent(new Event('change'));
            if (fontDropdownPanel) fontDropdownPanel.hidden = true;
            if (fontDropdownTrigger) fontDropdownTrigger.classList.remove('is-open');
        });
    });

    fontSelect.addEventListener('change', () => {
        updatePreviewFont();
        syncFontCards();
        const selectedOption = fontSelect.options[fontSelect.selectedIndex];
        if (fontDropdownPreview && selectedOption) {
            fontDropdownPreview.textContent = selectedOption.dataset.name || selectedOption.textContent.trim();
            fontDropdownPreview.style.fontFamily = fontSelect.value;
        }
    });

    if (fontDropdownTrigger && fontDropdownPanel) {
        fontDropdownTrigger.addEventListener('click', () => {
            const isOpen = !fontDropdownPanel.hidden;
            fontDropdownPanel.hidden = isOpen;
            fontDropdownTrigger.classList.toggle('is-open', !isOpen);
        });
    }

    // Quick Symbols are now always shown (client request — no dropdown), so the Liquid no
    // longer renders a trigger button and this toggle simply doesn't attach.
    if (symbolDropdownTrigger && symbolDropdownPanel) {
        symbolDropdownTrigger.addEventListener('click', () => {
            const isOpen = !symbolDropdownPanel.hidden;
            symbolDropdownPanel.hidden = isOpen;
            symbolDropdownTrigger.classList.toggle('is-open', !isOpen);
        });
    }

    swatches.forEach((swatch) => {
        swatch.addEventListener('click', () => {
            swatches.forEach((s) => s.classList.remove('is-selected'));
            swatch.classList.add('is-selected');
            selectedColourHex = swatch.dataset.colourHex;
            selectedColourPrice = parseFloat(swatch.dataset.colourPrice) || 0;
            colourNameLabel.textContent = swatch.dataset.colourName;
            updatePreviewColour();
            calculateTotal();
        });
    });

    [sizeSelect, backboardStyleSelect, backboardColourSelect].forEach((select) => {
        select.addEventListener('change', calculateTotal);
    });

    backboardStyleSelect.addEventListener('change', updateBackboardPanel);
    backboardColourSelect.addEventListener('change', updateBackboardPanel);
    buildBackboardColourCards();

    // Reference-site-style cards: name + price on the left, a realistic finish swatch on the
    // right, pink border when selected. The hidden <select> stays the single source of truth
    // for pricing/cart/preview — clicking a card just drives that select's value and change
    // event, so nothing about the pricing/preview logic changes.
    function buildBackboardColourCards() {
        if (!backboardColourSelect || !backboardColourCardsEl) return;
        backboardColourCardsEl.innerHTML = '';
        Array.from(backboardColourSelect.options).forEach((opt, i) => {
            const isClear = opt.dataset.isClear === 'true';
            const finish = isClear ? 'clear' : (opt.dataset.finish || 'gloss');
            const price = parseFloat(opt.dataset.price) || 0;

            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'neon-configurator__colour-card' + (opt.selected ? ' is-selected' : '');
            card.dataset.colourLabel = opt.value;
            card.title = opt.textContent.trim();
            card.setAttribute('aria-label', opt.textContent.trim());

            const info = document.createElement('span');
            info.className = 'neon-configurator__colour-card-info';
            const nameEl = document.createElement('span');
            nameEl.className = 'neon-configurator__colour-card-name';
            nameEl.textContent = opt.textContent.trim();
            const priceEl = document.createElement('span');
            priceEl.className = 'neon-configurator__colour-card-price';
            priceEl.textContent = price > 0 ? mozMoney(price, true, '+$' + price) : 'FREE';
            info.appendChild(nameEl);
            info.appendChild(priceEl);

            const swatch = document.createElement('span');
            swatch.className = 'neon-configurator__colour-card-swatch finish--' + finish;
            swatch.style.setProperty('--swatch-colour', isClear ? '#9a9a9a' : (opt.dataset.hex || '#888888'));

            card.appendChild(info);
            card.appendChild(swatch);

            card.addEventListener('click', () => {
                backboardColourSelect.selectedIndex = i;
                backboardColourSelect.dispatchEvent(new Event('change'));
                backboardColourCardsEl.querySelectorAll('.neon-configurator__colour-card').forEach((c) => c.classList.remove('is-selected'));
                card.classList.add('is-selected');
            });

            backboardColourCardsEl.appendChild(card);
        });
    }

    // Keep the visible cards in sync with the hidden select (single source of truth for pricing/cart)
    function syncBackboardStyleCards() {
        const selectedLabel = backboardStyleSelect.value;
        backboardStyleCards.forEach((card) => {
            card.classList.toggle('is-selected', card.dataset.styleLabel === selectedLabel);
        });
    }

    backboardStyleCards.forEach((card) => {
        card.addEventListener('click', () => {
            const label = card.dataset.styleLabel;
            const options = Array.from(backboardStyleSelect.options);
            const matchIndex = options.findIndex((opt) => opt.value === label);
            if (matchIndex === -1) return;
            backboardStyleSelect.selectedIndex = matchIndex;
            backboardStyleSelect.dispatchEvent(new Event('change'));
            syncBackboardStyleCards();
        });
    });

    backboardStyleSelect.addEventListener('change', syncBackboardStyleCards);

    sizeSelect.addEventListener('change', () => {
        updatePreviewScale();
        calculateTotal();
        syncSizeCards();
    });

    // --- Measurement unit tabs (above the size cards) ---
    // Display-only: converts the size card labels and preview dimension lines into the
    // chosen unit. The selected size, its price and the cm blueprint values are unchanged.
    function updateSizeCardUnits() {
        sizeCards.forEach((card) => {
            const labelEl = card.querySelector('[data-size-card-label]');
            const metaEl = card.querySelector('[data-size-card-meta]');
            if (labelEl) labelEl.textContent = neonConvertLabelUnits(card.dataset.sizeLabel, currentUnit);
            if (metaEl) metaEl.textContent = 'Length: ' + neonFormatLength(card.dataset.sizeWidth, currentUnit);
        });
    }

    function syncUnitTabs() {
        unitTabs.forEach((t) => t.classList.toggle('is-selected', (t.dataset.unit || 'cm') === currentUnit));
    }

    // A single unit has nothing to switch between, so the tab row is hidden.
    if (unitTabsEl) unitTabsEl.hidden = unitTabs.length < 2;

    unitTabs.forEach((tab) => {
        tab.addEventListener('click', () => {
            currentUnit = tab.dataset.unit || 'cm';
            syncUnitTabs();
            updateSizeCardUnits();
            updatePreviewScale();
        });
    });

    if (powerToggle) {
        powerToggle.addEventListener('change', updatePowerState);
    }
    if (measurementsToggle) {
        measurementsToggle.addEventListener('change', updateMeasurementsState);
    }
    if (wallpaperToggle) {
        wallpaperToggle.addEventListener('change', updateWallpaperState);
    }

    const multicolourInfo = root.querySelector('[data-multicolour-info]');

    effectModeRadios.forEach((radio) => {
        radio.addEventListener('change', () => {
            currentEffectMode = radio.value;
            previewInner.classList.remove('effect--rgb', 'effect--multicolour');
            if (currentEffectMode === 'rgb') previewInner.classList.add('effect--rgb');
            if (currentEffectMode === 'multicolour') previewInner.classList.add('effect--multicolour');
            if (colourField) {
                colourField.style.display = currentEffectMode === 'multicolour' ? 'none' : '';
            }
            if (multicolourInfo) multicolourInfo.hidden = currentEffectMode !== 'multicolour';
            updatePreviewText();
            updatePreviewColour();
            renderIcons();
            calculateTotal();
        });
    });


    function applyDefaultBackground() {
        if (previewBox && bgThumbs.length) {
            previewBox.style.backgroundImage = "url('" + bgThumbs[0].dataset.bgUrl + "')";
        }
    }


    bgThumbs.forEach((thumb) => {
        thumb.addEventListener('click', () => {
            bgThumbs.forEach((t) => t.classList.remove('is-selected'));
            thumb.classList.add('is-selected');
            if (previewBox) {
                previewBox.style.backgroundImage = "url('" + thumb.dataset.bgUrl + "')";
            }
            applyContentBgFor(thumb);
        });
    });

    // ---- Content background (reference-site look) ----
    // Desktop: the wallpaper fills only the preview area (left); the strip behind the options
    // panel gets a solid colour matching the wallpaper. Colour = Admin "Content Background
    // Colour" for that wallpaper, else picked automatically from the image's right-hand side
    // (the side that meets the panel). The image is drawn by .moz-split::before (CSS), which
    // inherits the preview's inline background-image, so the existing thumb/toggle code is unchanged.
    const contentBgCache = {};
    let contentBgRequest = 0;

    function setContentBg(colour) {
        if (colour) root.style.setProperty('--moz-content-bg', colour);
    }

    function sampleWallpaperColour(url) {
        return new Promise((resolve) => {
            if (!url) return resolve(null);
            if (contentBgCache[url]) return resolve(contentBgCache[url]);
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                try {
                    const w = 48;
                    const h = Math.max(1, Math.round(w * (img.naturalHeight / img.naturalWidth || 0.75)));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d', { willReadFrequently: true });
                    ctx.drawImage(img, 0, 0, w, h);
                    const startX = Math.floor(w * 0.66);
                    const data = ctx.getImageData(startX, 0, w - startX, h).data;
                    let r = 0, g = 0, b = 0, n = 0;
                    for (let i = 0; i < data.length; i += 4) {
                        if (data[i + 3] < 128) continue;
                        r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
                    }
                    if (!n) return resolve(null);
                    const colour = 'rgb(' + Math.round(r / n) + ', ' + Math.round(g / n) + ', ' + Math.round(b / n) + ')';
                    contentBgCache[url] = colour;
                    resolve(colour);
                } catch (err) {
                    // Cross-origin/tainted canvas: keep the current colour.
                    resolve(null);
                }
            };
            img.onerror = () => resolve(null);
            // A small rendition is plenty for an average colour.
            img.src = url + (url.indexOf('?') > -1 ? '&' : '?') + 'width=96';
        });
    }

    function applyContentBgFor(thumb) {
        if (!thumb) return;
        const requestId = ++contentBgRequest;
        const manual = (thumb.dataset.contentBg || '').trim();
        if (manual) {
            setContentBg(manual);
            return;
        }
        sampleWallpaperColour(thumb.dataset.bgUrl).then((colour) => {
            // Ignore a slow result if the customer already picked another wallpaper.
            if (requestId === contentBgRequest) setContentBg(colour);
        });
    }

    // Strip width = from just left of the panel to the preview's right edge (preview is 100vw).
    function updateContentStrip() {
        if (!previewBox) return;
        const panel = root.querySelector('.neon-configurator__panel');
        if (!panel || window.innerWidth <= 768) {
            previewBox.style.removeProperty('--moz-content-strip');
            return;
        }
        const previewRect = previewBox.getBoundingClientRect();
        const panelRect = panel.getBoundingClientRect();
        const strip = Math.max(0, Math.round(previewRect.right - panelRect.left + 24));
        previewBox.style.setProperty('--moz-content-strip', strip + 'px');
    }

    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(updateContentStrip).observe(root);
    } else {
        window.addEventListener('resize', updateContentStrip);
    }

    symbolButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const url = btn.dataset.symbolUrl;
            const label = btn.dataset.symbolLabel;
            const existingIndex = selectedSymbols.findIndex((s) => s.url === url);
            if (existingIndex > -1) {
                selectedSymbols.splice(existingIndex, 1);
                btn.classList.remove('is-selected');
            } else {
                selectedSymbols.push({ url, label });
                btn.classList.add('is-selected');
            }
            renderIcons();
            if (symbolDropdownPreview) {
                symbolDropdownPreview.textContent = selectedSymbols.length
                    ? selectedSymbols.map((s) => s.label).join(', ')
                    : 'Select icons';
            }
        });
    });

    function syncSizeCards() {
        const selectedWidth = sizeSelect.value;
        sizeCards.forEach((card) => {
            card.classList.toggle('is-selected', card.dataset.sizeWidth === selectedWidth);
        });
    }

    sizeCards.forEach((card) => {
        card.addEventListener('click', () => {
            const width = card.dataset.sizeWidth;
            const options = Array.from(sizeSelect.options);
            const matchIndex = options.findIndex((opt) => opt.value === width);
            if (matchIndex === -1) return;
            sizeSelect.selectedIndex = matchIndex;
            sizeSelect.dispatchEvent(new Event('change'));
            syncSizeCards();
        });
    });

    addonCheckboxes.forEach((checkbox) => {
        checkbox.addEventListener('change', calculateTotal);
    });

    if (addToCartBtn) {
        addToCartBtn.addEventListener('click', async () => {
            const variantId = addToCartBtn.dataset.variantId;
            if (!variantId) {
                console.error('Neon Configurator: No variant ID found on Add to Cart button.');
                if (addToCartStatus) {
                    addToCartStatus.textContent = 'Unable to add to cart — product variant not found. Please refresh the page.';
                }
                return;
            }

            const selectedAddons = Array.from(addonCheckboxes)
                .filter((checkbox) => checkbox.checked)
                .map((checkbox) => checkbox.dataset.addonLabel || '')
                .filter(Boolean)
                .join(', ');

            const properties = {
                'Custom Text': textInput.value.trim() || 'Your Text',
                'Font': fontSelect.options[fontSelect.selectedIndex].textContent.trim(),
                'Colour': colourNameLabel.textContent.trim(),
                'Size': sizeSelect.options[sizeSelect.selectedIndex].textContent.trim(),
                'Backboard Style': backboardStyleSelect.options[backboardStyleSelect.selectedIndex].textContent.trim(),
                'Backboard Colour': backboardColourSelect.options[backboardColourSelect.selectedIndex].textContent.trim(),
                'Add-ons': selectedAddons || 'None',
                'Colour Effect': root.querySelector('[data-effect-mode-radio]:checked')?.nextElementSibling?.textContent.trim() || 'Single Colour',
                'Configured Total': mozMoney(currentTotal, false, '$' + currentTotal.toFixed(2)),
                // "Text Position" / "Text Rotation" are no longer sent: Move Sign and the rotation
                // slider were removed from the storefront, so they were always 0.
                '_blueprint_width_cm': currentWidthCm,
                '_blueprint_height_cm': currentHeightCm
            };

            if (neonTypeCards.length) {
                const selectedCard = Array.from(neonTypeCards).find((c) => c.classList.contains('is-selected'));
                properties['Neon Type'] = selectedCard ? selectedCard.dataset.neonTypeLabel : 'Indoor';
                if (currentNeonType === 'outdoor' && outdoorThicknessSelect) {
                    properties['Outdoor Thickness'] = outdoorThicknessSelect.options[outdoorThicknessSelect.selectedIndex].textContent.trim();
                }
            }

            if (powerAdapterSelect) {
                properties['Power Adapter'] = powerAdapterSelect.options[powerAdapterSelect.selectedIndex].textContent.trim();
            }

            properties['Quick Symbols'] = selectedSymbols.length
                ? selectedSymbols.map((s) => s.label).join(', ')
                : 'None';
            if (selectedSymbols.length) {
                properties['Symbol Position'] = currentSymbolPosition.charAt(0).toUpperCase() + currentSymbolPosition.slice(1);
            }

            // Multicoloured Text: the single colour picker is hidden, so send each letter's /
            // symbol's own colour instead (colour names from the swatches, else the hex code).
            if (currentEffectMode === 'multicolour') {
                const colourName = (hex) => {
                    const sw = Array.from(swatches).find((s) => String(s.dataset.colourHex).toLowerCase() === String(hex).toLowerCase());
                    return sw ? sw.dataset.colourName : String(hex || '').toUpperCase();
                };
                const wording = textInput.value.trim() || 'Your Text';
                properties['Colour'] = 'Multicoloured (see Letter Colours)';
                properties['Letter Colours'] = wording.split('')
                    .map((ch, i) => (/\s/.test(ch) ? '' : ch + ': ' + colourName(letterColours[i])))
                    .filter(Boolean)
                    .join(', ');
                if (selectedSymbols.length) {
                    properties['Symbol Colours'] = selectedSymbols
                        .map((s, i) => s.label + ': ' + colourName(iconColours[i] || selectedColourHex))
                        .join(', ');
                }
            }

            // Ready-made design: the design is the product itself — no text / font / symbols /
            // effect. Colour is "As shown in image" or a neon colour with the customer's note.
            if (readyMade) {
                const asShown = readyMade.asShown();
                const changeNotes = readyMade.notes ? readyMade.notes.value.trim() : '';
                if (!asShown && !changeNotes) {
                    showTemporaryStatus(addToCartStatus, 'Please tell us where the neon colour should change.', 6000);
                    if (readyMade.notes) { readyMade.notes.focus(); readyMade.notes.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
                    return;
                }
                ['Custom Text', 'Font', 'Colour Effect', 'Quick Symbols', 'Symbol Position', 'Letter Colours', 'Symbol Colours'].forEach((k) => { delete properties[k]; });
                properties['Colour'] = asShown ? 'As shown in image' : readyMade.colourName();
                if (!asShown) properties['Colour Change Notes'] = changeNotes;
                if (readyMade.aspect && currentWidthCm) properties['_blueprint_height_cm'] = Math.round(currentWidthCm / readyMade.aspect * 10) / 10;
                // Design first in the order details.
                const ordered = Object.assign({ 'Ready-made Design': readyMade.title || 'Ready-made design' }, readyMade.url ? { 'Design Link': readyMade.url } : {}, properties);
                Object.keys(properties).forEach((k) => { delete properties[k]; });
                Object.assign(properties, ordered);
            }

            // Size shown in the customer's chosen unit (price / blueprint stay in cm).
            if (currentUnit !== 'cm' && sizeSelect.selectedIndex > -1) {
                const sizeOpt = sizeSelect.options[sizeSelect.selectedIndex];
                properties['Size (' + currentUnit + ')'] = neonConvertLabelUnits(sizeOpt.dataset.label || sizeOpt.textContent.trim(), currentUnit);
            }

            if (installationSelected) {
                properties['Installation'] = 'Yes, professional installation requested';
                properties['Installation Date'] = installDateInput ? installDateInput.value : '';
                properties['Installation Time'] = installTimeSelect ? installTimeSelect.value : '';
                properties['Installation Address'] = (installAddressInput && installAddressInput.value.trim())
                    ? installAddressInput.value.trim()
                    : 'Same as shipping address';
                if (installCtrl) {
                    addToCartBtn.disabled = true;
                    setButtonLoadingText(addToCartBtn, 'Checking installation slot...');
                    const installCheck = await installCtrl.prepareForCart();
                    if (!installCheck.ok) {
                        addToCartBtn.disabled = false;
                        addToCartBtn.textContent = 'Add to Cart';
                        showTemporaryStatus(addToCartStatus, installCheck.error, 6000);
                        root.querySelector('[data-install-booking]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        return;
                    }
                    Object.assign(properties, installCheck.properties);
                }
            } else {
                properties['Installation'] = 'No installation — customer will arrange';
            }

            addToCartBtn.disabled = true;
            setButtonLoadingText(addToCartBtn, 'Syncing price...');

            // Photo of the live preview for the order (taken while the price is synced; never blocks).
            const previewEl = root.querySelector('[data-preview-box]');
            const defsSvg = root.querySelector('[data-backboard-defs]');
            // Ready-made: the product image is the preview (the mock-up is not shown).
            const previewShot = readyMade ? Promise.resolve(readyMade.img || null) : window.MozemoPreviewShot && previewEl
                ? window.MozemoPreviewShot.capture(previewEl, { defs: defsSvg ? defsSvg.closest('svg') : null, width: window.MozemoPreviewShot.splitWidth(previewEl) })
                : Promise.resolve(null);

            try {
                const productId = addToCartBtn.dataset.productId;

                // Step 1: Get (or create) the variant that matches the exact configured price
                const proxyResponse = await mozPricingFetch('/apps/neon-pricing', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ productId, price: currentTotal })
                });

                if (!proxyResponse.ok) {
                    throw new Error('Pricing sync failed');
                }

                const proxyData = await proxyResponse.json();
                if (proxyData.error || !proxyData.variantId) {
                    throw new Error(proxyData.error || 'No variant returned');
                }

                // Safety: never add a line whose variant price isn't the configured total (e.g. $0.00).
                if (proxyData.price !== undefined && Math.abs(Number(proxyData.price) - Number(currentTotal.toFixed(2))) > 0.005) {
                    throw new Error('Variant price ' + proxyData.price + ' does not match configured total ' + currentTotal.toFixed(2));
                }
                const priceMatchedVariantId = proxyData.variantId;
                const isNewVariant = proxyData.reused === false || proxyData.fixed === true;

                // Step 2: Add that exact-price variant to the cart
                setButtonLoadingText(addToCartBtn, 'Adding...');
                const routesRoot = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';

                // Mirror the theme's own product-form flow: ask cart/add.js to also render
                // any cart-items-component sections present on the page, so the theme's cart
                // drawer/icon can update themselves without a manual page refresh.
                const cartItemsComponents = document.querySelectorAll('cart-items-component');
                const sectionIds = [];
                cartItemsComponents.forEach((el) => {
                    if (el.dataset && el.dataset.sectionId) sectionIds.push(el.dataset.sectionId);
                });

                // A brand-new variant can take a moment to become available to this endpoint —
                // retry a couple of times automatically before treating it as a real failure.
                const previewUrl = await previewShot;
                if (previewUrl) properties['Preview Image'] = previewUrl;
                if (isNewVariant) setButtonLoadingText(addToCartBtn, 'Preparing your price...');
                const addResult = await addConfiguredLine(routesRoot, priceMatchedVariantId, properties, sectionIds, isNewVariant, currentTotal);

                addToCartBtn.textContent = 'Added ✓';
                showTemporaryStatus(addToCartStatus, 'Added to cart at the correct configured price!', 4000);
                if (installationSelected && installCtrl) installCtrl.afterCartAdd(properties);

                // Tell the theme's own cart icon / cart drawer to update themselves —
                // same event the theme's native product forms dispatch on a successful add.
                try {
                    const themeEvents = await import('@theme/events');
                    document.dispatchEvent(new themeEvents.CartAddEvent({}, 'neon-configurator', {
                        source: 'product-form-component',
                        itemCount: 1,
                        productId,
                        sections: addResult.sections
                    }));
                } catch (themeEventError) {
                    console.warn('Neon Configurator: could not notify theme cart UI.', themeEventError);
                }

                // Brand-new price variant still showing $0.00? Redraw the cart once Shopify has the price.
                syncCartLinePrice(routesRoot, priceMatchedVariantId, currentTotal, sectionIds, addResult, 'neon-configurator');

                document.dispatchEvent(new CustomEvent('cart:refresh'));
            } catch (error) {
                console.error('Neon Configurator Add to Cart error:', error);
                addToCartBtn.textContent = 'Error - try again';
                showTemporaryStatus(addToCartStatus, 'Something went wrong. Please try again.', 5000);
            } finally {
                setTimeout(() => {
                    addToCartBtn.disabled = false;
                    addToCartBtn.textContent = 'Add to Cart';
                }, 2000);
            }
        });
    }

    function updateIncludedPowerAdapterText() {
        if (includedPowerAdapterLi && powerAdapterSelect && powerAdapterSelect.options.length) {
            includedPowerAdapterLi.textContent = powerAdapterSelect.options[powerAdapterSelect.selectedIndex].textContent.trim();
        }
    }
    if (powerAdapterSelect) {
        powerAdapterSelect.addEventListener('change', updateIncludedPowerAdapterText);
    }

    // Initial render
    applyDefaultBackground();
    applyContentBgFor(bgThumbs[0]);
    updateContentStrip();
    updatePreviewText();
    updatePreviewFont();
    updatePreviewColour();
    updatePreviewScale();
    updatePowerState();
    updateMeasurementsState();
    updateWallpaperState();
    syncShapeSourceStyle();
    updateBackboardPanel();
    syncBackboardStyleCards();
    syncFontCards();
    syncSizeCards();
    syncUnitTabs();
    updateSizeCardUnits();
    updateSymbolPositionClass();
    updateIncludedPowerAdapterText();
    updateOutdoorThicknessVisibility();
    updateSizeFieldsVisibility();
    calculateTotal();
    updateOutdoorAvailability();
    setupDimensionObserver();
    setupShapeSourceObserver();
    setupAutoHeaderOffset(root);
    updateDimensionLines();
}
