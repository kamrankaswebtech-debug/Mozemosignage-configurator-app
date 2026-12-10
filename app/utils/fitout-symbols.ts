// Fitout Bundle Configurator — built-in neon symbols (24×24 line art, stroke = currentColor).
// Shown next to the wording in the live preview ("coffee cup + But First, Coffee").
// The storefront has the same set in extensions/.../assets/fitout-bundle-configurator.js
// (NEON_SYMBOLS / SYMBOLS_BY_ICON) — keep both lists in sync when adding a symbol.

import { FITOUT_ICONS } from "./fitout-icons";

// Symbols drawn only for the neon preview. Symbols that reuse a business icon are added below.
const OWN: Record<string, [string, string]> = {
    bean: ["Coffee bean", '<path d="M15.9 4.4c2.9 1.7 3.4 6.4 1 10.5s-6.8 6-9.8 4.3-3.4-6.4-1-10.5 6.8-6 9.8-4.3z"/><path d="M15.9 4.4c-1.5 2.6.3 5.3-1.6 8.5s-5.2 3.4-7.2 6.8"/>'],
    cupcake: ["Cupcake", '<path d="M6 12h12l-1.6 8H7.6z"/><path d="M6 12a3 3 0 0 1 1.5-5.6 4.5 4.5 0 0 1 9 0A3 3 0 0 1 18 12"/><path d="M10 12l.5 8M14 12l-.5 8"/>'],
    cake: ["Cake", '<path d="M4 21h16M5 21v-7h14v7"/><path d="M5 17c1.5 1 2.5 1 3.5 0s2.5-1 3.5 0 2.5 1 3.5 0 2.5-1 3.5 0"/><path d="M8 14v-3M12 14v-3M16 14v-3"/><path d="M8 8.5c-.6-.7 0-1.5 0-2.5M12 8.5c-.6-.7 0-1.5 0-2.5M16 8.5c-.6-.7 0-1.5 0-2.5"/>'],
    donut: ["Donut", '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M7 8.5l1 .6M15.5 6.8l-.4 1M17 13.5l-1 .3M9 16.5l.6-.8"/>'],
    icecream: ["Ice cream", '<path d="M8 11l4 10 4-10"/><path d="M7.5 11a4.5 4.5 0 1 1 9 0z"/>'],
    pizza: ["Pizza slice", '<path d="M12 21 3.5 5.5a15 15 0 0 1 17 0z"/><path d="M5 8.2a12 12 0 0 1 14 0"/><circle cx="10" cy="11" r="1"/><circle cx="14" cy="13.5" r="1"/><circle cx="12" cy="17" r=".8"/>'],
    burger: ["Burger", '<path d="M4 10c0-3.3 3.6-6 8-6s8 2.7 8 6z"/><path d="M3 13.5c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0"/><path d="M4 17h16v1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>'],
    beer: ["Beer mug", '<path d="M6 8h10v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M16 11h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2"/><path d="M6 8a2.5 2.5 0 0 1 1.5-4.5 3 3 0 0 1 5.3-.5A2.5 2.5 0 0 1 16 5.5V8"/><path d="M9.5 12v5M12.5 12v5"/>'],
    wine: ["Wine glass", '<path d="M8 3h8v5a4 4 0 0 1-8 0z"/><path d="M12 12v9M8.5 21h7"/><path d="M8 6.5h8"/>'],
    flag: ["Chequered flag", '<path d="M5 21V3"/><path d="M5 4h14v10H5"/><path d="M9.7 4v10M14.3 4v10M5 9h14"/><path d="M5 4h4.7v5H5zM14.3 4H19v5h-4.7zM9.7 9h4.6v5H9.7z"/>'],
    wheel: ["Wheel", '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5"/><path d="M12 6.5v4M12 13.5v4M6.5 12h4M13.5 12h4"/>'],
    speedo: ["Speedometer", '<path d="M4.2 17a9 9 0 1 1 15.6 0"/><path d="m12 14 4-5"/><circle cx="12" cy="14" r="1.5"/><path d="M6 12h1M12 6v1M18 12h-1M7.8 7.8l.7.7"/>'],
    kettlebell: ["Kettlebell", '<path d="M8.5 9.5V7a3.5 3.5 0 0 1 7 0v2.5"/><circle cx="12" cy="14.5" r="6.5"/>'],
    pulse: ["Heartbeat", '<path d="M3 12h4l2-5 4 10 2-5h6"/>'],
    comb: ["Comb", '<path d="M4 9h16v3H4z"/><path d="M6 12v6M9 12v6M12 12v6M15 12v6M18 12v6"/>'],
    mustache: ["Moustache", '<path d="M12 12c-1.5-2-4-3-6-1.5-1 .8-1.5 2-2.5 2 1 2 4 3 6 1.5 1-.8 2-1.3 2.5-2zM12 12c1.5-2 4-3 6-1.5 1 .8 1.5 2 2.5 2-1 2-4 3-6 1.5-1-.8-2-1.3-2.5-2z"/>'],
    lips: ["Lips", '<path d="M3 12c2-3 4.5-4.5 6.5-3.2.9.6 1.7.6 2.5.1.8.5 1.6.5 2.5-.1C16.5 7.5 19 9 21 12c-2.5 3.5-5.5 5-9 5s-6.5-1.5-9-5z"/><path d="M3 12h18"/>'],
    hanger: ["Clothes hanger", '<path d="M12 7.5a2 2 0 1 1 2-2c0 1.2-2 1.5-2 3L3 15a1.2 1.2 0 0 0 .7 2h16.6a1.2 1.2 0 0 0 .7-2l-9-6.5"/>'],
    headphones: ["Headphones", '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>'],
    mic: ["Microphone", '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'],
    key: ["Key", '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l2 2M18.5 4.5l2 2"/>'],
    tooth: ["Tooth", '<path d="M7 3.5c-2.5 0-4 2-4 4.5 0 3 1.5 4.5 2 7.5.4 2.6 1 5 2.5 5s1.7-3 2.5-5c.4-1 1.6-1 2 0 .8 2 1 5 2.5 5s2.1-2.4 2.5-5c.5-3 2-4.5 2-7.5 0-2.5-1.5-4.5-4-4.5-2 0-3 1-5 1s-3-1-5-1z"/>'],
    paw: ["Paw print", '<circle cx="7" cy="9" r="1.8"/><circle cx="11" cy="6" r="1.8"/><circle cx="15.5" cy="6.5" r="1.8"/><circle cx="18.5" cy="10.5" r="1.8"/><path d="M8 17.5c0-2.5 2-5 4.5-5s4.5 2.5 4.5 4.5c0 2-1.5 3-3 2.5-1-.3-2-.3-3 0-1.5.5-3 0-3-2z"/>'],
    smile: ["Smiley", '<circle cx="12" cy="12" r="9"/><path d="M8 14.5a5 5 0 0 0 8 0"/><path d="M9 9.5v.5M15 9.5v.5"/>'],
    sun: ["Sun", '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'],
    moon: ["Moon", '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'],
    arrow: ["Arrow", '<path d="M3 12h16M14 6l6 6-6 6"/>'],
    book: ["Book", '<path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5z"/><path d="M12 6v13.5"/>'],
    bubbles: ["Soap bubbles", '<circle cx="9" cy="14.5" r="5.5"/><circle cx="17" cy="7.5" r="3.2"/><circle cx="18" cy="17" r="2.2"/><path d="M6.2 12.8a3 3 0 0 1 2.6-2"/>'],
    shirt: ["T-shirt", '<path d="M9 3.5 4 6l1.8 4.2L8 9.4V20.5h8V9.4l2.2.8L20 6l-5-2.5a3 3 0 0 1-6 0z"/>'],
    sock: ["Sock", '<path d="M9 3h6.5v9.5l3 3a3.1 3.1 0 0 1-4.4 4.4l-5-5A2.4 2.4 0 0 1 8.4 13.2V3.6z"/><path d="M8.6 6.5h6.9"/>'],
    ball: ["Ball", '<circle cx="12" cy="12" r="9"/><path d="m12 7.5 4 2.9-1.5 4.7h-5L8 10.4z"/><path d="M12 3v4.5M16 10.4l4.5-1.5M14.5 15.1l2.8 3.8M9.5 15.1l-2.8 3.8M8 10.4 3.5 8.9"/>'],
};

