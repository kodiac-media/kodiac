import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLMatchSource } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

const { Component: MatchSource, messageDescriptorMap } = createTranslatableEnum<GQLMatchSource>({
    anidb: defineMessage({ id: "library.matchSource.anidb", defaultMessage: "AniDB" }),
    search: defineMessage({ id: "library.matchSource.search", defaultMessage: "Search on TMDB" }),
    path: defineMessage({ id: "library.matchSource.path", defaultMessage: "ID in the path" }),
    manual: defineMessage({ id: "library.matchSource.manual", defaultMessage: "Assignment by hand" }),
});

export { MatchSource, messageDescriptorMap as matchSourceMessageDescriptorMap };
