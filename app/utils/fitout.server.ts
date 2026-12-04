// Fitout Bundle Configurator — server helpers: config storage (app-data metafield), quote
// e-mails (Resend, same as the installation e-mails) and Shopify draft orders for quotes.
import { Resend } from "resend";
import {
    DEFAULT_FITOUT_CONFIG,
    normalizeFitoutConfig,
    normalizeSection,
    validateFitoutConfig,
    type FitoutConfig,
    type FitoutSection,
} from "./fitout-config";

export const FITOUT_NAMESPACE = "mozemo_fitout";
export const FITOUT_KEY = "config";
const JSON_LIMIT_BYTES = 128 * 1024; // Shopify limit for a json metafield value

type AdminClient = { graphql: (query: string, options?: any) => Promise<Response> };

// Reads the saved configuration (or the document defaults when nothing is saved yet).
export async function loadFitoutConfig(admin: AdminClient): Promise<{ config: FitoutConfig; saved: boolean; installationId: string; raw: unknown }> {
    const response = await admin.graphql(
        `#graphql
    query FitoutConfig($namespace: String!, $key: String!) {
      currentAppInstallation { id metafield(namespace: $namespace, key: $key) { value } }
    }`,
        { variables: { namespace: FITOUT_NAMESPACE, key: FITOUT_KEY } },
    );
    const data: any = await response.json();
    const installation = data?.data?.currentAppInstallation;
    const value = installation?.metafield?.value;
    let parsed: any = null;
    if (value) {
        try { parsed = JSON.parse(value); } catch { parsed = null; }
    }
    return {
        config: parsed ? normalizeFitoutConfig(parsed) : normalizeFitoutConfig(DEFAULT_FITOUT_CONFIG),
        saved: !!parsed,
        installationId: installation?.id || "",
        raw: parsed,
    };
}

async function writeConfig(admin: AdminClient, installationId: string, config: FitoutConfig): Promise<string | null> {
    const value = JSON.stringify(config);
    if (new TextEncoder().encode(value).length > JSON_LIMIT_BYTES) {
        return "The configuration is too large (over 128 KB). Remove some business types, ideas or placements.";
    }
    const response = await admin.graphql(
        `#graphql
    mutation SaveFitoutConfig($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) { metafields { id } userErrors { field message } }
    }`,
        { variables: { metafields: [{ ownerId: installationId, namespace: FITOUT_NAMESPACE, key: FITOUT_KEY, type: "json", value }] } },
    );
    const data: any = await response.json();
    const errors = data?.data?.metafieldsSet?.userErrors;
    if (errors?.length) return errors[0].message;
    if (!data?.data?.metafieldsSet) return "Could not save the configuration. Please try again.";
    return null;
}

// Saves the given sections; everything else in the saved configuration is kept as it is.
// "settings" is merged field by field, so a page only changes the settings it shows.
export async function saveFitoutSections(
    admin: AdminClient,
    patch: Partial<Record<FitoutSection, unknown>>,
): Promise<{ error?: string; errors?: string[]; config?: FitoutConfig }> {
    const { config, installationId } = await loadFitoutConfig(admin);
    if (!installationId) return { error: "App installation not found." };
    const next: FitoutConfig = { ...config };
    (Object.keys(patch) as FitoutSection[]).forEach((section) => {
        const value = patch[section];
        if (value === undefined) return;
        if (section === "settings") {
            next.settings = normalizeSection("settings", { ...config.settings, ...(value as object) });
        } else {
            (next as any)[section] = normalizeSection(section, value);
        }
    });
    const errors = validateFitoutConfig(next);
    if (errors.length) return { error: errors[0], errors };
    const error = await writeConfig(admin, installationId, next);
    return error ? { error } : { config: next };
}

// First visit of the Admin pages: store the document defaults so the theme block can read them
// straight from Liquid (until then the storefront uses the app-proxy fallback). A config saved by
// an older version (e.g. emoji icons) is re-saved in the current shape.
export async function ensureFitoutConfigSaved(admin: AdminClient): Promise<void> {
    try {
        const { config, saved, installationId, raw } = await loadFitoutConfig(admin);
        if (!installationId) return;
        if (!saved || JSON.stringify(raw) !== JSON.stringify(config)) await writeConfig(admin, installationId, config);
    } catch (err) {
        console.error("Fitout: could not store the default configuration", err);
    }
}

