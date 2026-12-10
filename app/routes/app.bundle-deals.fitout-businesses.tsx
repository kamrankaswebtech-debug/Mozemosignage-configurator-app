import { useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { handleFitoutSave, listCollections, loadFitoutConfig } from "../utils/fitout.server";
import { defaultSection, type FitoutBusiness, type FitoutSettings } from "../utils/fitout-config";
import { DesignProductPicker, FitoutIcon, FitoutNav, IconPicker, LinesInput, SaveBar, SymbolPicker, moveItem, useFitoutSave } from "../components/fitout-admin";
import { defaultSymbolsFor } from "../utils/fitout-symbols";

type BizSettings = Pick<FitoutSettings, "showBusinessStep" | "genericPlacements" | "genericIdeas">;
const pick = (s: FitoutSettings): BizSettings => ({ showBusinessStep: s.showBusinessStep, genericPlacements: s.genericPlacements, genericIdeas: s.genericIdeas });

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    const [{ config }, collections] = await Promise.all([loadFitoutConfig(admin), listCollections(admin)]);
    return {
        businesses: config.businesses,
        settings: pick(config.settings),
        tiers: config.tiers.map((t) => ({ key: t.key, name: t.name })),
        collections,
    };
};

export const action = async ({ request }: ActionFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    return handleFitoutSave(admin, request);
};

