// Fitout Bundle Configurator — shared config shape, document defaults and validation.
// Used by the Admin pages (browser + server) and by fitout.server.ts. No server-only imports here.
//
// The whole configuration is ONE JSON value stored in an app-data metafield
// (AppInstallation, namespace "mozemo_fitout", key "config"). The theme block reads it in Liquid
// through the `app` object; the app proxy (/apps/neon-pricing/fitout-config) serves the same data
// as a fallback. No metaobject definition is used (the store is at the 32-definition cap).
import { FITOUT_ICONS, resolveFitoutIcon } from "./fitout-icons";
import { normalizeSymbolKeys } from "./fitout-symbols";

export type FitoutSize = { cm: number; label: string; price: number };
export type FitoutSlot = { role: string; sizes: number[]; def: number; hero: boolean };
export type FitoutTier = {
    key: string;
    name: string;
    kind: string;
    colour: string;
    discount: number;
    badge: string;
    description: string;
    enabled: boolean;
    slots: FitoutSlot[];
    icon: string; // line-icon key shown on the tier card
    features: string[]; // bullet points on the tier card
};
export type FitoutBusiness = {
    key: string;
    name: string;
    icon: string; // line-icon key (see fitout-icons.ts)
    iconUrl: string; // optional custom icon image (https), shown instead of the line icon
    typical: string;
    tier: string;
    placements: string[];
    ideas: string[];
    symbols: string[]; // neon symbol keys (fitout-symbols.ts) suggested next to the wording; empty = automatic
    collection: string;
    designs: FitoutDesign[];
    enabled: boolean;
};
export type FitoutExtra = {
    id: string;
    label: string;
    description: string;
    scope: "sign" | "order";
    type: "price" | "free" | "quote";
    price: number;
    discountable: boolean;
    preselected: boolean;
    enabled: boolean;
};
// A product picked in Admin as a ready-made design (snapshot; the storefront refreshes it).
export type FitoutDesign = { id: string; handle: string; title: string; image: string };
export type FitoutLibrary = { label: string; handle: string; designs: FitoutDesign[] };
export type FitoutSettings = {
    heading: string;
    subheading: string;
    priceNote: string;
    showBusinessStep: boolean;
    discountOnUpgrades: boolean;
    volumeDiscount: boolean; // bulk discount set by the total number of signs only (bundle + extra + hanging); bundle signs removable
    colourSurcharge: boolean;
    extraSignsEnabled: boolean;
    extraSignsMax: number;
    extraSignsDiscount: "tier" | "none" | "custom";
    extraSignsPercent: number;
    extraSignSizes: number[];
    allowReadyMade: boolean;
    allowText: boolean;
    allowUpload: boolean;
    designLibraries: FitoutLibrary[];
    genericPlacements: string[];
    genericIdeas: string[];
    maxTextLength: number;
    heroLedLabel: string;
    heroLedText: string;
    hero3dEnabled: boolean;
    hero3dLabel: string;
    hero3dText: string;
    heroQuoteMode: "quote_all" | "cart_plus_quote";
    quoteForAll: boolean;
    quoteButtonLabel: string;
    createDraftOrder: boolean;
    notifyEmail: string;
    customerEmail: boolean;
    quoteSuccess: string;
    confirmations: string[];
    // Live preview + sign options (same data as the Neon configurator: Neon Signs Admin)
    previewWallpapers: boolean;
    backboardOptions: boolean;
    backboardPricing: boolean;
    symbolsEnabled: boolean;
    storeSymbols: boolean;
    // OPEN / CLOSED sign hanging on a metal chain, available with every bundle
    hangingEnabled: boolean;
    hangingLabel: string;
    hangingText: string;
    hangingSize: number;
    hangingMax: number;
    hangingWordings: string[];
};
export type FitoutLandingItem = { icon: string; title: string; text: string };
// Texts / lists of the Bulk Bundles landing page (block layout "Landing page").
export type FitoutLanding = {
    eyebrow: string;
    title1: string;
    title2: string;
    text: string;
    primaryLabel: string;
    primaryUrl: string;
    secondaryLabel: string;
    secondaryUrl: string;
    neonLine1: string;
    neonLine2: string;
    neonLine3: string;
    showPerfectFor: boolean;
    perfectForTitle: string;
    showFeatures: boolean;
    features: FitoutLandingItem[];
    tiersTitle: string;
    tierButton: string;
    showBusinesses: boolean;
    businessesTitle: string;
    businessCount: number;
    moreLabel: string;
    showIncluded: boolean;
    includedTitle: string;
    included: FitoutLandingItem[];
    showSizes: boolean;
    sizesTitle: string;
    showHeroOptions: boolean;
    heroOptionsTitle: string;
};
export type FitoutConfig = {
    version: number;
    settings: FitoutSettings;
    sizes: FitoutSize[];
    tiers: FitoutTier[];
    businesses: FitoutBusiness[];
    extras: FitoutExtra[];
    landing: FitoutLanding;
};
export type FitoutSection = "settings" | "sizes" | "tiers" | "businesses" | "extras" | "landing";

