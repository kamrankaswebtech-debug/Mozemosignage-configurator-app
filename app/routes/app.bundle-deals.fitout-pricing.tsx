import { useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { handleFitoutSave, loadFitoutConfig } from "../utils/fitout.server";
import { defaultSection, type FitoutSettings, type FitoutSize } from "../utils/fitout-config";
import { FitoutNav, LinesInput, SaveBar, SizeChips, useFitoutSave } from "../components/fitout-admin";

type PricingSettings = Pick<FitoutSettings, "discountOnUpgrades" | "volumeDiscount" | "colourSurcharge" | "extraSignsEnabled" | "extraSignsMax" | "extraSignsDiscount" | "extraSignsPercent" | "extraSignSizes" | "priceNote" | "hangingEnabled" | "hangingLabel" | "hangingText" | "hangingSize" | "hangingMax" | "hangingWordings">;
const pick = (s: FitoutSettings): PricingSettings => ({
    discountOnUpgrades: s.discountOnUpgrades,
    volumeDiscount: s.volumeDiscount,
    colourSurcharge: s.colourSurcharge,
    extraSignsEnabled: s.extraSignsEnabled,
    extraSignsMax: s.extraSignsMax,
    extraSignsDiscount: s.extraSignsDiscount,
    extraSignsPercent: s.extraSignsPercent,
    extraSignSizes: s.extraSignSizes,
    priceNote: s.priceNote,
    hangingEnabled: s.hangingEnabled,
    hangingLabel: s.hangingLabel,
    hangingText: s.hangingText,
    hangingSize: s.hangingSize,
    hangingMax: s.hangingMax,
    hangingWordings: s.hangingWordings,
});

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    const { config } = await loadFitoutConfig(admin);
    return { sizes: config.sizes, settings: pick(config.settings) };
};

export const action = async ({ request }: ActionFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    return handleFitoutSave(admin, request);
};

