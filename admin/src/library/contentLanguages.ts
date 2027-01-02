import type { GQLLanguage } from "@src/graphql.generated";

/** Languages of the texts and logos of titles */
export const contentLanguages = ["de", "en"] as const satisfies GQLLanguage[];
