import { Fragment, useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useSearchParams } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { FitoutNav } from "../components/fitout-admin";

const STATUSES = [
    { key: "NEW", label: "New" },
    { key: "CONTACTED", label: "Contacted" },
    { key: "QUOTED", label: "Quote sent" },
    { key: "ORDERED", label: "Ordered" },
    { key: "CLOSED", label: "Closed" },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { session } = await authenticate.admin(request);
    const url = new URL(request.url);
    const status = url.searchParams.get("status") || "";
    const where: any = { shop: session.shop };
    if (STATUSES.some((s) => s.key === status)) where.status = status;
    const [quotes, counts] = await Promise.all([
        db.fitoutQuote.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 }),
        db.fitoutQuote.groupBy({ by: ["status"], where: { shop: session.shop }, _count: { _all: true } }),
    ]);
    return {
        storeHandle: session.shop.replace(/\.myshopify\.com$/, ""),
        status,
        counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<string, number>,
        quotes: quotes.map((q) => ({ ...q, createdAt: q.createdAt.toISOString(), updatedAt: q.updatedAt.toISOString(), notifiedAt: q.notifiedAt ? q.notifiedAt.toISOString() : null })),
    };
};

export const action = async ({ request }: ActionFunctionArgs) => {
    const { session } = await authenticate.admin(request);
    const form = await request.formData();
    const id = String(form.get("id") || "");
    const intent = String(form.get("intent") || "");
    if (!id) return { error: "Missing quote" };
    if (intent === "status") {
        const status = String(form.get("status") || "");
        if (!STATUSES.some((s) => s.key === status)) return { error: "Unknown status" };
        await db.fitoutQuote.updateMany({ where: { id, shop: session.shop }, data: { status } });
        return { success: true, message: "Status updated" };
    }
    if (intent === "delete") {
        await db.fitoutQuote.deleteMany({ where: { id, shop: session.shop } });
        return { success: true, message: "Quote request deleted" };
    }
    return { error: "Unknown action" };
};

type Line = { title: string; price: number; properties: { key: string; value: string }[] };

function parseDetails(json: string): { summary: string; totalText: string; lines: Line[] } {
    try {
        const d = JSON.parse(json);
        return { summary: d.summary || "", totalText: d.totalText || "", lines: Array.isArray(d.lines) ? d.lines : [] };
    } catch {
        return { summary: "", totalText: "", lines: [] };
    }
}

