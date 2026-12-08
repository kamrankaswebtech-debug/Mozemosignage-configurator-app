import { useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { getShopInfo, handleFitoutSave, listCollections, loadFitoutConfig } from "../utils/fitout.server";
import { DEFAULT_FITOUT_CONFIG, type FitoutSettings } from "../utils/fitout-config";
import { DesignProductPicker, FitoutNav, LinesInput, SaveBar, moveItem, useFitoutSave } from "../components/fitout-admin";

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    const [{ config }, collections, shop] = await Promise.all([loadFitoutConfig(admin), listCollections(admin), getShopInfo(admin)]);
    return { settings: config.settings, collections, shopEmail: shop.email, emailReady: !!process.env.RESEND_API_KEY };
};

export const action = async ({ request }: ActionFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    return handleFitoutSave(admin, request);
};

const TEXT_KEYS = ["heading", "subheading", "allowReadyMade", "allowText", "allowUpload", "maxTextLength", "designLibraries", "heroLedLabel", "heroLedText", "hero3dEnabled", "hero3dLabel", "hero3dText", "heroQuoteMode", "quoteForAll", "quoteButtonLabel", "createDraftOrder", "notifyEmail", "customerEmail", "quoteSuccess", "confirmations", "previewWallpapers", "backboardOptions", "backboardPricing", "symbolsEnabled", "storeSymbols"] as const;
type PageSettings = Pick<FitoutSettings, (typeof TEXT_KEYS)[number]>;
const pick = (s: FitoutSettings): PageSettings => Object.fromEntries(TEXT_KEYS.map((k) => [k, s[k]])) as PageSettings;

