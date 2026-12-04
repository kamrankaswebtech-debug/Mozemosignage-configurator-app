import { useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { handleFitoutSave, loadFitoutConfig } from "../utils/fitout.server";
import { defaultSection, slugify, type FitoutSize, type FitoutTier } from "../utils/fitout-config";
import { FitoutNav, IconSelect, LinesInput, SaveBar, SizeChips, aud, moveItem, useFitoutSave } from "../components/fitout-admin";

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    const { config } = await loadFitoutConfig(admin);
    return { tiers: config.tiers, sizes: config.sizes, discountOnUpgrades: config.settings.discountOnUpgrades };
};

export const action = async ({ request }: ActionFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    return handleFitoutSave(admin, request);
};

function tierPrices(tier: FitoutTier, sizes: FitoutSize[]) {
    const price = (cm: number) => sizes.find((s) => s.cm === cm)?.price || 0;
    const list = tier.slots.reduce((sum, s) => sum + price(s.def), 0);
    const discount = Math.round(list * tier.discount) / 100;
    return { list, discount, total: Math.round((list - discount) * 100) / 100 };
}

export default function FitoutTiersPage() {
    const data = useLoaderData<typeof loader>();
    const [tiers, setTiers] = useState<FitoutTier[]>(data.tiers);
    const [open, setOpen] = useState<string | null>(null);
    const { save, saving, errors, saved } = useFitoutSave();
    useEffect(() => { if (saved) setTiers(saved.tiers); }, [saved]);

    const update = (i: number, patch: Partial<FitoutTier>) => setTiers((list) => list.map((t, j) => (j === i ? { ...t, ...patch } : t)));
    const updateSlot = (i: number, k: number, patch: Partial<FitoutTier["slots"][number]>) =>
        update(i, {
            slots: tiers[i].slots.map((s, j) => {
                if (j !== k) return patch.hero ? { ...s, hero: false } : s; // only one hero sign per tier
                const next = { ...s, ...patch };
                if (!next.sizes.includes(next.def)) next.def = next.sizes[0] || 0;
                return next;
            }),
        });

    const addTier = () => {
        const key = "bundle-" + Date.now().toString(36);
        setTiers([...tiers, { key, name: "New bundle", kind: "", colour: "#ff1f9d", discount: 10, badge: "", description: "", enabled: true, icon: "star", features: [], slots: [{ role: "Main logo", sizes: [data.sizes[0]?.cm || 60], def: data.sizes[0]?.cm || 60, hero: false }] }]);
        setOpen(key);
    };

    return (
        <s-page heading="Fitout Bundle — Bundle Tiers">
            <FitoutNav current="/app/bundle-deals/fitout-tiers" />
            <SaveBar
                saving={saving}
                errors={errors}
                onSave={() => save({ tiers })}
                onReset={() => setTiers(defaultSection("tiers"))}
                note="Each sign of a bundle has its own allowed sizes; the default size sets the bundle's “from” price."
            />
            <s-section heading={`Bundles (${tiers.length})`}>
                <p className="moz-section-hint">
                    Prices come from <b>Sizes &amp; Pricing</b>. The bundle discount applies to every sign of the bundle
                    {data.discountOnUpgrades ? " (also to bigger sizes the customer picks)." : " (bigger sizes: the extra price is not discounted)."}
                </p>
                {tiers.map((tier, i) => {
                    const p = tierPrices(tier, data.sizes);
                    const isOpen = open === tier.key;
                    return (
                        <div key={i} className={"moz-fitout-card" + (tier.enabled ? "" : " is-off")} style={{ ["--tier" as any]: tier.colour }}>
                            <div className="moz-fitout-card__head" role="button" tabIndex={0} onClick={() => setOpen(isOpen ? null : tier.key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(isOpen ? null : tier.key); } }}>
                                <span className="moz-fitout-card__title">
                                    {tier.name}
                                    <span className="moz-fitout-card__meta">
                                        {tier.slots.length} signs · {tier.discount}% off · {tier.slots.map((s) => s.def + "cm").join(" + ")}
                                        {tier.enabled ? "" : " · hidden"}
                                    </span>
                                </span>
                                <span className="moz-fitout-price">
                                    {aud(p.list)} → <b>{aud(p.total)}</b> (save {aud(p.discount)}) {isOpen ? "▲" : "▼"}
                                </span>
                            </div>
                            {isOpen ? (
                                <div className="moz-fitout-card__body">
                                    <div className="moz-fitout-grid">
                                        <label>Name<input value={tier.name} onChange={(e) => update(i, { name: e.target.value })} /></label>
                                        <label>Subtitle<input value={tier.kind} placeholder="e.g. Professional" onChange={(e) => update(i, { kind: e.target.value })} /></label>
                                        <label>Discount %<input type="number" min={0} max={90} step="0.5" value={tier.discount} onChange={(e) => update(i, { discount: Number(e.target.value) })} /></label>
                                        <label>Badge (optional)<input value={tier.badge} placeholder="e.g. Most popular" onChange={(e) => update(i, { badge: e.target.value })} /></label>
                                        <label>Colour<input type="color" value={tier.colour} onChange={(e) => update(i, { colour: e.target.value })} /></label>
                                        <label className="moz-fitout-check"><input type="checkbox" checked={tier.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} /> Show on store</label>
                                    </div>
                                    <label>Short description<input value={tier.description} onChange={(e) => update(i, { description: e.target.value })} /></label>
                                    <div className="moz-fitout-grid">
                                        <label>
                                            Card icon
                                            <IconSelect value={tier.icon} onChange={(icon) => update(i, { icon })} />
                                        </label>
                                        <label>
                                            Card bullet points (one per line, max 6)
                                            <LinesInput rows={3} value={tier.features} onChange={(features) => update(i, { features })} placeholder="e.g. Ideal for small businesses" />
                                        </label>
                                    </div>
                                    <small>The tier cards get more eye-catching from the first to the last bundle (glow, animated border). Order the bundles from smallest to largest.</small>
                                    <table className="moz-fitout-table">
                                        <thead>
                                            <tr><th>#</th><th>Sign role</th><th>Allowed sizes</th><th>Default size</th><th>Hero</th><th></th></tr>
                                        </thead>
                                        <tbody>
                                            {tier.slots.map((s, k) => (
                                                <tr key={k}>
                                                    <td>{k + 1}</td>
                                                    <td style={{ minWidth: 160 }}><input value={s.role} onChange={(e) => updateSlot(i, k, { role: e.target.value })} /></td>
                                                    <td><SizeChips sizes={data.sizes} value={s.sizes} onChange={(v) => updateSlot(i, k, { sizes: v })} /></td>
                                                    <td style={{ minWidth: 110 }}>
                                                        <select value={s.def} onChange={(e) => updateSlot(i, k, { def: Number(e.target.value) })}>
                                                            {s.sizes.map((cm) => <option key={cm} value={cm}>{cm} cm</option>)}
                                                        </select>
                                                    </td>
                                                    <td title="Hero sign: customer can choose oversized LED neon or a 3D storefront sign (quote).">
                                                        <input type="checkbox" checked={s.hero} onChange={(e) => updateSlot(i, k, { hero: e.target.checked })} />
                                                    </td>
                                                    <td>
                                                        <span className="moz-fitout-actions">
                                                            <button type="button" className="moz-fitout-iconbtn" disabled={k === 0} onClick={() => update(i, { slots: moveItem(tier.slots, k, -1) })}>↑</button>
                                                            <button type="button" className="moz-fitout-iconbtn" disabled={k === tier.slots.length - 1} onClick={() => update(i, { slots: moveItem(tier.slots, k, 1) })}>↓</button>
                                                            <button type="button" className="moz-fitout-iconbtn moz-fitout-iconbtn--danger" onClick={() => update(i, { slots: tier.slots.filter((_, j) => j !== k) })}>Remove</button>
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    <s-stack direction="inline" gap="base">
                                        <s-button onClick={() => update(i, { slots: [...tier.slots, { role: "Sign " + (tier.slots.length + 1), sizes: [data.sizes[0]?.cm || 60], def: data.sizes[0]?.cm || 60, hero: false }] })}>+ Add sign</s-button>
                                        <s-button variant="tertiary" disabled={i === 0} onClick={() => setTiers(moveItem(tiers, i, -1))}>Move up</s-button>
                                        <s-button variant="tertiary" disabled={i === tiers.length - 1} onClick={() => setTiers(moveItem(tiers, i, 1))}>Move down</s-button>
                                        <s-button variant="tertiary" tone="critical" onClick={() => setTiers(tiers.filter((_, j) => j !== i))}>Remove bundle</s-button>
                                    </s-stack>
                                    <small>Key: {tier.key || slugify(tier.name)} — used in orders/quotes to identify the bundle.</small>
                                </div>
                            ) : null}
                        </div>
                    );
                })}
                <s-button onClick={addTier}>+ Add bundle tier</s-button>
            </s-section>
        </s-page>
    );
}
