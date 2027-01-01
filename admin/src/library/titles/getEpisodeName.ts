import type { IntlShape } from "react-intl";

import { getEpisodeNumbers } from "./getEpisodeNumbers";

interface Episode {
    name: string | null;
    number: number;
}

/** Episodes without metadata have no name. */
export function getEpisodeName(intl: IntlShape, { name, number }: Episode): string {
    return name || intl.formatMessage({ id: "library.episode.fallbackName", defaultMessage: "Episode {number}" }, { number });
}

/** For example `1–2. First name / Second name` for a file with two episodes */
export function getNumberedEpisodeName(intl: IntlShape, episodes: Episode[]): string {
    return `${getEpisodeNumbers(episodes)}. ${episodes.map((episode) => getEpisodeName(intl, episode)).join(" / ")}`;
}
