// Automatic cleanup of the "Configuration = Config-<price>" variants that the pricing proxy
// (/apps/neon-pricing) creates for every new configured price (Neon, 3D, Lightbox, Bundles...).
//
// Why: every distinct configured price needs its own variant. Shopify allows 2048 variants per
// product, but the storefront product JSON (/products/<handle>.js), which the configurators use
// to confirm a new variant is ready, only returns the first 250. A product is therefore kept well
// below 250 variants so Add to Cart always stays fast.
//
// Safety rules (a variant that may still be in a customer's cart is never deleted):
// - Every time the proxy hands a variant to a customer, its lastUsedAt is refreshed.
// - A cleanup only starts when a product holds more than CLEANUP_TRIGGER variants, and then
//   removes the longest-unused variants first, down to CLEANUP_TARGET (plus anything unused
//   for STALE_MS).
// - A variant used within MIN_IDLE_MS is never deleted, the KEEP_RECENT most recently used
//   variants and the product's first variant are always kept, and nothing is ever deleted
//   when the app has no reliable usage data (untracked variants start their idle time now).
// - Variants are only deleted while no pricing request for that product is in progress, and
//   new pricing requests wait for the short delete step to finish, so a customer can never be
//   handed a variant that is being deleted.
// - Any failure simply skips the cleanup; it never affects the customer's Add to Cart.
// Orders are not affected by deleting a variant: Shopify keeps each order line's title, price
// and properties.
import prisma from "../db.server";

type AdminClient = { graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response> };
type SelectedOption = { name?: string | null; value?: string | null };
type ShopifyVariant = { id: string; position?: number | null; createdAt?: string | null; updatedAt?: string | null; selectedOptions?: SelectedOption[] | null };
type VariantsPage = { data?: { product?: { variants?: { pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }; nodes?: ShopifyVariant[] } | null } | null } };
type CountResult = { data?: { product?: { variantsCount?: { count?: number } | null } | null } };
type DeleteResult = { data?: { productVariantsBulkDelete?: { userErrors?: { code?: string; field?: string[]; message: string }[] } | null }; errors?: unknown };

const CONFIG_OPTION = "Configuration";
const CONFIG_PREFIX = "Config-";

const DAY_MS = 24 * 60 * 60 * 1000;
const CLEANUP_TRIGGER = 200; // start a cleanup once a product holds more variants than this
const CLEANUP_TARGET = 150; // ...and clean it down to this many
const KEEP_RECENT = 20; // the most recently used variants that are always kept
const STALE_MS = 30 * DAY_MS; // unused this long: always removed once a cleanup runs
const MIN_IDLE_MS = 3 * DAY_MS; // used within this window: never removed
const EMERGENCY_THRESHOLD = 2000; // close to Shopify's hard limit of 2048 variants per product
const EMERGENCY_MIN_IDLE_MS = 1 * DAY_MS;
const MAX_DELETE_PER_RUN = 250;
const DELETE_CHUNK = 100;
const COOLDOWN_MS = 10 * 60 * 1000; // at most one cleanup per product every 10 minutes
const DRAIN_LIMIT_MS = 10 * 1000; // how long a cleanup waits for running pricing requests
const REQUEST_WAIT_LIMIT_MS = 20 * 1000; // how long a pricing request waits for a delete step
const DB_TIMEOUT_MS = 4000;

// In-process coordination (the app runs as a single Render web service). The database
// re-check right before deleting covers requests handled by any other instance.
const runningCleanups = new Map<string, Promise<void>>();
const deleteGates = new Map<string, Promise<void>>();
const activeRequests = new Map<string, number>();
const nextCleanupAt = new Map<string, number>();
const trackingPausedUntil = new Map<string, number>();

const keyOf = (shop: string, productGid: string) => shop + "|" + productGid;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Timed out after " + ms + "ms")), ms);
        promise.then(
            (value) => { clearTimeout(timer); resolve(value); },
            (err) => { clearTimeout(timer); reject(err); },
        );
    });
}

function isConfigVariant(variant: ShopifyVariant): boolean {
    return (variant?.selectedOptions || []).some(
        (o) => o?.name === CONFIG_OPTION && String(o?.value || "").startsWith(CONFIG_PREFIX),
    );
}