// ---- Defaults: the supplied pricing guide (AUD) --------------------------------------------

const DEFAULT_SIZES: FitoutSize[] = [
    { cm: 40, label: "Small", price: 299 },
    { cm: 60, label: "Medium", price: 399 },
    { cm: 80, label: "Regular", price: 499 },
    { cm: 100, label: "Large", price: 599 },
    { cm: 125, label: "Extra Large", price: 699 },
    { cm: 150, label: "Jumbo", price: 799 },
    { cm: 175, label: "Super Jumbo", price: 899 },
    { cm: 200, label: "Mega", price: 999 },
    { cm: 250, label: "Giant", price: 1199 },
    { cm: 300, label: "Ultra Giant", price: 1399 },
];

const slot = (role: string, sizes: number[], def: number, hero = false): FitoutSlot => ({ role, sizes, def, hero });

const BASE_TIERS: Omit<FitoutTier, "icon" | "features">[] = [
    {
        key: "bronze", name: "Bronze", kind: "Starter", colour: "#e08a4f", discount: 5, badge: "", enabled: true,
        description: "A main logo plus a feature sign — perfect for small shops and studios.",
        slots: [slot("Main logo", [60, 80], 60), slot("Feature sign", [40, 60], 40)],
    },
    {
        key: "silver", name: "Silver", kind: "Business", colour: "#cfd6e4", discount: 10, badge: "", enabled: true,
        description: "Logo, feature wall and a promotional sign for a complete small fitout.",
        slots: [slot("Main logo", [80, 100], 80), slot("Feature wall", [60, 80], 60), slot("Promotional sign", [40, 60], 40)],
    },
    {
        key: "gold", name: "Gold", kind: "Professional", colour: "#ffc23a", discount: 15, badge: "Most popular", enabled: true,
        description: "Four signs that brand every key area of your venue.",
        slots: [
            slot("Main logo", [100, 125], 100),
            slot("Feature wall", [80, 100], 80),
            slot("Photo / customer feature", [80, 100], 80),
            slot("Secondary brand / promo", [60, 80], 60),
        ],
    },
    {
        key: "platinum", name: "Platinum", kind: "Premium fitout", colour: "#a9bfe0", discount: 20, badge: "", enabled: true,
        description: "Five large signs for premium venues, hotels and showrooms.",
        slots: [
            slot("Main logo", [125, 150], 125),
            slot("Main feature wall", [100, 125], 100),
            slot("Reception feature", [100, 125], 100),
            slot("Customer zone", [80, 100], 80),
            slot("Customer zone", [60, 80], 60),
        ],
    },
    {
        key: "diamond", name: "Diamond", kind: "Ultimate commercial", colour: "#4db8ff", discount: 25, badge: "Best value", enabled: true,
        description: "A statement hero sign plus five signs — the complete commercial fitout.",
        slots: [
            slot("Hero sign", [175, 200, 250, 300], 200, true),
            slot("Main logo", [100, 125, 150], 100),
            slot("Feature wall", [100, 125, 150], 100),
            slot("Customer zone", [80, 100], 80),
            slot("Customer zone", [60, 80], 80),
            slot("Promo / decor sign", [60, 80], 60),
        ],
    },
];

const TIER_CARD: Record<string, { icon: string; features: string[] }> = {
    bronze: { icon: "rank1", features: ["Perfect for small shops & studios", "Logo sign + 1 feature sign"] },
    silver: { icon: "rank2", features: ["Stronger brand presence", "Logo + feature + promo sign"] },
    gold: { icon: "rank3", features: ["A fully branded venue", "Logo sign + 3 feature signs"] },
    platinum: { icon: "rank4", features: ["Signage across multiple areas", "Logo sign + 4 feature signs"] },
    diamond: { icon: "rank5", features: ["Complete commercial branding", "Hero statement sign + 5 signs"] },
};
const DEFAULT_TIERS: FitoutTier[] = BASE_TIERS.map((t) => ({ ...t, ...(TIER_CARD[t.key] || { icon: "star", features: [] }) }));

const biz = (icon: string, name: string, tier: string, typical: string, placements: string[], ideas: string[]): FitoutBusiness => ({
    key: slugify(name),
    name,
    icon,
    iconUrl: "",
    typical,
    tier,
    placements,
    ideas,
    symbols: [],
    collection: "",
    designs: [],
    enabled: true,
});

