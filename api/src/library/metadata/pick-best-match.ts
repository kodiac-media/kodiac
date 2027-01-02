import type { MetadataCandidate } from "./metadata-provider";

const MAX_YEAR_DIFFERENCE = 1;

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

/** Returns nothing if no candidate is certain enough. `candidates` are ordered by relevance. */
export function pickBestMatch(candidates: MetadataCandidate[], detected: { name: string; year?: number | null }): MetadataCandidate | undefined {
    const detectedName = normalizeName(detected.name);
    const hasSameName = (candidate: MetadataCandidate) =>
        [candidate.name, candidate.originalName].some((name) => normalizeName(name) === detectedName);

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