// Business icons that also work as neon symbols, with a neon-specific label.
const FROM_ICONS: Record<string, string> = {
    coffee: "Coffee cup", restaurant: "Knife & fork", bar: "Cocktail", gym: "Dumbbell", retail: "Shopping bag",
    salon: "Scissors", hotel: "Bed", creative: "Paint palette", music: "Music note", car: "Car", carwash: "Water drop", laundry: "Washing machine",
    medical: "Medical cross", wellness: "Leaf", gaming: "Game controller", rings: "Rings", celebration: "Party popper",
    house: "House", school: "Graduation cap", flower: "Flower", trophy: "Trophy", camera: "Camera", bulb: "Light bulb",
    heart: "Heart", star: "Star", sparkle: "Sparkle", tag: "Price tag", crown: "Crown", bolt: "Lightning bolt",
    diamond: "Diamond", tools: "Wrench", laptop: "Laptop", pen: "Pencil",
};

export const NEON_SYMBOLS: Record<string, { label: string; svg: string }> = {};
Object.keys(FROM_ICONS).forEach((k) => {
    if (FITOUT_ICONS[k]) NEON_SYMBOLS[k] = { label: FROM_ICONS[k], svg: FITOUT_ICONS[k].svg };
});
Object.keys(OWN).forEach((k) => {
    NEON_SYMBOLS[k] = { label: OWN[k][0], svg: OWN[k][1] };
});
export const NEON_SYMBOL_KEYS = Object.keys(NEON_SYMBOLS);

