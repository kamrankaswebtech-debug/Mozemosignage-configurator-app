// Mozemo Signage - ready-made design product page (block setting "Mode" = Ready-made design).
// Loaded on demand by neon-configurator.js / moz-configurator.js only for ready-made products.
// Builds a product layout around the options panel: image gallery (thumbnails, arrows, swipe,
// full-screen zoom) on the left; title, live price and description above the options on the
// right. When the theme already shows this product's images on the page (block placed inside
// the theme's product section), nothing is added and only the options panel is shown.
(function () {
    'use strict';
    if (window.MozReadyMade) return;

    const ICONS = {
        prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        zoom: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
        check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    };
    const COPY = {
        neon: {
            eyebrow: 'Ready-made LED neon design',
            features: ['Made to order in the size you choose', 'Keep the colours shown or choose your own', 'Artwork proof sent for your approval before production']
        },
        graphic: {
            eyebrow: 'Ready-made graphic sign',
            features: ['Made to order in the size you choose', 'Printed in full colour', 'Artwork proof sent for your approval before production']
        }
    };

    function el(tag, cls, text) {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        return node;
    }
    function button(cls, label, icon) {
        const b = el('button', cls);
        b.type = 'button';
        b.setAttribute('aria-label', label);
        b.innerHTML = icon;
        return b;
    }
    function abs(u) {
        u = String(u || '').trim();
        if (!u) return '';
        if (u.indexOf('//') === 0) return 'https:' + u;
        if (u.charAt(0) === '/') return window.location.origin + u;
        return u;
    }
    // Shopify CDN image at a given width (any width already in the URL is replaced).
    function sized(u, w) {
        u = abs(u).replace(/([?&])width=\d+(&|$)/, '$1').replace(/[?&]$/, '');
        return u ? u + (u.indexOf('?') > -1 ? '&' : '?') + 'width=' + w : '';
    }
    // File name without folder, size suffix, extension or query: identifies an image in any size.
    function fileKey(u) {
        const name = String(u || '').split('?')[0].split('/').pop() || '';
        return name.replace(/\.[a-z0-9]+$/i, '').replace(/_\d*x\d*$/i, '');
    }
    // True when the theme itself shows this product's image (its own gallery) outside the block.
    function themeShowsImage(root, key) {
        if (!key || key.length < 6) return false;
        return Array.from(document.images).some((im) => {
            if (root.contains(im) || im.closest('.mzrm, cart-drawer, cart-items-component, [id*="cart" i], [class*="cart-drawer"], [class*="recommend"], [class*="recently"]')) return false;
            const refs = [im.currentSrc, im.src, im.getAttribute('srcset'), im.getAttribute('data-src'), im.getAttribute('data-srcset')].join(' ');
            if (refs.indexOf(key) === -1) return false;
            const r = im.getBoundingClientRect();
            return r.width >= 150 || (im.width || 0) >= 150;
        });
    }
    // Merchant product description without scripts / embeds / inline handlers.
    function cleanHtml(html) {
        const tpl = document.createElement('template');
        tpl.innerHTML = String(html || '');
        tpl.content.querySelectorAll('script, style, iframe, object, embed, form, link, meta').forEach((n) => n.remove());
        tpl.content.querySelectorAll('*').forEach((n) => {
            Array.from(n.attributes).forEach((a) => {
                if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name);
            });
        });
        return tpl.content;
    }
    function stickyHeaderHeight() {
        let bottom = 0;
        document.querySelectorAll('header, header-component, .header-wrapper, .shopify-section-group-header-group').forEach((h) => {
            const cs = window.getComputedStyle(h);
            if ((cs.position !== 'sticky' && cs.position !== 'fixed') || cs.display === 'none') return;
            const height = h.getBoundingClientRect().height;
            if (height > 0 && height < window.innerHeight / 2) bottom = Math.max(bottom, (parseFloat(cs.top) || 0) + height);
        });
        return Math.round(bottom);
    }

    // Full-screen image viewer (one per page).
    let lightbox = null;
    function openLightbox(images, start) {
        if (!lightbox) {
            const box = el('div', 'mzrm-lightbox');
            box.setAttribute('role', 'dialog');
            box.setAttribute('aria-modal', 'true');
            box.setAttribute('aria-label', 'Product images');
            const img = el('img', 'mzrm-lightbox__img');
            const close = button('mzrm-lightbox__close', 'Close', ICONS.close);
            const prev = button('mzrm-lightbox__nav is-prev', 'Previous image', ICONS.prev);
            const next = button('mzrm-lightbox__nav is-next', 'Next image', ICONS.next);
            const count = el('p', 'mzrm-lightbox__count');
            box.append(img, close, prev, next, count);
            document.body.appendChild(box);
            lightbox = { box, img, close, prev, next, count, images: [], i: 0 };
            const show = (i) => {
                const L = lightbox;
                L.i = (i + L.images.length) % L.images.length;
                L.img.src = sized(L.images[L.i].src, 2000);
                L.img.alt = L.images[L.i].alt || '';
                L.count.textContent = (L.i + 1) + ' / ' + L.images.length;
            };
            const hide = () => {
                box.classList.remove('is-open');
                document.documentElement.classList.remove('mzrm-lock');
                if (lightbox.opener) lightbox.opener.focus();
            };
            lightbox.show = show;
            close.addEventListener('click', hide);
            prev.addEventListener('click', () => show(lightbox.i - 1));
            next.addEventListener('click', () => show(lightbox.i + 1));
            box.addEventListener('click', (e) => { if (e.target === box) hide(); });
            document.addEventListener('keydown', (e) => {
                if (!box.classList.contains('is-open')) return;
                if (e.key === 'Escape') hide();
                if (e.key === 'ArrowLeft') show(lightbox.i - 1);
                if (e.key === 'ArrowRight') show(lightbox.i + 1);
            });
        }
        lightbox.opener = document.activeElement;
        lightbox.images = images;
        const many = images.length > 1;
        lightbox.prev.hidden = !many;
        lightbox.next.hidden = !many;
        lightbox.count.hidden = !many;
        lightbox.show(start);
        lightbox.box.classList.add('is-open');
        document.documentElement.classList.add('mzrm-lock');
        lightbox.close.focus();
    }

    function mount(root, o) {
        if (!root || root.__mzrm || !root.parentNode) return;
        root.__mzrm = true;
        if (themeShowsImage(root, fileKey(o.img))) {
            root.classList.add('is-rm-compact');
            return;
        }
        const copy = COPY[o.kind] || COPY.neon;
        const pageHasH1 = !!document.querySelector('h1');
        let images = o.img ? [{ src: o.img, alt: o.title || '' }] : [];
        let current = 0;

        const wrap = el('div', 'mzrm mzrm--' + (o.kind || 'neon'));
        const media = el('div', 'mzrm__media');
        const info = el('div', 'mzrm__info');
        wrap.append(media, info);

        // ---- Gallery ----
        const stage = el('div', 'mzrm__stage');
        stage.tabIndex = 0;
        stage.setAttribute('aria-label', 'Product image gallery');
        const mainImg = el('img', 'mzrm__img');
        mainImg.decoding = 'async';
        mainImg.setAttribute('fetchpriority', 'high');
        const badge = el('span', 'mzrm__badge', 'Ready-made design');
        const zoom = button('mzrm__zoom', 'View full size', ICONS.zoom);
        const prev = button('mzrm__nav is-prev', 'Previous image', ICONS.prev);
        const next = button('mzrm__nav is-next', 'Next image', ICONS.next);
        stage.append(mainImg, badge, zoom, prev, next);
        const thumbs = el('div', 'mzrm__thumbs');
        const features = el('ul', 'mzrm__features');
        copy.features.forEach((f) => {
            const li = el('li');
            const ic = el('span', 'mzrm__check');
            ic.innerHTML = ICONS.check;
            li.append(ic, el('span', '', f));
            features.appendChild(li);
        });
        media.append(stage, thumbs, features);

        function show(i) {
            if (!images.length) return;
            current = (i + images.length) % images.length;
            const im = images[current];
            mainImg.src = sized(im.src, 1200);
            mainImg.srcset = [600, 900, 1200, 1600].map((w) => sized(im.src, w) + ' ' + w + 'w').join(', ');
            mainImg.sizes = '(min-width: 990px) 50vw, 100vw';
            mainImg.alt = im.alt || o.title || '';
            Array.from(thumbs.children).forEach((t, n) => {
                t.classList.toggle('is-active', n === current);
                t.setAttribute('aria-current', n === current ? 'true' : 'false');
            });
        }
        function renderThumbs() {
            thumbs.innerHTML = '';
            const many = images.length > 1;
            thumbs.hidden = !many;
            prev.hidden = !many;
            next.hidden = !many;
            if (!many) return;
            images.forEach((im, n) => {
                const t = el('button', 'mzrm__thumb');
                t.type = 'button';
                t.setAttribute('aria-label', 'Show image ' + (n + 1));
                const ti = el('img');
                ti.src = sized(im.src, 200);
                ti.alt = '';
                ti.loading = 'lazy';
                t.appendChild(ti);
                t.addEventListener('click', () => show(n));
                thumbs.appendChild(t);
            });
        }
        // Gallery shape follows the first image (between 4:5 portrait and 4:3 landscape), so the
        // design fills the frame without wide empty bars; later images keep the same frame.
        mainImg.addEventListener('load', function setShape() {
            if (!mainImg.naturalWidth || stage.style.aspectRatio) return;
            const r = Math.min(4 / 3, Math.max(4 / 5, mainImg.naturalWidth / mainImg.naturalHeight));
            stage.style.aspectRatio = String(Math.round(r * 1000) / 1000);
        });
        prev.addEventListener('click', () => show(current - 1));
        next.addEventListener('click', () => show(current + 1));
        zoom.addEventListener('click', () => openLightbox(images, current));
        mainImg.addEventListener('click', () => openLightbox(images, current));
        stage.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') show(current - 1);
            if (e.key === 'ArrowRight') show(current + 1);
        });
        let touchX = null;
        stage.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
        stage.addEventListener('touchend', (e) => {
            if (touchX === null || images.length < 2) return;
            const dx = e.changedTouches[0].clientX - touchX;
            touchX = null;
            if (Math.abs(dx) > 40) show(current + (dx < 0 ? 1 : -1));
        });

        // ---- Product details ----
        const head = el('div', 'mzrm__head');
        head.appendChild(el('p', 'mzrm__eyebrow', copy.eyebrow));
        const title = el(pageHasH1 ? 'h2' : 'h1', 'mzrm__title', o.title || '');
        head.appendChild(title);
        const price = el('div', 'mzrm__price');
        const priceValue = el('span', 'mzrm__price-value');
        price.append(priceValue, el('span', 'mzrm__price-note', 'Total for the options selected below'));
        head.appendChild(price);
        const desc = el('div', 'mzrm__desc');
        desc.hidden = true;
        const descBody = el('div', 'mzrm__desc-body');
        const more = el('button', 'mzrm__more', 'Read more');
        more.type = 'button';
        more.hidden = true;
        more.addEventListener('click', () => {
            const open = desc.classList.toggle('is-open');
            more.textContent = open ? 'Show less' : 'Read more';
        });
        desc.append(descBody, more);
        head.appendChild(desc);
        info.appendChild(head);

        // Live price: same text as the panel's total (already in the customer's currency).
        const totalEl = root.querySelector(o.total);
        const syncPrice = () => { priceValue.textContent = totalEl ? totalEl.textContent.trim() : ''; price.hidden = !priceValue.textContent; };
        if (totalEl && typeof MutationObserver !== 'undefined') new MutationObserver(syncPrice).observe(totalEl, { childList: true, characterData: true, subtree: true });

        root.parentNode.insertBefore(wrap, root);
        info.appendChild(root);
        root.classList.add('is-rm-layout');
        renderThumbs();
        show(0);
        syncPrice();

        const setTop = () => wrap.style.setProperty('--mzrm-top', (stickyHeaderHeight() + 20) + 'px');
        setTop();
        window.addEventListener('resize', setTop);

        // All product images + description from the product JSON (no extra Liquid needed).
        if (o.url) {
            fetch(o.url.replace(/[?#].*$/, '') + '.js', { headers: { Accept: 'application/json' } })
                .then((r) => (r.ok ? r.json() : null))
                .then((p) => {
                    if (!p) return;
                    const list = (p.media || [])
                        .filter((m) => m.media_type === 'image' && (m.src || (m.preview_image && m.preview_image.src)))
                        .map((m) => ({ src: m.src || m.preview_image.src, alt: m.alt || p.title || '' }));
                    const fallback = (p.images || []).map((src) => ({ src, alt: p.title || '' }));
                    const all = list.length ? list : fallback;
                    if (all.length) {
                        images = all;
                        renderThumbs();
                        show(0);
                    }
                    if (!o.title && p.title) title.textContent = p.title;
                    if (p.description && String(p.description).replace(/<[^>]*>/g, '').trim()) {
                        descBody.appendChild(cleanHtml(p.description));
                        desc.hidden = false;
                        requestAnimationFrame(() => { more.hidden = descBody.scrollHeight <= descBody.clientHeight + 4; });
                    }
                })
                .catch(() => { /* gallery keeps the featured image */ });
        }
    }

    window.MozReadyMade = { mount };
    (window.__mozRmQueue || []).splice(0).forEach((cb) => { try { cb(window.MozReadyMade); } catch (err) { console.error('Mozemo ready-made layout error', err); } });
})();
