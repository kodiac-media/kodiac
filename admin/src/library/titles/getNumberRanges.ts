/** Shortens consecutive numbers, for example `1, 4–6` */
export function getNumberRanges(numbers: number[]): string {
    const ranges: { first: number; last: number }[] = [];
    for (const number of numbers.toSorted((a, b) => a - b)) {
        const range = ranges.at(-1);
        if (range && number <= range.last + 1) {
            range.last = number;
        } else {
            ranges.push({ first: number, last: number });
        }
    }
    return ranges.map(({ first, last }) => (first === last ? String(first) : `${first}–${last}`)).join(", ");
}
