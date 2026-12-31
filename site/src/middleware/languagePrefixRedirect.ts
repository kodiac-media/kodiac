import { getSiteConfig } from "@src/util/siteConfig";
import { type NextRequest, NextResponse } from "next/server";

import type { CustomMiddleware } from "./chain";

/** Older links contain the language, for example `/en/movies`. */
export function withLanguagePrefixRedirectMiddleware(middleware: CustomMiddleware) {
    return async (request: NextRequest) => {
        const [, firstSegment, ...path] = request.nextUrl.pathname.split("/");
        if (getSiteConfig().languages.includes(firstSegment)) {
            return NextResponse.redirect(new URL(`/${path.join("/")}${request.nextUrl.search}`, getSiteConfig().url));
        }
        return middleware(request);
    };
}
