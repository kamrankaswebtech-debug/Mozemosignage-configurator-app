// Mozemo Signage - 3D Illuminated Sign Configurator: live preview + dynamic pricing
// Manual drag / resize of letters + logo is disabled so the sign always stays fixed and centred.
// Set to true to bring the old Canva-style placement back (also remove the 3 cursor rules at the end of the CSS).
// IMPORTANT: this must stay ABOVE the first init call below (script is deferred and runs init immediately).
const SIGN3D_ALLOW_MANUAL_PLACEMENT = false;
// Shared state used during init — declared here, ABOVE the first init call (deferred script runs
// init immediately, so anything declared further down is not ready yet).
// Built-in Glossy finish (used only when Admin has no Glossy finish for Lightbox / Infinity / Marquee).
var SIGN3D_BUILTIN_GLOSSY = null;
// Cache for Marquee bulb positions / Infinity tunnels / stroke widths.
var SIGN3D_BULB_CACHE = {};
// Cleaned Marquee / Infinity Mounting card pictures (sign3dCleanMountImage), by picture URL.
var SIGN3D_MOUNT_IMG_CACHE = {};
// Unique ids for the Marquee letter faces (sign3dMarqueeFace).
var SIGN3D_MQ_UID = 0;
// Built-in Event Marquee bulb colours (used when Admin has none).
var SIGN3D_MQ_BULB_COLOURS = [
    { n: 'Cool White', h: '#eef4ff' },
    { n: 'Warm White', h: '#ffd9a0' },
    { n: 'Yellow', h: '#ffd60a' },
    { n: 'Red', h: '#e8202e' },
    { n: 'Blue', h: '#1f5bff' },
    { n: 'Green', h: '#1fbf4a' },
    { n: 'Purple', h: '#9b30ff' }
];

function initAllSign3dConfigurators() {
    document.querySelectorAll('.sign3d-configurator').forEach((root) => {
        if (root.dataset.sign3dConfiguratorInitialized === 'true') return;
        try {
            initSign3dConfigurator(root);
            root.dataset.sign3dConfiguratorInitialized = 'true';
        } catch (err) {
            console.error('3D Sign Configurator: init failed for this block:', err, root);
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllSign3dConfigurators);
} else {
    initAllSign3dConfigurators();
}

document.addEventListener('shopify:section:load', initAllSign3dConfigurators);
document.addEventListener('cart:refresh', initAllSign3dConfigurators);

// Shopify can take a brief moment to make a brand-new variant (created via the Admin API)
// fully available to the storefront cart endpoint. Retrying a couple of times with an
// increasing delay — only for freshly-created variants — avoids showing a false error.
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

// Shows a spinning loader inside the button next to the given text.
function setButtonLoadingText(button, text) {
    button.innerHTML = '<span class="sign3d-configurator__spinner"></span><span>' + text + '</span>';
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

// ===== Client change v11: UI builders + helpers (data comes from JSON blocks / hidden selects) =====
// Manual drag / resize of letters + logo is disabled so the sign always stays fixed and centred.
// Set to true to bring the old Canva-style placement back (also remove the 3 cursor rules at the end of the CSS).


// Admin "Show On": an entry with a list of configurator keys only shows on those configurators
// (3d, infinity, marquee, lightbox). Empty = every configurator (previous behaviour).
function sign3dVisibleFor(root, item) {
    if (!item || typeof item !== 'object' || !item.so) return true;
    const keys = String(item.so).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    return !keys.length || keys.indexOf(String(root.dataset.sign3dMode || '3d').toLowerCase()) > -1;
}

// "100=2620; 150=2840" (width in cm, or metres when under 20, = price) -> [{ w: cm, p }] sorted.
// Pairs separated by ";", "|" or new lines; "$" and thousand separators in prices are ignored.
function sign3dParseWidthPrices(value) {
    const out = [];
    String(value || '').split(/[;|\n]+/).forEach((part) => {
        const m = part.match(/(\d+(?:\.\d+)?)\s*(m|cm)?\s*[=:]\s*\$?\s*([\d,]+(?:\.\d+)?)/i);
        if (!m) return;
        let w = parseFloat(m[1]);
        if ((m[2] || '').toLowerCase() === 'm' || w < 20) w *= 100;
        const p = parseFloat(m[3].replace(/,/g, ''));
        if (w > 0 && p > 0 && !out.some((e) => Math.abs(e.w - w) < 0.01)) out.push({ w: Math.round(w * 100) / 100, p });
    });
    return out.sort((a, b) => a.w - b.w);
}

function sign3dReadJson(root, selector) {
    const el = root.querySelector(selector);
    if (!el) return [];
    try {
        const data = JSON.parse(el.textContent) || [];
        return Array.isArray(data) ? data.filter((x) => sign3dVisibleFor(root, x)) : data;
    } catch (err) {
        console.error('3D Sign Configurator: failed to parse JSON block ' + selector, err);
        return [];
    }
}

function sign3dNormalizeGroup(group) {
    return String(group || 'standard').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function sign3dPrettyGroup(group) {
    return sign3dNormalizeGroup(group).split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function sign3dParseHex(hex) {
    let h = String(hex || '').trim().replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return { r: 40, g: 40, b: 40 };
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

// Extrusion "sides" drawn in the customer's chosen SIDE colour (slightly darker further back).
function sign3dRgba(hex, alpha) {
    const c = sign3dParseHex(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + alpha + ')';
}

// tone: 'dark' (backlit: sides fall into shadow), 'lit' (fully illuminated: sides glow), anything else = normal.
function sign3dToneRgb(rgb, tone) {
    if (tone === 'dark') return { r: rgb.r * 0.35, g: rgb.g * 0.35, b: rgb.b * 0.35 };
    if (tone === 'lit') return { r: rgb.r + (255 - rgb.r) * 0.55, g: rgb.g + (255 - rgb.g) * 0.55, b: rgb.b + (255 - rgb.b) * 0.55 };
    return rgb;
}

// Visible depth in px for the preview: grows gently with the chosen Depth (mm) but is kept
// subtle (2–6px) so the sign reads as ONE solid 3D piece, not an exaggerated extrusion.
function sign3dDepthPx(depthMm) {
    return Math.max(2, Math.min(6, 2 + (depthMm || 10) / 25));
}

function sign3dShadeRgb(rgb, shade) {
    return 'rgb(' + Math.round(rgb.r * shade) + ',' + Math.round(rgb.g * shade) + ',' + Math.round(rgb.b * shade) + ')';
}

// Text depth: a seamless, softly faded return in the SIDE colour. Fine 0.5px steps with a
// small blur blend into one continuous edge (no visible stacked "acrylic layers"), finished
// with a soft side-colour fade and a soft ambient wall shadow.
function sign3dBuildSideShadow(depthMm, sideHex, tone) {
    const rgb = sign3dToneRgb(sign3dParseHex(sideHex), tone);
    const d = sign3dDepthPx(depthMm);
    const layers = [];
    for (let x = 0.5; x <= d + 0.001; x += 0.5) {
        const shade = 0.88 - (x / d) * 0.28;
        layers.push(x.toFixed(1) + 'px ' + x.toFixed(1) + 'px 0.6px ' + sign3dShadeRgb(rgb, shade));
    }
    layers.push((d * 0.9).toFixed(1) + 'px ' + (d * 0.9).toFixed(1) + 'px ' + (d * 1.4).toFixed(1) + 'px ' + 'rgba(' + Math.round(rgb.r * 0.5) + ',' + Math.round(rgb.g * 0.5) + ',' + Math.round(rgb.b * 0.5) + ',0.35)');
    layers.push((d * 0.6).toFixed(1) + 'px ' + (d * 1.6).toFixed(1) + 'px ' + (d * 3).toFixed(1) + 'px rgba(0,0,0,0.28)');
    return layers.join(', ');
}

// Marquee / Infinity letters are deep boxes: a return in the side colour sized in em (so it
// scales with the letters and stays clearly visible at every size), shaded darker toward the
// back so the side reads even when it is the same colour as the face, plus a soft wall shadow.
function sign3dBuildLetterDepth(depthMm, sideHex, tone, scale) {
    const rgb = sign3dToneRgb(sign3dParseHex(sideHex), tone);
    const D = Math.max(0.05, Math.min(0.11, 0.05 + (Number(depthMm) || 50) / 2000)) * (scale || 1);
    const layers = [];
    const n = 16;
    for (let k = 1; k <= n; k++) {
        const t = k / n;
        layers.push((t * D * 0.5).toFixed(4) + 'em ' + (t * D).toFixed(4) + 'em 0 ' + sign3dShadeRgb(rgb, 0.82 - t * 0.32));
    }
    layers.push((D * 0.7).toFixed(4) + 'em ' + (D * 1.6).toFixed(4) + 'em ' + (D * 1.8).toFixed(4) + 'em rgba(0,0,0,0.35)');
    return layers.join(', ');
}

// Infinity Mirror logo disc: LED rings repeating into the depth (closer together and fainter
// toward the centre), in the LED colour — dim grey reflections when the LEDs are off.
function sign3dInfinityRings(hex, on) {
    const out = [];
    for (let k = 0; k < 9; k++) {
        // Client: the reflections start at the edge and stay in an outer band (the logo fills the middle).
        const r = 97 - 19 * (1 - Math.pow(0.7, k));
        const w = Math.max(0.45, 1.25 - k * 0.09);
        const col = on ? sign3dRgba(hex, Math.max(0.14, 0.95 - k * 0.1)) : 'rgba(255,255,255,' + Math.max(0.05, 0.2 - k * 0.018).toFixed(3) + ')';
        out.push('radial-gradient(circle closest-side, transparent ' + (r - w).toFixed(2) + '%, ' + col + ' ' + r.toFixed(2) + '%, transparent ' + (r + w).toFixed(2) + '%)');
    }
    return out.join(', ');
}

// Logo depth (CSS filter). Chained drop-shadow()s COMPOUND (each one copies everything
// before it), which is what produced the thick stacked-slab look — so this uses just two
// soft passes: a blurred side-colour return that fades smoothly off the logo edge, then a
// soft ambient wall shadow.
function sign3dBuildSideFilter(depthMm, sideHex, tone) {
    const rgb = sign3dToneRgb(sign3dParseHex(sideHex), tone);
    const d = sign3dDepthPx(depthMm);
    return 'drop-shadow(' + (d * 0.75).toFixed(1) + 'px ' + (d * 0.75).toFixed(1) + 'px ' + (d * 0.5).toFixed(1) + 'px ' + sign3dShadeRgb(rgb, 0.72) + ')'
        + ' drop-shadow(' + (d * 0.4).toFixed(1) + 'px ' + (d * 1.2).toFixed(1) + 'px ' + (d * 2.4).toFixed(1) + 'px rgba(0,0,0,0.3))';
}

// Sorts <option>s by data-sort-order (Admin "Sort Order") and selects the first one.
function sign3dSortSelectOptions(select) {
    const opts = Array.from(select.options);
    if (!opts.length) return;
    opts
        .map((o, i) => ({ o, i, s: Number(o.dataset.sortOrder) }))
        .map((x) => ({ ...x, s: Number.isFinite(x.s) ? x.s : 999999 }))
        .sort((a, b) => (a.s - b.s) || (a.i - b.i))
        .forEach((x) => select.appendChild(x.o));
    select.selectedIndex = 0;
}

// Font picker: dropdown that expands into a card grid and collapses on selection (same pattern as Neon).
function sign3dBuildFontPicker(root) {
    const select = root.querySelector('[data-font-select]');
    const toggle = root.querySelector('[data-font-toggle]');
    const toggleLabel = root.querySelector('[data-font-toggle-label]');
    const panel = root.querySelector('[data-font-panel]');
    if (!select || !toggle || !toggleLabel || !panel) return;

    let fonts = sign3dReadJson(root, '[data-sign3d-fonts]')
        .map((f, i) => ({ f, i }))
        .sort((a, b) => ((a.f.sort ?? 999999) - (b.f.sort ?? 999999)) || (a.i - b.i))
        .map((x) => x.f);
    // Event Marquee: manufacturer-approved fonts only (opt-in). The built-in marquee font
    // (moz-marquee-font.css, loaded by sign3d-core.liquid) plus every Admin font ticked for
    // "Event Marquee" in Settings > Configurator Visibility (stored as the "marquee_font" key, so
    // fonts shown "everywhere" never land on the marquee). A font ticked ONLY for Event Marquee
    // (e.g. a licensed marquee font) replaces the built-in one as the default.
    if (root.dataset.sign3dMode === 'marquee') {
        const keysOf = (f) => String(f.so || '').split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);
        let all = [];
        try { all = JSON.parse((root.querySelector('[data-sign3d-fonts]') || {}).textContent || '[]') || []; } catch (e) { all = []; }
        const listed = all
            .map((f, i) => ({ f, i }))
            .filter((x) => x.f && keysOf(x.f).indexOf('marquee_font') > -1)
            .sort((a, b) => ((a.f.sort ?? 999999) - (b.f.sort ?? 999999)) || (a.i - b.i))
            .map((x) => x.f);
        const own = listed.filter((f) => keysOf(f).length === 1);
        const builtIn = { name: 'Marquee Bold', family: '"moz-marquee-font"', preview: '', isNew: false };
        fonts = own.length ? own.concat(listed.filter((f) => own.indexOf(f) === -1)) : [builtIn].concat(listed);
        root.dataset.sign3dFontCount = String(fonts.length);
    }
    const mode = root.dataset.sign3dMode || '3d';
    // Client: on Infinity Mirror and 3D Illuminated Signs the two Arial Black fonts (Arial Black,
    // then Arial Black Italic) are the first two options — Arial Black is the default. They are
    // always offered here, even when hidden for this configurator in Configurator Visibility.
    // Every other font keeps its Admin "Sort Order" after them.
    const isArialBlack = (f) => /^arial[\s_-]*black/i.test(String((f && f.name) || '').trim());
    if (mode === 'infinity' || mode === '3d') {
        let all = [];
        try { all = JSON.parse((root.querySelector('[data-sign3d-fonts]') || {}).textContent || '[]') || []; } catch (e) { all = []; }
        const same = (a, b) => a.name === b.name && a.family === b.family;
        all.forEach((f) => { if (f && isArialBlack(f) && !fonts.some((x) => same(x, f))) fonts.push(f); });
        const arial = fonts
            .map((f, i) => ({ f, i }))
            .filter((x) => isArialBlack(x.f))
            .sort((a, b) => ((/italic|oblique/i.test(a.f.name) ? 1 : 0) - (/italic|oblique/i.test(b.f.name) ? 1 : 0)) || (a.i - b.i))
            .map((x) => x.f);
        fonts = arial.concat(fonts.filter((f) => !isArialBlack(f)));
    }
    // The same font added twice in Admin (same name, or the same font file / family): shown once
    // (the first one in Sort Order).
    const seenFont = {};
    fonts = fonts.filter((f) => {
        const n = 'n:' + String(f.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const fam = String(f.family || '').toLowerCase().replace(/["'\s]/g, '');
        if (seenFont[n] || (fam && seenFont['f:' + fam])) return false;
        seenFont[n] = true;
        if (fam) seenFont['f:' + fam] = true;
        return true;
    });
    if (!fonts.length) return;

    select.innerHTML = '';
    panel.innerHTML = '';

    // Every configurator (3D Illuminated Signs too — client): fonts always visible as a list (Neon
    // layout), no drop-down click needed.
    const keepOpen = true;
    if (keepOpen) {
        toggle.hidden = true;
        panel.classList.add('is-always-open');
    }
    const setOpen = (open) => {
        if (keepOpen) open = true;
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    const sync = () => {
        const current = fonts.find((f) => f.family === select.value) || fonts[0];
        toggleLabel.textContent = current.name;
        toggleLabel.style.fontFamily = current.family;
        panel.querySelectorAll('.sign3d-configurator__pick-card').forEach((c) => {
            c.classList.toggle('is-selected', c.dataset.value === current.family);
        });
    };

    fonts.forEach((font) => {
        const option = document.createElement('option');
        option.value = font.family;
        option.textContent = font.name;
        select.appendChild(option);

        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'sign3d-configurator__pick-card';
        card.dataset.value = font.family;

        if (font.preview) {
            const img = document.createElement('img');
            img.className = 'sign3d-configurator__pick-card-img is-cleaning';
            img.alt = font.name;
            card.appendChild(img);
            // Every preview shows as white lettering on the card (like the other fonts): a picture
            // on its own solid / textured background is turned into clean white lettering; the usual
            // black-on-transparent previews keep the CSS invert as before.
            const show = (clean) => {
                img.src = clean || font.preview;
                img.classList.remove('is-cleaning');
                if (clean) img.classList.add('is-clean');
            };
            try {
                sign3dCleanFontPreview(font.preview).then(show, () => show(null));
            } catch (err) {
                show(null);
            }
        } else {
            // No Admin preview image: the font's name written in the font itself, white on the card
            // (like the other font previews — client), sized so longer names still fit.
            const ph = document.createElement('span');
            ph.className = 'sign3d-configurator__pick-card-placeholder sign3d-font-sample';
            const phText = document.createElement('span');
            phText.textContent = font.name;
            ph.appendChild(phText);
            ph.style.fontFamily = font.family;
            ph.style.fontSize = '18px';
            card.appendChild(ph);
            // Shrink the name until it fits its card (once the font has loaded and the card is shown).
            const fit = () => {
                if (!ph.isConnected || !ph.clientWidth) return;
                let size = parseFloat(ph.style.fontSize) || 16;
                while (phText.offsetWidth > ph.clientWidth - 10 && size > 8) {
                    size -= 0.5;
                    ph.style.fontSize = size + 'px';
                }
            };
            const later = () => requestAnimationFrame(fit);
            try {
                if (document.fonts && document.fonts.load) document.fonts.load('18px ' + font.family).then(later, later);
                else setTimeout(fit, 300);
            } catch (err) {
                setTimeout(fit, 300);
            }
            setTimeout(fit, 2600);
        }

        const label = document.createElement('span');
        label.className = 'sign3d-configurator__pick-card-label';
        label.textContent = font.name;
        card.appendChild(label);

        if (font.isNew) {
            const badge = document.createElement('span');
            badge.className = 'sign3d-configurator__pick-card-badge';
            badge.textContent = 'NEW';
            card.appendChild(badge);
        }

        card.addEventListener('click', () => {
            select.value = font.family;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            sync();
            setOpen(false);
        });
        panel.appendChild(card);
    });

    toggle.addEventListener('click', () => setOpen(panel.hidden));
    select._sign3dSync = sync;
    select.selectedIndex = 0;
    sync();
    if (keepOpen) setOpen(true);

    // 3D Illuminated Signs: bold fonts only (client) — thin / light fonts are taken out of the list
    // automatically, so a thin font added in Admin later never shows here either. Each font's
    // weight is measured in the browser once it has loaded (sign3dFontIsThin). A font that cannot
    // be measured, the Arial Black fonts and the last font left always stay.
    if (mode === '3d' && fonts.length > 1) {
        panel.classList.add('is-checking');
        const reveal = setTimeout(() => panel.classList.remove('is-checking'), 2500);
        Promise.all(fonts.map((font) => (isArialBlack(font) ? Promise.resolve(false) : sign3dFontIsThin(font.family))))
            .then((thin) => {
                const keep = fonts.filter((font, i) => !thin[i]);
                if (keep.length && keep.length < fonts.length) {
                    const selected = select.value;
                    fonts.forEach((font, i) => {
                        if (!thin[i]) return;
                        Array.from(select.options).forEach((o) => { if (o.value === font.family) o.remove(); });
                        panel.querySelectorAll('.sign3d-configurator__pick-card').forEach((c) => { if (c.dataset.value === font.family) c.remove(); });
                    });
                    fonts = keep;
                    if (!keep.some((font) => font.family === selected)) {
                        select.selectedIndex = 0;
                        select.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                    sync();
                }
            }, () => {})
            .then(() => { clearTimeout(reveal); panel.classList.remove('is-checking'); });
    }
}

// Is this font thin / light (not suitable for 3D letters)? Measured on a sample word once the
// font has loaded: the share of the word's box covered by ink. Bold fonts cover ~0.26-0.75 of
// it, thin / regular-weight and outline fonts ~0.14-0.24. Resolves false when the font cannot be
// loaded or measured (it is kept).
function sign3dFontIsThin(family) {
    const cache = sign3dFontIsThin.cache || (sign3dFontIsThin.cache = {});
    const fam = String(family || '').trim();
    if (!fam) return Promise.resolve(false);
    if (cache[fam]) return cache[fam];
    const spec = '100px ' + fam;
    const load = (document.fonts && document.fonts.load) ? document.fonts.load(spec) : Promise.resolve([]);
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 4000));
    cache[fam] = Promise.race([load, timeout]).then((faces) => {
        if (!faces || (Array.isArray(faces) && !faces.length && !/^(?:["']?)(arial|helvetica|verdana|tahoma|georgia|impact)/i.test(fam))) return false;
        try {
            const W = 1400;
            const H = 170;
            const c = document.createElement('canvas');
            c.width = W;
            c.height = H;
            const g = c.getContext('2d', { willReadFrequently: true });
            g.font = '120px ' + fam;
            g.textBaseline = 'alphabetic';
            const word = 'Hamburgefonts';
            g.fillText(word, 0, 125);
            const m = g.measureText(word);
            const boxW = Math.min(W, m.width);
            const boxH = (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0);
            if (!boxW || !boxH) return false;
            const d = g.getImageData(0, 0, W, H).data;
            let ink = 0;
            for (let i = 3; i < d.length; i += 4) if (d[i] > 127) ink++;
            return ink / (boxW * boxH) < 0.25;
        } catch (err) {
            return false;
        }
    }, () => false);
    return cache[fam];
}

// Font preview picture -> white lettering on a transparent background, for a picture drawn on its
// own solid or textured background (e.g. light text on a dark photo): the background level is
// measured on the picture's border, every pixel that clearly differs from it becomes white (soft
// edges kept, low-contrast texture dropped). Resolves to a PNG data URL, or null when the picture
// already has a transparent background (it keeps the usual CSS invert) or cannot be read.
function sign3dCleanFontPreview(url) {
    const cache = sign3dCleanFontPreview.cache || (sign3dCleanFontPreview.cache = {});
    if (!url) return Promise.resolve(null);
    if (cache[url]) return cache[url];
    cache[url] = new Promise((resolve) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onerror = () => resolve(null);
        im.onload = () => {
            try {
                const k = Math.min(1, 600 / Math.max(im.naturalWidth, im.naturalHeight));
                const W = Math.max(4, Math.round(im.naturalWidth * k));
                const H = Math.max(4, Math.round(im.naturalHeight * k));
                const c = document.createElement('canvas');
                c.width = W;
                c.height = H;
                const g = c.getContext('2d', { willReadFrequently: true });
                g.drawImage(im, 0, 0, W, H);
                const id = g.getImageData(0, 0, W, H);
                const d = id.data;
                const lum = (i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
                const border = [];
                let opaque = 0;
                const take = (x, y) => { const i = (y * W + x) * 4; border.push(lum(i)); if (d[i + 3] > 230) opaque++; };
                for (let x = 0; x < W; x += 2) { take(x, 0); take(x, 1); take(x, H - 1); take(x, H - 2); }
                for (let y = 0; y < H; y += 2) { take(0, y); take(1, y); take(W - 1, y); take(W - 2, y); }
                // Transparent background: the usual preview — keep the CSS invert.
                if (opaque < border.length * 0.85) { resolve(null); return; }
                border.sort((a, b) => a - b);
                const bg = border[border.length >> 1];
                // Texture / noise level of the background (spread of the border values).
                const noise = Math.max(0.04, border[Math.floor(border.length * 0.9)] - border[Math.floor(border.length * 0.1)]);
                const t0 = Math.min(0.3, noise * 0.9 + 0.04);
                const t1 = Math.max(t0 + 0.12, Math.min(0.6, t0 + 0.28));
                let ink = 0;
                for (let i = 0; i < W * H; i++) {
                    const j = i * 4;
                    const diff = Math.abs(lum(j) - bg) * (d[j + 3] / 255);
                    const a = Math.max(0, Math.min(1, (diff - t0) / (t1 - t0)));
                    d[j] = 255;
                    d[j + 1] = 255;
                    d[j + 2] = 255;
                    d[j + 3] = Math.round(a * 255);
                    if (a > 0.5) ink++;
                }
                // Nothing (or almost everything) left: not a lettering picture — keep the original.
                if (ink < W * H * 0.005 || ink > W * H * 0.7) { resolve(null); return; }
                g.putImageData(id, 0, 0);
                resolve(c.toDataURL('image/png'));
            } catch (err) {
                resolve(null); // e.g. a picture from another site without CORS: keep the original
            }
        };
        im.src = url;
    });
    return cache[url];
}

// Event Marquee / Infinity Mirror Mounting cards (client): show ONLY the "MS" symbol (with its
// backing panel / raceway), centred in a square on the picture's own light background — no title
// text above it and no corner badge ("EASY TO INSTALL", "ELECTRIC"). The uploaded picture is
// cleaned in the browser: background colour measured on its left / bottom edges, everything that
// differs from it found, the small marks in the top band (title letters) and in the top-right
// corner (badge) painted over with the background, and the rest cropped and centred in a square.
// Resolves to a PNG data URL, or null (picture not readable — the original is kept).
// (SIGN3D_MOUNT_IMG_CACHE is declared at the top of the file: init runs before this line.)
function sign3dCleanMountImage(url) {
    if (!url) return Promise.resolve(null);
    if (!SIGN3D_MOUNT_IMG_CACHE) SIGN3D_MOUNT_IMG_CACHE = {};
    if (SIGN3D_MOUNT_IMG_CACHE[url]) return SIGN3D_MOUNT_IMG_CACHE[url];
    SIGN3D_MOUNT_IMG_CACHE[url] = new Promise((resolve) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onerror = () => resolve(null);
        im.onload = () => {
            try {
                const k = Math.min(1, 640 / Math.max(im.naturalWidth, im.naturalHeight));
                const W = Math.max(8, Math.round(im.naturalWidth * k));
                const H = Math.max(8, Math.round(im.naturalHeight * k));
                const c = document.createElement('canvas');
                c.width = W;
                c.height = H;
                const g = c.getContext('2d', { willReadFrequently: true });
                g.drawImage(im, 0, 0, W, H);
                const id = g.getImageData(0, 0, W, H);
                const d = id.data;
                // Background: median of the left edge (middle / lower part) and the bottom edge.
                const sr = [], sg = [], sb = [];
                const sample = (x, y) => { const i = (y * W + x) * 4; sr.push(d[i]); sg.push(d[i + 1]); sb.push(d[i + 2]); };
                for (let y = Math.round(H * 0.35); y < H - 2; y += 2) { sample(2, y); sample(4, y); }
                for (let x = 2; x < W - 2; x += 3) { sample(x, H - 3); }
                const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
                const bg = [med(sr), med(sg), med(sb)];
                // Pixels that are not background.
                const n = W * H;
                const ink = new Uint8Array(n);
                for (let i = 0; i < n; i++) {
                    const j = i * 4;
                    const diff = Math.max(Math.abs(d[j] - bg[0]), Math.abs(d[j + 1] - bg[1]), Math.abs(d[j + 2] - bg[2]));
                    if (diff > 16 && d[j + 3] > 40) ink[i] = 1;
                }
                // Connected parts; drop the title (parts fully inside the top band), the corner badge
                // (parts in the top-right corner) and specks.
                const lab = new Int32Array(n).fill(-1);
                const keep = new Uint8Array(n);
                const stack = [];
                let x0 = W, y0 = H, x1 = -1, y1 = -1;
                const drop = [];
                for (let s = 0; s < n; s++) {
                    if (!ink[s] || lab[s] > -1) continue;
                    const comp = [];
                    let cx0 = W, cy0 = H, cx1 = 0, cy1 = 0;
                    lab[s] = s;
                    stack.push(s);
                    while (stack.length) {
                        const p = stack.pop();
                        comp.push(p);
                        const px = p % W;
                        const py = (p / W) | 0;
                        if (px < cx0) cx0 = px;
                        if (px > cx1) cx1 = px;
                        if (py < cy0) cy0 = py;
                        if (py > cy1) cy1 = py;
                        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                            const qx = px + dx;
                            const qy = py + dy;
                            if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue;
                            const q = qy * W + qx;
                            if (ink[q] && lab[q] < 0) { lab[q] = s; stack.push(q); }
                        }
                    }
                    const title = cy1 < H * 0.24;
                    const badge = cx0 > W * 0.74 && cy1 < H * 0.42;
                    const speck = comp.length < Math.max(12, n * 0.00004);
                    if (title || badge || speck) { drop.push({ x0: cx0, y0: cy0, x1: cx1, y1: cy1 }); continue; }
                    comp.forEach((p) => { keep[p] = 1; });
                    if (cx0 < x0) x0 = cx0;
                    if (cy0 < y0) y0 = cy0;
                    if (cx1 > x1) x1 = cx1;
                    if (cy1 > y1) y1 = cy1;
                }
                if (x1 < 0 || (x1 - x0) < W * 0.08) { resolve(null); return; }
                // Paint the dropped marks (with a little margin for their soft edges) in the background.
                g.fillStyle = 'rgb(' + bg.join(',') + ')';
                drop.forEach((r) => { g.fillRect(r.x0 - 3, r.y0 - 3, r.x1 - r.x0 + 7, r.y1 - r.y0 + 7); });
                // Square output: the symbol fills ~74% of it, centred, on the same background.
                const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.06);
                const sx = Math.max(0, x0 - pad);
                const sy = Math.max(0, y0 - pad);
                const sw = Math.min(W, x1 + pad + 1) - sx;
                const sh = Math.min(H, y1 + pad + 1) - sy;
                const S = 600;
                const f = (S * 0.74) / Math.max(sw, sh);
                const out = document.createElement('canvas');
                out.width = S;
                out.height = S;
                const o = out.getContext('2d');
                o.fillStyle = 'rgb(' + bg.join(',') + ')';
                o.fillRect(0, 0, S, S);
                o.imageSmoothingQuality = 'high';
                o.drawImage(c, sx, sy, sw, sh, (S - sw * f) / 2, (S - sh * f) / 2, sw * f, sh * f);
                resolve(out.toDataURL('image/png'));
            } catch (err) {
                resolve(null); // e.g. a picture from another site without CORS: keep the original
            }
        };
        im.src = url;
    });
    return SIGN3D_MOUNT_IMG_CACHE[url];
}

// Visual cards driven by a hidden <select> (Illumination Type, Mounting). The select keeps all existing logic working.
function sign3dBuildOptionCards(root, selectSelector, gridSelector, showPrice) {
    const select = root.querySelector(selectSelector);
    const grid = root.querySelector(gridSelector);
    if (!select || !grid) return;

    sign3dSortSelectOptions(select);
    grid.innerHTML = '';

    const sync = () => {
        grid.querySelectorAll('.sign3d-configurator__pick-card').forEach((c) => {
            c.classList.toggle('is-selected', Number(c.dataset.index) === select.selectedIndex);
        });
    };

    Array.from(select.options).forEach((opt, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'sign3d-configurator__pick-card';
        card.dataset.index = idx;

        if (opt.dataset.image) {
            const img = document.createElement('img');
            img.className = 'sign3d-configurator__pick-card-img';
            img.alt = opt.textContent.trim();
            const mode = root.dataset.sign3dMode;
            if (grid.hasAttribute('data-mounting-cards') && (mode === 'marquee' || mode === 'infinity' || mode === '3d')) {
                // Only the MS symbol, centred in a square (title text / corner badge removed).
                img.classList.add('is-cleaning');
                const src = opt.dataset.image;
                const show = (clean) => {
                    img.src = clean || src;
                    img.classList.remove('is-cleaning');
                    if (clean) img.classList.add('is-clean');
                };
                try {
                    sign3dCleanMountImage(src).then(show, () => show(null));
                } catch (err) {
                    show(null);
                }
            } else {
                img.src = opt.dataset.image;
                img.loading = 'lazy';
            }
            card.appendChild(img);
        } else {
            const ph = document.createElement('span');
            ph.className = 'sign3d-configurator__pick-card-placeholder';
            ph.textContent = opt.textContent.trim();
            card.appendChild(ph);
        }

        const label = document.createElement('span');
        label.className = 'sign3d-configurator__pick-card-label';
        label.textContent = opt.textContent.trim();
        card.appendChild(label);

        if (opt.dataset.description) {
            const desc = document.createElement('span');
            desc.className = 'sign3d-configurator__pick-card-desc';
            desc.textContent = opt.dataset.description;
            card.appendChild(desc);
        }

        if (showPrice) {
            const p = parseFloat(opt.dataset.price) || 0;
            // showPrice === 'nonzero' -> show the price badge only when the option actually costs something.
            if (showPrice !== 'nonzero' || p > 0) {
                const price = document.createElement('span');
                price.className = 'sign3d-configurator__pick-card-price';
                price.textContent = p > 0 ? sign3dMoney(root, p, true) : 'Included';
                card.appendChild(price);
            }
        }

        card.addEventListener('click', () => {
            select.selectedIndex = idx;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            sync();
        });
        grid.appendChild(card);
    });

    select._sign3dSync = sync;
    sync();
}



// Front / Side / Backing colour swatches, grouped: Standard / Gloss / Metallic / Brushed Metal (any other group gets its own heading).
function sign3dBuildColourSwatches(root) {
    // Same rule as the Neon configurator: show colours in Admin "Sort Order" (ascending, so
    // sort order 1 comes first and is the default). Colours without a sort order go last,
    // keeping their original relative order (stable tiebreak on original index).
    const sortNum = (c) => {
        const n = (c.sortOrder === null || c.sortOrder === undefined || c.sortOrder === '') ? NaN : Number(c.sortOrder);
        return Number.isFinite(n) ? n : null;
    };
    const colours = sign3dReadJson(root, '[data-sign3d-colours]')
        .map((c, idx) => ({ c, idx, so: sortNum(c) }))
        .sort((a, b) => {
            if (a.so === null && b.so === null) return a.idx - b.idx;
            if (a.so === null) return 1;
            if (b.so === null) return -1;
            return (a.so - b.so) || (a.idx - b.idx);
        })
        .map((x) => { x.c.sortOrder = x.so; return x.c; });
    if (!colours.length) return;

    const ORDER = ['standard', 'gloss', 'metallic', 'brushed_metal'];
    const allGroups = {};
    colours.forEach((c) => {
        const g = sign3dNormalizeGroup(c.group);
        (allGroups[g] = allGroups[g] || []).push(c);
    });
    const allKeys = Object.keys(allGroups).sort((a, b) => {
        const ia = ORDER.indexOf(a);
        const ib = ORDER.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

    // Lists marked data-no-black (Infinity lighting / side colours) leave out black.
    // (Marquee bulb colours have their own list — see sign3dBuildBulbSwatches.)
    const isBlack = (c) => /\bblack\b/i.test(String(c.name || '')) || /^#?(0{3}|0{6})$/i.test(String(c.hex || '').trim());
    [
        { container: '[data-colour-swatches]', label: '[data-colour-name-label]', prefer: null },
        { container: '[data-side-colour-swatches]', label: '[data-side-colour-name-label]', prefer: null },
        // Backing defaults to a colour literally named "Black" (if it exists), otherwise the first swatch.
        { container: '[data-back-colour-swatches]', label: '[data-back-colour-name-label]', prefer: /^\s*black\s*$/i }
    ].forEach((cfg) => {
        const container = root.querySelector(cfg.container);
        if (!container) return;
        container.innerHTML = '';
        let groups = allGroups;
        let keys = allKeys;
        if (container.hasAttribute('data-no-black')) {
            groups = {};
            Object.keys(allGroups).forEach((g) => {
                const list = allGroups[g].filter((c) => !isBlack(c));
                if (list.length) groups[g] = list;
            });
            keys = allKeys.filter((g) => groups[g]);
            if (!keys.length) return;
        }
        // Paint colours (client): every PAINTED surface — the side colour, the backing / mounting
        // (Lightbox: pole / bracket) colour and the Event Marquee face colour — shows ALL the Admin
        // colours as before, with three fixed paint colours first:
        //   Event Marquee: White, Grey, Black · Infinity Mirror / 3D / Lightbox: Black, Grey, White.
        // "Cool White is for light, not paint": it stays only in the light lists (3D front / face
        // light, Infinity lighting colour, Marquee bulbs). Each fixed colour uses the Admin colour
        // of that name when it exists (its exact shade and price), else a standard one. The rest
        // of the Admin colours follow in their usual groups and Admin sort order.
        let prefer = cfg.prefer;
        const mode3 = root.dataset.sign3dMode;
        const paint = cfg.container === '[data-side-colour-swatches]' || cfg.container === '[data-back-colour-swatches]'
            || (cfg.container === '[data-colour-swatches]' && mode3 === 'marquee');
        if (paint) {
            const all = allKeys.map((g) => allGroups[g]).flat();
            const reWhite = /^\s*white\s*$/i;
            const reGrey = /^\s*(grey|gray)\s*$/i;
            const reBlack = /^\s*black\s*$/i;
            const reCoolWhite = /\bcool\s*white\b/i;
            const pick = (re, name, hex) => {
                const c = all.find((x) => re.test(String(x.name || '')));
                return c ? Object.assign({}, c, { name: c.name }) : { name, hex, price: 0, sortOrder: 1 };
            };
            const white = pick(reWhite, 'White', '#ffffff');
            const grey = pick(reGrey, 'Grey', '#8c8c8c');
            const black = pick(reBlack, 'Black', '#111111');
            [white, grey, black].forEach((c) => { c.sortOrder = 1; });
            const fixed = mode3 === 'marquee' ? [white, grey, black] : [black, grey, white];
            // The rest: every other Admin colour (not the three above, not Cool White), same groups.
            const isFixedOrLight = (c) => {
                const n = String(c.name || '');
                return reWhite.test(n) || reGrey.test(n) || reBlack.test(n) || reCoolWhite.test(n);
            };
            groups = { standard: fixed.slice() };
            allKeys.forEach((g) => {
                const rest = allGroups[g].filter((c) => !isFixedOrLight(c));
                if (!rest.length) return;
                groups[g] = (groups[g] || []).concat(rest);
            });
            keys = ['standard'].concat(allKeys.filter((g) => g !== 'standard' && groups[g]));
            // Defaults keep the previous look: side colour White (3D: Black as before), Marquee face
            // White, backing / mounting Black.
            const whiteDefault = (cfg.container === '[data-side-colour-swatches]' && mode3 !== '3d')
                || (cfg.container === '[data-colour-swatches]' && mode3 === 'marquee');
            // Backing / mounting keeps its original default (Black, cfg.prefer) on every configurator.
            prefer = whiteDefault ? /^\s*white\s*$/i : (cfg.container === '[data-back-colour-swatches]' ? cfg.prefer : null);
        }
        const isMarqueeColour = !paint && root.dataset.sign3dMode === 'marquee' && (cfg.container === '[data-colour-swatches]' || cfg.container === '[data-side-colour-swatches]');
        if (isMarqueeColour) {
            const isWhite = (c) => /^\s*white\s*$/i.test(String(c.name || '')) || /^#?(fff|ffffff)$/i.test(String(c.hex || '').trim());
            const ordered = {};
            keys.forEach((g) => {
                const list = groups[g].slice();
                ordered[g] = list.filter(isWhite).concat(list.filter((c) => !isWhite(c) && !isBlack(c)), list.filter((c) => !isWhite(c) && isBlack(c)));
            });
            groups = ordered;
            const rank = (g) => (groups[g].some(isWhite) ? 0 : (groups[g].every(isBlack) ? 2 : 1));
            keys = keys.slice().sort((a, b) => rank(a) - rank(b));
            if (cfg.container === '[data-colour-swatches]') prefer = /^\s*white\s*$/i;
        }
        const preferred = prefer ? keys.map((g) => groups[g]).flat().find((c) => prefer.test(c.name)) : null;
        const defaultColour = preferred || groups[keys[0]][0];
        // Swatch numbers run 1, 2, 3... in the order shown (lists can leave out black or move
        // White / Warm White first, so the Admin sort order numbers would skip or jump).
        let swatchNo = 0;
        keys.forEach((g) => {
            const section = document.createElement('div');
            const title = document.createElement('p');
            title.className = 'sign3d-configurator__swatch-group-title';
            title.textContent = sign3dPrettyGroup(g);
            section.appendChild(title);
            const row = document.createElement('div');
            row.className = 'sign3d-configurator__swatch-row';
            groups[g].forEach((c) => {
                const isDefault = c === defaultColour;
                const item = document.createElement('div');
                item.className = 'sign3d-configurator__swatch-item';
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'sign3d-configurator__swatch finish-' + g + (isDefault ? ' is-selected' : '');
                btn.style.backgroundColor = c.hex;
                btn.dataset.colourHex = c.hex;
                btn.dataset.colourPrice = c.price || 0;
                btn.dataset.colourName = c.name;
                btn.dataset.colourGroup = g;
                btn.title = c.name + ' (' + sign3dPrettyGroup(g) + ')';
                btn.setAttribute('aria-label', c.name);
                const name = document.createElement('span');
                name.className = 'sign3d-configurator__swatch-name';
                name.textContent = c.name;
                item.appendChild(btn);
                // Number under the swatch, like the Neon configurator (shown when Admin sort orders are set).
                if (c.sortOrder !== null) {
                    const num = document.createElement('span');
                    num.className = 'sign3d-configurator__swatch-number';
                    num.textContent = ++swatchNo;
                    item.appendChild(num);
                }
                item.appendChild(name);
                row.appendChild(item);
                if (isDefault) {
                    const labelEl = root.querySelector(cfg.label);
                    if (labelEl) labelEl.textContent = c.name;
                }
            });
            section.appendChild(row);
            container.appendChild(section);
        });
    });
}

// Event Marquee: Plastic LED bulb colours (client's list, all included in the price). Admin
// (Event Marquee > Bulb Colours, event_marquee_option category "bulb_colour") replaces the list;
// none saved = these 7. Same swatch markup as the other colour lists, Warm White is the default.
// (SIGN3D_MQ_BULB_COLOURS is declared at the top of the file: init runs before this line.)
function sign3dBuildBulbSwatches(root) {
    const container = root.querySelector('[data-bulb-colour-swatches]');
    if (!container) return;
    const saved = sign3dReadJson(root, '[data-sign3d-bulbs]')
        .map((c, i) => ({ n: String(c.n || '').trim(), h: String(c.h || '').trim() || '#ffffff', s: Number(c.s) || 999999, i }))
        .filter((c) => c.n)
        .sort((a, b) => (a.s - b.s) || (a.i - b.i));
    const list = saved.length ? saved : SIGN3D_MQ_BULB_COLOURS;
    const def = list.find((c) => /^\s*warm\s*white\s*$/i.test(c.n)) || list[0];
    container.innerHTML = '';
    const row = document.createElement('div');
    row.className = 'sign3d-configurator__swatch-row';
    list.forEach((c, i) => {
        const item = document.createElement('div');
        item.className = 'sign3d-configurator__swatch-item';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sign3d-configurator__swatch finish-standard' + (c === def ? ' is-selected' : '');
        btn.style.backgroundColor = c.h;
        btn.dataset.colourHex = c.h;
        btn.dataset.colourPrice = 0;
        btn.dataset.colourName = c.n;
        btn.dataset.colourGroup = 'standard';
        if (c === def) btn.dataset.default = 'true';
        btn.title = c.n;
        btn.setAttribute('aria-label', c.n);
        const num = document.createElement('span');
        num.className = 'sign3d-configurator__swatch-number';
        num.textContent = i + 1;
        const name = document.createElement('span');
        name.className = 'sign3d-configurator__swatch-name';
        name.textContent = c.n;
        item.appendChild(btn);
        item.appendChild(num);
        item.appendChild(name);
        row.appendChild(item);
    });
    container.appendChild(row);
    const label = root.querySelector('[data-bulb-colour-name-label]');
    if (label && def) label.textContent = def.n;
}

// Admin size limits (Pricing Settings): letter height + overall width min/max in cm. 0 = not set.
// Read quietly — the block is empty when Pricing Settings was never saved.
function sign3dReadLimits(root) {
    const el = root.querySelector('[data-sign3d-limits]');
    let raw = {};
    try { raw = JSON.parse((el && el.textContent.trim()) || '{}') || {}; } catch (err) { raw = {}; }
    const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
    const cur = String(raw.cur || '').trim().toUpperCase();
    return { lmin: num(raw.lmin), lmax: num(raw.lmax), wmin: num(raw.wmin), wmax: num(raw.wmax), cur, sp3: num(raw.sp3), spi: num(raw.spi), spm: num(raw.spm) };
}

// Price text with the Admin "Currency Label" (Pricing Settings), e.g. AUD -> "+$199.99 AUD".
// plus = true for add-on style prices ("+$..."). Empty label = plain "$199.99" as before.
function sign3dMoney(root, value, plus) {
    // Customer's local currency with its code (moz-currency.js) — the same conversion the cart uses.
    // Prices are still calculated in the store currency; the Admin Currency Label is the fallback.
    if (window.MozCurrency) return window.MozCurrency.money(value, plus);
    if (root._sign3dCur === undefined) root._sign3dCur = sign3dReadLimits(root).cur;
    const n = Number(value) || 0;
    return (plus ? '+$' : '$') + n.toFixed(2) + (root._sign3dCur ? ' ' + root._sign3dCur : '');
}

// True when the font is loaded (never throws — FontFaceSet.check can throw on odd font strings).
function sign3dFontReady(fontCss) {
    try { return !document.fonts || document.fonts.check(fontCss); } catch (err) { return true; }
}

// ---- Glyph geometry for Marquee bulbs and Infinity tunnels ----------------------------------
// A character is drawn on a canvas in the real font (S px), giving its pixel mask and a distance
// field (distance of every inside pixel to the nearest edge).
function sign3dGlyphField(ch, fontCss, S) {
    const font = String(fontCss).replace(/\d+(\.\d+)?px/, S + 'px');
    const m = document.createElement('canvas').getContext('2d');
    m.font = font;
    const adv = Math.ceil(m.measureText(ch).width) || S;
    const ox = Math.round(S * 0.4);
    const base = Math.round(S * 1.25);
    const W = adv + Math.round(S * 0.8);
    const H = Math.round(S * 1.7);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.font = font;
    g.textBaseline = 'alphabetic';
    g.fillText(ch, ox, base);
    const px = g.getImageData(0, 0, W, H).data;
    const B = new Uint8Array(W * H);
    let any = false;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (px[i * 4 + 3] > 127) { B[i] = 1; any = true; }
    }
    if (!any) return null;
    const dist = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) dist[i] = B[i] ? 1e6 : 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (dist[i]) dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - W] + 1, dist[i - W - 1] + 1.414, dist[i - W + 1] + 1.414);
    }
    for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) {
        const i = y * W + x;
        if (dist[i]) dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + W] + 1, dist[i + W + 1] + 1.414, dist[i + W - 1] + 1.414);
    }
    return { W, H, ox, base, B, dist, S };
}

// Zhang-Suen thinning: 1px centre line of every stroke.
function sign3dThin(src, W, H) {
    const B = Uint8Array.from(src);
    const del = [];
    let changed = true;
    while (changed) {
        changed = false;
        for (let step = 0; step < 2; step++) {
            del.length = 0;
            for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
                const i = y * W + x;
                if (!B[i]) continue;
                const p2 = B[i - W], p3 = B[i - W + 1], p4 = B[i + 1], p5 = B[i + W + 1];
                const p6 = B[i + W], p7 = B[i + W - 1], p8 = B[i - 1], p9 = B[i - W - 1];
                const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
                if (b < 2 || b > 6) continue;
                const a = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
                if (a !== 1) continue;
                if (step === 0 ? (p2 && p4 && p6) || (p4 && p6 && p8) : (p2 && p4 && p8) || (p2 && p6 && p8)) continue;
                del.push(i);
            }
            if (del.length) { changed = true; del.forEach((i) => { B[i] = 0; }); }
        }
    }
    // Staircase clean-up: a corner pixel whose two perpendicular neighbours already touch each
    // other diagonally is redundant (it made diagonal strokes look like junctions).
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (!B[i]) continue;
        const N = B[i - W], E = B[i + 1], S = B[i + W], Wn = B[i - 1];
        const NE = B[i - W + 1], SE = B[i + W + 1], SW = B[i + W - 1], NW = B[i - W - 1];
        if ((Wn && S && !N && !NE && !E) || (S && E && !Wn && !NW && !N) || (E && N && !S && !SW && !Wn) || (N && Wn && !E && !SE && !S)) B[i] = 0;
    }
    return B;
}

// Typical half stroke width of the font (from "H" / "I"), so bulbs are the same size and spacing
// in every letter of the sign.
function sign3dStrokeHalf(fontCss, S) {
    const key = fontCss + '|hw|' + S + '|' + sign3dFontReady(fontCss);
    if (SIGN3D_BULB_CACHE[key]) return SIGN3D_BULB_CACHE[key];
    const vals = [];
    ['H', 'I', 'l', '1'].some((ch) => {
        const f = sign3dGlyphField(ch, fontCss, S);
        if (!f) return false;
        const sk = sign3dThin(f.B, f.W, f.H);
        for (let i = 0; i < sk.length; i++) if (sk[i]) vals.push(f.dist[i]);
        return vals.length > 10;
    });
    vals.sort((a, b) => a - b);
    const hw = vals.length ? vals[Math.floor(vals.length / 2)] : S * 0.08;
    SIGN3D_BULB_CACHE[key] = hw;
    return hw;
}

// Marquee bulbs for one character, like a professionally made marquee letter: the centre line of
// every stroke is traced, a bulb sits at each stroke end (inset) and each junction, and the bulbs
// in between are spread at equal spacing along each stroke; round letters start at the top so
// they come out symmetrical. Same bulb size and spacing in every letter.
// Returns [{x, y, d}] in em (x from the left edge, y from the baseline, d = bulb diameter).
function sign3dBulbPoints(ch, fontCss) {
    const key = fontCss + '|' + ch + '|v9|' + sign3dFontReady(fontCss);
    if (SIGN3D_BULB_CACHE[key]) return SIGN3D_BULB_CACHE[key];
    const S = 120;
    const f = sign3dGlyphField(ch, fontCss, S);
    if (!f) return [];
    const { W, H, ox, base, dist } = f;
    const sk = sign3dThin(f.B, W, H);
    const hw = sign3dStrokeHalf(fontCss, S);
    const strokeW = hw * 2;
    const dia = Math.max(S * 0.03, Math.min(S * 0.085, strokeW * 0.46));
    // Spacing like a manufactured marquee: about 2.4 bulbs apart (more for heavy fonts with wide strokes)
    const gap = Math.max(dia * 2.4, strokeW * 1.05);
    const OFF = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
    const nb = (i) => { const r = []; for (let k = 0; k < 8; k++) if (sk[i + OFF[k]]) r.push(i + OFF[k]); return r; };
    const pix = [];
    for (let i = 0; i < sk.length; i++) if (sk[i]) pix.push(i);
    if (!pix.length) return [];
    const deg = new Int8Array(W * H);
    pix.forEach((i) => { deg[i] = nb(i).length; });
    const isNode = (i) => deg[i] !== 2;
    const XY = (i) => [i % W, (i / W) | 0];
    const stepLen = (a, b) => ((a % W) !== (b % W) && ((a / W) | 0) !== ((b / W) | 0)) ? 1.414 : 1;

    // Junction / end clusters
    const cl = new Int32Array(W * H).fill(-1);
    const clusters = [];
    pix.forEach((i) => {
        if (!isNode(i) || cl[i] > -1) return;
        const c = { id: clusters.length, members: [], deg: 0, orig: 0, dead: false };
        const st = [i];
        cl[i] = c.id;
        while (st.length) {
            const p = st.pop();
            c.members.push(p);
            nb(p).forEach((q) => { if (isNode(q) && cl[q] < 0) { cl[q] = c.id; st.push(q); } });
        }
        clusters.push(c);
    });
    // Strokes between clusters, and closed loops
    let segs = [];
    const cycles = [];
    const seen = new Uint8Array(W * H);
    clusters.forEach((c) => c.members.forEach((n) => nb(n).forEach((q) => {
        if (isNode(q) || seen[q]) return;
        const path = [n];
        let prev = n;
        let cur = q;
        for (let guard = 0; guard < W * H; guard++) {
            seen[cur] = 1;
            path.push(cur);
            const next = nb(cur).find((x) => x !== prev);
            if (next === undefined) break;
            if (isNode(next)) { path.push(next); segs.push({ a: c.id, b: cl[next], path }); break; }
            if (seen[next]) break;
            prev = cur;
            cur = next;
        }
    })));
    pix.forEach((i) => {
        if (isNode(i) || seen[i]) return;
        const path = [i];
        seen[i] = 1;
        let prev = i;
        let cur = nb(i)[0];
        for (let guard = 0; guard < W * H && cur !== undefined && cur !== i && !seen[cur]; guard++) {
            seen[cur] = 1;
            path.push(cur);
            const next = nb(cur).find((x) => x !== prev);
            prev = cur;
            cur = next;
        }
        if (path.length > 3) cycles.push(path);
    });
    const lengthOf = (p) => { let L = 0; for (let k = 1; k < p.length; k++) L += stepLen(p[k - 1], p[k]); return L; };
    const degrees = () => {
        clusters.forEach((c) => { c.deg = 0; });
        segs.forEach((s) => { clusters[s.a].deg++; clusters[s.b].deg++; });
    };
    degrees();
    clusters.forEach((c) => { c.orig = c.deg; });
    // Drop short spurs — tiny artefacts, and the little forks thinning leaves at square stroke
    // ends / serifs (2+ short spurs on one junction). A real short stroke (e.g. the leg of an
    // "A" under its bar) is kept.
    const isSpur = (s) => {
        const da = clusters[s.a].deg;
        const db = clusters[s.b].deg;
        return ((da === 1 && db >= 3) || (db === 1 && da >= 3)) && lengthOf(s.path) < strokeW * 0.95;
    };
    for (let pass = 0; pass < 3; pass++) {
        degrees();
        const before = segs.length;
        const shortAt = {};
        segs.forEach((s) => { if (isSpur(s)) { const j = clusters[s.a].deg === 1 ? s.b : s.a; shortAt[j] = (shortAt[j] || 0) + 1; } });
        segs = segs.filter((s) => {
            const da = clusters[s.a].deg;
            const db = clusters[s.b].deg;
            const j = da === 1 ? s.b : s.a;
            if (isSpur(s) && (lengthOf(s.path) < hw * 0.9 || shortAt[j] >= 2)) {
                clusters[s.a].deg--;
                clusters[s.b].deg--;
                if (da === 1) clusters[s.a].dead = true;
                if (db === 1) clusters[s.b].dead = true;
                return false;
            }
            return true;
        });
        if (segs.length === before) break;
    }
    // Merge strokes that only pass through a cluster (2 strokes meet = no real junction)
    for (let guard = 0; guard < 200; guard++) {
        degrees();
        const c = clusters.find((x) => !x.dead && x.deg === 2 && x.orig !== 0);
        if (!c) break;
        const ss = segs.filter((s) => s.a === c.id || s.b === c.id);
        c.dead = true;
        if (ss.length === 1) { segs.splice(segs.indexOf(ss[0]), 1); cycles.push(ss[0].path); continue; }
        const [s1, s2] = ss;
        const p1 = s1.b === c.id ? s1.path : s1.path.slice().reverse();
        const e1 = s1.b === c.id ? s1.a : s1.b;
        const p2 = s2.a === c.id ? s2.path : s2.path.slice().reverse();
        const e2 = s2.a === c.id ? s2.b : s2.a;
        segs.splice(segs.indexOf(s1), 1);
        segs.splice(segs.indexOf(s2), 1);
        if (e1 === c.id && e2 === c.id) { cycles.push(p1.concat(p2.slice(1))); continue; }
        segs.push({ a: e1, b: e2, path: p1.concat(p2.slice(1)) });
    }
    degrees();

    const out = [];
    const add = (pt) => { if (pt) out.push(pt); };
    const along = (path, closed) => {
        const cum = [0];
        for (let k = 1; k < path.length; k++) cum.push(cum[k - 1] + stepLen(path[k - 1], path[k]));
        let total = cum[cum.length - 1];
        if (closed) total += stepLen(path[path.length - 1], path[0]);
        const at = (d) => {
            d = Math.max(0, Math.min(total, d));
            let k = 1;
            while (k < cum.length && cum[k] < d) k++;
            if (k >= cum.length) {
                const [x0, y0] = XY(path[path.length - 1]);
                if (!closed) return { x: x0, y: y0 };
                const [x1, y1] = XY(path[0]);
                const seg = total - cum[cum.length - 1] || 1;
                const t = (d - cum[cum.length - 1]) / seg;
                return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
            }
            const [x0, y0] = XY(path[k - 1]);
            const [x1, y1] = XY(path[k]);
            const t = (d - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
            return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
        };
        return { total, at, cum };
    };
    // 1) Junctions and isolated dots (e.g. the dot of an "i")
    clusters.forEach((c) => {
        if (c.dead && c.orig !== 0) return;
        if (c.deg >= 3 || c.orig === 0) {
            let sx = 0, sy = 0;
            c.members.forEach((m) => { const [x, y] = XY(m); sx += x; sy += y; });
            add({ x: sx / c.members.length, y: sy / c.members.length });
        }
    });
    // 2) Strokes: a bulb at each free end (inset), then even spacing in between
    segs.forEach((s) => {
        const { total, at, cum } = along(s.path, false);
        const endA = clusters[s.a].deg === 1;
        const endB = clusters[s.b].deg === 1;
        // End bulb: the first centre-line point that sits well inside the stroke (blunt ends
        // already stop there; pointed / slanted ends run into a corner and are pulled back).
        const tip = (fromEnd) => {
            const n = s.path.length;
            // how thick this stroke is near its end (a short stroke — e.g. the arm of an "r" — is
            // only measured near its own end, not up to the thick junction it starts from, so its
            // end bulb stays at the end instead of being pulled back onto the junction)
            let near = 0;
            const win = Math.min(hw * 3, total * 0.4);
            for (let k = 0; k < n; k++) {
                const idx = fromEnd ? n - 1 - k : k;
                const along = fromEnd ? total - cum[idx] : cum[idx];
                if (along > win) break;
                if (dist[s.path[idx]] > near) near = dist[s.path[idx]];
            }
            const inside = Math.min(hw * 0.78, near * 0.85);
            for (let k = 0; k < n; k++) {
                const idx = fromEnd ? n - 1 - k : k;
                if (dist[s.path[idx]] >= inside) return Math.min(total * 0.45, fromEnd ? total - cum[idx] : cum[idx]);
            }
            return total * 0.45;
        };
        const a0 = endA ? tip(false) : 0;
        const b0 = endB ? total - tip(true) : total;
        if (b0 - a0 < gap * 0.45) {
            if (endA && endB) add(at(total / 2));
            else if (endA) add(at(a0));
            else if (endB) add(at(b0));
            return;
        }
        if (endA) add(at(a0));
        if (endB) add(at(b0));
        // Sharp corners along the stroke (the corners of a Z, the bottom of the V in an M or W):
        // one bulb right on the corner and even spacing on each side of it — like a real marquee
        // letter — instead of two bulbs crowding either side of the corner.
        const corners = [];
        const look = Math.max(3, hw * 1.6);
        const pts = s.path.map((p) => XY(p));
        const idxAt = (d) => { let k = 0; while (k < cum.length - 1 && cum[k] < d) k++; return k; };
        let lastC = -1e9;
        for (let k = 1; k < pts.length - 1; k++) {
            const d = cum[k];
            if (d - a0 < gap * 0.6 || b0 - d < gap * 0.6) continue;
            const p0 = pts[idxAt(d - look)];
            const p2 = pts[idxAt(d + look)];
            const v1x = pts[k][0] - p0[0], v1y = pts[k][1] - p0[1];
            const v2x = p2[0] - pts[k][0], v2y = p2[1] - pts[k][1];
            const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
            if (!l1 || !l2) continue;
            const turn = Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2))));
            if (turn < 1.05) continue; // < ~60 degrees: a curve, not a corner
            if (d - lastC < gap * 0.6) {
                // same corner: keep the sharpest point
                if (corners.length && turn > corners[corners.length - 1].t) corners[corners.length - 1] = { d, t: turn };
                continue;
            }
            corners.push({ d, t: turn });
            lastC = d;
        }
        const stops = [a0].concat(corners.map((c) => c.d), [b0]);
        corners.forEach((c) => add(at(c.d)));
        for (let j = 0; j < stops.length - 1; j++) {
            const len = stops[j + 1] - stops[j];
            const n = Math.max(1, Math.round(len / gap));
            for (let k = 1; k < n; k++) add(at(stops[j] + (k * len) / n));
        }
    });
    // 3) Closed loops (O, 0, D bowls…): start at the top centre so the ring is symmetrical
    cycles.forEach((path) => {
        let cx = 0;
        path.forEach((p) => { cx += p % W; });
        cx /= path.length;
        let best = 0;
        path.forEach((p, k) => {
            const [x, y] = XY(p);
            const [bx, by] = XY(path[best]);
            if (y < by - 0.5 || (Math.abs(y - by) <= 0.5 && Math.abs(x - cx) < Math.abs(bx - cx))) best = k;
        });
        const ring = path.slice(best).concat(path.slice(0, best));
        const { total, at } = along(ring, true);
        const n = Math.max(3, Math.round(total / gap));
        for (let k = 0; k < n; k++) add(at((k * total) / n));
    });
    // Keep bulbs apart (junction bulbs win)
    const keep = [];
    const minD = gap * 0.62;
    out.forEach((p) => { if (keep.every((q) => (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y) >= minD * minD)) keep.push(p); });
    // Centre every bulb across its stroke (thin serif bars / horizontals included) and keep it
    // fully inside the letter: it moves to the thickest nearby point and is never wider than the
    // stroke there, so no bulb sticks out over an edge.
    const R0 = Math.max(2, Math.round(hw * 0.45));
    const fitted = keep.map((p) => {
        const px0 = Math.round(p.x);
        const py0 = Math.round(p.y);
        let bx = px0, by = py0, best = -1e9;
        for (let dy = -R0; dy <= R0; dy++) for (let dx = -R0; dx <= R0; dx++) {
            const x = px0 + dx, y = py0 + dy;
            if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
            const dd = dist[y * W + x];
            if (!dd) continue;
            const score = dd - 0.6 * Math.sqrt(dx * dx + dy * dy);
            if (score > best) { best = score; bx = x; by = y; }
        }
        const local = dist[by * W + bx] || 1;
        return { x: bx, y: by, d: Math.max(S * 0.02, Math.min(dia, local * 1.55)), l: local };
    });
    const placed = [];
    fitted.forEach((p) => {
        const ok = placed.every((q) => {
            const need = Math.max(minD * 0.8, (p.d + q.d) / 2 * 1.3);
            return (q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y) >= need * need;
        });
        if (ok) placed.push(p);
    });
    // l = distance from the bulb centre to the nearest letter edge (em)
    const res = placed.map((p) => ({ x: (p.x - ox) / S, y: (p.y - base) / S, d: p.d / S, l: p.l / S }));
    SIGN3D_BULB_CACHE[key] = res;
    return res;
}

// Event Marquee open-face letter (client's reference: the bulbs sit INSIDE each letter and the
// face sits inside the letter walls). An SVG laid exactly over the letter draws, clipped to the
// letter's own outline:
//   - the inner wall surfaces (side colour, shaded) showing at the top / left inside edges,
//   - the recessed back face (face colour), set back into the depth like the outer returns,
//   - a warm glow around every bulb (LED on) that never leaves the letter walls,
// plus the front edge of the walls (a thin rim in the side colour) on the outline.
// Colours / LED state come from CSS variables and classes, so they change without a rebuild.
// baseY: baseline from the span top (px); shift: back-face offset {x, y} (px); rim: wall edge (px);
// bulbs: [{x, y, r}] glow centres / radius (px, relative to the span).
// (SIGN3D_MQ_UID is declared at the top of the file: init runs before this line.)
function sign3dMarqueeFace(span, ch, baseY, shift, rim, bulbs) {
    const NS = 'http://www.w3.org/2000/svg';
    const uid = 'mqf' + (++SIGN3D_MQ_UID);
    const mk = (tag, attrs, parent) => {
        const n = document.createElementNS(NS, tag);
        Object.keys(attrs).forEach((k) => n.setAttribute(k, attrs[k]));
        if (parent) parent.appendChild(n);
        return n;
    };
    const text = (attrs, parent) => { const t = mk('text', Object.assign({ x: 0, y: baseY.toFixed(2) }, attrs), parent); t.textContent = ch; return t; };
    const w = span.offsetWidth || 1;
    const h = span.offsetHeight || 1;
    const svg = mk('svg', { class: 'sign3d-mq-face', width: w, height: h, viewBox: '0 0 ' + w + ' ' + h, 'aria-hidden': 'true', focusable: 'false' });
    const defs = mk('defs', {}, svg);
    text({}, mk('clipPath', { id: uid + 'c' }, defs));
    const grad = mk('radialGradient', { id: uid + 'g' }, defs);
    [['0', '0.95'], ['0.35', '0.55'], ['0.7', '0.18'], ['1', '0']].forEach(([o, a]) => mk('stop', { offset: o, class: 'sign3d-mq-face__stop', 'stop-opacity': a }, grad));
    const inside = mk('g', { 'clip-path': 'url(#' + uid + 'c)' }, svg);
    mk('rect', { class: 'sign3d-mq-face__wall', x: -w, y: -h, width: w * 3, height: h * 3 }, inside);
    text({ class: 'sign3d-mq-face__back', x: shift.x.toFixed(2), y: (baseY + shift.y).toFixed(2), 'stroke-width': Math.max(1, rim * 1.6).toFixed(2) }, inside);
    const glow = mk('g', { class: 'sign3d-mq-face__glow' }, inside);
    bulbs.forEach((b) => mk('circle', { cx: b.x.toFixed(2), cy: b.y.toFixed(2), r: b.r.toFixed(2), fill: 'url(#' + uid + 'g)' }, glow));
    text({ class: 'sign3d-mq-face__rim', 'stroke-width': rim.toFixed(2) }, svg);
    span.appendChild(svg);
    span.classList.add('sign3d-has-mq-face');
    return svg;
}

// Infinity Mirror letter: nested outlines that follow the letter's own shape inward (the LED
// strip reflected again and again into the depth), brightest at the front edge and fading into
// the tunnel. Returned as a white mask (data URL) — the LED colour comes from CSS — plus its box
// in em (x from the letter's left edge, y from the baseline).
// Exact Euclidean distance (in px) from every inked pixel to the nearest pixel outside the glyph
// (Felzenszwalb line transform). Smooth, round, evenly spaced contours — the chamfer distance of
// sign3dGlyphField gives stepped, octagon-like lines, which looked messy as mirror reflections.
function sign3dEdt(B, W, H) {
    const INF = 1e12;
    const f = new Float64Array(W * H);
    for (let i = 0; i < f.length; i++) f[i] = B[i] ? INF : 0;
    const n = Math.max(W, H);
    const v = new Int32Array(n);
    const z = new Float64Array(n + 1);
    const out = new Float64Array(n);
    const line = (off, step, len) => {
        let k = -1;
        for (let q = 0; q < len; q++) {
            const fq = f[off + q * step];
            if (fq >= INF) continue;
            let s = -Infinity;
            while (k >= 0) {
                const p = v[k];
                s = (fq + q * q - f[off + p * step] - p * p) / (2 * (q - p));
                if (s <= z[k]) { k--; s = -Infinity; } else break;
            }
            k++;
            v[k] = q;
            z[k] = s;
        }
        if (k < 0) return;
        let j = 0;
        for (let q = 0; q < len; q++) {
            while (j < k && z[j + 1] < q) j++;
            const dq = q - v[j];
            out[q] = dq * dq + f[off + v[j] * step];
        }
        for (let q = 0; q < len; q++) f[off + q * step] = out[q];
    };
    for (let x = 0; x < W; x++) line(x, W, H);
    for (let y = 0; y < H; y++) line(y * W, 1, W);
    const d = new Float32Array(W * H);
    // -0.5: measured to the glyph's edge, not to the centre of the first outside pixel
    for (let i = 0; i < d.length; i++) d[i] = B[i] ? Math.max(0.5, Math.sqrt(f[i]) - 0.5) : 0;
    return d;
}

// Font string for measuring a glyph exactly as the preview draws it. The preview never fakes bold
// (font-synthesis: none) but a canvas does, which made the measured letters fatter than the
// letters on screen (bulbs / LED rings spilling over the edges). A font without a real bold face
// (same advance widths at both weights) is therefore measured at its regular weight.
function sign3dGlyphFontCss(cs) {
    const fam = cs.fontFamily;
    const st = cs.fontStyle || 'normal';
    const w = String(cs.fontWeight || '400');
    if (w === '400' || w === 'normal') return st + ' 400 100px ' + fam;
    const key = 'wt|' + st + '|' + w + '|' + fam + '|' + sign3dFontReady(st + ' ' + w + ' 100px ' + fam);
    if (!(key in SIGN3D_BULB_CACHE)) {
        const g = document.createElement('canvas').getContext('2d');
        const sample = 'HIOWabgmo1';
        g.font = st + ' 400 100px ' + fam;
        const a = g.measureText(sample).width;
        g.font = st + ' ' + w + ' 100px ' + fam;
        const b = g.measureText(sample).width;
        SIGN3D_BULB_CACHE[key] = Math.abs(a - b) > a * 0.004 ? w : '400';
    }
    return st + ' ' + SIGN3D_BULB_CACHE[key] + ' 100px ' + fam;
}

// The letter as a manufactured infinity mirror box: one clean shape per letter. Decorative details
// of a font — small cut-outs / dots inside the strokes (western fonts such as Cowboy), inline
// lines (multi-line fonts) and hairline slits — are filled, so the LED and its reflections follow
// the letter's real outline and counters instead of drawing rings around every ornament.
// B: glyph mask (1 = ink) at S px per em. Returns the cleaned mask (never removes ink).
// hollow: the font only draws letter OUTLINES (e.g. "Fulturise Hollow" / Futuristic) — the
// letter bodies between the outlines are filled first so the box is the real letter shape.
function sign3dInfinityShape(B, W, H, S, hollow, ch) {
    const n = W * H;
    // 1) Close gaps narrower than ~2.4% of the letter height (dilate, then erode).
    let out = sign3dCloseMask(B, W, H, S * 0.012);
    if (hollow) out = sign3dHollowFill(out, W, H);
    // 2) Fill small enclosed holes (not reachable from the edge of the canvas): ornament cut-outs
    // and dots. Real counters (O, B, A, e…) are much larger and stay open.
    const seen = new Uint8Array(n);
    const stack = [];
    const push = (i) => { if (!out[i] && !seen[i]) { seen[i] = 1; stack.push(i); } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    const nbs = (i) => {
        const x = i % W;
        return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i >= W ? i - W : -1, i < n - W ? i + W : -1];
    };
    while (stack.length) nbs(stack.pop()).forEach((j) => { if (j > -1) push(j); });
    const inv2 = new Uint8Array(n);
    for (let i = 0; i < n; i++) inv2[i] = out[i] ? 0 : 1;
    const dHole = sign3dEdt(inv2, W, H);
    const maxR = S * 0.035;
    const maxArea = (S * 0.075) * (S * 0.075);
    for (let i0 = 0; i0 < n; i0++) {
        if (out[i0] || seen[i0]) continue;
        const comp = [];
        let deepest = 0;
        seen[i0] = 1;
        stack.push(i0);
        while (stack.length) {
            const i = stack.pop();
            comp.push(i);
            if (dHole[i] > deepest) deepest = dHole[i];
            nbs(i).forEach((j) => { if (j > -1 && !out[j] && !seen[j]) { seen[j] = 1; stack.push(j); } });
        }
        // Small holes go; so do bigger ROUND ones (ornament circles / dots of western fonts). A
        // real counter is much larger, or long and narrow (e.g. the slits of a condensed "B").
        const round = comp.length < 2.4 * Math.PI * deepest * deepest;
        if ((deepest < maxR && comp.length < maxArea) || (round && deepest < S * 0.06)) comp.forEach((i) => { out[i] = 1; });
    }
    // 3) A letter's real counters always stay open, however small (e.g. the two narrow slits of a
    // heavy western "B", which the rules above would fill and turn the letter into a dark blob):
    // the largest enclosed spaces of the original glyph, as many as the letter has.
    const COUNTERS = { B: 2, '8': 2, g: 2, '%': 2, '&': 2, A: 1, D: 1, O: 1, P: 1, Q: 1, R: 1, a: 1, b: 1, d: 1, e: 1, o: 1, p: 1, q: 1, '0': 1, '4': 1, '6': 1, '9': 1, '@': 1 };
    const want = !hollow && ch ? (COUNTERS[ch] || 0) : 0;
    if (want) {
        const { lab, count } = sign3dGlyphRegions(B, W, H);
        if (count) {
            const area = new Int32Array(count + 1);
            const bx0 = new Int32Array(count + 1).fill(W);
            const by0 = new Int32Array(count + 1).fill(H);
            const bx1 = new Int32Array(count + 1).fill(-1);
            const by1 = new Int32Array(count + 1).fill(-1);
            for (let i = 0; i < n; i++) {
                const r = lab[i];
                if (r < 1) continue;
                area[r]++;
                const x = i % W;
                const y = (i / W) | 0;
                if (x < bx0[r]) bx0[r] = x;
                if (x > bx1[r]) bx1[r] = x;
                if (y < by0[r]) by0[r] = y;
                if (y > by1[r]) by1[r] = y;
            }
            const keep = [];
            for (let r = 1; r <= count; r++) {
                const ext = Math.max(bx1[r] - bx0[r], by1[r] - by0[r]) + 1;
                if (ext >= S * 0.05 && area[r] >= S * S * 0.0006) keep.push(r);
            }
            keep.sort((p, q) => area[q] - area[p]);
            const open = new Uint8Array(count + 1);
            keep.slice(0, want).forEach((r) => { open[r] = 1; });
            for (let i = 0; i < n; i++) if (lab[i] > 0 && open[lab[i]]) out[i] = 0;
        }
    }
    return out;
}

// Iso-lines of a field (marching squares, saddles resolved by the cell centre): every line where
// F crosses lv, chained into polylines [x0, y0, x1, y1, ...] in field pixels (pixel centres).
// Returns [{ p: number[], closed: boolean }].
function sign3dIsoLines(F, W, H, lv) {
    const pt = new Map();
    const link = new Map();
    const edgePt = (id) => {
        if (pt.has(id)) return;
        const c = id >> 1;
        const x = c % W;
        const y = (c / W) | 0;
        const a = F[c];
        const b = (id & 1) ? F[c + W] : F[c + 1];
        const t = b === a ? 0.5 : Math.max(0, Math.min(1, (lv - a) / (b - a)));
        pt.set(id, (id & 1) ? [x, y + t] : [x + t, y]);
    };
    const add = (e1, e2) => {
        edgePt(e1);
        edgePt(e2);
        if (!link.has(e1)) link.set(e1, []);
        if (!link.has(e2)) link.set(e2, []);
        link.get(e1).push(e2);
        link.get(e2).push(e1);
    };
    for (let y = 0; y < H - 1; y++) {
        for (let x = 0; x < W - 1; x++) {
            const c = y * W + x;
            const tl = F[c];
            const tr = F[c + 1];
            const br = F[c + W + 1];
            const bl = F[c + W];
            const idx = (tl >= lv ? 8 : 0) | (tr >= lv ? 4 : 0) | (br >= lv ? 2 : 0) | (bl >= lv ? 1 : 0);
            if (idx === 0 || idx === 15) continue;
            const T = c * 2;
            const R = (c + 1) * 2 + 1;
            const Bm = (c + W) * 2;
            const L = c * 2 + 1;
            const mid = (tl + tr + br + bl) / 4 >= lv;
            switch (idx) {
                case 1: case 14: add(L, Bm); break;
                case 2: case 13: add(Bm, R); break;
                case 3: case 12: add(L, R); break;
                case 4: case 11: add(T, R); break;
                case 6: case 9: add(T, Bm); break;
                case 7: case 8: add(L, T); break;
                case 5: if (mid) { add(T, L); add(Bm, R); } else { add(L, Bm); add(T, R); } break;
                case 10: if (mid) { add(T, R); add(L, Bm); } else { add(L, T); add(Bm, R); } break;
                default: break;
            }
        }
    }
    const used = new Set();
    const lines = [];
    const walk = (start) => {
        const p = [];
        let prev = -1;
        let cur = start;
        let closed = false;
        while (cur !== undefined) {
            used.add(cur);
            const q = pt.get(cur);
            p.push(q[0] + 0.5, q[1] + 0.5);
            const nb = link.get(cur) || [];
            let next;
            for (let k = 0; k < nb.length; k++) {
                if (nb[k] === prev) continue;
                if (nb[k] === start && p.length > 4) { closed = true; next = undefined; break; }
                if (!used.has(nb[k])) { next = nb[k]; break; }
            }
            prev = cur;
            cur = next;
        }
        if (p.length >= 6) lines.push({ p, closed });
    };
    link.forEach((nb, id) => { if (!used.has(id) && nb.length === 1) walk(id); });
    link.forEach((nb, id) => { if (!used.has(id)) walk(id); });
    return lines;
}

// Points every `step` px along a polyline (closed lines: evenly spread around, a whole number
// of steps). Returns [x0, y0, x1, y1, ...].
function sign3dResample(line, step) {
    const p = line.p;
    const pts = [];
    const m = p.length / 2;
    const segs = line.closed ? m : m - 1;
    let total = 0;
    for (let i = 0; i < segs; i++) {
        const j = (i + 1) % m;
        total += Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]);
    }
    if (total < step * 0.75) return pts;
    const count = Math.max(1, Math.round(total / step));
    const st = total / count;
    let want = line.closed ? st / 2 : 0;
    let acc = 0;
    for (let i = 0; i < segs; i++) {
        const j = (i + 1) % m;
        const ax = p[i * 2];
        const ay = p[i * 2 + 1];
        const len = Math.hypot(p[j * 2] - ax, p[j * 2 + 1] - ay);
        while (want <= acc + len && pts.length / 2 < count + (line.closed ? 0 : 1)) {
            const t = len ? (want - acc) / len : 0;
            pts.push(ax + (p[j * 2] - ax) * t, ay + (p[j * 2 + 1] - ay) * t);
            want += st;
        }
        acc += len;
    }
    return pts;
}

// Morphological closing (dilate, then erode by rc px): seals gaps narrower than 2 x rc.
// Never removes ink.
function sign3dCloseMask(B, W, H, rc) {
    const n = W * H;
    const inv = new Uint8Array(n);
    for (let i = 0; i < n; i++) inv[i] = B[i] ? 0 : 1;
    const dBg = sign3dEdt(inv, W, H);
    const dil = new Uint8Array(n);
    for (let i = 0; i < n; i++) dil[i] = B[i] || dBg[i] <= rc ? 1 : 0;
    const dIn = sign3dEdt(dil, W, H);
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = B[i] || (dil[i] && dIn[i] > rc) ? 1 : 0;
    return out;
}

// Enclosed (not reachable from the canvas edge) empty regions of a glyph mask.
// Returns { lab, count }: lab[i] = 0 background, 1..count = enclosed region, -1 ink.
function sign3dGlyphRegions(B, W, H) {
    const n = W * H;
    const lab = new Int32Array(n).fill(-2);
    const stack = [];
    const nbs = (i, fn) => {
        const x = i % W;
        if (x > 0) fn(i - 1);
        if (x < W - 1) fn(i + 1);
        if (i >= W) fn(i - W);
        if (i < n - W) fn(i + W);
    };
    const flood = (i0, id) => {
        lab[i0] = id;
        stack.push(i0);
        while (stack.length) nbs(stack.pop(), (j) => { if (lab[j] === -2 && !B[j]) { lab[j] = id; stack.push(j); } });
    };
    for (let i = 0; i < n; i++) if (B[i]) lab[i] = -1;
    for (let x = 0; x < W; x++) {
        if (lab[x] === -2) flood(x, 0);
        if (lab[(H - 1) * W + x] === -2) flood((H - 1) * W + x, 0);
    }
    for (let y = 0; y < H; y++) {
        if (lab[y * W] === -2) flood(y * W, 0);
        if (lab[y * W + W - 1] === -2) flood(y * W + W - 1, 0);
    }
    let count = 0;
    for (let i = 0; i < n; i++) if (lab[i] === -2) flood(i, ++count);
    return { lab, count };
}

// Outline ("hollow") font: the font draws each letter as thin outlines only. Detected on "I" and
// "H": a normal font has no enclosed space inside them, a hollow one is mostly enclosed space.
function sign3dIsHollowFont(fontCss) {
    const key = fontCss + '|hollow|' + sign3dFontReady(fontCss);
    if (!(key in SIGN3D_BULB_CACHE)) {
        const S = 160;
        const test = (ch) => {
            const f = sign3dGlyphField(ch, fontCss, S);
            if (!f) return false;
            const { lab } = sign3dGlyphRegions(sign3dCloseMask(f.B, f.W, f.H, S * 0.012), f.W, f.H);
            let ink = 0;
            let hole = 0;
            for (let i = 0; i < lab.length; i++) { if (lab[i] === -1) ink++; else if (lab[i] > 0) hole++; }
            return hole > ink * 1.2;
        };
        SIGN3D_BULB_CACHE[key] = test('I') && test('H');
    }
    return SIGN3D_BULB_CACHE[key];
}

// Hollow letter -> solid letter. The regions between the outlines alternate: letter body (fill),
// counter (keep open, e.g. inside "O"), body again… Each enclosed region's depth is found by
// stepping across one outline at a time from the background (even = space, odd = letter body).
function sign3dHollowFill(B, W, H) {
    const n = W * H;
    const { lab, count } = sign3dGlyphRegions(B, W, H);
    if (!count) return B;
    // One outline line's width (plus a little) = how far one step reaches.
    const line = Math.max(1, sign3dShapeHalf(B, W, H));
    const reach = line * 2 + 2.5;
    const depth = new Int8Array(count + 1).fill(-1);
    depth[0] = 0;
    let frontier = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (lab[i] === 0) frontier[i] = 1;
    for (let d = 1; d <= 8; d++) {
        const away = new Uint8Array(n);
        for (let i = 0; i < n; i++) away[i] = frontier[i] ? 0 : 1;
        const dist = sign3dEdt(away, W, H);
        const next = new Uint8Array(n);
        let found = false;
        for (let i = 0; i < n; i++) {
            const r = lab[i];
            if (r > 0 && depth[r] === -1 && dist[i] <= reach) { depth[r] = d; found = true; }
        }
        if (!found) break;
        for (let i = 0; i < n; i++) if (lab[i] > 0 && depth[lab[i]] === d) next[i] = 1;
        frontier = next;
    }
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = B[i] || (lab[i] > 0 && depth[lab[i]] % 2 !== 0 && depth[lab[i]] !== -1) ? 1 : 0;
    // Regions never reached (should not happen) are treated as letter body.
    for (let i = 0; i < n; i++) if (lab[i] > 0 && depth[lab[i]] === -1) out[i] = 1;
    return out;
}

// Typical half stroke width of a cleaned letter shape (median distance along its centre line).
function sign3dShapeHalf(shape, W, H) {
    const d = sign3dEdt(shape, W, H);
    const sk = sign3dThin(shape, W, H);
    const vals = [];
    for (let i = 0; i < sk.length; i++) if (sk[i] && d[i] > 0) vals.push(d[i]);
    if (!vals.length) return 0;
    vals.sort((a, b) => a - b);
    return vals[Math.floor(vals.length / 2)];
}

function sign3dInfinityMask(ch, fontCss, fsPx) {
    const S = 240;
    // The font's typical stroke ("H"), measured on the cleaned shape like every letter below.
    const hollow = sign3dIsHollowFont(fontCss);
    const refKey = fontCss + '|infref|' + sign3dFontReady(fontCss);
    if (!(refKey in SIGN3D_BULB_CACHE)) {
        const rf = sign3dGlyphField('H', fontCss, S);
        SIGN3D_BULB_CACHE[refKey] = rf ? sign3dShapeHalf(sign3dInfinityShape(rf.B, rf.W, rf.H, S, hollow, 'H'), rf.W, rf.H) : 0;
    }
    const hwRef = SIGN3D_BULB_CACHE[refKey] || sign3dStrokeHalf(fontCss, S);
    const f = sign3dGlyphField(ch, fontCss, S);
    if (!f) return null;
    const shapeKey = fontCss + '|' + ch + '|infshape2|' + sign3dFontReady(fontCss);
    const shape = SIGN3D_BULB_CACHE[shapeKey] || (SIGN3D_BULB_CACHE[shapeKey] = sign3dInfinityShape(f.B, f.W, f.H, S, hollow, ch));
    // This letter's own stroke, kept close to the font's (so every letter of the word matches).
    const hwOwnKey = shapeKey + '|hw';
    const hwOwn = SIGN3D_BULB_CACHE[hwOwnKey] || (SIGN3D_BULB_CACHE[hwOwnKey] = sign3dShapeHalf(shape, f.W, f.H) || hwRef);
    const hw = Math.max(hwRef * 0.75, Math.min(hwRef * 1.35, Math.sqrt(hwOwn * hwRef)));
    // A real infinity mirror letter: one bright LED line just inside the wall, then its
    // reflections — concentric copies of the letter's outline stepping into the depth, closer
    // together and quickly dimmer each time (perspective), the centre of the stroke stays dark.
    // How many fit follows the stroke width (2 for a thin script font, up to 6 for a heavy block
    // font) AND the size on screen: rings are never closer than ~3.5px, so small letters show
    // fewer, clean reflections instead of dense stripes.
    let n = hw >= 22 ? 6 : (hw >= 15 ? 5 : (hw >= 10 ? 4 : (hw >= 7 ? 3 : 2)));
    const hwScreen = fsPx > 0 ? hw / S * fsPx : 999;
    n = Math.max(2, Math.min(n, Math.floor((hwScreen * 0.7) / 3.5) + 1));
    // Screen px per mask px, and the drawing scale: the LED picture is drawn at the size it is
    // shown (device pixels, up to 3x the mask) so the dots stay sharp — never stretched / blurry.
    // (in ~12% steps, so dragging the size slider reuses the pictures already drawn)
    const pxu = fsPx > 0 ? Math.pow(1.12, Math.round(Math.log(fsPx / S) / Math.log(1.12))) : 1;
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const osc = Math.max(1, Math.min(3, Math.round(pxu * dpr * 4) / 4));
    // Lines at least ~0.85px wide on screen
    const wMin = Math.max(0.6, 0.85 / pxu);
    const key = fontCss + '|' + ch + '|inf10|' + n + '|' + Math.round(Math.log(pxu) / Math.log(1.12)) + '|' + osc + '|' + sign3dFontReady(fontCss);
    if (SIGN3D_BULB_CACHE[key]) return SIGN3D_BULB_CACHE[key];
    const { W, H, ox, base } = f;
    // Distance field of the letter shape and a slightly smoothed copy for the LED lines (no pixel
    // steps along curves) — cached per letter, so a new size only redraws the picture.
    const geoKey = shapeKey + '|geo';
    if (!SIGN3D_BULB_CACHE[geoKey]) {
        const d0 = sign3dEdt(shape, W, H);
        const sm = new Float32Array(W * H);
        for (let y = 1; y < H - 1; y++) {
            for (let x = 1; x < W - 1; x++) {
                const i = y * W + x;
                if (!d0[i]) continue;
                sm[i] = (d0[i] * 4 + d0[i - 1] + d0[i + 1] + d0[i - W] + d0[i + W]) / 8;
            }
        }
        SIGN3D_BULB_CACHE[geoKey] = { dist: d0, fld: sm, iso: {} };
    }
    const geo = SIGN3D_BULB_CACHE[geoKey];
    const dist = geo.dist;
    const fld = geo.fld;
    // A real infinity mirror letter: one row of LEDs just inside the wall, then its reflections —
    // copies of that LED row following the letter's outline into the depth, each one closer to the
    // last, smaller and dimmer (perspective); the centre of the stroke stays dark. LEDs show as
    // separate dots (like the strip in the client's photo) while they are big enough to see on
    // screen; tiny letters get clean continuous lines instead.
    const r0 = Math.max(1.8, hw * 0.15);
    const rEnd = hw * 0.86;
    const q = 0.66;
    const span = 1 - Math.pow(q, n - 1) || 1;
    const c = document.createElement('canvas');
    c.width = Math.round(W * osc);
    c.height = Math.round(H * osc);
    const g = c.getContext('2d');
    // Soft light of the LEDs on the mirror right next to the wall (no haze over the face).
    const spKey = 'spill' + hw.toFixed(2);
    let sp = geo[spKey];
    if (!sp) {
        sp = geo[spKey] = document.createElement('canvas');
        sp.width = W;
        sp.height = H;
        const sg = sp.getContext('2d');
        const id = sg.createImageData(W, H);
        for (let i = 0; i < W * H; i++) {
            const d = dist[i];
            if (!d) continue;
            id.data[i * 4] = 255;
            id.data[i * 4 + 1] = 255;
            id.data[i * 4 + 2] = 255;
            id.data[i * 4 + 3] = Math.round(0.13 * Math.exp(-d / Math.max(1.5, hw * 0.26)) * 255);
        }
        sg.putImageData(id, 0, 0);
    }
    g.imageSmoothingEnabled = true;
    g.drawImage(sp, 0, 0, c.width, c.height);
    g.save();
    g.scale(osc, osc);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const sprites = {};
    const sprite = (rd) => {
        const k = Math.round(rd * osc * 8);
        if (sprites[k]) return sprites[k];
        const R = Math.max(2, Math.ceil(rd * osc * 2.6));
        const sc = document.createElement('canvas');
        sc.width = sc.height = R * 2;
        const x = sc.getContext('2d');
        const gr = x.createRadialGradient(R, R, 0, R, R, R);
        const core = (rd * osc) / R;
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(Math.min(0.9, core * 0.6), 'rgba(255,255,255,1)');
        gr.addColorStop(Math.min(0.95, core), 'rgba(255,255,255,0.55)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr;
        x.fillRect(0, 0, R * 2, R * 2);
        return (sprites[k] = { c: sc, R: R / osc });
    };
    for (let k = n - 1; k >= 0; k--) {
        const depth = n > 1 ? k / (n - 1) : 0;
        const r = r0 + (rEnd - r0) * ((1 - Math.pow(q, k)) / span);
        const a = k === 0 ? 1 : 0.6 * Math.pow(0.62, k - 1);
        const isoKey = r.toFixed(2);
        const lines = geo.iso[isoKey] || (geo.iso[isoKey] = sign3dIsoLines(fld, W, H, r));
        if (!lines.length) continue;
        const step = Math.max(hw * 0.62 * (1 - 0.4 * depth), 1.2);
        let rd = Math.max(0.5 / pxu, hw * (k === 0 ? 0.1 : 0.068 * (1 - 0.45 * depth)));
        rd = Math.min(rd, step * 0.34);
        const dots = step * pxu >= 2.8 && rd * pxu >= 0.45;
        // The LED strip / its reflection as a faint continuous line (the only line when too small
        // for dots).
        g.globalAlpha = dots ? a * (k === 0 ? 0.5 : 0.36) : a;
        g.strokeStyle = '#ffffff';
        g.lineWidth = dots ? Math.max(wMin * 0.7, rd * 0.9) : Math.max(wMin, hw * (k === 0 ? 0.12 : 0.095 - depth * 0.035));
        g.beginPath();
        lines.forEach((ln) => {
            const p = ln.p;
            g.moveTo(p[0], p[1]);
            for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
            if (ln.closed) g.closePath();
        });
        g.stroke();
        if (!dots) continue;
        const spr = sprite(rd);
        g.globalAlpha = a;
        lines.forEach((ln) => {
            const pts = sign3dResample(ln, step);
            for (let i = 0; i < pts.length; i += 2) g.drawImage(spr.c, pts[i] - spr.R, pts[i + 1] - spr.R, spr.R * 2, spr.R * 2);
        });
    }
    g.restore();
    // Solid mask of the cleaned letter (only when something was filled in): the dark mirror face
    // over the filled ornaments, under the LED rings.
    let faceUrl = '';
    let filled = false;
    for (let i = 0; i < W * H; i++) if (shape[i] && !f.B[i]) { filled = true; break; }
    if (filled) {
        const fc = document.createElement('canvas');
        fc.width = W;
        fc.height = H;
        const fg = fc.getContext('2d');
        const fd = fg.createImageData(W, H);
        for (let i = 0; i < W * H; i++) if (shape[i]) { fd.data[i * 4] = 255; fd.data[i * 4 + 1] = 255; fd.data[i * 4 + 2] = 255; fd.data[i * 4 + 3] = 255; }
        fg.putImageData(fd, 0, 0);
        faceUrl = fc.toDataURL('image/png');
    }
    const res = { url: c.toDataURL('image/png'), face: faceUrl, x: -ox / S, y: -base / S, w: W / S, h: H / S };
    SIGN3D_BULB_CACHE[key] = res;
    return res;
}

// Logo placeholder for the Infinity Mirror "Logo Only" disc until a logo is uploaded.
function sign3dInfinityPlaceholder() {
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 400;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = '800 64px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('YOUR', 200, 168);
    g.fillText('LOGO', 200, 238);
    return c.toDataURL('image/png');
}

// Placeholder artwork for the 3D LED Lightbox face until the customer uploads a design.
// (Add to Cart still asks for a real upload — uploadedLogoUrl stays empty.)
function sign3dLightboxPlaceholder() {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 340;
    const g = c.getContext('2d');
    g.strokeStyle = 'rgba(120,120,135,0.75)';
    g.setLineDash([14, 10]);
    g.lineWidth = 5;
    g.beginPath();
    if (g.roundRect) g.roundRect(8, 8, 464, 324, 24); else g.rect(8, 8, 464, 324);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(110,110,125,0.85)';
    g.fillRect(200, 70, 80, 60);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(208, 122); g.lineTo(232, 92); g.lineTo(248, 110); g.lineTo(258, 100); g.lineTo(272, 122); g.closePath(); g.fill();
    g.beginPath(); g.arc(260, 84, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(80,80,95,0.95)';
    g.font = '800 34px Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('Your Logo / Design', 240, 205);
    g.font = '400 22px Arial, sans-serif';
    g.fillText('printed on the glossy acrylic face', 240, 245);
    return c.toDataURL('image/png');
}

function sign3dSplitList(value) {
    return String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
}

// Finish surface: Admin "Finish Surface", otherwise guessed from the label.
// Surfaces: glossy / matte / chrome (current client set) + the earlier matte_metal /
// gloss_metal / gloss_acrylic, which keep working for finishes already saved in Admin.
function sign3dFinishSurface(f) {
    const k = String((f && f.k) || '').trim().toLowerCase();
    if (['glossy', 'matte', 'chrome', 'matte_metal', 'gloss_metal', 'gloss_acrylic'].indexOf(k) > -1) return k;
    const l = String((f && f.l) || '').toLowerCase();
    if (/chrome|mirror|shine/.test(l)) return 'chrome';
    if (/metal/.test(l)) return /gloss|polish|shiny/.test(l) ? 'gloss_metal' : 'matte_metal';
    if (/matt?e|satin|flat/.test(l)) return 'matte';
    if (/acrylic/.test(l)) return 'gloss_acrylic';
    return 'glossy';
}

// Finish surface -> the existing preview finish overlay classes (face-* / backing finish-*).
function sign3dSurfaceToGroup(surface) {
    return {
        glossy: 'gloss', matte: 'standard', chrome: 'metallic',
        matte_metal: 'brushed_metal', gloss_metal: 'metallic', gloss_acrylic: 'gloss'
    }[surface] || 'standard';
}

// Built-in line icons for the add-on cards. Admin "Icon" picks one; empty = guessed from the label.
function sign3dAddonIconSvg(key, label) {
    const paths = {
        letters: '<path d="M4 21 11 3h2l7 18"/><path d="M7.5 13h9"/><path d="M10.2 9.5h3.6"/><path d="M8.5 21h7"/>',
        led: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/><path d="M12 7v4l-1.5 1.5"/><path d="M3 9h1.5M19.5 9H21M5.6 3.6l1 1M18.4 3.6l-1 1"/>',
        power: '<rect x="4" y="7" width="16" height="10" rx="2"/><path d="M13 9l-3 4h4l-3 4"/><path d="M2 10v4M22 10v4"/>',
        plug: '<path d="M8 3v5M14 3v5"/><path d="M6 8h10v3a5 5 0 0 1-10 0z"/><path d="M11 16v2a3 3 0 0 0 3 3h1a3 3 0 0 0 3-3v-4a2 2 0 0 1 4 0"/>',
        studs: '<rect x="4" y="3" width="6" height="18" rx="3"/><ellipse cx="17" cy="15" rx="4" ry="2"/><path d="M13 15v3c0 1.1 1.8 2 4 2s4-.9 4-2v-3"/>',
        screws: '<path d="M6 3h6l-1 3H7z"/><path d="M7 6h4l-.5 12L9 21l-1.5-3z"/><path d="M7.2 9.5l3.6-1M7.3 13l3.4-1M7.4 16.4l3-1"/><path d="M17.5 11l3 1.7v3.6l-3 1.7-3-1.7v-3.6z"/><circle cx="17.5" cy="14.5" r="1.2"/>',
        template: '<rect x="2.5" y="5" width="19" height="14" rx="1.5" stroke-dasharray="2.5 2"/><path d="M7 10l1.5-1v6"/><path d="M12 10.5v.01M12 13.5v.01"/><path d="M15 10l1.5-1v6"/>',
        diagram: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/><path d="M9 11h3v3H9zM9 14v3h6M12 12.5h3"/>',
        guide: '<path d="M2 5c3-1.3 6.5-1.3 10 1 3.5-2.3 7-2.3 10-1v14c-3-1.3-6.5-1.3-10 1-3.5-2.3-7-2.3-10-1z"/><path d="M12 6v14"/>',
        waterproof: '<path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z"/><path d="M12 8c-1.6 2.2-2.5 3.6-2.5 4.8a2.5 2.5 0 0 0 5 0c0-1.2-.9-2.6-2.5-4.8z"/>',
        package: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/><path d="M7.5 5.3l9 4.5"/>',
        tools: '<path d="M14.5 6.5a4 4 0 0 0 5 5L21 13l-8 8-2-2 8-8"/><path d="M14.5 6.5 9 1 7 3l5.5 5.5"/><path d="M3 21l6-6"/>',
        star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>'
    };
    let k = String(key || '').trim().toLowerCase();
    if (!paths[k]) {
        const l = String(label || '').toLowerCase();
        const rules = [
            ['diagram', /diagram|schematic/], ['template', /template|1:1|stencil/], ['guide', /guide|manual|instruction|book/],
            // Power before waterproof: "Outdoor/Indoor Power Supply" is a power supply, not a seal.
            ['power', /power|driver|supply|adapter|transformer/], ['waterproof', /waterproof|weather|ip6|outdoor|seal/],
            ['studs', /stud|spacer|standoff|stand-off/], ['screws', /screw|hardware|fixing|bolt|anchor/],
            ['package', /packag|box|crate|shipping|delivery/], ['plug', /wir|electr|cable|connect|plug|switch/],
            ['letters', /letter|logo|character/], ['led', /\bled\b|light|illumin|bulb|dimmer|remote/], ['letters', /sign|3d/],
            ['tools', /install|kit|tool|mount/]
        ];
        const hit = rules.find((r) => r[1].test(l));
        k = hit ? hit[0] : 'star';
    }
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[k] + '</svg>';
}

// Resolves a typed colour (hex with/without #, CSS colour name with/without spaces) to '#rrggbb', or null if not recognised.
function sign3dResolveCssColour(input) {
    let text = String(input || '').trim();
    if (!text) return null;
    if (/^([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(text)) text = '#' + text;
    const ctx = document.createElement('canvas').getContext('2d');
    const test = (value) => {
        ctx.fillStyle = '#010203';
        ctx.fillStyle = value;
        const a = ctx.fillStyle;
        ctx.fillStyle = '#040506';
        ctx.fillStyle = value;
        const b = ctx.fillStyle;
        return (a === b && a.charAt(0) === '#') ? a.toLowerCase() : null;
    };
    return test(text) || test(text.replace(/\s+/g, ''));
}

// ---- Liquid-size fix: options come from ONE JSON block (data-sign3d-options); markup is built here ----
function sign3dInjectIcons(root) {
    const svg = (d) => '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' + d + '</svg>';
    const reset = '<path d="M3 12a9 9 0 1 0 3-6.7L3 9"/><path d="M3 3v6h6"/>';
    const map = {
        '[data-undo-btn]': '<path d="M3 7v6h6"/><path d="M3 13a9 9 0 1 0 3-6.7L3 9"/>',
        '[data-redo-btn]': '<path d="M21 7v6h-6"/><path d="M21 13a9 9 0 1 1-3-6.7L21 9"/>',
        '[data-reset-colour-btn]': reset,
        '[data-reset-font-btn]': reset
    };
    Object.keys(map).forEach((selector) => {
        const btn = root.querySelector(selector);
        if (btn) btn.insertAdjacentHTML('afterbegin', svg(map[selector]));
    });
}

function sign3dBuildPricingConfig(options) {
    const pick = (cat) => options.filter((o) => o.c === cat);
    const s = options.find((o) => o.c === 'pricing_settings') || {};
    return {
        widthTiers: pick('width_tier').map((o) => ({ width: o.t, price: o.p, label: o.l })),
        letterHeightTiers: pick('letter_height_tier').map((o) => ({ height: o.t, adjustment: o.p, label: o.l })),
        letterCountTiers: pick('letter_count_tier').map((o) => ({ startsAt: o.t, surcharge: o.p, label: o.l })),
        depthTiers: pick('depth_tier').map((o) => ({ depth: o.t, surcharge: o.p, label: o.l })),
        settings: {
            outdoorPercent: s.oz ?? 15,
            outdoorMin: s.om ?? 200,
            includedLetters: s.il ?? 20,
            panelRate: s.pr ?? 0,
            baseLetterHeight: s.bh ?? 25,
            baseDepthLabel: s.bd || ''
        }
    };
}

// Builds selects (material, depth, mounting), wallpaper thumbs, add-on checkboxes and the letter-height range from the JSON block.
function sign3dHydrateOptions(root) {
    const raw = sign3dReadJson(root, '[data-sign3d-options]');
    const list = Array.isArray(raw) ? raw : [];
    // Case/whitespace-insensitive category match — Admin's "Category" field is free text,
    // so a stray capital letter or trailing space (e.g. "Wallpaper" instead of "wallpaper")
    // silently made byCat('wallpaper') return zero rows with the old strict === comparison,
    // even though the entries clearly existed in Admin. This never surfaced as an error —
    // it just looked like "no wallpapers configured" on the storefront.
    const normCat = (v) => String(v || '').trim().toLowerCase();
    const byCat = (cat) => list.filter((o) => normCat(o.c) === normCat(cat));

    const fillSelect = (selector, cat, decorate, dedicatedSelector) => {
        const select = root.querySelector(selector);
        if (!select) return;
        select.innerHTML = '';
        // Dedicated small JSON block first (independent of the big options JSON); big JSON kept as fallback.
        const dedicatedList = dedicatedSelector ? sign3dReadJson(root, dedicatedSelector) : [];
        const source = (Array.isArray(dedicatedList) && dedicatedList.length) ? dedicatedList : byCat(cat);
        source.forEach((o) => {
            const opt = document.createElement('option');
            opt.value = o.l;
            opt.textContent = o.l;
            opt.dataset.price = o.p || 0;
            if (decorate) decorate(opt, o);
            select.appendChild(opt);
        });
        if (select.options.length) select.selectedIndex = 0;
    };
    fillSelect('[data-material-select]', 'material', null, '[data-sign3d-materials]');
    fillSelect('[data-depth-select]', 'depth_tier', (opt, o) => { opt.value = o.t; opt.dataset.label = o.l; });
    const isMarqueeMode = root.dataset.sign3dMode === 'marquee';
    // Event Marquee and Infinity Mirror (client): "No Backing" is the freestanding sign.
    const freestandMode = isMarqueeMode || root.dataset.sign3dMode === 'infinity';
    fillSelect('[data-mounting-select]', 'mounting', (opt, o) => {
        opt.dataset.sortOrder = o.s;
        opt.dataset.image = o.i || '';
        // Event Marquee / Infinity Mirror: own Mounting card picture — the Admin "Event Marquee /
        // Infinity Mirror image" of this entry (3D Signs > Mounting), else the client's built-in
        // picture for its backing type (moz-mnt-*.jpg), else the shared Admin image as before.
        // 3D Illuminated Signs: its Admin "Image (3D)", else the same built-in client picture.
        if (root.dataset.sign3dMode === 'marquee' || root.dataset.sign3dMode === 'infinity' || root.dataset.sign3dMode === '3d') {
            const bt = String(o.b || '').trim().toLowerCase();
            const lt = String(o.l || '').toLowerCase();
            const type = ['none', 'raceway', 'rectangle', 'circle'].indexOf(bt) > -1 ? bt
                : /no\s*backing|without|none|freestand/.test(lt) ? 'none'
                    : /raceway/.test(lt) ? 'raceway'
                        : /circle|round/.test(lt) ? 'circle'
                            : /rect|square|panel/.test(lt) ? 'rectangle' : 'none';
            const builtIn = root.dataset['mnt' + type.charAt(0).toUpperCase() + type.slice(1)] || '';
            opt.dataset.image = root.dataset.sign3dMode === '3d' ? (o.i || builtIn || '') : (o.im || builtIn || o.i || '');
        }
        opt.dataset.backingType = o.b || '';
        opt.dataset.description = o.d || '';
        if (o.wmin) opt.dataset.wmin = o.wmin;
        if (o.wmax) opt.dataset.wmax = o.wmax;
        // Event Marquee / Infinity Mirror: "No Backing" means the sign is freestanding (stands on
        // the floor); every backing option is for wall mounting only.
        if (freestandMode) {
            const bNone = String(o.b || '').trim().toLowerCase();
            if (bNone === 'none' || (!bNone && /no\s*backing|without/i.test(o.l))) {
                opt.dataset.wallText = o.l;
                opt.dataset.wallDesc = o.d || '';
                if (!/freestand/i.test(o.l)) opt.textContent = o.l + ' (Freestanding)';
                opt.dataset.description = isMarqueeMode
                    ? 'Freestanding: the letters stand on the floor and plug into a standard power outlet — no backing panel or wall fixing needed.'
                    : 'Freestanding: the letters stand upright on the floor — no backing panel or wall fixing needed.';
                opt.dataset.freeText = opt.textContent;
                opt.dataset.freeDesc = opt.dataset.description;
            } else {
                opt.dataset.description = (o.d ? o.d + ' ' : '') + 'Designed for wall mounting only (not freestanding).';
            }
        }
    }, '[data-sign3d-mountings]');
    if (freestandMode) {
        // No separate Freestanding option: an Admin "Freestanding" mounting is dropped when a
        // No Backing option exists (No Backing already is the freestanding sign).
        const ms = root.querySelector('[data-mounting-select]');
        if (ms) {
            const opts = Array.from(ms.options);
            const hasNoBacking = opts.some((op) => op.dataset.backingType === 'none' && !/freestand/i.test(op.value));
            if (hasNoBacking) opts.forEach((op) => { if (/freestand/i.test(op.value)) op.remove(); });
            if (ms.options.length) ms.selectedIndex = 0;
        }
    }

    const lhInput = root.querySelector('[data-letter-height-input]');
    if (lhInput) {
        // Admin Pricing Settings min/max win; otherwise the range comes from the Letter Height tiers (previous behaviour).
        const limits = sign3dReadLimits(root);
        const tiers = byCat('letter_height_tier').map((o) => Number(o.t)).filter(Number.isFinite);
        const minCm = limits.lmin || (tiers.length ? Math.min.apply(null, tiers) : 10);
        const maxCm = limits.lmax || (tiers.length ? Math.max.apply(null, tiers) : 100);
        lhInput.dataset.minCm = minCm;
        lhInput.dataset.maxCm = maxCm;
        // Starting value = Admin Pricing Settings "Base Letter Height (cm)" (not the old fixed 25
        // from the Liquid), kept inside the min/max range. The input is still in cm at this point.
        const settingsRow = byCat('pricing_settings')[0];
        const baseCm = settingsRow && Number(settingsRow.bh) > 0 ? Number(settingsRow.bh) : (parseFloat(lhInput.value) || minCm);
        lhInput.value = Math.min(maxCm, Math.max(minCm, baseCm));
    }

    const thumbs = root.querySelector('[data-bg-thumbs]');
    if (thumbs) {
        // Dedicated small JSON block first (independent of the big options JSON); old path kept as fallback.
        const dedicatedWalls = sign3dReadJson(root, '[data-sign3d-wallpapers]');
        const walls = (Array.isArray(dedicatedWalls) && dedicatedWalls.length ? dedicatedWalls : byCat('wallpaper'))
            .map((o, i) => ({ o, i }))
            .sort((a, b) => ((Number(a.o.s) || 999999) - (Number(b.o.s) || 999999)) || (a.i - b.i))
            .map((x) => x.o);
        thumbs.innerHTML = '';
        walls.forEach((o, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sign3d-configurator__bg-thumb' + (idx === 0 ? ' is-selected' : '');
            btn.dataset.bgUrl = o.w || o.i || '';
            // Admin "Content Background Colour" (empty = auto from the image).
            btn.dataset.contentBg = o.cb || '';
            btn.dataset.sampleUrl = o.th || '';
            // Sign placement on this photo (Admin, % of the photo height): floor line for a
            // freestanding sign, wall-mounted sign centre and its max height. 0 / empty = automatic.
            btn.dataset.floorY = Number(o.fy) > 0 ? String(o.fy) : '';
            btn.dataset.wallY = Number(o.wy) > 0 ? String(o.wy) : '';
            btn.dataset.wallH = Number(o.wh) > 0 ? String(o.wh) : '';
            btn.dataset.mountMode = String(o.mm || '').trim().toLowerCase();
            btn.title = o.l;
            btn.setAttribute('aria-label', o.l);
            const img = document.createElement('img');
            // "th" is a properly small (120px) thumbnail — fixes the earlier limitation where
            // the thumbnail strip was loading the full 480px "i" image into a ~50px box.
            img.src = o.th || o.i || o.w || '';
            img.alt = o.l;
            img.width = 60;
            img.height = 45;
            img.loading = 'lazy';
            btn.appendChild(img);
            thumbs.appendChild(btn);
        });
        // Lightbox: one wall photo (client) = nothing to choose, so no thumbnail strip (it also sat
        // over the width measurement). More than one wallpaper ticked in Admin = the strip shows.
        const minWalls = root.dataset.sign3dMode === 'lightbox' ? 2 : 1;
        thumbs.style.display = walls.length >= minWalls ? '' : 'none';
    }

    // Add-ons as visual cards (tick box + icon + label), in Admin "Sort Order".
    // NOTE: the label text must stay the FIRST <span> inside the <label> — calculateTotal()
    // and Add to Cart read the add-on name with label.querySelector('span'). The tick box and
    // icon are <i> elements and the price is an <em> for that reason.
    // 3D LED Lightbox: the client's own order for its 8 add-ons (by label); any other add-on follows
    // in Admin "Sort Order". Other configurators: Admin "Sort Order" as before.
    const LIGHTBOX_ADDON_ORDER = ['installation guide', 'waterproof cable protection for outdoor applications', 'secure protective packaging',
        'premium led lighting system', 'outdoor/indoor power supply', 'pre-wired electrical connections', 'mounting screws and hardware'];
    const lbRank = (o) => {
        if (root.dataset.sign3dMode !== 'lightbox') return 0;
        const r = LIGHTBOX_ADDON_ORDER.indexOf(String(o.l || '').trim().toLowerCase());
        return r > -1 ? r : 100;
    };
    const addons = byCat('addon')
        .map((o, i) => ({ o, i }))
        .sort((a, b) => (lbRank(a.o) - lbRank(b.o)) || ((Number(a.o.s) || 999999) - (Number(b.o.s) || 999999)) || (a.i - b.i))
        .map((x) => x.o);
    const buildAddons = (boxSel, wrapSel, items, locked) => {
        const box = root.querySelector(boxSel);
        const wrap = root.querySelector(wrapSel);
        if (!box || !wrap) return;
        box.innerHTML = '';
        box.classList.add('sign3d-configurator__addon-grid');
        items.forEach((o) => {
            const label = document.createElement('label');
            label.className = 'sign3d-configurator__addon-card' + (locked ? ' is-locked is-checked' : '');
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.setAttribute('data-addon-checkbox', '');
            input.dataset.price = locked ? 0 : (o.p || 0);
            if (locked) { input.checked = true; input.disabled = true; }
            const tick = document.createElement('i');
            tick.className = 'sign3d-configurator__addon-tick';
            tick.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
            const icon = document.createElement('i');
            icon.className = 'sign3d-configurator__addon-icon';
            if (o.i) {
                const img = document.createElement('img');
                img.src = o.i;
                img.alt = '';
                img.loading = 'lazy';
                icon.appendChild(img);
            } else {
                icon.innerHTML = sign3dAddonIconSvg(o.ik, o.l);
            }
            const span = document.createElement('span');
            span.className = 'sign3d-configurator__addon-text';
            span.textContent = o.l;
            label.appendChild(input);
            label.appendChild(tick);
            label.appendChild(icon);
            label.appendChild(span);
            const price = Number(o.p) || 0;
            if (!locked && price > 0) {
                const em = document.createElement('em');
                em.className = 'sign3d-configurator__addon-price';
                em.textContent = sign3dMoney(root, price, true);
                label.appendChild(em);
            }
            if (!locked) input.addEventListener('change', () => label.classList.toggle('is-checked', input.checked));
            box.appendChild(label);
        });
        wrap.hidden = !items.length;
    };
    buildAddons('[data-addon-included]', '[data-addon-included-wrap]', addons.filter((o) => o.f), true);
    buildAddons('[data-addon-optional]', '[data-addon-optional-wrap]', addons.filter((o) => !o.f), false);
    const addonField = root.querySelector('[data-addon-field]');
    if (addonField) addonField.hidden = !addons.length;

    return list;
}

function initSign3dConfigurator(root) {
    sign3dInjectIcons(root);
    const sign3dOptions = sign3dHydrateOptions(root);
    sign3dBuildFontPicker(root);
    sign3dBuildOptionCards(root, '[data-illumination-select]', '[data-illumination-cards]', true);
    sign3dBuildOptionCards(root, '[data-mounting-select]', '[data-mounting-cards]', 'nonzero');
    sign3dBuildColourSwatches(root);
    sign3dBuildBulbSwatches(root);
    const previewText = root.querySelector('[data-preview-text]');
    const textInput = root.querySelector('[data-text-input]');
    const fontSelect = root.querySelector('[data-font-select]');
    const symbolButtons = root.querySelectorAll('[data-symbol-buttons] .sign3d-configurator__symbol-btn');
    const iconsContainer = root.querySelector('[data-preview-icons]');
    const symbolPositionRadios = root.querySelectorAll('[data-symbol-position-radio]');
    let selectedSymbols = [];
    let currentSymbolPosition = 'right';
    const illuminationSelect = root.querySelector('[data-illumination-select]');
    const sizeSelect = root.querySelector('[data-size-select]');
    const materialSelect = root.querySelector('[data-material-select]');
    const thicknessSelect = root.querySelector('[data-thickness-select]');
    const swatches = root.querySelectorAll('[data-colour-swatches] .sign3d-configurator__swatch');
    const colourNameLabel = root.querySelector('[data-colour-name-label]');
    const finishSelect = root.querySelector('[data-finish-select]');
    const mountingSelect = root.querySelector('[data-mounting-select]');
    const addonCheckboxes = root.querySelectorAll('[data-addon-checkbox]');
    const totalPriceEl = root.querySelector('[data-total-price]');
    const addToCartBtn = root.querySelector('[data-add-to-cart]');
    const addToCartStatus = root.querySelector('[data-add-to-cart-status]');
    const previewStage = root.querySelector('[data-preview-stage]');
    const previewInner = root.querySelector('[data-preview-inner]');
    const widthLabel = root.querySelector('[data-width-label]');
    const heightLabel = root.querySelector('[data-height-label]');
    const widthDimLine = root.querySelector('.sign3d-configurator__dim-line--width');
    const heightDimLine = root.querySelector('.sign3d-configurator__dim-line--height');
    const textFlex = root.querySelector('[data-text-flex]');
    const selectionBox = root.querySelector('[data-selection-box]');
    const previewBox = root.querySelector('[data-preview-box]');
    const previewInnerForLed = root.querySelector('[data-preview-inner]');
    // Marquee bulbs / Infinity tunnels are rebuilt only when wording, size, font or font-load state change.
    let bulbSignature = '';
    let tunnelSignature = '';
    // Marquee bulbs / Infinity tunnels: placed right away, but while the customer is typing they
    // are placed just after the last keystroke so typing / backspace never lag.
    let lastTypedAt = 0;
    let glyphDecorTimer = null;
    function runGlyphDecor() {
        glyphDecorTimer = null;
        try { placeMarqueeBulbs(); } catch (err) { console.error('[Mozemo 3D] marquee bulbs:', err); }
        try { placeInfinityTunnels(); } catch (err) { console.error('[Mozemo 3D] infinity tunnels:', err); }
    }
    function scheduleGlyphDecor() {
        const mode = root.dataset.sign3dMode;
        if (mode !== 'marquee' && mode !== 'infinity') return;
        if (Date.now() - lastTypedAt < 400) {
            clearTimeout(glyphDecorTimer);
            glyphDecorTimer = setTimeout(runGlyphDecor, 220);
            return;
        }
        if (glyphDecorTimer) { clearTimeout(glyphDecorTimer); glyphDecorTimer = null; }
        runGlyphDecor();
    }
    const bgThumbs = root.querySelectorAll('[data-bg-thumbs] .sign3d-configurator__bg-thumb');
    const wallpaperToggle = root.querySelector('[data-hide-wallpaper-toggle]');
    const wallpaperToggleLabel = root.querySelector('[data-wallpaper-toggle-label]');
    const measurementsLabel = root.querySelector('[data-measurements-label]');
    const ledToggle = root.querySelector('[data-led-toggle]');
    const ledLabel = root.querySelector('[data-led-label]');
    let selectedBgUrl = bgThumbs.length ? bgThumbs[0].dataset.bgUrl : ((previewBox && previewBox.dataset.defaultBg) || null);
    let wallpaperHidden = false;
    const alignButtons = root.querySelectorAll('[data-align-btn]');
    const selectAllBtn = root.querySelector('[data-select-all-btn]');
    const undoBtn = root.querySelector('[data-undo-btn]');
    const redoBtn = root.querySelector('[data-redo-btn]');
    const resetColourBtn = root.querySelector('[data-reset-colour-btn]');
    const resetScaleSizeBtn = root.querySelector('[data-reset-scale-size-btn]');
    const resetFontBtn = root.querySelector('[data-reset-font-btn]');
    const lhSlider = root.querySelector('[data-lh-slider]');
    const lhValueEl = root.querySelector('[data-lh-value]');
    const metalNoteEl = root.querySelector('[data-metal-note]');
    const backingEl = root.querySelector('[data-backing]');
    const backingColourBlock = root.querySelector('[data-backing-colour-block]');
    const installInfoEl = root.querySelector('[data-install-info]');
    const installBadgeEl = root.querySelector('[data-install-badge]');
    const installTextEl = root.querySelector('[data-install-text]');
    const electricianNoteEl = root.querySelector('[data-electrician-note]');
    const powerFieldEl = root.querySelector('[data-power-field]');
    const powerSelectEl = root.querySelector('[data-power-select]');
    const letterHeightRangeEl = root.querySelector('[data-lh-range]');
    const installBadges = (() => {
        const pickBadge = (cat) => { const o = sign3dOptions.find((x) => x.c === cat); return o ? (o.i || '') : ''; };
        const b = { electrician: pickBadge('install_electrician'), easy: pickBadge('install_easy') };
        return (b && !Array.isArray(b)) ? b : {};
    })();
    const powerAdapters = (() => {
        const list = sign3dReadJson(root, '[data-sign3d-power]');
        return (Array.isArray(list) ? list : [])
            .map((p, i) => ({ p, i }))
            .sort((a, b) => ((a.p.sort ?? 999999) - (b.p.sort ?? 999999)) || (a.i - b.i))
            .map((x) => x.p);
    })();

    // ---- NEW: live-measurement pricing engine (width/letter-height/letter-count/depth,
    // Indoor/Outdoor, logo upload with live scaling, price breakdown, final review) ----
    const pricingConfigEl = root.querySelector('[data-sign3d-pricing-config]');
    let pricingConfig = null;
    try {
        pricingConfig = sign3dBuildPricingConfig(sign3dOptions);
    } catch (err) {
        console.error('3D Sign Configurator: failed to parse pricing config JSON.', err);
        pricingConfig = null;
    }

    const modeButtons = root.querySelectorAll('[data-mode-btn]');
    const modePanels = root.querySelectorAll('[data-mode-panel]');
    const widthInput = root.querySelector('[data-width-input]');
    const letterHeightInput = root.querySelector('[data-letter-height-input]');
    // Marquee / Infinity letter height boxes from Admin. No rows = the typed height as before.
    // wp: Infinity Mirror size prices of this height (Admin "Size Prices"): [{ w: cm, p: price }].
    // 3D Illuminated Signs: only the heights that have 3D size prices (Admin "Size Prices (3D
    // Illuminated Signs)") — none set = the typed letter height and the old pricing, as before.
    const lhSource = root.dataset.sign3dMode === '3d'
        ? (() => {
            try {
                const all = JSON.parse((root.querySelector('[data-sign3d-lh-boxes]') || {}).textContent || '[]') || [];
                return (Array.isArray(all) ? all : []).filter((o) => o && sign3dParseWidthPrices(o.wp3).length);
            } catch (err) { return []; }
        })()
        : sign3dReadJson(root, '[data-sign3d-lh-boxes]');
    const lhBoxes = lhSource
        .map((o, i) => ({ l: String(o.l || '').trim(), h: Number(o.h) || 0, p: Number(o.p) || 0, sr: Number(o.sr) || 999999, i,
            wp: sign3dParseWidthPrices(root.dataset.sign3dMode === '3d' ? o.wp3 : (root.dataset.sign3dMode === 'marquee' ? o.wpm : o.wp)) }))
        .filter((o) => o.h > 0)
        .sort((a, b) => (a.sr - b.sr) || (a.h - b.h) || (a.i - b.i));
    let lhBox = lhBoxes[0] || null;
    // Marquee / Infinity / Lightbox have no Colour Intensity option (always the exact colour).
    // 3D Illuminated Signs too (client): no slider, the colour is always shown exactly (100%).
    const hasIntensity = false;
    const depthSelect = root.querySelector('[data-depth-select]');
    const indoorOutdoorRadios = root.querySelectorAll('[data-indoor-outdoor-radio]');
    const breakdownRows = root.querySelector('[data-breakdown-rows]');
    const uploadTriggerBtn = root.querySelector('[data-upload-trigger-btn]');
    const logoUploadInput = root.querySelector('[data-logo-upload-input]');
    const uploadFilenameEl = root.querySelector('[data-upload-filename]');
    const reviewBtn = root.querySelector('[data-review-btn]');
    const reviewModal = root.querySelector('[data-review-modal]');
    const reviewCloseBtn = root.querySelector('[data-review-close-btn]');
    const reviewConfirmBtn = root.querySelector('[data-review-confirm-btn]');
    const reviewSummaryEl = root.querySelector('[data-review-summary]');

    // Admin size limits (cm, 0 = not set) — see sign3dReadLimits().
    const sizeLimits = sign3dReadLimits(root);

    // ---- Material / Finish cards (Front, Side, Backing) ----
    // Finishes come from Admin "Material / Finish" (sign3d_option, category = finish). Each
    // illumination type may limit which finish handles are allowed per part (data-ff/sf/bf).
    const FINISH_SLOTS = ['front', 'side', 'backing'];
    const FINISH_SLOT_TITLES = { front: 'Front', side: 'Side', backing: root.dataset.sign3dMode === 'lightbox' ? 'Pole / Bracket' : 'Backing Mount' };
    const finishList = sign3dReadJson(root, '[data-sign3d-finishes]')
        .map((f, i) => ({ f, i }))
        .sort((a, b) => ((Number(a.f.s) || 999999) - (Number(b.f.s) || 999999)) || (a.i - b.i))
        .map((x) => x.f);
    const selectedFinish = { front: null, side: null, backing: null };

    let currentMode = 'text';
    let logoImg = null;
    let uploadedLogoUrl = null;
    let lastReviewData = null;

    // Logo upload state: local preview shows instantly, the server upload runs in the background.
    let logoPreviewSrc = null;
    let logoLocalObjectUrl = null;
    let logoUploadPromise = null;

    // Logo placement (Canva-style move/resize) + selection
    let logoOffsetX = 0;
    let logoOffsetY = 0;
    let logoScale = 1;
    let logoSelected = false;

    // Unit shown in the Width/Height inputs. Follows the Custom Size Slider tab. Default CM.
    let currentUnit = 'cm';

    // Over-2m notice, same as the LED Neon configurator (works for any unit).
    const oversizedNoticeEl = document.createElement('p');
    oversizedNoticeEl.className = 'sign3d-configurator__oversized-notice';
    oversizedNoticeEl.hidden = true;
    oversizedNoticeEl.textContent = '⚠️ Signs larger than 2 metres are manufactured and shipped in split sections due to oversized delivery and transportation requirements.';
    const widthFieldEl = widthInput ? widthInput.closest('.sign3d-configurator__field') : null;
    if (widthFieldEl) widthFieldEl.insertAdjacentElement('afterend', oversizedNoticeEl);
    let logoFileName = '';
    // Images larger than this (longest side, px) are shrunk in the browser before uploading.
    // Set to 0 to always upload the original file.
    const LOGO_MAX_DIMENSION = 2000;

    // 'text' = wording only, 'upload' = logo only, 'both' = wording + logo
    function hasText() { return currentMode !== 'upload'; }
    // Infinity Mirror "Logo Only": one round infinity mirror with the logo — sized and priced by
    // the overall width only, as ONE element (no letter height, no per-letter pricing).
    function isInfinityLogo() { return root.dataset.sign3dMode === 'infinity' && currentMode === 'upload'; }
    function hasLogo() { return currentMode !== 'text'; }
    // Name of the clicked design-type button when it differs from the base mode (e.g. "Graphic Print").
    let currentModeName = '';
    function designSourceLabel() {
        if (currentModeName) return currentModeName;
        if (currentMode === 'upload') return 'Uploaded Logo/Design';
        if (currentMode === 'both') return 'Wording + Logo';
        return 'Typed Wording';
    }
    function escapeHtml(str) {
        return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    // Shrinks big raster images before upload (much faster). PNG stays PNG (transparency kept).
    async function downscaleImageForUpload(file) {
        if (!LOGO_MAX_DIMENSION) return file;
        const type = file.type || '';
        if (type.indexOf('image/') !== 0 || type === 'image/svg+xml' || type === 'image/gif') return file;
        if (typeof createImageBitmap !== 'function') return file;
        try {
            const bmp = await createImageBitmap(file);
            const scale = Math.min(1, LOGO_MAX_DIMENSION / Math.max(bmp.width, bmp.height));
            if (scale === 1 && file.size < 1.5 * 1024 * 1024) { if (bmp.close) bmp.close(); return file; }
            const w = Math.max(1, Math.round(bmp.width * scale));
            const h = Math.max(1, Math.round(bmp.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
            if (bmp.close) bmp.close();
            const outType = type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
            const blob = await new Promise((resolve) => canvas.toBlob(resolve, outType, 0.86));
            if (!blob || blob.size >= file.size) return file;
            const base = file.name.replace(/\.[^.]+$/, '');
            return new File([blob], base + (outType === 'image/jpeg' ? '.jpg' : '.png'), { type: outType });
        } catch (err) {
            return file;
        }
    }

    function ensureLogoImgElement() {
        if (logoImg || !previewInner) return;
        logoImg = document.createElement('img');
        logoImg.className = 'sign3d-configurator__logo-preview-img';
        logoImg.alt = 'Your uploaded logo';
        logoImg.addEventListener('load', () => updatePreviewScale());
        logoImg.draggable = false;
        attachLogoInteraction(logoImg);
        previewInner.appendChild(logoImg);
    }

    function findAscendingTier(tiers, key, value) {
        if (!tiers || !tiers.length) return null;
        const sorted = tiers.slice().sort((a, b) => a[key] - b[key]);
        for (const tier of sorted) {
            if (value <= tier[key]) return tier;
        }
        return sorted[sorted.length - 1];
    }

    function findLetterCountTier(tiers, count) {
        if (!tiers || !tiers.length) return null;
        const sorted = tiers.slice().sort((a, b) => a.startsAt - b.startsAt);
        let applicable = null;
        sorted.forEach((tier) => {
            if (tier.startsAt <= count) applicable = tier;
        });
        return applicable;
    }

    // Stacked shadow layers simulate real acrylic/letter depth — more depth (mm) = more
    // visible extruded "steps" behind the front face. Works for both text (text-shadow)
    // and the uploaded logo image (drop-shadow filter, built separately below).
    function buildExtrusionShadow(depthMm) {
        const steps = Math.max(3, Math.min(14, Math.round((depthMm || 10) / 1.5)));
        const layers = [];
        for (let i = 1; i <= steps; i++) {
            const alpha = (0.28 + (i / steps) * 0.3).toFixed(2);
            layers.push(i + 'px ' + i + 'px 0 rgba(0,0,0,' + alpha + ')');
        }
        return layers.join(', ');
    }

    function buildExtrusionFilter(depthMm) {
        const steps = Math.max(3, Math.min(14, Math.round((depthMm || 10) / 1.5)));
        const layers = [];
        for (let i = 1; i <= steps; i++) {
            const alpha = (0.3 + (i / steps) * 0.3).toFixed(2);
            layers.push('drop-shadow(' + i + 'px ' + i + 'px 0 rgba(0,0,0,' + alpha + '))');
        }
        return layers.join(' ');
    }

    function updateDepthVisual() {
        const depthOption = depthSelect ? depthSelect.options[depthSelect.selectedIndex] : null;
        const depthMm = parseFloat(depthOption?.value) || 10;
        if (previewInnerForLed) {
            const deepLetters = root.dataset.sign3dMode === 'marquee' || root.dataset.sign3dMode === 'infinity';
            const depthScale = root.dataset.sign3dMode === 'infinity' ? 1.3 : 1;
            const depthFn = deepLetters ? (d, h, tone) => sign3dBuildLetterDepth(d, h, tone, depthScale) : sign3dBuildSideShadow;
            previewInnerForLed.style.setProperty('--sign3d-extrusion-shadow', depthFn(depthMm, selectedSideHex));
            previewInnerForLed.style.setProperty('--sign3d-extrusion-shadow-dark', depthFn(depthMm, selectedSideHex, 'dark'));
            previewInnerForLed.style.setProperty('--sign3d-extrusion-shadow-lit', depthFn(depthMm, selectedSideHex, 'lit'));
            previewInnerForLed.style.setProperty('--sign3d-light', selectedColourHex);
            if (root.dataset.sign3dMode === 'marquee') {
                // Open-face letters: the walls (rim + inner wall surfaces) are in the side colour;
                // the set-back face depends on the depth, so the letters are rebuilt when it changes.
                previewInnerForLed.style.setProperty('--sign3d-side', selectedSideHex || '#ffffff');
                try { scheduleGlyphDecor(); } catch (err) { /* letters not built yet */ }
            }
            if (root.dataset.sign3dMode === 'infinity') {
                previewInnerForLed.style.setProperty('--sign3d-side', selectedSideHex || '#111111');
                previewInnerForLed.style.setProperty('--sign3d-inf-rings', sign3dInfinityRings(selectedColourHex || '#29d3ff', ledOn));
            }
        }
        if (logoImg) {
            logoImg.style.filter = buildLogoIlluminationFilter(depthMm);
        }
        updateWallGlow();
    }

    // ---- 3D Illuminated Signs: light from the sign on the wall behind it (client) ----
    // Front-Lit: no glow on the wall (the light only comes out of the face). Backlit, Front &
    // Backlit and Fully Illuminated: a soft wash of light in the LED colour on the wall / backing
    // panel around the sign — strongest for backlit (the light shines onto the wall), softer for
    // the others. Drawn behind the sign (above the wallpaper and the backing panel), following
    // the sign wherever it is placed. LED Off = none.
    var wallGlowEl = null;
    function updateWallGlow(rect) {
        try {
            if (root.dataset.sign3dMode !== '3d' || !previewStage) return;
            const key = getIlluminationKey();
            const looks = {
                backlit: { a: 0.55, spread: 0.55 },
                front_back_lit: { a: 0.38, spread: 0.45 },
                fully_illuminated: { a: 0.32, spread: 0.5 }
            };
            // Client: the glow is a tight halo around the letters (CSS / logo filter), not a wide
            // wash on the wall — the wash is switched off.
            const look = null; // was: ledOn ? looks[key] : null
            if (look && !rect) rect = getSignContentRect();
            if (!look || !rect || !rect.width || !rect.height) {
                if (wallGlowEl) wallGlowEl.hidden = true;
                return;
            }
            if (!wallGlowEl) {
                wallGlowEl = document.createElement('i');
                wallGlowEl.className = 'sign3d-configurator__wall-glow';
                wallGlowEl.setAttribute('aria-hidden', 'true');
                if (previewInner && previewInner.parentNode === previewStage) previewStage.insertBefore(wallGlowEl, previewInner);
                else previewStage.insertBefore(wallGlowEl, previewStage.firstChild);
            }
            const st = previewStage.getBoundingClientRect();
            const padX = rect.width * look.spread * 0.2 + rect.height * 0.7;
            const padY = rect.height * (0.5 + look.spread * 0.5);
            const rgb = sign3dParseHex(selectedColourHex || '#ffffff');
            const c = (a) => 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + a.toFixed(3) + ')';
            wallGlowEl.hidden = false;
            wallGlowEl.style.left = (rect.left - st.left - padX) + 'px';
            wallGlowEl.style.top = (rect.top - st.top - padY) + 'px';
            wallGlowEl.style.width = (rect.width + padX * 2) + 'px';
            wallGlowEl.style.height = (rect.height + padY * 2) + 'px';
            wallGlowEl.style.background = 'radial-gradient(ellipse closest-side at 50% 50%, '
                + c(look.a) + ' 0%, ' + c(look.a * 0.8) + ' 30%, ' + c(look.a * 0.38) + ' 62%, ' + c(0) + ' 100%)';
        } catch (err) {
            /* called during start-up before everything exists — drawn on the next update */
        }
    }

    // Logo keeps its own proportions; its width follows the same size share as the wording
    // (targetW from updatePreviewScale), limited by the free preview height.
    function updateLogoPreviewSize(widthCm, heightCm, targetW) {
        if (!logoImg) return;
        const aspect = (logoImg.naturalWidth || 1) / (logoImg.naturalHeight || 1);
        const area = previewFreeArea();
        let maxH = area.h * 0.95 / lightboxScale();
        if (currentMode === 'both') maxH *= 0.55; // leave room for the text below the logo
        const lbRow = lightboxRow();
        let w = Math.max(100, lbRow ? area.w * 0.7 / lightboxScale() : (targetW || area.w * 0.7));
        let h = w / aspect;
        if (h > maxH) { h = maxH; w = h * aspect; }
        // Lightbox size boxes: the box size comes from the chosen size, the design sits inside it.
        const lbBox = lbRow ? lightboxBoxPx(lbRow) : null;
        if (lbBox) {
            w = lbBox.w * lbBox.inner;
            h = w / aspect;
            if (h > lbBox.h * lbBox.inner) { h = lbBox.h * lbBox.inner; w = h * aspect; }
        }
        if (isInfinityLogo()) {
            // Round infinity mirror: the overall width is the diameter; the logo sits inside it.
            // Every size shows a different diameter (the largest that fits the preview height
            // scaled by the chosen size) — it no longer stops at one size. The logo fills most of
            // the disc; the infinity rings run around its edge.
            const full = area.w * SIZE_MAX_FILL;
            const maxD = Math.min(full, area.h * 0.92);
            const d = Math.round(Math.max(90, maxD * Math.min(1, (targetW || full * 0.6) / full)));
            w = d;
            h = d;
            logoImg.classList.add('sign3d-infinity-disc');
            logoImg.style.padding = Math.round(d * 0.13) + 'px';
            logoImg.style.setProperty('--sign3d-inf-rim', Math.max(4, Math.round(d * 0.035)) + 'px');
        } else {
            logoImg.classList.remove('sign3d-infinity-disc');
            logoImg.style.padding = '';
        }
        logoImg.style.width = Math.round(w) + 'px';
        logoImg.style.height = Math.round(h) + 'px';
        logoImg.style.objectFit = 'contain';
        // Manual placement is off, so always start from a clean scale/offset (zoom is driven by Overall Width now).
        if (!SIGN3D_ALLOW_MANUAL_PLACEMENT) { logoScale = 1; logoOffsetX = 0; logoOffsetY = 0; }
        // Wall Hanging: box + bracket together stay centred (the bracket is on the left).
        if (lbBox) logoOffsetX = lbBox.shift;
        applyLogoTransform();
        constrainLogo();
    }

    // ---------- Units ----------
    const UNIT_FACTORS = { cm: 1, mm: 0.1, inch: 2.54, in: 2.54, ft: 30.48 };
    function unitFactor() { return UNIT_FACTORS[currentUnit] || 1; }
    function roundNice(v) { return Math.round(v * 100) / 100; }
    function getWidthCm() { return roundNice((parseFloat(widthInput && widthInput.value) || 0) * unitFactor()); }
    function getHeightCm() {
        if (isInfinityLogo()) return getWidthCm();
        return roundNice((parseFloat(letterHeightInput && letterHeightInput.value) || 0) * unitFactor());
    }
    function formatDim(cm) { return roundNice(cm / unitFactor()) + ' ' + currentUnit; }

    function refreshUnitLabels() {
        root.querySelectorAll('.sign3d-configurator__measure-unit').forEach((el) => { el.textContent = currentUnit; });
        [widthInput, letterHeightInput].forEach((input) => {
            if (input) input.step = currentUnit === 'cm' ? '0.5' : 'any';
        });
    }

    // Switching unit keeps the SAME physical size: values in the inputs are converted.
    function setUnit(unit) {
        const next = UNIT_FACTORS[unit] ? unit : 'cm';
        if (next === currentUnit) {
            refreshUnitLabels();
            return;
        }
        const wCm = getWidthCm();
        const hCm = getHeightCm();
        currentUnit = next;
        if (widthInput && widthInput.value !== '') widthInput.value = roundNice(wCm / unitFactor());
        if (letterHeightInput && letterHeightInput.value !== '') letterHeightInput.value = roundNice(hCm / unitFactor());
        refreshUnitLabels();
        updatePreviewScale();
        calculateTotal();
        syncSliderFromWidth();
        // Lightbox size boxes: labels in the new unit.
        if (root.dataset.sign3dMode === 'lightbox' && lbSize) renderLbCards();
        if (sizeBoxMode(root.dataset.sign3dMode)) applyInfSize();
    }

    // ---------- Logo: move / resize / stay inside the preview ----------
    function applyLogoTransform() {
        if (!logoImg) return;
        logoImg.style.transform = 'translate(' + logoOffsetX + 'px, ' + logoOffsetY + 'px) scale(' + logoScale + ')';
    }

    function getLogoBounds() {
        const pr = previewBox.getBoundingClientRect();
        let right = pr.right - 8;
        const panel = root.querySelector('.sign3d-configurator__panel');
        if (panel) {
            const q = panel.getBoundingClientRect();
            if (q.top < pr.bottom && q.bottom > pr.top && q.left > pr.left + 120) right = Math.min(right, q.left - 8);
        }
        return { left: pr.left + 8, top: pr.top + 8, right, bottom: pr.bottom - 100 };
    }

    function constrainLogo() {
        if (!logoImg || !previewBox || logoImg.style.display === 'none') return;
        const b = getLogoBounds();
        let r = logoImg.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const fit = Math.min(1, (b.right - b.left) / r.width, (b.bottom - b.top) / r.height);
        if (fit < 1) {
            logoScale = Math.max(0.2, logoScale * fit);
            applyLogoTransform();
            r = logoImg.getBoundingClientRect();
        }
        let dx = 0;
        let dy = 0;
        if (r.left < b.left) dx = b.left - r.left; else if (r.right > b.right) dx = b.right - r.right;
        if (r.top < b.top) dy = b.top - r.top; else if (r.bottom > b.bottom) dy = b.bottom - r.bottom;
        if (dx || dy) {
            logoOffsetX += dx;
            logoOffsetY += dy;
            applyLogoTransform();
        }
    }

    function selectLogo() {
        hideSelectionBox();
        logoSelected = true;
        showSelectionBoxAround(logoImg);
    }

    function attachLogoInteraction(img) {
        if (!SIGN3D_ALLOW_MANUAL_PLACEMENT) return;
        let startX = 0;
        let startY = 0;
        let startOffX = 0;
        let startOffY = 0;
        let moved = false;

        img.addEventListener('pointerdown', (event) => {
            event.preventDefault();
            event.stopPropagation();
            img.setPointerCapture(event.pointerId);
            moved = false;
            startX = event.clientX;
            startY = event.clientY;
            startOffX = logoOffsetX;
            startOffY = logoOffsetY;
            selectLogo();
        });

        img.addEventListener('pointermove', (event) => {
            if (!img.hasPointerCapture(event.pointerId)) return;
            const dx = event.clientX - startX;
            const dy = event.clientY - startY;
            if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
            logoOffsetX = startOffX + dx;
            logoOffsetY = startOffY + dy;
            applyLogoTransform();
            constrainLogo();
            if (logoSelected) showSelectionBoxAround(img);
            updateDimensionLines();
        });

        img.addEventListener('pointerup', (event) => {
            if (img.hasPointerCapture(event.pointerId)) img.releasePointerCapture(event.pointerId);
            if (moved) pushHistory();
        });
    }

    window.addEventListener('resize', () => updatePreviewScale());

    function showLogoPreview(src) {
        ensureLogoImgElement();
        if (!logoImg) return;
        logoImg.src = src;
        logoPreviewSrc = src;
        logoImg.style.display = hasLogo() ? 'block' : 'none';
        updatePreviewScale();
        updateDepthVisual();
        updateDimensionLines();
    }

    function setMode(mode) {
        currentMode = mode;
        const showText = mode !== 'upload';
        const showLogo = mode !== 'text';

        modeButtons.forEach((btn) => btn.classList.toggle('is-selected', btn.dataset.modeBtn === mode && (btn.dataset.modeName || '') === currentModeName));
        modePanels.forEach((panel) => {
            const key = panel.dataset.modePanel;
            panel.hidden = !((key === 'text' && showText) || (key === 'upload' && showLogo));
        });

        if (previewInner) previewInner.classList.toggle('mode-both', mode === 'both');
        if (root.dataset.sign3dMode === 'infinity') {
            const lhField = root.querySelector('[data-letter-height-field]');
            if (lhField) lhField.hidden = mode === 'upload';
            // Logo Only: priced at the first height row (the height step is hidden for the round mirror).
            if (mode === 'upload' && typeof lhBoxes !== 'undefined' && lhBoxes.length) lhBox = lhBoxes[0];
            // Logo Only (client): no mounting choice — the round mirror is always wall mounted on
            // standoffs ("No Backing", no panel charge); the Mounting step is hidden.
            const ms = root.querySelector('[data-mounting-select]');
            const mField = ms ? (root.querySelector('[data-mounting-cards]') || ms).closest('.sign3d-configurator__field') : null;
            if (mField) {
                const lab = mField.querySelector('[data-step]');
                if (lab) lab.hidden = mode === 'upload';
                root.classList.toggle('moz-inf-logo-nomount', mode === 'upload');
            }
            if (ms && mode === 'upload') {
                const none = Array.from(ms.options).findIndex((o) => String(o.dataset.backingType || '').toLowerCase() === 'none' || /no\s*backing/i.test(o.value));
                if (none > -1 && ms.selectedIndex !== none) {
                    ms.selectedIndex = none;
                    try { ms.dispatchEvent(new Event('change', { bubbles: true })); } catch (err) { /* start-up */ }
                }
            }
            if (previewInner) previewInner.classList.toggle('mode-infinity-logo', mode === 'upload');
            if (mode === 'upload' && !logoPreviewSrc) showLogoPreview(sign3dInfinityPlaceholder());
        }
        if (textFlex) textFlex.style.display = showText ? '' : 'none';
        if (iconsContainer) iconsContainer.style.display = showText ? '' : 'none';
        if (logoImg) logoImg.style.display = (showLogo && logoPreviewSrc) ? 'block' : 'none';

        const letterHeightLabelEl = letterHeightInput
            ? letterHeightInput.closest('.sign3d-configurator__field')?.querySelector('.sign3d-configurator__label')
            : null;
        if (letterHeightLabelEl) {
            const lhTextEl = letterHeightLabelEl.querySelector('[data-step-text]');
            if (lhTextEl) lhTextEl.textContent = mode === 'upload' ? 'Overall Height' : 'Letter / Element Height';
        }
        const uploadLabelEl = root.querySelector('[data-mode-panel="upload"] .sign3d-configurator__label');
        if (uploadLabelEl) {
            // Numbering is handled automatically by renumberSteps().
            const fontFieldEl = root.querySelector('[data-font-field]');
            // Event Marquee has one fixed font, so its font menu stays hidden.
            // Event Marquee shows the font menu only when more than one approved font exists.
            if (fontFieldEl) fontFieldEl.hidden = !showText || (root.dataset.sign3dMode === 'marquee' && Number(root.dataset.sign3dFontCount || 1) < 2);
            renumberSteps();
        }

        if (lhBox && sizeBoxMode(root.dataset.sign3dMode)) {
            try {
                applyInfSize();
                renderLhBoxes();
                calculateTotal();
            } catch (err) { /* start-up: done by initLhBoxes */ }
        }
        renderLetters();
        hideSelectionBox();
        updatePreviewScale();
        updateDepthVisual();
        calculateTotal();
        renumberSteps();
        updateDimensionLines();
    }

    function setUploadStatus(text) {
        if (uploadFilenameEl) uploadFilenameEl.textContent = text;
    }

    async function handleLogoUpload(file) {
        if (!file) return;
        if (file.size > 20 * 1024 * 1024) {
            setUploadStatus('File is larger than 20MB — please choose a smaller file.');
            return;
        }

        logoFileName = file.name;
        logoOffsetX = 0;
        logoOffsetY = 0;
        logoScale = 1;
        uploadedLogoUrl = null;
        if (logoLocalObjectUrl) {
            URL.revokeObjectURL(logoLocalObjectUrl);
            logoLocalObjectUrl = null;
        }

        // Instant preview from the local file — no waiting for the server.
        if ((file.type || '').indexOf('image/') === 0) {
            logoLocalObjectUrl = URL.createObjectURL(file);
            showLogoPreview(logoLocalObjectUrl);
        } else {
            logoPreviewSrc = null;
            if (logoImg) logoImg.style.display = 'none';
        }

        setUploadStatus('Uploading "' + file.name + '"...');

        const task = (async () => {
            const prepared = await downscaleImageForUpload(file);
            const formData = new FormData();
            formData.append('file', prepared);
            const response = await fetch('/apps/neon-pricing', { method: 'POST', body: formData });
            if (!response.ok) throw new Error('Upload failed with status ' + response.status);
            const data = await response.json();
            if (data.error || !data.fileUrl) throw new Error(data.error || 'No file URL returned');
            return data.fileUrl;
        })();
        logoUploadPromise = task;

        try {
            const url = await task;
            if (logoUploadPromise !== task) return; // a newer file replaced this one
            uploadedLogoUrl = url;
            if (!logoPreviewSrc) showLogoPreview(url);
            setUploadStatus('Uploaded: ' + file.name);
        } catch (err) {
            if (logoUploadPromise !== task) return;
            console.error('3D Sign Configurator: logo upload failed.', err);
            setUploadStatus('Upload failed — please try again.');
        } finally {
            if (logoUploadPromise === task) logoUploadPromise = null;
        }
    }

    function renderBreakdown(lines) {
        if (!breakdownRows) return;
        breakdownRows.innerHTML = '';
        lines.forEach((line) => {
            const row = document.createElement('div');
            row.className = 'sign3d-configurator__breakdown-row';
            const labelSpan = document.createElement('span');
            labelSpan.textContent = line.label + (line.note ? ' ' + line.note : '');
            const valueSpan = document.createElement('span');
            valueSpan.textContent = line.valueText || (line.included ? 'Included' : sign3dMoney(root, line.value, true));
            if (line.included || line.valueText) valueSpan.classList.add('is-included');
            row.appendChild(labelSpan);
            row.appendChild(valueSpan);
            breakdownRows.appendChild(row);
        });
    }

    function populateReviewSummary() {
        if (!reviewSummaryEl || !lastReviewData) return;
        const d = lastReviewData;
        const rows = [
            ['Design Source', designSourceLabel()],
            ['Overall Width', formatDim(d.widthCm)],
            [d.mode === 'upload' ? 'Overall Height' : 'Letter Height', formatDim(d.letterHeightCm)],
        ];
        if (d.hasText && d.typedText) rows.push(['Wording', escapeHtml(d.typedText)]);
        if (d.hasText) rows.push(['Letters/Characters', String(d.letterCount)]);
        if (d.hasText && d.symbolLabels.length) rows.push(['Symbols', escapeHtml(d.symbolLabels.join(', ')) + ' (' + d.symbolPosition + ')']);
        if (d.hasLogo) rows.push(['Logo File', escapeHtml(d.logoName || 'Uploaded')]);

        if (d.hasText && fontSelect && fontSelect.selectedIndex > -1) rows.push(['Font', escapeHtml(fontSelect.options[fontSelect.selectedIndex].textContent.trim())]);
        rows.push(['Lighting', d.illuminationLabel]);
        if (bulbSwatches.length) {
            const bt = MQ_BULB_TYPES[bulbType] || MQ_BULB_TYPES.led;
            rows.push(['Bulb Type', escapeHtml(bt.label + ' (' + bt.spec + ')')]);
            rows.push(['Bulb Colour', bulbType === 'glass' ? 'Warm White (clear glass)' : escapeHtml(selectedBulbName || '')]);
            const notes = bulbType === 'led' && bulbNotesInput ? bulbNotesInput.value.trim() : '';
            if (notes) rows.push(['Bulb Colour Instructions', escapeHtml(notes)]);
        }
        if (root.dataset.sign3dMode === 'lightbox') { rows.push(['Shape', escapeHtml(lbShape ? lbShape.l : '')]); rows.push(['Lighting', lbSides === 'double' ? 'Double-Sided' : 'Front-Facing']); }
        if (!root.dataset.frontOff) rows.push([root.dataset.frontLabel || 'Front Colour', d.colourName + ' (' + d.colourGroupLabel + ')']);
        if (hasIntensity) rows.push(['Colour Intensity', colourIntensity + '%']);
        rows.push([root.dataset.sideLabel || 'Side Colour', d.sideColourName]);
        rows.push(['Material', d.materialLabel]);

        rows.push(['Mounting', d.mountingLabel]);
        if (root.dataset.sign3dMode === 'lightbox' && getBackingType() === 'bracket') rows.push(['Mounting Bracket', (LBX_BRACKETS[lbBracket] || LBX_BRACKETS.round).label]);
        if (d.backingColourName) rows.push(['Backing Colour', d.backingColourName]);
        if (d.powerSupply) rows.push(['Power Supply', escapeHtml(d.powerSupply)]);
        rows.push(['Installation', d.installNote]);
        if (d.addonLabels.length) rows.push(['Add-ons', d.addonLabels.join(', ')]);
        rows.push(['Construction', d.isOutdoor ? 'Outdoor' : 'Indoor']);
        rows.push(['Total Price', sign3dMoney(root, d.total)]);

        reviewSummaryEl.innerHTML = rows.map((r) =>
            '<div class="sign3d-configurator__review-row"><span>' + r[0] + '</span><strong>' + r[1] + '</strong></div>'
        ).join('');
    }

    function openReviewModal() {
        calculateTotal();
        populateReviewSummary();
        if (reviewModal) reviewModal.hidden = false;
    }

    function closeReviewModal() {
        if (reviewModal) reviewModal.hidden = true;
    }
    // ---- END NEW state/helpers ----

    let historyStack = [];
    let historyIndex = -1;
    let groupOffsetX = 0;
    let groupOffsetY = 0;
    let letterOffsets = [];
    let letterScales = [];
    let groupScale = 1;
    let baseFontSize = 44;
    let selectedLetterIndex = null;

    let selectedColourHex = swatches.length ? swatches[0].dataset.colourHex : '#ffffff';
    let selectedColourPrice = swatches.length ? parseFloat(swatches[0].dataset.colourPrice) || 0 : 0;
    let selectedColourGroup = swatches.length ? (swatches[0].dataset.colourGroup || 'standard') : 'standard';
    const sideSwatches = root.querySelectorAll('[data-side-colour-swatches] .sign3d-configurator__swatch');
    const sideColourNameLabel = root.querySelector('[data-side-colour-name-label]');
    let selectedSideHex = sideSwatches.length ? sideSwatches[0].dataset.colourHex : '#000000';
    let selectedSideName = sideSwatches.length ? sideSwatches[0].dataset.colourName : '';
    let selectedSideGroup = sideSwatches.length ? (sideSwatches[0].dataset.colourGroup || 'standard') : 'standard';
    const backSwatches = root.querySelectorAll('[data-back-colour-swatches] .sign3d-configurator__swatch');
    const backColourNameLabel = root.querySelector('[data-back-colour-name-label]');
    const bulbSwatches = root.querySelectorAll('[data-bulb-colour-swatches] .sign3d-configurator__swatch');
    const bulbNameLabel = root.querySelector('[data-bulb-colour-name-label]');
    let selectedBulbHex = '';
    let selectedBulbName = '';
    const defaultBackSwatch = root.querySelector('[data-back-colour-swatches] .sign3d-configurator__swatch.is-selected') || backSwatches[0] || null;
    let selectedBackHex = defaultBackSwatch ? defaultBackSwatch.dataset.colourHex : '#111111';
    let selectedBackName = defaultBackSwatch ? defaultBackSwatch.dataset.colourName : '';
    let selectedBackGroup = defaultBackSwatch ? (defaultBackSwatch.dataset.colourGroup || 'standard') : 'standard';
    let currentTotal = 0;
    // Front colour intensity (%): 100 = the exact colour at full saturation; lower = softer / lighter.
    let colourIntensity = 100;

    function applyLetterTransform(span, i) {
        const off = letterOffsets[i] || { x: 0, y: 0 };
        const scale = letterScales[i] || 1;
        span.style.transform = 'translate(' + (groupOffsetX + off.x) + 'px, ' + (groupOffsetY + off.y) + 'px) scale(' + scale + ')';
    }

    function attachResizeHandles() {
        if (!SIGN3D_ALLOW_MANUAL_PLACEMENT) return;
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
                const startScale = logoSelected ? logoScale : (selectedLetterIndex !== null ? (letterScales[selectedLetterIndex] || 1) : groupScale);

                const onMove = (moveEvent) => {
                    const dist = Math.hypot(moveEvent.clientX - centerX, moveEvent.clientY - centerY) || 1;
                    const factor = dist / startDist;
                    const newScale = Math.min(3, Math.max(0.3, startScale * factor));
                    resizeMoved = true;

                    if (logoSelected) {
                        logoScale = newScale;
                        applyLogoTransform();
                        constrainLogo();
                        showSelectionBoxAround(logoImg);
                        updateDimensionLines();
                    } else if (selectedLetterIndex !== null) {
                        letterScales[selectedLetterIndex] = newScale;
                        const span = textFlex.querySelector('[data-letter-index="' + selectedLetterIndex + '"]');
                        applyLetterTransform(span, selectedLetterIndex);
                        showSelectionBoxAround(span);
                    } else {
                        groupScale = newScale;
                        if (textFlex) textFlex.style.fontSize = (baseFontSize * groupScale) + 'px';
                        showSelectionBoxAround(textFlex);
                    }
                };

                let resizeMoved = false;

                const onUp = (upEvent) => {
                    handle.releasePointerCapture(upEvent.pointerId);
                    handle.removeEventListener('pointermove', onMove);
                    handle.removeEventListener('pointerup', onUp);
                    if (resizeMoved) pushHistory();
                };

                handle.addEventListener('pointermove', onMove);
                handle.addEventListener('pointerup', onUp);
            });
        });
    }

    function refreshAllLetterTransforms() {
        if (!textFlex) return;
        textFlex.querySelectorAll('.sign3d-configurator__letter').forEach((span) => {
            applyLetterTransform(span, Number(span.dataset.letterIndex));
        });
    }

    function hideSelectionBox() {
        if (selectionBox) selectionBox.hidden = true;
        if (selectAllBtn) selectAllBtn.hidden = true;
        logoSelected = false;
        if (textFlex) {
            textFlex.querySelectorAll('.sign3d-configurator__letter').forEach((s) => s.classList.remove('is-selected'));
        }
    }

    function showSelectionBoxAround(el) {
        if (!SIGN3D_ALLOW_MANUAL_PLACEMENT) return;
        if (!selectionBox || !previewStage || !el) return;
        if (!measurementsVisible) return;
        const stageRect = previewStage.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        selectionBox.style.left = (elRect.left - previewInner.getBoundingClientRect().left - 6) + 'px';
        selectionBox.style.top = (elRect.top - previewInner.getBoundingClientRect().top - 6) + 'px';
        selectionBox.style.width = (elRect.width + 12) + 'px';
        selectionBox.style.height = (elRect.height + 12) + 'px';
        selectionBox.hidden = false;
    }

    function selectLetter(index) {
        selectedLetterIndex = index;
        textFlex.querySelectorAll('.sign3d-configurator__letter').forEach((s) => {
            s.classList.toggle('is-selected', Number(s.dataset.letterIndex) === index);
        });
        const target = textFlex.querySelector('[data-letter-index="' + index + '"]');
        showSelectionBoxAround(target);
        if (selectAllBtn) selectAllBtn.hidden = false;
    }

    function selectGroup() {
        selectedLetterIndex = null;
        hideSelectionBox();
        showSelectionBoxAround(textFlex);
    }

    function attachLetterDrag(span, i) {
        if (!SIGN3D_ALLOW_MANUAL_PLACEMENT) return;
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

        span.addEventListener('pointermove', (event) => {
            if (!span.hasPointerCapture(event.pointerId)) return;
            const dx = event.clientX - startX;
            const dy = event.clientY - startY;
            if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;

            if (draggingWholeGroup) {
                groupOffsetX = startOffX + dx;
                groupOffsetY = startOffY + dy;
                refreshAllLetterTransforms();
                showSelectionBoxAround(textFlex);
            } else {
                letterOffsets[i] = { x: startOffX + dx, y: startOffY + dy };
                applyLetterTransform(span, i);
                showSelectionBoxAround(span);
            }
        });

        span.addEventListener('pointerup', (event) => {
            if (span.hasPointerCapture(event.pointerId)) span.releasePointerCapture(event.pointerId);
            if (!moved) {
                if (selectedLetterIndex === i) {
                    selectGroup();
                } else {
                    selectLetter(i);
                }
            } else {
                pushHistory();
            }
        });
    }

    function rebuildLetterDOM(value) {
        if (!textFlex) return;
        textFlex.innerHTML = '';
        value.split('').forEach((ch, i) => {
            const span = document.createElement('span');
            span.className = 'sign3d-configurator__letter';
            span.textContent = ch === ' ' ? '\u00A0' : ch;
            span.dataset.letterIndex = i;
            span.dataset.char = ch === ' ' ? '\u00A0' : ch;
            applyLetterTransform(span, i);
            attachLetterDrag(span, i);
            textFlex.appendChild(span);
        });

        hideSelectionBox();
    }

    function renderLetters() {
        if (!textFlex) return;
        const value = textInput.value.trim() || (currentMode === 'both' ? '' : 'Your Brand');

        if (letterOffsets.length !== value.length) {
            letterOffsets = value.split('').map(() => ({ x: 0, y: 0 }));
            letterScales = value.split('').map(() => 1);
            selectedLetterIndex = null;
        }

        rebuildLetterDOM(value);
    }

    // ---- Undo / Redo + Reset (Colour, Scale & Size, Font) ----
    function captureState() {
        const selectedAlignBtn = root.querySelector('[data-align-btn].is-selected');
        return {
            text: textInput.value,
            font: fontSelect ? fontSelect.value : '',
            colourHex: selectedColourHex,
            colourPrice: selectedColourPrice,
            colourName: colourNameLabel ? colourNameLabel.textContent : '',
            colourGroup: selectedColourGroup,
            sideHex: selectedSideHex,
            sideName: selectedSideName,
            sideGroup: selectedSideGroup,
            backHex: selectedBackHex,
            backName: selectedBackName,
            backGroup: selectedBackGroup,
            intensity: colourIntensity,
            symbols: selectedSymbols.map((s) => ({ url: s.url, label: s.label })),
            align: selectedAlignBtn ? selectedAlignBtn.dataset.align : 'center',
            letterOffsets: letterOffsets.map((o) => ({ x: o.x, y: o.y })),
            letterScales: letterScales.slice(),
            groupOffsetX,
            logoOffsetX, logoOffsetY, logoScale,
            groupOffsetY,
            groupScale
        };
    }

    function pushHistory() {
        const snapshot = captureState();
        if (historyIndex >= 0 && JSON.stringify(historyStack[historyIndex]) === JSON.stringify(snapshot)) return;
        historyStack = historyStack.slice(0, historyIndex + 1);
        historyStack.push(snapshot);
        historyIndex = historyStack.length - 1;
        updateUndoRedoButtons();
    }

    function applyState(state) {
        textInput.value = state.text;

        letterOffsets = state.letterOffsets.map((o) => ({ x: o.x, y: o.y }));
        letterScales = state.letterScales.slice();
        groupOffsetX = state.groupOffsetX;
        groupOffsetY = state.groupOffsetY;
        groupScale = state.groupScale;
        if (state.logoScale !== undefined) {
            logoOffsetX = state.logoOffsetX;
            logoOffsetY = state.logoOffsetY;
            logoScale = state.logoScale;
            applyLogoTransform();
        }

        if (fontSelect && state.font) {
            fontSelect.value = state.font;
            updatePreviewFont();
        }

        selectedColourHex = state.colourHex;
        selectedColourPrice = state.colourPrice;
        swatches.forEach((swatch) => {
            swatch.classList.toggle('is-selected', swatch.dataset.colourHex === state.colourHex && swatch.dataset.colourName === state.colourName);
        });
        if (colourNameLabel) colourNameLabel.textContent = state.colourName;
        selectedColourGroup = state.colourGroup || 'standard';
        applySideState(state);
        applyBackState(state);
        if (state.intensity !== undefined) setColourIntensity(state.intensity);
        updatePreviewColour();

        selectedSymbols = state.symbols.map((s) => ({ url: s.url, label: s.label }));
        symbolButtons.forEach((btn) => {
            btn.classList.toggle('is-selected', selectedSymbols.some((s) => s.url === btn.dataset.symbolUrl));
        });
        renderIcons();

        alignButtons.forEach((btn) => {
            btn.classList.toggle('is-selected', btn.dataset.align === state.align);
        });
        // Only when the alignment buttons exist: otherwise the CSS alignment stays untouched
        // (forcing "center" here moved the wording on Undo / Redo).
        if (textFlex && alignButtons.length) textFlex.style.justifyContent = ALIGN_MAP[state.align] || 'center';

        if (textFlex) textFlex.style.fontSize = (baseFontSize * groupScale) + 'px';
        const value = state.text.trim() || (currentMode === 'both' ? '' : 'Your Brand');
        rebuildLetterDOM(value);
        updatePreviewScale();

        calculateTotal();
    }

    function updateUndoRedoButtons() {
        if (undoBtn) undoBtn.disabled = historyIndex <= 0;
        if (redoBtn) redoBtn.disabled = historyIndex >= historyStack.length - 1;
    }

    function undo() {
        if (historyIndex <= 0) return;
        historyIndex -= 1;
        applyState(historyStack[historyIndex]);
        updateUndoRedoButtons();
    }

    function redo() {
        if (historyIndex >= historyStack.length - 1) return;
        historyIndex += 1;
        applyState(historyStack[historyIndex]);
        updateUndoRedoButtons();
    }

    function resetColourToDefault() {
        if (!swatches.length) return;
        const defaultSwatch = swatches[0];
        swatches.forEach((s) => s.classList.remove('is-selected'));
        defaultSwatch.classList.add('is-selected');
        selectedColourHex = defaultSwatch.dataset.colourHex;
        selectedColourPrice = parseFloat(defaultSwatch.dataset.colourPrice) || 0;
        if (colourNameLabel) colourNameLabel.textContent = defaultSwatch.dataset.colourName;
        selectedColourGroup = defaultSwatch.dataset.colourGroup || 'standard';
        resetSideColour();
        resetBackColour();
        if (bulbSwatches.length) setBulb(Array.from(bulbSwatches).find((s) => s.dataset.default === 'true') || bulbSwatches[0]);
        setColourIntensity(100);
        clearCustomColourInputs();
        updatePreviewColour();
        calculateTotal();
        pushHistory();
    }

    function resetFontToDefault() {
        if (!fontSelect || !fontSelect.options.length) return;
        fontSelect.selectedIndex = 0;
        updatePreviewFont();
        pushHistory();
    }

    function resetScaleAndSizeToDefault() {
        groupOffsetX = 0;
        groupOffsetY = 0;
        groupScale = 1;
        letterOffsets = letterOffsets.map(() => ({ x: 0, y: 0 }));
        letterScales = letterScales.map(() => 1);
        logoOffsetX = 0;
        logoOffsetY = 0;
        logoScale = 1;
        applyLogoTransform();
        if (textFlex) textFlex.style.fontSize = (baseFontSize * groupScale) + 'px';
        refreshAllLetterTransforms();
        selectGroup();
        pushHistory();
    }

    function updatePreviewText() {
        renderLetters();
        // Wording length changes the letter size (overall width stays the same).
        updatePreviewScale();
    }

    function updatePreviewColour() {
        if (root.dataset.sign3dMode === 'lightbox' && typeof updateDimensionLines === 'function') updateDimensionLines();
        previewText.style.color = selectedColourHex;
        updateFinishClasses();
        updateDepthVisual();
        if (iconsContainer) {
            iconsContainer.querySelectorAll('.sign3d-configurator__preview-icon').forEach((el) => {
                el.style.color = selectedColourHex;
            });
        }
    }

    function updatePreviewFont() {
        if (fontSelect && textFlex) textFlex.style.fontFamily = fontSelect.value;
        if (fontSelect && fontSelect._sign3dSync) fontSelect._sign3dSync();
        updatePreviewScale();
        // Web fonts load async: re-measure once the chosen font is ready.
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => updatePreviewScale());
    }

    // ---- Preview size: large by default and clearly growing / shrinking with the size ----
    // The sign fills a share of the free preview area that follows the Overall Width on a
    // log scale between the Admin min and max width: smallest size = SIZE_MIN_FILL of the
    // free width, largest = SIZE_MAX_FILL. Letter Height nudges it a little. Measured from
    // the real preview, so it fits every screen. Visual only — order data and pricing
    // still use the cm values.
    let sizeFontSize = baseFontSize;
    const SIZE_MIN_FILL = 0.55;
    const SIZE_MAX_FILL = 0.92;

    // Overall width range in cm: Admin Pricing Settings, else the size slider's range.
    function previewWidthRangeCm() {
        let min = sizeLimits.wmin;
        let max = sizeLimits.wmax;
        const slider = root.querySelector('[data-custom-size-slider]');
        if ((!min || !max) && slider) {
            const f = UNIT_FACTORS[slider.dataset.unit || 'cm'] || 1;
            if (!min) min = (parseFloat(slider.min) || 0) * f;
            if (!max) max = (parseFloat(slider.max) || 0) * f;
        }
        min = min > 0 ? min : 30;
        max = max > min ? max : Math.max(min * 10, 500);
        return { min, max };
    }

    // 0..1 position of value between min and max (log scale, so small sizes still differ visibly).
    function rangePos(value, min, max) {
        if (!(max > min) || !(value > 0)) return 0.5;
        return Math.min(1, Math.max(0, Math.log(value / min) / Math.log(max / min)));
    }

    function previewFillShare() {
        // Event Marquee / Infinity Mirror on phones and tablets: the free width is small, so the
        // sign fills more of it (up to 85-96% on a phone) — bulbs and mirror reflections need size
        // to read clearly. Wide screens (free width 760px+) keep the original 55-92%.
        // 3D Illuminated Signs (client): the smallest size clearly smaller; the largest is kept on
        // the wallpaper's wall by placeSignOnScene.
        // 3D / Event Marquee / Infinity Mirror (client): the smallest size clearly smaller; the
        // largest exactly fills the room the wallpaper has for the sign (sceneCapShare, set by
        // placeSignOnScene) and every size in between follows in proportion.
        const sceneMode = ['3d', 'marquee', 'infinity'].indexOf(root.dataset.sign3dMode) > -1;
        let minFill = sceneMode ? 0.3 : SIZE_MIN_FILL;
        let maxFill = SIZE_MAX_FILL;
        if (['marquee', 'infinity'].indexOf(root.dataset.sign3dMode) > -1) {
            const narrow = Math.min(1, Math.max(0, (760 - previewFreeArea().w) / 400));
            minFill += 0.3 * narrow;
            maxFill += 0.04 * narrow;
        }
        if (sceneMode && sceneCapShare > 0) {
            maxFill = Math.min(maxFill, sceneCapShare);
            // Infinity Mirror (client): the smallest size shows larger (60% of the largest).
            minFill = root.dataset.sign3dMode === 'infinity' ? maxFill * 0.6 : Math.min(minFill, maxFill * 0.4);
        }
        const wr = previewWidthRangeCm();
        let share = minFill + (maxFill - minFill) * rangePos(getWidthCm() || wr.min, wr.min, wr.max);
        const lmin = parseFloat(letterHeightInput && letterHeightInput.dataset.minCm);
        const lmax = parseFloat(letterHeightInput && letterHeightInput.dataset.maxCm);
        if (lmin > 0 && lmax > lmin) share *= 1 + 0.12 * rangePos(getHeightCm() || lmin, lmin, lmax);
        return Math.min(maxFill, share);
    }

    // Free area for the sign (px): the inner width, and a height that keeps the sign clear
    // of the toggles at the top and the wallpaper thumbnails at the bottom. The height comes
    // from the screen (the preview is 100vh - 40px tall, min 520px), never from the preview's
    // current height — that grows with the sign and would make it creep bigger on every update.
    function previewFreeArea() {
        const boxH = window.innerWidth <= 768 ? 520 : Math.max(520, Math.min(window.innerHeight - 40, 900));
        // Width from the layout itself (preview width minus paddings, and never past the left
        // edge of the options panel) — not only from the inner box, which a too-wide sign could
        // stretch. This keeps the sign inside the visible wallpaper on every screen.
        let w = previewInner ? previewInner.clientWidth : 600;
        if (previewStage && previewBox) {
            const bs = getComputedStyle(previewBox);
            const ss = getComputedStyle(previewStage);
            const geo = previewBox.clientWidth
                - (parseFloat(bs.paddingLeft) || 0) - (parseFloat(bs.paddingRight) || 0)
                - (parseFloat(ss.paddingLeft) || 0) - (parseFloat(ss.paddingRight) || 0);
            if (geo > 0) w = Math.min(w, geo);
            const panel = root.querySelector('.sign3d-configurator__panel');
            if (panel && window.innerWidth > 768) {
                const boxLeft = Math.max(0, previewBox.getBoundingClientRect().left);
                const visible = panel.getBoundingClientRect().left - boxLeft - (parseFloat(ss.paddingLeft) || 0) * 2;
                if (visible > 0) w = Math.min(w, visible);
            }
        }
        return {
            w: Math.max(160, w),
            h: Math.max(140, boxH - 250),
            boxH
        };
    }

    // Real width of the wording: union of the letter boxes (the text box itself is 100% wide).
    function lettersWidth() {
        if (!textFlex) return 0;
        let left = Infinity;
        let right = -Infinity;
        Array.from(textFlex.children).forEach((el) => {
            const r = el.getBoundingClientRect();
            if (!r.width) return;
            left = Math.min(left, r.left);
            right = Math.max(right, r.right);
        });
        return right > left ? right - left : 0;
    }

    // Width of the reference wording ("Your Brand") at the given px size in the current font,
    // measured with a hidden one-line probe inside the text box (inherits font, weight, spacing).
    const SIZE_REFERENCE_TEXT = 'Your Brand';
    function referenceTextWidth(px) {
        if (!textFlex) return 0;
        const probe = document.createElement('span');
        probe.className = 'sign3d-configurator__letter';
        probe.setAttribute('aria-hidden', 'true');
        probe.textContent = SIZE_REFERENCE_TEXT;
        probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;transform:none;pointer-events:none;font-size:' + px + 'px';
        textFlex.appendChild(probe);
        const w = probe.getBoundingClientRect().width;
        probe.remove();
        return w;
    }

    function applyFittedFontSize() {
        baseFontSize = Math.max(12, sizeFontSize);
        if (textFlex) textFlex.style.fontSize = (baseFontSize * groupScale) + 'px';
    }

    // Free sign area changed (screen size, options panel width / content strip, late styles):
    // resize the sign to the new area (no price or option changes). Width only — the height
    // changes with the sign itself.
    let lastFitWidth = 0;
    function refitToStage() {
        if (!previewStage || !previewInner) return;
        const w = previewInner.clientWidth;
        if (!w || w === lastFitWidth) return;
        lastFitWidth = w;
        updatePreviewScale();
    }

    if (previewStage && typeof ResizeObserver !== 'undefined') {
        const fitObserver = new ResizeObserver(refitToStage);
        fitObserver.observe(previewStage);
        if (previewInner) fitObserver.observe(previewInner);
    }
    // Web fonts can arrive after the first measurement: re-measure whenever a font finishes loading.
    if (document.fonts && document.fonts.addEventListener) {
        document.fonts.addEventListener('loadingdone', () => updatePreviewScale());
    }
    window.addEventListener('load', () => updatePreviewScale());

    function updatePreviewScale() {
        const widthCm = getWidthCm() || 100;
        const heightCm = getHeightCm() || 25;

        // Re-measure the options-panel strip first: the stage padding that centres the sign in
        // the visible wallpaper depends on it, and a stale value pushed the sign under the panel.
        updateContentStrip();

        const area = previewFreeArea();
        // sceneFitScale: smaller when the sign must fit a wall / floor area of the wallpaper scene
        // (placeSignOnScene); 1 everywhere else.
        sceneLastShare = previewFillShare();
        let targetW = area.w * sceneLastShare;
        // A round backing panel is as tall as the sign is wide: keep the whole circle in view.
        // A round backing panel is as tall as the sign is wide: keep the whole circle inside the
        // visible wallpaper (about half the preview height, clear of the toggles and thumbnails).
        if (getBackingType() === 'circle') {
            const visibleH = Math.min(window.innerHeight, (previewBox && previewBox.clientHeight) || window.innerHeight);
            const circleMax = Math.max(200, visibleH * 0.52);
            targetW = Math.min(targetW, Math.max(120, (circleMax - 24) / 1.14));
        }

        let fontSize = baseFontSize;
        const iconsW = (hasText() && iconsContainer && (currentSymbolPosition === 'left' || currentSymbolPosition === 'right')) ? iconsContainer.offsetWidth + 12 : 0;
        if (textFlex && hasText()) {
            // Letter size comes from the chosen SIZE only (same idea as the Neon configurator):
            // the reference wording "Your Brand" in the chosen font is scaled to the target width,
            // and the customer's own wording uses that same letter size — a short word is simply
            // narrower, a long one wider. It does NOT grow when fewer letters are typed. Very long
            // wording is still kept inside the wallpaper by the safety net below.
            const REF = 100;
            const refWidth = referenceTextWidth(REF);
            if (refWidth > 0) fontSize = REF * Math.max(40, targetW) / refWidth;
            fontSize = Math.min(fontSize, area.h * (currentMode === 'both' ? 0.42 : 0.75));
        }
        sizeFontSize = Math.max(12, fontSize);
        applyFittedFontSize();

        // Safety net: the rendered wording must always fit inside the visible wallpaper area.
        if (textFlex && hasText()) {
            const maxW = Math.max(60, area.w * SIZE_MAX_FILL - iconsW);
            // Measured on one line, so a wording that would wrap is caught too.
            const prevWrap = textFlex.style.flexWrap;
            textFlex.style.flexWrap = 'nowrap';
            const shown = lettersWidth();
            textFlex.style.flexWrap = prevWrap;
            if (shown > maxW) {
                sizeFontSize = Math.max(12, sizeFontSize * maxW / shown);
                applyFittedFontSize();
            }
        }

        if (widthLabel) widthLabel.textContent = formatDim(widthCm);
        if (oversizedNoticeEl) oversizedNoticeEl.hidden = widthCm <= 200;
        if (heightLabel) heightLabel.textContent = formatDim(heightCm);
        syncLetterHeightSlider();

        updateLogoPreviewSize(widthCm, heightCm, targetW / lightboxScale());
        updateMountingInfo();
        updateDimensionLines();
        placeSignOnScene();
    }

    // Keeps the Width/Height dimension lines hugging the ACTUAL rendered sign content
    // (letters/icons, or the uploaded logo) — NOT previewInner, which is deliberately
    // width:100% in the CSS and therefore always reports the full stage width no matter
    // how short the customer's text is. Measuring the real letter/icon/logo elements and
    // taking the union of their boxes gives the TRUE visual width/height, so the line
    // grows/shrinks exactly with the text — matches the LED Neon configurator's behaviour.
    function getSignContentRect() {
        let minLeft = Infinity, minTop = Infinity, maxRight = -Infinity, maxBottom = -Infinity;
        const candidates = [];
        if (hasLogo() && logoImg && logoImg.style.display !== 'none' && logoPreviewSrc) candidates.push(logoImg);
        if (hasText()) {
            if (textFlex) candidates.push(...Array.from(textFlex.children));
            if (iconsContainer) candidates.push(...Array.from(iconsContainer.children));
        }
        candidates.forEach((el) => {
            const r = el.getBoundingClientRect();
            if (!r.width && !r.height) return;
            minLeft = Math.min(minLeft, r.left);
            minTop = Math.min(minTop, r.top);
            maxRight = Math.max(maxRight, r.right);
            maxBottom = Math.max(maxBottom, r.bottom);
        });
        if (minLeft === Infinity) return null;
        return { left: minLeft, top: minTop, right: maxRight, bottom: maxBottom, width: maxRight - minLeft, height: maxBottom - minTop };
    }

    function updateDimensionLines() {
        if (!previewStage) return;
        scheduleGlyphDecor();
        const stageRect = previewStage.getBoundingClientRect();
        let contentRect = getSignContentRect();
        updateBackingPanel(contentRect, stageRect);
        updateWallGlow(contentRect);
        if (!contentRect || !contentRect.width || !contentRect.height) return;
        // Lightbox: the measurements are of the box, not of the design inside it.
        // (The angled box's on-screen outline, not counting the bracket.)
        if (root.dataset.sign3dMode === 'lightbox' && lbxEl && !lbxEl.hidden) contentRect = (lbxBody || lbxEl).getBoundingClientRect();

        if (widthDimLine) {
            widthDimLine.style.left = (contentRect.left - stageRect.left) + 'px';
            widthDimLine.style.width = contentRect.width + 'px';
            widthDimLine.style.top = (contentRect.bottom - stageRect.top + 14) + 'px';
        }
        if (heightDimLine) {
            heightDimLine.style.top = (contentRect.top - stageRect.top) + 'px';
            heightDimLine.style.height = contentRect.height + 'px';
            heightDimLine.style.left = (contentRect.right - stageRect.left + 14) + 'px';
        }
    }

    let dimResizeObserver = null;
    function setupDimensionObserver() {
        if (!previewInner || typeof ResizeObserver === 'undefined') return;
        dimResizeObserver = new ResizeObserver(() => updateDimensionLines());
        dimResizeObserver.observe(previewInner);
        window.addEventListener('resize', updateDimensionLines);
    }

    let measurementsVisible = true;
    let ledOn = true;
    const hideMeasurementsToggle = root.querySelector('[data-hide-measurements-toggle]');

    if (previewInner) {
        previewInner.addEventListener('pointerdown', (event) => {
            if (!hasText() && event.target === previewInner) hideSelectionBox();
            if (hasText() && (event.target === previewInner || event.target === textFlex)) {
                selectGroup();
            }
        });
    }

    document.addEventListener('pointerdown', (event) => {
        if (previewInner && !previewInner.contains(event.target)) {
            hideSelectionBox();
        }
    });

    if (hideMeasurementsToggle) {
        hideMeasurementsToggle.addEventListener('change', () => {
            measurementsVisible = hideMeasurementsToggle.checked;
            if (previewStage) previewStage.classList.toggle('no-measurements', !measurementsVisible);
            if (measurementsLabel) measurementsLabel.textContent = measurementsVisible ? 'Measurements On' : 'Measurements Off';
            if (!measurementsVisible) hideSelectionBox();
        });
    }

    function updateLedState() {
        if (!previewInnerForLed) return;
        previewInnerForLed.classList.toggle('led-on', ledOn);
        previewInnerForLed.classList.toggle('led-off', !ledOn);
        updateDepthVisual();
    }

    function updateSymbolPositionClass() {
        if (!previewInner) return;
        ['symbols-left', 'symbols-right', 'symbols-top', 'symbols-bottom'].forEach((cls) => previewInner.classList.remove(cls));
        previewInner.classList.add('symbols-' + currentSymbolPosition);
    }

    symbolPositionRadios.forEach((radio) => {
        radio.addEventListener('change', () => {
            if (!radio.checked) return;
            currentSymbolPosition = radio.value;
            updateSymbolPositionClass();
            updatePreviewScale();
        });
    });

    if (ledToggle) {
        ledToggle.addEventListener('change', () => {
            ledOn = ledToggle.checked;
            updateLedState();
            if (ledLabel) ledLabel.textContent = ledOn ? 'LED On' : 'LED Off';
            // Lightbox: the lit / unlit look lives on the box (is-lit), so redraw it.
            if (root.dataset.sign3dMode === 'lightbox') updateDimensionLines();
        });
    }

    if (selectAllBtn) {
        selectAllBtn.addEventListener('click', () => selectGroup());
    }

    attachResizeHandles();

    function renderIcons() {
        if (!iconsContainer) return;
        iconsContainer.innerHTML = '';
        selectedSymbols.forEach((sym) => {
            const iconSpan = document.createElement('span');
            iconSpan.className = 'sign3d-configurator__preview-icon';
            iconSpan.style.webkitMaskImage = 'url("' + sym.url + '")';
            iconSpan.style.maskImage = 'url("' + sym.url + '")';
            iconSpan.style.color = selectedColourHex;
            iconSpan.title = sym.label;
            iconsContainer.appendChild(iconSpan);
        });
    }

    function calculateTotal() {
        const config = pricingConfig || { widthTiers: [], letterHeightTiers: [], letterCountTiers: [], depthTiers: [], settings: {} };
        const settings = config.settings || {};

        const widthCm = getWidthCm();
        const letterHeightCm = getHeightCm();
        // Lightbox: outdoor from the factory (no Indoor / Outdoor choice, no surcharge).
        const isLightbox = root.dataset.sign3dMode === 'lightbox';
        const isOutdoor = isLightbox || !!(indoorOutdoorRadios && Array.from(indoorOutdoorRadios).find((r) => r.checked && r.value === 'outdoor'));
        // Lightbox size + price boxes (Admin): the box price replaces the width / height / depth tiers.
        const lbRow = lightboxRow();

        // Infinity Mirror size boxes: the Admin size price is the overall sign price (it replaces the
        // width / letter height / letter count / depth pricing).
        const infRow = infPriceRow();
        const widthTier = (lbRow || infRow) ? null : findAscendingTier(config.widthTiers, 'width', widthCm);
        const basePrice = lbRow ? lightboxRowPrice(lbRow) : (infRow ? infRow.p : (widthTier ? Number(widthTier.price) || 0 : 0));
        const baseLabel = lbRow ? 'Size: ' + lbRow.l + ' (' + (lbSides === 'double' ? 'Double-Sided' : 'Front-Facing') + ')'
            : (infRow ? 'Size: ' + infSizeLabel(infRow.w) + ' wide, ' + lhBox.l + (hasText() ? ' letters' : ' high') : (widthTier ? widthTier.label : 'Base price'));

        const letterHeightTier = (isInfinityLogo() || lbRow || infRow) ? null : findAscendingTier(config.letterHeightTiers, 'height', letterHeightCm);
        const lhRow = isInfinityLogo() ? null : lhBox;
        const letterHeightAdjustment = (letterHeightTier ? Number(letterHeightTier.adjustment) || 0 : 0) + (lhRow && !infRow ? lhRow.p : 0);

        let letterCountSurcharge = 0;
        let letterCountLabel = '';
        let letterCount = 0;
        if (hasText()) {
            letterCount = (textInput.value || '').replace(/\s/g, '').length;
            const includedLetters = Number(settings.includedLetters) || 20;
            if (letterCount > includedLetters && !infRow) {
                const countTier = findLetterCountTier(config.letterCountTiers, letterCount);
                letterCountSurcharge = countTier ? Number(countTier.surcharge) || 0 : 0;
                letterCountLabel = countTier ? countTier.label : '';
            }
        }

        const depthOption = depthSelect ? depthSelect.options[depthSelect.selectedIndex] : null;
        const depthSurcharge = (lbRow || infRow) ? 0 : (parseFloat(depthOption?.dataset.price) || 0);
        const depthLabel = depthOption?.dataset.label || (depthOption ? depthOption.textContent.trim() : 'Standard');

        let illuminationPrice = 0;
        let illuminationLabel = '';
        if (illuminationSelect) {
            const opt = illuminationSelect.options[illuminationSelect.selectedIndex];
            illuminationPrice = parseFloat(opt?.dataset.price) || 0;
            illuminationLabel = opt ? opt.textContent.trim() : '';
        }

        let materialPrice = 0;
        let materialLabel = '';
        if (materialSelect) {
            const opt = materialSelect.options[materialSelect.selectedIndex];
            materialPrice = parseFloat(opt?.dataset.price) || 0;
            materialLabel = opt ? opt.textContent.trim() : '';
        }

        let finishPrice = 0;
        let finishLabel = '';
        if (finishSelect) {
            const opt = finishSelect.options[finishSelect.selectedIndex];
            finishPrice = parseFloat(opt?.dataset.price) || 0;
            finishLabel = opt ? opt.textContent.trim() : '';
        }

        // Material / Finish cards (Front, Side, Backing) — replaces the old Material dropdown.
        const finishLines = [];
        FINISH_SLOTS.forEach((slot) => {
            const f = activeFinish(slot);
            if (!f) return;
            const p = Number(f.p) || 0;
            finishPrice += p;
            finishLines.push({ label: FINISH_SLOT_TITLES[slot] + ' finish: ' + f.l, value: p, included: p === 0 });
        });
        if (!materialSelect) {
            materialLabel = finishSummaryText();
            if (!finishLabel) finishLabel = activeFinish('front') ? activeFinish('front').l : '';
        }

        let mountingPrice = 0;
        let mountingLabel = '';
        let mountingValue = '';
        if (mountingSelect) {
            const opt = mountingSelect.options[mountingSelect.selectedIndex];
            mountingPrice = parseFloat(opt?.dataset.price) || 0;
            mountingLabel = opt ? opt.textContent.trim() : '';
            mountingValue = opt ? String(opt.value || '').trim() : '';
        }

        // Backing panel — calculated from real width x height area, not one flat price
        // for every size, per the client's explicit instruction. Skipped only when the
        // selected Mounting option is literally "No Backing Panel".
        let panelSurcharge = 0;
        const panelRate = Number(settings.panelRate) || 0;
        const freestandingMarquee = root.dataset.sign3dMode === 'marquee' && getBackingType() === 'none';
        if (root.dataset.sign3dMode !== 'lightbox' && !freestandingMarquee && mountingLabel && mountingValue.toLowerCase() !== 'no backing panel' && widthCm > 0 && letterHeightCm > 0) {
            const areaSqm = (widthCm / 100) * (letterHeightCm / 100);
            panelSurcharge = Math.round(areaSqm * panelRate * 100) / 100;
        }

        let addonsTotal = 0;
        const addonLabels = [];
        const addonPriceMap = {};
        addonCheckboxes.forEach((checkbox) => {
            if (checkbox.checked) {
                const addonPrice = parseFloat(checkbox.dataset.price) || 0;
                addonsTotal += addonPrice;
                const lbl = checkbox.closest('label')?.querySelector('span')?.textContent.trim();
                if (lbl) { addonLabels.push(lbl); addonPriceMap[lbl] = addonPrice; }
            }
        });


        const subtotalBeforeOutdoor = basePrice + letterHeightAdjustment + letterCountSurcharge + depthSurcharge
            + illuminationPrice + materialPrice + finishPrice + mountingPrice + panelSurcharge + addonsTotal;

        // Outdoor = +15% of the BASE width price only (matches the client's worked examples
        // exactly: $999 -> $1199, $1599 -> $1839, $2199 -> $2529), with a $ minimum floor.
        // Same formula is shown live on the Outdoor card, even while Indoor is selected.
        const outdoorPct = Number(settings.outdoorPercent) || 0;
        const outdoorMinimum = Number(settings.outdoorMin) || 0;
        const potentialOutdoor = Math.round(Math.max(basePrice * (outdoorPct / 100), outdoorMinimum) * 100) / 100;
        const outdoorPriceEl = root.querySelector('[data-io-outdoor-price]');
        if (outdoorPriceEl) outdoorPriceEl.textContent = potentialOutdoor > 0 ? sign3dMoney(root, potentialOutdoor, true) : '';
        let outdoorSurcharge = 0;
        if (isOutdoor && !isLightbox) {
            outdoorSurcharge = potentialOutdoor;
        }

        const lbExtras = lightboxExtras();
        const total = subtotalBeforeOutdoor + outdoorSurcharge + lbExtras.reduce((a, l) => a + l.value, 0);

        // Colour is intentionally excluded from pricing entirely — customer's free choice,
        // per the client's explicit "colour never changes price" instruction.
        const lines = [];
        lines.push({ label: baseLabel, value: basePrice, included: false });
        if (isInfinityLogo()) lines.push({ label: 'Logo: one complete element (priced by overall width)', value: 0, included: true });
        else if (!isLightbox) lines.push({ label: 'Letter height (' + (lhRow ? lhRow.l : formatDim(letterHeightCm)) + ')', value: letterHeightAdjustment, included: letterHeightAdjustment === 0 });
        if (hasText()) {
            lines.push({
                label: letterCountSurcharge > 0 ? ('Letters: ' + letterCount + ' (' + letterCountLabel + ')') : ('Letters: ' + letterCount + ' (included)'),
                value: letterCountSurcharge,
                included: letterCountSurcharge === 0
            });
        }

        lines.push({ label: 'Lighting: ' + illuminationLabel, value: illuminationPrice, included: illuminationPrice === 0 });
        if (depthSurcharge > 0) lines.push({ label: 'Depth: ' + depthLabel, value: depthSurcharge, included: false });
        if (materialSelect) lines.push({ label: 'Material: ' + materialLabel, value: materialPrice, included: materialPrice === 0 });
        finishLines.forEach((line) => lines.push(line));

        lines.push({ label: 'Mounting: ' + mountingLabel, value: mountingPrice, included: mountingPrice === 0 });
        if (panelSurcharge > 0) lines.push({ label: 'Backing panel (by area)', value: panelSurcharge, included: false });
        addonLabels.forEach((lbl) => lines.push({ label: lbl, value: addonPriceMap[lbl] || 0, included: !(addonPriceMap[lbl] > 0) }));
        lbExtras.forEach((l) => lines.push(l));
        if (!root.dataset.frontOff) lines.push({ label: 'Front colour: ' + (colourNameLabel ? colourNameLabel.textContent.trim() : '') + ' (' + sign3dPrettyGroup(selectedColourGroup) + ')', value: 0, included: true });
        lines.push({ label: 'Side colour: ' + selectedSideName + ' (' + sign3dPrettyGroup(selectedSideGroup) + ')', value: 0, included: true });
        if (getBackingType() !== 'none') lines.push({ label: (root.dataset.backLabel ? root.dataset.backLabel.toLowerCase().replace(/^./, (x) => x.toUpperCase()) : 'Backing colour') + ': ' + selectedBackName + ' (' + sign3dPrettyGroup(selectedBackGroup) + ')', value: 0, included: true });
        if (!isLightbox) lines.push({ label: isOutdoor ? 'Outdoor construction' : 'Indoor', value: outdoorSurcharge, included: !isOutdoor });
        // Shipping (client — we sell worldwide): Infinity Mirror / Event Marquee size prices include
        // shipping (50% / 40% of the size price), shown for information only (not added again).
        // Other signs: worldwide shipping included in the price.
        // (client) shown as a separate white note under the total, not as a cost line.
        const shipNote = root.querySelector('[data-shipping-note]');
        if (shipNote) {
            const pct = infRow ? sizeBoxPct(root.dataset.sign3dMode) : 0;
            shipNote.textContent = pct
                ? 'Worldwide shipping (' + pct + '% of the size price, included above): ' + sign3dMoney(root, Math.round(infRow.p * pct) / 100)
                : 'Worldwide shipping included in the price.';
        }

        renderBreakdown(lines);

        totalPriceEl.textContent = sign3dMoney(root, total);
        currentTotal = total;

        lastReviewData = {
            mode: currentMode, hasText: hasText(), hasLogo: hasLogo(), typedText: textInput.value.trim(),
            symbolLabels: selectedSymbols.map((s) => s.label), symbolPosition: currentSymbolPosition,
            logoName: logoFileName, widthCm, letterHeightCm, letterCount, depthLabel, illuminationLabel,
            materialLabel, finishLabel, mountingLabel, isOutdoor, addonLabels,
            colourName: colourNameLabel ? colourNameLabel.textContent.trim() : '',
            colourGroupLabel: sign3dPrettyGroup(selectedColourGroup),
            sideColourName: selectedSideName + ' (' + sign3dPrettyGroup(selectedSideGroup) + ')',
            backingColourName: getBackingType() !== 'none' ? (selectedBackName + ' (' + sign3dPrettyGroup(selectedBackGroup) + ')') : '',
            powerSupply: getSelectedPower(),
            installNote: getInstallRequirementText(),
            total
        };
    }

    let textHistoryTimer = null;
    textInput.addEventListener('input', () => {
        lastTypedAt = Date.now();
        updatePreviewText();
        clearTimeout(textHistoryTimer);
        textHistoryTimer = setTimeout(() => {
            pushHistory();
        }, 600);
    });

    if (fontSelect) {
        fontSelect.addEventListener('change', () => {
            updatePreviewFont();
            pushHistory();
        });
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
            updatePreviewScale();
            pushHistory();
        });
    });

    function applyWallpaperBackground() {
        if (!previewBox) return;
        if (selectedBgUrl && !wallpaperHidden) {
            // setProperty(..., 'important') guarantees this wins over ANY CSS rule painting
            // a background on this element (e.g. a fallback grid pattern), no matter that
            // rule's specificity or where it sits in the stylesheet. Plain style.backgroundImage
            // assignment (previous code) could silently lose to such a CSS rule — this is why
            // the wallpaper stopped appearing after the JSON/JS refactor removed the old
            // server-rendered inline style that used to guarantee it on first paint.
            previewBox.style.setProperty('background-image', "url('" + selectedBgUrl + "')", 'important');
            // 0 0 = not painted on the box itself: .moz-split::before (CSS) paints it "cover"
            // inside the preview area only, leaving the panel strip for the content colour.
            previewBox.style.setProperty('background-size', previewBox.classList.contains('moz-split') ? '0 0' : 'cover', 'important');
            previewBox.style.setProperty('background-position', 'center', 'important');
            previewBox.style.setProperty('background-repeat', 'no-repeat', 'important');
        } else {
            previewBox.style.removeProperty('background-image');
            previewBox.style.removeProperty('background-size');
            previewBox.style.removeProperty('background-position');
            previewBox.style.removeProperty('background-repeat');
        }
        // No wallpaper (Off / none uploaded): original grid look + dark strip behind the panel.
        root.classList.toggle('moz-no-wallpaper', !(selectedBgUrl && !wallpaperHidden));
        // Lightbox: its size / position follow the wall photo, so redraw it for the new wallpaper.
        if (root.dataset.sign3dMode === 'lightbox') updateDimensionLines();
    }

    bgThumbs.forEach((thumb) => {
        thumb.addEventListener('click', () => {
            bgThumbs.forEach((t) => t.classList.remove('is-selected'));
            thumb.classList.add('is-selected');
            selectedBgUrl = thumb.dataset.bgUrl;
            applyWallpaperBackground();
            applyContentBgFor(thumb);
            placeSignOnScene();
        });
    });

    // ---- Content background (same look as the Neon configurator) ----
    // Desktop: the wallpaper fills only the preview area (left); the strip behind the options
    // panel gets a solid colour matching the wallpaper. Colour = Admin "Content Background
    // Colour" for that wallpaper, else picked automatically from the image's right-hand side
    // (the side that meets the panel).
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
            img.src = url;
        });
    }

    // thumb = a wallpaper button; null = the server-rendered default (no thumbs built).
    function applyContentBgFor(thumb) {
        const requestId = ++contentBgRequest;
        const manual = thumb ? (thumb.dataset.contentBg || '').trim() : '';
        if (manual) {
            setContentBg(manual);
            return;
        }
        const url = thumb ? (thumb.dataset.sampleUrl || thumb.dataset.bgUrl) : selectedBgUrl;
        sampleWallpaperColour(url).then((colour) => {
            // Ignore a slow result if the customer already picked another wallpaper.
            if (requestId === contentBgRequest) setContentBg(colour);
        });
    }

    // Strip width = from just left of the panel to the preview's right edge (preview is 100vw).
    function updateContentStrip() {
        if (!previewBox) return;
        const panel = root.querySelector('.sign3d-configurator__panel');
        if (!panel || window.innerWidth <= 768) {
            previewBox.style.removeProperty('--moz-content-strip');
            previewBox.style.removeProperty('--s3d-panel-edge');
            centreInVisibleArea();
            return;
        }
        const previewRect = previewBox.getBoundingClientRect();
        const panelRect = panel.getBoundingClientRect();
        const strip = Math.max(0, Math.round(previewRect.right - panelRect.left + 24));
        previewBox.style.setProperty('--moz-content-strip', strip + 'px');
        // Real width the options panel covers (theme CSS can't override this one): used to centre
        // the Undo / Redo bar in the visible wallpaper.
        previewBox.style.setProperty('--s3d-panel-edge', Math.max(0, Math.round(previewRect.right - panelRect.left)) + 'px');
        centreInVisibleArea();
    }

    // Keeps the whole sign (wording, logo, backing panel) centred in the VISIBLE wallpaper —
    // between the preview's left edge and the options panel — whatever width / padding the
    // theme gives the stage. The inner box is shifted sideways by the difference; the
    // dimension lines and backing follow because they are measured from the real elements.
    function centreInVisibleArea() {
        if (!previewInner || !previewBox) return;
        const prevShift = previewInner._sign3dShift || 0;
        let shift = 0;
        const panel = root.querySelector('.sign3d-configurator__panel');
        if (panel && window.innerWidth > 768) {
            const box = previewBox.getBoundingClientRect();
            const panelLeft = panel.getBoundingClientRect().left;
            const visL = Math.max(0, box.left);
            const visR = Math.min(box.right, panelLeft);
            if (panelLeft > box.left + 200 && visR - visL > 200) {
                const r = previewInner.getBoundingClientRect();
                const naturalCentre = r.left - prevShift + r.width / 2;
                shift = Math.round((visL + visR) / 2 - naturalCentre);
            }
        }
        if (shift === prevShift) return;
        previewInner._sign3dShift = shift;
        previewInner.style.transform = shift ? 'translateX(' + shift + 'px)' : '';
        if (typeof updateDimensionLines === 'function') updateDimensionLines();
        placeSignOnScene();
    }

    // ---- Event Marquee / Infinity Mirror: the sign placed in the wallpaper scene ----
    // Freestanding: the sign stands upright on the floor of the photo (its base on the floor
    // line). Wall mounted: the sign moves onto the wall (its centre at the photo's wall height).
    // It switches automatically with the Mounting option, the wallpaper and the screen size. The
    // places come from Admin (Configurator Wallpapers: floor line / wall centre / wall max height,
    // % of the photo height); a wallpaper without them uses an automatically found floor line.
    // The sign is only moved (and scaled down when it would not fit — text and logo alike), never
    // made bigger; any other wallpaper source / Wallpaper Off keeps it centred as before.
    // var (not const / let): placeSignOnScene can run before this line during start-up.
    var sceneImgCache;
    var scenePlacing;
    var sceneFitScale = 1; // (kept for reference; sizing now uses sceneCapShare)
    var sceneCapShare = 0;
    var sceneLastShare = 0;
    var sceneShadowEl = null;
    function sceneFloorShadow(rect) {
        if (!rect || !previewStage) {
            if (sceneShadowEl) sceneShadowEl.hidden = true;
            return;
        }
        if (!sceneShadowEl) {
            sceneShadowEl = document.createElement('i');
            sceneShadowEl.className = 'sign3d-configurator__floor-shadow';
            sceneShadowEl.setAttribute('aria-hidden', 'true');
            previewStage.insertBefore(sceneShadowEl, previewStage.firstChild);
        }
        const st = previewStage.getBoundingClientRect();
        const h = Math.max(6, rect.height * 0.09);
        sceneShadowEl.hidden = false;
        sceneShadowEl.style.left = (rect.left - st.left - rect.width * 0.03) + 'px';
        sceneShadowEl.style.width = (rect.width * 1.06) + 'px';
        sceneShadowEl.style.top = (rect.bottom - st.top - h * 0.5) + 'px';
        sceneShadowEl.style.height = h + 'px';
    }
    var sceneRefits = 0;
    var sceneRefitTimer = null;
    function sceneImageInfo(url) {
        if (!url) return null;
        if (!sceneImgCache) sceneImgCache = {};
        if (sceneImgCache[url]) return sceneImgCache[url].done ? sceneImgCache[url] : null;
        const entry = sceneImgCache[url] = { done: false, w: 0, h: 0, floor: 0 };
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => {
            entry.w = im.naturalWidth;
            entry.h = im.naturalHeight;
            entry.floor = sceneFindFloor(im);
            entry.wall = sceneFindWall(im);
            entry.map = sceneLumMap(im);
            entry.spans = {};
            entry.done = true;
            placeSignOnScene();
        };
        // Picture not readable with CORS: load it plainly for its size only (Admin values still
        // work; no automatic floor line).
        im.onerror = () => {
            const plain = new Image();
            plain.onload = () => {
                entry.w = plain.naturalWidth;
                entry.h = plain.naturalHeight;
                entry.done = true;
                placeSignOnScene();
            };
            plain.onerror = () => { entry.done = true; };
            plain.src = url;
        };
        im.src = url;
        return null;
    }
    // Floor line of a room photo: the strongest long horizontal edge (skirting / wall-to-floor
    // line) in the middle of the picture, between 45% and 92% of its height. 0 = not found.
    function sceneFindFloor(im) {
        try {
            const W = 160;
            const H = Math.max(40, Math.round(W * (im.naturalHeight / im.naturalWidth || 0.67)));
            const c = document.createElement('canvas');
            c.width = W;
            c.height = H;
            const g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(im, 0, 0, W, H);
            const d = g.getImageData(0, 0, W, H).data;
            const L = (x, y) => { const i = (y * W + x) * 4; return 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; };
            let best = 0;
            let bestY = 0;
            const rowE = [];
            for (let y = Math.round(H * 0.45); y < Math.round(H * 0.92); y++) {
                let e = 0;
                for (let x = Math.round(W * 0.25); x < Math.round(W * 0.75); x++) e += Math.abs(L(x, y + 1) - L(x, y - 1));
                rowE.push([y, e]);
                if (e > best) { best = e; bestY = y; }
            }
            if (best <= W * 0.5 * 6) return 0;
            // A clear floor line is one edge much stronger than any other (skirting / wall-floor
            // line). A busy scene (beach waves, arcade, shop entrance) has no single line — the edge
            // found there is usually the horizon or a door, not the floor: a typical floor height
            // (78% down) is used instead. Admin "Floor line %" always wins over both.
            let second = 0;
            rowE.forEach(([y, e]) => { if (Math.abs(y - bestY) > 3 && e > second) second = e; });
            return best >= second * 1.8 ? (bestY / H) * 100 : 78;
        } catch (err) {
            return 0;
        }
    }
    // Small luminance map of the photo (160 px wide) for sceneWallSpan.
    function sceneLumMap(im) {
        try {
            const W = 160;
            const H = Math.max(40, Math.round(W * (im.naturalHeight / im.naturalWidth || 0.67)));
            const c = document.createElement('canvas');
            c.width = W;
            c.height = H;
            const g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(im, 0, 0, W, H);
            const d = g.getImageData(0, 0, W, H).data;
            const L = new Float32Array(W * H);
            for (let i = 0; i < W * H; i++) L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
            return { W, H, L };
        } catch (err) {
            return null;
        }
    }
    // Left / right edge (% of the photo width) of the plain wall, panel or floor area around the
    // middle of the picture in a band of rows (y0..y1, % of the height): from the centre outwards
    // as long as the columns look like the centre (same brightness, no busy detail) — it stops at
    // flowers, plants, pillars, door frames… Returns [l, r] or null.
    function sceneWallSpan(map, y0, y1) {
        if (!map) return null;
        const { W, H, L } = map;
        const a = Math.max(1, Math.round((y0 / 100) * H));
        const b = Math.min(H - 2, Math.round((y1 / 100) * H));
        if (b - a < 2) return null;
        const mean = new Float32Array(W);
        const busy = new Float32Array(W);
        for (let x = 1; x < W - 1; x++) {
            let m = 0;
            let t = 0;
            for (let y = a; y <= b; y++) {
                const i = y * W + x;
                m += L[i];
                t += Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + W] - L[i - W]);
            }
            mean[x] = m / (b - a + 1);
            busy[x] = t / (b - a + 1);
        }
        const c0 = Math.round(W * 0.42);
        const c1 = Math.round(W * 0.58);
        const ms = [];
        const bs = [];
        for (let x = c0; x <= c1; x++) { ms.push(mean[x]); bs.push(busy[x]); }
        ms.sort((p, q) => p - q);
        bs.sort((p, q) => p - q);
        const refM = ms[ms.length >> 1];
        const refB = bs[bs.length >> 1];
        const ok = (x) => Math.abs(mean[x] - refM) < Math.max(16, refM * 0.22) && busy[x] < Math.max(10, refB * 2.2);
        const walk = (dir) => {
            let x = Math.round(W / 2);
            let bad = 0;
            let last = x;
            while (x > 1 && x < W - 2) {
                x += dir;
                if (ok(x)) { bad = 0; last = x; } else if (++bad > 2) break;
            }
            return last;
        };
        const l = walk(-1);
        const r = walk(1);
        if (r - l < W * 0.2) return null;
        return [(l / W) * 100, (r / W) * 100];
    }

    // Empty wall area of a photo (3D Illuminated Signs): the tallest calm band (no windows, doors,
    // awnings or decorations) across the middle of the picture, between 3% and 75% of its height.
    // Returns { c, h } = its centre and height in % of the photo height, or null.
    function sceneFindWall(im) {
        try {
            const W = 160;
            const H = Math.max(40, Math.round(W * (im.naturalHeight / im.naturalWidth || 0.67)));
            const c = document.createElement('canvas');
            c.width = W;
            c.height = H;
            const g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(im, 0, 0, W, H);
            const d = g.getImageData(0, 0, W, H).data;
            const L = (x, y) => { const i = (y * W + x) * 4; return 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; };
            const x0 = Math.round(W * 0.3);
            const x1 = Math.round(W * 0.7);
            const calm = [];
            for (let y = 1; y < H - 1; y++) {
                let t = 0;
                for (let x = x0; x < x1; x++) t += Math.abs(L(x + 1, y) - L(x - 1, y)) + Math.abs(L(x, y + 1) - L(x, y - 1));
                calm[y] = t / (x1 - x0) < 7;
            }
            const yA = Math.round(H * 0.03);
            const yB = Math.round(H * 0.75);
            let best = null;
            let start = -1;
            let gap = 0;
            for (let y = yA; y <= yB; y++) {
                if (calm[y]) {
                    if (start < 0) start = y;
                    gap = 0;
                } else if (start >= 0 && ++gap > 1) {
                    const end = y - gap;
                    if (!best || end - start > best.e - best.s) best = { s: start, e: end };
                    start = -1;
                    gap = 0;
                }
            }
            if (start >= 0) {
                const end = yB - gap;
                if (!best || end - start > best.e - best.s) best = { s: start, e: end };
            }
            if (!best || best.e - best.s < H * 0.12) return null;
            return { c: ((best.s + best.e) / 2 / H) * 100, h: ((best.e - best.s) / H) * 100 };
        } catch (err) {
            return null;
        }
    }

    function placeSignOnScene() {
        if (!previewInner || !previewBox || scenePlacing) return;
        const mode = root.dataset.sign3dMode;
        const x = previewInner._sign3dShift || 0;
        const natural = x ? 'translateX(' + x + 'px)' : '';
        const reset = () => {
            if (sceneCapShare) {
                sceneCapShare = 0;
                updatePreviewScale();
            }
            if (previewInner._sign3dScene) {
                previewInner._sign3dScene = false;
                previewInner.style.transform = natural;
                updateDimensionLines();
            }
            sceneFloorShadow(null);
            previewInner.classList.remove('on-scene-floor');
            previewBox.style.removeProperty('--moz-scene-size');
            previewBox.style.removeProperty('--moz-scene-pos');
            if (sceneFitScale !== 1) {
                sceneFitScale = 1;
                updatePreviewScale();
            }
        };
        if ((mode !== 'marquee' && mode !== 'infinity' && mode !== '3d') || wallpaperHidden || !selectedBgUrl) { reset(); return; }
        const thumb = Array.from(bgThumbs).find((t) => t.dataset.bgUrl === selectedBgUrl);
        const info = sceneImageInfo(selectedBgUrl);
        if (!info || !info.w || !info.h) { reset(); return; }
        // 3D Illuminated Signs are always wall mounted: the sign goes on the photo's empty wall area
        // (Admin "Sign centre %", else found automatically); no floor needed.
        const is3d = mode === '3d';
        // The empty wall / sign panel found in the photo (used when Admin has no wall values).
        const autoWall = info.wall || null;
        const fy = parseFloat(thumb && thumb.dataset.floorY) || (is3d ? 0 : info.floor);
        if (!fy && !is3d) { reset(); return; }
        const wy = parseFloat(thumb && thumb.dataset.wallY) || (autoWall && (!fy || autoWall.c < fy) ? autoWall.c : fy * 0.5);
        if (!wy) { reset(); return; }
        const wh = parseFloat(thumb && thumb.dataset.wallH) || (autoWall && !parseFloat(thumb && thumb.dataset.wallY) && (!fy || autoWall.c < fy) ? autoWall.h : 0);
        let refit = false;
        scenePlacing = true;
        try {
            // 1) The sign at its natural place (only the sideways centring), drawn and measured.
            previewInner.style.transform = natural;
            previewInner._sign3dScene = true;
            updateDimensionLines();
            let r = getSignContentRect();
            if (!r || !r.width || !r.height) { reset(); return; }
            if (backingEl && !backingEl.hidden) {
                const b = backingEl.getBoundingClientRect();
                if (b.width && b.height) {
                    r = { left: Math.min(r.left, b.left), top: Math.min(r.top, b.top), right: Math.max(r.right, b.right), bottom: Math.max(r.bottom, b.bottom) };
                    r.width = r.right - r.left;
                    r.height = r.bottom - r.top;
                }
            }
            // 2) The wallpaper as painted ("cover", centred) in the preview area.
            const box = previewBox.getBoundingClientRect();
            let paintW = box.width;
            try {
                const pw = parseFloat(getComputedStyle(previewBox, '::before').width);
                if (pw > 0 && pw <= box.width + 1) paintW = pw;
            } catch (err) { /* full width */ }
            // Room the sign has: below the toggles, above the wallpaper thumbnails / toolbar.
            // A sign panel at the very top of the photo (Admin "Wall sign max height"): the sign may
            // use it right up to the top (the toggles sit at the far left).
            const topSafe = box.top + (wh > 0 && !isFreestandingMount() ? 16 : 64);
            let bottomSafe = box.bottom - 70;
            const strip = root.querySelector('[data-bg-thumbs]');
            if (strip && strip.offsetParent !== null) {
                const sr = strip.getBoundingClientRect();
                if (sr.height && sr.top > box.top + 120) bottomSafe = Math.min(bottomSafe, sr.top - 8);
            }
            const s0 = Math.max(paintW / info.w, box.height / info.h);
            let s = s0;
            let offY = (box.height - info.h * s0) / 2;
            let offX = (paintW - info.w * s0) / 2;
            // The photo's floor line hidden behind the thumbnails (e.g. the beach, the arcade): the
            // wallpaper is zoomed in a little and moved up so the floor shows above them — a sign
            // standing on the floor is then really on the floor. Only for a freestanding sign — a wall
            // mount keeps the whole photo (e.g. the sign panel above a shop door).
            if (fy && !is3d && isFreestandingMount()) {
                const fr = fy / 100;
                // Infinity Mirror (client: "push the wallpaper up, it's harder to see"): the floor line
                // sits clearly above the thumbnails (and no lower than 72% of the preview height).
                const T = mode === 'infinity'
                    ? Math.min(bottomSafe - box.top - info.h * s0 * 0.06, box.height * 0.72)
                    : bottomSafe - box.top - info.h * s0 * 0.02;
                if (T > 40 && offY + fr * info.h * s0 > T) {
                    // At most 1.2x, so the scene (shop front, sign panel…) stays recognisable.
                    s = Math.min(s0 * 1.2, Math.max(s0, (box.height - T) / ((1 - fr) * info.h)));
                    offY = Math.min(0, Math.max(box.height - info.h * s, T - fr * info.h * s));
                    offX = (paintW - info.w * s) / 2;
                }
            }
            if (s > s0 + 1e-6) {
                previewBox.style.setProperty('--moz-scene-size', (info.w * s).toFixed(1) + 'px ' + (info.h * s).toFixed(1) + 'px');
                previewBox.style.setProperty('--moz-scene-pos', offX.toFixed(1) + 'px ' + offY.toFixed(1) + 'px');
            } else {
                previewBox.style.removeProperty('--moz-scene-size');
                previewBox.style.removeProperty('--moz-scene-pos');
            }
            const imgTop = box.top + offY;
            const atY = (pct) => imgTop + (pct / 100) * info.h * s;
            const floorY = atY(fy);
            const freestanding = isFreestandingMount();
            const cy0 = (r.top + r.bottom) / 2;
            let cy;
            let maxH;
            // Where the letters really end at the bottom: their baseline (the letter boxes also
            // hold the space for descenders, which made a standing sign look as if it floated)
            // plus the bottom of the 3D letter sides.
            let contact = r.bottom;
            let gapPx = 0;
            const letter = freestanding && hasText() && textFlex ? textFlex.querySelector('.sign3d-configurator__letter') : null;
            if (letter) {
                const pr = document.createElement('i');
                pr.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline;';
                letter.appendChild(pr);
                const baseY = pr.getBoundingClientRect().top;
                pr.remove();
                const fsPx = parseFloat(getComputedStyle(letter).fontSize) || 0;
                const lr = letter.getBoundingClientRect();
                if (baseY > r.top && baseY <= r.bottom + 1 && fsPx) {
                    contact = Math.min(r.bottom, baseY + fsPx * 0.045);
                    gapPx = Math.max(0, lr.bottom - baseY);
                }
            }
            const signH = contact - r.top;
            if (freestanding) {
                // Base on the floor, a touch in front of the wall line (the sign stands on the floor
                // in front of the wall, a little nearer to the camera).
                const base = Math.min(floorY + info.h * s * (mode === 'infinity' ? 0.03 : 0.012), bottomSafe);
                maxH = base - topSafe;
                cy = cy0 + (base - contact);
            } else {
                const lowest = fy ? Math.min(floorY - box.height * 0.04, bottomSafe) : bottomSafe;
                maxH = lowest - topSafe;
                if (wh > 0) maxH = Math.min(maxH, wh / 100 * info.h * s * 0.95);
                // Centred on the wall height and kept within the wall above and below it, so the
                // largest size reaches the edge of the wall but never past it.
                maxH = Math.min(maxH, 2 * Math.max(20, atY(wy) - topSafe), 2 * Math.max(20, lowest - atY(wy)));
                const half = Math.min(r.height, maxH) / 2;
                cy = Math.min(Math.max(atY(wy), topSafe + half), lowest - half);
            }
            // Width: between the wallpaper's elements (flowers, plants, pillars, door frames) at the
            // sign's height — measured on the photo.
            let maxW = Infinity;
            const hPct = (px) => ((px - imgTop) / (info.h * s)) * 100;
            const bandTop = freestanding ? hPct(floorY - Math.min(signH, maxH)) : hPct(cy - Math.min(r.height, maxH) / 2);
            const bandBot = freestanding ? hPct(floorY) - 1.5 : hPct(cy + Math.min(r.height, maxH) / 2);
            const spanKey = Math.round(bandTop) + '|' + Math.round(bandBot);
            if (info.map && !(spanKey in info.spans)) info.spans[spanKey] = sceneWallSpan(info.map, bandTop, bandBot);
            const span = info.spans ? info.spans[spanKey] : null;
            // A busy scene (e.g. the arcade seen through an open door) gives a narrow, unreliable
            // span: the sign may always use at least half of the visible wallpaper width.
            if (span) maxW = Math.max(((span[1] - span[0]) / 100) * info.w * s * (wh > 0 && !freestanding ? 0.96 : 0.9), paintW * 0.5);
            // The largest size fills that room exactly; every other size is in proportion to it
            // (previewFillShare). The sign is never stretched — it is drawn at that size.
            // (text letter boxes are taller than the letters: on a sign panel the letters themselves fill it)
            const fitK = Math.min(Math.max(40, maxH) / (freestanding ? signH : r.height * (hasText() && wh > 0 ? 0.62 : 1)), maxW / r.width);
            let cap = sceneLastShare > 0 ? sceneLastShare * fitK : 0;
            if (cap >= SIZE_MAX_FILL * 1.04) cap = 0;
            else if (cap) cap = Math.max(0.12, cap);
            const prevCap = sceneCapShare;
            const changed = (!cap !== !prevCap) || (cap && prevCap && Math.abs(cap - prevCap) / prevCap > 0.03);
            if (changed && sceneRefits < 4) {
                sceneCapShare = cap;
                sceneRefits++;
                if (!sceneRefitTimer) sceneRefitTimer = setTimeout(() => { sceneRefits = 0; sceneRefitTimer = null; }, 400);
                refit = true;
            }
            const dy = Math.round(cy - cy0);
            previewInner.style.transform = 'translate(' + x + 'px, ' + dy + 'px)';
            // Standing on the floor: the contact shadows sit exactly where the letters touch the
            // floor, with a soft reflection in the floor (CSS .on-scene-floor).
            previewInner.classList.toggle('on-scene-floor', freestanding);
            if (freestanding) {
                const fsPx = letter ? (parseFloat(getComputedStyle(letter).fontSize) || 0) : 0;
                previewInner.style.setProperty('--sign3d-floor-gap', (gapPx - (fsPx * 0.045)).toFixed(1) + 'px');
            }
            updateDimensionLines();
            // Infinity Mirror standing on the floor: one soft contact shadow under the whole sign
            // (Event Marquee letters each have their own).
            sceneFloorShadow(freestanding && mode === 'infinity' ? { left: r.left, width: r.width, bottom: contact + dy, height: signH } : null);
        } finally {
            scenePlacing = false;
        }
        // Redrawn at the fitted size (this places it again).
        if (refit) updatePreviewScale();
    }

    if (typeof ResizeObserver !== 'undefined') {
        const stripObserver = new ResizeObserver(updateContentStrip);
        stripObserver.observe(root);
        const stripPanel = root.querySelector('.sign3d-configurator__panel');
        if (stripPanel) stripObserver.observe(stripPanel);
    } else {
        window.addEventListener('resize', updateContentStrip);
    }

    if (wallpaperToggle) {
        wallpaperToggle.addEventListener('change', () => {
            wallpaperHidden = !wallpaperToggle.checked;
            if (wallpaperToggleLabel) wallpaperToggleLabel.textContent = wallpaperToggle.checked ? 'Wallpaper On' : 'Wallpaper Off';
            applyWallpaperBackground();
            placeSignOnScene();
        });
    }

    swatches.forEach((swatch) => {
        swatch.addEventListener('click', () => {
            swatches.forEach((s) => s.classList.remove('is-selected'));
            swatch.classList.add('is-selected');
            selectedColourHex = swatch.dataset.colourHex;
            selectedColourPrice = parseFloat(swatch.dataset.colourPrice) || 0;
            colourNameLabel.textContent = swatch.dataset.colourName;
            selectedColourGroup = swatch.dataset.colourGroup || 'standard';
            updatePreviewColour();
            calculateTotal();
            pushHistory();
        });
    });

    const ILLUM_EFFECT_CLASSES = ['effect-front_lit', 'effect-backlit', 'effect-front_back_lit', 'effect-fully_illuminated', 'effect-infinity', 'effect-marquee'];

    function updateIlluminationEffect() {
        if (!previewInnerForLed || !illuminationSelect) return;
        ILLUM_EFFECT_CLASSES.forEach((cls) => previewInnerForLed.classList.remove(cls));
        const selectedOption = illuminationSelect.options[illuminationSelect.selectedIndex];
        const effectKey = selectedOption?.dataset.effectKey || 'front_lit';
        previewInnerForLed.classList.add('effect-' + effectKey);
        updateDepthVisual();
    }

    [illuminationSelect, sizeSelect, materialSelect, thicknessSelect, finishSelect, mountingSelect].filter(Boolean).forEach((select) => {
        select.addEventListener('change', calculateTotal);
    });

    if (illuminationSelect) {
        illuminationSelect.addEventListener('change', updateIlluminationEffect);
    }

    if (sizeSelect) sizeSelect.addEventListener('change', updatePreviewScale);

    const ALIGN_MAP = { left: 'flex-start', center: 'center', right: 'flex-end' };
    alignButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            alignButtons.forEach((b) => b.classList.remove('is-selected'));
            btn.classList.add('is-selected');
            if (textFlex) textFlex.style.justifyContent = ALIGN_MAP[btn.dataset.align] || 'center';
            pushHistory();
        });
    });

    addonCheckboxes.forEach((checkbox) => {
        checkbox.addEventListener('change', calculateTotal);
    });

    // ---- NEW: measurement / mode / upload / review event bindings ----
    modeButtons.forEach((btn) => {
        btn.addEventListener('click', () => { currentModeName = btn.dataset.modeName || ''; setMode(btn.dataset.modeBtn); });
    });

    if (widthInput) {
        widthInput.addEventListener('input', () => { updatePreviewScale(); calculateTotal(); syncSliderFromWidth(); });
    }
    if (letterHeightInput) {
        letterHeightInput.addEventListener('input', () => { updatePreviewScale(); calculateTotal(); });
    }
    if (depthSelect) {
        depthSelect.addEventListener('change', () => { updateDepthVisual(); calculateTotal(); });
    }
    indoorOutdoorRadios.forEach((radio) => {
        radio.addEventListener('change', calculateTotal);
    });
    if (textInput) {
        textInput.addEventListener('input', calculateTotal);
    }

    if (uploadTriggerBtn && logoUploadInput) {
        uploadTriggerBtn.addEventListener('click', () => logoUploadInput.click());
        logoUploadInput.addEventListener('change', () => {
            const file = logoUploadInput.files && logoUploadInput.files[0];
            if (file) handleLogoUpload(file);
        });
    }

    // ---- Custom Size Slider (drives Overall Width; pricing still uses the 3D width tiers) ----
    const sizeSlider = root.querySelector('[data-custom-size-slider]');
    const sliderTabsWrap = root.querySelector('[data-unit-tabs]');
    const sliderTabs = root.querySelectorAll('[data-unit-tab]');
    const sliderWidthValueEl = root.querySelector('[data-slider-width-value]');
    const sliderUnitLabelEl = root.querySelector('[data-slider-unit-label]');
    const SLIDER_UNIT_TO_CM = { cm: 1, mm: 0.1, inch: 2.54, in: 2.54, ft: 30.48 };

    function sliderFactor() {
        return SLIDER_UNIT_TO_CM[(sizeSlider && sizeSlider.dataset.unit) || 'cm'] || 1;
    }

    function syncSliderFromWidth() {
        if (!sizeSlider) return;
        const cm = getWidthCm();
        const unit = sizeSlider.dataset.unit || 'cm';
        const val = cm / sliderFactor();
        const min = parseFloat(sizeSlider.min);
        const max = parseFloat(sizeSlider.max);
        sizeSlider.value = Math.min(max, Math.max(min, Math.round(val)));
        if (sliderWidthValueEl) sliderWidthValueEl.textContent = 'Width: ' + (Math.round(val * 10) / 10) + ' ' + unit;
        if (sliderUnitLabelEl) sliderUnitLabelEl.textContent = unit;
        // Show the allowed overall length right under the slider (current unit).
        const widthHintEl = root.querySelector('[data-width-hint]');
        if (widthHintEl && min > 0 && max > 0) {
            widthHintEl.textContent = 'Available overall length: ' + rangeText(min * sliderFactor(), max * sliderFactor()) + '. Drag the slider or type the width — the price updates automatically.';
        }
        if (widthInput) {
            widthInput.min = min;
            widthInput.max = max;
        }
    }

    function applySliderValueToWidth(value) {
        // Width input is now in the slider's own unit, so the value goes in as-is.
        if (widthInput) widthInput.value = value;
        updatePreviewScale();
        calculateTotal();
        syncSliderFromWidth();
    }

    // Slider range for a unit tab: the Admin overall width min/max (cm, Pricing Settings) converted
    // into that unit when set — the same physical limits in every unit — otherwise the unit's own
    // Min/Max from the Size Units page (previous behaviour).
    function applyUnitRange(tab) {
        const unit = tab.dataset.unit || 'cm';
        const f = SLIDER_UNIT_TO_CM[unit] || 1;
        const min = sizeLimits.wmin > 0 ? sizeLimits.wmin / f : (parseFloat(tab.dataset.min) || 0);
        const max = sizeLimits.wmax > 0 ? sizeLimits.wmax / f : (parseFloat(tab.dataset.max) || 100);
        sizeSlider.min = Math.round(min * 100) / 100;
        sizeSlider.max = Math.round(max * 100) / 100;
        sizeSlider.dataset.unit = unit;
    }

    function activateUnitTab(tab) {
        sliderTabs.forEach((t) => t.classList.remove('is-selected'));
        tab.classList.add('is-selected');
        applyUnitRange(tab);
        setUnit(tab.dataset.unit || 'cm');
    }

    function initSizeSlider() {
        if (!sizeSlider) return;
        // Default unit is always CM. If there is no CM entry, the Sort Order default is used.
        const startTab = Array.from(sliderTabs).find((t) => t.dataset.unit === 'cm')
            || root.querySelector('[data-unit-tab].is-selected')
            || sliderTabs[0];
        if (startTab) activateUnitTab(startTab);
        else setUnit(sizeSlider.dataset.unit || 'cm');

        // Admin "Sort Order" decides the tab order (first = default).
        if (sliderTabsWrap) {
            Array.from(sliderTabsWrap.children)
                .map((el, idx) => ({ el, idx, so: Number(el.dataset.sortOrder) }))
                .map((x) => ({ ...x, so: Number.isFinite(x.so) ? x.so : 999999 }))
                .sort((a, b) => (a.so - b.so) || (a.idx - b.idx))
                .forEach((x) => sliderTabsWrap.appendChild(x.el));
        }
        syncSliderFromWidth();
    }

    if (sizeSlider) {
        sizeSlider.addEventListener('input', () => applySliderValueToWidth(parseFloat(sizeSlider.value) || 0));

        sliderTabs.forEach((tab) => {
            tab.addEventListener('click', () => {
                sliderTabs.forEach((t) => t.classList.remove('is-selected'));
                tab.classList.add('is-selected');
                applyUnitRange(tab);
                setUnit(tab.dataset.unit || 'cm');
            });
        });

        const sliderDecreaseBtn = root.querySelector('[data-slider-decrease]');
        const sliderIncreaseBtn = root.querySelector('[data-slider-increase]');
        const stepSlider = (dir) => {
            const min = parseFloat(sizeSlider.min);
            const max = parseFloat(sizeSlider.max);
            const step = parseFloat(sizeSlider.step) || 1;
            const next = Math.min(max, Math.max(min, (parseFloat(sizeSlider.value) || min) + dir * step));
            sizeSlider.value = next;
            applySliderValueToWidth(next);
        };
        if (sliderDecreaseBtn) sliderDecreaseBtn.addEventListener('click', () => stepSlider(-1));
        if (sliderIncreaseBtn) sliderIncreaseBtn.addEventListener('click', () => stepSlider(1));
    }

    // ---- Drag & drop for the upload box ----
    const uploadBoxEl = root.querySelector('[data-upload-box]');
    if (uploadBoxEl) {
        ['dragenter', 'dragover'].forEach((evName) => {
            uploadBoxEl.addEventListener(evName, (e) => e.preventDefault());
        });
        uploadBoxEl.addEventListener('drop', (e) => {
            e.preventDefault();
            const dropped = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (dropped) handleLogoUpload(dropped);
        });
    }

    if (reviewBtn) reviewBtn.addEventListener('click', openReviewModal);
    if (reviewCloseBtn) reviewCloseBtn.addEventListener('click', closeReviewModal);
    if (reviewModal) {
        reviewModal.addEventListener('click', (event) => {
            if (event.target === reviewModal) closeReviewModal();
        });
    }
    if (reviewConfirmBtn) {
        reviewConfirmBtn.addEventListener('click', () => {
            closeReviewModal();
            if (addToCartBtn) addToCartBtn.click();
        });
    }
    // ---- END NEW bindings ----

    if (addToCartBtn) {
        addToCartBtn.addEventListener('click', async () => {
            const variantId = addToCartBtn.dataset.variantId;
            if (!variantId) {
                console.error('3D Sign Configurator: No variant ID found on Add to Cart button.');
                if (addToCartStatus) addToCartStatus.textContent = 'Unable to add to cart — product variant not found. Please refresh the page.';
                return;
            }

            const selectedAddons = Array.from(addonCheckboxes)
                .filter((checkbox) => checkbox.checked)
                .map((checkbox) => checkbox.closest('label').querySelector('span').textContent.trim())
                .join(', ');

            if (hasLogo() && logoUploadPromise) {
                addToCartBtn.disabled = true;
                setButtonLoadingText(addToCartBtn, 'Finishing logo upload...');
                try { await logoUploadPromise; } catch (e) { /* handled below */ }
            }
            if (hasLogo() && !uploadedLogoUrl) {
                addToCartBtn.disabled = false;
                addToCartBtn.textContent = 'Add to Cart';
                showTemporaryStatus(addToCartStatus, root.dataset.sign3dMode === 'lightbox' ? 'Please import your logo or design before adding to cart.' : 'Please upload your logo / design (or switch to Type Wording) before adding to cart.', 6000);
                return;
            }
            addToCartBtn.disabled = true;
            setButtonLoadingText(addToCartBtn, 'Syncing price...');

            // Photo of the live preview for the order (taken while the price is synced; never blocks).
            const shotEl = root.querySelector('[data-preview-box]');
            const previewShot = window.MozemoPreviewShot && shotEl
                ? window.MozemoPreviewShot.capture(shotEl, { width: window.MozemoPreviewShot.splitWidth(shotEl) })
                : Promise.resolve(null);

            // Defensive: if Material/Finish/Mounting/Illumination have no options saved yet
            // in Admin (data not entered), don't crash the whole click — fall back to
            // "Standard" so Add to Cart still works while the developer finishes adding data.
            const getSelectedOptionText = (select, fallback) => {
                if (!select) return fallback;
                const opt = select.options[select.selectedIndex];
                return opt ? opt.textContent.trim() : fallback;
            };

            const blueprintWidthCm = getWidthCm() || '';
            const blueprintHeightCm = getHeightCm() || '';
            const isOutdoorForCart = root.dataset.sign3dMode === 'lightbox' || !!(indoorOutdoorRadios && Array.from(indoorOutdoorRadios).find((r) => r.checked && r.value === 'outdoor'));
            const depthOptionForCart = depthSelect ? depthSelect.options[depthSelect.selectedIndex] : null;

            const properties = {
                'Design Source': designSourceLabel(),
                'Custom Text': hasText() ? (textInput.value.trim() || (currentMode === 'text' ? 'Your Brand' : 'N/A')) : 'N/A (logo upload)',
                'Uploaded Logo URL': hasLogo() ? (uploadedLogoUrl || 'N/A') : 'N/A',
                'Illumination Type': getSelectedOptionText(illuminationSelect, 'Standard'),
                'Overall Width': blueprintWidthCm + ' cm',
                'Overall / Letter Height': blueprintHeightCm + ' cm',
                'Depth / Thickness': depthOptionForCart ? depthOptionForCart.textContent.trim() : 'Standard',
                // Blueprint PDF reads "Material" — it now carries the Front / Side / Backing finish summary.
                'Material': materialSelect ? getSelectedOptionText(materialSelect, 'Standard') : (finishSummaryText() || 'Standard'),
                // Colour group (Standard / Gloss / ...) goes with the colour name; the old separate
                // "Finish" line is replaced by the Front / Side / Backing Finish properties below.
                'Front Colour': (colourNameLabel ? colourNameLabel.textContent.trim() : 'Default') + ' (' + sign3dPrettyGroup(selectedColourGroup) + ')',
                'Colour Intensity': colourIntensity + '%',
                'Side Colour': (selectedSideName || 'Default') + ' (' + sign3dPrettyGroup(selectedSideGroup) + ')',
                'Mounting': getSelectedOptionText(mountingSelect, 'Standard'),
                'Add-ons': selectedAddons || 'None',
                // Event Marquee / Infinity Mirror are indoor signs (no Indoor / Outdoor choice).
                'Construction': isOutdoorForCart ? 'Outdoor' : (['marquee', 'infinity'].indexOf(root.dataset.sign3dMode) > -1 ? 'Indoor use only' : 'Indoor'),

                'Configured Total': sign3dMoney(root, currentTotal),
                '_blueprint_width_cm': blueprintWidthCm,
                '_blueprint_height_cm': blueprintHeightCm
            };

            try {
                const productId = addToCartBtn.dataset.productId;

                if (hasText() && fontSelect && fontSelect.options.length) {
                    properties['Font'] = getSelectedOptionText(fontSelect, 'Default');
                }
                if (hasText() && selectedSymbols.length) {
                    properties['Quick Symbols'] = selectedSymbols.map((s) => s.label).join(', ');
                    properties['Symbol Position'] = currentSymbolPosition.charAt(0).toUpperCase() + currentSymbolPosition.slice(1);
                }

                if (getBackingType() !== 'none') {
                    properties['Backing Colour'] = (selectedBackName || 'Default') + ' (' + sign3dPrettyGroup(selectedBackGroup) + ')';
                }
                const powerChoice = getSelectedPower();
                if (powerChoice) properties['Power Supply'] = powerChoice;
                properties['Installation'] = getInstallRequirementText();
                FINISH_SLOTS.forEach((slot) => {
                    const f = activeFinish(slot);
                    if (f) properties[FINISH_SLOT_TITLES[slot] + ' Finish'] = f.l;
                });
                // Infinity / Marquee: the same values under the product's own names.
                const renameProp = (from, to) => {
                    if (!to || to === from || !(from in properties)) return;
                    properties[to] = properties[from];
                    delete properties[from];
                };
                renameProp('Front Colour', root.dataset.frontLabel);
                renameProp('Side Colour', root.dataset.sideLabel);
                if (root.dataset.frontLabel) renameProp('Front Finish', root.dataset.frontLabel.replace(/Colour$/, 'Finish'));
                if (root.dataset.sideLabel) renameProp('Side Finish', root.dataset.sideLabel.replace(/Colour$/, 'Finish'));
                if (bulbSwatches.length) {
                    const bt = MQ_BULB_TYPES[bulbType] || MQ_BULB_TYPES.led;
                    properties['Bulb Type'] = bt.label + ' (' + bt.spec + ')';
                    properties['Bulb Colour'] = bulbType === 'glass' ? 'Warm White (clear glass)' : (selectedBulbName || 'Default');
                    const notes = bulbType === 'led' && bulbNotesInput ? bulbNotesInput.value.trim() : '';
                    if (notes) properties['Bulb Colour Instructions'] = notes;
                }
                // Infinity Mirror size boxes: the chosen size and the shipping share (info for the order).
                const infCartRow = infPriceRow();
                if (infCartRow) {
                    properties['Size'] = roundNice(infCartRow.w / 100) + ' m wide, ' + (lhBox ? lhBox.l : '') + (hasText() ? ' letters' : ' high');
                    const shipPct = sizeBoxPct(root.dataset.sign3dMode);
                    if (shipPct) properties['Shipping (included in price)'] = sign3dMoney(root, Math.round(infCartRow.p * shipPct) / 100) + ' (' + shipPct + '%)';
                }
                if (root.dataset.sign3dMode === 'marquee' || root.dataset.sign3dMode === 'infinity') {
                    properties['Display'] = isFreestandingMount() ? 'Freestanding (stands on the floor)' : 'Wall mounted (mounting only)';
                }
                if (isInfinityLogo()) {
                    properties['Design Source'] = 'Logo Only';
                    properties['Shape'] = 'Round infinity mirror (logo)';
                    properties['Pricing'] = 'Logo priced as one complete element (by overall width)';
                    renameProp('Overall Width', 'Overall Width / Diameter');
                    delete properties['Overall / Letter Height'];
                } else if (root.dataset.sign3dMode === 'infinity') {
                    properties['Design Source'] = 'Text Only';
                }
                if (!hasIntensity) delete properties['Colour Intensity'];
                if (root.dataset.sign3dMode === 'lightbox') {
                    delete properties['Front Colour'];
                    delete properties['Front Finish'];
                    properties['Shape'] = lbShape ? lbShape.l : 'Standard';
                    properties['Lighting'] = lbSides === 'double' ? 'Double-Sided' : 'Front-Facing';
                    properties['LED'] = 'White LEDs';
                    if (getBackingType() === 'bracket') properties['Mounting Bracket'] = (LBX_BRACKETS[lbBracket] || LBX_BRACKETS.round).label;
                    renameProp('Colour Intensity', getBackingType() === 'bracket' ? 'Pole / Bracket Colour Intensity' : '');
                    if (getBackingType() !== 'bracket') delete properties['Colour Intensity'];
                    renameProp('Backing Colour', 'Pole / Bracket Colour');
                    renameProp('Backing Mount Finish', 'Pole / Bracket Finish');
                }

                if (currentUnit !== 'cm') {
                    properties['Entered Size'] = 'Width ' + formatDim(getWidthCm()) + ' x Height ' + formatDim(getHeightCm());
                }
                if (getWidthCm() > 200) {
                    properties['Oversized Notice'] = 'Over 2 metres - manufactured and shipped in split sections';
                }
                // Only while manual placement is switched on (it's off, so nothing was ever moved).
                if (SIGN3D_ALLOW_MANUAL_PLACEMENT && currentMode === 'both') {
                    properties['Text Position'] = 'X: ' + Math.round(groupOffsetX) + 'px, Y: ' + Math.round(groupOffsetY) + 'px';
                    properties['Logo Position'] = 'X: ' + Math.round(logoOffsetX) + 'px, Y: ' + Math.round(logoOffsetY) + 'px, Scale: ' + logoScale.toFixed(2);
                }

                const proxyResponse = await mozPricingFetch('/apps/neon-pricing', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ productId, price: currentTotal })
                });

                if (!proxyResponse.ok) throw new Error('Pricing sync failed');

                const proxyData = await proxyResponse.json();
                if (proxyData.error || !proxyData.variantId) throw new Error(proxyData.error || 'No variant returned');

                // Safety: never add a line whose variant price isn't the configured total (e.g. $0.00).
                if (proxyData.price !== undefined && Math.abs(Number(proxyData.price) - Number(currentTotal.toFixed(2))) > 0.005) {
                    throw new Error('Variant price ' + proxyData.price + ' does not match configured total ' + currentTotal.toFixed(2));
                }
                const priceMatchedVariantId = proxyData.variantId;
                const isNewVariant = proxyData.reused === false || proxyData.fixed === true;

                setButtonLoadingText(addToCartBtn, 'Adding...');
                const routesRoot = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';

                const cartItemsComponents = document.querySelectorAll('cart-items-component');
                const sectionIds = [];
                cartItemsComponents.forEach((el) => {
                    if (el.dataset && el.dataset.sectionId) sectionIds.push(el.dataset.sectionId);
                });

                const previewUrl = await previewShot;
                if (previewUrl) properties['Preview Image'] = previewUrl;
                if (isNewVariant) setButtonLoadingText(addToCartBtn, 'Preparing your price...');
                const addResult = await addConfiguredLine(routesRoot, priceMatchedVariantId, properties, sectionIds, isNewVariant, currentTotal);

                addToCartBtn.textContent = 'Added ✓';
                showTemporaryStatus(addToCartStatus, 'Added to cart at the correct configured price!', 4000);

                try {
                    const themeEvents = await import('@theme/events');
                    document.dispatchEvent(new themeEvents.CartAddEvent({}, '3d-sign-configurator', {
                        source: 'product-form-component',
                        itemCount: 1,
                        productId,
                        sections: addResult.sections
                    }));
                } catch (themeEventError) {
                    console.warn('3D Sign Configurator: could not notify theme cart UI.', themeEventError);
                }

                // Brand-new price variant still showing $0.00? Redraw the cart once Shopify has the price.
                syncCartLinePrice(routesRoot, priceMatchedVariantId, currentTotal, sectionIds, addResult, '3d-sign-configurator');

                document.dispatchEvent(new CustomEvent('cart:refresh'));
            } catch (error) {
                console.error('3D Sign Configurator Add to Cart error:', error);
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

    // ---- v11 additions ----

    // ---- v13 additions: type box, backing panel, install rules, power supply, custom colours ----

    function updateLetterHeightRangeHint() {
        if (!letterHeightRangeEl || !letterHeightInput) return;
        const minCm = parseFloat(letterHeightInput.dataset.minCm);
        const maxCm = parseFloat(letterHeightInput.dataset.maxCm);
        if (!Number.isFinite(minCm) || !Number.isFinite(maxCm)) return;
        letterHeightRangeEl.textContent = 'Type your letter height (' + formatDim(minCm) + ' to ' + formatDim(maxCm) + '). The price and preview update automatically.';
        letterHeightInput.min = roundNice(minCm / unitFactor());
        letterHeightInput.max = roundNice(maxCm / unitFactor());
    }

    function initLetterHeightInput() {
        if (!letterHeightInput) return;
        // Out-of-range values are brought back into range AND explained with a pop-up
        // (previously they were silently clamped, which looked like the field "wasn't working").
        letterHeightInput.addEventListener('change', () => {
            const minCm = parseFloat(letterHeightInput.dataset.minCm);
            const maxCm = parseFloat(letterHeightInput.dataset.maxCm);
            const entered = getHeightCm();
            let cm = entered;
            if (!cm && Number.isFinite(minCm)) cm = minCm;
            if (Number.isFinite(minCm)) cm = Math.max(minCm, cm);
            if (Number.isFinite(maxCm) && maxCm > 0) cm = Math.min(maxCm, cm);
            letterHeightInput.value = roundNice(cm / unitFactor());
            updatePreviewScale();
            calculateTotal();
            if (entered && Math.abs(cm - entered) > 0.01) {
                showSizeLimitPopup(
                    'Letter height not available',
                    'The available letter / element height is ' + rangeText(minCm, maxCm) + '. This is the height of each individual letter or element — not the overall sign length.'
                );
            }
        });
        // Bring the default value inside the Admin range from the start (no pop-up).
        const minCm = parseFloat(letterHeightInput.dataset.minCm);
        const maxCm = parseFloat(letterHeightInput.dataset.maxCm);
        const startCm = getHeightCm();
        let fixed = startCm;
        if (Number.isFinite(minCm) && fixed < minCm) fixed = minCm;
        if (Number.isFinite(maxCm) && maxCm > 0 && fixed > maxCm) fixed = maxCm;
        if (fixed !== startCm) {
            letterHeightInput.value = roundNice(fixed / unitFactor());
            updatePreviewScale();
            calculateTotal();
        }
    }

    // ---- Infinity Mirror size boxes (client): the overall price for each overall width at the
    // chosen letter height, exactly as set in Admin (Letter Height Boxes > Size Prices). Shown for
    // Text signs instead of the width slider; Logo Only keeps the slider and its pricing. The
    // chosen width drives the preview, the measurements and the cart exactly like the slider did.
    var infSizeCm = 0; // var: calculateTotal can run before this line during start-up
    // Event Marquee uses the same size boxes with its own prices (Admin "Size Prices (Event Marquee)").
    // Shipping share of the size price shown in the price breakdown (client): Infinity 50%, Marquee 40%.
    // (a function, not a const: calculateTotal can run before this line during start-up)
    // Admin: 3D Illuminated Signs > Pricing Settings > Shipping %. Defaults (client): 3D 50%,
    // Infinity Mirror 60%, Event Marquee 40%.
    function sizeBoxPct(mode) {
        if (!root._sign3dShip) {
            const l = sign3dReadLimits(root);
            root._sign3dShip = { '3d': l.sp3 || 50, infinity: l.spi || 60, marquee: l.spm || 40 };
        }
        return root._sign3dShip[mode] || 0;
    }
    // Configurators with size boxes (when their Admin size prices are set).
    function sizeBoxMode(mode) { return mode === 'infinity' || mode === 'marquee' || mode === '3d'; }
    function infSizeLabel(cm) {
        return currentUnit === 'cm' ? roundNice(cm / 100) + ' m' : formatDim(cm);
    }
    function infPriceEntry(row, cm) {
        if (!row || !row.wp || !row.wp.length) return null;
        let best = row.wp[0];
        row.wp.forEach((e) => { if (Math.abs(e.w - cm) < Math.abs(best.w - cm)) best = e; });
        return best;
    }
    function infPriceRow() {
        if (!sizeBoxMode(root.dataset.sign3dMode) || !lhBox || !lhBox.wp || !lhBox.wp.length) return null;
        // Every sign uses the size boxes (client) — Infinity Mirror Logo Only too (its overall width
        // = the mirror's diameter, priced at the first letter height row). Event Marquee has no logo.
        try { if (root.dataset.sign3dMode === 'marquee' && !hasText()) return null; } catch (err) { return null; }
        return infPriceEntry(lhBox, infSizeCm || lhBox.wp[0].w);
    }
    function applyInfSize() {
        if (!sizeBoxMode(root.dataset.sign3dMode)) return;
        const field = root.querySelector('[data-size-slider-field]');
        if (!field) return;
        const parts = field.querySelectorAll('.sign3d-configurator__width-entry, .sign3d-configurator__slider-row, [data-width-hint]');
        let grid = field.querySelector('[data-inf-size-cards]');
        const row = infPriceRow();
        if (!row) {
            if (grid) grid.style.display = 'none';
            parts.forEach((p) => { p.style.display = ''; });
            return;
        }
        if (!grid) {
            grid = document.createElement('div');
            grid.className = 'sign3d-configurator__card-grid sign3d-inf-size-cards';
            grid.setAttribute('data-inf-size-cards', '');
            field.appendChild(grid);
        }
        parts.forEach((p) => { p.style.display = 'none'; });
        grid.style.display = '';
        infSizeCm = row.w;
        grid.innerHTML = '';
        lhBox.wp.forEach((e) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'sign3d-configurator__pick-card' + (e.w === infSizeCm ? ' is-selected' : '');
            b.innerHTML = '<span class="sign3d-configurator__pick-card-label"></span><span class="sign3d-configurator__pick-card-price"></span>';
            b.children[0].textContent = infSizeLabel(e.w);
            b.children[1].textContent = sign3dMoney(root, e.p);
            b.addEventListener('click', () => {
                infSizeCm = e.w;
                applyInfSize();
                renderLhBoxes();
                updatePreviewScale();
                calculateTotal();
            });
            grid.appendChild(b);
        });
        if (widthInput && Math.abs(getWidthCm() - infSizeCm) > 0.01) {
            widthInput.value = roundNice(infSizeCm / unitFactor());
            try { syncSliderFromWidth(); } catch (err) { /* slider not ready */ }
        }
    }

    // ---- Letter height boxes (Marquee / Infinity) ----
    function renderLhBoxes() {
        const grid = root.querySelector('[data-lh-boxes]');
        if (!grid || !lhBox) return;
        const tiers = pricingConfig ? pricingConfig.letterHeightTiers : [];
        grid.innerHTML = '';
        lhBoxes.forEach((r) => {
            const tier = findAscendingTier(tiers, 'height', r.h);
            const price = (tier ? Number(tier.adjustment) || 0 : 0) + r.p;
            // Infinity Mirror size prices: the box shows this height's overall price at the chosen size.
            const sized = infPriceRow() ? infPriceEntry(r, infSizeCm) : null;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'sign3d-configurator__pick-card' + (r === lhBox ? ' is-selected' : '');
            b.innerHTML = '<span class="sign3d-configurator__pick-card-label"></span><span class="sign3d-configurator__pick-card-price"></span>';
            b.children[0].textContent = r.l;
            b.children[1].textContent = sized ? sign3dMoney(root, sized.p) : (price > 0 ? sign3dMoney(root, price, true) : 'Included');
            b.addEventListener('click', () => { lhBox = r; applyLhBox(); });
            grid.appendChild(b);
        });
    }
    function applyLhBox() {
        if (!lhBox || !letterHeightInput) return;
        letterHeightInput.value = roundNice(lhBox.h / unitFactor());
        applyInfSize();
        renderLhBoxes();
        updatePreviewScale();
        calculateTotal();
    }
    function initLhBoxes() {
        if (!lhBox || !letterHeightInput) return;
        const row = letterHeightInput.closest('.sign3d-configurator__measure-row');
        if (row) row.style.display = 'none';
        if (letterHeightRangeEl) letterHeightRangeEl.style.display = 'none';
        // The boxes are the only heights: the Admin typed-height range does not apply here.
        letterHeightInput.dataset.minCm = lhBoxes.reduce((m, r) => Math.min(m, r.h), Infinity);
        letterHeightInput.dataset.maxCm = lhBoxes.reduce((m, r) => Math.max(m, r.h), 0);
        applyLhBox();
    }

    // ---- Overall width: typed entry with the Admin min/max (pop-up when outside) ----
    function rangeText(minCm, maxCm) {
        let text = formatDim(minCm) + ' – ' + formatDim(maxCm);
        if (currentUnit === 'cm' && maxCm >= 100) text += ' (' + roundNice(maxCm / 100) + ' metres)';
        return text;
    }

    function widthLimitsCm() {
        if (sizeSlider) {
            return { min: parseFloat(sizeSlider.min) * sliderFactor(), max: parseFloat(sizeSlider.max) * sliderFactor() };
        }
        return { min: sizeLimits.wmin, max: sizeLimits.wmax };
    }

    function initWidthInput() {
        if (!widthInput) return;
        widthInput.addEventListener('change', () => {
            const lim = widthLimitsCm();
            const entered = getWidthCm();
            let cm = entered;
            if (lim.min > 0 && (!cm || cm < lim.min)) cm = lim.min;
            if (lim.max > 0 && cm > lim.max) cm = lim.max;
            widthInput.value = roundNice(cm / unitFactor());
            updatePreviewScale();
            calculateTotal();
            syncSliderFromWidth();
            if (Math.abs(cm - entered) > 0.01) {
                showSizeLimitPopup(
                    'Sign size not available',
                    'The available overall sign length is ' + rangeText(lim.min, lim.max) + '. This applies with or without a backing panel. Please enter a size within this range.'
                );
            }
        });
        // Starting width = the Admin minimum overall width (Pricing Settings), so the
        // configurator opens on the smallest available size; otherwise the default is only
        // brought inside the range (no pop-up).
        const lim = widthLimitsCm();
        const startCm = getWidthCm();
        let fixed = startCm;
        if (sizeLimits.wmin > 0) fixed = sizeLimits.wmin;
        if (lim.min > 0 && fixed < lim.min) fixed = lim.min;
        if (lim.max > 0 && fixed > lim.max) fixed = lim.max;
        if (fixed !== startCm) {
            widthInput.value = roundNice(fixed / unitFactor());
            updatePreviewScale();
            calculateTotal();
            syncSliderFromWidth();
        }
    }

    let sizeLimitPopup = null;
    function showSizeLimitPopup(title, message) {
        if (!sizeLimitPopup) {
            const overlay = document.createElement('div');
            overlay.className = 'sign3d-configurator__alert';
            overlay.hidden = true;
            overlay.setAttribute('role', 'alertdialog');
            overlay.setAttribute('aria-modal', 'true');
            const box = document.createElement('div');
            box.className = 'sign3d-configurator__alert-box';
            const h = document.createElement('p');
            h.className = 'sign3d-configurator__alert-title';
            const p = document.createElement('p');
            p.className = 'sign3d-configurator__alert-text';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sign3d-configurator__alert-btn';
            btn.textContent = 'OK, got it';
            box.appendChild(h);
            box.appendChild(p);
            box.appendChild(btn);
            overlay.appendChild(box);
            document.body.appendChild(overlay);
            const close = () => { overlay.hidden = true; };
            btn.addEventListener('click', close);
            overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.hidden) close(); });
            sizeLimitPopup = { overlay, h, p, btn };
        }
        sizeLimitPopup.h.textContent = '⚠️ ' + title;
        sizeLimitPopup.p.textContent = message;
        sizeLimitPopup.overlay.hidden = false;
        setTimeout(() => sizeLimitPopup.btn.focus(), 30);
    }

    // Infinity Mirror Text Only (client): with No Mounting only the floor wallpapers show, with a
    // mounting option only the wall (sign panel) wallpapers — Admin "Infinity Text Display" of each
    // wallpaper (empty = always shown). The selected wallpaper switches when it is hidden.
    function syncSceneWallpapers() {
        const mode = root.dataset.sign3dMode;
        if ((mode !== 'infinity' && mode !== 'marquee') || !bgThumbs || !bgThumbs.length) return;
        let want = '';
        try { if (hasText()) want = isFreestandingMount() ? 'floor' : 'wall'; } catch (err) { return; }
        // Admin value per product: "infinity=floor;marquee=floor" (a plain "floor" / "wall" = Infinity).
        const modeOf = (t) => {
            const v = String(t.dataset.mountMode || '');
            if (v.indexOf('=') < 0) return mode === 'infinity' ? v : '';
            const hit = v.split(/[;,]/).map((p) => p.split('=')).find((p) => p[0].trim() === mode);
            return hit ? String(hit[1] || '').trim() : '';
        };
        const visible = [];
        Array.from(bgThumbs).forEach((t) => {
            const m = modeOf(t);
            const show = !want || !m || m === want;
            t.hidden = !show;
            t.style.display = show ? '' : 'none';
            if (show) visible.push(t);
        });
        if (!visible.length) {
            Array.from(bgThumbs).forEach((t) => { t.hidden = false; t.style.display = ''; });
            return;
        }
        const current = Array.from(bgThumbs).find((t) => t.dataset.bgUrl === selectedBgUrl);
        if (!current || current.hidden) visible[0].click();
    }

    // Infinity Mirror: "No Backing" is freestanding for Text Only and wall mounted (standoffs) for
    // Logo Only — its option / card text follows the chosen start mode.
    function syncFreestandLabels() {
        if (root.dataset.sign3dMode !== 'infinity' || !mountingSelect) return;
        let logo = false;
        try { logo = isInfinityLogo(); } catch (err) { logo = false; }
        const grid = root.querySelector('[data-mounting-cards]');
        Array.from(mountingSelect.options).forEach((opt, i) => {
            if (!opt.dataset.freeText) return;
            const text = logo ? opt.dataset.wallText : opt.dataset.freeText;
            const desc = logo ? opt.dataset.wallDesc : opt.dataset.freeDesc;
            if (opt.textContent !== text) opt.textContent = text;
            opt.dataset.description = desc;
            const card = grid ? grid.querySelector('.sign3d-configurator__pick-card[data-index="' + i + '"]') : null;
            if (!card) return;
            const lab = card.querySelector('.sign3d-configurator__pick-card-label');
            if (lab && lab.textContent !== text) lab.textContent = text;
            const d = card.querySelector('.sign3d-configurator__pick-card-desc');
            if (d && d.textContent !== desc) d.textContent = desc;
        });
    }

    // Freestanding (stands on the floor) or wall mounted. Event Marquee: "No Backing" is the
    // freestanding sign. Any configurator: a mounting option whose name or description says
    // "freestanding" (e.g. an Admin "Freestanding" mounting shown on the Infinity Mirror).
    function isFreestandingMount() {
        const mode = root.dataset.sign3dMode;
        if (mode !== 'marquee' && mode !== 'infinity') return false;
        // Infinity Mirror "Logo Only" is a wall-mounted sign only (manufacturer).
        try { if (mode === 'infinity' && isInfinityLogo()) return false; } catch (err) { /* start-up */ }
        const opt = mountingSelect ? mountingSelect.options[mountingSelect.selectedIndex] : null;
        if (!opt) return false;
        if (getBackingType() === 'none') return true;
        return /free\s*-?\s*stand/i.test(opt.value + ' ' + opt.textContent);
    }

    // Mounting type: 'none' | 'raceway' | 'rectangle' | 'circle' (Admin "Backing Type", else auto-detected from the label).
    function getBackingType() {
        const opt = mountingSelect ? mountingSelect.options[mountingSelect.selectedIndex] : null;
        if (!opt) return 'none';
        const key = String(opt.dataset.backingType || '').trim().toLowerCase();
        if (['none', 'raceway', 'rectangle', 'circle', 'bracket'].indexOf(key) > -1) return key;
        const t = opt.textContent.toLowerCase();
        if (/no\s*backing|without|none/.test(t)) return 'none';
        if (/raceway/.test(t)) return 'raceway';
        if (/circle|round/.test(t)) return 'circle';
        if (/rect|square|panel/.test(t)) return 'rectangle';
        return 'none';
    }

    // Draws the metal backing behind the sign, hugging the real sign content (updates on every zoom / text change).
    function updateBackingPanel(contentRect, stageRect) {
        if (root.dataset.sign3dMode === 'lightbox') { drawLightbox(contentRect, stageRect); return; }
        if (!backingEl) return;
        const type = getBackingType();
        if (type === 'none' || !contentRect || !contentRect.width || !contentRect.height) {
            backingEl.hidden = true;
            return;
        }
        const cx = (contentRect.left + contentRect.right) / 2 - stageRect.left;
        const cy = (contentRect.top + contentRect.bottom) / 2 - stageRect.top;
        let w;
        let h;
        if (type === 'raceway') {
            w = contentRect.width * 1.06;
            h = Math.max(10, Math.min(30, contentRect.height * 0.16));
        } else if (type === 'circle') {
            // Comfortable margin around the wording, like a real round panel.
            const d = Math.hypot(contentRect.width, contentRect.height) * 1.1 + 24;
            w = d;
            h = d;
        } else {
            const pad = Math.max(14, contentRect.height * 0.22);
            w = contentRect.width + pad * 2;
            h = contentRect.height + pad * 2;
        }
        backingEl.style.left = (cx - w / 2) + 'px';
        backingEl.style.top = (cy - h / 2) + 'px';
        backingEl.style.width = w + 'px';
        backingEl.style.height = h + 'px';
        // A selected Backing Panel Material / Finish card decides the surface; otherwise the colour's group.
        const backFinish = activeFinish('backing');
        const group = backFinish
            ? sign3dSurfaceToGroup(sign3dFinishSurface(backFinish))
            : (selectedBackGroup === 'custom' ? 'standard' : sign3dNormalizeGroup(selectedBackGroup));
        backingEl.className = 'sign3d-configurator__backing is-' + type + ' finish-' + group
            + (backFinish ? ' surf-' + sign3dFinishSurface(backFinish) : '');
        backingEl.style.setProperty('--sign3d-backing', selectedBackHex);
        // Polished rim thickness follows the panel size (Shine / Gloss edge).
        backingEl.style.setProperty('--s3d-rim', Math.max(2, Math.min(14, Math.min(w, h) * 0.022)).toFixed(1) + 'px');
        // Panel thickness (edge seen below the face) follows the panel size too.
        backingEl.style.setProperty('--s3d-depth', Math.max(3, Math.min(9, Math.min(w, h) * 0.014)).toFixed(1) + 'px');
        backingEl.hidden = false;
    }

    function getSelectedPower() {
        if (!powerFieldEl || powerFieldEl.hidden || !powerSelectEl) return '';
        return powerSelectEl.value || '';
    }

    function getInstallRequirementText() {
        if (root.dataset.plugIn === 'true') {
            if (root.dataset.sign3dMode === 'marquee') {
                return getBackingType() === 'none'
                    ? 'Freestanding — stands on the floor, plugs into a standard power outlet'
                    : 'Wall mounted (mounting only) — plugs into a standard power outlet';
            }
            return 'Plug-in power — plugs into a standard power outlet';
        }
        return (getBackingType() === 'none' || getWidthCm() > 200) ? 'Qualified electrician required' : 'Plug-in connection available';
    }

    // Same dropdown as the Neon configurator's Power Adapter select: Admin "Power Adapters",
    // in Admin sort order, first option selected by default.
    function buildPowerOptions() {
        if (!powerSelectEl || !powerAdapters.length) return;
        powerSelectEl.innerHTML = '';
        powerAdapters.forEach((pa, i) => {
            const option = document.createElement('option');
            option.value = pa.label;
            option.textContent = pa.label;
            if (i === 0) option.selected = true;
            powerSelectEl.appendChild(option);
        });
    }

    // Backing colour block, power supply, install badge and the yellow electrician note all follow the mounting + width rules.
    function updateMountingInfo() {
        const type = getBackingType();
        if (previewInnerForLed) previewInnerForLed.classList.toggle('is-freestanding', isFreestandingMount());
        syncFreestandLabels();
        syncSceneWallpapers();
        const over2m = getWidthCm() > 200;
        const plugIn = root.dataset.plugIn === 'true';
        const needsElectrician = !plugIn && (type === 'none' || over2m);
        const hasMounting = !!(mountingSelect && mountingSelect.options.length);

        // The Backing Mount colour + finish lists always stay visible directly under Mounting.
        // With "No Backing Panel" they are greyed out with a short hint (nothing to colour), and
        // activeFinish('backing') / the cart skip them exactly as before.
        if (backingColourBlock) {
            backingColourBlock.hidden = false;
            backingColourBlock.classList.toggle('is-inactive', type === 'none');
            const note = backingColourBlock.querySelector('[data-backing-note]');
            if (note) note.hidden = type !== 'none';
            const lists = backingColourBlock.querySelector('[data-backing-lists]');
            if (lists) lists.setAttribute('aria-disabled', type === 'none' ? 'true' : 'false');
        }

        if (powerFieldEl) {
            const showPower = powerAdapters.length > 0 && (plugIn || (type !== 'none' && !over2m));
            if (powerFieldEl.hidden === showPower) {
                powerFieldEl.hidden = !showPower;
                renumberSteps();
            }
        }

        if (installInfoEl) {
            installInfoEl.hidden = !hasMounting;
            const badgeUrl = needsElectrician ? installBadges.electrician : installBadges.easy;
            if (installBadgeEl) {
                if (badgeUrl) {
                    if (installBadgeEl.getAttribute('src') !== badgeUrl) installBadgeEl.src = badgeUrl;
                    installBadgeEl.alt = needsElectrician ? 'Electrician needed' : 'Easy install';
                    installBadgeEl.hidden = false;
                } else {
                    installBadgeEl.hidden = true;
                }
            }
            if (installTextEl && plugIn) {
                installTextEl.textContent = (root.dataset.sign3dMode === 'marquee' && type !== 'none')
                    ? 'Wall-mounted marquee sign: this backing is designed for mounting only — plugs straight into a standard power outlet.'
                    : 'Freestanding plug-in sign: stands on the floor and plugs straight into a standard power outlet.';
            } else if (installTextEl) {
                installTextEl.textContent = needsElectrician
                    ? 'Electrician installation required.'
                    : 'Easy install: smaller signs with a backing panel can use a plug-in connection.';
            }
        }

        if (electricianNoteEl) {
            let msg = '';
            if (plugIn) {
                msg = '';
            } else if (type === 'none') {
                msg = 'Professional installation required: this mounting option must be installed by a qualified electrician, who will connect the power cables behind the individual 3D pieces. Please also note that any sign wider than 2 metres requires installation by a qualified electrician, regardless of the mounting option selected.';
            } else if (over2m) {
                msg = 'Professional installation required: signs wider than 2 metres must be installed by a qualified electrician, regardless of the mounting option selected. A plug-in power supply option is therefore not offered for this size.';
            }
            electricianNoteEl.textContent = msg;
            electricianNoteEl.hidden = !msg;
        }
    }

    if (mountingSelect) {
        mountingSelect.addEventListener('change', () => {
            // Re-fit the sign too (a round backing panel limits how wide it can be shown).
            updatePreviewScale();
        });
    }

    // Backing colour state helpers
    function resetBackColour() {
        if (!defaultBackSwatch) return;
        backSwatches.forEach((s) => s.classList.remove('is-selected'));
        defaultBackSwatch.classList.add('is-selected');
        selectedBackHex = defaultBackSwatch.dataset.colourHex;
        selectedBackName = defaultBackSwatch.dataset.colourName;
        selectedBackGroup = defaultBackSwatch.dataset.colourGroup || 'standard';
        if (backColourNameLabel) backColourNameLabel.textContent = selectedBackName;
        updateDimensionLines();
    }

    function applyBackState(state) {
        if (state.backHex === undefined) return;
        selectedBackHex = state.backHex;
        selectedBackName = state.backName;
        selectedBackGroup = state.backGroup || 'standard';
        backSwatches.forEach((s) => {
            s.classList.toggle('is-selected', s.dataset.colourHex === state.backHex && s.dataset.colourName === state.backName);
        });
        if (backColourNameLabel) backColourNameLabel.textContent = state.backName;
        updateDimensionLines();
    }

    backSwatches.forEach((swatch) => {
        swatch.addEventListener('click', () => {
            backSwatches.forEach((s) => s.classList.remove('is-selected'));
            swatch.classList.add('is-selected');
            selectedBackHex = swatch.dataset.colourHex;
            selectedBackName = swatch.dataset.colourName;
            selectedBackGroup = swatch.dataset.colourGroup || 'standard';
            if (backColourNameLabel) backColourNameLabel.textContent = selectedBackName;
            updateDimensionLines();
            calculateTotal();
            pushHistory();
        });
    });

    // Custom colour text box (hex code or colour name) under Front / Side / Backing pickers
    const customBoxes = [];
    function clearCustomColourInputs() {
        customBoxes.forEach((b) => { b.input.value = ''; b.msg.textContent = ''; });
    }

    function initCustomColourBoxes() {
        const catalogue = sign3dReadJson(root, '[data-sign3d-colours]');
        const targets = [
            {
                labelEl: colourNameLabel, list: swatches,
                apply: (hex, name) => {
                    selectedColourHex = hex; selectedColourPrice = 0; selectedColourGroup = 'custom';
                    if (colourNameLabel) colourNameLabel.textContent = name;
                    updatePreviewColour();
                }
            },
            {
                labelEl: sideColourNameLabel, list: sideSwatches,
                apply: (hex, name) => {
                    selectedSideHex = hex; selectedSideName = name; selectedSideGroup = 'custom';
                    if (sideColourNameLabel) sideColourNameLabel.textContent = name;
                    updatePreviewColour();
                }
            },
            {
                labelEl: backColourNameLabel, list: backSwatches,
                apply: (hex, name) => {
                    selectedBackHex = hex; selectedBackName = name; selectedBackGroup = 'custom';
                    if (backColourNameLabel) backColourNameLabel.textContent = name;
                    updateDimensionLines();
                }
            }
        ];

        targets.forEach((t) => {
            if (!t || !t.labelEl || !t.labelEl.parentElement) return;
            const box = document.createElement('div');
            box.className = 'sign3d-configurator__custom-colour';
            const row = document.createElement('div');
            row.className = 'sign3d-configurator__custom-colour-row';
            const input = document.createElement('input');
            input.type = 'text';
            input.maxLength = 40;
            input.className = 'sign3d-configurator__text-input';
            input.placeholder = 'Custom colour: hex code or name (e.g. #1E90FF, Royal Blue)';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sign3d-configurator__custom-colour-btn';
            btn.textContent = 'Apply';
            const msg = document.createElement('p');
            msg.className = 'sign3d-configurator__custom-colour-msg';
            row.appendChild(input);
            row.appendChild(btn);
            box.appendChild(row);
            box.appendChild(msg);
            t.labelEl.parentElement.insertAdjacentElement('afterend', box);
            customBoxes.push({ input, msg });

            const applyCustom = () => {
                const text = input.value.replace(/[<>&"']/g, '').trim();
                msg.classList.remove('is-error');
                if (!text) { msg.textContent = ''; return; }

                // 1) Same name as one of our Admin colours -> select that swatch
                const match = catalogue.find((c) => String(c.name).trim().toLowerCase() === text.toLowerCase());
                if (match) {
                    const sw = Array.from(t.list).find((s) => s.dataset.colourName === match.name);
                    if (sw) {
                        t.busy = true;
                        sw.click();
                        t.busy = false;
                        msg.textContent = 'Selected "' + match.name + '" from our colour range.';
                        return;
                    }
                }

                // 2) Hex code / CSS colour name
                const hex = sign3dResolveCssColour(text);
                if (!hex) {
                    msg.textContent = 'Colour not recognised. Please enter a hex code such as #1E90FF or a standard colour name.';
                    msg.classList.add('is-error');
                    return;
                }
                const isHex = /^#?[0-9a-fA-F]{3,6}$/.test(text);
                const name = 'Custom: ' + (isHex ? hex.toUpperCase() : text + ' ' + hex.toUpperCase());
                t.list.forEach((s) => s.classList.remove('is-selected'));
                t.apply(hex, name);
                calculateTotal();
                pushHistory();
                msg.textContent = 'Custom colour applied: ' + hex.toUpperCase();
            };

            btn.addEventListener('click', applyCustom);
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); applyCustom(); }
            });
            t.list.forEach((s) => s.addEventListener('click', () => {
                if (t.busy) return;
                input.value = '';
                msg.textContent = '';
            }));
        });
    }

    function getIlluminationKey() {
        const opt = illuminationSelect ? illuminationSelect.options[illuminationSelect.selectedIndex] : null;
        return (opt && opt.dataset.effectKey) || 'front_lit';
    }

    // Uploaded logo: same 4 illumination looks as the text, built as a CSS filter chain.
    function buildLogoIlluminationFilter(depthMm) {
        if (root.dataset.sign3dMode === 'lightbox') return ledOn ? 'none' : 'brightness(0.82) saturate(0.9)';
        if (isInfinityLogo()) return ledOn ? 'none' : 'brightness(0.85)';
        const key = getIlluminationKey();
        const light = selectedColourHex || '#ffffff';
        if (!ledOn) {
            return 'brightness(0.7) ' + sign3dBuildSideFilter(depthMm, selectedSideHex, 'normal');
        }
        if (key === 'backlit') {
            return 'brightness(0.9) ' + sign3dBuildSideFilter(depthMm, selectedSideHex, 'normal')
                + ' drop-shadow(0 0 2px ' + sign3dRgba(light, 1) + ')'
                + ' drop-shadow(0 0 6px ' + sign3dRgba(light, 0.85) + ')'
                + ' drop-shadow(0 0 14px ' + sign3dRgba(light, 0.45) + ')';
        }
        if (key === 'front_back_lit') {
            return 'brightness(1.12) ' + sign3dBuildSideFilter(depthMm, selectedSideHex, 'normal')
                + ' drop-shadow(0 0 3px ' + sign3dRgba(light, 0.9) + ')'
                + ' drop-shadow(0 0 8px ' + sign3dRgba(light, 0.6) + ')'
                + ' drop-shadow(0 0 16px ' + sign3dRgba(light, 0.3) + ')';
        }
        if (key === 'fully_illuminated') {
            return 'brightness(1.12) saturate(1.05) ' + sign3dBuildSideFilter(depthMm, selectedSideHex, 'lit')
                + ' drop-shadow(0 0 4px ' + sign3dRgba(light, 0.7) + ')'
                + ' drop-shadow(0 0 10px ' + sign3dRgba(light, 0.45) + ')'
                + ' drop-shadow(0 0 20px ' + sign3dRgba(light, 0.22) + ')';
        }
        // front_lit (default): bright face, no glow on the wall (client)
        return 'brightness(1.12) ' + sign3dBuildSideFilter(depthMm, selectedSideHex, 'normal');
    }

    // Auto numbering: only visible steps are numbered, always in order.
    function renumberSteps() {
        let n = 0;
        root.querySelectorAll('[data-step]').forEach((label) => {
            const num = label.querySelector('[data-step-num]');
            if (label.closest('[hidden]')) {
                if (num) num.textContent = '';
                return;
            }
            n += 1;
            if (num) num.textContent = n + '. ';
        });
    }

    // Metal + Frontlit note
    function updateMetalNote() {
        if (!metalNoteEl) return;
        const illOpt = illuminationSelect ? illuminationSelect.options[illuminationSelect.selectedIndex] : null;
        const isFrontlit = !!illOpt && (illOpt.dataset.effectKey || 'front_lit') === 'front_lit';
        const matOpt = materialSelect ? materialSelect.options[materialSelect.selectedIndex] : null;
        const frontFinish = activeFinish('front');
        const isMetal = frontFinish
            ? sign3dFinishSurface(frontFinish).indexOf('metal') > -1
            : (!!matOpt && /metal/i.test(matOpt.textContent));
        metalNoteEl.hidden = !(isFrontlit && isMetal);
    }
    [illuminationSelect, materialSelect].forEach((s) => { if (s) s.addEventListener('change', updateMetalNote); });

    // Front-face finish class (gloss / metallic / brushed) on the preview. A selected Front
    // Material / Finish card decides the surface; otherwise the colour's own group (previous behaviour).
    function updateFinishClasses() {
        if (!previewInnerForLed) return;
        Array.from(previewInnerForLed.classList)
            .filter((c) => c.indexOf('face-') === 0)
            .forEach((c) => previewInnerForLed.classList.remove(c));
        Array.from(previewInnerForLed.classList)
            .filter((c) => c.indexOf('surf-') === 0)
            .forEach((c) => previewInnerForLed.classList.remove(c));
        const frontFinish = activeFinish('front');
        const group = frontFinish
            ? sign3dSurfaceToGroup(sign3dFinishSurface(frontFinish))
            : (selectedColourGroup === 'custom' ? 'standard' : sign3dNormalizeGroup(selectedColourGroup));
        previewInnerForLed.classList.add('face-' + group);
        // Exact surface (Shine / Gloss / Matte ...) for the realistic letter-face rendering.
        if (frontFinish) previewInnerForLed.classList.add('surf-' + sign3dFinishSurface(frontFinish));
    }

    // ---- Material / Finish cards ----
    // Backing finish only counts while a backing panel is actually selected.
    function activeFinish(slot) {
        if (slot === 'backing' && getBackingType() === 'none') return null;
        return selectedFinish[slot] || null;
    }

    function finishSummaryText() {
        return FINISH_SLOTS
            .map((slot) => { const f = activeFinish(slot); return f ? FINISH_SLOT_TITLES[slot] + ': ' + f.l : ''; })
            .filter(Boolean)
            .join(' · ');
    }

    function allowedFinishHandles(slot) {
        const opt = illuminationSelect ? illuminationSelect.options[illuminationSelect.selectedIndex] : null;
        const key = slot === 'front' ? 'ff' : (slot === 'side' ? 'sf' : 'bf');
        return sign3dSplitList(opt ? opt.dataset[key] : '');
    }

    // Finishes for one part: offered for that part in Admin ("Applies To", empty = Front + Side)
    // AND allowed by the selected Illumination Type (nothing ticked there = all).
    function availableFinishes(slot) {
        const allowed = allowedFinishHandles(slot);
        const wrapEl = root.querySelector('[data-finish-wrap="' + slot + '"]');
        if (wrapEl && wrapEl.hasAttribute('data-finish-off')) return [];
        const surfaces = sign3dSplitList(root.dataset.finishSurfaces);
        if (surfaces.length) {
            // One finish per surface, in the order of the surfaces list (Glossy, Matte, Chrome).
            // A gloss-acrylic finish counts as Glossy; a missing Glossy gets a built-in example.
            const canon = (f) => { const s = sign3dFinishSurface(f); return s === 'gloss_acrylic' ? 'glossy' : s; };
            const bySurface = {};
            finishList.forEach((f) => { const s = canon(f); if (surfaces.indexOf(s) > -1 && !bySurface[s]) bySurface[s] = f; });
            if (surfaces.indexOf('glossy') > -1 && !bySurface.glossy) {
                if (!SIGN3D_BUILTIN_GLOSSY) {
                    // reuse the example photo of any Admin finish named Gloss / Glossy
                    const g = finishList.find((x) => /gloss/i.test(String(x.l || '')) && x.i);
                    SIGN3D_BUILTIN_GLOSSY = { h: 'builtin-glossy', l: 'Glossy', p: 0, s: 0, k: 'glossy', a: 'front,side,backing', i: g ? g.i : '' };
                }
                bySurface.glossy = SIGN3D_BUILTIN_GLOSSY;
            }
            return surfaces.map((s) => bySurface[s]).filter(Boolean);
        }
        return finishList.filter((f) => {
            const applies = sign3dSplitList(f.a);
            const offered = applies.length ? applies.indexOf(slot) > -1 : slot !== 'backing';
            return offered && (!allowed.length || allowed.indexOf(f.h) > -1);
        });
    }

    function buildFinishCard(slot, f) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'sign3d-configurator__finish-card' + (selectedFinish[slot] === f ? ' is-selected' : '');
        card.setAttribute('aria-pressed', selectedFinish[slot] === f ? 'true' : 'false');
        const surface = sign3dFinishSurface(f);
        const visual = document.createElement('span');
        visual.className = 'sign3d-configurator__finish-visual finish-surface--' + surface;
        if (f.i) {
            const img = document.createElement('img');
            img.src = f.i;
            img.alt = f.l;
            img.loading = 'lazy';
            visual.appendChild(img);
        } else {
            const ms = document.createElement('span');
            ms.className = 'sign3d-configurator__finish-ms';
            ms.textContent = 'MS';
            visual.appendChild(ms);
        }
        card.appendChild(visual);
        const label = document.createElement('span');
        label.className = 'sign3d-configurator__finish-label';
        label.textContent = f.l;
        card.appendChild(label);
        const p = Number(f.p) || 0;
        if (p > 0) {
            const price = document.createElement('span');
            price.className = 'sign3d-configurator__pick-card-price';
            price.textContent = sign3dMoney(root, p, true);
            card.appendChild(price);
        }
        card.addEventListener('click', () => {
            selectedFinish[slot] = f;
            renderFinishCards();
            onFinishChanged();
        });
        return card;
    }

    // Rebuilds the three card rows for the current illumination type. A selection that is no
    // longer compatible falls back to the first allowed finish; a part with no finishes is hidden.
    function renderFinishCards() {
        FINISH_SLOTS.forEach((slot) => {
            const container = root.querySelector('[data-finish-cards="' + slot + '"]');
            const wrap = root.querySelector('[data-finish-wrap="' + slot + '"]');
            const list = availableFinishes(slot);
            if (list.indexOf(selectedFinish[slot]) === -1) selectedFinish[slot] = list[0] || null;
            if (wrap) wrap.hidden = !list.length;
            if (!container) return;
            container.innerHTML = '';
            list.forEach((f) => container.appendChild(buildFinishCard(slot, f)));
        });
    }

    function onFinishChanged() {
        updateFinishClasses();
        updateMetalNote();
        if (typeof updateDimensionLines === 'function') updateDimensionLines();
        calculateTotal();
    }

    if (illuminationSelect) {
        illuminationSelect.addEventListener('change', () => {
            renderFinishCards();
            onFinishChanged();
        });
    }

    // ---- Indoor / Outdoor cards (same visual card layout as the Neon configurator) ----
    const IO_ICONS = {
        indoor: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21 24 7l19 14"/><path d="M12 21h24l-2 6H14z"/><path d="M17 21v6M24 21v6M31 21v6"/><path d="M14 27v14h20V27"/><path d="M19 41v-8h5v8"/><path d="M27 32h4v4h-4z"/></svg>',
        outdoor: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4c0 2-1.6 3-1.6 4.4a1.6 1.6 0 0 0 3.2 0C15.6 7 14 6 14 4zM24 2c0 2-1.6 3-1.6 4.4a1.6 1.6 0 0 0 3.2 0C25.6 5 24 4 24 2zM34 4c0 2-1.6 3-1.6 4.4a1.6 1.6 0 0 0 3.2 0C35.6 7 34 6 34 4z"/><path d="M7 16h28l-2 6H9z"/><path d="M14 16v6M21 16v6M28 16v6"/><path d="M9 22v18h17"/><path d="M14 40v-8h5v8"/><path d="M37 25l8 3v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6z" class="sign3d-configurator__io-shield"/><path d="M33.5 34.5l2.5 2.5 5-5" class="sign3d-configurator__io-shield"/></svg>'
    };
    function syncIndoorOutdoorCards() {
        indoorOutdoorRadios.forEach((radio) => {
            const card = radio.closest('.sign3d-configurator__io-card');
            if (card) card.classList.toggle('is-selected', radio.checked);
        });
    }
    root.querySelectorAll('[data-io-icon]').forEach((el) => {
        el.innerHTML = IO_ICONS[el.dataset.ioIcon] || '';
    });
    indoorOutdoorRadios.forEach((radio) => radio.addEventListener('change', syncIndoorOutdoorCards));

    // Letter height slider (range comes from the letter_height_tier entries; value is stored in cm)
    function syncLetterHeightSlider() {
        updateLetterHeightRangeHint();
        if (!lhSlider) return;
        const cm = getHeightCm();
        const min = parseFloat(lhSlider.min);
        const max = parseFloat(lhSlider.max);
        lhSlider.value = Math.min(max, Math.max(min, Math.round(cm)));
        if (lhValueEl) lhValueEl.textContent = (currentMode === 'upload' ? 'Height: ' : 'Letter height: ') + formatDim(cm);
    }

    function initLetterHeightSlider() {
        if (!lhSlider) return;
        const applyCm = (cm) => {
            if (letterHeightInput) letterHeightInput.value = roundNice(cm / unitFactor());
            updatePreviewScale();
            calculateTotal();
        };
        lhSlider.addEventListener('input', () => applyCm(parseFloat(lhSlider.value) || 0));
        const stepBy = (dir) => {
            const min = parseFloat(lhSlider.min);
            const max = parseFloat(lhSlider.max);
            const next = Math.min(max, Math.max(min, (parseFloat(lhSlider.value) || min) + dir));
            lhSlider.value = next;
            applyCm(next);
        };
        const dec = root.querySelector('[data-lh-decrease]');
        const inc = root.querySelector('[data-lh-increase]');
        if (dec) dec.addEventListener('click', () => stepBy(-1));
        if (inc) inc.addEventListener('click', () => stepBy(1));
        syncLetterHeightSlider();
    }

    // ---- Colour Intensity (Front colour): 100% = exact colour, full saturation (default) ----
    let intensityUi = null;
    function setColourIntensity(value) {
        colourIntensity = Math.min(100, Math.max(50, Math.round(Number(value) || 100)));
        if (previewInnerForLed) previewInnerForLed.style.setProperty('--sign3d-int', colourIntensity + '%');
        if (root.dataset.sign3dMode === 'lightbox') { root.style.setProperty('--sign3d-int', colourIntensity + '%'); if (typeof updateDimensionLines === 'function') updateDimensionLines(); }
        if (intensityUi) {
            intensityUi.range.value = colourIntensity;
            intensityUi.value.textContent = colourIntensity + '%';
            intensityUi.full.classList.toggle('is-selected', colourIntensity === 100);
        }
    }

    function initColourIntensity() {
        const anchor = root.querySelector('[data-intensity-anchor]') || root.querySelector('[data-finish-wrap="front"]');
        if (anchor && hasIntensity) {
            const box = document.createElement('div');
            box.className = 'sign3d-configurator__intensity';
            box.innerHTML = '<div class="sign3d-configurator__intensity-head">'
                + '<span class="sign3d-configurator__subheading">Colour Intensity</span>'
                + '<strong class="sign3d-configurator__intensity-value"></strong></div>'
                + '<div class="sign3d-configurator__intensity-row">'
                + '<input type="range" min="50" max="100" step="5" class="sign3d-configurator__intensity-range" aria-label="Colour intensity">'
                + '<button type="button" class="sign3d-configurator__intensity-full">100%</button></div>'
                + '<p class="sign3d-configurator__intensity-hint">100% shows your colour exactly, at full strength. Lower values give a softer, lighter tone.</p>';
            anchor.insertAdjacentElement('beforebegin', box);
            intensityUi = {
                range: box.querySelector('input'),
                value: box.querySelector('.sign3d-configurator__intensity-value'),
                full: box.querySelector('button')
            };
            intensityUi.range.addEventListener('input', () => setColourIntensity(intensityUi.range.value));
            intensityUi.range.addEventListener('change', () => pushHistory());
            intensityUi.full.addEventListener('click', () => { setColourIntensity(100); pushHistory(); });
        }
        setColourIntensity(colourIntensity);
    }

    // Side colour
    function resetSideColour() {
        if (!sideSwatches.length) return;
        const d = sideSwatches[0];
        sideSwatches.forEach((s) => s.classList.remove('is-selected'));
        d.classList.add('is-selected');
        selectedSideHex = d.dataset.colourHex;
        selectedSideName = d.dataset.colourName;
        selectedSideGroup = d.dataset.colourGroup || 'standard';
        if (sideColourNameLabel) sideColourNameLabel.textContent = selectedSideName;
    }

    function applySideState(state) {
        if (state.sideHex === undefined) return;
        selectedSideHex = state.sideHex;
        selectedSideName = state.sideName;
        selectedSideGroup = state.sideGroup || 'standard';
        sideSwatches.forEach((s) => {
            s.classList.toggle('is-selected', s.dataset.colourHex === state.sideHex && s.dataset.colourName === state.sideName);
        });
        if (sideColourNameLabel) sideColourNameLabel.textContent = state.sideName;
    }

    sideSwatches.forEach((swatch) => {
        swatch.addEventListener('click', () => {
            sideSwatches.forEach((s) => s.classList.remove('is-selected'));
            swatch.classList.add('is-selected');
            selectedSideHex = swatch.dataset.colourHex;
            selectedSideName = swatch.dataset.colourName;
            selectedSideGroup = swatch.dataset.colourGroup || 'standard';
            if (sideColourNameLabel) sideColourNameLabel.textContent = selectedSideName;
            updatePreviewColour();
            calculateTotal();
            pushHistory();
        });
    });

    // ---- Marquee: Bulb Colour (no black) + small bulbs evenly spaced along every letter ----
    // Bulb Type: Plastic LED bulbs in a chosen colour (+ optional colour instructions), or the
    // traditional clear glass bulb (warm white only). Both included in the price.
    const MQ_BULB_TYPES = {
        led: { label: 'Plastic LED Bulbs', spec: '2W per bulb', desc: 'Choose from 7 colours — or tell us your own colour mix.' },
        glass: { label: 'Traditional Clear Glass Bulbs', spec: '1W per bulb', desc: 'Clear glass with a warm white glow — a classic, traditional look.' }
    };
    const MQ_GLASS_GLOW = '#ffc46b';
    let bulbType = 'led';
    const bulbTypeGrid = root.querySelector('[data-bulb-types]');
    const bulbLedOptions = root.querySelector('[data-bulb-led-options]');
    const bulbNotesInput = root.querySelector('[data-bulb-notes]');

    // Bulb look in the preview: bulb-led / bulb-glass classes (CSS) + the bulb colour.
    function applyBulbLook() {
        if (!bulbSwatches.length || !previewInnerForLed) return;
        const glass = bulbType === 'glass';
        previewInnerForLed.classList.toggle('bulb-glass', glass);
        previewInnerForLed.classList.toggle('bulb-led', !glass);
        previewInnerForLed.style.setProperty('--sign3d-bulb', glass ? MQ_GLASS_GLOW : (selectedBulbHex || '#ffd9a0'));
    }
    function renderBulbTypes() {
        if (!bulbTypeGrid) return;
        bulbTypeGrid.innerHTML = '';
        Object.keys(MQ_BULB_TYPES).forEach((key) => {
            const def = MQ_BULB_TYPES[key];
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'sign3d-configurator__pick-card' + (bulbType === key ? ' is-selected' : '');
            const img = key === 'glass' ? bulbTypeGrid.dataset.glassImg : bulbTypeGrid.dataset.ledImg;
            if (img) {
                const im = document.createElement('img');
                im.className = 'sign3d-configurator__pick-card-img';
                im.src = img;
                im.alt = def.label;
                im.loading = 'lazy';
                b.appendChild(im);
            }
            [['sign3d-configurator__pick-card-label', def.label], ['sign3d-configurator__pick-card-desc sign3d-mq-bulb-spec', def.spec], ['sign3d-configurator__pick-card-desc', def.desc], ['sign3d-configurator__pick-card-price', 'Included']].forEach(([cls, text]) => {
                const s = document.createElement('span');
                s.className = cls;
                s.textContent = text;
                b.appendChild(s);
            });
            b.addEventListener('click', () => setBulbType(key));
            bulbTypeGrid.appendChild(b);
        });
    }
    function setBulbType(type, silent) {
        bulbType = MQ_BULB_TYPES[type] ? type : 'led';
        renderBulbTypes();
        // Colour swatches + colour instructions only apply to the plastic LED bulbs; clear glass
        // shows a note instead, so the Letter Face Colour list below is never taken for bulb colours.
        if (bulbLedOptions) bulbLedOptions.hidden = bulbType === 'glass';
        const glassNote = root.querySelector('[data-bulb-glass-note]');
        if (glassNote) glassNote.hidden = bulbType !== 'glass';
        applyBulbLook();
        if (!silent) calculateTotal();
    }

    function setBulb(swatch) {
        if (!swatch) return;
        bulbSwatches.forEach((s) => s.classList.toggle('is-selected', s === swatch));
        selectedBulbHex = swatch.dataset.colourHex;
        selectedBulbName = swatch.dataset.colourName;
        if (bulbNameLabel) bulbNameLabel.textContent = selectedBulbName;
        applyBulbLook();
    }
    bulbSwatches.forEach((swatch) => {
        swatch.addEventListener('click', () => { setBulb(swatch); calculateTotal(); pushHistory(); });
    });
    if (bulbSwatches.length) {
        setBulb(Array.from(bulbSwatches).find((s) => s.classList.contains('is-selected')) || bulbSwatches[0]);
        setBulbType('led', true);
    }

    function placeMarqueeBulbs() {
        if (!bulbSwatches.length || !textFlex) return;
        const fs = parseFloat(textFlex.style.fontSize) || 0;
        const cs = getComputedStyle(textFlex);
        const fontCss = sign3dGlyphFontCss(cs);
        // Open-face letters (client's reference): the face is set back inside the letter walls by
        // part of the sign depth, in the same direction as the outer returns (sign3dBuildLetterDepth).
        const depthOpt = depthSelect ? depthSelect.options[depthSelect.selectedIndex] : null;
        const depthEm = Math.max(0.05, Math.min(0.11, 0.05 + (parseFloat(depthOpt && depthOpt.value) || 50) / 2000));
        const shift = { x: depthEm * 0.5 * 0.6 * fs, y: depthEm * 0.6 * fs };
        const rim = Math.max(1, fs * 0.017);
        const sig = textFlex.textContent + '|' + fs + '|' + fontCss + '|' + textFlex.children.length + '|' + sign3dFontReady(fontCss) + '|' + depthEm;
        if (sig === bulbSignature && textFlex.querySelector('.sign3d-configurator__bulb')) return;
        bulbSignature = sig;
        // Collect every letter's bulb points first: all bulbs on the sign get ONE size (the
        // median of the sizes that fit the strokes), so they look like real, identical bulbs.
        const jobs = [];
        textFlex.querySelectorAll('.sign3d-configurator__letter').forEach((span) => {
            span.querySelectorAll('.sign3d-configurator__bulb, .sign3d-configurator__bulb-probe, .sign3d-mq-face').forEach((n) => n.remove());
            span.classList.remove('sign3d-has-mq-face');
            const ch = span.dataset.char;
            if (!ch || ch === ' ' || !fs) return;
            const pts = sign3dBulbPoints(ch, fontCss);
            if (pts.length) jobs.push({ span, pts });
        });
        // Room for a bulb at a point: its distance to the letter edge, less the wall rim and the
        // half back-face offset the bulbs sit at — so no bulb crosses a letter wall.
        const shiftHalf = Math.sqrt(shift.x * shift.x + shift.y * shift.y) / 2;
        const room = (p) => (p.l || p.d) * fs - rim / 2 - shiftHalf - 0.5;
        const sizes = jobs.reduce((all, j) => all.concat(j.pts.map((p) => p.d)), []).sort((a, b) => a - b);
        const rooms = jobs.reduce((all, j) => all.concat(j.pts.map(room)), []).sort((a, b) => a - b);
        const medianD = sizes.length ? sizes[Math.floor(sizes.length / 2)] * fs : 0;
        const uniformD = Math.max(3, Math.min(medianD, rooms.length ? 2 * rooms[Math.floor(rooms.length * 0.2)] : medianD));
        jobs.forEach(({ span, pts }) => {
            const probe = document.createElement('i');
            probe.className = 'sign3d-configurator__bulb-probe';
            span.appendChild(probe);
            const baseY = probe.getBoundingClientRect().top - span.getBoundingClientRect().top;
            const glows = [];
            // The letter's own shape (cached) — the final check that a bulb sits fully inside it.
            const fKey = fontCss + '|' + span.dataset.char + '|mqfield|' + sign3dFontReady(fontCss);
            const field = SIGN3D_BULB_CACHE[fKey] || (SIGN3D_BULB_CACHE[fKey] = sign3dGlyphField(span.dataset.char, fontCss, 120));
            const fits = (xEm, yEm, rEm) => {
                if (!field) return true;
                for (let k = 0; k < 16; k++) {
                    const a = (k / 16) * Math.PI * 2;
                    const x = Math.round(field.ox + (xEm + Math.cos(a) * rEm) * field.S);
                    const y = Math.round(field.base + (yEm + Math.sin(a) * rEm) * field.S);
                    if (x < 0 || y < 0 || x >= field.W || y >= field.H || !field.B[y * field.W + x]) return false;
                }
                return true;
            };
            // A thin spot gets a slightly smaller bulb; where even that would touch a wall, none.
            // A character whose strokes are all thin (e.g. * or @) would end up with no bulbs at
            // all: it gets smaller bulbs instead (down to half size), so every character lights up.
            const minFor = (p, minRatio) => {
                const dia = Math.min(uniformD, 2 * room(p));
                if (dia < uniformD * minRatio) return 0;
                return fits(p.x + shift.x / 2 / fs, p.y + shift.y / 2 / fs, (dia / 2 + rim / 2) / fs) ? dia : 0;
            };
            let ratio = 0.7;
            if (!pts.some((p) => minFor(p, 0.7) > 0)) ratio = 0.45;
            // The bulb must show in full on the set-back face: inside the letter AND inside the face
            // (the letter moved back by the depth). Near a sharp corner (a Z, the V of an M, the feet of
            // an A) it would be half hidden behind the inner wall and look small — it is moved a little
            // into the letter instead, or left out when there is no room. Bulbs that end up crowded
            // next to another one are left out too. Bulbs that already show in full stay exactly where
            // they are.
            const onFace = (q, d) => {
                const r = (d / 2 + rim / 2) / fs;
                return fits(q.x + shift.x / 2 / fs, q.y + shift.y / 2 / fs, r) && fits(q.x - shift.x / 2 / fs, q.y - shift.y / 2 / fs, r);
            };
            // Every bulb full size where possible: a spot that only fits a smaller bulb (the thin
            // diagonal of an M, the sharp corner of a Z…) moves to the nearest spot where a full-size
            // bulb fits; full-size bulbs are placed first and a bulb crowding one already placed is
            // left out — so no small bulbs squeezed in next to normal ones.
            const roomAt = (q) => {
                if (!field) return 0;
                const x = Math.round(field.ox + q.x * field.S);
                const y = Math.round(field.base + q.y * field.S);
                if (x < 0 || y < 0 || x >= field.W || y >= field.H) return 0;
                return (field.dist[y * field.W + x] / field.S) * fs - rim / 2 - shiftHalf - 0.5;
            };
            const cands = [];
            pts.forEach((p0) => {
                let dia = minFor(p0, ratio);
                if (!dia) return;
                let p = p0;
                if (field && dia < uniformD * 0.92 && ratio > 0.5) {
                    const step = uniformD / fs * 0.15;
                    let found = null;
                    for (let ring = 1; ring <= 6 && !found; ring++) {
                        for (let k = 0; k < 16; k++) {
                            const ang = (k / 16) * Math.PI * 2;
                            const q = { x: p0.x + Math.cos(ang) * step * ring, y: p0.y + Math.sin(ang) * step * ring };
                            if (2 * roomAt(q) >= uniformD * 0.95 && onFace(q, uniformD)) { found = q; break; }
                        }
                    }
                    if (found) { p = found; dia = uniformD; }
                }
                // Still clearly smaller (no room for a full bulb anywhere near): left out, unless the
                // character is thin all over (then every bulb is small and they all stay).
                if (ratio > 0.5 && dia < uniformD * 0.85) return;
                cands.push({ p, dia });
            });
            const shown = [];
            cands.slice().sort((m, n) => n.dia - m.dia).forEach((c) => {
                if (shown.some((q) => Math.hypot((q.p.x - c.p.x) * fs, (q.p.y - c.p.y) * fs) < uniformD * 1.7)) return;
                shown.push(c);
            });
            shown.forEach(({ p, dia }) => {
                const cx = p.x * fs + shift.x / 2;
                const cy = baseY + p.y * fs + shift.y / 2;
                const b = document.createElement('i');
                b.className = 'sign3d-configurator__bulb';
                b.style.width = dia + 'px';
                b.style.fontSize = dia + 'px'; // socket ring / glass sizes in em follow the bulb
                b.style.height = dia + 'px';
                b.style.left = (cx - dia / 2) + 'px';
                b.style.top = (cy - dia / 2) + 'px';
                span.appendChild(b);
                glows.push({ x: cx, y: cy, r: dia * 1.9 });
            });
            try { sign3dMarqueeFace(span, span.dataset.char, baseY, shift, rim, glows); } catch (err) { console.error('[Mozemo 3D] marquee face:', err); }
        });
    }

    // ---- Infinity Mirror letters: the LED tunnel (nested outlines) inside every letter ----
    function placeInfinityTunnels() {
        if (root.dataset.sign3dMode !== 'infinity' || !textFlex) return;
        const fs = parseFloat(textFlex.style.fontSize) || 0;
        const cs = getComputedStyle(textFlex);
        const fontCss = sign3dGlyphFontCss(cs);
        const sig = textFlex.textContent + '|' + fs + '|' + fontCss + '|' + textFlex.children.length + '|' + sign3dFontReady(fontCss);
        if (sig === tunnelSignature && textFlex.querySelector('.sign3d-configurator__tunnel')) return;
        tunnelSignature = sig;
        textFlex.querySelectorAll('.sign3d-configurator__letter').forEach((span) => {
            span.querySelectorAll('.sign3d-configurator__tunnel, .sign3d-configurator__tunnel-face, .sign3d-configurator__bulb-probe').forEach((n) => n.remove());
            const ch = span.dataset.char;
            if (!ch || ch === '\u00A0' || !fs) return;
            const m = sign3dInfinityMask(ch, fontCss, fs);
            if (!m) return;
            const probe = document.createElement('i');
            probe.className = 'sign3d-configurator__bulb-probe';
            span.appendChild(probe);
            const baseY = probe.getBoundingClientRect().top - span.getBoundingClientRect().top;
            const layer = (cls, url) => {
                const t = document.createElement('i');
                t.className = cls;
                t.style.left = (m.x * fs) + 'px';
                t.style.top = (baseY + m.y * fs) + 'px';
                t.style.width = (m.w * fs) + 'px';
                t.style.height = (m.h * fs) + 'px';
                t.style.webkitMaskImage = 'url("' + url + '")';
                t.style.maskImage = 'url("' + url + '")';
                span.appendChild(t);
            };
            // Decorative cut-outs filled in: the mirror face covers them, the LED rings go on top.
            if (m.face) layer('sign3d-configurator__tunnel-face', m.face);
            layer('sign3d-configurator__tunnel', m.url);
            span.classList.add('sign3d-has-tunnel');
        });
    }

    // ---- 3D LED Lightbox: shapes, front-facing / double-sided, mounting width limits, preview box ----
    const LBX_CLIP = {
        circle: 'ellipse(50% 50% at 50% 50%)', oval: 'ellipse(50% 50% at 50% 50%)', square: 'inset(0 round 3%)', rectangle: 'inset(0 round 3%)',
        star: 'polygon(50% 0%, 61.8% 35.1%, 98.1% 34.5%, 69.1% 56.5%, 79.4% 91.3%, 50% 70.5%, 20.6% 91.3%, 30.9% 56.5%, 1.9% 34.5%, 38.2% 35.1%)',
        hexagon: 'polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0% 50%)',
        octagon: 'polygon(29.3% 0%, 70.7% 0%, 100% 29.3%, 100% 70.7%, 70.7% 100%, 29.3% 100%, 0% 70.7%, 0% 29.3%)',
        other: 'inset(0 round 22%)'
    };
    const lbShapes = sign3dReadJson(root, '[data-sign3d-lb-shapes]')
        .map((o, i) => ({ o, i })).sort((a, b) => ((Number(a.o.s) || 999999) - (Number(b.o.s) || 999999)) || (a.i - b.i)).map((x) => x.o)
        .map((o) => {
            const k = String(o.k || '').trim().toLowerCase();
            const l = String(o.l || '').toLowerCase();
            o.key = LBX_CLIP[k] ? k : (Object.keys(LBX_CLIP).find((x) => l.indexOf(x) > -1) || (/round/.test(l) ? 'circle' : 'rectangle'));
            return o;
        });
    let lbShape = lbShapes[0] || null;
    let lbSides = 'front';
    // Wall Hanging bracket style. Card image / text can be replaced in Admin (Lightbox > Mounting &
    // Sides Images); the live-preview bracket is the client's transparent bracket render.
    // tipX / tipY: where the arm ends in the cutout image (share of its width / height) — the box
    // hangs there. aspect = cutout width / height.
    // arms: each arm's top / bottom at its end (share of the image height); capX: where the arm's
    // end face (round cap / square end) starts (share of the width). The box is placed so every arm
    // ends behind the sign — no visible end cap, gap or floating arm (client) — see lightboxArmOverlap.
    const LBX_BRACKETS = {
        round: { label: 'Single Circular Mount', desc: 'One round pole bracket — our main, most popular mount.', aspect: 389 / 365, tipX: 0.97, tipY: 0.577, capX: 0.874, arms: [[0.466, 0.707]] },
        rect: { label: 'Double Rectangular Mount', desc: 'Two square arms — extra support for larger lightboxes.', aspect: 410 / 366, tipX: 0.97, tipY: 0.576, capX: 0.94, arms: [[0.33, 0.47], [0.68, 0.83]] }
    };
    let lbBracket = 'round';
    const lbBracketGrid = root.querySelector('[data-lb-bracket-cards]');
    const lbBracketTitle = root.querySelector('[data-lb-bracket-title]');
    const lbDoublePrice = Number(root.dataset.lbDouble) || 0;
    const lbShapeGrid = root.querySelector('[data-lb-shape-cards]');
    const lbSidesGrid = root.querySelector('[data-lb-sides]');
    const lbSizeGrid = root.querySelector('[data-lb-size-cards]');
    // Size + price boxes from Admin (Lightbox > Sizes & Prices). Rows: label, single price, double
    // price (empty = this size is not offered double-sided). No rows = the width slider as before.
    const lbSizes = sign3dReadJson(root, '[data-sign3d-lb-sizes]')
        .map((o, i) => ({ l: String(o.l || '').trim(), w: parseFloat(o.l), s: Number(o.s) || 0, d: o.d === null || o.d === undefined || o.d === '' ? null : Number(o.d), sr: Number(o.sr) || 999999, i }))
        .filter((o) => o.w > 0)
        .sort((a, b) => (a.sr - b.sr) || (a.w - b.w) || (a.i - b.i));
    let lbSize = lbSizes[0] || null;
    function lightboxRow() { return root.dataset.sign3dMode === 'lightbox' ? lbSize : null; }
    // Box size in the preview for a size box, for every shape and mounting: the largest size in the
    // Admin list fills the free preview area, smaller sizes follow the Neon curve (sqrt of the width).
    const LBX_BRACKET = 0.32; // (kept for reference) old fixed bracket share of the box width
    // Wall Hanging bracket at its real size: the bracket (wall plate height) grows with the sign but
    // much slower than it — a 30 cm box gets a ~21 cm bracket, a 120 cm box a ~48 cm one — so a small
    // lightbox shows a relatively big, sturdy bracket and a large one a relatively small bracket,
    // exactly like the real product next to each size (client's reference photo).
    const lightboxBracketCm = (cm) => Math.max(18, Math.min(48, 12 + 0.3 * (Number(cm) || 60)));
    // How far the bracket reaches out to the left of the box, as a share of the box width.
    function lightboxBracketReach(cm) {
        const br = LBX_BRACKETS[lbBracket] || LBX_BRACKETS.round;
        return Math.min(0.9, (lightboxBracketCm(cm) / Math.max(1, Number(cm) || 60)) * br.aspect * br.tipX * 0.92);
    }
    const LBX_INNER = { circle: 0.66, oval: 0.56, square: 0.76, rectangle: 0.76, star: 0.36, hexagon: 0.6, octagon: 0.68, other: 0.72 };
    function lightboxBoxPx(row) {
        const area = previewFreeArea();
        const hanging = getBackingType() === 'bracket';
        const ratio = lightboxIsWide() ? LBX_WIDE_RATIO : 1;
        const reach = hanging ? lightboxBracketReach(row.w) : 0;
        const maxW = Math.max(120, area.w - 70) / (1 + reach);
        // Hanging: the side return shows below the box, so leave a little more room at the bottom.
        const maxH = area.h * (hanging ? 0.82 : 0.9);
        const fullW = Math.min(maxW, maxH * ratio);
        const largest = lbSizes.reduce((m, r) => Math.max(m, r.w), 0);
        const w = fullW * Math.max(0.4, Math.sqrt(row.w / largest));
        const key = lbShape ? lbShape.key : 'rectangle';
        return { w, h: w / ratio, inner: LBX_INNER[key] || 0.7, shift: hanging ? w * reach / 2 : 0 };
    }
    function lightboxRowPrice(row) { return lbSides === 'double' && row.d !== null ? row.d : row.s; }
    function lightboxRows() { return lbSides === 'double' ? lbSizes.filter((r) => r.d !== null) : lbSizes; }
    function lightboxNearestRow(cm, rows) {
        return rows.reduce((best, r) => (!best || Math.abs(r.w - cm) < Math.abs(best.w - cm) ? r : best), null);
    }
    // Rectangle and Oval are wider than tall, whatever the shape of the design; the rest are as tall as wide.
    const LBX_WIDE_RATIO = 1.5;
    function lightboxIsWide() { const k = lbShape ? lbShape.key : 'rectangle'; return k === 'rectangle' || k === 'oval'; }
    // Size box label in the chosen measurement unit (Admin label as-is in cm).
    function lightboxSizeLabel(r) { return currentUnit === 'cm' ? r.l : formatDim(r.w); }
    function lightboxApplySize() {
        if (!lbSize) return;
        // The inputs hold the size in the current unit (getWidthCm converts back to cm).
        const hCm = lightboxIsWide() ? Math.round(lbSize.w / LBX_WIDE_RATIO) : lbSize.w;
        if (widthInput) widthInput.value = roundNice(lbSize.w / unitFactor());
        if (letterHeightInput) letterHeightInput.value = roundNice(hCm / unitFactor());
        updatePreviewScale();
        calculateTotal();
    }
    function lightboxExtras() {
        if (root.dataset.sign3dMode !== 'lightbox') return [];
        const out = [];
        if (lbShape) out.push({ label: 'Shape: ' + lbShape.l, value: Number(lbShape.p) || 0, included: !(Number(lbShape.p) > 0) });
        const doublePrice = lbSize ? 0 : lbDoublePrice;
        out.push(lbSides === 'double'
            ? { label: 'Double-sided illumination', value: doublePrice, included: !(doublePrice > 0) }
            : { label: 'Front-facing illumination', value: 0, included: true });
        return out;
    }
    function renderLbCards() {
        if (lbShapeGrid) {
            lbShapeGrid.innerHTML = '';
            lbShapes.forEach((s) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'sign3d-configurator__pick-card sign3d-lbx-card' + (s === lbShape ? ' is-selected' : '');
                const ic = document.createElement('span');
                ic.className = 'sign3d-lbx-card__shape';
                ic.style.clipPath = LBX_CLIP[s.key];
                if (s.key === 'rectangle' || s.key === 'oval') ic.style.width = '64px';
                b.appendChild(ic);
                const lab = document.createElement('span');
                lab.className = 'sign3d-configurator__pick-card-label';
                lab.textContent = s.l;
                b.appendChild(lab);
                const pr = document.createElement('span');
                pr.className = 'sign3d-configurator__pick-card-price';
                pr.textContent = Number(s.p) > 0 ? sign3dMoney(root, Number(s.p), true) : 'Included';
                b.appendChild(pr);
                b.addEventListener('click', () => { lbShape = s; renderLbCards(); if (lbSize) { lightboxApplySize(); return; } updatePreviewScale(); calculateTotal(); });
                lbShapeGrid.appendChild(b);
            });
        }
        if (lbSidesGrid) {
            const hanging = getBackingType() === 'bracket';
            if (!hanging) lbSides = 'front';
            const doubleRows = lbSizes.filter((r) => r.d !== null);
            const noDouble = !!lbSize && !doubleRows.length;
            lbSidesGrid.innerHTML = '';
            const data = lbSidesGrid.dataset;
            [['front', 'Front-Facing', data.frontDesc || 'Your design lit on the front face.', data.frontImg],
                ['double', 'Double-Sided', hanging ? (noDouble ? 'Not available.' : (data.doubleDesc || 'Your design on both faces.')) : 'Available with Wall Hanging only.', data.doubleImg]].forEach(([key, label, desc, img]) => {
                const b = document.createElement('button');
                b.type = 'button';
                const off = key === 'double' && (!hanging || noDouble);
                b.className = 'sign3d-configurator__pick-card' + (lbSides === key ? ' is-selected' : '') + (off ? ' is-disabled' : '');
                b.disabled = off;
                b.innerHTML = '<span class="sign3d-configurator__pick-card-label"></span><span class="sign3d-configurator__pick-card-desc"></span><span class="sign3d-configurator__pick-card-price"></span>';
                if (img) {
                    const im = document.createElement('img');
                    im.className = 'sign3d-configurator__pick-card-img sign3d-lbx-side-img';
                    im.src = img;
                    im.alt = label;
                    im.loading = 'lazy';
                    b.insertBefore(im, b.firstChild);
                }
                const spans = b.querySelectorAll('span');
                spans[0].textContent = label;
                spans[1].textContent = desc;
                // With size boxes the double-sided price is in the box: show the difference at this size.
                let price = key === 'double' ? lbDoublePrice : 0;
                if (lbSize) price = key === 'double' && lbSize.d !== null ? Math.max(0, lbSize.d - lbSize.s) : 0;
                spans[2].textContent = lbSize && key === 'double' && lbSize.d === null
                    ? (doubleRows.length ? 'Up to ' + lightboxSizeLabel(doubleRows[doubleRows.length - 1]) : '')
                    : (price > 0 ? sign3dMoney(root, price, true) : 'Included');
                b.addEventListener('click', () => {
                    if (off) return;
                    lbSides = key;
                    if (lbSize && lbSize.d === null && key === 'double') lbSize = lightboxNearestRow(lbSize.w, doubleRows);
                    renderLbCards();
                    updateDimensionLines();
                    if (lbSize) lightboxApplySize(); else calculateTotal();
                });
                lbSidesGrid.appendChild(b);
            });
        }
        if (lbBracketGrid && lbSidesGrid) {
            // Bracket style: only with Wall Hanging. The selected style changes the live preview.
            const hanging = getBackingType() === 'bracket';
            lbBracketGrid.hidden = !hanging;
            if (lbBracketTitle) lbBracketTitle.hidden = !hanging;
            lbBracketGrid.innerHTML = '';
            const data = lbSidesGrid.dataset;
            Object.keys(LBX_BRACKETS).forEach((key) => {
                const def = LBX_BRACKETS[key];
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'sign3d-configurator__pick-card sign3d-lbx-bracket-card' + (lbBracket === key ? ' is-selected' : '');
                b.innerHTML = '<span class="sign3d-configurator__pick-card-label"></span><span class="sign3d-configurator__pick-card-desc"></span><span class="sign3d-configurator__pick-card-price">Included</span>';
                const img = key === 'round' ? data.brRoundImg : data.brRectImg;
                if (img) {
                    const im = document.createElement('img');
                    im.className = 'sign3d-configurator__pick-card-img';
                    im.src = img;
                    im.alt = def.label;
                    im.loading = 'lazy';
                    b.insertBefore(im, b.firstChild);
                }
                const spans = b.querySelectorAll('span');
                spans[0].textContent = def.label;
                spans[1].textContent = (key === 'round' ? data.brRoundDesc : data.brRectDesc) || def.desc;
                b.addEventListener('click', () => {
                    lbBracket = key;
                    renderLbCards();
                    updateDimensionLines();
                });
                lbBracketGrid.appendChild(b);
            });
        }
        if (lbSizeGrid && lbSize) {
            lbSizeGrid.innerHTML = '';
            lightboxRows().forEach((r) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'sign3d-configurator__pick-card sign3d-lbx-size-card' + (r === lbSize ? ' is-selected' : '');
                b.innerHTML = '<span class="sign3d-configurator__pick-card-label"></span><span class="sign3d-configurator__pick-card-price"></span>';
                b.children[0].textContent = lightboxSizeLabel(r);
                b.children[1].textContent = sign3dMoney(root, lightboxRowPrice(r));
                b.addEventListener('click', () => { lbSize = r; renderLbCards(); lightboxApplySize(); });
                lbSizeGrid.appendChild(b);
            });
        }
    }
    // Width limits follow the mounting (Wall Mount 40–500 cm, Wall Hanging 40–100 cm).
    function applyLightboxMounting() {
        if (root.dataset.sign3dMode !== 'lightbox' || !mountingSelect) return;
        // Size boxes: the listed sizes are the only sizes, for either mounting.
        if (lbSize) {
            renderLbCards();
            if (lbSides !== 'double' || lbSize.d !== null) lightboxApplySize();
            return;
        }
        const opt = mountingSelect.options[mountingSelect.selectedIndex];
        if (opt && Number(opt.dataset.wmin) > 0) sizeLimits.wmin = Number(opt.dataset.wmin);
        if (opt && Number(opt.dataset.wmax) > 0) sizeLimits.wmax = Number(opt.dataset.wmax);
        const tab = root.querySelector('[data-unit-tab].is-selected') || sliderTabs[0];
        if (sizeSlider && tab) applyUnitRange(tab);
        else if (sizeSlider) { sizeSlider.min = sizeLimits.wmin / sliderFactor(); sizeSlider.max = sizeLimits.wmax / sliderFactor(); }
        const lim = widthLimitsCm();
        const cm = getWidthCm();
        let fixed = cm;
        if (lim.min > 0 && fixed < lim.min) fixed = lim.min;
        if (lim.max > 0 && fixed > lim.max) fixed = lim.max;
        if (widthInput && Math.abs(fixed - cm) > 0.01) widthInput.value = roundNice(fixed / unitFactor());
        if (sizeSlider) syncSliderFromWidth();
        renderLbCards();
        updatePreviewScale();
        calculateTotal();
    }
    if (root.dataset.sign3dMode === 'lightbox' && mountingSelect) mountingSelect.addEventListener('change', applyLightboxMounting);

    // How much bigger the whole lightbox (box around the design + bracket) is than the design itself,
    // so the design is sized to keep the complete lightbox inside the preview.
    function lightboxScale() {
        if (root.dataset.sign3dMode !== 'lightbox') return 1;
        const key = lbShape ? lbShape.key : 'rectangle';
        const box = key === 'star' ? 2.4 : (['circle', 'square', 'hexagon', 'octagon', 'other'].indexOf(key) > -1 ? 1.45 : (key === 'oval' ? 1.5 : 1.3));
        // 1.35: the lightbox no longer fills most of the preview (client: "excessively large")
        return box * (getBackingType() === 'bracket' ? 1 + lightboxBracketReach(lbSize ? lbSize.w : getWidthCm()) : 1) * 1.35;
    }

    // ---- Realistic wall preview (client's storefront wall photo, moz-lb-wall.jpg, 1535 x 1024) ----
    // Points below are pixels of that photo. panelL / panelR: the front face of the wooden wall
    // panel; mountX / mountY: where a Wall Mount box is centred on it; bracketLeft / tipY: where the
    // Wall Hanging bracket plate is fixed on the panel and the height its arm reaches. Only used while
    // that built-in photo is the wallpaper; any other wallpaper (Admin) or Wallpaper Off keeps the
    // box centred in the preview as before.
    const LBX_WALL = { w: 1535, h: 1024, panelL: 432, panelR: 748, mountX: 590, mountY: 430, bracketLeft: 452, tipY: 430, bracketH: 252 };
    // Wall Hanging: box width in photo pixels for a size in cm (eased so large sizes stay on the wall;
    // the wallpaper stays still and only the sign changes size). Client: 30 cm a little smaller and
    // only a small step up per size, so 120 cm still fits the screen (~1.7x the 30 cm box).
    // Follows the Admin size list: the smallest size is always shown at the 30 cm size and the
    // largest at the old 120 cm size (~1.69x), whatever sizes are offered (e.g. 30-90 cm).
    function lbxWallPx(cm) {
        const minCm = lbSizes.length ? lbSizes.reduce((m, r) => Math.min(m, r.w), Infinity) : 30;
        const maxCm = lbSizes.length ? lbSizes.reduce((m, r) => Math.max(m, r.w), 0) : 120;
        const lo = Math.max(10, Number(minCm) || 30);
        const span = (Number(maxCm) || 120) / lo;
        const p = span > 1.2 ? Math.log(Math.pow(4, 0.38)) / Math.log(span) : 0.38;
        return 255 * Math.pow(Math.max(10, Number(cm) || lo) / lo, p);
    }
    // Wall Mount: true scale on the wooden panel — the largest size offered fills ~76% of the panel's
    // width, every other size in exact proportion (so every size sits fully on the wood).
    function lbxMountPxPerCm() {
        const largest = Math.max(60, lbSizes.reduce((m, r) => Math.max(m, r.w), 0), Number(getWidthCm()) || 0);
        return ((LBX_WALL.panelR - LBX_WALL.panelL) * 0.76) / largest;
    }
    // Wall Mount box width in photo pixels for a size in cm: the largest size fills ~86% of the
    // panel's width (client: a bit larger, never wider than the brown wall, side return included);
    // smaller sizes are eased so the default / small sizes still show clearly on the wall.
    function lbxMountPhotoW(cm) {
        const largest = Math.max(60, lbSizes.reduce((m, r) => Math.max(m, r.w), 0), Number(cm) || 0);
        return (LBX_WALL.panelR - LBX_WALL.panelL) * 0.86 * Math.pow(Math.max(10, Number(cm) || 60) / largest, 0.45);
    }
    // Wall Mount on the photo: seen like the wooden panel itself (camera a little to the left, at
    // about the sign's height): the box's left side return shows, a touch of its underside, and the
    // face turns very slightly away to the right like the shop front.
    const LBX_SIDE_PHOTO = { x: -0.97, y: 0.24 };
    // The box is a solid 3D object seen like the wall photo (camera a little left of and above it):
    // its metal side return shows on the left / top edge as one even band (LBX_SIDE = direction of
    // the depth on screen, length set per box in drawLightbox). The face is never rotated or
    // distorted, so the printed graphic fills it right to the edge.
    const LBX_SIDE_WALL = { x: -0.92, y: -0.38 };
    const LBX_SIDE_HANG = { x: 0.72, y: 0.69 };
    let LBX_SIDE = LBX_SIDE_WALL;
    const LBX_SIDE_SLICES = 24; // enough slices for a smooth side return on large boxes
    // Left edge of the shape (share of the box width) at a height (share of the box height), from
    // its clip shape. Outside the shape = 1 (nothing there to hold an arm).
    function lightboxShapeLeft(key, y) {
        if (y <= 0 || y >= 1) return 1;
        const clip = LBX_CLIP[key] || '';
        if (clip.indexOf('ellipse') === 0) { const d = y - 0.5; return 0.5 - Math.sqrt(Math.max(0, 0.25 - d * d)); }
        if (clip.indexOf('polygon') === 0) {
            const pts = clip.replace(/^polygon\(|\)$/g, '').split(',').map((p) => p.trim().split(/\s+/).map((v) => parseFloat(v) / 100));
            let best = 1;
            pts.forEach((a, i) => {
                const b = pts[(i + 1) % pts.length];
                if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) return;
                best = Math.min(best, a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]));
            });
            return best;
        }
        // inset(0 round r%): straight left side between the rounded corners.
        const r = (parseFloat((clip.match(/round\s+([\d.]+)%/) || [])[1]) || 0) / 100;
        const c = Math.max(r - y, y - (1 - r), 0);
        return r - Math.sqrt(Math.max(0, r * r - c * c));
    }
    // Box-left offset (px, relative to where the box's side band starts at the arm tip) so every
    // arm of the bracket — placed at bracketTop (px, relative to the box top) — ends hidden behind
    // the sign (its face or metal side band). Positive = the box moves left onto the arms.
    function lightboxArmOverlap(key, bracket, bracketTop, bw, bh, w, h, sl) {
        const capRel = bw * (bracket.capX - bracket.tipX) - Math.max(2, bw * 0.02);
        let need = -Infinity;
        bracket.arms.forEach((arm) => {
            for (let i = 0; i <= 4; i++) {
                const y = bracketTop + bh * (arm[0] + (arm[1] - arm[0]) * i / 4);
                // Leftmost point covered at this height: the face, or the side band stepping back
                // along LBX_SIDE (sampled along its depth).
                let cover = Infinity;
                for (let t = 0; t <= 1.001; t += 0.25) {
                    cover = Math.min(cover, lightboxShapeLeft(key, (y - LBX_SIDE.y * sl * t) / h) * w + LBX_SIDE.x * sl * t);
                }
                need = Math.max(need, cover - LBX_SIDE.x * sl - capRel);
            }
        });
        return Number.isFinite(need) ? need : 0;
    }
    // Best height for the bracket against the box: moves the bracket (by o px, within oMin..oMax)
    // to where its arms need the least overlap — e.g. a star takes the arms in its left point, like
    // the client's reference — but only when that clearly helps; circles / rectangles stay centred.
    function lightboxArmFit(key, bracket, baseTop, bw, bh, w, h, sl, oMin, oMax) {
        let best = { o: 0, need: lightboxArmOverlap(key, bracket, baseTop, bw, bh, w, h, sl) };
        let bestScore = best.need;
        const step = Math.max(1, h / 60);
        for (let o = Math.ceil(oMin / step) * step; o <= oMax; o += step) {
            const need = lightboxArmOverlap(key, bracket, baseTop + o, bw, bh, w, h, sl);
            const score = need + Math.abs(o) * 0.25;
            if (score < bestScore - 0.5) { bestScore = score; best = { o, need }; }
        }
        return best;
    }
    // Wall plate bolt holes in the bracket renders (px of the 389 x 365 / 410 x 366 images).
    const LBX_BOLTS = {
        round: { w: 389, h: 365, holes: [[40, 70.4], [104.5, 48.6], [39.8, 312.7], [106, 285]] },
        rect: { w: 410, h: 366, holes: [[39.9, 69.4], [104.6, 47.3], [39.8, 316], [105, 290.7]] }
    };

    // Maps photo pixels to preview-stage pixels (the wallpaper is painted "cover", centred, in the
    // preview area only — see .moz-split::before). Null when the built-in wall photo isn't shown.
    // focusX (photo px): the part of the wall the sign needs. On narrow previews (phones) the photo is
    // cropped a lot, so it is shifted (CSS var --lbx-wall-x on the ::before wallpaper) to keep that
    // part in view instead of always cropping around the photo's centre.
    // zoom (optional, Wall Mount): { fit(paintW, paintH) -> scale (screen px per photo px, never below "cover"), x, y }
    // and the photo point to put in the middle of the preview — the whole wallpaper zooms with the
    // sign (like the Car Bonnet configurator). Without zoom the photo stays as it is ("cover").
    function lightboxWallMap(stageRect, focusX, zoom) {
        if (!previewBox || wallpaperHidden || !root.dataset.lbWall || selectedBgUrl !== root.dataset.lbWall) {
            if (previewBox) {
                previewBox.style.removeProperty('--lbx-wall-x');
                previewBox.style.removeProperty('--lbx-wall-y');
                previewBox.style.removeProperty('--lbx-wall-size');
            }
            return null;
        }
        const box = previewBox.getBoundingClientRect();
        let paintW = box.width;
        try {
            const pw = parseFloat(getComputedStyle(previewBox, '::before').width);
            if (pw > 0 && pw <= box.width + 1) paintW = pw;
        } catch (err) { /* keep the full width */ }
        const paintH = box.height;
        if (!paintW || !paintH) return null;
        const cover = Math.max(paintW / LBX_WALL.w, paintH / LBX_WALL.h);
        const s = zoom ? Math.max(cover, zoom.fit(paintW, paintH)) : cover;
        const minShift = paintW - LBX_WALL.w * s;
        const shift = Math.round(Math.min(0, Math.max(minShift, paintW / 2 - (zoom ? zoom.x : (focusX || LBX_WALL.w / 2)) * s)));
        const minShiftY = paintH - LBX_WALL.h * s;
        const shiftY = zoom ? Math.round(Math.min(0, Math.max(minShiftY, paintH / 2 - zoom.y * s))) : Math.round(minShiftY / 2);
        previewBox.style.setProperty('--lbx-wall-x', shift + 'px');
        previewBox.style.setProperty('--lbx-wall-y', shiftY + 'px');
        previewBox.style.setProperty('--lbx-wall-size', (LBX_WALL.w * s).toFixed(1) + 'px ' + (LBX_WALL.h * s).toFixed(1) + 'px');
        const ox = box.left + shift - stageRect.left;
        const oy = box.top + shiftY - stageRect.top;
        return {
            s,
            cover,
            paintW,
            paintH,
            x: (px) => ox + px * s,
            y: (py) => oy + py * s,
            visL: box.left - stageRect.left,
            visR: box.left + paintW - stageRect.left,
            visT: box.top - stageRect.top,
            visB: box.bottom - stageRect.top
        };
    }

    let lbxEl = null;
    let lbxBody = null;
    function drawLightbox(contentRect, stageRect) {
        if (backingEl) backingEl.hidden = true;
        if (!previewStage) return;
        if (!lbxEl) {
            lbxEl = document.createElement('div');
            lbxEl.className = 'sign3d-lbx';
            let slices = '';
            for (let i = 0; i < LBX_SIDE_SLICES; i++) slices += '<span class="sign3d-lbx__side"></span>';
            lbxEl.innerHTML = '<span class="sign3d-lbx__bracket"><span class="sign3d-lbx__bracket-tint"></span><img class="sign3d-lbx__bracket-img" alt=""><span class="sign3d-lbx__bracket-sheen"></span>'
                + '<i class="sign3d-lbx__bolt"></i><i class="sign3d-lbx__bolt"></i><i class="sign3d-lbx__bolt"></i><i class="sign3d-lbx__bolt"></i></span>'
                + '<span class="sign3d-lbx__body"><span class="sign3d-lbx__rear"></span>' + slices + '<span class="sign3d-lbx__face"></span></span>'
                + '<span class="sign3d-lbx__tag"></span>';
            lbxBody = lbxEl.querySelector('.sign3d-lbx__body');
            previewStage.insertBefore(lbxEl, previewStage.firstChild);
        }
        if (!contentRect || !contentRect.width || !contentRect.height) { lbxEl.hidden = true; return; }
        lbxEl.hidden = false;
        const key = lbShape ? lbShape.key : 'rectangle';
        const hanging = getBackingType() === 'bracket';
        LBX_SIDE = hanging ? LBX_SIDE_HANG : LBX_SIDE_WALL;
        const bracket = LBX_BRACKETS[lbBracket] || LBX_BRACKETS.round;
        const ratio = lightboxIsWide() ? LBX_WIDE_RATIO : 1;
        // Part of the wall photo the sign needs: Wall Mount = its mount point; Wall Hanging = from the
        // bracket plate to the box's far edge.
        // Wall Hanging keeps the wallpaper completely still (fixed focus, no zoom) — only the sign
        // changes size. Wall Mount zooms the whole wallpaper with the sign (see below).
        const cmNow = lbSize ? lbSize.w : getWidthCm();
        let zoom = null;
        if (!hanging) {
            const boxMax = lbxMountPhotoW(cmNow);
            const minCm = lbSizes.length ? lbSizes.reduce((m, r) => Math.min(m, r.w), Infinity) : 30;
            const maxCm = lbSizes.length ? lbSizes.reduce((m, r) => Math.max(m, r.w), 0) : 120;
            const t = maxCm > minCm ? Math.max(0, Math.min(1, (cmNow - minCm) / (maxCm - minCm))) : 1;
            // On screen the sign grows slowly with its size while the wallpaper zooms out (scale worked
            // out from the visible wallpaper area in lightboxWallMap). Client: the smallest size shows
            // as large as 50 cm used to, rising gently to the largest.
            zoom = { fit: (pw, ph) => Math.min(1.6, (Math.min(pw, ph) * (0.34 + 0.16 * t)) / Math.max(1, boxMax)), x: LBX_WALL.mountX, y: LBX_WALL.mountY };
        }
        const wall = lightboxWallMap(stageRect, LBX_WALL.bracketLeft + 260, zoom);
        if (wall && !hanging) LBX_SIDE = LBX_SIDE_PHOTO;
        let photoSide = 0;
        // Depth of the metal side return on screen (thick, like a real lightbox) for a w x h box.
        const sideLen = (bw, bh) => (hanging
            ? Math.max(8, Math.min(40, Math.min(bw, bh) * 0.075))
            : Math.max(8, Math.min(30, Math.min(bw, bh) * 0.08)));
        let w, h, left, top, bracketBox = null;

        if (wall) {
            // Built-in wall photo: true-to-photo size and position.
            const cm = cmNow;
            w = (hanging ? lbxWallPx(cm) : lbxMountPhotoW(cm)) * wall.s;
            h = w / ratio;
            const m = 14;
            if (hanging) {
                // The bracket at its real size for this sign (same rule as everywhere), fixed on the panel.
                const bhPhoto = lightboxBracketCm(cm) * (lbxWallPx(cm) / Math.max(1, cm));
                const bh = bhPhoto * wall.s;
                const bw = bh * bracket.aspect;
                const bl = wall.x(LBX_WALL.bracketLeft);
                const bt = wall.y(LBX_WALL.tipY - bhPhoto * bracket.tipY);
                const tipX = bl + bw * bracket.tipX;
                const tipY = bt + bh * bracket.tipY;
                // Keep the whole box inside the visible wall (small screens show less of the photo).
                const k = Math.min(1, (wall.visR - m - tipX) / (w * 1.14), (2 * Math.min(tipY - wall.visT, wall.visB - tipY) - m * 2) / (h * 1.08));
                if (k > 0) { w *= k; h *= k; }
                // The box hangs on the end of the arm: its side band (the edge facing the wall)
                // starts right at the arm's tip, for every shape.
                const sl = sideLen(w, h);
                // The box may move up / down (staying on the visible wall) so the arms meet it well.
                const top0 = tipY - h / 2;
                const fit = lightboxArmFit(key, bracket, bt - top0, bw, bh, w, h, sl,
                    Math.max(-h * 0.3, top0 + h - (wall.visB - m)), Math.min(h * 0.3, top0 - (wall.visT + m)));
                top = top0 - fit.o;
                left = tipX - 2 - sl * LBX_SIDE.x - fit.need;
                bracketBox = { left: bl - left, top: bt - top, w: bw, h: bh };
            } else {
                // Wall Mount: centred on the wooden panel at true scale; the side return is the box's
                // real depth (~8-14 cm) seen at the photo's angle.
                const depthCm = Math.max(8, Math.min(14, 6 + 0.06 * cm));
                photoSide = Math.max(5, depthCm * 0.55 * (lbxMountPhotoW(cm) / Math.max(1, cm)) * wall.s);
                left = wall.x(LBX_WALL.mountX) - w / 2;
                top = wall.y(LBX_WALL.mountY) - h / 2;
            }
        } else {
            // Any other wallpaper / no wallpaper: centred on the design, as before.
            const pad = Math.max(contentRect.width, contentRect.height) * 0.13;
            w = contentRect.width + pad * 2;
            h = contentRect.height + pad * 2;
            if (['circle', 'square', 'hexagon', 'octagon', 'other'].indexOf(key) > -1) { w = h = Math.max(w, h) * (key === 'circle' ? 1.12 : 1.02); }
            if (key === 'star') { w = h = Math.max(w, h) * 1.75; }
            if (key === 'oval') { w *= 1.18; h *= 1.18; }
            // Rectangle / Oval: always wider than tall, even for a square design (it sits inside the box).
            if (lightboxIsWide()) { h = Math.max(h, w / LBX_WIDE_RATIO); w = h * LBX_WIDE_RATIO; }
            if (lbSize) { const box = lightboxBoxPx(lbSize); w = box.w; h = box.h; }
            const cx = (contentRect.left + contentRect.right) / 2 - stageRect.left;
            const cy = (contentRect.top + contentRect.bottom) / 2 - stageRect.top;
            left = cx - w / 2;
            top = cy - h / 2;
            if (hanging) {
                // Bracket to the left of the box, its arm ending at the box's side band (middle height).
                const cmNow = lbSize ? lbSize.w : getWidthCm();
                const bh = Math.min(h * 0.95, lightboxBracketCm(cmNow) * (w / Math.max(1, cmNow)));
                const bw = bh * bracket.aspect;
                const sl = sideLen(w, h);
                const bt0 = h / 2 - bh * bracket.tipY;
                const fit = lightboxArmFit(key, bracket, bt0, bw, bh, w, h, sl, -h * 0.3, h * 0.3);
                const edgeX = sl * LBX_SIDE.x + 2 + fit.need;
                bracketBox = { left: edgeX - bw * bracket.tipX, top: bt0 + fit.o, w: bw, h: bh };
            }
        }

        lbxEl.style.left = left + 'px';
        lbxEl.style.top = top + 'px';
        lbxEl.style.width = w + 'px';
        lbxEl.style.height = h + 'px';
        const sideF = activeFinish('side');
        const bracketF = activeFinish('backing');
        lbxEl.className = 'sign3d-lbx is-' + key + (lightboxIsWide() ? ' is-wide' : '') + (hanging ? ' is-hanging' : ' is-wall') + (wall && !hanging ? ' is-on-photo' : '') + (lbSides === 'double' ? ' is-double' : '')
            + (ledOn ? ' is-lit' : '') + (sideF ? ' side-' + sign3dFinishSurface(sideF) : '') + (bracketF ? ' bracket-' + sign3dFinishSurface(bracketF) : '');
        lbxEl.style.setProperty('--lbx-clip', LBX_CLIP[key]);
        lbxEl.style.setProperty('--lbx-side', selectedSideHex || '#1a1a1a');
        lbxEl.style.setProperty('--lbx-bracket', selectedBackHex || '#1a1a1a');

        // 3D box: the face at the front (never distorted), the metal side return as a solid band of
        // slices stepping back along LBX_SIDE, and — Double-Sided — the rear light as a thin lit line
        // at the back of the side return. The slices sit a hair inside the face outline (scale) so no
        // dark fringe shows around the face where there is no side band.
        const sl = photoSide || sideLen(w, h);
        lbxEl.style.setProperty('--lbx-depth', sl + 'px');
        lbxBody.querySelectorAll('.sign3d-lbx__side').forEach((slice, i) => {
            const t = (i + 1) / LBX_SIDE_SLICES;
            slice.style.transform = 'translate(' + (LBX_SIDE.x * sl * t).toFixed(2) + 'px, ' + (LBX_SIDE.y * sl * t).toFixed(2) + 'px) scale(0.985)';
        });
        const rearEl = lbxBody.querySelector('.sign3d-lbx__rear');
        const rearLen = sl + Math.max(2, sl * 0.12);
        rearEl.style.transform = 'translate(' + (LBX_SIDE.x * rearLen).toFixed(2) + 'px, ' + (LBX_SIDE.y * rearLen).toFixed(2) + 'px) scale(0.985)';

        // Bracket (Wall Hanging): the client's bracket render (black). Any other Pole / Bracket colour
        // is painted over its shape, keeping its shading; the finish (CSS bracket-*) adds the sheen.
        const bracketEl = lbxEl.querySelector('.sign3d-lbx__bracket');
        if (bracketBox && lbSidesGrid) {
            const cut = lbBracket === 'rect' ? lbSidesGrid.dataset.brRectCut : lbSidesGrid.dataset.brRoundCut;
            const img = bracketEl.querySelector('img');
            if (cut && img.getAttribute('src') !== cut) img.src = cut;
            bracketEl.hidden = !cut;
            bracketEl.style.left = bracketBox.left + 'px';
            bracketEl.style.top = bracketBox.top + 'px';
            bracketEl.style.width = bracketBox.w + 'px';
            bracketEl.style.height = bracketBox.h + 'px';
            bracketEl.style.setProperty('--lbx-bracket-img', 'url("' + cut + '")');
            // Near-black (e.g. Black #000000 / #1a1a1a) = the render as photographed; every other
            // colour, dark ones like Deep Blue included, is tinted.
            const c = sign3dParseHex(selectedBackHex || '#1a1a1a');
            bracketEl.classList.toggle('is-tinted', Math.max(c.r, c.g, c.b) > 48);
            // Wall bolts (supplied with every Lightbox) in the four plate holes.
            const bolts = LBX_BOLTS[lbBracket] || LBX_BOLTS.round;
            const boltPx = Math.max(6, bracketBox.h * 0.085);
            bracketEl.querySelectorAll('.sign3d-lbx__bolt').forEach((bolt, i) => {
                const hole = bolts.holes[i];
                bolt.style.left = (hole[0] / bolts.w * bracketBox.w) + 'px';
                bolt.style.top = (hole[1] / bolts.h * bracketBox.h) + 'px';
                bolt.style.width = boltPx + 'px';
                bolt.style.height = boltPx + 'px';
            });
        } else {
            bracketEl.hidden = true;
        }

        // The design (or the "Your Logo / Design" placeholder) is printed on the face, so it follows
        // the box's angle. The flat design layer underneath is hidden in Lightbox mode (CSS).
        const art = logoPreviewSrc ? String(logoPreviewSrc) : '';
        const placeholder = art.indexOf('data:') === 0;
        lbxEl.classList.toggle('has-art', !!art && !placeholder);
        lbxEl.classList.toggle('has-placeholder', placeholder);
        if (art) lbxEl.style.setProperty('--lbx-art', 'url("' + art.replace(/"/g, '\\"') + '")'); else lbxEl.style.removeProperty('--lbx-art');
        const tag = lbxEl.querySelector('.sign3d-lbx__tag');
        tag.textContent = lbSides === 'double' ? 'Double-Sided' : '';
        tag.hidden = !tag.textContent;
    }

    if (undoBtn) undoBtn.addEventListener('click', undo);
    if (redoBtn) redoBtn.addEventListener('click', redo);
    if (resetColourBtn) resetColourBtn.addEventListener('click', resetColourToDefault);
    if (resetScaleSizeBtn) resetScaleSizeBtn.addEventListener('click', resetScaleAndSizeToDefault);
    if (resetFontBtn) resetFontBtn.addEventListener('click', resetFontToDefault);

    function sign3dStep(name, fn) {
        try { fn(); } catch (err) { console.error('[Mozemo 3D] init step "' + name + '" failed:', err); }
    }
    sign3dStep('ensureLogoImgElement', () => ensureLogoImgElement());
    sign3dStep('setMode', () => setMode(root.dataset.startMode || 'text'));
    sign3dStep('updatePreviewText', () => updatePreviewText());
    sign3dStep('updatePreviewFont', () => updatePreviewFont());
    sign3dStep('updatePreviewColour', () => updatePreviewColour());
    sign3dStep('updatePreviewScale', () => updatePreviewScale());
    sign3dStep('updateLedState', () => updateLedState());
    sign3dStep('updateSymbolPositionClass', () => updateSymbolPositionClass());
    sign3dStep('updateIlluminationEffect', () => updateIlluminationEffect());
    sign3dStep('updateDepthVisual', () => updateDepthVisual());
    sign3dStep('applyWallpaperBackground', () => applyWallpaperBackground());
    sign3dStep('applyContentBgFor', () => applyContentBgFor(bgThumbs.length ? bgThumbs[0] : null));
    sign3dStep('updateContentStrip', () => updateContentStrip());
    sign3dStep('calculateTotal', () => calculateTotal());
    sign3dStep('pushHistory', () => pushHistory());
    sign3dStep('updateUndoRedoButtons', () => updateUndoRedoButtons());
    sign3dStep('setupDimensionObserver', () => setupDimensionObserver());
    sign3dStep('initSizeSlider', () => initSizeSlider());
    sign3dStep('initLetterHeightSlider', () => initLetterHeightSlider());
    sign3dStep('initLetterHeightInput', () => initLetterHeightInput());
    sign3dStep('initWidthInput', () => initWidthInput());
    sign3dStep('initLhBoxes', () => initLhBoxes());
    sign3dStep('renderFinishCards', () => renderFinishCards());
    sign3dStep('updateFinishClasses', () => updateFinishClasses());
    sign3dStep('syncIndoorOutdoorCards', () => syncIndoorOutdoorCards());
    sign3dStep('calculateTotal', () => calculateTotal());
    sign3dStep('buildPowerOptions', () => buildPowerOptions());
    sign3dStep('initCustomColourBoxes', () => initCustomColourBoxes());
    sign3dStep('initColourIntensity', () => initColourIntensity());
    sign3dStep('block', () => {
        if (root.dataset.sign3dMode === 'lightbox') {
            if (lbSize) {
                setUnit('cm');
                [root.querySelector('[data-size-slider-field]'), root.querySelector('[data-letter-height-field]')].forEach((f) => { if (f) f.hidden = true; });
                const sizeField = root.querySelector('[data-lb-size-field]');
                if (sizeField) sizeField.hidden = false;
                // Measurement units (CM / MM / INCH — Admin "Size Units") above the size boxes, as on
                // the other configurators. The tabs keep their own click handling (setUnit).
                const unitTabs = root.querySelector('[data-unit-tabs]');
                const sizeCards = root.querySelector('[data-lb-size-cards]');
                if (sizeField && unitTabs && sizeCards) sizeField.insertBefore(unitTabs, sizeCards);
            }
            applyLightboxMounting();
            if (!logoPreviewSrc) showLogoPreview(sign3dLightboxPlaceholder());
        }
    });
    sign3dStep('updateMountingInfo', () => updateMountingInfo());
    sign3dStep('updateMetalNote', () => updateMetalNote());
    sign3dStep('renumberSteps', () => renumberSteps());
    sign3dStep('updateDimensionLines', () => updateDimensionLines());
    // Final state pass: LED class, illumination effect and the colour / depth variables are always
    // applied, even if an earlier step failed.
    sign3dStep('final state', () => { updateLedState(); updateIlluminationEffect(); updateDepthVisual(); });
    // Web fonts load after the first paint: re-fit the letters and rebuild bulbs / tunnels with the
    // real font once it is ready.
    if (document.fonts) {
        let fontRefreshTimer = null;
        const refreshForFonts = () => {
            clearTimeout(fontRefreshTimer);
            fontRefreshTimer = setTimeout(() => sign3dStep('fonts loaded', () => { bulbSignature = ''; tunnelSignature = ''; updatePreviewScale(); updateDepthVisual(); }), 120);
        };
        if (document.fonts.ready) document.fonts.ready.then(refreshForFonts).catch(() => {});
        if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', refreshForFonts);
    }
}