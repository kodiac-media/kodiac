/** Numbers of the episodes in one file, for example `1–2` */
export function getEpisodeNumbers(episodes: { number: number }[]): string {
    const numbers = episodes.map(({ number }) => number);
    const [first, last] = [numbers[0], numbers[numbers.length - 1]];
    const isRange = numbers.length > 1 && last - first === numbers.length - 1;
    return isRange ? `${first}–${last}` : numbers.join(", ");
}
