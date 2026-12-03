import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { loadFitoutConfig } from "../utils/fitout.server";

// GET /apps/neon-pricing/fitout-config — the Fitout Bundle configuration for the storefront.
// The theme block normally reads it straight from Liquid (app.metafields); this is the fallback
// for when Liquid has no value yet (nothing saved in Admin -> document defaults are served).
export async function loader({ request }: LoaderFunctionArgs) {
    const { admin } = await authenticate.public.appProxy(request);
    if (!admin) {
        return Response.json({ error: "Unauthorized or app not installed on this shop" }, { status: 401 });
    }
    try {
        const { config } = await loadFitoutConfig(admin);
        return Response.json({ config }, { headers: { "Cache-Control": "public, max-age=60" } });
    } catch (err) {
        console.error("Fitout config proxy: failed", err);
        return Response.json({ error: "Configuration temporarily unavailable" }, { status: 503 });
    }
}
