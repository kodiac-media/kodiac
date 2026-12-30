import { previewParams } from "@dextinity/site-nextjs/server";
import { type NextRequest, NextResponse } from "next/server";

import type { CustomMiddleware } from "./chain";

export type VisibilityParam = "default" | "invisiblePages" | "invisibleBlocks";

/**
 * Rewrite request to include the visibility of the preview in the path, so the route can have [visibility] as parameter.
 *
 * Doing this in the middleware makes it possible to keep static rendering, as the page doesn't need to read the preview cookie.
 */
export function withVisibilityRewriteMiddleware(middleware: CustomMiddleware) {
    return async (request: NextRequest) => {
        const headers = request.headers;
        const preview = await previewParams({ skipDraftModeCheck: true });
        let visibilityParam: VisibilityParam = "default";
        if (preview?.previewData) {
            visibilityParam = preview.previewData.includeInvisible ? "invisibleBlocks" : "invisiblePages";
        }

        return NextResponse.rewrite(
            new URL(
                `/${visibilityParam}${request.nextUrl.pathname}${
                    request.nextUrl.searchParams.toString().length > 0 ? `?${request.nextUrl.searchParams.toString()}` : ""
                }`,
                request.url,
            ),
            { request: { headers } },
        );
    };
}
