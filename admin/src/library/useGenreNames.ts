import type { GQLGenre } from "@src/graphql.generated";
import { useIntl } from "react-intl";

import { genreMessageDescriptorMap } from "./enums/Genre";

export function useGenreNames(genres: GQLGenre[]): string[] {
    const intl = useIntl();
    return genres.map((genre) => intl.formatMessage(genreMessageDescriptorMap[genre])).sort((a, b) => a.localeCompare(b, intl.locale));
}
