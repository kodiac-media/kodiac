import { gql, useMutation, useQuery } from "@apollo/client";
import { Alert, Dialog, Loading, LocalErrorScopeApolloContext, Tooltip } from "@dextinity/admin";
import { Search } from "@dextinity/admin-icons";
import { Box, DialogContent, Stack, Typography } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { EmptyState } from "@src/common/EmptyState";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { QueryError } from "@src/common/QueryError";
import { SearchField } from "@src/common/SearchField";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { ImageOption, ImageOptions } from "../ImageOptions";
import { libraryBannerFragment } from "./LibraryBanner";
import type {
    GQLLibraryBannerTitlesQuery,
    GQLLibraryBannerTitlesQueryVariables,
    GQLUpdateLibraryBannerMutation,
    GQLUpdateLibraryBannerMutationVariables,
} from "./LibraryBannerDialog.generated";

const libraryBannerTitlesQuery = gql`
    query LibraryBannerTitles($id: ID!, $search: String, $language: Language!) {
        library(id: $id) {
            id
            hasChosenBanner
            bannerTitle {
                id
            }
            bannerTitles(search: $search) {
                id
                name(language: $language)
                backdropUrl(width: 384)
            }
        }
    }
`;

const updateLibraryBannerMutation = gql`
    mutation UpdateLibraryBanner($id: ID!, $titleId: ID) {
        updateLibraryBanner(id: $id, titleId: $titleId) {
            id
            hasChosenBanner
            ...LibraryBanner
        }
    }
    ${libraryBannerFragment}
`;

interface LibraryBannerDialogProps {
    libraryId: string;
    libraryName: string;
    open: boolean;
    onClose: () => void;
}

export function LibraryBannerDialog({ libraryId, libraryName, open, onClose }: LibraryBannerDialogProps) {
    const { showSuccess } = useFeedbackSnackbar();

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.bannerDialog.title" defaultMessage="Change image of “{name}”" values={{ name: libraryName }} />}
        >
            <DialogContent sx={{ height: 560 }}>
                <BannerSelection
                    libraryId={libraryId}
                    onSelected={() => {
                        onClose();
                        showSuccess(
                            <FormattedMessage
                                id="library.bannerDialog.saved"
                                defaultMessage="Image of “{name}” changed"
                                values={{ name: libraryName }}
                            />,
                        );
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}

function BannerSelection({ libraryId, onSelected }: { libraryId: string; onSelected: () => void }) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const [search, setSearch] = useState("");

    const { data, previousData, error, refetch } = useQuery<GQLLibraryBannerTitlesQuery, GQLLibraryBannerTitlesQueryVariables>(
        libraryBannerTitlesQuery,
        {
            variables: { id: libraryId, search: search.trim() || undefined, language },
            context: LocalErrorScopeApolloContext,
            fetchPolicy: "cache-and-network",
        },
    );
    const [updateBanner, { loading: isSaving, error: saveError }] = useMutation<
        GQLUpdateLibraryBannerMutation,
        GQLUpdateLibraryBannerMutationVariables
    >(updateLibraryBannerMutation, { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} });

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    const library = (data ?? previousData)?.library;
    if (!library) {
        return <Loading behavior="fillParent" />;
    }

    const select = (titleId: string | null) => updateBanner({ variables: { id: libraryId, titleId } });

    return (
        <Stack spacing={4} sx={{ minHeight: "100%" }}>
            {saveError && (
                <Alert severity="error">
                    <ApiErrorReason error={saveError} />
                </Alert>
            )}
            <SearchField
                fullWidth
                value={search}
                onChange={setSearch}
                label={intl.formatMessage({ id: "library.bannerDialog.search", defaultMessage: "Search titles" })}
            />
            {library.bannerTitles.length === 0 && search.trim() ? (
                <Box sx={{ display: "grid", flexGrow: 1 }}>
                    <EmptyState
                        icon={<Search />}
                        title={<FormattedMessage id="library.bannerDialog.noResults.title" defaultMessage="Nothing found" />}
                        description={<FormattedMessage id="library.bannerDialog.noResults" defaultMessage="No title with an image found" />}
                    />
                </Box>
            ) : (
                <ImageOptions format="backdrop">
                    {!search.trim() && (
                        <ImageOption format="backdrop" disabled={isSaving} isSelected={!library.hasChosenBanner} onSelect={() => select(null)}>
                            <Typography variant="subtitle2">
                                <FormattedMessage id="library.bannerDialog.automatic" defaultMessage="Automatic" />
                            </Typography>
                            <Typography variant="body2" color="textSecondary">
                                <FormattedMessage id="library.bannerDialog.automatic.description" defaultMessage="Always the last added title" />
                            </Typography>
                        </ImageOption>
                    )}
                    {library.bannerTitles.map(({ id, name, backdropUrl }) => {
                        return (
                            <Tooltip key={id} title={name}>
                                <ImageOption
                                    format="backdrop"
                                    disabled={isSaving}
                                    isSelected={library.hasChosenBanner && library.bannerTitle?.id === id}
                                    onSelect={() => select(id)}
                                    image={{ url: backdropUrl ?? undefined, alt: name }}
                                />
                            </Tooltip>
                        );
                    })}
                </ImageOptions>
            )}
        </Stack>
    );
}