function configPrice(variant: ShopifyVariant): string {
    const option = (variant?.selectedOptions || []).find((o) => o?.name === CONFIG_OPTION);
    return String(option?.value || "").slice(CONFIG_PREFIX.length);
}

const toTime = (value: string | null | undefined) => {
    const t = value ? new Date(value).getTime() : 0;
    return Number.isFinite(t) ? t : 0;
};

/**
 * Call at the start of every pricing request for a product. Waits while a cleanup is deleting
 * variants of that product, then registers the request. Always call the returned release
 * function (in a finally block) once the response is ready.
 */
export async function beginPricingRequest(shop: string | undefined, productGid: string): Promise<() => void> {
    if (!shop) return () => {};
    const key = keyOf(shop, productGid);
    const gate = deleteGates.get(key);
    if (gate) await Promise.race([gate, sleep(REQUEST_WAIT_LIMIT_MS)]);
    activeRequests.set(key, (activeRequests.get(key) || 0) + 1);
    let released = false;
    return () => {
        if (released) return;
        released = true;
        const left = (activeRequests.get(key) || 1) - 1;
        if (left > 0) activeRequests.set(key, left);
        else activeRequests.delete(key);
    };
}

/**
 * Records that a Config variant was just handed to a customer. Never throws. If the usage
 * cannot be saved, cleanups for that product are paused for MIN_IDLE_MS, so that variant
 * cannot be deleted while it may be in a cart.
 */
export async function recordVariantUse(shop: string | undefined, productGid: string, variantGid: string, price: string): Promise<void> {
    if (!shop || !variantGid) return;
    const now = new Date();
    try {
        await withTimeout(
            prisma.configVariantUsage.upsert({
                where: { shop_variantId: { shop, variantId: variantGid } },
                create: { shop, productId: productGid, variantId: variantGid, price, lastUsedAt: now },
                update: { productId: productGid, price, lastUsedAt: now },
            }),
            DB_TIMEOUT_MS,
        );
        return;
    } catch (err) {
        // Most likely two requests created the same row at the same moment: update instead.
        try {
            const result = await withTimeout(
                prisma.configVariantUsage.updateMany({
                    where: { shop, variantId: variantGid },
                    data: { productId: productGid, price, lastUsedAt: now },
                }),
                DB_TIMEOUT_MS,
            );
            if (result.count > 0) return;
        } catch {
            /* handled below */
        }
        console.error("Config variants: could not record variant use, cleanup paused for this product", variantGid, err);
        trackingPausedUntil.set(keyOf(shop, productGid), Date.now() + MIN_IDLE_MS);
    }
}

/**
 * Starts a background cleanup for a product when it may hold too many variants. Returns
 * immediately; it never delays or fails the customer's request.
 */
export function scheduleVariantCleanup(admin: AdminClient, shop: string | undefined, productGid: string): void {
    if (!shop) return;
    const key = keyOf(shop, productGid);
    const now = Date.now();
    if (runningCleanups.has(key) || now < (nextCleanupAt.get(key) || 0) || now < (trackingPausedUntil.get(key) || 0)) return;
    nextCleanupAt.set(key, now + COOLDOWN_MS);
    startCleanup(admin, shop, productGid, { emergency: false, ownRequests: 0 });
}

/**
 * Last-resort path when Shopify refuses to create a new variant: if the product is close to
 * Shopify's 2048-variant limit, removes variants unused for over a day (still never recently
 * used ones). Called from inside a pricing request (which counts as one running request).
 * Returns true when variants were deleted, so the caller can retry once.
 */
export async function freeVariantRoom(admin: AdminClient, shop: string | undefined, productGid: string): Promise<boolean> {
    if (!shop) return false;
    const key = keyOf(shop, productGid);
    if (Date.now() < (trackingPausedUntil.get(key) || 0)) return false;
    const running = runningCleanups.get(key);
    if (running) await Promise.race([running, sleep(REQUEST_WAIT_LIMIT_MS)]);
    if (runningCleanups.has(key)) return false;
    let deleted = 0;
    await startCleanup(admin, shop, productGid, { emergency: true, ownRequests: 1 }, (n) => { deleted = n; });
    return deleted > 0;
}

