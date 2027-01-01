import type { IntlShape } from "react-intl";

/** Episodes without metadata have no name. */
export function getEpisodeName(intl: IntlShape, { name, number }: { name: string | null; number: number }): string {
    return name || intl.formatMessage({ id: "library.episode.fallbackName", defaultMessage: "Episode {number}" }, { number });
}
