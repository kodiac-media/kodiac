import { gql, useMutation, useQuery } from "@apollo/client";
import { Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { QueryError } from "@src/common/QueryError";
import type { GQLLanguage } from "@src/graphql.generated";

import { ImageLanguageSelection } from "./ImageLanguageSelection";
import { ImageSelection } from "./ImageSelection";
import type {
    GQLAvailableTitleThumbnailsQuery,
    GQLAvailableTitleThumbnailsQueryVariables,
    GQLTitleThumbnailQuery,
    GQLTitleThumbnailQueryVariables,
    GQLUpdateTitleThumbnailMutation,
    GQLUpdateTitleThumbnailMutationVariables,
} from "./TitleThumbnailSelection.generated";
import { useUploadImage } from "./useUploadImage";

const titleThumbnailQuery = gql`
    query TitleThumbnail($id: ID!, $language: Language!) {
        isMetadataSourceConfigured
        title(id: $id) {
            id
            thumbnail(language: $language) {
                isChosen
                isUploaded
                url(width: 640)
            }
        }
    }
`;

const availableTitleThumbnailsQuery = gql`
    query AvailableTitleThumbnails($id: ID!, $language: Language!) {
        title(id: $id) {
            id
            availableThumbnails(language: $language) {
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

const updateTitleThumbnailMutation = gql`
    mutation UpdateTitleThumbnail($id: ID!, $input: TitleThumbnailUpdateInput!) {
        updateTitleThumbnail(id: $id, input: $input) {
            id
        }
    }
`;

interface TitleThumbnailSelectionProps {
    titleId: string;
    onSelected: () => void;
}

export function TitleThumbnailSelection(props: TitleThumbnailSelectionProps) {
    return <ImageLanguageSelection>{(language) => <ThumbnailOfLanguageSelection {...props} language={language} />}</ImageLanguageSelection>;
}

function ThumbnailOfLanguageSelection({ titleId, language, onSelected }: TitleThumbnailSelectionProps & { language: GQLLanguage }) {
    const variables = { id: titleId, language };
    const { data, error, refetch } = useQuery<GQLTitleThumbnailQuery, GQLTitleThumbnailQueryVariables>(titleThumbnailQuery, {
        variables,
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    // Separate, because TMDB can be slow or unavailable
    const available = useQuery<GQLAvailableTitleThumbnailsQuery, GQLAvailableTitleThumbnailsQueryVariables>(availableTitleThumbnailsQuery, {
        variables,
        skip: !data?.isMetadataSourceConfigured,
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "network-only",
        notifyOnNetworkStatusChange: true,
    });
    const [updateThumbnail, { loading: isUpdating, error: updateError }] = useMutation<
        GQLUpdateTitleThumbnailMutation,
        GQLUpdateTitleThumbnailMutationVariables
    >(updateTitleThumbnailMutation, { context: LocalErrorScopeApolloContext, onCompleted: onSelected, onError: () => {} });
    const { upload, isUploading, uploadError } = useUploadImage({
        path: `title-images/${titleId}/thumbnail/${language}`,
        onUploaded: async () => onSelected(),
    });

    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    if (!data) {
        return <Loading behavior="fillParent" />;
    }

    const { thumbnail } = data.title;

    return (
        <ImageSelection
            type="thumbnail"
            preferredLanguage={language}
            disabled={isUpdating || isUploading}
            isChosen={thumbnail?.isChosen ?? false}
            changeError={uploadError ?? (updateError && <ApiErrorReason error={updateError} />)}
            uploadedImageUrl={thumbnail?.isUploaded ? thumbnail.url : undefined}
            isUploading={isUploading}
            onUpload={upload}
            onSelect={(path) => updateThumbnail({ variables: { id: titleId, input: { language, path } } })}
            isMetadataSourceConfigured={data.isMetadataSourceConfigured}
            images={available.data?.title.availableThumbnails}
            error={available.error}
            onRetry={() => available.refetch()}
        />
    );
}
