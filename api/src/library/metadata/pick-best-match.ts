import { NotFoundReason } from "../entities/library.enums";
import type { MetadataCandidate } from "./metadata-provider";

export const MAX_YEAR_DIFFERENCE = 1;

/** Makes different spellings of the same name equal, for example `Amélie & Co.` and `amelie and co` */
export function normalizeName(name: string): string {
    return name
        .toLowerCase()
        .replaceAll("&", " and ")
        .replaceAll("ß", "ss")
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .replace(/['’]/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
}

/** Ignores different spellings. Names without letters and numbers have to be identical, because nothing is left of them. */
export function isSameName(a: string | null | undefined, b: string | null | undefined): boolean {
    return a === b || Boolean(a && b && normalizeName(a) && normalizeName(a) === normalizeName(b));
}

/** Files with the same key belong to the same title. */
export function getDetectedKey({ title, year }: { title: string; year?: number | null }): string {
    return [normalizeName(title) || title, year].filter(Boolean).join("|");
}

/** Returns nothing if no candidate is certain enough. `candidates` are ordered by relevance. */
export function pickBestMatch(candidates: MetadataCandidate[], detected: { name: string; year?: number | null }): MetadataCandidate | undefined {
    const detectedName = normalizeName(detected.name);
    const hasSameName = (candidate: MetadataCandidate) => hasName(candidate, detectedName);

    const { year } = detected;
    if (year) {
        const getDifference = (candidate: MetadataCandidate) => (candidate.year ? Math.abs(candidate.year - year) : Infinity);
        return (
            candidates.find((candidate) => hasSameName(candidate) && getDifference(candidate) === 0) ??
            candidates.find((candidate) => hasSameName(candidate) && getDifference(candidate) <= MAX_YEAR_DIFFERENCE) ??
            // The search also finds alternative names that are not part of the result
            candidates.slice(0, 1).find((candidate) => getDifference(candidate) === 0)
        );
    }

    return (
        candidates.find(hasSameName) ??
        candidates.slice(0, 1).find((candidate) => candidates.length === 1 || normalizeName(candidate.name).startsWith(`${detectedName} `))
    );
}

/** Explains why `pickBestMatch` returned nothing. */
export function getNotFoundReason(candidates: MetadataCandidate[], detected: { name: string }): NotFoundReason {
    if (candidates.length === 0) {
        return NotFoundReason.noResults;
    }
    const detectedName = normalizeName(detected.name);
    // Without a year, an entry with the same name is always a match
    return candidates.some((candidate) => hasName(candidate, detectedName)) ? NotFoundReason.differentYear : NotFoundReason.differentName;
}

function hasName({ name, originalName }: MetadataCandidate, normalizedName: string): boolean {
    return [name, originalName].some((candidateName) => normalizeName(candidateName) === normalizedName);
}
