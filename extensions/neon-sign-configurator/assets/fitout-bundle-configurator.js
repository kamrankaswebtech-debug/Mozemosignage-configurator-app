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
        laundry: { label: "Laundromat / dry cleaning", svg: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 7.5h16"/><circle cx="12" cy="14" r="4.5"/><path d="M9.6 14.6c.8-.7 1.6.7 2.4 0s1.6-.7 2.4 0"/><path d="M7 5.3h.01M9.5 5.3h.01"/>' },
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
        rank1: { label: "Rank 1 (one chevron)", svg: '<path d="m5 15 7-6 7 6"/>' },
        rank2: { label: "Rank 2 (two chevrons)", svg: '<path d="m5 11 7-6 7 6M5 17l7-6 7 6"/>' },
        rank3: { label: "Rank 3 (three chevrons)", svg: '<path d="m5 8 7-5 7 5M5 13.5l7-5 7 5M5 19l7-5 7 5"/>' },
        rank4: { label: "Rank 4 (arrow + chevrons)", svg: '<path d="M12 2.5 15.5 6h-7z"/><path d="m5 11 7-5 7 5M5 15.5l7-5 7 5M5 20l7-5 7 5"/>' },
        rank5: { label: "Rank 5 (crystal + chevrons)", svg: '<path d="M12 1.5 16 5.5 12 8 8 5.5z"/><path d="m5 12 7-4.5 7 4.5M5 16.5l7-4.5 7 4.5M5 21l7-4.5 7 4.5"/>' },
};
    var EMOJI_TO_ICON = {
        "☕": "coffee", "🍔": "restaurant", "🍸": "bar", "🏋️": "gym", "🏋": "gym", "🛍️": "retail", "🛍": "retail", "✂️": "salon", "✂": "salon",
        "🏨": "hotel", "💼": "office", "🎨": "creative", "🎧": "music", "🚗": "car", "🧽": "carwash", "🧺": "laundry", "🦷": "medical", "🎮": "gaming",
        "💍": "rings", "🏠": "house", "🎓": "school", "💐": "flower", "🏆": "trophy", "🏢": "building", "✨": "sparkle", "🏪": "store",
}
    var ICON_RULES = [
        [/laundr|dry ?clean|wash ?(and|&) ?fold/, "laundry"], [/car ?wash|detailing/, "carwash"], [/auto|cars?|dealer|mechanic|vehicle/, "car"], [/caf|coffee|bakery|bakeries/, "coffee"],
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
        external: '<path d="M14 4h6v6"/><path d="M20 4 10.5 13.5"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
        checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
        mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
        gem: '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M9 4l3 16 3-16"/>',
        star: FITOUT_ICONS.star.svg,
        bulb: FITOUT_ICONS.bulb.svg,
        chain: '<path d="M10 13a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 11a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
    };
    // Built-in neon symbols for the live preview. Same set as app/utils/fitout-symbols.ts — keep in sync.
    var SYMBOL_OWN = {
        bean: ['Coffee bean', '<path d="M15.9 4.4c2.9 1.7 3.4 6.4 1 10.5s-6.8 6-9.8 4.3-3.4-6.4-1-10.5 6.8-6 9.8-4.3z"/><path d="M15.9 4.4c-1.5 2.6.3 5.3-1.6 8.5s-5.2 3.4-7.2 6.8"/>'],
        cupcake: ['Cupcake', '<path d="M6 12h12l-1.6 8H7.6z"/><path d="M6 12a3 3 0 0 1 1.5-5.6 4.5 4.5 0 0 1 9 0A3 3 0 0 1 18 12"/><path d="M10 12l.5 8M14 12l-.5 8"/>'],
        cake: ['Cake', '<path d="M4 21h16M5 21v-7h14v7"/><path d="M5 17c1.5 1 2.5 1 3.5 0s2.5-1 3.5 0 2.5 1 3.5 0 2.5-1 3.5 0"/><path d="M8 14v-3M12 14v-3M16 14v-3"/><path d="M8 8.5c-.6-.7 0-1.5 0-2.5M12 8.5c-.6-.7 0-1.5 0-2.5M16 8.5c-.6-.7 0-1.5 0-2.5"/>'],
        donut: ['Donut', '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M7 8.5l1 .6M15.5 6.8l-.4 1M17 13.5l-1 .3M9 16.5l.6-.8"/>'],
        icecream: ['Ice cream', '<path d="M8 11l4 10 4-10"/><path d="M7.5 11a4.5 4.5 0 1 1 9 0z"/>'],
        pizza: ['Pizza slice', '<path d="M12 21 3.5 5.5a15 15 0 0 1 17 0z"/><path d="M5 8.2a12 12 0 0 1 14 0"/><circle cx="10" cy="11" r="1"/><circle cx="14" cy="13.5" r="1"/><circle cx="12" cy="17" r=".8"/>'],
        burger: ['Burger', '<path d="M4 10c0-3.3 3.6-6 8-6s8 2.7 8 6z"/><path d="M3 13.5c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0"/><path d="M4 17h16v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>'],
        beer: ['Beer mug', '<path d="M6 8h10v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M16 11h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2"/><path d="M6 8a2.5 2.5 0 0 1 1.5-4.5 3 3 0 0 1 5.3-.5A2.5 2.5 0 0 1 16 5.5V8"/><path d="M9.5 12v5M12.5 12v5"/>'],
        wine: ['Wine glass', '<path d="M8 3h8v5a4 4 0 0 1-8 0z"/><path d="M12 12v9M8.5 21h7"/><path d="M8 6.5h8"/>'],
        flag: ['Chequered flag', '<path d="M5 21V3"/><path d="M5 4h14v10H5"/><path d="M9.7 4v10M14.3 4v10M5 9h14"/><path d="M5 4h4.7v5H5zM14.3 4H19v5h-4.7zM9.7 9h4.6v5H9.7z"/>'],
        wheel: ['Wheel', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5"/><path d="M12 6.5v4M12 13.5v4M6.5 12h4M13.5 12h4"/>'],
        speedo: ['Speedometer', '<path d="M4.2 17a9 9 0 1 1 15.6 0"/><path d="m12 14 4-5"/><circle cx="12" cy="14" r="1.5"/><path d="M6 12h1M12 6v1M18 12h-1M7.8 7.8l.7.7"/>'],
        kettlebell: ['Kettlebell', '<path d="M8.5 9.5V7a3.5 3.5 0 0 1 7 0v2.5"/><circle cx="12" cy="14.5" r="6.5"/>'],
        pulse: ['Heartbeat', '<path d="M3 12h4l2-5 4 10 2-5h6"/>'],
        comb: ['Comb', '<path d="M4 9h16v3H4z"/><path d="M6 12v6M9 12v6M12 12v6M15 12v6M18 12v6"/>'],
        mustache: ['Moustache', '<path d="M12 12c-1.5-2-4-3-6-1.5-1 .8-1.5 2-2.5 2 1 2 4 3 6 1.5 1-.8 2-1.3 2.5-2zM12 12c1.5-2 4-3 6-1.5 1 .8 1.5 2 2.5 2-1 2-4 3-6 1.5-1-.8-2-1.3-2.5-2z"/>'],
        lips: ['Lips', '<path d="M3 12c2-3 4.5-4.5 6.5-3.2.9.6 1.7.6 2.5.1.8.5 1.6.5 2.5-.1C16.5 7.5 19 9 21 12c-2.5 3.5-5.5 5-9 5s-6.5-1.5-9-5z"/><path d="M3 12h18"/>'],
        hanger: ['Clothes hanger', '<path d="M12 7.5a2 2 0 1 1 2-2c0 1.2-2 1.5-2 3L3 15a1.2 1.2 0 0 0 .7 2h16.6a1.2 1.2 0 0 0 .7-2l-9-6.5"/>'],
        headphones: ['Headphones', '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>'],
        mic: ['Microphone', '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'],
        key: ['Key', '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l2 2M18.5 4.5l2 2"/>'],
        tooth: ['Tooth', '<path d="M7 3.5c-2.5 0-4 2-4 4.5 0 3 1.5 4.5 2 7.5.4 2.6 1 5 2.5 5s1.7-3 2.5-5c.4-1 1.6-1 2 0 .8 2 1 5 2.5 5s2.1-2.4 2.5-5c.5-3 2-4.5 2-7.5 0-2.5-1.5-4.5-4-4.5-2 0-3 1-5 1s-3-1-5-1z"/>'],
        paw: ['Paw print', '<circle cx="7" cy="9" r="1.8"/><circle cx="11" cy="6" r="1.8"/><circle cx="15.5" cy="6.5" r="1.8"/><circle cx="18.5" cy="10.5" r="1.8"/><path d="M8 17.5c0-2.5 2-5 4.5-5s4.5 2.5 4.5 4.5c0 2-1.5 3-3 2.5-1-.3-2-.3-3 0-1.5.5-3 0-3-2z"/>'],
        smile: ['Smiley', '<circle cx="12" cy="12" r="9"/><path d="M8 14.5a5 5 0 0 0 8 0"/><path d="M9 9.5v.5M15 9.5v.5"/>'],
        sun: ['Sun', '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'],
        moon: ['Moon', '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'],
        arrow: ['Arrow', '<path d="M3 12h16M14 6l6 6-6 6"/>'],
        book: ['Book', '<path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5z"/><path d="M12 6v13.5"/>'],
        bubbles: ['Soap bubbles', '<circle cx="9" cy="14.5" r="5.5"/><circle cx="17" cy="7.5" r="3.2"/><circle cx="18" cy="17" r="2.2"/><path d="M6.2 12.8a3 3 0 0 1 2.6-2"/>'],
        shirt: ['T-shirt', '<path d="M9 3.5 4 6l1.8 4.2L8 9.4V20.5h8V9.4l2.2.8L20 6l-5-2.5a3 3 0 0 1-6 0z"/>'],
        sock: ['Sock', '<path d="M9 3h6.5v9.5l3 3a3.1 3.1 0 0 1-4.4 4.4l-5-5A2.4 2.4 0 0 1 8.4 13.2V3.6z"/><path d="M8.6 6.5h6.9"/>'],
        ball: ['Ball', '<circle cx="12" cy="12" r="9"/><path d="m12 7.5 4 2.9-1.5 4.7h-5L8 10.4z"/><path d="M12 3v4.5M16 10.4l4.5-1.5M14.5 15.1l2.8 3.8M9.5 15.1l-2.8 3.8M8 10.4 3.5 8.9"/>']
    };
    var SYMBOL_FROM_ICONS = {
        coffee: 'Coffee cup', restaurant: 'Knife & fork', bar: 'Cocktail', gym: 'Dumbbell', retail: 'Shopping bag',
        salon: 'Scissors', hotel: 'Bed', creative: 'Paint palette', music: 'Music note', car: 'Car', carwash: 'Water drop', laundry: 'Washing machine',
        medical: 'Medical cross', wellness: 'Leaf', gaming: 'Game controller', rings: 'Rings', celebration: 'Party popper',
        house: 'House', school: 'Graduation cap', flower: 'Flower', trophy: 'Trophy', camera: 'Camera', bulb: 'Light bulb',
        heart: 'Heart', star: 'Star', sparkle: 'Sparkle', tag: 'Price tag', crown: 'Crown', bolt: 'Lightning bolt',
        diamond: 'Diamond', tools: 'Wrench', laptop: 'Laptop', pen: 'Pencil'
    };
    var NEON_SYMBOLS = {};
    Object.keys(SYMBOL_FROM_ICONS).forEach(function (k) { if (FITOUT_ICONS[k]) NEON_SYMBOLS[k] = { label: SYMBOL_FROM_ICONS[k], svg: FITOUT_ICONS[k].svg }; });
    Object.keys(SYMBOL_OWN).forEach(function (k) { NEON_SYMBOLS[k] = { label: SYMBOL_OWN[k][0], svg: SYMBOL_OWN[k][1] }; });
    var SYMBOLS_BY_ICON = {
        coffee: ['coffee', 'bean', 'cupcake', 'cake', 'donut', 'heart'],
        restaurant: ['restaurant', 'burger', 'pizza', 'wine', 'heart', 'star'],
        bar: ['bar', 'beer', 'wine', 'music', 'star', 'moon'],
        gym: ['gym', 'kettlebell', 'bolt', 'pulse', 'trophy', 'star'],
        retail: ['retail', 'hanger', 'tag', 'heart', 'sparkle', 'star'],
        store: ['star', 'heart', 'sparkle', 'arrow', 'bolt', 'smile'],
        salon: ['salon', 'comb', 'lips', 'mustache', 'heart', 'sparkle'],
        hotel: ['hotel', 'key', 'moon', 'star', 'crown', 'wine'],
        office: ['bulb', 'laptop', 'bolt', 'star', 'arrow', 'sparkle'],
        creative: ['creative', 'pen', 'heart', 'star', 'sparkle', 'crown'],
        music: ['music', 'headphones', 'mic', 'star', 'bolt', 'moon'],
        car: ['car', 'flag', 'wheel', 'tools', 'speedo', 'bolt'],
        carwash: ['carwash', 'car', 'sparkle', 'wheel', 'flag', 'star'],
        laundry: ['laundry', 'bubbles', 'shirt', 'sock', 'hanger', 'sparkle'],
        medical: ['medical', 'tooth', 'heart', 'pulse', 'smile', 'wellness'],
        wellness: ['wellness', 'heart', 'moon', 'sun', 'sparkle', 'smile'],
        gaming: ['gaming', 'bolt', 'headphones', 'star', 'crown', 'trophy'],
        rings: ['rings', 'heart', 'sparkle', 'wine', 'celebration', 'diamond'],
        celebration: ['celebration', 'star', 'heart', 'wine', 'music', 'sparkle'],
        house: ['house', 'key', 'heart', 'star', 'sun', 'sparkle'],
        school: ['school', 'book', 'bulb', 'pen', 'star', 'trophy'],
        flower: ['flower', 'heart', 'wellness', 'sparkle', 'sun', 'star'],
        trophy: ['trophy', 'ball', 'star', 'flag', 'bolt', 'crown'],
        building: ['star', 'arrow', 'key', 'sparkle', 'crown', 'bolt']
    };
    var DEFAULT_SYMBOLS = ['star', 'heart', 'sparkle', 'bolt', 'crown', 'arrow'];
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
    function productUrl(handle) { return routesRoot() + 'products/' + encodeURIComponent(handle); }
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
    // Backboard shape_type (Neon Signs Admin) -> preview style.
    function boardShape(v) {
        var t = String(v || '').toLowerCase();
        if (/naked|none/.test(t)) return 'naked';
        if (/stand/.test(t)) return 'stand';
        if (/open/.test(t)) return 'openbox';
        if (/letter/.test(t)) return 'letter';
        if (/cut|contour|around/.test(t)) return 'around';
        return 'rect';
    }
    function boardFill(c) {
        if (!c || c.clear) return 'rgba(255,255,255,.16)';
        var h = String(c.h || '').trim();
        if (/^(#|rgb|hsl)/i.test(h)) return h;
        return '#e8e8e8';
    }
    // A neon symbol: built-in line art (stroke) or a Quick Symbol image used as a mask (same as the Neon configurator).
    function symbolHtml(sym) {
        if (!sym) return '';
        if (sym.svg) return '<span class="mzfb-sym" aria-hidden="true">' + svgIcon(sym.svg, 24, 1.9) + '</span>';
        var u = 'url(' + JSON.stringify(sym.u) + ')';
        return '<span class="mzfb-sym mzfb-sym--mask" aria-hidden="true" style="' + esc('-webkit-mask-image:' + u + ';mask-image:' + u) + '"></span>';
    }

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
    // Shopify updates its exchange rates a few times a day, so a page left open can show prices at an
    // older rate than the cart uses. Re-reads the rate from this product's CURRENT Shopify prices (its
    // "Config-<price>" variants) so the bundle's prices and cart properties match the cart exactly.
    // variantId: also wait until that (new) variant shows its price. Returns true when prices changed.
    async function refreshCurrency(variantId, expectedPrice) {
        var mc = window.MozCurrency;
        if (!mc || !mc.refresh || !mc.info || !mc.info().convert) return false;
        var handle = (window.location.pathname.match(/\/products\/([^/?#]+)/) || [])[1];
        if (!handle) return false;
        for (var attempt = 0; attempt < (variantId ? 12 : 1); attempt++) {
            try {
                var res = await fetch(routesRoot() + 'products/' + handle + '.js?_=' + Date.now(), { cache: 'no-store' });
                if (res.ok) {
                    var product = await res.json();
                    var pairs = [];
                    var mine = null;
                    (product.variants || []).forEach(function (v) {
                        var m = String(v.title || '').match(/Config-(\d+(?:\.\d+)?)/);
                        var local = Number(v.price);
                        if (!m || !(local > 0)) return;
                        var cents = cartCents(parseFloat(m[1]));
                        if (Math.abs(local - cents) > cartTolerance(cents)) return; // not ready yet / not a configured price
                        var pair = [m[1], local, parseFloat(m[1])];
                        if (variantId && String(v.id) === String(variantId)) mine = pair; else pairs.push(pair);
                    });
                    if (!variantId || mine) {
                        // The bundle's own price + the highest other prices (the most exact ones).
                        pairs.sort(function (a, b) { return b[2] - a[2]; });
                        pairs = (mine ? [mine] : []).concat(pairs).slice(0, 20).map(function (x) { return [x[0], x[1]]; });
                        if (!pairs.length || (mc.verify && mc.verify(pairs))) return false; // rate unchanged
                        // Rate changed since the page loaded: also read Shopify's current rate (exact for every price).
                        var fresh = mc.freshRate ? await mc.freshRate() : 0;
                        return mc.refresh(pairs, fresh);
                    }
                }
            } catch (err) { /* keep the current rate */ }
            await sleep(800);
        }
        return false;
    }
    // Customer-currency difference of two store-currency amounts, e.g. list - total, so the cart
    // properties always add up (List Price - Bulk Discount = Configured Total).
    function moneyDiff(a, b) {
        var mc = window.MozCurrency;
        if (mc && mc.format && mc.convert) return mc.format(mc.convert(a) - mc.convert(b));
        return money(a - b);
    }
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
        return order.map(function (cm) { return (count[cm] > 1 ? count[cm] + '\u00a0×\u00a0' : '') + cm + 'cm'; }).join(', ');
    }
    var TIER_ICON_DEFAULT = { bronze: 'rank1', silver: 'rank2', gold: 'rank3', platinum: 'rank4', diamond: 'rank5' };
    // "#rrggbb" mixed towards another colour (0..1); used for the metallic rank icon gradient.
    function mixHex(hex, to, k) {
        var a = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
        var b = /^#?([0-9a-f]{6})$/i.exec(to);
        if (!a || !b) return hex || '#ffffff';
        var x = parseInt(a[1], 16), y = parseInt(b[1], 16), out = '#';
        [16, 8, 0].forEach(function (sh) {
            var c1 = (x >> sh) & 255, c2 = (y >> sh) & 255;
            out += ('0' + Math.round(c1 + (c2 - c1) * k).toString(16)).slice(-2);
        });
        return out;
    }
    var rankSeq = 0;
    function starPath(cx, cy, r) {
        var q = r * 0.16;
        return '<path d="M' + cx + ' ' + (cy - r) + 'C' + (cx + q) + ' ' + (cy - q) + ' ' + (cx + q) + ' ' + (cy - q) + ' ' + (cx + r) + ' ' + cy + 'C' + (cx + q) + ' ' + (cy + q) + ' ' + (cx + q) + ' ' + (cy + q) + ' ' + cx + ' ' + (cy + r) + 'C' + (cx - q) + ' ' + (cy + q) + ' ' + (cx - q) + ' ' + (cy + q) + ' ' + (cx - r) + ' ' + cy + 'C' + (cx - q) + ' ' + (cy - q) + ' ' + (cx - q) + ' ' + (cy - q) + ' ' + cx + ' ' + (cy - r) + 'z"/>';
    }
    function boltPath(x, y, k) {
        return '<path d="M' + (x + 4 * k) + ' ' + y + 'L' + (x - 2 * k) + ' ' + (y + 9 * k) + 'H' + (x + 1.5 * k) + 'L' + (x - 3 * k) + ' ' + (y + 17 * k) + 'L' + (x + 5 * k) + ' ' + (y + 6.5 * k) + 'H' + (x + 1.5 * k) + 'z"/>';
    }
    // Metallic rank insignia (rank1..rank5) in the tier colour: bevelled chevrons (lit left face, shaded
    // right face, bright top edge), arrow tip from rank 4, crystal tip + ice gradient for rank 5,
    // sparkles and bolts per rank. Rank 5 sparkles twinkle (CSS .mzfb-ri-tw).
    function rankIconHtml(key, colour) {
        var n = Number(String(key).slice(4)) || 1;
        var id = 'mzfbr' + (++rankSeq);
        var ice = n >= 5;
        var hi = mixHex(colour, '#ffffff', ice ? 0.75 : 0.62), lo = mixHex(colour, '#000000', ice ? 0.18 : 0.3), glint = mixHex(colour, '#ffffff', 0.85);
        var tip = n >= 4;
        var count = tip ? 3 : n;
        var ys = tip ? [17, 29, 41] : n === 1 ? [22] : n === 2 ? [16, 28] : [11, 23, 35];
        var g = '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
            (ice ? '<stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="' + hi + '"/><stop offset=".7" stop-color="' + colour + '"/><stop offset="1" stop-color="' + lo + '"/>'
                : '<stop offset="0" stop-color="' + hi + '"/><stop offset=".55" stop-color="' + colour + '"/><stop offset="1" stop-color="' + lo + '"/>') +
            '</linearGradient></defs>';
        // One or two chevrons are drawn larger so every tier icon fills the same space.
        var zoom = n === 1 ? ' transform="translate(32 32) scale(1.45) translate(-32 -32)"' : n === 2 ? ' transform="translate(32 32) scale(1.15) translate(-32 -32)"' : '';
        var shade = ice ? '.14' : '.22';
        var body = '<g stroke-linejoin="round"' + zoom + '>';
        for (var i = 0; i < count; i++) {
            var y = ys[i];
            body += '<path d="M15 ' + (y + 13) + 'L32 ' + y + 'L49 ' + (y + 13) + 'V' + (y + 20) + 'L32 ' + (y + 8) + 'L15 ' + (y + 20) + 'z" fill="url(#' + id + ')" stroke="' + glint + '" stroke-width=".9"/>' +
                '<path d="M32 ' + y + 'L49 ' + (y + 13) + 'V' + (y + 20) + 'L32 ' + (y + 8) + 'z" fill="#000" fill-opacity="' + shade + '"/>' +
                '<path d="M16.6 ' + (y + 12.4) + 'L32 ' + (y + 1.1) + 'L47.4 ' + (y + 12.4) + '" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".7" stroke-linecap="round"/>';
        }
        if (tip && !ice) {
            body += '<path d="M32 4 43 14.5 32 11.5 21 14.5z" fill="url(#' + id + ')" stroke="' + glint + '" stroke-width=".9"/>' +
                '<path d="M32 4 43 14.5 32 11.5z" fill="#000" fill-opacity="' + shade + '"/>';
        }
        if (ice) {
            body += '<path d="M32 0 42 8 32 15 22 8z" fill="url(#' + id + ')" stroke="' + glint + '" stroke-width=".9"/>' +
                '<path d="M32 0 42 8 32 15z" fill="#000" fill-opacity=".12"/>' +
                '<path d="M22 8h20M27 8 32 0l5 8-5 7-5-7" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width=".55"/>' +
                // Ice glints across the chevrons.
                '<path d="M22 24l4-2.4M38 35l4 2.4M24 48l3-1.8" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width=".8" stroke-linecap="round"/>';
        }
        body += '</g><g fill="' + glint + '"' + (ice ? ' class="mzfb-ri-tw"' : '') + '>';
        if (n === 2) body += starPath(10, 22, 5) + starPath(55, 13, 3.5);
        if (n === 3) body += starPath(9, 42, 5) + starPath(56, 9, 6) + starPath(57, 40, 3.5);
        if (n === 4) body += boltPath(7, 26, 1) + boltPath(55, 8, 0.9) + boltPath(56, 36, 0.75) + starPath(9, 11, 3.5);
        if (ice) body += starPath(56, 6, 6.5) + starPath(8, 11, 4.5) + boltPath(7, 24, 0.8) + boltPath(57, 24, 0.8) + starPath(8, 52, 3.5) + starPath(57, 53, 4);
        body += '</g>';
        return '<svg viewBox="0 0 64 64" width="52" height="52" aria-hidden="true" focusable="false" style="overflow:visible">' + g + body + '</svg>';
    }
    function tierIconHtml(t) {
        var key = tierIconKey(t);
        return /^rank[1-5]$/.test(key) ? rankIconHtml(key, t.colour || '#ff1f9d') : svgIcon(FITOUT_ICONS[key].svg, 44, 1.5);
    }
    // Card decorations by effect level, each stronger than the last: l1 silver sparkles, l2 gold glitter,
    // l3 soft lightning, l4 diamond (most flares + light beam; CSS adds the starfield and moving border light).
    var STAR_SVG = '<svg viewBox="-10 -10 20 20"><path fill="currentColor" d="M0-10C1.6-1.6 1.6-1.6 10 0 1.6 1.6 1.6 1.6 0 10-1.6 1.6-1.6 1.6-10 0-1.6-1.6-1.6-1.6 0-10z"/></svg>';
    var ZAP_SVG = '<svg viewBox="0 0 100 20" preserveAspectRatio="none"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" d="M0 11 9 5l6 9 9-11 7 10 10-8 6 9 11-10 7 11 9-7 8 8 8-6 10 6"/><path fill="none" stroke="currentColor" stroke-width=".9" stroke-linecap="round" d="M24 3l3-3M41 5l2 6M71 4l-2-4M88 9l3 6"/></svg>';
    var ZAP_V_SVG = '<svg viewBox="0 0 20 100" preserveAspectRatio="none"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" d="M11 0 5 9l9 6-11 9 10 7-8 10 9 6-10 11 11 7-7 9 8 8-6 8 6 10"/><path fill="none" stroke="currentColor" stroke-width=".9" stroke-linecap="round" d="M3 24l-3 3M5 41l6 2M4 71l-4-2M9 88l6 3"/></svg>';
    var TIER_DECO = {
        1: [['s', 96, 1, 24, 0], ['s', 1, 40, 12, .8], ['s', 3, 98, 16, 1.4], ['s', 99, 62, 10, 2]],
        2: [['s', 97, 2, 22, 0], ['s', 99, 24, 11, .7], ['s', 2, 96, 13, 1.5], ['d', 88, 0, 4, .3], ['d', 100, 13, 3, 1.1], ['d', 100, 37, 4, .5], ['d', 99, 52, 3, 1.7], ['d', 100, 71, 4, .9], ['d', 96, 100, 3, 1.3], ['d', 62, 100, 3, .2], ['d', 0, 78, 3, 1.9], ['d', 0, 22, 4, .6], ['d', 34, 0, 3, 1.2]],
        3: [['zh', 54, 0, 40, 0], ['zv', 0, 34, 34, 1.6], ['zv', 100, 20, 30, 3.1], ['zh', 8, 100, 28, 4.4]],
        4: [['h'], ['b'], ['s', 97, 2, 30, 0], ['s', 102, 24, 10, .7], ['s', 103, 57, 20, 1.3], ['s', 104, 73, 13, .5], ['s', 97, 95, 22, .35], ['s', 1, 96, 14, 1.8], ['s', -1, 50, 11, 1], ['s', 2, 3, 14, 2.3], ['s', 46, 101, 10, .8], ['s', 74, -1, 11, 1.6],
            ['d', 103, 38, 3, 1.4], ['d', 102, 66, 3, .3], ['d', 104, 86, 2, 2], ['d', 99, 101, 3, .7], ['d', 70, 102, 2, 1.2], ['d', 28, 101, 3, 2.4], ['d', -2, 62, 3, 1.7], ['d', -3, 28, 2, .9], ['d', 58, -1, 2, 1.1], ['d', 86, -2, 3, .5], ['d', 101, 12, 2, 1.9], ['d', 12, 102, 2, 1.3]]
    };
    function tierDecoHtml(level) {
        var list = TIER_DECO[level];
        if (!list) return '';
        return '<span class="mzfb-tier__deco" aria-hidden="true">' + list.map(function (d) {
            var pos = 'left:' + d[1] + '%;top:' + d[2] + '%;animation-delay:' + d[4] + 's;';
            if (d[0] === 's') return '<i class="mzfb-sp" style="' + pos + '--s:' + d[3] + 'px">' + STAR_SVG + '</i>';
            if (d[0] === 'd') return '<i class="mzfb-sp mzfb-sp--dot" style="' + pos + '--s:' + d[3] + 'px"></i>';
            if (d[0] === 'b') return '<i class="mzfb-rays"></i>';
            if (d[0] === 'h') return '<i class="mzfb-halo"></i>';
            return '<i class="mzfb-zap mzfb-zap--' + (d[0] === 'zv' ? 'v' : 'h') + '" style="' + pos + '--l:' + d[3] + '%">' + (d[0] === 'zv' ? ZAP_V_SVG : ZAP_SVG) + '</i>';
        }).join('') + '</span>';
    }
    function tierIconKey(t) { return FITOUT_ICONS[t.icon] ? t.icon : (TIER_ICON_DEFAULT[t.key] || 'star'); }
    var CHEVRONS = '<svg viewBox="0 0 36 14" width="36" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 2 5 5-5 5M14 2l5 5-5 5M26 2l5 5-5 5"/></svg>';
    // Section title: glowing line > chevrons > TITLE < chevrons < glowing line (lines are drawn in CSS).
    function secHeading(title, id) {
        return '<h2 class="mzfb-sec mzfb-sec--lined"' + (id ? ' id="' + esc(id) + '"' : '') + '><span class="mzfb-chev">' + CHEVRONS + '</span><span class="mzfb-sec__t">' + esc(title) + '</span><span class="mzfb-chev is-rev">' + CHEVRONS + '</span></h2>';
    }
    // Tier card prices: shrink the font (down to 12px) until the price fits its card, so long currency
    // formats (e.g. "$1,077.30 AUD" on a phone) never spill out. Inline !important beats theme sizes.
    function fitTierPrices(scope) {
        if (!scope) return;
        scope.querySelectorAll('.mzfb-tier__price').forEach(function (p) {
            p.style.removeProperty('font-size');
            var room = p.parentNode ? p.parentNode.clientWidth : 0;
            if (!room) return;
            var size = parseFloat(getComputedStyle(p).fontSize) || 24;
            var guard = 0;
            while ((p.getBoundingClientRect().width > room + 0.5 || p.scrollWidth > p.clientWidth + 1) && size > 12 && guard++ < 60) {
                size -= 0.5;
                p.style.setProperty('font-size', size + 'px', 'important');
            }
        });
    }
    // One tier card (builder: button, landing: link). opts: level, tag, href, selected, recommended, cta.
    function tierCardHtml(t, totals, opts) {
        var isLink = opts.tag === 'a';
        var feats = Array.isArray(t.features) ? t.features : [];
        return (isLink ? '<a href="' + esc(opts.href) + '"' : '<button type="button"') +
            ' class="mzfb-tier mzfb-tier--l' + opts.level + (opts.selected ? ' is-selected' : '') + (opts.recommended ? ' is-recommended' : '') + '" data-tier="' + esc(t.key) + '" style="--c:' + esc(t.colour || '#ff1f9d') + '">' +
            '<span class="mzfb-tier__fx" aria-hidden="true"></span>' + tierDecoHtml(opts.level) +
            (t.badge ? '<span class="mzfb-tier__badge">' + svgIcon(FITOUT_ICONS.crown.svg, 13, 2) + esc(t.badge) + '</span>' : '') +
            (opts.recommended ? '<span class="mzfb-tier__rec">' + uiIcon('star', 11, 2.2) + 'Recommended for you</span>' : '') +
            '<span class="mzfb-tier__top mzfb-tier__top--icon"><span class="mzfb-tier__icon' + (/^rank[1-5]$/.test(tierIconKey(t)) ? ' mzfb-tier__icon--rank' : '') + '">' + tierIconHtml(t) + '</span>' +
            '<span class="mzfb-tier__titles"><span class="mzfb-tier__name">' + esc(String(t.name).toUpperCase()) + '</span>' +
            (t.kind ? '<span class="mzfb-tier__kind">' + esc(t.kind) + '</span>' : '') + '</span></span>' +
            '<span class="mzfb-tier__mid"><span class="mzfb-tier__count">' + t.slots.length + ' <small>' + (t.slots.length === 1 ? 'sign' : 'signs') + '</small></span>' +
            (t.discount > 0 ? '<span class="mzfb-tier__off">' + t.discount + '% OFF</span>' : '') + '</span>' +
            (feats.length
                ? '<span class="mzfb-tier__feats">' + feats.map(function (f) { return '<span class="mzfb-tier__feat">' + uiIcon('check', 13, 2.8) + '<span>' + esc(f) + '</span></span>'; }).join('') + '</span>'
                : (t.description ? '<span class="mzfb-tier__desc">' + esc(t.description) + '</span>' : '')) +
            '<span class="mzfb-tier__sizes"><b>Suggested sizes (adjustable):</b> ' + esc(sizesSummary(t)) + '</span>' +
            '<span class="mzfb-tier__prices">' + (totals.save > 0 ? '<span class="mzfb-tier__was">Was ' + money(totals.list) + '</span>' : '') +
            '<span class="mzfb-tier__from">Bundle price from</span><span class="mzfb-tier__price">' + money(totals.total) + '</span>' +
            (totals.save > 0 ? '<span class="mzfb-tier__save">You save ' + moneyDiff(totals.list, totals.total) + '</span>' : '') + '</span>' +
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

        // Live preview data shared with the Neon configurator (block JSON [data-mzfb-look]):
        // w = wallpapers [url, label], s = backboard styles [label, price, shape, sort, image, showOn],
        // c = backboard colours [label, price, hex, isClear, finish, sort, showOn], q = quick symbols [url, label, showOn].
        var look = readJson(root, '[data-mzfb-look]') || {};
        function lookRows(a) { return (Array.isArray(a) ? a : []).filter(Array.isArray); }
        function byOrder(a, b) { return (a.o || 0) - (b.o || 0); }
        var wallpapers = S.previewWallpapers === false ? [] : lookRows(look.w).filter(function (r) { return r[0]; })
            .map(function (r) { return { url: String(r[0]), n: String(r[1] || 'Wallpaper') }; });
        var boardOn = S.backboardOptions !== false;
        var boardStyles = boardOn ? lookRows(look.s).filter(function (r) { return r[0] && showOn(r[5]); }).map(function (r) {
            return { n: String(r[0]), p: Number(r[1]) || 0, shape: boardShape(r[2]), o: Number(r[3]) || 0, img: r[4] ? String(r[4]) : '' };
        }).sort(byOrder) : [];
        var boardColours = boardOn ? lookRows(look.c).filter(function (r) { return r[0] && showOn(r[6]); }).map(function (r) {
            return { n: String(r[0]), p: Number(r[1]) || 0, h: String(r[2] || '#e8e8e8'), clear: r[3] === true, shiny: /shin|gloss|mirror|metal/i.test(String(r[4] || '') + ' ' + String(r[0])), o: Number(r[5]) || 0 };
        }).sort(byOrder) : [];
        var boardPricing = S.backboardPricing !== false;
        var symOn = S.symbolsEnabled !== false;
        var storeSyms = symOn && S.storeSymbols !== false ? lookRows(look.q).filter(function (r) { return r[0] && showOn(r[2]); })
            .map(function (r) { return { u: String(r[0]), n: String(r[1] || 'Symbol') }; }) : [];

        // OPEN / CLOSED sign on a metal chain: every bundle, smallest priced size unless Admin picked a priced size.
        var hangSize = listPrice(Number(S.hangingSize)) > 0 ? Number(S.hangingSize)
            : (D.sizes.map(function (z) { return z.cm; }).sort(function (a, b) { return a - b; })[0] || 0);
        var hangMax = S.hangingMax == null ? 2 : Math.max(0, Math.round(Number(S.hangingMax) || 0));
        var hangEnabled = S.hangingEnabled !== false && hangSize > 0 && hangMax > 0;
        var hangLabel = String(S.hangingLabel || 'OPEN / CLOSED hanging sign');
        var hangWords = (Array.isArray(S.hangingWordings) && S.hangingWordings.length ? S.hangingWordings : ['OPEN', 'CLOSED', "WE'RE OPEN", "COME IN, WE'RE OPEN"]).map(String);
        var hangText = S.hangingText == null ? 'Hangs on a metal chain in your front window or door. Made in our smallest size.' : String(S.hangingText);
        var HANG_PLACES = ['Front window', 'Front door', 'Counter', 'Other (tell us)'];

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

        var st = { step: steps[0], biz: null, tier: null, signs: [], active: 0, orderExtras: {}, designTab: 0, quoteOpen: false, busy: false, done: null, confirms: {}, wall: wallpapers.length ? 0 : -1, wallPicked: false, lightsOff: false, symMore: false, removed: [] };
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
            secHeading(landingCfg.tiersTitle || 'Choose your neon fitout bundle') +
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
            '<div class="mzfb-ladder mzfb-hidden" data-ladder></div><div class="mzfb-tabs" data-tabs></div><div class="mzfb-editor" data-editor></div>' +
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
        // Volume discount (Admin > Sizes & Pricing, on by default): the bulk discount follows the total
        // number of signs in the order (bundle + extra + hanging signs), whatever bundle was picked: the
        // best tier rate whose sign count is reached (e.g. 2 signs = Bronze 5%, 6 signs = Diamond 25%).
        // The bundle only sets the starting signs and sizes; signs can be added or taken out.
        // Off: every bundle sign gets the chosen bundle's own rate (previous behaviour).
        var volumeOn = S.volumeDiscount !== false;
        // A bundle can be cut down to the sign count of the smallest bundle (never below 1).
        var minSigns = Math.max(1, Math.min.apply(null, tiers.map(function (x) { return x.slots.length || 1; })));
        function volumePct(t, count) {
            if (!volumeOn) return t ? t.discount : 0;
            var pct = 0;
            tiers.forEach(function (x) { if (x.slots.length <= count && x.discount > pct) pct = x.discount; });
            return pct;
        }
        // The tier whose rate applies when it is not the chosen bundle's own rate (for labels), else null.
        function volumeTier(t, count) {
            if (!volumeOn || !t) return null;
            var pct = volumePct(t, count);
            if (pct <= 0 || pct === t.discount) return null;
            return tiers.filter(function (x) { return x.slots.length <= count && x.discount === pct; }).pop() || null;
        }
        function bundleCount() { return st.signs.filter(function (x) { return !x.extra; }).length; }
        function canRemoveSign(s) { return volumeOn && !!s && !s.extra && st.signs.length > minSigns && bundleCount() > 1; }
        function curPct() { return volumePct(tierObj(), st.signs.length); }
        function extraPct(t) {
            if (volumeOn) return volumePct(t, st.signs.length);
            if (S.extraSignsDiscount === 'tier') return t.discount;
            if (S.extraSignsDiscount === 'custom') return Number(S.extraSignsPercent) || 0;
            return 0;
        }
        function placementsFor(s) { return s && s.hang ? HANG_PLACES : placements(); }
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
        // Neon symbols: the business's picks (Admin), else the automatic set for its icon.
        function recSymbols() {
            var b = bizObj();
            var list = b && Array.isArray(b.symbols) && b.symbols.length ? b.symbols : (b ? SYMBOLS_BY_ICON[bizIconKey(b)] : null) || DEFAULT_SYMBOLS;
            return list.filter(function (k) { return NEON_SYMBOLS[k]; });
        }
        // Wallpaper matching the business (Cafe wallpaper for cafés…) until the customer picks one.
        var WALL_HINTS = { coffee: /caf|coffee|bak/i, restaurant: /restaurant|dining|caf|food/i, bar: /bar|pub|disco|club/i, music: /disco|club|bar|stage/i, gym: /fit|gym|workout/i, hotel: /hotel|bed|living/i, house: /living|home|bed/i, office: /office|work ?space/i, salon: /salon|beauty|spa/i, wellness: /spa|wellness|living/i, gaming: /gam|disco/i };
        function autoWall() {
            if (st.wallPicked || !wallpapers.length) return;
            var b = bizObj();
            var hint = b ? WALL_HINTS[bizIconKey(b)] : null;
            var hit = hint ? wallpapers.findIndex(function (w) { return hint.test(w.n); }) : -1;
            st.wall = hit > -1 ? hit : 0;
        }
        function pairedSymbol(i) { var r = recSymbols(); return symOn && r.length ? r[i % r.length] : ''; }
        function symbolOf(s) {
            if (!symOn || !s || !s.symbol) return null;
            if (s.symbol.k && NEON_SYMBOLS[s.symbol.k]) return { svg: NEON_SYMBOLS[s.symbol.k].svg, n: NEON_SYMBOLS[s.symbol.k].label };
            if (s.symbol.u && storeSyms.some(function (x) { return x.u === s.symbol.u; })) return { u: s.symbol.u, n: s.symbol.n || 'Symbol' };
            return null;
        }
        function showsSymbol(s) { return !is3d(s) && s.mode === 'text' && !!symbolOf(s); }
        // Backboard: style + colour by name (Neon Signs Admin), first free one by default.
        function defaultStyle(hang) {
            if (!boardStyles.length) return null;
            var free = boardStyles.filter(function (x) { return !(x.p > 0); });
            var pool = free.length ? free : boardStyles;
            return (hang ? pool.find(function (x) { return x.shape === 'rect'; }) : null) || pool[0];
        }
        function defaultBoardColour() {
            if (!boardColours.length) return null;
            var free = boardColours.filter(function (x) { return !(x.p > 0); });
            var pool = free.length ? free : boardColours;
            return pool.find(function (x) { return x.clear; }) || pool[0];
        }
        function styleOf(s) { return boardStyles.find(function (x) { return x.n === s.board; }) || defaultStyle(s.hang); }
        function boardColourOf(s) {
            var stl = styleOf(s);
            if (stl && stl.shape === 'naked') return null;
            return boardColours.find(function (x) { return x.n === s.boardColour; }) || defaultBoardColour();
        }
        function boardPrice(s) {
            if (!boardPricing || is3d(s)) return 0;
            var stl = styleOf(s);
            var col = boardColourOf(s);
            return (stl && stl.p > 0 ? stl.p : 0) + (col && col.p > 0 ? col.p : 0);
        }
        function boardText(s) {
            var stl = styleOf(s);
            if (!stl) return '';
            var col = boardColourOf(s);
            return 'Backboard: ' + stl.n + (col ? ' · ' + col.n : '');
        }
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
                file: null,
                hang: false,
                symbol: null,
                symbolPos: 'left',
                board: defaultStyle(false) ? defaultStyle(false).n : '',
                boardColour: defaultBoardColour() ? defaultBoardColour().n : ''
            };
        }
        // OPEN / CLOSED hanging sign: an extra sign with one fixed size and wording only.
        function newHang(n) {
            var s = newSign(null, true, 1);
            s.hang = true;
            s.role = hangName(n);
            s.sizes = [hangSize];
            s.def = hangSize;
            s.size = hangSize;
            s.mode = 'text';
            s.text = hangWords[0] || 'OPEN';
            s.placement = HANG_PLACES[0];
            s.board = defaultStyle(true) ? defaultStyle(true).n : '';
            return s;
        }
        function hangName(n) { return 'Hanging sign' + (n > 1 ? ' ' + n : ''); }
        function countOf(kind) { return st.signs.filter(function (x) { return kind === 'hang' ? x.hang : x.extra && !x.hang; }).length; }
        function renumberExtras() {
            var k = 0;
            var h = 0;
            st.signs.forEach(function (x) {
                if (x.hang) x.role = hangName(++h);
                else if (x.extra) x.role = 'Extra sign ' + (++k);
            });
        }

        // Changing the bundle keeps what the customer already designed for the signs that still exist.
        function selectTier(key, previous, removed) {
            var t = tierObj(key);
            if (!t) return;
            // Draft restore only: bundle signs the customer had taken out (slot indexes).
            var keep = volumeOn && Array.isArray(removed) ? removed.filter(function (i) { return typeof i === 'number' && i >= 0 && i < t.slots.length; }) : [];
            if (keep.length >= t.slots.length) keep = [];
            var old = (previous || st.signs).filter(function (s) { return !s.extra; });
            var oldExtras = (previous || st.signs).filter(function (s) { return s.extra && !s.hang; });
            var oldHangs = (previous || st.signs).filter(function (s) { return s && s.hang; });
            st.tier = t.key;
            st.removed = [];
            st.signs = t.slots.map(function (slot, i) {
                var s = newSign(slot, false);
                s.slot = i;
                var prev = keep.length ? old.filter(function (o) { return o.slot === i; })[0] : old[i];
                if (prev) {
                    ['mode', 'design', 'text', 'font', 'colour', 'placement', 'placementOther', 'extras', 'notes', 'file', 'heroType', 'symbol', 'symbolPos', 'board', 'boardColour'].forEach(function (k) { if (prev[k] !== undefined) s[k] = prev[k]; });
                    var picked = prev.def === undefined || prev.size !== prev.def;
                    if (picked && s.sizes.indexOf(prev.size) > -1) s.size = prev.size;
                    if (!s.hero) s.heroType = 'led';
                    if (modes.indexOf(s.mode) < 0) s.mode = modes[0];
                    if (fonts.every(function (f) { return f.v !== s.font; })) s.font = fonts[0].v;
                    if (s.colour >= colours.length) s.colour = 0;
                }
                return s;
            });
            if (keep.length) {
                st.signs = st.signs.filter(function (s) { return keep.indexOf(s.slot) < 0; });
                st.removed = keep.slice();
            }
            if (extraEnabled) {
                oldExtras.slice(0, S.extraSignsMax).forEach(function (prev, i) {
                    var s = newSign(null, true, i + 1);
                    Object.keys(prev).forEach(function (k) { if (['uid', 'sizes', 'def', 'hero', 'extra', 'role'].indexOf(k) < 0) s[k] = prev[k]; });
                    if (s.sizes.indexOf(s.size) < 0) s.size = s.def;
                    st.signs.push(s);
                });
            }
            if (hangEnabled) {
                oldHangs.slice(0, hangMax).forEach(function (prev, i) {
                    var s = newHang(i + 1);
                    Object.keys(prev).forEach(function (k) { if (['uid', 'sizes', 'def', 'size', 'hero', 'extra', 'role', 'hang', 'mode', 'design', 'file'].indexOf(k) < 0) s[k] = prev[k]; });
                    if (fonts.every(function (f) { return f.v !== s.font; })) s.font = fonts[0].v;
                    if (s.colour < 0 || s.colour >= colours.length) s.colour = 0;
                    st.signs.push(s);
                });
            }
            st.active = Math.max(0, Math.min(st.active, st.signs.length - 1));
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
            var out = { rows: [], subtotal: 0, discount: 0, total: 0, quote3d: false, quoteExtras: [], pct: t ? t.discount : 0, rateTier: null };
            if (!t) return out;
            var vpct = volumePct(t, st.signs.length);
            out.pct = vpct;
            out.rateTier = volumeTier(t, st.signs.length);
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
                    var pct = s.extra ? extraPct(t) : vpct;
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
                    var bp = boardPrice(s);
                    if (bp > 0) { add(bp, 0); row.list += bp; }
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
                if (x.type === 'price' && x.price > 0) add(x.price, x.discountable ? vpct : 0);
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
                    localStorage.setItem(storeKey, JSON.stringify({ v: 1, at: Date.now(), biz: st.biz, tier: st.tier, signs: signs, removed: st.removed, orderExtras: st.orderExtras, step: st.step, wall: st.wallPicked ? st.wall : null, off: st.lightsOff }));
                } catch (e) { /* storage unavailable */ }
            }, 300);
        }
        function restoreDraft() {
            try {
                var d = JSON.parse(localStorage.getItem(storeKey) || 'null');
                if (!d || d.v !== 1 || !tierObj(d.tier) || Date.now() - (d.at || 0) > 1000 * 60 * 60 * 24 * 14) return false;
                if (businesses.some(function (b) { return b.key === d.biz; })) st.biz = d.biz;
                selectTier(d.tier, Array.isArray(d.signs) ? d.signs : [], d.removed);
                st.signs.forEach(function (s) { uid = Math.max(uid, s.uid || 0); });
                st.orderExtras = d.orderExtras && typeof d.orderExtras === 'object' ? d.orderExtras : st.orderExtras;
                if (typeof d.wall === 'number' && d.wall < wallpapers.length) { st.wall = d.wall; st.wallPicked = true; }
                st.lightsOff = d.off === true;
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
            if (layout) { layout.classList.toggle('is-wide', step === 'select'); layout.classList.toggle('is-studio', step === 'signs'); }
            if (step === 'select') renderSelect();
            if (step === 'signs') { autoWall(); renderSigns(); }
            if (step === 'review') {
                renderReview();
                refreshCurrency().then(function (changed) {
                    if (!changed || st.step !== 'review' || st.busy || st.done) return;
                    var a = document.activeElement;
                    if (!(a && root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) renderReview();
                    renderSummary();
                });
            }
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
                '<div class="mzfb-box"><h3>Popular designs</h3><div class="mzfb-chips">' + (b.ideas || []).map(function (x, i) { var k = pairedSymbol(i); return '<span class="mzfb-chip' + (k ? ' mzfb-chip--sym' : '') + '">' + (k ? svgIcon(NEON_SYMBOLS[k].svg, 14, 2) : '') + esc(x) + '</span>'; }).join('') + '</div>' +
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
            fitTierPrices(q('[data-tiers]'));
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
                    ? '<b style="color:' + esc(t.colour) + '">' + esc(t.name) + '</b> · ' + t.slots.length + ' signs · ' + t.discount + '% off' + (volumeOn ? ' · the discount follows your total number of signs' : '') + (b ? ' · ' + esc(b.name) : '')
                    : 'Choose a bundle to continue.';
            }
        }

        // ---- Step: signs -------------------------------------------------------------------
        function renderSigns() {
            var t = tierObj();
            if (!t) return;
            var extraCount = countOf('extra');
            var hangCount = countOf('hang');
            q('[data-signs-title]').textContent = 'Design your ' + st.signs.length + ' ' + t.name + ' signs';
            q('[data-tabs]').innerHTML = st.signs.map(function (s, i) {
                return '<button type="button" class="mzfb-tab' + (i === st.active ? ' is-active' : '') + (isReady(s) ? ' is-ready' : '') + (s.hero ? ' is-hero' : '') + '" data-sign="' + i + '">' +
                    '<span class="mzfb-tab__a"><span class="mzfb-tab__dot"></span>Sign ' + (i + 1) + (s.hero ? ' · HERO' : '') + (s.hang ? ' · HANGING' : s.extra ? ' · EXTRA' : '') + '</span>' +
                    '<span class="mzfb-tab__b">' + esc(s.role) + ' · ' + (is3d(s) ? '3D' : s.size + 'cm') + '</span></button>';
            }).join('') +
                (extraEnabled && extraCount < S.extraSignsMax ? '<button type="button" class="mzfb-tab mzfb-tab--add" data-add-extra>+ Add extra sign<span class="mzfb-tab__a">' + extraDiscountText(t, true) + '</span></button>' : '') +
                (hangEnabled && hangCount < hangMax ? '<button type="button" class="mzfb-tab mzfb-tab--add mzfb-tab--hang" data-add-hang>+ Add ' + esc(hangLabel) + '<span class="mzfb-tab__a">' + hangSize + ' cm · metal chain · ' + extraDiscountText(t, true) + '</span></button>' : '') +
                (st.removed.length ? '<button type="button" class="mzfb-tab mzfb-tab--add" data-restore-signs>↺ Put back ' + st.removed.length + ' removed sign' + (st.removed.length > 1 ? 's' : '') + '<span class="mzfb-tab__a">' + restoreText() + '</span></button>' : '');
            renderLadder();
            renderEditor();
        }
        function restoreText() {
            var now = curPct();
            var back = volumePct(tierObj(), st.signs.length + st.removed.length);
            return back > now ? 'back to ' + back + '% off every sign' : 'from your ' + esc(tierObj().name) + ' bundle';
        }
        // "Bulk discount by number of signs": 2+ 5% · 3+ 10% … with the rate in effect highlighted.
        function renderLadder() {
            var box = q('[data-ladder]');
            if (!box) return;
            var seen = {};
            var rungs = tiers.filter(function (x) { return x.discount > 0; }).slice()
                .sort(function (a, b) { return a.slots.length - b.slots.length || a.discount - b.discount; })
                .filter(function (x) { if (seen[x.slots.length]) return false; seen[x.slots.length] = 1; return true; });
            if (!volumeOn || rungs.length < 2) { box.classList.add('mzfb-hidden'); box.innerHTML = ''; return; }
            var count = st.signs.length;
            var pct = curPct();
            var on = rungs.filter(function (x) { return x.slots.length <= count && x.discount === pct; }).pop();
            box.classList.remove('mzfb-hidden');
            box.innerHTML = '<span class="mzfb-ladder__t">Bulk discount by number of signs</span>' + rungs.map(function (x) {
                return '<span class="mzfb-ladder__r' + (x === on ? ' is-on' : '') + (x.slots.length <= count ? ' is-hit' : '') + '" style="--c:' + esc(x.colour || '#ff1f9d') + '"><b>' + x.slots.length + '+ signs</b>' + x.discount + '% off</span>';
            }).join('') + '<span class="mzfb-ladder__now">You have <b>' + count + ' sign' + (count === 1 ? '' : 's') + '</b>: <b>' + pct + '% off</b> every sign</span>';
        }
        function extraDiscountText(t, adding) {
            if (volumeOn && t) {
                var now = curPct();
                var next = volumePct(t, st.signs.length + (adding ? 1 : 0));
                if (adding && next > now) return 'unlocks ' + next + '% off every sign';
                return next > 0 ? next + '% off list price' : 'at list price';
            }
            var pct = extraPct(t);
            return pct > 0 ? pct + '% off list price' : 'at list price';
        }

        function renderEditor() {
            var s = st.signs[st.active];
            if (!s) return;
            var threeD = is3d(s);
            var curModes = s.hang ? ['text'] : threeD ? modes.filter(function (m) { return m !== 'design'; }) : modes;
            if (!curModes.length) curModes = ['text'];
            if (curModes.indexOf(s.mode) < 0) s.mode = curModes[0];
            var c = colourOf(s);
            var html = '<div class="mzfb-preview-col"><div class="mzfb-preview" data-preview></div>' +
                (wallpapers.length ? '<div class="mzfb-walls"><span class="mzfb-walls__l">Wall</span>' +
                    '<button type="button" class="mzfb-wall mzfb-wall--plain' + (st.wall < 0 ? ' is-on' : '') + '" data-wall="-1" title="Plain dark wall" aria-label="Plain dark wall"></button>' +
                    wallpapers.map(function (w, i) { return '<button type="button" class="mzfb-wall' + (i === st.wall ? ' is-on' : '') + '" data-wall="' + i + '" title="' + esc(w.n) + '" aria-label="' + esc(w.n) + '" style="background-image:url(\'' + esc(imgUrl(w.url, 160)) + '\')"></button>'; }).join('') + '</div>' : '') +
                '<div class="mzfb-live" data-live></div>' +
                '<p class="mzfb-note">Mock-up for a visual estimate only. Final artwork is sent to you for approval before manufacturing.</p></div><div data-form>';
            if (s.hang) {
                html += '<div class="mzfb-hang-info">' + uiIcon('chain', 18, 2) + '<span><b>' + esc(hangLabel) + '</b>' + (hangText ? '<small>' + esc(hangText) + '</small>' : '') + '</span></div>';
            }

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
                html += '<div class="mzfb-field"><span class="mzfb-lbl">Choose a design' + (s.design ? ' <small>· selected: ' + esc(s.design.title) + '</small>' : '') + '</span>' +
                    '<p class="mzfb-dhint">Select a design for this sign. We make it at your chosen size, included in your bundle. “View product” opens the full design in a new tab.</p><div data-designs></div></div>';
            }
            if (s.mode === 'text' || threeD) {
                var max = S.maxTextLength || 40;
                html += '<div class="mzfb-field"><label class="mzfb-lbl" for="mzfb-text-' + s.uid + '">' + (threeD ? 'Business name / lettering' : 'Wording') + ' <span class="mzfb-counter" data-counter>' + s.text.length + '/' + max + '</span></label>' +
                    '<input type="text" id="mzfb-text-' + s.uid + '" data-text maxlength="' + max + '" value="' + esc(s.text) + '" placeholder="e.g. ' + esc(ideas()[st.active % Math.max(1, ideas().length)] || 'Your Text') + '">' +
                    (s.hang ? '<div class="mzfb-chips" style="margin-top:8px">' + hangWords.map(function (x) { return '<button type="button" class="mzfb-chip' + (x === s.text ? ' is-on' : '') + '" data-idea="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>'
                        : ideas().length && !threeD ? '<div class="mzfb-chips" style="margin-top:8px">' + ideas().map(function (x, i) {
                            var k = pairedSymbol(i);
                            return '<button type="button" class="mzfb-chip' + (k ? ' mzfb-chip--sym' : '') + '" data-idea="' + esc(x) + '"' + (k ? ' data-idea-sym="' + k + '" title="' + esc(x + ' + ' + NEON_SYMBOLS[k].label) + '"' : '') + '>' + (k ? svgIcon(NEON_SYMBOLS[k].svg, 14, 2) : '') + esc(x) + '</button>';
                        }).join('') + '</div>' : '') +
                    '</div>';
                if (!threeD) {
                    html += '<div class="mzfb-field"><label class="mzfb-lbl" for="mzfb-font-' + s.uid + '">Font</label><select id="mzfb-font-' + s.uid + '" data-font>' +
                        fonts.map(function (f) { return '<option value="' + esc(f.v) + '"' + (f.v === s.font ? ' selected' : '') + '>' + esc(f.n) + '</option>'; }).join('') + '</select></div>';
                    if (symOn && !s.hang) html += symbolField(s);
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
                if (boardStyles.length) html += boardField(s);
            }
            var pl = placementsFor(s);
            if (!s.placement || pl.indexOf(s.placement) < 0) s.placement = s.hang ? pl[0] : pl[Math.min(st.active, Math.max(0, pl.length - 2))];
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
                (s.extra ? '<button type="button" class="mzfb-btn mzfb-btn--danger mzfb-btn--small" data-remove-extra>Remove this extra sign</button>'
                    : canRemoveSign(s) ? '<button type="button" class="mzfb-btn mzfb-btn--danger mzfb-btn--small" data-remove-sign title="The bulk discount follows the number of signs">Remove this sign</button>' : '') +
                '<button type="button" class="mzfb-btn mzfb-btn--primary mzfb-btn--small" data-next>' + (st.active === st.signs.length - 1 ? 'Review my bundle →' : 'Next sign →') + '</button></div>';
            html += '</div>';
            q('[data-editor]').innerHTML = html;
            if (s.mode === 'design' && !threeD) renderDesigns();
            renderPreview();
            renderLive();
        }

        // Symbol picker: "None", the business's recommended symbols, then all symbols + Quick Symbols.
        function symbolField(s) {
            var rec = recSymbols();
            var cur = s.symbol || {};
            var btn = function (val, inner, title, on) {
                return '<button type="button" class="mzfb-symbtn' + (on ? ' is-on' : '') + '" data-sym="' + esc(val) + '" title="' + esc(title) + '" aria-label="' + esc(title) + '">' + inner + '</button>';
            };
            var builtIn = function (k) { return btn('b:' + k, svgIcon(NEON_SYMBOLS[k].svg, 22, 1.8), NEON_SYMBOLS[k].label, cur.k === k); };
            var sym = symbolOf(s);
            var html = '<div class="mzfb-field"><span class="mzfb-lbl">Neon symbol <small>(optional, no extra cost' + (sym ? ' · ' + esc(sym.n) : '') + ')</small></span><div class="mzfb-syms">' +
                '<button type="button" class="mzfb-symbtn mzfb-symbtn--none' + (!sym ? ' is-on' : '') + '" data-sym="">None</button>' +
                rec.map(builtIn).join('') +
                '<button type="button" class="mzfb-symbtn mzfb-symbtn--more" data-sym-more aria-expanded="' + (st.symMore ? 'true' : 'false') + '">' + (st.symMore ? 'Fewer' : 'More symbols') + '</button></div>';
            if (st.symMore) {
                html += '<div class="mzfb-syms mzfb-syms--all">' + Object.keys(NEON_SYMBOLS).filter(function (k) { return rec.indexOf(k) < 0; }).map(builtIn).join('') +
                    storeSyms.map(function (x, i) { return btn('q:' + i, symbolHtml(x), x.n, cur.u === x.u); }).join('') + '</div>';
            }
            if (sym) {
                var pos = s.symbolPos || 'left';
                html += '<div class="mzfb-seg mzfb-seg--mini" style="margin-top:8px">' + [['left', 'Left of text'], ['right', 'Right of text'], ['above', 'Above text']].map(function (o) {
                    return '<button type="button" data-sympos="' + o[0] + '" class="' + (pos === o[0] ? 'is-on' : '') + '">' + o[1] + '</button>';
                }).join('') + '</div>';
            }
            return html + '</div>';
        }

        // Backboard style cards + colour swatches (Neon Signs Admin entries).
        function boardField(s) {
            var stl = styleOf(s);
            var col = boardColourOf(s);
            var price = function (p) { return boardPricing && p > 0 ? money(p, true) : 'Included'; };
            var html = '<div class="mzfb-field"><span class="mzfb-lbl">Backboard style <small>' + esc(stl ? stl.n : '') + '</small></span><div class="mzfb-boards">' +
                boardStyles.map(function (x, i) {
                    return '<button type="button" class="mzfb-board' + (stl === x ? ' is-on' : '') + '" data-board="' + i + '">' +
                        (x.img ? '<img src="' + esc(imgUrl(x.img, 160)) + '" alt="" loading="lazy">' : '<span class="mzfb-board__shape mzfb-board__shape--' + x.shape + '"></span>') +
                        '<b>' + esc(x.n) + '</b><small>' + price(x.p) + '</small></button>';
                }).join('') + '</div></div>';
            if (col && boardColours.length) {
                html += '<div class="mzfb-field"><span class="mzfb-lbl">Backboard colour <small>' + esc(col.n) + (boardPricing && col.p > 0 ? ' (' + money(col.p, true) + ')' : '') + '</small></span><div class="mzfb-swatches">' +
                    boardColours.map(function (x, i) {
                        return '<button type="button" class="mzfb-bsw' + (x === col ? ' is-on' : '') + (x.clear ? ' is-clear' : '') + (x.shiny ? ' is-shiny' : '') + '" data-bcolour="' + i + '" title="' + esc(x.n + (boardPricing && x.p > 0 ? ' (' + money(x.p, true) + ')' : '')) + '" aria-label="' + esc(x.n) + '" style="--c:' + esc(boardFill(x)) + '"></button>';
                    }).join('') + '</div></div>';
            }
            return html;
        }

        function renderLive() {
            var el = q('[data-live]');
            if (!el) return;
            var p = calc();
            el.innerHTML = '<span>Bundle total</span><b>' + money(p.total) + '</b>' + (p.discount > 0 ? '<span class="mzfb-live__save">You save ' + moneyDiff(p.subtotal, p.total) + '</span>' : '');
        }

        function renderPreview() {
            var s = st.signs[st.active];
            var box = q('[data-preview]');
            if (!s || !box) return;
            var threeD = is3d(s);
            var c = colourOf(s);
            var glow = c ? c.h : '#ff1f9d';
            var off = !!st.lightsOff;
            var wall = st.wall >= 0 ? wallpapers[st.wall] : null;
            var place = s.placement === 'Other (tell us)' ? (s.placementOther || 'Your placement') : (s.placement || 'Placement');
            box.classList.toggle('has-wall', !!wall);
            box.classList.toggle('is-off', off);
            // Same wall in both states (as in the Neon configurator): LEDs off only changes the sign.
            box.style.backgroundImage = wall ? 'linear-gradient(rgba(6,5,12,.42),rgba(6,5,12,.58)),url("' + imgUrl(wall.url, 1600).replace(/"/g, '%22') + '")' : '';
            // Sign width on the wall follows the chosen size (40 cm small ... 150 cm+ almost full width).
            var W = Math.max(240, (box.clientWidth || 640) - 48);
            var H = Math.max(260, box.clientHeight || 420);
            var frac = Math.min(0.86, 0.3 + Math.max(0, s.size - 40) / 210);
            if (W < 520) frac = Math.min(0.92, frac * 1.35); // small screens: show the sign bigger
            var stl = threeD ? null : styleOf(s);
            var shape = stl ? stl.shape : (boardOn ? 'naked' : 'rect');
            var bcol = threeD ? null : boardColourOf(s);
            var signCls = 'mzfb-sign mzfb-sign--' + shape + (bcol && bcol.clear || !bcol ? ' is-clear' : '') + (bcol && bcol.shiny ? ' is-shiny' : '') + (s.hang ? ' is-hang' : '');
            var vars = '--glow:' + glow + ';--bb:' + boardFill(bcol);
            var inner = '';
            var readyMade = !threeD && s.mode === 'design' && !!s.design;
            if (threeD) {
                inner = '<div class="mzfb-preview__3d">' + esc((s.text || 'YOUR BRAND').toUpperCase()) + '</div>';
            } else if (readyMade) {
                // A ready-made design is a product photo, not a wall mock-up: show it as a design card
                // with what this sign includes and a link to the full product page.
                var t = tierObj();
                var facts = [s.size + ' cm wide' + (sizeName(s.size) ? ' · ' + sizeName(s.size) : ''), c ? 'Neon colour: ' + c.n : 'Colours as shown in the design'];
                if (boardText(s)) facts.push(boardText(s));
                if (t) facts.push('Included in your ' + t.name + ' bundle');
                facts.push('Artwork proof sent for your approval');
                inner = '<div class="mzfb-rmd">' +
                    '<a class="mzfb-rmd__img" href="' + esc(productUrl(s.design.handle)) + '" target="_blank" rel="noopener" title="View product"><img src="' + esc(imgUrl(s.design.image, 800)) + '" alt="' + esc(s.design.title) + '"></a>' +
                    '<div class="mzfb-rmd__info"><span class="mzfb-rmd__kicker">Ready-made design</span><b class="mzfb-rmd__t">' + esc(s.design.title) + '</b>' +
                    '<ul>' + facts.map(function (f) { return '<li>' + uiIcon('check', 12, 3) + '<span>' + esc(f) + '</span></li>'; }).join('') + '</ul>' +
                    '<a class="mzfb-rmd__view" href="' + esc(productUrl(s.design.handle)) + '" target="_blank" rel="noopener">View full product ' + uiIcon('external', 13, 2.2) + '</a></div></div>';
            } else if (s.mode === 'logo' && s.file && (s.file.preview || s.file.image)) {
                var src = s.file.preview || s.file.url;
                var imgShape = shape === 'around' || shape === 'letter' ? 'rect is-round' : shape;
                inner = signHtml('mzfb-sign mzfb-sign--' + imgShape + signCls.replace(/^mzfb-sign mzfb-sign--\S+/, ''), vars + ';font-size:26px',
                    '<img class="mzfb-preview__img" style="width:' + Math.round(frac * W) + 'px;max-height:' + Math.round(H * 0.6) + 'px" src="' + esc(src) + '" alt="Your logo">', '', s);
            } else if (s.mode === 'logo') {
                inner = '<div class="mzfb-preview__file">' + (s.file ? esc(s.file.name) : 'Your logo here') + '</div>';
            } else if (s.mode === 'design') {
                inner = '<div class="mzfb-preview__file">Choose a ready-made design</div>';
            } else {
                var label = s.text || (s.hang ? hangWords[0] : ideas()[st.active % Math.max(1, ideas().length)]) || 'Your Text';
                var sym = showsSymbol(s) ? symbolOf(s) : null;
                var pos = sym ? (s.symbolPos || 'left') : '';
                var longest = String(label).split(/\n/).reduce(function (m, l) { return Math.max(m, l.length); }, 1);
                var eff = longest + (sym && pos !== 'above' ? 1.9 : 0);
                var px = Math.min((frac * W) / Math.max(3.2, eff * 0.56), H * (sym && pos === 'above' ? 0.15 : 0.2));
                px = Math.max(14, px);
                var body = '<div class="mzfb-sign__body' + (pos ? ' is-' + pos : '') + '">' + (sym && pos !== 'right' ? symbolHtml(sym) : '') +
                    '<span class="mzfb-neon">' + esc(label) + '</span>' + (sym && pos === 'right' ? symbolHtml(sym) : '') + '</div>';
                inner = signHtml(signCls, vars + ';font-size:' + px.toFixed(1) + 'px;font-family:' + cssFamily(s.font), body,
                    shape === 'around' || shape === 'letter' ? '<div class="mzfb-sign__under" aria-hidden="true">' + body + '</div>' : '', s);
            }
            box.classList.toggle('is-rmd', readyMade);
            box.innerHTML = '<span class="mzfb-preview__wall">' + esc(place) + '</span>' +
                (readyMade ? '' : '<button type="button" class="mzfb-lights' + (off ? '' : ' is-on') + '" data-lights aria-pressed="' + (off ? 'false' : 'true') + '">' + uiIcon('bulb', 15, 2) + '<span>' + (off ? 'LEDs off' : 'LEDs on') + '</span></button>') +
                inner +
                (readyMade ? '' : '<span class="mzfb-preview__size">' + (threeD ? '3D storefront · custom size' : s.size + ' cm wide' + (stl ? ' · ' + esc(stl.n) : '')) + '</span>');
        }
        // One sign on the wall: optional chain, board / cut-out underlay, the neon itself, stand and width line.
        function signHtml(cls, style, body, under, s) {
            return '<div class="' + cls + '" style="' + esc(style) + '">' +
                '<div class="mzfb-sign__face">' +
                (s.hang ? '<svg class="mzfb-sign__chain" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M6 40 50 2 94 40" fill="none" stroke="#c9c7d3" stroke-width="2.4" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/></svg><i class="mzfb-sign__hook"></i>' : '') +
                '<i class="mzfb-sign__board"></i>' + under + body + '</div>' +
                '<i class="mzfb-sign__stand"></i>' +
                '<span class="mzfb-sign__dim"><span>' + s.size + ' cm</span></span></div>';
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
                    var t = tierObj();
                    list.querySelector('[data-design-grid]').innerHTML = shown.length ? shown.map(function (p) {
                        var on = !!(s.design && s.design.handle === p.handle);
                        // Card = select button + a separate "View product" link (opens the product page in a new tab).
                        return '<div class="mzfb-design' + (on ? ' is-on' : '') + '">' +
                            '<button type="button" class="mzfb-design__pick" data-design="' + esc(p.handle) + '" aria-pressed="' + on + '">' +
                            '<span class="mzfb-design__img"><img loading="lazy" src="' + esc(imgUrl(p.image, 320)) + '" alt="">' +
                            (t ? '<span class="mzfb-design__badge">' + uiIcon('check', 11, 3) + 'Included in ' + esc(t.name) + '</span>' : '') + '</span>' +
                            '<span class="mzfb-design__t">' + esc(p.title) + '</span>' +
                            '<span class="mzfb-design__sel">' + (on ? uiIcon('checkCircle', 13, 2.2) + 'Selected' : 'Select design') + '</span></button>' +
                            '<a class="mzfb-design__view" href="' + esc(productUrl(p.handle)) + '" target="_blank" rel="noopener">View product ' + uiIcon('external', 12, 2.2) + '</a></div>';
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
            var sym = showsSymbol(s) ? symbolOf(s) : null;
            return s.text.trim() ? '“' + esc(s.text) + '” · ' + esc(fontName(s.font)) + (sym ? ' · symbol: ' + esc(sym.n) : '') : '<span class="mzfb-missing">wording not added yet</span>';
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
            var html = '<h2>Review your fitout bundle</h2><p class="mzfb-sub"><b style="color:' + esc(t.colour) + '">' + esc(t.name) + ' bundle</b> · ' + st.signs.length + ' signs · ' + p.pct + '% bulk discount' + (p.rateTier ? ' (' + esc(p.rateTier.name) + ' rate)' : '') + (b ? ' · ' + esc(b.name) : '') + '</p>';
            html += '<div class="mzfb-review-wrap"><table class="mzfb-table"><thead><tr><th>#</th><th>Sign</th><th>Design</th><th>Placement</th><th class="num">List price</th></tr></thead><tbody>' +
                p.rows.map(function (r) {
                    var s = r.s;
                    var extras = r.extras.map(function (x) { return esc(x.label); }).join(', ');
                    return '<tr><td>' + (r.i + 1) + '</td><td><b>' + esc(s.role) + '</b><div class="mzfb-review-sub">' + (is3d(s) ? '3D illuminated storefront' : s.size + ' cm' + (sizeName(s.size) ? ' ' + esc(sizeName(s.size)) : '') + ' LED neon') + (s.hang ? ' · hanging on metal chain' : s.extra ? ' · extra' : '') + '</div></td>' +
                        '<td>' + designText(s) + (is3d(s) ? '' : '<div class="mzfb-review-sub">' + colourText(s) + (boardText(s) ? ' · ' + esc(boardText(s)) : '') + (extras ? ' · ' + extras : '') + '</div>') + '</td>' +
                        '<td>' + esc(placeText(s)) + '</td><td class="num">' + (r.quote ? 'Quote' : money(r.list)) + '</td></tr>';
                }).join('') + '</tbody></table></div>';

            if (orderExtras.length) {
                html += '<div class="mzfb-section-title">Extras for the whole bundle</div>' + orderExtras.map(function (x) {
                    return '<label class="mzfb-check"><input type="checkbox" data-order-extra="' + esc(x.id) + '"' + (st.orderExtras[x.id] ? ' checked' : '') + '><span>' + esc(x.label) + ' <b>' + extraLabel(x) + '</b>' + (x.description ? '<small>' + esc(x.description) + '</small>' : '') + '</span></label>';
                }).join('');
            }

            html += '<table class="mzfb-table" style="margin-top:12px"><tbody>' +
                '<tr><td>List price</td><td class="num">' + money(p.subtotal) + '</td></tr>' +
                (p.discount > 0 ? '<tr class="mzfb-save-row"><td>Bulk discount</td><td class="num">-' + moneyDiff(p.subtotal, p.total) + '</td></tr>' : '') +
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
                '<div class="mzfb-row mzfb-row--save"><span>Bulk discount' + (t ? ' (' + p.pct + '%' + (p.rateTier ? ' · ' + esc(p.rateTier.name) + ' rate' : '') + ')' : '') + '</span><span>-' + moneyDiff(p.subtotal, p.total) + '</span></div>' +
                '<div class="mzfb-row mzfb-row--total"><span>Total</span><span>' + money(p.total) + '</span></div>' +
                (p.quote3d ? '<div class="mzfb-quote-note">+ 3D storefront hero sign: custom quote</div>' : '') +
                (p.quoteExtras.length ? '<div class="mzfb-quote-note">+ ' + esc(p.quoteExtras.join(', ')) + ': quote</div>' : '') +
                (S.priceNote ? '<div class="mzfb-note">' + esc(S.priceNote) + '</div>' : '') + '</div>';
            var idx = t ? tiers.indexOf(t) : -1;
            // Next bigger bundle that still gives a better rate than the one in effect.
            var next = idx > -1 ? tiers.slice(idx + 1).find(function (x) { return x.discount > p.pct; }) || null : null;
            if (t && volumeOn) {
                // Volume mode: the next rate is reached by adding signs, whatever the bundle.
                var goal = tiers.filter(function (x) { return x.discount > p.pct && x.slots.length > st.signs.length; })
                    .sort(function (a, b) { return a.slots.length - b.slots.length || b.discount - a.discount; })[0] || null;
                next = null;
                if (goal) {
                    var need = goal.slots.length - st.signs.length;
                    var canAdd = extraEnabled && countOf('extra') < S.extraSignsMax;
                    var bigger = tiers.slice(idx + 1).find(function (x) { return x.slots.length >= goal.slots.length; });
                    var btn = st.removed.length ? '<button type="button" class="mzfb-btn mzfb-btn--gold" data-restore-signs>Put back removed signs →</button>'
                        : canAdd ? '<button type="button" class="mzfb-btn mzfb-btn--gold" data-add-extra>+ Add an extra sign</button>'
                        : bigger ? '<button type="button" class="mzfb-btn mzfb-btn--gold" data-upgrade="' + esc(bigger.key) + '">Upgrade to ' + esc(bigger.name) + ' →</button>' : '';
                    html += '<div class="mzfb-upsell"><b>Add ' + need + ' more sign' + (need > 1 ? 's' : '') + '</b> and every sign gets <b>' + goal.discount + '% off</b> (' + esc(goal.name) + ' rate) instead of ' + p.pct + '%.' +
                        (btn ? '<br>' + btn : '') + '</div>';
                }
            }
            if (next && t) {
                var nd = defaultTotals(next);
                var slotCount = st.signs.filter(function (s) { return !s.extra; }).length;
                var perNow = p.total / Math.max(1, st.signs.length);
                var perNext = nd.total / next.slots.length;
                var more = next.slots.length - slotCount;
                html += '<div class="mzfb-upsell"><b>Upgrade to ' + esc(next.name) + '</b>: ' + next.slots.length + ' signs' + (more > 0 ? ' (+' + more + ')' : '') + ' and <b>' + next.discount + '% off</b> instead of ' + p.pct + '%. ' +
                    (perNext < perNow ? 'Lower price per sign: ' + money(perNext) + ' vs ' + money(perNow) + '.' : 'Bigger signs and a bigger saving.') +
                    '<br><button type="button" class="mzfb-btn mzfb-btn--gold" data-upgrade="' + esc(next.key) + '">Upgrade to ' + esc(next.name) + ' →</button></div>';
            }
            box.innerHTML = html;
            q('[data-mbar-t]').textContent = t ? t.name + ' · ' + st.signs.length + ' signs · ' + p.pct + '% off' : 'Choose a bundle';
            q('[data-mbar-p]').textContent = money(p.total);
            var nextStep = steps[steps.indexOf(st.step) + 1];
            var mbBtn = q('[data-mbar-next]');
            mbBtn.textContent = nextStep ? 'Continue →' : 'Finish ↓';
            mbBtn.disabled = st.step === 'select' && !st.tier;
            q('[data-restart]').classList.toggle('mzfb-hidden', !st.tier);
            renderLive();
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
                var sym = showsSymbol(s) ? symbolOf(s) : null;
                if (sym) parts.push('Symbol: ' + sym.n + ' (' + ({ left: 'left of text', right: 'right of text', above: 'above text' }[s.symbolPos] || 'left of text') + ')');
                var c = colourOf(s);
                parts.push('Colour: ' + (c ? c.n : 'as shown'));
                if (boardText(s)) parts.push(boardText(s) + (boardPrice(s) > 0 ? ' (' + money(boardPrice(s)) + ')' : ''));
                if (s.hang) parts.push('Hanging on a metal chain');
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
            var hangCount = countOf('hang');
            var extraCount = st.signs.length - slotCount - hangCount;
            props['Bundle'] = t.name + ' · ' + slotCount + ' signs' + (extraCount ? ' + ' + extraCount + ' extra' : '') + (hangCount ? ' + ' + hangCount + ' hanging' : '') + ' · ' + p.pct + '% off' + (p.rateTier ? ' (' + p.rateTier.name + ' rate for ' + st.signs.length + ' signs)' : '') + (st.removed.length ? ' · ' + st.removed.length + ' bundle sign' + (st.removed.length > 1 ? 's' : '') + ' removed' : '');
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
                if (p.discount > 0) props['Bulk Discount'] = '-' + moneyDiff(p.subtotal, p.total);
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

        // makeProps: builds the cart properties once Shopify's current price of the bundle is known.
        async function addBundleToCart(p, makeProps) {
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
            if (await refreshCurrency(proxyData.variantId, p.total)) renderSummary();
            var props = typeof makeProps === 'function' ? makeProps() : makeProps;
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
                    await addBundleToCart(p, function () { return buildProperties(p, false); });
                    finish('cart', p);
                } else if (mode === 'cart_quote3d') {
                    setSubmitText('Sending 3D quote request…');
                    var heroProps = buildProperties(p, true);
                    await sendQuote([{ title: '3D Illuminated Storefront hero sign — ' + t.name + ' bundle (price to be confirmed)', price: 0, properties: heroProps }], p, mode);
                    setSubmitText('Syncing price…');
                    await addBundleToCart(p, function () { return buildProperties(p, false); });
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
            st.removed = [];
            st.active = 0;
            st.done = null;
            st.quoteOpen = false;
            st.orderExtras = {};
            st.wallPicked = false;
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
                if (countOf('extra') >= S.extraSignsMax) return;
                var n = countOf('extra') + 1;
                st.signs.push(newSign(null, true, n));
                st.active = st.signs.length - 1;
                if (st.step !== 'signs') { go('signs'); return; }
                renderSigns(); renderSummary(); saveDraft();
                return;
            }
            if (el.hasAttribute('data-restore-signs')) {
                var rt = tierObj();
                if (!rt || !st.removed.length) return;
                var first = -1;
                st.removed.slice().sort(function (a, b) { return a - b; }).forEach(function (i) {
                    if (!rt.slots[i]) return;
                    var ns = newSign(rt.slots[i], false);
                    ns.slot = i;
                    // Back in its place among the bundle signs (extras stay last).
                    var at = st.signs.findIndex(function (x) { return x.extra || (typeof x.slot === 'number' && x.slot > i); });
                    if (at < 0) at = st.signs.length;
                    st.signs.splice(at, 0, ns);
                    if (first < 0 || at < first) first = at;
                });
                st.removed = [];
                st.active = Math.max(0, first);
                if (st.step !== 'signs') { go('signs'); return; }
                renderSigns(); renderSummary(); saveDraft();
                return;
            }
            if (el.hasAttribute('data-remove-sign') && s && canRemoveSign(s)) {
                if (typeof s.slot === 'number') st.removed.push(s.slot);
                st.signs.splice(st.active, 1);
                st.active = Math.max(0, Math.min(st.active, st.signs.length - 1));
                renderSigns(); renderSummary(); saveDraft();
                return;
            }
            if (el.hasAttribute('data-add-hang')) {
                if (countOf('hang') >= hangMax) return;
                st.signs.push(newHang(countOf('hang') + 1));
                st.active = st.signs.length - 1;
                renderSigns(); renderSummary(); saveDraft();
                return;
            }
            if (el.hasAttribute('data-wall')) {
                st.wall = Number(el.getAttribute('data-wall'));
                st.wallPicked = true;
                qa('[data-wall]').forEach(function (b) { b.classList.toggle('is-on', b === el); });
                renderPreview(); saveDraft();
                return;
            }
            if (el.hasAttribute('data-lights')) { st.lightsOff = !st.lightsOff; renderPreview(); saveDraft(); return; }
            if (el.hasAttribute('data-sym-more')) { st.symMore = !st.symMore; renderEditor(); return; }
            if (el.hasAttribute('data-remove-extra') && s && s.extra) {
                st.signs.splice(st.active, 1);
                renumberExtras();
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
            if (el.hasAttribute('data-idea')) {
                s.text = el.getAttribute('data-idea').slice(0, S.maxTextLength || 40);
                s.mode = 'text';
                if (s.colour < 0) s.colour = 0;
                var ik = el.getAttribute('data-idea-sym');
                if (ik && NEON_SYMBOLS[ik]) s.symbol = { k: ik };
                changed = true;
            }
            if (el.hasAttribute('data-sym')) {
                var sv = el.getAttribute('data-sym');
                if (!sv) s.symbol = null;
                else if (sv.indexOf('b:') === 0 && NEON_SYMBOLS[sv.slice(2)]) s.symbol = { k: sv.slice(2) };
                else if (sv.indexOf('q:') === 0 && storeSyms[Number(sv.slice(2))]) s.symbol = { u: storeSyms[Number(sv.slice(2))].u, n: storeSyms[Number(sv.slice(2))].n };
                changed = true;
            }
            if (el.hasAttribute('data-sympos')) { s.symbolPos = el.getAttribute('data-sympos'); changed = true; }
            if (el.hasAttribute('data-board')) { var bs = boardStyles[Number(el.getAttribute('data-board'))]; if (bs) { s.board = bs.n; changed = true; } }
            if (el.hasAttribute('data-bcolour')) { var bc = boardColours[Number(el.getAttribute('data-bcolour'))]; if (bc) { s.boardColour = bc.n; changed = true; } }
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

        // The preview sizes the sign from its own width: redraw after the window is resized.
        var resizeTimer = null;
        window.addEventListener('resize', function () {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(function () {
                if (st.step === 'signs') renderPreview();
                if (st.step === 'select') fitTierPrices(q('[data-tiers]'));
            }, 150);
        });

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
                '<div class="mzfl-hero__visual' + (heroImage ? ' has-image' : '') + (!heroImage && !L.neonLine1 && !L.neonLine2 && !L.neonLine3 ? ' is-empty' : '') + '"' + (heroImage ? ' style="background-image:url(\'' + esc(heroImage) + '\')"' : '') + '>' +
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
                html += secHeading(L.tiersTitle, uid + '-tiers') +
                    '<div class="mzfb-tiers mzfl-tiergrid">' + D.tiers.map(function (t, i) {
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
            fitTierPrices(root.querySelector('.mzfl-tiergrid'));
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
