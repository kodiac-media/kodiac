import { gql, useMutation, useQuery } from "@apollo/client";
import { FieldContainer, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { MenuItem, Select } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { QueryError } from "@src/common/QueryError";
import type { GQLLanguage } from "@src/graphql.generated";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { contentLanguages } from "../contentLanguages";
import { getLanguageName } from "../streamLanguages";
import { ImageSelection } from "./ImageSelection";
import type {
    GQLAvailableTitleLogosQuery,
    GQLAvailableTitleLogosQueryVariables,
    GQLTitleLogoQuery,
    GQLTitleLogoQueryVariables,
    GQLUpdateTitleLogoMutation,
    GQLUpdateTitleLogoMutationVariables,
} from "./TitleLogoSelection.generated";
import { useUploadImage } from "./useUploadImage";

const titleLogoQuery = gql`
    query TitleLogo($id: ID!, $language: Language!) {
        isMetadataSourceConfigured
        title(id: $id) {
            id
            logo(language: $language) {
                isChosen
                isUploaded
                url(width: 640)
            }
        }
    }
`;

const availableTitleLogosQuery = gql`
    query AvailableTitleLogos($id: ID!, $language: Language!) {
        title(id: $id) {
            id
            availableLogos(language: $language) {
                path
                language
                width
                height
                isCurrent
                url(width: 640)
            }
        }
    }
`;

const updateTitleLogoMutation = gql`
    mutation UpdateTitleLogo($id: ID!, $input: TitleLogoUpdateInput!) {
        updateTitleLogo(id: $id, input: $input) {
            id
        }
    }
`;

interface TitleLogoSelectionProps {
    titleId: string;
    onSelected: () => void;
}

export function TitleLogoSelection({ titleId, onSelected }: TitleLogoSelectionProps) {
    const intl = useIntl();
    const { language: adminLanguage } = useAdminLanguage();
    const [language, setLanguage] = useState<GQLLanguage>(adminLanguage);
    const options = contentLanguages
        .map((value) => ({ value, name: getLanguageName(value, adminLanguage) }))
        .sort((a, b) => a.name.localeCompare(b.name, adminLanguage));

    return (
        <>
            <FieldContainer label={<FormattedMessage id="library.titleImages.logoLanguage" defaultMessage="Language on the site" />}>
                <Select
                    value={language}
                    onChange={({ target }) => setLanguage(target.value)}
                    inputProps={{
                        "aria-label": intl.formatMessage({ id: "library.titleImages.logoLanguage", defaultMessage: "Language on the site" }),
                    }}
                    sx={{ minWidth: 220 }}
                >
                    {options.map(({ value, name }) => (
                        <MenuItem key={value} value={value}>
                            {name}
                        </MenuItem>
                    ))}
                </Select>
            </FieldContainer>
            <LogoOfLanguageSelection key={language} titleId={titleId} language={language} onSelected={onSelected} />
        </>
    );
}

function LogoOfLanguageSelection({ titleId, language, onSelected }: TitleLogoSelectionProps & { language: GQLLanguage }) {
    const variables = { id: titleId, language };
    const { data, error, refetch } = useQuery<GQLTitleLogoQuery, GQLTitleLogoQueryVariables>(titleLogoQuery, {
        variables,
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    // Separate, because TMDB can be slow or unavailable
    const available = useQuery<GQLAvailableTitleLogosQuery, GQLAvailableTitleLogosQueryVariables>(availableTitleLogosQuery, {
        variables,
        skip: !data?.isMetadataSourceConfigured,
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    const [updateLogo, { loading: isUpdating, error: updateError }] = useMutation<GQLUpdateTitleLogoMutation, GQLUpdateTitleLogoMutationVariables>(
        updateTitleLogoMutation,
        { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} },
    );
    const { upload, isUploading, uploadError } = useUploadImage({
        path: `title-images/${titleId}/logo/${language}`,
        onUploaded: async () => onSelected(),
    });

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (!data) {
        return <Loading behavior="fillParent" />;
    }

    const { logo } = data.title;

    return (
        <ImageSelection
            type="logo"
            preferredLanguage={language}
            disabled={isUpdating || isUploading}
            isChosen={logo?.isChosen ?? false}
            changeError={uploadError ?? (updateError && <ApiErrorReason error={updateError} />)}
            uploadedImageUrl={logo?.isUploaded ? logo.url : undefined}
            isUploading={isUploading}
            onUpload={upload}
            onSelect={(path) => updateLogo({ variables: { id: titleId, input: { language, path } } })}
            isMetadataSourceConfigured={data.isMetadataSourceConfigured}
            images={available.data?.title.availableLogos}
            error={available.error}
            onRetry={() => available.refetch()}
        />
    );
}
