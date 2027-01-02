import { gql, useQuery } from "@apollo/client";
import { LocalErrorScopeApolloContext, SelectField } from "@dextinity/admin";
import type { TitleGridBlockData } from "@src/blocks.generated";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { genreMessageDescriptorMap } from "@src/library/enums/Genre";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import type { GQLTitleSelectionLibrariesQuery } from "./TitleFilterFields.generated";

type TitleFilter = Pick<TitleGridBlockData, "kind" | "libraryId" | "genre">;

export const titleKindMessages = defineMessages({
    movies: { id: "titleSelectionBlock.kind.movies", defaultMessage: "Movies" },
    series: { id: "titleSelectionBlock.kind.series", defaultMessage: "Series" },
    anime: { id: "titleSelectionBlock.kind.anime", defaultMessage: "Anime" },
});
const { Component: TitleKind, options: kindOptions } = createTranslatableEnum<NonNullable<TitleFilter["kind"]>>(titleKindMessages);

// Selects cannot have an empty value
const ALL = "all";

export const getTitleFilterFormValues = ({ kind, libraryId, genre }: TitleFilter): TitleFilter => ({
    kind: kind ?? (ALL as TitleFilter["kind"]),
    libraryId: libraryId ?? ALL,
    genre: genre ?? (ALL as TitleFilter["genre"]),
});

export const parseTitleFilterFormValues = ({ kind, libraryId, genre }: TitleFilter): TitleFilter => ({
    kind: (kind as string) === ALL ? undefined : kind,
    libraryId: libraryId === ALL ? undefined : libraryId,
    genre: (genre as string) === ALL ? undefined : genre,
});

/** For the preview of a block, in front of another text */
export const TitleFilterSummary = ({ kind, genre }: Pick<TitleFilter, "kind" | "genre">) => (
    <>
        {kind && (
            <>
                <TitleKind value={kind} />
                {" · "}
            </>
        )}
        {genre && (
            <>
                <FormattedMessage {...genreMessageDescriptorMap[genre]} />
                {" · "}
            </>
        )}
    </>
);

/** Limits the titles of a block. The form needs the values of `getTitleFilterFormValues`. */
export function TitleFilterFields({ libraryId }: Pick<TitleFilter, "libraryId">) {
    const intl = useIntl();
    const { data, loading } = useQuery<GQLTitleSelectionLibrariesQuery>(
        gql`
            query TitleSelectionLibraries {
                libraries {
                    id
                    name
                }
            }
        `,
        { context: LocalErrorScopeApolloContext },
    );
    const libraries = data?.libraries ?? [];
    const isLibraryMissing = libraryId !== undefined && !libraries.some(({ id }) => id === libraryId);
    const genreOptions = Object.entries(genreMessageDescriptorMap)
        .map(([value, message]) => ({ value, label: intl.formatMessage(message) }))
        .sort((a, b) => a.label.localeCompare(b.label, intl.locale));

    return (
        <>
            <SelectField
                name="kind"
                required
                fullWidth
                variant="horizontal"
                label={<FormattedMessage id="titleSelectionBlock.kind" defaultMessage="Type" />}
                options={[{ value: ALL, label: <FormattedMessage id="titleSelectionBlock.allKinds" defaultMessage="All types" /> }, ...kindOptions]}
            />
            <SelectField
                name="libraryId"
                required
                fullWidth
                variant="horizontal"
                label={<FormattedMessage id="titleSelectionBlock.library" defaultMessage="Library" />}
                options={[
                    { value: ALL, label: <FormattedMessage id="titleSelectionBlock.allLibraries" defaultMessage="All libraries" /> },
                    ...libraries.map(({ id, name }) => ({ value: id, label: name })),
                    ...(isLibraryMissing
                        ? [
                              {
                                  value: libraryId,
                                  label: loading ? (
                                      ""
                                  ) : data ? (
                                      <FormattedMessage id="titleSelectionBlock.deletedLibrary" defaultMessage="Deleted library" />
                                  ) : (
                                      <FormattedMessage id="titleSelectionBlock.unknownLibrary" defaultMessage="Library could not be loaded" />
                                  ),
                              },
                          ]
                        : []),
                ]}
            />
            <SelectField
                name="genre"
                required
                fullWidth
                variant="horizontal"
                label={<FormattedMessage id="titleSelectionBlock.genre" defaultMessage="Genre" />}
                options={[
                    { value: ALL, label: <FormattedMessage id="titleSelectionBlock.allGenres" defaultMessage="All genres" /> },
                    ...genreOptions,
                ]}
            />
        </>
    );
}