const DEFAULT_BUSINESSES: FitoutBusiness[] = [
    biz("coffee", "Cafés, coffee & bakeries", "gold", "3 to 5 signs", ["Main logo behind counter", "Feature / photo wall", "Coffee or dessert slogan", "Front window / entrance", "Counter / order area"], ["But First, Coffee", "Coffee & Chill", "Espresso Yourself", "Life Is Sweet", "Freshly Baked", "Open"]),
    biz("restaurant", "Restaurants & takeaways", "gold", "3 to 6 signs", ["Main logo", "Dining / photo feature", "Bar or ordering counter", "Signature food / drink feature", "Entrance / window"], ["Good Food Good Mood", "Eat Drink Repeat", "Made With Love", "Let's Eat", "Grab a Bite"]),
    biz("bar", "Bars, pubs & breweries", "platinum", "4 to 8 signs", ["Venue logo", "Bar-back feature", "Cocktail / taproom feature", "Entrance", "Lounge / photo wall"], ["Cheers", "Cocktail Hour", "Good Times Only", "After Hours", "Craft & Culture"]),
    biz("gym", "Gyms & fitness studios", "gold", "4 to 7 signs", ["Reception logo", "Main workout feature wall", "Motivational slogan", "Weights / cardio zone", "Studio room"], ["Beast Mode", "No Pain No Gain", "Stronger Every Day", "Just Breathe", "Find Your Balance"]),
    biz("retail", "Retail stores & boutiques", "silver", "3 to 6 signs", ["Main store logo", "Shopfront / window", "Checkout", "Feature wall", "New arrivals / promotion"], ["Good Things Inside", "Stay Stylish", "Shop Small", "New Arrivals", "Be Your Own Icon"]),
    biz("salon", "Beauty salons, barbers & nails", "silver", "3 to 5 signs", ["Reception logo", "Feature / photo wall", "Mirror / styling station", "Window / entrance"], ["Good Hair Day", "Hello Gorgeous", "Beauty Bar", "Self Love Club", "Stay Sharp"]),
    biz("hotel", "Hotels & accommodation", "platinum", "4 to 7 signs", ["Reception / lobby logo", "Lobby feature", "Bar / restaurant / lounge", "Guest common area", "Pool / courtyard"], ["Stay Awhile", "Check In & Chill", "Welcome Home", "Relax & Unwind"]),
    biz("office", "Offices & coworking", "silver", "2 to 5 signs", ["Reception company logo", "Brand statement wall", "Meeting room", "Staff breakout / kitchen"], ["Work Hard Dream Big", "Make It Happen", "Think Big", "Innovation Starts Here"]),
    biz("creative", "Tattoo & creative studios", "gold", "3 to 5 signs", ["Main studio logo", "Reception / waiting area", "Creative workspace", "Window / entrance"], ["Stay True", "Art Is Forever", "Tattoo Studio"]),
    biz("music", "Nightclubs & live music", "diamond", "5 to 10 signs", ["Venue logo / entrance", "Bar", "DJ booth / stage", "Dancefloor", "VIP lounge"], ["Let's Party", "Good Vibes Only", "Dance All Night", "VIP"]),
    biz("car", "Automotive shops & dealerships", "platinum", "3 to 6 signs", ["Business logo", "Reception / customer lounge", "Vehicle display / workshop", "Service counter", "Showroom feature"], ["Drive Your Dreams", "Built Not Bought", "Driven By Passion", "Service Centre"]),
    biz("carwash", "Car washes & detailing", "gold", "3 to 5 signs", ["Business logo", "Wash / detailing bay", "Customer waiting area", "Entrance / drive-in"], ["Wash & Shine", "Clean Machines", "Detailing Studio", "Ceramic Coating"]),
    biz("medical", "Medical & wellness clinics", "silver", "2 to 4 signs", ["Clinic logo at reception", "Waiting-room brand feature", "Consultation / wellness area"], ["Smile More", "Your Health Matters", "Feel Good, Live Well", "Wellness Starts Here"]),
    biz("gaming", "Gaming & esports", "platinum", "4 to 8 signs", ["Venue logo", "Gaming station / team zone", "Tournament area", "Streaming background", "Lounge / snack counter"], ["Game On", "Level Up", "Play to Win", "Game Over"]),
    biz("rings", "Event & wedding venues", "platinum", "4 to 8 signs", ["Welcome / logo sign", "Photo backdrop", "Bar / service area", "Dancefloor / stage", "Function-room entrance"], ["Better Together", "Let's Celebrate", "Happily Ever After", "Forever Starts Here"]),
    biz("house", "Real estate & display homes", "gold", "2 to 5 signs", ["Agency / development logo", "Reception / sales counter", "Display-home feature", "Consultation area"], ["Home Sweet Home", "Find Your Place", "Your Next Chapter"]),
    biz("school", "Schools & education", "gold", "3 to 6 signs", ["Organisation logo", "Student lounge", "Library / learning area", "Collaboration space"], ["Dream Big", "Never Stop Learning", "Knowledge Is Power"]),
    biz("flower", "Florists & gift shops", "bronze", "2 to 4 signs", ["Main shop logo", "Feature / photo wall", "Window display", "Seasonal / promo sign"], ["Let Love Bloom", "Bloom Baby Bloom", "Flowers Make People Happy"]),
    biz("trophy", "Sports & community clubs", "gold", "3 to 7 signs", ["Club logo", "Reception", "Sports viewing / social area", "Bar / member lounge", "Photo wall"], ["Play Hard", "One Team One Dream", "Game Day", "Champions Are Made Here"]),
    biz("laundry", "Laundromats & dry cleaners", "silver", "2 to 4 signs", ["Main logo / shopfront", "Front window / entrance", "Washer & dryer feature wall", "Folding / waiting area", "Service counter / price board"], ["Wash & Fold", "Laundry Day", "Fresh & Clean", "Spin Cycle", "Open 24/7", "Self Service Laundry", "Clean Clothes Happy Vibes"]),
    biz("building", "Commercial buildings & other", "diamond", "3 to 7 signs", ["Building identification", "Lobby logo", "Entrance / façade", "Shared gym / pool", "Shared-space branding"], ["Welcome", "Premium Living", "Your New Beginning"]),
];