function startCleanup(
    admin: AdminClient,
    shop: string,
    productGid: string,
    opts: { emergency: boolean; ownRequests: number },
    onDone?: (deleted: number) => void,
): Promise<void> {
    const key = keyOf(shop, productGid);
    const job = (async () => {
        try {
            const deleted = await runCleanup(admin, shop, productGid, opts);
            onDone?.(deleted);
        } catch (err) {
            console.error("Config variants: cleanup failed (nothing else affected)", productGid, err);
        } finally {
            runningCleanups.delete(key);
        }
    })();
    runningCleanups.set(key, job);
    return job;
}

async function getVariantCount(admin: AdminClient, productGid: string): Promise<number | null> {
    const response = await admin.graphql(
        `#graphql
    query ConfigVariantCount($productId: ID!) {
      product(id: $productId) {
        variantsCount { count }
      }
    }`,
        { variables: { productId: productGid } },
    );
    const data = (await response.json()) as CountResult;
    const count = data?.data?.product?.variantsCount?.count;
    return typeof count === "number" ? count : null;
}

// Every variant of the product, or null if any page could not be read (never act on partial data).
async function listAllVariants(admin: AdminClient, productGid: string): Promise<ShopifyVariant[] | null> {
    const all: ShopifyVariant[] = [];
    let after: string | null = null;
    for (let page = 0; page < 12; page++) {
        const response: Response = await admin.graphql(
            `#graphql
      query ConfigVariantsPage($productId: ID!, $after: String) {
        product(id: $productId) {
          variants(first: 250, after: $after) {
            pageInfo { hasNextPage endCursor }
            nodes { id position createdAt updatedAt selectedOptions { name value } }
          }
        }
      }`,
            { variables: { productId: productGid, after } },
        );
        const data = (await response.json()) as VariantsPage;
        const conn = data?.data?.product?.variants;
        if (!conn || !Array.isArray(conn.nodes)) return null;
        all.push(...conn.nodes);
        if (!conn.pageInfo?.hasNextPage) return all;
        after = conn.pageInfo.endCursor ?? null;
    }
    return null;
}

async function deleteVariants(admin: AdminClient, productGid: string, ids: string[]): Promise<boolean> {
    const response = await admin.graphql(
        `#graphql
    mutation DeleteConfigVariants($productId: ID!, $variantsIds: [ID!]!) {
      productVariantsBulkDelete(productId: $productId, variantsIds: $variantsIds) {
        userErrors { code field message }
      }
    }`,
        { variables: { productId: productGid, variantsIds: ids } },
    );
    const data = (await response.json()) as DeleteResult;
    const result = data?.data?.productVariantsBulkDelete;
    if (!result || result.userErrors?.length) {
        console.error("Config variants: delete refused", productGid, result?.userErrors || data?.errors);
        return false;
    }
    return true;
}

