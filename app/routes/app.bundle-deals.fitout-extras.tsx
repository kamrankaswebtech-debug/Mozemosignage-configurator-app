import { useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { handleFitoutSave, loadFitoutConfig } from "../utils/fitout.server";
import { defaultSection, type FitoutExtra } from "../utils/fitout-config";
import { FitoutNav, SaveBar, moveItem, useFitoutSave } from "../components/fitout-admin";

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    const { config } = await loadFitoutConfig(admin);
    return { extras: config.extras };
};

export const action = async ({ request }: ActionFunctionArgs) => {
    const { admin } = await authenticate.admin(request);
    return handleFitoutSave(admin, request);
};

export default function FitoutExtrasPage() {
    const data = useLoaderData<typeof loader>();
    const [extras, setExtras] = useState<FitoutExtra[]>(data.extras);
    const { save, saving, errors, saved } = useFitoutSave();
    useEffect(() => { if (saved) setExtras(saved.extras); }, [saved]);
    const update = (i: number, patch: Partial<FitoutExtra>) => setExtras((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));

    return (
        <s-page heading="Fitout Bundle — Extras">
            <FitoutNav current="/app/bundle-deals/fitout-extras" />
            <SaveBar saving={saving} errors={errors} onSave={() => save({ extras })} onReset={() => setExtras(defaultSection("extras"))} />
            <s-section heading={`Extras (${extras.length})`}>
                <p className="moz-section-hint">
                    <b>Per sign</b>: a tick box on every sign (price × number of signs ticked). <b>Per order</b>: one tick box on the review step.
                    <br />
                    <b>Fixed price</b> adds the price · <b>Free</b> shows “Included” · <b>Quote</b> has no price: choosing it sends the bundle as a quote request instead of Add to cart.
                    <br />
                    Shipping is calculated by Shopify at checkout (Settings → Shipping and delivery). Only add a “Delivery” extra if you want a fixed delivery fee in the configurator.
                </p>
                <table className="moz-fitout-table">
                    <thead>
                        <tr><th>Show</th><th>Name &amp; description</th><th>Applies</th><th>Type</th><th>Price</th><th>Bundle discount</th><th>Ticked by default</th><th></th></tr>
                    </thead>
                    <tbody>
                        {extras.map((x, i) => (
                            <tr key={i}>
                                <td><input type="checkbox" checked={x.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} /></td>
                                <td style={{ minWidth: 220 }}>
                                    <input value={x.label} onChange={(e) => update(i, { label: e.target.value })} />
                                    <input style={{ marginTop: 6 }} value={x.description} placeholder="Short description (optional)" onChange={(e) => update(i, { description: e.target.value })} />
                                </td>
                                <td>
                                    <select value={x.scope} onChange={(e) => update(i, { scope: e.target.value as FitoutExtra["scope"] })}>
                                        <option value="sign">Per sign</option>
                                        <option value="order">Per order</option>
                                    </select>
                                </td>
                                <td>
                                    <select value={x.type} onChange={(e) => update(i, { type: e.target.value as FitoutExtra["type"] })}>
                                        <option value="price">Fixed price</option>
                                        <option value="free">Free</option>
                                        <option value="quote">Quote</option>
                                    </select>
                                </td>
                                <td style={{ minWidth: 100 }}>
                                    {x.type === "price" ? (
                                        <input type="number" min={0} step="0.01" value={x.price} onChange={(e) => update(i, { price: Number(e.target.value) })} />
                                    ) : (
                                        <span className="moz-fitout-price">—</span>
                                    )}
                                </td>
                                <td><input type="checkbox" disabled={x.type !== "price"} checked={x.discountable} onChange={(e) => update(i, { discountable: e.target.checked })} /></td>
                                <td><input type="checkbox" checked={x.preselected} onChange={(e) => update(i, { preselected: e.target.checked })} /></td>
                                <td>
                                    <span className="moz-fitout-actions">
                                        <button type="button" className="moz-fitout-iconbtn" disabled={i === 0} onClick={() => setExtras(moveItem(extras, i, -1))}>↑</button>
                                        <button type="button" className="moz-fitout-iconbtn" disabled={i === extras.length - 1} onClick={() => setExtras(moveItem(extras, i, 1))}>↓</button>
                                        <button type="button" className="moz-fitout-iconbtn moz-fitout-iconbtn--danger" onClick={() => setExtras(extras.filter((_, j) => j !== i))}>Remove</button>
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div style={{ marginTop: 10 }}>
                    <s-button onClick={() => setExtras([...extras, { id: "", label: "New extra", description: "", scope: "sign", type: "price", price: 0, discountable: false, preselected: false, enabled: true }])}>+ Add extra</s-button>
                </div>
            </s-section>
        </s-page>
    );
}