export default function FitoutQuotesPage() {
    const { quotes, counts, status, storeHandle } = useLoaderData<typeof loader>();
    const fetcher = useFetcher<{ success?: boolean; error?: string; message?: string }>();
    const shopify = useAppBridge();
    const [, setParams] = useSearchParams();
    const [open, setOpen] = useState<string | null>(null);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);

    useEffect(() => {
        if (fetcher.data?.success) shopify.toast.show(fetcher.data.message || "Saved");
        if (fetcher.data?.error) shopify.toast.show(fetcher.data.error, { isError: true });
    }, [fetcher.data, shopify]);

    return (
        <s-page heading="Fitout Bundle — Quote Requests">
            <FitoutNav current="/app/bundle-deals/fitout-quotes" />
            <s-section heading="Quote requests from the storefront">
                <div className="moz-period" style={{ marginBottom: 12 }}>
                    <button type="button" className={"moz-period__btn" + (!status ? " is-active" : "")} onClick={() => setParams({})}>All ({total})</button>
                    {STATUSES.map((s) => (
                        <button type="button" key={s.key} className={"moz-period__btn" + (status === s.key ? " is-active" : "")} onClick={() => setParams({ status: s.key })}>
                            {s.label} ({counts[s.key] || 0})
                        </button>
                    ))}
                </div>
                {!quotes.length ? (
                    <div className="moz-empty">No quote requests yet. They appear here when a customer sends a bundle as a quote request.</div>
                ) : (
                    <table>
                        <thead>
                            <tr><th>Date</th><th>Customer</th><th>Bundle</th><th>Estimate</th><th>Draft order</th><th>Status</th><th></th></tr>
                        </thead>
                        <tbody>
                            {quotes.map((q) => {
                                const d = parseDetails(q.propertiesJson);
                                const isOpen = open === q.id;
                                return (
                                    <Fragment key={q.id}>
                                        <tr key={q.id}>
                                            <td style={{ whiteSpace: "nowrap" }}>{new Date(q.createdAt).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" })}</td>
                                            <td>
                                                <b>{q.customerName}</b>
                                                {q.businessName ? <div>{q.businessName}</div> : null}
                                                <div><a href={"mailto:" + q.customerEmail}>{q.customerEmail}</a></div>
                                                {q.customerPhone ? <div>{q.customerPhone}</div> : null}
                                            </td>
                                            <td>
                                                {d.summary || q.tier || "—"}
                                                {q.mode === "hero_3d" ? <div className="moz-fitout-price">3D hero sign only (other signs ordered via cart)</div> : null}
                                                {q.businessType ? <div className="moz-fitout-price">{q.businessType}</div> : null}
                                            </td>
                                            <td style={{ whiteSpace: "nowrap" }}>{d.totalText || "$" + q.total.toFixed(2)}</td>
                                            <td>
                                                {q.draftOrderId ? (
                                                    <s-button href={`https://admin.shopify.com/store/${storeHandle}/draft_orders/${q.draftOrderId.split("/").pop()}`} target="_blank">
                                                        {q.draftOrderName || "Open draft"}
                                                    </s-button>
                                                ) : (
                                                    <span className="moz-fitout-price" title={q.draftError || ""}>{q.draftError ? "Not created (see Help)" : "—"}</span>
                                                )}
                                            </td>
                                            <td>
                                                <select
                                                    value={q.status}
                                                    onChange={(e) => fetcher.submit({ intent: "status", id: q.id, status: e.target.value }, { method: "post" })}
                                                >
                                                    {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                                                </select>
                                            </td>
                                            <td>
                                                <span className="moz-fitout-actions">
                                                    <button type="button" className="moz-fitout-iconbtn" onClick={() => setOpen(isOpen ? null : q.id)}>{isOpen ? "Hide" : "Details"}</button>
                                                    <fetcher.Form method="post">
                                                        <input type="hidden" name="intent" value="delete" />
                                                        <input type="hidden" name="id" value={q.id} />
                                                        <button type="submit" className="moz-fitout-iconbtn moz-fitout-iconbtn--danger" data-confirm={`Delete the quote request from ${q.customerName}?`}>Delete</button>
                                                    </fetcher.Form>
                                                </span>
                                            </td>
                                        </tr>
                                        {isOpen ? (
                                            <tr key={q.id + "-d"}>
                                                <td colSpan={7} style={{ background: "#fafafa" }}>
                                                    {q.location ? <div><b>Location:</b> {q.location}</div> : null}
                                                    {q.notes ? <div><b>Notes:</b> {q.notes}</div> : null}
                                                    {d.lines.map((line, i) => (
                                                        <div key={i} style={{ marginTop: 10 }}>
                                                            <b>{line.title}</b> — ${Number(line.price || 0).toFixed(2)}
                                                            <dl className="moz-fitout-props">
                                                                {line.properties.filter((p) => !p.key.startsWith("_")).map((p, k) => (
                                                                    <Fragment key={k}>
                                                                        <dt key={"k" + k}>{p.key}</dt>
                                                                        <dd key={"v" + k}>{/^https?:\/\//i.test(p.value) ? <a href={p.value} target="_blank" rel="noreferrer">Open file</a> : p.value}</dd>
                                                                    </Fragment>
                                                                ))}
                                                            </dl>
                                                        </div>
                                                    ))}
                                                    {q.draftError ? (
                                                        <p className="moz-fitout-price" style={{ marginTop: 10 }}>
                                                            Draft order was not created: {q.draftError}. If it mentions access or permission, open the app once and approve the
                                                            “draft orders” permission, then create the draft order manually for this request.
                                                        </p>
                                                    ) : null}
                                                    <p className="moz-fitout-price">
                                                        Team e-mail: {q.notifiedAt ? "sent " + new Date(q.notifiedAt).toLocaleString("en-AU") : "not sent (check the notification e-mail / RESEND settings)"}
                                                    </p>
                                                </td>
                                            </tr>
                                        ) : null}
                                    </Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </s-section>
        </s-page>
    );
}
