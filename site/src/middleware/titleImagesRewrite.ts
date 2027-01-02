import { SYSTEM_USER_NAME } from "@src/auth/constants";
import { type NextRequest, NextResponse } from "next/server";

import type { CustomMiddleware } from "./chain";

const TITLE_IMAGE_PATH = /^\/title-images\/[0-9a-f-]+\/(poster|backdrop|(logo|thumbnail)\/[a-z]{2})\/\d+$/;
const SITE_IMAGE_PATH = /^\/site-images\/upload-[0-9a-f-]+\.\w+\/\d+$/;

/** Loads the images of titles and blocks from the API, which only delivers them to logged-in users. */
export function withTitleImagesRewriteMiddleware(middleware: CustomMiddleware) {
    return async (request: NextRequest) => {
        const { pathname, search } = request.nextUrl;
        if (!TITLE_IMAGE_PATH.test(pathname) && !SITE_IMAGE_PATH.test(pathname)) {
            return middleware(request);
        }
        const credentials = Buffer.from(`${SYSTEM_USER_NAME}:${process.env.API_BASIC_AUTH_SYSTEM_USER_PASSWORD}`).toString("base64");
        const headers = new Headers({ accept: request.headers.get("accept") ?? "", authorization: `Basic ${credentials}` });
        return NextResponse.rewrite(new URL(`${process.env.API_URL_INTERNAL}${pathname}${search}`), { request: { headers } });
    };
}
