import type { NextRequest } from "next/server";

import type { CustomMiddleware } from "./chain";

type ContentSecurityPolicyDirective = {
    directive: string;
    values: Array<string | undefined>;
};

// Videos come directly from the media service. In production, it has the same origin as the site.
const mediaOrigin = process.env.MEDIA_PUBLIC_URL && new URL(process.env.MEDIA_PUBLIC_URL).origin;

const contentSecurityPolicyDirectives: ContentSecurityPolicyDirective[] = [
    { directive: "default-src", values: ["'none'"] }, // Restrict any content not explicitly allowed
    { directive: "connect-src", values: ["'self'", mediaOrigin, process.env.NODE_ENV === "development" ? "ws:" : undefined] },
    { directive: "style-src-elem", values: ["'self'", "'unsafe-inline'"] },
    { directive: "script-src-elem", values: ["'self'", "'unsafe-inline'"] },
    { directive: "img-src", values: ["'self'", "data:", process.env.ADMIN_URL] },
    { directive: "media-src", values: ["'self'", "data:", "blob:", mediaOrigin] },
    { directive: "worker-src", values: ["blob:"] }, // hls.js
    { directive: "style-src-attr", values: ["'unsafe-inline'"] },
    { directive: "font-src", values: ["'self'", "data:"] },
    { directive: "frame-ancestors", values: [process.env.ADMIN_URL ?? "https:"] },
];

if (process.env.NODE_ENV === "development") {
    contentSecurityPolicyDirectives.push({ directive: "script-src", values: ["'unsafe-eval'"] });
}

const contentSecurityPolicy = contentSecurityPolicyDirectives
    .map((directive) => `${directive.directive} ${directive.values.filter((value) => value !== undefined).join(" ")}`)
    .join("; ");

export function withContentSecurityPolicyHeadersMiddleware(middleware: CustomMiddleware) {
    return async (request: NextRequest) => {
        const response = await middleware(request);

        response.headers.set("Content-Security-Policy", contentSecurityPolicy);

        if (process.env.ADMIN_URL) {
            response.headers.set("Access-Control-Allow-Origin", process.env.ADMIN_URL);
        }

        return response;
    };
}
