import type { Request } from "express";

type Query = Request["query"];

/** Jellyfin ignores the case of names, and clients make use of it. */
export function getQueryValues(query: Query, name: string): string[] {
    return Object.entries(query)
        .filter(([key]) => key.toLowerCase() === name.toLowerCase())
        .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
        .filter((value): value is string => typeof value === "string" && value !== "");
}

export function getQueryValue(query: Query, name: string): string | undefined {
    return getQueryValues(query, name).at(0);
}

/** Clients repeat the name or separate the values. */
export function getQueryList(query: Query, name: string, separator: string | RegExp = ","): string[] {
    return getQueryValues(query, name).flatMap((value) => value.split(separator).filter(Boolean));
}

export function getQueryNumber(query: Query, name: string): number | undefined {
    const value = Number(getQueryValue(query, name) ?? NaN);
    return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

export function getQueryBoolean(query: Query, name: string): boolean | undefined {
    const value = getQueryValue(query, name)?.toLowerCase();
    return value === "true" ? true : value === "false" ? false : undefined;
}