// Returns how many variants were deleted.
async function runCleanup(
    admin: AdminClient,
    shop: string,
    productGid: string,
    opts: { emergency: boolean; ownRequests: number },
): Promise<number> {
    const key = keyOf(shop, productGid);
    const threshold = opts.emergency ? EMERGENCY_THRESHOLD : CLEANUP_TRIGGER;
    const minIdleMs = opts.emergency ? EMERGENCY_MIN_IDLE_MS : MIN_IDLE_MS;

    // 1. Cheap check first: most calls stop here.
    const count = await getVariantCount(admin, productGid);
    if (count === null || count <= threshold) return 0;

    // 2. Full picture of the product's variants.
    const variants = await listAllVariants(admin, productGid);
    if (!variants) return 0;
    const configVariants = variants.filter(isConfigVariant);
    if (!configVariants.length) return 0;

    // 3. Usage data. Variants the app has never seen (created before tracking started) are
    //    recorded as used now, so they only become removable after MIN_IDLE_MS.
    const nowDate = new Date();
    const known = await withTimeout(prisma.configVariantUsage.findMany({ where: { shop, productId: productGid } }), DB_TIMEOUT_MS);
    const knownIds = new Set(known.map((row) => row.variantId));
    const untracked = configVariants.filter((v) => !knownIds.has(v.id));
    if (untracked.length) {
        await withTimeout(
            prisma.configVariantUsage.createMany({
                data: untracked.map((v) => ({ shop, productId: productGid, variantId: v.id, price: configPrice(v), lastUsedAt: nowDate })),
                skipDuplicates: true,
            }),
            DB_TIMEOUT_MS,
        );
    }
    const rows = await withTimeout(prisma.configVariantUsage.findMany({ where: { shop, productId: productGid } }), DB_TIMEOUT_MS);
    const lastUsedById = new Map(rows.map((row) => [row.variantId, row.lastUsedAt.getTime()]));

    // Last activity of a variant: the newest of "handed to a customer", created and updated.
    const lastActive = (v: ShopifyVariant) => Math.max(lastUsedById.get(v.id) ?? nowDate.getTime(), toTime(v.createdAt), toTime(v.updatedAt));

    // 4. Pick variants to delete: longest unused first, never protected ones.
    const now = nowDate.getTime();
    const byRecentUse = [...configVariants].sort((a, b) => lastActive(b) - lastActive(a));
    const protectedIds = new Set<string>(byRecentUse.slice(0, KEEP_RECENT).map((v) => v.id));
    variants.forEach((v) => { if (v.position === 1) protectedIds.add(v.id); });

    const eligible = configVariants
        .filter((v) => !protectedIds.has(v.id) && now - lastActive(v) >= minIdleMs)
        .sort((a, b) => lastActive(a) - lastActive(b) || toTime(a.createdAt) - toTime(b.createdAt));
    const staleCount = eligible.filter((v) => now - lastActive(v) >= STALE_MS).length;
    const overTarget = Math.max(0, variants.length - CLEANUP_TARGET);
    const chosen = eligible.slice(0, Math.min(MAX_DELETE_PER_RUN, Math.max(staleCount, overTarget)));
    if (!chosen.length) return 0;

    // 5. Delete step: hold new pricing requests for this product, wait for running ones to
    //    finish, re-check usage, then delete.
    let openGate: () => void = () => {};
    deleteGates.set(key, new Promise<void>((resolve) => { openGate = resolve; }));
    let deleted = 0;
    try {
        const drainUntil = Date.now() + DRAIN_LIMIT_MS;
        while ((activeRequests.get(key) || 0) > opts.ownRequests) {
            if (Date.now() > drainUntil) return 0; // busy right now: try again on a later cleanup
            await sleep(100);
        }

        const fresh = await withTimeout(
            prisma.configVariantUsage.findMany({ where: { shop, variantId: { in: chosen.map((v) => v.id) } } }),
            DB_TIMEOUT_MS,
        );
        const recentlyUsed = new Set(fresh.filter((row) => Date.now() - row.lastUsedAt.getTime() < minIdleMs).map((row) => row.variantId));
        const finalIds = chosen.map((v) => v.id).filter((id) => !recentlyUsed.has(id));

        for (let i = 0; i < finalIds.length; i += DELETE_CHUNK) {
            const ids = finalIds.slice(i, i + DELETE_CHUNK);
            if (!(await deleteVariants(admin, productGid, ids))) break;
            deleted += ids.length;
            await withTimeout(prisma.configVariantUsage.deleteMany({ where: { shop, variantId: { in: ids } } }), DB_TIMEOUT_MS).catch(() => {});
        }
    } finally {
        deleteGates.delete(key);
        openGate();
    }

    // 6. Housekeeping: forget rows of variants that no longer exist (deleted by hand), but only
    //    old ones, so a variant created a moment ago is never forgotten.
    const existingIds = variants.map((v) => v.id);
    await withTimeout(
        prisma.configVariantUsage.deleteMany({
            where: { shop, productId: productGid, variantId: { notIn: existingIds }, lastUsedAt: { lt: new Date(now - MIN_IDLE_MS) } },
        }),
        DB_TIMEOUT_MS,
    ).catch(() => {});

    if (deleted) {
        console.log("Config variants: removed " + deleted + " unused variant(s) from " + productGid + " (" + variants.length + " before)" + (opts.emergency ? " [emergency]" : ""));
    }
    return deleted;
}
