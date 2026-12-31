import { gql, useMutation, useQuery } from "@apollo/client";
import { Dialog, Loading } from "@dextinity/admin";
import { ButtonBase, DialogContent, InputBase, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { useSuccessSnackbar } from "@src/common/feedback/useSuccessSnackbar";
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
    open: boolean;
    onClose: () => void;
}

export function LibraryBannerDialog({ libraryId, open, onClose }: LibraryBannerDialogProps) {
    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
            fullWidth
            title={<FormattedMessage id="library.bannerDialog.title" defaultMessage="Change image" />}
        >
            <DialogContent sx={{ height: 560 }}>
                <BannerSelection libraryId={libraryId} onSelected={onClose} />
            </DialogContent>
        </Dialog>
    );
}

function BannerSelection({ libraryId, onSelected }: { libraryId: string; onSelected: () => void }) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const showSuccess = useSuccessSnackbar();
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
    const [updateBanner, { loading: isSaving }] = useMutation<GQLUpdateLibraryBannerMutation, GQLUpdateLibraryBannerMutationVariables>(
        updateLibraryBannerMutation,
    );

    if (error) {
        throw error;
    }
    const library = (data ?? previousData)?.library;
    if (!library) {
        return <Loading behavior="fillParent" />;
    }

    const select = async (titleId: string | null) => {
        await updateBanner({ variables: { id: libraryId, titleId } });
        showSuccess(<FormattedMessage id="library.bannerDialog.saved" defaultMessage="Image changed" />);
        onSelected();
    };
    const searchLabel = intl.formatMessage({ id: "library.bannerDialog.search", defaultMessage: "Search titles" });

    return (
        <>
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
                        <Automatic>
                            <Typography variant="subtitle2">
                                <FormattedMessage id="library.bannerDialog.automatic" defaultMessage="Automatic" />
                            </Typography>
                            <Typography variant="body2" color="textSecondary">
                                <FormattedMessage id="library.bannerDialog.automatic.description" defaultMessage="Always the last added title" />
                            </Typography>
                        </Automatic>
                    </Option>
                )}
                {library.bannerTitles.map(({ id, name, backdropUrl }) => (
                    <Option
                        key={id}
                        disabled={isSaving}
                        aria-pressed={library.hasChosenBanner && library.bannerTitle?.id === id}
                        onClick={() => select(id)}
                    >
                        <Backdrop src={backdropUrl ?? undefined} alt="" loading="lazy" />
                        <Typography variant="body2" noWrap>
                            {name}
                        </Typography>
                    </Option>
                ))}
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
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "flex-start",
    gap: theme.spacing(1),
    minWidth: 0,
    textAlign: "left",
    "& > :first-of-type": { borderRadius: 2, outlineOffset: 2 },
    "&:hover > :first-of-type, &:focus-visible > :first-of-type": { outline: `2px solid ${theme.palette.grey[300]}` },
    "&[aria-pressed=true] > :first-of-type": { outline: `3px solid ${theme.palette.primary.main}` },
}));

const Backdrop = styled("img")(({ theme }) => ({
    width: "100%",
    aspectRatio: "16 / 9",
    objectFit: "cover",
    backgroundColor: theme.palette.grey[100],
}));

const Automatic = styled("div")(({ theme }) => ({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: theme.spacing(2),
    aspectRatio: "16 / 9",
    backgroundColor: theme.palette.common.white,
    textAlign: "center",
}));
