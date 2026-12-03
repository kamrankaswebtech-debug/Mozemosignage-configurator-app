import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
    createQuoteDraftOrder,
    getShopInfo,
    loadFitoutConfig,
    sendQuoteConfirmation,
    sendQuoteNotification,
    type QuoteContact,
    type QuoteLine,
} from "../utils/fitout.server";

// POST /apps/neon-pricing/fitout-quote — a quote request from the Fitout Bundle Configurator.
// 1. saved in the app database (Bulk & Bundle Deals > Quote Requests),
// 2. a Shopify draft order is created (if enabled + permission granted),
// 3. the store team is e-mailed, and the customer gets a confirmation (if enabled).
// Steps 2 and 3 never block step 1: the request is always saved.

const recent = new Map<string, number[]>(); // simple flood protection per shop + visitor

function tooMany(key: string): boolean {
    const now = Date.now();
    const list = (recent.get(key) || []).filter((t) => now - t < 10 * 60 * 1000);
    list.push(now);
    recent.set(key, list);
    if (recent.size > 5000) recent.clear();
    return list.length > 6;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+$/g, "").trim().slice(0, max) : "");

export async function action({ request }: ActionFunctionArgs) {
    const { admin, session } = await authenticate.public.appProxy(request);
    if (!admin || !session) {
        return Response.json({ error: "Unauthorized or app not installed on this shop" }, { status: 401 });
    }
    const shop = session.shop;

    let body: any;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: "Invalid request" }, { status: 400 });
    }

    // Honeypot field (hidden on the form): bots fill it, people don't.
    if (text(body?.website, 200)) return Response.json({ ok: true });

    const contact: QuoteContact = {
        name: text(body?.contact?.name, 120),
        email: text(body?.contact?.email, 200).toLowerCase(),
        phone: text(body?.contact?.phone, 40),
        business: text(body?.contact?.business, 160),
        location: text(body?.contact?.location, 200),
        notes: text(body?.contact?.notes, 2000),
    };
    if (!contact.name) return Response.json({ error: "Please enter your name." }, { status: 422 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email)) return Response.json({ error: "Please enter a valid e-mail address." }, { status: 422 });

    const visitor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || contact.email;
    if (tooMany(shop + "|" + visitor)) {
        return Response.json({ error: "Too many requests — please wait a few minutes and try again." }, { status: 429 });
    }

    const lines: QuoteLine[] = (Array.isArray(body?.lines) ? body.lines : []).slice(0, 6).map((line: any) => ({
        title: text(line?.title, 255) || "Neon Fitout Bundle",
        price: Math.max(0, Math.round((Number(line?.price) || 0) * 100) / 100),
        properties: Object.entries(line?.properties && typeof line.properties === "object" ? line.properties : {})
            .slice(0, 80)
            .map(([key, value]) => ({ key: text(key, 120), value: text(String(value ?? ""), 2000) }))
            .filter((p) => p.key && p.value),
    }));
    if (!lines.length) return Response.json({ error: "The bundle is empty." }, { status: 422 });

    const mode = body?.mode === "hero_3d" ? "hero_3d" : "quote";
    const summary = text(body?.summary, 200) || lines[0].title;
    const totalText = text(body?.totalText, 60);
    const total = lines.reduce((sum, line) => sum + line.price, 0);

    let quote;
    try {
        quote = await db.fitoutQuote.create({
            data: {
                shop,
                mode,
                customerName: contact.name,
                customerEmail: contact.email,
                customerPhone: contact.phone || null,
                businessName: contact.business || null,
                location: contact.location || null,
                notes: contact.notes || null,
                tier: text(body?.tier, 60) || null,
                businessType: text(body?.business, 120) || null,
                total: Math.round(total * 100) / 100,
                currency: text(body?.currency, 8) || null,
                propertiesJson: JSON.stringify({ summary, totalText, lines }),
            },
        });
    } catch (err) {
        console.error("Fitout quote: could not save", err);
        return Response.json({ error: "We couldn't send your request right now. Please try again." }, { status: 503 });
    }

    // Everything below is best effort: the request is already saved.
    try {
        const [{ config }, shopInfo] = await Promise.all([loadFitoutConfig(admin), getShopInfo(admin)]);
        const settings = config.settings;
        const storeHandle = shop.replace(/\.myshopify\.com$/, "");
        let draftOrderUrl = "";

        const note = [
            "Fitout Bundle quote request (" + summary + ")",
            "Name: " + contact.name,
            contact.business ? "Business: " + contact.business : "",
            "E-mail: " + contact.email,
            contact.phone ? "Phone: " + contact.phone : "",
            contact.location ? "Location: " + contact.location : "",
            contact.notes ? "Notes: " + contact.notes : "",
            totalText ? "Estimated total shown to customer: " + totalText : "",
        ].filter(Boolean).join("\n");

        if (settings.createDraftOrder) {
            const draft = await createQuoteDraftOrder(admin, { quoteId: quote.id, contact, lines, currency: shopInfo.currency, note });
            if (draft.id) {
                draftOrderUrl = "https://admin.shopify.com/store/" + storeHandle + "/draft_orders/" + draft.id.split("/").pop();
                await db.fitoutQuote.update({ where: { id: quote.id }, data: { draftOrderId: draft.id, draftOrderName: draft.name || null } });
            } else {
                console.warn("Fitout quote: draft order not created —", draft.error);
                await db.fitoutQuote.update({ where: { id: quote.id }, data: { draftError: String(draft.error || "unknown").slice(0, 500) } });
            }
        }

        const allProps = lines.flatMap((line, i) =>
            (lines.length > 1 ? [{ key: "— Item " + (i + 1), value: line.title }] : []).concat(line.properties.filter((p) => !p.key.startsWith("_"))),
        );
        const notified = await sendQuoteNotification({
            to: settings.notifyEmail || shopInfo.email,
            contact,
            summary,
            total: totalText,
            properties: allProps,
            draftOrderUrl,
        });
        if (notified) await db.fitoutQuote.update({ where: { id: quote.id }, data: { notifiedAt: new Date() } });

        if (settings.customerEmail) {
            await sendQuoteConfirmation({
                contact,
                shopName: shopInfo.name,
                message: settings.quoteSuccess,
                summary,
                total: totalText,
                properties: allProps,
                replyTo: (settings.notifyEmail || shopInfo.email).split(/[,;\s]+/).find((e) => e.includes("@")),
            });
        }
    } catch (err) {
        console.error("Fitout quote: follow-up steps failed", err);
    }

    return Response.json({ ok: true, id: quote.id });
}
