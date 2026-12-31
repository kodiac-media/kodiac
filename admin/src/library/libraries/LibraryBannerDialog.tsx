import { gql, useMutation, useQuery } from "@apollo/client";
import { Alert, Dialog, Loading, LocalErrorScopeApolloContext, Tooltip } from "@dextinity/admin";
import { Check } from "@dextinity/admin-icons";
import { ButtonBase, DialogContent, InputBase, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import { useEffect, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { libraryBannerFragment } from "./LibraryBanner";
import type {
    GQLLibraryBannerTitlesQuery,
    GQLLibraryBannerTitlesQueryVariables,
    GQLUpdateLibraryBannerMutation,
    GQLUpdateLibraryBannerMutationVariables,
} from "./LibraryBannerDialog.generated";

const SEARCH_DELAY_MS = 300;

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
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");

    useEffect(() => {
        const timeout = setTimeout(() => setSearch(searchInput.trim()), SEARCH_DELAY_MS);
        return () => clearTimeout(timeout);
    }, [searchInput]);

    const { data, previousData, error } = useQuery<GQLLibraryBannerTitlesQuery, GQLLibraryBannerTitlesQueryVariables>(libraryBannerTitlesQuery, {
        variables: { id: libraryId, search: search || undefined, language },
        fetchPolicy: "cache-and-network",
    });
    const [updateBanner, { loading: isSaving, error: saveError }] = useMutation<
        GQLUpdateLibraryBannerMutation,
        GQLUpdateLibraryBannerMutationVariables
    >(updateLibraryBannerMutation, { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} });

    if (error) {
        throw error;
    }
    const library = (data ?? previousData)?.library;
    if (!library) {
        return <Loading behavior="fillParent" />;
    }

    const select = (titleId: string | null) => updateBanner({ variables: { id: libraryId, titleId } });
    const searchLabel = intl.formatMessage({ id: "library.bannerDialog.search", defaultMessage: "Search titles" });

    return (
        <>
            {saveError && (
                <Alert severity="error" sx={{ marginBottom: 4 }}>
                    <ApiErrorReason error={saveError} />
                </Alert>
            )}
            <InputBase
                fullWidth
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={searchLabel}
                inputProps={{ "aria-label": searchLabel }}
                sx={{ marginBottom: 4 }}
            />
            <Options>
                {!search && (
                    <Option disabled={isSaving} aria-pressed={!library.hasChosenBanner} onClick={() => select(null)}>
                        <Typography variant="subtitle2">
                            <FormattedMessage id="library.bannerDialog.automatic" defaultMessage="Automatic" />
                        </Typography>
                        <Typography variant="body2" color="textSecondary">
                            <FormattedMessage id="library.bannerDialog.automatic.description" defaultMessage="Always the last added title" />
                        </Typography>
                        {!library.hasChosenBanner && <SelectedIcon />}
                    </Option>
                )}
                {library.bannerTitles.map(({ id, name, backdropUrl }) => {
                    const isSelected = library.hasChosenBanner && library.bannerTitle?.id === id;
                    return (
                        <Tooltip key={id} title={name}>
                            <Option disabled={isSaving} aria-pressed={isSelected} onClick={() => select(id)}>
                                <Backdrop src={backdropUrl ?? undefined} alt={name} loading="lazy" />
                                {isSelected && <SelectedIcon />}
                            </Option>
                        </Tooltip>
                    );
                })}
            </Options>
            {library.bannerTitles.length === 0 && (
                <Typography color="textSecondary">
                    <FormattedMessage id="library.bannerDialog.noResults" defaultMessage="No title with an image found" />
                </Typography>
            )}
        </>
    );
}

const Options = styled("div")(({ theme }) => ({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))",
    gap: theme.spacing(4),
}));

const Option = styled(ButtonBase)(({ theme }) => ({
    position: "relative",
    flexDirection: "column",
    padding: theme.spacing(2),
    aspectRatio: "16 / 9",
    borderRadius: 4,
    backgroundColor: theme.palette.common.white,
    outline: "2px solid transparent",
    outlineOffset: 2,
    "&:hover, &:focus-visible": { outlineColor: theme.palette.grey[300] },
    "&[aria-pressed=true]": { outlineColor: theme.palette.primary.main },
}));

const Backdrop = styled("img")({
    position: "absolute",
    width: "100%",
    height: "100%",
    borderRadius: "inherit",
    objectFit: "cover",
});

const SelectedIcon = styled(Check)(({ theme }) => ({
    position: "absolute",
    top: theme.spacing(2),
    right: theme.spacing(2),
    padding: 4,
    borderRadius: "50%",
    backgroundColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
    fontSize: 24,
}));
