import type { Request } from "express";
import { describe, expect, it } from "vitest";

import { getClientInfo, parseAuthorization } from "./credentials";

function createRequest({ method = "GET", headers = {}, query = {} }: { method?: string; headers?: Record<string, string>; query?: object }): Request {
    return { method, query, get: (name: string) => headers[name] } as unknown as Request;
}

describe("parseAuthorization", () => {
    it("reads all values", () => {
        expect(
            parseAuthorization('MediaBrowser Client="Swiftfin", Device="Anna%27s iPhone", DeviceId="abc=", Version="1.4", Token="secret"'),
        ).toEqual({
            client: "Swiftfin",
            device: "Anna's iPhone",
            deviceId: "abc=",
            version: "1.4",
            token: "secret",
        });
    });

    it("keeps values that are not URL encoded", () => {
        expect(parseAuthorization('MediaBrowser Device="100% TV"').device).toBe("100% TV");
    });

    it("ignores other kinds of authorization", () => {
        expect(parseAuthorization('Bearer Token="secret"').token).toBeUndefined();
        expect(parseAuthorization(undefined).token).toBeUndefined();
    });
});

describe("getClientInfo", () => {
    it("reads the token from the headers and the URL", () => {
        expect(getClientInfo(createRequest({ headers: { "x-emby-token": "header" } })).token).toBe("header");
        expect(getClientInfo(createRequest({ query: { ApiKey: "url" } })).token).toBe("url");
        expect(getClientInfo(createRequest({ query: { api_key: "url" } })).token).toBe("url");
    });

    it("does not accept a token in the URL for changes", () => {
        expect(getClientInfo(createRequest({ method: "POST", query: { ApiKey: "url" } })).token).toBeUndefined();
    });
});