// Shared Admin action: form field "patch" = JSON { section: value, ... }.
export async function handleFitoutSave(admin: AdminClient, request: Request) {
    const formData = await request.formData();
    let patch: any;
    try {
        patch = JSON.parse(String(formData.get("patch") || "{}"));
    } catch {
        return { error: "Invalid data" };
    }
    const allowed: FitoutSection[] = ["settings", "sizes", "tiers", "businesses", "extras", "landing"];
    const clean: Partial<Record<FitoutSection, unknown>> = {};
    allowed.forEach((key) => { if (patch && key in patch) clean[key] = patch[key]; });
    if (!Object.keys(clean).length) return { error: "Nothing to save" };
    const result = await saveFitoutSections(admin, clean);
    return result.error ? { error: result.error, errors: result.errors || [result.error] } : { success: true, config: result.config };
}

// ---- Collections (ready-made design products) -----------------------------------------------

export async function listCollections(admin: AdminClient): Promise<{ handle: string; title: string; count: number }[]> {
    try {
        const response = await admin.graphql(
            `#graphql
      query FitoutCollections { collections(first: 250, sortKey: TITLE) { nodes { handle title productsCount { count } } } }`,
        );
        const data: any = await response.json();
        return (data?.data?.collections?.nodes || []).map((c: any) => ({ handle: c.handle, title: c.title, count: c.productsCount?.count ?? 0 }));
    } catch (err) {
        console.error("Fitout: could not list collections", err);
        return [];
    }
}

// ---- Quotes ------------------------------------------------------------------------------------

export type QuoteContact = { name: string; email: string; phone: string; business: string; location: string; notes: string };
export type QuoteLine = { title: string; price: number; properties: { key: string; value: string }[] };

