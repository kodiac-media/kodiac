import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLLibraryType } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { Component: LibraryType, options: libraryTypeOptions } = createTranslatableEnum<GQLLibraryType>({
    movies: defineMessage({ id: "library.libraryType.movies", defaultMessage: "Movies" }),
    series: defineMessage({ id: "library.libraryType.series", defaultMessage: "Series" }),
    anime: defineMessage({ id: "library.libraryType.anime", defaultMessage: "Anime" }),
    mixed: defineMessage({ id: "library.libraryType.mixed", defaultMessage: "Mixed" }),
});