// Extras ship switched OFF: set the real prices in Admin, then enable them (no wrong price goes live).
const DEFAULT_EXTRAS: FitoutExtra[] = [
    { id: "remote", label: "Remote control & dimmer", description: "Adjust brightness and on/off from a remote.", scope: "sign", type: "price", price: 0, discountable: false, preselected: false, enabled: false },
    { id: "backboard", label: "Coloured / black backboard", description: "Instead of the standard clear acrylic backboard.", scope: "sign", type: "price", price: 0, discountable: false, preselected: false, enabled: false },
    { id: "outdoor", label: "Outdoor / waterproof rating", description: "Sealed for outdoor or wet areas.", scope: "sign", type: "price", price: 0, discountable: false, preselected: false, enabled: false },
    { id: "installation", label: "Professional installation", description: "Our team installs every sign. We confirm the price after reviewing your premises.", scope: "order", type: "quote", price: 0, discountable: false, preselected: false, enabled: false },
    { id: "delivery", label: "Delivery & insured shipping", description: "Fixed delivery fee for the whole bundle.", scope: "order", type: "price", price: 0, discountable: false, preselected: false, enabled: false },
];

const DEFAULT_SETTINGS: FitoutSettings = {
    heading: "Build your Neon Fitout Bundle",
    subheading: "Pick your business, choose a bundle, then design every sign. Your price and bulk discount update as you go.",
    priceNote: "GST (where applicable) and shipping are confirmed at checkout.",
    showBusinessStep: true,
    discountOnUpgrades: true,
    volumeDiscount: true,
    colourSurcharge: false,
    extraSignsEnabled: true,
    extraSignsMax: 4,
    extraSignsDiscount: "tier",
    extraSignsPercent: 0,
    extraSignSizes: [40, 60, 80, 100, 125, 150],
    allowReadyMade: true,
    allowText: true,
    allowUpload: true,
    designLibraries: [],
    genericPlacements: ["Main logo wall", "Feature wall", "Reception", "Window / entrance", "Counter", "Photo wall"],
    genericIdeas: ["Good Vibes Only", "Welcome", "Open", "Your Logo Here"],
    maxTextLength: 40,
    heroLedLabel: "Option A · Oversized LED Neon",
    heroLedText: "175 to 300 cm, priced from the list with your bundle discount.",
    hero3dEnabled: true,
    hero3dLabel: "Option B · 3D Illuminated Storefront",
    hero3dText: "Fabricated 3D lettering. Custom quoted after we review your artwork.",
    heroQuoteMode: "quote_all",
    quoteForAll: true,
    quoteButtonLabel: "Request a formal quote instead",
    createDraftOrder: true,
    notifyEmail: "",
    customerEmail: true,
    quoteSuccess: "Thank you! Your quote request has been sent. Our team will review your bundle and email you a quote within 1–2 business days.",
    confirmations: [
        "I understand final artwork, sizes and colours are confirmed with me before manufacturing.",
    ],
    previewWallpapers: true,
    backboardOptions: true,
    backboardPricing: true,
    symbolsEnabled: true,
    storeSymbols: true,
    hangingEnabled: true,
    hangingLabel: "OPEN / CLOSED hanging sign",
    hangingText: "Hangs on a metal chain in your front window or door. Made in our smallest size.",
    hangingSize: 40,
    hangingMax: 2,
    hangingWordings: ["OPEN", "CLOSED", "WE'RE OPEN", "COME IN, WE'RE OPEN"],
};

