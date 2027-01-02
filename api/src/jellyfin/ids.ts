import type { Config } from "@src/config/config";
import { createHash, createHmac } from "crypto";

const ID = /^[0-9a-f]{32}$/;
const KEY_LABEL = "kodiac-jellyfin";

/** Jellyfin writes IDs without dashes. */
export function toJellyfinId(id: string): string {
    return id.replaceAll("-", "").toLowerCase();
}

/** Accepts both spellings, because clients change it. Returns `null` if it is no ID. */
export function fromJellyfinId(id: string): string | null {
    const digits = toJellyfinId(id);
    return ID.test(digits) ? digits.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : null;
}

/** For everything that has no ID in Kodiac, such as genres. */
export function createIdFromName(name: string): string {
    return createHash("sha256").update(name).digest("hex").slice(0, 32);
}

/** Stays the same as long as the secret of the installation does. */
export function createInstallationId(config: Config, name: string): string {
    return createHmac("sha256", config.mediaService.token).update(`${KEY_LABEL}:${name}`).digest("hex").slice(0, 32);
}