export default function FitoutSettingsPage() {
    const data = useLoaderData<typeof loader>();
    const [s, setS] = useState<PageSettings>(pick(data.settings));
    const { save, saving, errors, saved } = useFitoutSave();
    useEffect(() => { if (saved) setS(pick(saved.settings)); }, [saved]);
    const set = (patch: Partial<PageSettings>) => setS((v) => ({ ...v, ...patch }));
    const libs = s.designLibraries;

    return (
        <s-page heading="Fitout Bundle — Designs, Texts & Quotes">
            <FitoutNav current="/app/bundle-deals/fitout-settings" />
            <SaveBar saving={saving} errors={errors} onSave={() => save({ settings: s })} onReset={() => setS(pick(DEFAULT_FITOUT_CONFIG.settings))} note="Reset restores the default texts and options on this page (not saved until you click Save)." />

            <s-section heading="Page texts">
                <div className="moz-fitout-grid">
                    <label>Heading<input value={s.heading} onChange={(e) => set({ heading: e.target.value })} /></label>
                    <label>Intro text<textarea rows={2} value={s.subheading} onChange={(e) => set({ subheading: e.target.value })} /></label>
                </div>
            </s-section>

            <s-section heading="Sign design options">
                <div className="moz-fitout-grid">
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.allowReadyMade} onChange={(e) => set({ allowReadyMade: e.target.checked })} /> Option A — choose a ready-made design</label>
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.allowText} onChange={(e) => set({ allowText: e.target.checked })} /> Option B — custom wording (font + colour)</label>
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.allowUpload} onChange={(e) => set({ allowUpload: e.target.checked })} /> Option B — upload logo / artwork</label>
                    <label>Max characters for wording<input type="number" min={5} max={200} value={s.maxTextLength} onChange={(e) => set({ maxTextLength: Number(e.target.value) })} /></label>
                </div>
                <small>Fonts and neon colours come from Neon Signs → Fonts / Colours (entries whose “Show On” is empty or includes “neon”).</small>
            </s-section>

            <s-section heading="Live preview & sign styling">
                <div className="moz-fitout-grid">
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.previewWallpapers} onChange={(e) => set({ previewWallpapers: e.target.checked })} /> Wallpapers behind the live preview</label>
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.backboardOptions} onChange={(e) => set({ backboardOptions: e.target.checked })} /> Backboard style &amp; backboard colour options</label>
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.backboardPricing} disabled={!s.backboardOptions} onChange={(e) => set({ backboardPricing: e.target.checked })} /> Charge the backboard style / colour extra prices (not discounted)</label>
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.symbolsEnabled} onChange={(e) => set({ symbolsEnabled: e.target.checked })} /> Neon symbols next to the wording (coffee cup, chequered flag…)</label>
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.storeSymbols} disabled={!s.symbolsEnabled} onChange={(e) => set({ storeSymbols: e.target.checked })} /> Also offer the Quick Symbols from Neon Signs Admin (“More symbols”)</label>
                </div>
                <small>
                    Wallpapers, backboard styles and backboard colours are the same entries as the Neon configurator (Neon Signs → Wallpapers / Backboard Styles / Backboard Colours; entries whose “Show On” is empty or includes “neon”).
                    Recommended symbols per business are set on <b>Business Types</b>. If you use these backboard options, keep the “Coloured / black backboard” extra (Extras page) switched off so it isn&apos;t offered twice.
                </small>
            </s-section>

            <s-section heading="Ready-made design library (all businesses)">
                <p className="moz-section-hint">
                    Extra design tabs every customer can browse (e.g. Astrology, Fruits, Decorative): pick a collection, select products, or both. A tab with neither is not saved. Business-specific collections are set on <b>Business Types</b>.
                </p>
                <table className="moz-fitout-table">
                    <thead><tr><th>Tab name</th><th>Collection and / or selected products</th><th></th></tr></thead>
                    <tbody>
                        {libs.map((l, i) => (
                            <tr key={i}>
                                <td><input value={l.label} placeholder="e.g. Astrology" onChange={(e) => set({ designLibraries: libs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} /></td>
                                <td>
                                    <select value={l.handle} onChange={(e) => {
                                        const col = data.collections.find((c) => c.handle === e.target.value);
                                        set({ designLibraries: libs.map((x, j) => (j === i ? { ...x, label: x.label || col?.title || "", handle: e.target.value } : x)) });
                                    }}>
                                        <option value="">Choose a collection…</option>
                                        {l.handle && !data.collections.some((c) => c.handle === l.handle) ? <option value={l.handle}>{l.handle} (not found)</option> : null}
                                        {data.collections.map((c) => <option key={c.handle} value={c.handle}>{c.title} ({c.count})</option>)}
                                    </select>
                                    <div style={{ marginTop: 8 }}>
                                        <DesignProductPicker value={l.designs} onChange={(designs) => set({ designLibraries: libs.map((x, j) => (j === i ? { ...x, designs } : x)) })} />
                                    </div>
                                </td>
                                <td>
                                    <span className="moz-fitout-actions">
                                        <button type="button" className="moz-fitout-iconbtn" disabled={i === 0} onClick={() => set({ designLibraries: moveItem(libs, i, -1) })}>↑</button>
                                        <button type="button" className="moz-fitout-iconbtn" disabled={i === libs.length - 1} onClick={() => set({ designLibraries: moveItem(libs, i, 1) })}>↓</button>
                                        <button type="button" className="moz-fitout-iconbtn moz-fitout-iconbtn--danger" onClick={() => set({ designLibraries: libs.filter((_, j) => j !== i) })}>Remove</button>
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div style={{ marginTop: 10 }}>
                    <s-button onClick={() => set({ designLibraries: [...libs, { label: "", handle: "", designs: [] }] })}>+ Add design collection</s-button>
                </div>
            </s-section>

            <s-section heading="Hero sign (bundles with a “Hero” sign, e.g. Diamond)">
                <div className="moz-fitout-grid">
                    <label>Option A title<input value={s.heroLedLabel} onChange={(e) => set({ heroLedLabel: e.target.value })} /></label>
                    <label>Option A text<input value={s.heroLedText} onChange={(e) => set({ heroLedText: e.target.value })} /></label>
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.hero3dEnabled} onChange={(e) => set({ hero3dEnabled: e.target.checked })} /> Offer Option B (3D storefront, quote)</label>
                    <label>Option B title<input value={s.hero3dLabel} onChange={(e) => set({ hero3dLabel: e.target.value })} /></label>
                    <label>Option B text<input value={s.hero3dText} onChange={(e) => set({ hero3dText: e.target.value })} /></label>
                    <label>
                        When the customer picks Option B
                        <select value={s.heroQuoteMode} onChange={(e) => set({ heroQuoteMode: e.target.value as PageSettings["heroQuoteMode"] })}>
                            <option value="quote_all">Send the whole bundle as one quote request</option>
                            <option value="cart_plus_quote">Other signs go to the cart, the 3D sign is sent as a quote</option>
                        </select>
                    </label>
                </div>
            </s-section>

            <s-section heading="Quote requests">
                <div className="moz-fitout-grid">
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.quoteForAll} onChange={(e) => set({ quoteForAll: e.target.checked })} /> Show a “request a quote” button for every bundle</label>
                    <label>Quote button text<input value={s.quoteButtonLabel} onChange={(e) => set({ quoteButtonLabel: e.target.value })} /></label>
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.createDraftOrder} onChange={(e) => set({ createDraftOrder: e.target.checked })} /> Create a Shopify draft order for every quote</label>
                    <label className="moz-fitout-check"><input type="checkbox" checked={s.customerEmail} onChange={(e) => set({ customerEmail: e.target.checked })} /> E-mail a confirmation to the customer</label>
                    <label>
                        Notification e-mail(s)
                        <input value={s.notifyEmail} placeholder={data.shopEmail || "team@example.com"} onChange={(e) => set({ notifyEmail: e.target.value })} />
                    </label>
                </div>
                <small>
                    Empty notification e-mail = your store e-mail ({data.shopEmail || "not set"}). Separate several with commas.
                    {data.emailReady ? "" : " Note: e-mail sending is not configured on the server (RESEND_API_KEY) — quotes are still saved in Quote Requests."}
                </small>
                <small>Draft orders: Shopify Admin → Orders → Drafts. Set the final price there and click “Send invoice”; the customer pays at checkout.</small>
                <label style={{ marginTop: 12 }}>
                    Message after a quote request is sent
                    <textarea rows={2} value={s.quoteSuccess} onChange={(e) => set({ quoteSuccess: e.target.value })} />
                </label>
            </s-section>

            <s-section heading="Review step — tick boxes the customer must confirm">
                <LinesInput rows={3} value={s.confirmations} onChange={(v) => set({ confirmations: v })} placeholder="One confirmation per line" />
            </s-section>
        </s-page>
    );
}