const item = (icon: string, title: string, text = ""): FitoutLandingItem => ({ icon, title, text });
const DEFAULT_LANDING: FitoutLanding = {
    eyebrow: "Commercial & business signage",
    title1: "Neon Fitout",
    title2: "Bundles",
    text: "Complete signage packages designed for your business. More signs. Bigger impact. Better value.",
    primaryLabel: "Get a custom quote",
    primaryUrl: "",
    secondaryLabel: "Explore designs",
    secondaryUrl: "",
    neonLine1: "Your Brand",
    neonLine2: "Your space",
    neonLine3: "Your impact",
    showPerfectFor: true,
    perfectForTitle: "Perfect for",
    showFeatures: true,
    features: [
        item("tag", "Bulk discounts", "The more you choose, the more you save."),
        item("pen", "Fully customisable", "Your logo, colours, fonts and designs."),
        item("bolt", "Fast turnaround", "Priority production for business orders."),
        item("shield", "Premium quality", "Built to last with industry-leading materials."),
        item("headset", "24/7 customer support", "Always here to help."),
        item("star", "5 star business", "Trusted by Australian businesses."),
        item("trophy", "Award winning", "Recognised for quality and service."),
        item("heart", "Passion & pride", "We take passion and pride in every sign we create."),
    ],
    tiersTitle: "Choose your neon fitout bundle",
    tierButton: "Customise bundle",
    showBusinesses: true,
    businessesTitle: "Bundles for every business",
    businessCount: 9,
    moreLabel: "More industries",
    showIncluded: true,
    includedTitle: "What's included in every bundle",
    included: [item("tools", "Custom designs"), item("creative", "Choice of colours"), item("layers", "Premium materials"), item("shield", "1 year warranty")],
    showSizes: true,
    sizesTitle: "LED neon sign size & price reference",
    showHeroOptions: true,
    heroOptionsTitle: "Diamond hero sign options",
};

export const DEFAULT_FITOUT_CONFIG: FitoutConfig = {
    version: 1,
    settings: DEFAULT_SETTINGS,
    sizes: DEFAULT_SIZES,
    tiers: DEFAULT_TIERS,
    businesses: DEFAULT_BUSINESSES,
    extras: DEFAULT_EXTRAS,
    landing: DEFAULT_LANDING,
};

export function defaultSection<K extends FitoutSection>(section: K): FitoutConfig[K] {
    return clone(DEFAULT_FITOUT_CONFIG[section]);
}

// ---- Normalisation ---------------------------------------------------------------------------

export function slugify(value: string): string {
    return String(value || "")
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40);
}

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
}