export default function FitoutPricingPage() {
    const data = useLoaderData<typeof loader>();
    const [sizes, setSizes] = useState<FitoutSize[]>(data.sizes);
    const [settings, setSettings] = useState<PricingSettings>(data.settings);
    const { save, saving, errors, saved } = useFitoutSave();
    useEffect(() => {
        if (saved) {
            setSizes(saved.sizes);
            setSettings(pick(saved.settings));
        }
    }, [saved]);

    const setSize = (i: number, patch: Partial<FitoutSize>) => setSizes((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
    const set = (patch: Partial<PricingSettings>) => setSettings((s) => ({ ...s, ...patch }));

    return (
        <s-page heading="Fitout Bundle — Sizes & Pricing">
            <FitoutNav current="/app/bundle-deals/fitout-pricing" />
            <SaveBar
                saving={saving}
                errors={errors}
                onSave={() => save({ sizes, settings })}
                onReset={() => setSizes(defaultSection("sizes"))}
                note="Reset only restores the price list from the pricing guide (AUD). Prices are in your store currency."
            />

            <s-section heading="Sign size price list">
                <p className="moz-section-hint">The list price of one LED neon sign by width. Bundle discounts are taken off these prices. A size used by a bundle can't be removed.</p>
                <table className="moz-fitout-table">
                    <thead><tr><th>Width (cm)</th><th>Name</th><th>List price</th><th></th></tr></thead>
                    <tbody>
                        {sizes.map((s, i) => (
                            <tr key={i}>
                                <td><input type="number" min={1} value={s.cm} onChange={(e) => setSize(i, { cm: Number(e.target.value) })} /></td>
                                <td><input value={s.label} placeholder="e.g. Large" onChange={(e) => setSize(i, { label: e.target.value })} /></td>
                                <td><input type="number" min={0} step="0.01" value={s.price} onChange={(e) => setSize(i, { price: Number(e.target.value) })} /></td>
                                <td><button type="button" className="moz-fitout-iconbtn moz-fitout-iconbtn--danger" onClick={() => setSizes(sizes.filter((_, j) => j !== i))}>Remove</button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div style={{ marginTop: 10 }}>
                    <s-button onClick={() => setSizes([...sizes, { cm: (sizes[sizes.length - 1]?.cm || 0) + 50, label: "", price: 0 }])}>+ Add size</s-button>
                </div>
            </s-section>

            <s-section heading="Discount rules">
                <div className="moz-fitout-grid">
                    <label className="moz-fitout-check">
                        <input type="checkbox" checked={settings.discountOnUpgrades} onChange={(e) => set({ discountOnUpgrades: e.target.checked })} />
                        Bundle discount also applies when the customer picks a bigger size
                    </label>
                    <label className="moz-fitout-check">
                        <input type="checkbox" checked={settings.colourSurcharge} onChange={(e) => set({ colourSurcharge: e.target.checked })} />
                        Charge neon colour extra prices (from Neon Signs → Colours)
                    </label>
                </div>
                <small>Off (first box): only the default size is discounted; the price difference of a bigger size is charged in full.</small>
                <label style={{ marginTop: 12 }}>
                    Price note under the total
                    <input value={settings.priceNote} onChange={(e) => set({ priceNote: e.target.value })} placeholder="GST and shipping are calculated at checkout." />
                </label>
            </s-section>

            <s-section heading="Extra signs (on top of the bundle)">
                <div className="moz-fitout-grid">
                    <label className="moz-fitout-check">
                        <input type="checkbox" checked={settings.extraSignsEnabled} onChange={(e) => set({ extraSignsEnabled: e.target.checked })} />
                        Customers can add extra signs to their bundle
                    </label>
                    <label>Maximum extra signs<input type="number" min={0} max={20} value={settings.extraSignsMax} onChange={(e) => set({ extraSignsMax: Number(e.target.value) })} /></label>
                    <label className="moz-fitout-check">
                        <input type="checkbox" checked={settings.volumeDiscount} onChange={(e) => set({ volumeDiscount: e.target.checked })} />
                        Bulk discount follows the total number of signs (recommended)
                    </label>
                    <label>
                        Discount on extra signs
                        <select disabled={settings.volumeDiscount} value={settings.extraSignsDiscount} onChange={(e) => set({ extraSignsDiscount: e.target.value as PricingSettings["extraSignsDiscount"] })}>
                            <option value="tier">Same as the bundle discount</option>
                            <option value="custom">Fixed % (below)</option>
                            <option value="none">No discount</option>
                        </select>
                    </label>
                    {!settings.volumeDiscount && settings.extraSignsDiscount === "custom" ? (
                        <label>Extra sign discount %<input type="number" min={0} max={90} step="0.5" value={settings.extraSignsPercent} onChange={(e) => set({ extraSignsPercent: Number(e.target.value) })} /></label>
                    ) : null}
                </div>
                <p style={{ margin: "10px 0 0", fontSize: 13, color: "#616161" }}>
                    {settings.volumeDiscount
                        ? "The discount is set by the number of signs only; the bundle is just the starting point. Every sign counts: bundle, extra and OPEN / CLOSED hanging signs, and the whole order gets the rate of the biggest bundle its total reaches (e.g. Platinum + 1 extra sign = 6 signs = the Diamond rate; Diamond with 4 signs taken out = 2 signs = the Bronze rate). Customers can take bundle signs out (down to the smallest bundle's sign count) and put them back. The discount on extra signs above is ignored."
                        : "The bundle discount stays as chosen and bundle signs cannot be taken out; extra signs use the discount on extra signs above."}
                </p>
                <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 13, fontWeight: 550, marginBottom: 6 }}>Sizes allowed for extra signs</div>
                    <SizeChips sizes={sizes} value={settings.extraSignSizes} onChange={(v) => set({ extraSignSizes: v })} />
                </div>
            </s-section>

            <s-section heading="OPEN / CLOSED hanging sign (every bundle)">
                <p className="moz-section-hint">
                    A small sign hanging on a metal chain (front window / door). Customers add it from the sign tabs with any bundle. It is priced from the size list above with the extra-sign discount rule, and does not count towards the maximum extra signs.
                </p>
                <div className="moz-fitout-grid">
                    <label className="moz-fitout-check">
                        <input type="checkbox" checked={settings.hangingEnabled} onChange={(e) => set({ hangingEnabled: e.target.checked })} />
                        Offer the hanging sign
                    </label>
                    <label>
                        Size
                        <select value={settings.hangingSize} onChange={(e) => set({ hangingSize: Number(e.target.value) })}>
                            {sizes.some((z) => z.cm === settings.hangingSize) ? null : <option value={settings.hangingSize}>{settings.hangingSize} cm (not in the price list: smallest priced size is used)</option>}
                            {sizes.map((z) => (
                                <option key={z.cm} value={z.cm}>{z.cm} cm{z.price > 0 ? "" : " (no price)"}</option>
                            ))}
                        </select>
                    </label>
                    <label>Maximum per bundle<input type="number" min={0} max={6} value={settings.hangingMax} onChange={(e) => set({ hangingMax: Number(e.target.value) })} /></label>
                    <label>Button / sign name<input value={settings.hangingLabel} maxLength={80} onChange={(e) => set({ hangingLabel: e.target.value })} /></label>
                    <label>Short description<input value={settings.hangingText} maxLength={300} onChange={(e) => set({ hangingText: e.target.value })} /></label>
                    <label>Wording options (one per line)<LinesInput rows={4} value={settings.hangingWordings} onChange={(v) => set({ hangingWordings: v })} /></label>
                </div>
            </s-section>
        </s-page>
    );
}