// Recommended symbols per business icon, used when a business type has no symbols picked in Admin.
export const SYMBOLS_BY_ICON: Record<string, string[]> = {
    coffee: ["coffee", "bean", "cupcake", "cake", "donut", "heart"],
    restaurant: ["restaurant", "burger", "pizza", "wine", "heart", "star"],
    bar: ["bar", "beer", "wine", "music", "star", "moon"],
    gym: ["gym", "kettlebell", "bolt", "pulse", "trophy", "star"],
    retail: ["retail", "hanger", "tag", "heart", "sparkle", "star"],
    store: ["star", "heart", "sparkle", "arrow", "bolt", "smile"],
    salon: ["salon", "comb", "lips", "mustache", "heart", "sparkle"],
    hotel: ["hotel", "key", "moon", "star", "crown", "wine"],
    office: ["bulb", "laptop", "bolt", "star", "arrow", "sparkle"],
    creative: ["creative", "pen", "heart", "star", "sparkle", "crown"],
    music: ["music", "headphones", "mic", "star", "bolt", "moon"],
    car: ["car", "flag", "wheel", "tools", "speedo", "bolt"],
    carwash: ["carwash", "car", "sparkle", "wheel", "flag", "star"],
    laundry: ["laundry", "bubbles", "shirt", "sock", "hanger", "sparkle"],
    medical: ["medical", "tooth", "heart", "pulse", "smile", "wellness"],
    wellness: ["wellness", "heart", "moon", "sun", "sparkle", "smile"],
    gaming: ["gaming", "bolt", "headphones", "star", "crown", "trophy"],
    rings: ["rings", "heart", "sparkle", "wine", "celebration", "diamond"],
    celebration: ["celebration", "star", "heart", "wine", "music", "sparkle"],
    house: ["house", "key", "heart", "star", "sun", "sparkle"],
    school: ["school", "book", "bulb", "pen", "star", "trophy"],
    flower: ["flower", "heart", "wellness", "sparkle", "sun", "star"],
    trophy: ["trophy", "ball", "star", "flag", "bolt", "crown"],
    building: ["star", "arrow", "key", "sparkle", "crown", "bolt"],
};
export const DEFAULT_SYMBOLS = ["star", "heart", "sparkle", "bolt", "crown", "arrow"];

export function defaultSymbolsFor(iconKey: string): string[] {
    return (SYMBOLS_BY_ICON[iconKey] || DEFAULT_SYMBOLS).slice();
}

// Keeps only known symbol keys (unique, max 12). An empty list means "automatic".
export function normalizeSymbolKeys(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const out: string[] = [];
    raw.forEach((k) => {
        const v = typeof k === "string" ? k.trim() : "";
        if (v && NEON_SYMBOLS[v] && !out.includes(v)) out.push(v);
    });
    return out.slice(0, 12);
}

export function neonSymbolSvg(key: string, size = 22): string {
    const sym = NEON_SYMBOLS[key] || NEON_SYMBOLS.star;
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${sym.svg}</svg>`;
}