const str = (v: unknown, fallback = "", max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : fallback);
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const num = (v: unknown, fallback: number, min = 0, max = 1_000_000) => {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const money = (v: unknown, fallback = 0) => Math.round(num(v, fallback, 0, 1_000_000) * 100) / 100;
const strList = (v: unknown, fallback: string[], maxItems = 40, maxLen = 120) =>
    Array.isArray(v) ? v.map((x) => str(x, "", maxLen)).filter(Boolean).slice(0, maxItems) : fallback.slice();
const numList = (v: unknown, fallback: number[]) =>
    Array.isArray(v)
        ? Array.from(new Set(v.map((x) => num(x, NaN, 1, 10000)).filter((x) => Number.isFinite(x)))).sort((a, b) => a - b)
        : fallback.slice();
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
    options.includes(v as T) ? (v as T) : fallback;
const hex = (v: unknown, fallback: string) => (typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim() : fallback);

function uniqueKey(base: string, used: Set<string>, fallback: string): string {
    let key = slugify(base) || fallback;
    let n = 2;
    while (used.has(key)) key = (slugify(base) || fallback) + "-" + n++;
    used.add(key);
    return key;
}

export function normalizeDesigns(raw: any): FitoutDesign[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    return raw
        .map((d: any) => ({
            id: str(d?.id, "", 80),
            handle: str(d?.handle, "", 255).toLowerCase(),
            title: str(d?.title, "", 120),
            image: str(d?.image, "", 600).startsWith("https://") ? str(d?.image, "", 600) : "",
        }))
        .filter((d: FitoutDesign) => d.handle && !seen.has(d.handle) && !!seen.add(d.handle))
        .slice(0, 80);
}

export function normalizeSettings(raw: any): FitoutSettings {
    const d = DEFAULT_SETTINGS;
    const r = raw && typeof raw === "object" ? raw : {};
    return {
        heading: str(r.heading, d.heading, 120),
        subheading: str(r.subheading, d.subheading, 400),
        priceNote: str(r.priceNote, d.priceNote, 300),
        showBusinessStep: bool(r.showBusinessStep, d.showBusinessStep),
        discountOnUpgrades: bool(r.discountOnUpgrades, d.discountOnUpgrades),
        volumeDiscount: bool(r.volumeDiscount, d.volumeDiscount),
        colourSurcharge: bool(r.colourSurcharge, d.colourSurcharge),
        extraSignsEnabled: bool(r.extraSignsEnabled, d.extraSignsEnabled),
        extraSignsMax: Math.round(num(r.extraSignsMax, d.extraSignsMax, 0, 20)),
        extraSignsDiscount: oneOf(r.extraSignsDiscount, ["tier", "none", "custom"] as const, d.extraSignsDiscount),
        extraSignsPercent: num(r.extraSignsPercent, d.extraSignsPercent, 0, 90),
        extraSignSizes: numList(r.extraSignSizes, d.extraSignSizes),
        allowReadyMade: bool(r.allowReadyMade, d.allowReadyMade),
        allowText: bool(r.allowText, d.allowText),
        allowUpload: bool(r.allowUpload, d.allowUpload),
        designLibraries: Array.isArray(r.designLibraries)
            ? r.designLibraries
                .map((l: any) => ({ label: str(l?.label, "", 60), handle: str(l?.handle, "", 255).toLowerCase(), designs: normalizeDesigns(l?.designs) }))
                .filter((l: FitoutLibrary) => l.handle || l.designs.length)
                .slice(0, 12)
            : d.designLibraries.slice(),
        genericPlacements: strList(r.genericPlacements, d.genericPlacements),
        genericIdeas: strList(r.genericIdeas, d.genericIdeas),
        maxTextLength: Math.round(num(r.maxTextLength, d.maxTextLength, 5, 200)),
        heroLedLabel: str(r.heroLedLabel, d.heroLedLabel, 120),
        heroLedText: str(r.heroLedText, d.heroLedText, 300),
        hero3dEnabled: bool(r.hero3dEnabled, d.hero3dEnabled),
        hero3dLabel: str(r.hero3dLabel, d.hero3dLabel, 120),
        hero3dText: str(r.hero3dText, d.hero3dText, 300),
        heroQuoteMode: oneOf(r.heroQuoteMode, ["quote_all", "cart_plus_quote"] as const, d.heroQuoteMode),
        quoteForAll: bool(r.quoteForAll, d.quoteForAll),
        quoteButtonLabel: str(r.quoteButtonLabel, d.quoteButtonLabel, 80),
        createDraftOrder: bool(r.createDraftOrder, d.createDraftOrder),
        notifyEmail: str(r.notifyEmail, d.notifyEmail, 300),
        customerEmail: bool(r.customerEmail, d.customerEmail),
        quoteSuccess: str(r.quoteSuccess, d.quoteSuccess, 500),
        confirmations: strList(r.confirmations, d.confirmations, 5, 300),
        previewWallpapers: bool(r.previewWallpapers, d.previewWallpapers),
        backboardOptions: bool(r.backboardOptions, d.backboardOptions),
        backboardPricing: bool(r.backboardPricing, d.backboardPricing),
        symbolsEnabled: bool(r.symbolsEnabled, d.symbolsEnabled),
        storeSymbols: bool(r.storeSymbols, d.storeSymbols),
        hangingEnabled: bool(r.hangingEnabled, d.hangingEnabled),
        hangingLabel: str(r.hangingLabel, d.hangingLabel, 80) || d.hangingLabel,
        hangingText: str(r.hangingText, d.hangingText, 300),
        hangingSize: Math.round(num(r.hangingSize, d.hangingSize, 1, 10000)),
        hangingMax: Math.round(num(r.hangingMax, d.hangingMax, 0, 6)),
        hangingWordings: strList(r.hangingWordings, d.hangingWordings, 8, 40),
    };
}

export function normalizeSizes(raw: any): FitoutSize[] {
    if (!Array.isArray(raw)) return clone(DEFAULT_SIZES);
    const seen = new Set<number>();
    return raw
        .map((s: any) => ({ cm: Math.round(num(s?.cm, 0, 0, 10000)), label: str(s?.label, "", 40), price: money(s?.price) }))
        .filter((s: FitoutSize) => s.cm > 0 && !seen.has(s.cm) && seen.add(s.cm))
        .sort((a: FitoutSize, b: FitoutSize) => a.cm - b.cm)
        .slice(0, 60);
}

export function normalizeTiers(raw: any): FitoutTier[] {
    if (!Array.isArray(raw)) return clone(DEFAULT_TIERS);
    const used = new Set<string>();
    return raw.slice(0, 12).map((t: any, i: number) => {
        const name = str(t?.name, "Bundle " + (i + 1), 40) || "Bundle " + (i + 1);
        const slots: FitoutSlot[] = (Array.isArray(t?.slots) ? t.slots : []).slice(0, 20).map((s: any, j: number) => {
            const sizes = numList(s?.sizes, []);
            const def = num(s?.def, sizes[0] || 0, 0, 10000);
            return {
                role: str(s?.role, "Sign " + (j + 1), 60) || "Sign " + (j + 1),
                sizes,
                def: sizes.includes(def) ? def : sizes[0] || 0,
                hero: bool(s?.hero, false),
            };
        });
        return {
            key: uniqueKey(str(t?.key, "", 40) || name, used, "tier-" + (i + 1)),
            name,
            kind: str(t?.kind, "", 40),
            colour: hex(t?.colour, "#ff1f9d"),
            discount: num(t?.discount, 0, 0, 90),
            badge: str(t?.badge, "", 30),
            description: str(t?.description, "", 300),
            enabled: bool(t?.enabled, true),
            slots,
            icon: FITOUT_ICONS[str(t?.icon, "", 40)] ? str(t?.icon, "", 40) : (TIER_CARD[slugify(name)]?.icon || "star"),
            features: Array.isArray(t?.features) ? strList(t.features, [], 6, 80) : (TIER_CARD[slugify(name)]?.features || []).slice(),
        };
    });
}

export function normalizeBusinesses(raw: any): FitoutBusiness[] {
    if (!Array.isArray(raw)) return clone(DEFAULT_BUSINESSES);
    const used = new Set<string>();
    return raw.slice(0, 60).map((b: any, i: number) => {
        const name = str(b?.name, "Business " + (i + 1), 60) || "Business " + (i + 1);
        return {
            key: uniqueKey(str(b?.key, "", 40) || name, used, "business-" + (i + 1)),
            name,
            icon: resolveFitoutIcon(b?.icon, name),
            iconUrl: str(b?.iconUrl, "", 500).startsWith("https://") ? str(b?.iconUrl, "", 500) : "",
            typical: str(b?.typical, "", 40),
            tier: str(b?.tier, "", 40),
            placements: strList(b?.placements, [], 12, 80),
            ideas: strList(b?.ideas, [], 20, 60),
            symbols: normalizeSymbolKeys(b?.symbols),
            collection: str(b?.collection, "", 255).toLowerCase(),
            designs: normalizeDesigns(b?.designs),
            enabled: bool(b?.enabled, true),
        };
    });
}

export function normalizeExtras(raw: any): FitoutExtra[] {
    if (!Array.isArray(raw)) return clone(DEFAULT_EXTRAS);
    const used = new Set<string>();
    return raw.slice(0, 30).map((e: any, i: number) => {
        const label = str(e?.label, "Extra " + (i + 1), 80) || "Extra " + (i + 1);
        return {
            id: uniqueKey(str(e?.id, "", 40) || label, used, "extra-" + (i + 1)),
            label,
            description: str(e?.description, "", 200),
            scope: oneOf(e?.scope, ["sign", "order"] as const, "sign"),
            type: oneOf(e?.type, ["price", "free", "quote"] as const, "price"),
            price: money(e?.price),
            discountable: bool(e?.discountable, false),
            preselected: bool(e?.preselected, false),
            enabled: bool(e?.enabled, true),
        };
    });
}

function normalizeItems(raw: any, fallback: FitoutLandingItem[], max: number): FitoutLandingItem[] {
    if (!Array.isArray(raw)) return clone(fallback);
    return raw
        .map((x: any) => ({
            icon: FITOUT_ICONS[str(x?.icon, "", 40)] ? str(x?.icon, "", 40) : "star",
            title: str(x?.title, "", 60),
            text: str(x?.text, "", 160),
        }))
        .filter((x: FitoutLandingItem) => x.title)
        .slice(0, max);
}

// Links: a store path ("/pages/...") or an https URL; anything else is dropped.
const link = (v: unknown) => {
    const u = str(v, "", 500);
    return u.startsWith("/") || u.startsWith("https://") || u.startsWith("#") ? u : "";
};

export function normalizeLanding(raw: any): FitoutLanding {
    const d = DEFAULT_LANDING;
    const r = raw && typeof raw === "object" ? raw : {};
    return {
        eyebrow: str(r.eyebrow, d.eyebrow, 80),
        title1: str(r.title1, d.title1, 60),
        title2: str(r.title2, d.title2, 60),
        text: str(r.text, d.text, 300),
        primaryLabel: str(r.primaryLabel, d.primaryLabel, 40),
        primaryUrl: link(r.primaryUrl),
        secondaryLabel: str(r.secondaryLabel, d.secondaryLabel, 40),
        secondaryUrl: link(r.secondaryUrl),
        neonLine1: str(r.neonLine1, d.neonLine1, 40),
        neonLine2: str(r.neonLine2, d.neonLine2, 40),
        neonLine3: str(r.neonLine3, d.neonLine3, 40),
        showPerfectFor: bool(r.showPerfectFor, d.showPerfectFor),
        perfectForTitle: str(r.perfectForTitle, d.perfectForTitle, 40),
        showFeatures: bool(r.showFeatures, d.showFeatures),
        features: normalizeItems(r.features, d.features, 12),
        tiersTitle: str(r.tiersTitle, d.tiersTitle, 80),
        tierButton: str(r.tierButton, d.tierButton, 40),
        showBusinesses: bool(r.showBusinesses, d.showBusinesses),
        businessesTitle: str(r.businessesTitle, d.businessesTitle, 60),
        businessCount: Math.round(num(r.businessCount, d.businessCount, 1, 30)),
        moreLabel: str(r.moreLabel, d.moreLabel, 40),
        showIncluded: bool(r.showIncluded, d.showIncluded),
        includedTitle: str(r.includedTitle, d.includedTitle, 60),
        included: normalizeItems(r.included, d.included, 8),
        showSizes: bool(r.showSizes, d.showSizes),
        sizesTitle: str(r.sizesTitle, d.sizesTitle, 80),
        showHeroOptions: bool(r.showHeroOptions, d.showHeroOptions),
        heroOptionsTitle: str(r.heroOptionsTitle, d.heroOptionsTitle, 60),
    };
}

export function normalizeFitoutConfig(raw: any): FitoutConfig {
    const r = raw && typeof raw === "object" ? raw : {};
    return {
        version: 1,
        settings: normalizeSettings(r.settings),
        sizes: normalizeSizes(r.sizes),
        tiers: normalizeTiers(r.tiers),
        businesses: normalizeBusinesses(r.businesses),
        extras: normalizeExtras(r.extras),
        landing: normalizeLanding(r.landing),
    };
}

export function normalizeSection(section: FitoutSection, raw: any): any {
    switch (section) {
        case "settings": return normalizeSettings(raw);
        case "sizes": return normalizeSizes(raw);
        case "tiers": return normalizeTiers(raw);
        case "businesses": return normalizeBusinesses(raw);
        case "extras": return normalizeExtras(raw);
        case "landing": return normalizeLanding(raw);
    }
}

// Problems that would break the storefront (shown in Admin; the save is refused).
export function validateFitoutConfig(config: FitoutConfig): string[] {
    const errors: string[] = [];
    const priced = new Set(config.sizes.filter((s) => s.price > 0).map((s) => s.cm));
    if (!config.sizes.length) errors.push("Add at least one sign size with a price.");
    config.tiers.forEach((t) => {
        if (!t.enabled) return;
        if (!t.slots.length) errors.push(`${t.name}: add at least one sign.`);
        t.slots.forEach((s, i) => {
            if (!s.sizes.length) errors.push(`${t.name}, sign ${i + 1} (${s.role}): choose at least one allowed size.`);
            const missing = s.sizes.filter((cm) => !priced.has(cm));
            if (missing.length) errors.push(`${t.name}, sign ${i + 1} (${s.role}): ${missing.join(", ")} cm has no price in "Sizes & Pricing".`);
        });
        if (t.slots.filter((s) => s.hero).length > 1) errors.push(`${t.name}: only one sign can be the hero sign.`);
    });
    if (config.settings.extraSignsEnabled) {
        const missing = config.settings.extraSignSizes.filter((cm) => !priced.has(cm));
        if (missing.length) errors.push(`Extra signs: ${missing.join(", ")} cm has no price in "Sizes & Pricing".`);
        if (!config.settings.extraSignSizes.length) errors.push("Extra signs: choose at least one size, or switch extra signs off.");
    }
    return errors;
}
