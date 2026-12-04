import { useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { handleFitoutSave, loadFitoutConfig } from "../utils/fitout.server";
import { defaultSection, type FitoutLanding, type FitoutLandingItem } from "../utils/fitout-config";
import { FitoutNav, IconSelect, SaveBar, moveItem, useFitoutSave } from "../components/fitout-admin";

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    const { config } = await loadFitoutConfig(admin);
    return { landing: config.landing, businessCount: config.businesses.filter((b) => b.enabled).length };
};

export const action = async ({ request }: ActionFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    return handleFitoutSave(admin, request);
};

function ItemsEditor({ items, onChange, withText, max }: { items: FitoutLandingItem[]; onChange: (v: FitoutLandingItem[]) => void; withText: boolean; max: number }) {
    const set = (i: number, patch: Partial<FitoutLandingItem>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    return (
        <>
            <table className="moz-fitout-table">
                <thead><tr><th>Icon</th><th>Title</th>{withText ? <th>Text</th> : null}<th></th></tr></thead>
                <tbody>
                    {items.map((x, i) => (
                        <tr key={i}>
                            <td style={{ minWidth: 200 }}><IconSelect value={x.icon} onChange={(icon) => set(i, { icon })} /></td>
                            <td><input value={x.title} onChange={(e) => set(i, { title: e.target.value })} /></td>
                            {withText ? <td style={{ minWidth: 220 }}><input value={x.text} onChange={(e) => set(i, { text: e.target.value })} /></td> : null}
                            <td>
                                <span className="moz-fitout-actions">
                                    <button type="button" className="moz-fitout-iconbtn" disabled={i === 0} onClick={() => onChange(moveItem(items, i, -1))}>↑</button>
                                    <button type="button" className="moz-fitout-iconbtn" disabled={i === items.length - 1} onClick={() => onChange(moveItem(items, i, 1))}>↓</button>
                                    <button type="button" className="moz-fitout-iconbtn moz-fitout-iconbtn--danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>Remove</button>
                                </span>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {items.length < max ? (
                <div style={{ marginTop: 10 }}>
                    <s-button onClick={() => onChange([...items, { icon: "star", title: "New item", text: "" }])}>+ Add item</s-button>
                </div>
            ) : null}
        </>
    );
}

export default function FitoutLandingPage() {
    const data = useLoaderData<typeof loader>();
    const [l, setL] = useState<FitoutLanding>(data.landing);
    const { save, saving, errors, saved } = useFitoutSave();
    useEffect(() => { if (saved) setL(saved.landing); }, [saved]);
    const set = (patch: Partial<FitoutLanding>) => setL((v) => ({ ...v, ...patch }));
    const check = (key: keyof FitoutLanding, label: string) => (
        <label className="moz-fitout-check">
            <input type="checkbox" checked={Boolean(l[key])} onChange={(e) => set({ [key]: e.target.checked } as Partial<FitoutLanding>)} /> {label}
        </label>
    );

    return (
        <s-page heading="Fitout Bundle — Landing Page">
            <FitoutNav current="/app/bundle-deals/fitout-landing" />
            <SaveBar
                saving={saving}
                errors={errors}
                onSave={() => save({ landing: l })}
                onReset={() => setL(defaultSection("landing"))}
                note="Theme editor: add the “Fitout Bundle Config.” block to your Bulk Bundles page, set Layout = Landing page and choose the bundle product."
            />

            <s-section heading="How it works">
                <p className="moz-section-hint">
                    The landing page shows the hero, features, the bundle tier cards, business boxes, what's included, the size &amp; price reference and the
                    hero-sign options. A click on a tier card or a business box opens the bundle product page (the builder) with that tier / business already
                    selected; the customer then designs the signs and reviews. Tiers, businesses, sizes and prices come from the other Fitout pages.
                </p>
            </s-section>

            <s-section heading="Hero">
                <div className="moz-fitout-grid">
                    <label>Small heading<input value={l.eyebrow} onChange={(e) => set({ eyebrow: e.target.value })} /></label>
                    <label>Title (white)<input value={l.title1} onChange={(e) => set({ title1: e.target.value })} /></label>
                    <label>Title (neon gradient)<input value={l.title2} onChange={(e) => set({ title2: e.target.value })} /></label>
                </div>
                <label style={{ marginTop: 10 }}>Intro text<textarea rows={2} value={l.text} onChange={(e) => set({ text: e.target.value })} /></label>
                <div className="moz-fitout-grid">
                    <label>Main button text<input value={l.primaryLabel} onChange={(e) => set({ primaryLabel: e.target.value })} /></label>
                    <label>Main button link<input value={l.primaryUrl} placeholder="Empty = bundle builder page" onChange={(e) => set({ primaryUrl: e.target.value.trim() })} /></label>
                    <label>Second button text<input value={l.secondaryLabel} onChange={(e) => set({ secondaryLabel: e.target.value })} /></label>
                    <label>Second button link<input value={l.secondaryUrl} placeholder="Empty = scroll to the bundles" onChange={(e) => set({ secondaryUrl: e.target.value.trim() })} /></label>
                </div>
                <small>Links: a store path such as /pages/contact, an https:// address, or empty for the default. Leave a button text empty to hide that button.</small>
                <div className="moz-fitout-grid">
                    <label>Neon line 1 (script)<input value={l.neonLine1} onChange={(e) => set({ neonLine1: e.target.value })} /></label>
                    <label>Neon line 2<input value={l.neonLine2} onChange={(e) => set({ neonLine2: e.target.value })} /></label>
                    <label>Neon line 3<input value={l.neonLine3} onChange={(e) => set({ neonLine3: e.target.value })} /></label>
                </div>
                <small>The neon lines glow over the hero image (choose the image in the theme editor block settings).</small>
                <div className="moz-fitout-grid">
                    {check("showPerfectFor", "Show the “Perfect for” box (first business types)")}
                    <label>“Perfect for” title<input value={l.perfectForTitle} onChange={(e) => set({ perfectForTitle: e.target.value })} /></label>
                </div>
            </s-section>

            <s-section heading="Feature row">
                {check("showFeatures", "Show the feature row")}
                <div style={{ marginTop: 10 }}>
                    <ItemsEditor items={l.features} onChange={(features) => set({ features })} withText max={12} />
                </div>
            </s-section>

            <s-section heading="Bundle tier cards">
                <div className="moz-fitout-grid">
                    <label>Section title<input value={l.tiersTitle} onChange={(e) => set({ tiersTitle: e.target.value })} /></label>
                    <label>Card button text<input value={l.tierButton} onChange={(e) => set({ tierButton: e.target.value })} /></label>
                </div>
                <small>Card icon, bullet points, badge and colour are set per bundle on <b>Bundle Tiers</b>.</small>
            </s-section>

            <s-section heading="Business boxes">
                <div className="moz-fitout-grid">
                    {check("showBusinesses", "Show the business boxes")}
                    <label>Section title<input value={l.businessesTitle} onChange={(e) => set({ businessesTitle: e.target.value })} /></label>
                    <label>How many boxes (of {data.businessCount})<input type="number" min={1} max={30} value={l.businessCount} onChange={(e) => set({ businessCount: Number(e.target.value) })} /></label>
                    <label>“More” box text<input value={l.moreLabel} onChange={(e) => set({ moreLabel: e.target.value })} /></label>
                </div>
                <small>The first business types (order on <b>Business Types</b>) are shown; the “More” box opens the builder at the business list.</small>
            </s-section>

            <s-section heading="Bottom row">
                <div className="moz-fitout-grid">
                    {check("showIncluded", "Show “What's included”")}
                    <label>Title<input value={l.includedTitle} onChange={(e) => set({ includedTitle: e.target.value })} /></label>
                </div>
                <div style={{ marginTop: 10 }}>
                    <ItemsEditor items={l.included} onChange={(included) => set({ included })} withText={false} max={8} />
                </div>
                <div className="moz-fitout-grid" style={{ marginTop: 14 }}>
                    {check("showSizes", "Show the size & price reference (from Sizes & Pricing)")}
                    <label>Title<input value={l.sizesTitle} onChange={(e) => set({ sizesTitle: e.target.value })} /></label>
                    {check("showHeroOptions", "Show the hero sign options (bundles with a hero sign)")}
                    <label>Title<input value={l.heroOptionsTitle} onChange={(e) => set({ heroOptionsTitle: e.target.value })} /></label>
                </div>
            </s-section>
        </s-page>
    );
}
