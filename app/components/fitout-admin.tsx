// Shared pieces for the Fitout Bundle Configurator Admin pages (Bulk & Bundle Deals).
import { useEffect, useState, type ReactNode } from "react";
import { Link, useFetcher } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import type { FitoutConfig, FitoutDesign, FitoutSection } from "../utils/fitout-config";
import { FITOUT_ICONS, FITOUT_ICON_KEYS, fitoutIconSvg } from "../utils/fitout-icons";
import { NEON_SYMBOLS, NEON_SYMBOL_KEYS, neonSymbolSvg } from "../utils/fitout-symbols";

export const FITOUT_PAGES = [
    { path: "/app/bundle-deals/fitout-tiers", title: "Bundle Tiers", description: "Bronze to Diamond: discount %, number of signs and the sizes each sign may use." },
    { path: "/app/bundle-deals/fitout-pricing", title: "Sizes & Pricing", description: "Sign size price list, discount rules and extra signs." },
    { path: "/app/bundle-deals/fitout-businesses", title: "Business Types", description: "Business types, recommended bundle, placements, wording ideas and ready-made design collections." },
    { path: "/app/bundle-deals/fitout-extras", title: "Extras", description: "Remote, backboard, outdoor, installation, delivery — per sign or per order." },
    { path: "/app/bundle-deals/fitout-settings", title: "Designs, Texts & Quotes", description: "Design options, design library collections, page texts, hero sign and quote settings." },
    { path: "/app/bundle-deals/fitout-landing", title: "Landing Page", description: "The Bulk Bundles home page: hero, features, tier cards, business boxes, what's included and price reference." },
    { path: "/app/bundle-deals/fitout-quotes", title: "Quote Requests", description: "Quote requests sent from the storefront, with status and draft order links." },
];

// Saves one or more config sections via the route's action (handleFitoutSave).
export function useFitoutSave() {
    const fetcher = useFetcher<{ success?: boolean; error?: string; errors?: string[]; config?: FitoutConfig }>();
    const shopify = useAppBridge();
    const [errors, setErrors] = useState<string[]>([]);

    useEffect(() => {
        if (!fetcher.data) return;
        if (fetcher.data.success) {
            shopify.toast.show("Saved — live on your store");
            setErrors([]);
        } else if (fetcher.data.error) {
            shopify.toast.show(fetcher.data.error, { isError: true });
            setErrors(fetcher.data.errors || [fetcher.data.error]);
        }
    }, [fetcher.data, shopify]);

    return {
        save: (patch: Partial<Record<FitoutSection, unknown>>) =>
            fetcher.submit({ patch: JSON.stringify(patch) }, { method: "post" }),
        saving: fetcher.state !== "idle",
        errors,
        saved: fetcher.data?.config,
    };
}

export function FitoutNav({ current }: { current: string }) {
    return (
        <div className="moz-fitout-nav">
            <s-link href="/app/bundle-deals">← Bulk &amp; Bundle Deals</s-link>
            <span className="moz-fitout-nav__links">
                {FITOUT_PAGES.map((p) => (
                    <Link key={p.path} to={p.path} className={p.path === current ? "is-active" : ""}>{p.title}</Link>
                ))}
            </span>
        </div>
    );
}

export function SaveBar({ onSave, onReset, saving, errors, note }: { onSave: () => void; onReset?: () => void; saving: boolean; errors: string[]; note?: ReactNode }) {
    return (
        <div className="moz-fitout-save">
            <div className="moz-fitout-save__row">
                <span className="moz-fitout-save__note">{note || "Changes go live on the storefront as soon as you save."}</span>
                <s-stack direction="inline" gap="base">
                    {onReset ? (
                        <s-button variant="tertiary" onClick={onReset}>Reset to defaults</s-button>
                    ) : null}
                    <s-button variant="primary" onClick={onSave} {...(saving ? { loading: true } : {})}>Save</s-button>
                </s-stack>
            </div>
            {errors.length ? (
                <ul className="moz-fitout-errors">
                    {errors.map((e) => <li key={e}>{e}</li>)}
                </ul>
            ) : null}
        </div>
    );
}

// Text list edited as one item per line.
export function LinesInput({ value, onChange, rows = 4, placeholder }: { value: string[]; onChange: (v: string[]) => void; rows?: number; placeholder?: string }) {
    const parse = (text: string) => text.split("\n").map((x) => x.trim()).filter(Boolean);
    const joined = value.join("\n");
    const [draft, setDraft] = useState(joined);
    // Follow outside changes (reset / saved data) without fighting the user's typing.
    useEffect(() => {
        setDraft((d) => (parse(d).join("\n") === joined ? d : joined));
    }, [joined]);
    return (
        <textarea
            rows={rows}
            value={draft}
            placeholder={placeholder}
            style={{ width: "100%" }}
            onChange={(e) => {
                setDraft(e.target.value);
                onChange(parse(e.target.value));
            }}
        />
    );
}

// Pick sizes (cm) from the price list.
export function SizeChips({ sizes, value, onChange }: { sizes: { cm: number; label: string; price: number }[]; value: number[]; onChange: (v: number[]) => void }) {
    return (
        <span className="moz-fitout-chips">
            {sizes.map((s) => {
                const on = value.includes(s.cm);
                return (
                    <button
                        type="button"
                        key={s.cm}
                        className={"moz-fitout-chip" + (on ? " is-on" : "")}
                        title={s.label + " — $" + s.price.toFixed(2)}
                        onClick={() => onChange(on ? value.filter((x) => x !== s.cm) : [...value, s.cm].sort((a, b) => a - b))}
                    >
                        {s.cm} cm
                    </button>
                );
            })}
        </span>
    );
}

