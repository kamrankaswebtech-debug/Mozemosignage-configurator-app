// Fitout Bundle Configurator — business-type line icons (24×24, stroke = currentColor).
// The storefront has the same set in extensions/.../assets/fitout-bundle-configurator.js
// (FITOUT_ICONS) — keep both lists in sync when adding an icon.

export const FITOUT_ICONS: Record<string, { label: string; svg: string }> = {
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

export const FITOUT_ICON_KEYS = Object.keys(FITOUT_ICONS);

// Old configs stored emoji; map them to the matching line icon.
const EMOJI_TO_ICON: Record<string, string> = {
    "☕": "coffee", "🍔": "restaurant", "🍸": "bar", "🏋️": "gym", "🏋": "gym", "🛍️": "retail", "🛍": "retail", "✂️": "salon", "✂": "salon",
    "🏨": "hotel", "💼": "office", "🎨": "creative", "🎧": "music", "🚗": "car", "🧽": "carwash", "🧺": "laundry", "🦷": "medical", "🎮": "gaming",
    "💍": "rings", "🏠": "house", "🎓": "school", "💐": "flower", "🏆": "trophy", "🏢": "building", "✨": "sparkle", "🏪": "store",
};

// Best icon for a business name (used when no icon has been chosen).
export function guessFitoutIcon(name: string): string {
    const n = String(name || "").toLowerCase();
    const rules: [RegExp, string][] = [
        [/laundr|dry ?clean|wash ?(and|&) ?fold/, "laundry"], [/car ?wash|detailing/, "carwash"], [/auto|cars?|dealer|mechanic|vehicle/, "car"], [/caf|coffee|bakery|bakeries/, "coffee"],
        [/restaurant|takeaway|food|pizza|burger|dining/, "restaurant"], [/salon|barber|nail|beauty|hair|lash/, "salon"], [/bars?|pub|brewer|cocktail|wine/, "bar"],
        [/gym|fitness|yoga|pilates/, "gym"], [/hotel|accommodation|motel|resort/, "hotel"], [/office|cowork|corporate/, "office"],
        [/gaming|esport|games?/, "gaming"], [/night|music|dj|live/, "music"], [/sport|club/, "trophy"], [/tattoo|creative|art|design/, "creative"],
        [/medical|clinic|dental|health/, "medical"], [/wellness|spa|massage/, "wellness"], [/wedding|event|venue|party/, "rings"], [/real estate|home|property/, "house"],
        [/school|education|universit|learning/, "school"], [/florist|flower|gift/, "flower"], [/building|commercial/, "building"],
        [/retail|boutique|fashion|clothing|shop|store/, "retail"],
    ];
    const hit = rules.find(([re]) => re.test(n));
    return hit ? hit[1] : "store";
}

// A valid icon key for a stored value (icon key, legacy emoji or empty).
export function resolveFitoutIcon(value: unknown, name: string): string {
    const v = typeof value === "string" ? value.trim() : "";
    if (v && FITOUT_ICONS[v]) return v;
    if (v && EMOJI_TO_ICON[v]) return EMOJI_TO_ICON[v];
    return guessFitoutIcon(name);
}

export function fitoutIconSvg(key: string, size = 22): string {
    const icon = FITOUT_ICONS[key] || FITOUT_ICONS.store;
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon.svg}</svg>`;
}
