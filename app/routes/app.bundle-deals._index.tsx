import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { HubCardGrid } from "../components/admin-ui";
import { FITOUT_PAGES } from "../components/fitout-admin";
import { ensureFitoutConfigSaved } from "../utils/fitout.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
    const { admin, session } = await authenticate.admin(request);
    // First visit: store the pricing-guide defaults so the storefront block can read them from Liquid.
    await ensureFitoutConfigSaved(admin);
    let newQuotes = 0;
    try {
        newQuotes = await db.fitoutQuote.count({ where: { shop: session.shop, status: "NEW" } });
    } catch {
        newQuotes = 0;
    }
    return { newQuotes };
};

export default function BundleDealsHub() {
    const { newQuotes } = useLoaderData<typeof loader>();
    const classic = [
        { title: "Packages", desc: "Manage base package options and their pricing.", href: "/app/bundle-deals/packages" },
        { title: "Add-ons", desc: "Manage optional add-ons and their extra pricing.", href: "/app/bundle-deals/addons" },
    ];
    const fitout = FITOUT_PAGES.map((p) => ({
        title: p.title + (p.path.endsWith("fitout-quotes") && newQuotes ? ` (${newQuotes} new)` : ""),
        description: p.description,
        path: p.path,
    }));

    return (
        <s-page heading="Bulk & Bundle Deals Configurator">
            <s-section heading="Fitout Bundle Configurator (Bronze → Diamond)">
                <p className="moz-hub-intro">
                    The multi-sign commercial fitout configurator (theme block “Fitout Bundle Config.”): business type, bundle tier, per-sign size, design
                    (ready-made, wording or logo), extras, live price with bulk discount, Add to cart or quote request. Changes appear on your store as soon as you save.
                </p>
                <HubCardGrid items={fitout} />
            </s-section>
            <s-section heading="Classic Bundle Deals block">
                <p className="moz-hub-intro">
                    Base packages and add-ons for the simple “Bundle Deals Config.” block. It keeps working as before and is independent from the Fitout Bundle Configurator.
                </p>
                <HubCardGrid items={classic.map((card) => ({ title: card.title, description: card.desc, path: card.href }))} />
            </s-section>
        </s-page>
    );
}
