import { previewParams } from "@dextinity/site-nextjs/server";
import { getPreferredLanguage } from "@src/util/getPreferredLanguage";
import { getSiteConfig } from "@src/util/siteConfig";
import { type NextRequest, NextResponse } from "next/server";

import type { CustomMiddleware } from "./chain";

export type VisibilityParam = "default" | "invisiblePages" | "invisibleBlocks";

/**
 * Rewrite request to include the visibility of the preview and the language of the browser in the path, so the route can have
 * [visibility] and [language] as parameters.
 *
 * Doing this in the middleware makes it possible to keep static rendering, as the page doesn't need to read cookies and headers.
 */
export function withPageRewriteMiddleware(middleware: CustomMiddleware) {
    return async (request: NextRequest) => {
        const headers = request.headers;
        const preview = await previewParams({ skipDraftModeCheck: true });
        let visibilityParam: VisibilityParam = "default";
        if (preview?.previewData) {
            visibilityParam = preview.previewData.includeInvisible ? "invisibleBlocks" : "invisiblePages";
        }

        const { pathname, search } = request.nextUrl;
        const language = getPreferredLanguage(headers.get("accept-language"), getSiteConfig().languages);
        const route = pathname === "/graphql" ? pathname : `/${language}${pathname}`;

        return NextResponse.rewrite(new URL(`/${visibilityParam}${route}${search}`, request.url), { request: { headers } });
    };
}