export default function FitoutBusinessesPage() {
    const data = useLoaderData<typeof loader>();
    const [list, setList] = useState<FitoutBusiness[]>(data.businesses);
    const [settings, setSettings] = useState<BizSettings>(data.settings);
    const [open, setOpen] = useState<number | null>(null);
    const { save, saving, errors, saved } = useFitoutSave();
    useEffect(() => {
        if (saved) {
            setList(saved.businesses);
            setSettings(pick(saved.settings));
        }
    }, [saved]);

    const update = (i: number, patch: Partial<FitoutBusiness>) => setList((l) => l.map((b, j) => (j === i ? { ...b, ...patch } : b)));
    // Built-in business types that are not in the saved list yet (e.g. new presets added in an app update).
    const presets = defaultSection("businesses");
    const sameBiz = (a: FitoutBusiness, b: FitoutBusiness) => a.key === b.key || a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
    const missingPresets = presets.filter((d) => !list.some((b) => sameBiz(b, d)));
    const addPreset = (d: FitoutBusiness) => {
        // Same position as in the built-in order: before the next preset that is in the list, else at the end.
        const after = presets.slice(presets.indexOf(d) + 1);
        let at = list.length;
        for (const n of after) {
            const j = list.findIndex((b) => sameBiz(b, n));
            if (j > -1) { at = j; break; }
        }
        setList([...list.slice(0, at), { ...d }, ...list.slice(at)]);
        setOpen(at);
    };
    const collectionTitle = (handle: string) => data.collections.find((c) => c.handle === handle);

    return (
        <s-page heading="Fitout Bundle — Business Types">
            <FitoutNav current="/app/bundle-deals/fitout-businesses" />
            <SaveBar saving={saving} errors={errors} onSave={() => save({ businesses: list, settings })} onReset={() => setList(defaultSection("businesses"))} />

            <s-section heading="Step 1 on the storefront">
                <label className="moz-fitout-check">
                    <input type="checkbox" checked={settings.showBusinessStep} onChange={(e) => setSettings({ ...settings, showBusinessStep: e.target.checked })} />
                    Show the “What type of business?” step
                </label>
                <div className="moz-fitout-grid">
                    <label>
                        Placements when no business is chosen (one per line)
                        <LinesInput value={settings.genericPlacements} onChange={(v) => setSettings({ ...settings, genericPlacements: v })} />
                    </label>
                    <label>
                        Wording ideas when no business is chosen (one per line)
                        <LinesInput value={settings.genericIdeas} onChange={(v) => setSettings({ ...settings, genericIdeas: v })} />
                    </label>
                </div>
            </s-section>

            <s-section heading={`Business types (${list.length})`}>
                <p className="moz-section-hint">
                    <b>Ready-made designs:</b> create each sample sign as a normal product in Shopify Admin → Products (with its image), then either
                    <b> select the products</b> for a business type below, or put them in a collection and pick the collection. Customers see those designs
                    when they choose this business. Products must be Active and available on the Online Store sales channel. The bundle price is set by
                    the sign size; a design product's own price is not used inside the bundle.
                </p>
                {list.map((b, i) => {
                    const isOpen = open === i;
                    const col = b.collection ? collectionTitle(b.collection) : null;
                    return (
                        <div key={i} className={"moz-fitout-card" + (b.enabled ? "" : " is-off")}>
                            <div className="moz-fitout-card__head" role="button" tabIndex={0} onClick={() => setOpen(isOpen ? null : i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(isOpen ? null : i); } }}>
                                <span className="moz-fitout-card__title">
                                    <FitoutIcon icon={b.icon} iconUrl={b.iconUrl} /> {b.name}
                                    <span className="moz-fitout-card__meta">
                                        {data.tiers.find((t) => t.key === b.tier)?.name || "No recommendation"} · {b.placements.length} placements · {b.ideas.length} ideas ·{" "}
                                        {[b.designs.length ? `${b.designs.length} selected designs` : "", b.collection ? (col ? `${col.title} (${col.count} designs)` : `collection “${b.collection}” not found`) : ""].filter(Boolean).join(" + ") || "no ready-made designs"}
                                        {b.enabled ? "" : " · hidden"}
                                    </span>
                                </span>
                                <span>{isOpen ? "▲" : "▼"}</span>
                            </div>
                            {isOpen ? (
                                <div className="moz-fitout-card__body">
                                    <div className="moz-fitout-grid">
                                        <label>Name<input value={b.name} onChange={(e) => update(i, { name: e.target.value })} /></label>
                                        <label>Typical fitout<input value={b.typical} placeholder="e.g. 3 to 5 signs" onChange={(e) => update(i, { typical: e.target.value })} /></label>
                                        <label>
                                            Recommended bundle
                                            <select value={b.tier} onChange={(e) => update(i, { tier: e.target.value })}>
                                                <option value="">None</option>
                                                {data.tiers.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
                                            </select>
                                        </label>
                                        <label>
                                            Ready-made designs collection
                                            <select value={b.collection} onChange={(e) => update(i, { collection: e.target.value })}>
                                                <option value="">None</option>
                                                {b.collection && !col ? <option value={b.collection}>{b.collection} (not found)</option> : null}
                                                {data.collections.map((c) => <option key={c.handle} value={c.handle}>{c.title} ({c.count})</option>)}
                                            </select>
                                        </label>
                                        <label className="moz-fitout-check"><input type="checkbox" checked={b.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} /> Show on store</label>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: 13, fontWeight: 550, marginBottom: 6 }}>Ready-made design products</div>
                                        <DesignProductPicker value={b.designs} onChange={(designs) => update(i, { designs })} />
                                        <small>Shown first in this business's design tab, together with the products of the collection above (if any).</small>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: 13, fontWeight: 550, marginBottom: 6 }}>Icon</div>
                                        <IconPicker value={b.icon} onChange={(icon) => update(i, { icon })} />
                                        <label style={{ marginTop: 10 }}>
                                            Custom icon image URL (optional)
                                            <input value={b.iconUrl} placeholder="https://cdn.shopify.com/…/icon.svg" onChange={(e) => update(i, { iconUrl: e.target.value.trim() })} />
                                        </label>
                                        <small>Use your own SVG/PNG icon: upload it in Shopify Admin → Content → Files, copy its link and paste it here. Leave empty to use the icon picked above.</small>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: 13, fontWeight: 550, marginBottom: 6 }}>Recommended neon symbols</div>
                                        <SymbolPicker value={b.symbols || []} auto={defaultSymbolsFor(b.icon)} onChange={(symbols) => update(i, { symbols })} />
                                        <small>Shown first in the symbol picker of the live preview (e.g. coffee cup and coffee bean for cafés) and paired with the wording ideas. Leave none picked to use the automatic set (dashed) for the icon above.</small>
                                    </div>
                                    <div className="moz-fitout-grid">
                                        <label>Recommended placements (one per line)<LinesInput rows={6} value={b.placements} onChange={(v) => update(i, { placements: v })} /></label>
                                        <label>Wording ideas (one per line)<LinesInput rows={6} value={b.ideas} onChange={(v) => update(i, { ideas: v })} /></label>
                                    </div>
                                    <s-stack direction="inline" gap="base">
                                        <s-button variant="tertiary" disabled={i === 0} onClick={() => { setList(moveItem(list, i, -1)); setOpen(i - 1); }}>Move up</s-button>
                                        <s-button variant="tertiary" disabled={i === list.length - 1} onClick={() => { setList(moveItem(list, i, 1)); setOpen(i + 1); }}>Move down</s-button>
                                        <s-button variant="tertiary" tone="critical" onClick={() => { setList(list.filter((_, j) => j !== i)); setOpen(null); }}>Remove</s-button>
                                    </s-stack>
                                </div>
                            ) : null}
                        </div>
                    );
                })}
                <s-button
                    onClick={() => {
                        setList([...list, { key: "", name: "New business type", icon: "store", iconUrl: "", typical: "", tier: "", placements: [], ideas: [], symbols: [], collection: "", designs: [], enabled: true }]);
                        setOpen(list.length);
                    }}
                >
                    + Add business type
                </s-button>
                {missingPresets.length ? (
                    <div style={{ marginTop: 14 }}>
                        <div style={{ fontSize: 13, fontWeight: 550, marginBottom: 6 }}>Ready-made business types you can add</div>
                        <s-stack direction="inline" gap="small-200">
                            {missingPresets.map((d) => (
                                <s-button key={d.key} variant="secondary" onClick={() => addPreset(d)}>
                                    + {d.name}
                                </s-button>
                            ))}
                        </s-stack>
                        <small>Adds the business type with its icon, recommended bundle, placements, wording ideas and neon symbols. Review it, then click Save.</small>
                    </div>
                ) : null}
            </s-section>
        </s-page>
    );
}
