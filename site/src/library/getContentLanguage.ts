import type { GQLLanguage } from "@src/graphql.generated";

export function getContentLanguage(language: string): GQLLanguage {
    return language === "de" ? "de" : "en";
}