export function moveItem<T>(list: T[], index: number, delta: number): T[] {
    const next = list.slice();
    const target = index + delta;
    if (target < 0 || target >= next.length) return next;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
}

export const aud = (n: number) => "$" + (Number(n) || 0).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Business-type icon: custom image when set, else the line icon.
export function FitoutIcon({ icon, iconUrl, size = 22 }: { icon: string; iconUrl?: string; size?: number }) {
    if (iconUrl) return <img src={iconUrl} alt="" width={size} height={size} className="moz-fitout-icon moz-fitout-icon--img" />;
    return <span className="moz-fitout-icon" dangerouslySetInnerHTML={{ __html: fitoutIconSvg(icon, size) }} />;
}

export function IconPicker({ value, onChange }: { value: string; onChange: (key: string) => void }) {
    return (
        <span className="moz-fitout-icons">
            {FITOUT_ICON_KEYS.map((key) => (
                <button
                    type="button"
                    key={key}
                    title={FITOUT_ICONS[key].label}
                    aria-label={FITOUT_ICONS[key].label}
                    className={"moz-fitout-iconpick" + (value === key ? " is-on" : "")}
                    onClick={() => onChange(key)}
                    dangerouslySetInnerHTML={{ __html: fitoutIconSvg(key, 22) }}
                />
            ))}
        </span>
    );
}

// Multi-select of the built-in neon symbols (order = order of clicks). Empty = automatic list.
export function SymbolPicker({ value, auto, onChange }: { value: string[]; auto: string[]; onChange: (keys: string[]) => void }) {
    const shown = value.length ? value : auto;
    const toggle = (key: string) => {
        const base = value.length ? value : [];
        onChange(base.includes(key) ? base.filter((k) => k !== key) : [...base, key].slice(0, 12));
    };
    return (
        <div>
            <span className="moz-fitout-icons">
                {NEON_SYMBOL_KEYS.map((key) => (
                    <button
                        type="button"
                        key={key}
                        title={NEON_SYMBOLS[key].label}
                        aria-label={NEON_SYMBOLS[key].label}
                        aria-pressed={value.includes(key)}
                        className={"moz-fitout-iconpick" + (value.includes(key) ? " is-on" : !value.length && auto.includes(key) ? " is-auto" : "")}
                        onClick={() => toggle(key)}
                        dangerouslySetInnerHTML={{ __html: neonSymbolSvg(key, 22) }}
                    />
                ))}
            </span>
            <small style={{ display: "block", marginTop: 6 }}>
                {value.length ? "Picked: " : "Automatic (from the icon): "}
                {shown.map((k) => NEON_SYMBOLS[k]?.label).filter(Boolean).join(", ")}
                {value.length ? (
                    <>
                        {" · "}
                        <button type="button" className="moz-fitout-linkbtn" onClick={() => onChange([])}>Use automatic</button>
                    </>
                ) : null}
            </small>
        </div>
    );
}

// Pick existing Shopify products as ready-made designs (App Bridge resource picker).
export function DesignProductPicker({ value, onChange }: { value: FitoutDesign[]; onChange: (v: FitoutDesign[]) => void }) {
    const shopify = useAppBridge();
    const pick = async () => {
        try {
            const picker = (shopify as unknown as { resourcePicker: (o: object) => Promise<unknown> }).resourcePicker;
            const selected = (await picker({
                type: "product",
                multiple: true,
                action: "select",
                filter: { variants: false, draft: false, archived: false },
                selectionIds: value.filter((d) => d.id).map((d) => ({ id: d.id })),
            })) as Array<{ id: string; handle?: string; title?: string; images?: Array<{ originalSrc?: string; url?: string }>; featuredImage?: { url?: string } }> | undefined;
            if (!selected) return;
            onChange(
                selected
                    .filter((p) => p.handle)
                    .map((p) => ({
                        id: p.id,
                        handle: String(p.handle),
                        title: String(p.title || p.handle),
                        image: String(p.images?.[0]?.originalSrc || p.images?.[0]?.url || p.featuredImage?.url || ""),
                    })),
            );
        } catch (err) {
            console.error("Product picker failed", err);
            shopify.toast.show("Could not open the product picker", { isError: true });
        }
    };
    return (
        <div>
            <div className="moz-fitout-designs">
                {value.map((d) => (
                    <span key={d.handle} className="moz-fitout-design" title={d.title}>
                        {d.image ? <img src={d.image + (d.image.includes("?") ? "&" : "?") + "width=120"} alt="" /> : <span className="moz-fitout-design__noimg">No image</span>}
                        <span className="moz-fitout-design__title">{d.title}</span>
                        <button type="button" aria-label={"Remove " + d.title} onClick={() => onChange(value.filter((x) => x.handle !== d.handle))}>×</button>
                    </span>
                ))}
            </div>
            <s-stack direction="inline" gap="base">
                <s-button onClick={pick}>{value.length ? "Change products (" + value.length + ")" : "Select products"}</s-button>
                {value.length ? <s-button variant="tertiary" tone="critical" onClick={() => onChange([])}>Clear all</s-button> : null}
            </s-stack>
        </div>
    );
}

// Compact icon chooser (dropdown + preview) for lists.
export function IconSelect({ value, onChange }: { value: string; onChange: (key: string) => void }) {
    return (
        <span className="moz-fitout-iconselect">
            <span className="moz-fitout-icon" dangerouslySetInnerHTML={{ __html: fitoutIconSvg(value, 20) }} />
            <select value={value} onChange={(e) => onChange(e.target.value)}>
                {FITOUT_ICON_KEYS.map((key) => <option key={key} value={key}>{FITOUT_ICONS[key].label}</option>)}
            </select>
        </span>
    );
}