function escapeHtml(value: string): string {
    return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

function splitList(value: string): string[] {
    return String(value || "").split(/[,;\s]+/).map((v) => v.trim()).filter((v) => v.includes("@"));
}

// Creates an open draft order (Shopify Admin > Orders > Drafts). The team sets the final price
// and clicks "Send invoice"; the customer pays through the normal checkout. Needs the
// write_draft_orders scope — returns an error message (never throws) when it is not granted.
export async function createQuoteDraftOrder(
    admin: AdminClient,
    opts: { quoteId: string; contact: QuoteContact; lines: QuoteLine[]; currency: string; note: string },
): Promise<{ id?: string; name?: string; error?: string }> {
    try {
        const lineItems = opts.lines.map((line) => ({
            title: line.title.slice(0, 255),
            quantity: 1,
            originalUnitPriceWithCurrency: { amount: line.price.toFixed(2), currencyCode: opts.currency },
            requiresShipping: true,
            taxable: true,
            customAttributes: [
                ...line.properties
                    .filter((p) => p.key && p.value)
                    .slice(0, 80)
                    .map((p) => ({ key: p.key.slice(0, 255), value: p.value.slice(0, 2000) })),
                { key: "_fitout_quote_id", value: opts.quoteId },
            ],
        }));
        const response = await admin.graphql(
            `#graphql
      mutation FitoutQuoteDraft($input: DraftOrderInput!) {
        draftOrderCreate(input: $input) { draftOrder { id name } userErrors { field message } }
      }`,
            {
                variables: {
                    input: {
                        email: opts.contact.email,
                        note: opts.note.slice(0, 5000),
                        tags: ["fitout-quote"],
                        lineItems,
                    },
                },
            },
        );
        const data: any = await response.json();
        if (data?.errors) {
            const message = Array.isArray(data.errors) ? data.errors.map((e: any) => e.message).join("; ") : String(data.errors);
            return { error: message };
        }
        const result = data?.data?.draftOrderCreate;
        if (result?.userErrors?.length) return { error: result.userErrors[0].message };
        if (!result?.draftOrder) return { error: "Draft order was not created" };
        return { id: result.draftOrder.id, name: result.draftOrder.name };
    } catch (err: any) {
        // Usually: the write_draft_orders permission has not been approved yet.
        return { error: err?.message || String(err) };
    }
}

export async function getShopInfo(admin: AdminClient): Promise<{ currency: string; email: string; name: string }> {
    try {
        const response = await admin.graphql(`#graphql
      query FitoutShop { shop { currencyCode email name } }`);
        const data: any = await response.json();
        const shop = data?.data?.shop || {};
        return { currency: shop.currencyCode || "AUD", email: shop.email || "", name: shop.name || "" };
    } catch {
        return { currency: "AUD", email: "", name: "" };
    }
}

function rowsHtml(rows: [string, string][]): string {
    return (
        "<table cellpadding=\"6\" style=\"border-collapse:collapse;width:100%;max-width:640px\">" +
        rows
            .filter(([, v]) => v)
            .map(([k, v]) => {
                const value = /^https?:\/\//i.test(v)
                    ? "<a href=\"" + escapeHtml(v) + "\">Open file</a>"
                    : escapeHtml(v).replace(/\n/g, "<br>");
                return "<tr><td style=\"color:#666;border-bottom:1px solid #eee;vertical-align:top;width:34%\">" + escapeHtml(k) + "</td><td style=\"border-bottom:1px solid #eee\"><strong>" + value + "</strong></td></tr>";
            })
            .join("") +
        "</table>"
    );
}

async function sendEmail(to: string[], subject: string, html: string, replyTo?: string): Promise<boolean> {
    if (!to.length || !process.env.RESEND_API_KEY) return false;
    try {
        const resend = new Resend(process.env.RESEND_API_KEY);
        const result = await resend.emails.send({
            from: process.env.RESEND_FROM_EMAIL || "Mozemo Signage <onboarding@resend.dev>",
            to,
            subject,
            html,
            ...(replyTo ? { replyTo } : {}),
        });
        if (result.error) {
            console.error("Fitout quote: Resend rejected email", result.error);
            return false;
        }
        return true;
    } catch (err) {
        console.error("Fitout quote: email failed", err);
        return false;
    }
}

// E-mail to the store team (Admin setting "Quote notification e-mail", else the store e-mail).
export async function sendQuoteNotification(opts: {
    to: string;
    contact: QuoteContact;
    summary: string;
    total: string;
    properties: { key: string; value: string }[];
    draftOrderUrl?: string;
    appUrl?: string;
}): Promise<boolean> {
    const recipients = splitList(opts.to);
    const c = opts.contact;
    const html =
        "<div style=\"font-family:Arial,sans-serif;font-size:14px;color:#111\">" +
        "<h2 style=\"margin:0 0 12px\">New Fitout Bundle quote request</h2>" +
        rowsHtml([
            ["Name", c.name],
            ["Business", c.business],
            ["E-mail", c.email],
            ["Phone", c.phone],
            ["Location", c.location],
            ["Notes", c.notes],
            ["Bundle", opts.summary],
            ["Estimated total", opts.total],
        ]) +
        "<h3 style=\"margin:18px 0 8px\">Bundle details</h3>" +
        rowsHtml(opts.properties.map((p) => [p.key, p.value] as [string, string])) +
        (opts.draftOrderUrl ? "<p><a href=\"" + escapeHtml(opts.draftOrderUrl) + "\">Open the draft order in Shopify Admin</a> — set the final price and click “Send invoice”.</p>" : "") +
        (opts.appUrl ? "<p><a href=\"" + escapeHtml(opts.appUrl) + "\">View all quote requests in the app</a></p>" : "") +
        "<p style=\"color:#888\">— Mozemo Signage Configurator</p></div>";
    return sendEmail(recipients, "New Fitout quote request — " + opts.summary + " — " + (c.business || c.name), html, c.email);
}

// Confirmation to the customer.
export async function sendQuoteConfirmation(opts: {
    contact: QuoteContact;
    shopName: string;
    message: string;
    summary: string;
    total: string;
    properties: { key: string; value: string }[];
    replyTo?: string;
}): Promise<boolean> {
    const visible = opts.properties.filter((p) => !p.key.startsWith("_"));
    const html =
        "<div style=\"font-family:Arial,sans-serif;font-size:14px;color:#111\">" +
        "<h2 style=\"margin:0 0 12px\">We've received your quote request</h2>" +
        "<p>Hi " + escapeHtml(opts.contact.name) + ",</p>" +
        "<p>" + escapeHtml(opts.message) + "</p>" +
        rowsHtml([["Bundle", opts.summary], ["Estimated total", opts.total], ...visible.map((p) => [p.key, p.value] as [string, string])]) +
        "<p style=\"color:#888\">— " + escapeHtml(opts.shopName || "Mozemo Signage") + "</p></div>";
    return sendEmail([opts.contact.email], "Your neon fitout quote request — " + opts.summary, html, opts.replyTo);
}
