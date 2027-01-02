import type { Request } from "express";

import { getQueryValue } from "./query";

export interface ClientInfo {
    token?: string;
    client?: string;
    device?: string;
    deviceId?: string;
    version?: string;
}

/** Reads the header `MediaBrowser Client="…", Device="…", Token="…"`. Values can be URL encoded. */
export function parseAuthorization(header: string | undefined): ClientInfo {
    const fields = header?.match(/^(?:MediaBrowser|Emby)\s+([^]*)$/i)?.[1] ?? "";
    const values = new Map([...fields.matchAll(/(\w+)="([^"]*)"/g)].map(([, name, value]) => [name.toLowerCase(), decode(value)]));
    return {
        token: values.get("token") || undefined,
        client: values.get("client"),
        device: values.get("device"),
        deviceId: values.get("deviceid"),
        version: values.get("version"),
    };
}

export function getClientInfo(request: Request): ClientInfo {
    const info = parseAuthorization(request.get("authorization") ?? request.get("x-emby-authorization"));
    return { ...info, token: info.token ?? (request.get("x-emby-token") || getTokenFromUrl(request)) };
}

/** Players load videos and subtitles without headers. Nothing can be changed with such a token. */
function getTokenFromUrl(request: Request): string | undefined {
    return ["GET", "HEAD"].includes(request.method) ? (getQueryValue(request.query, "ApiKey") ?? getQueryValue(request.query, "api_key")) : undefined;
}

function decode(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}
