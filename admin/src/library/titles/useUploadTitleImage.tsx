import { gql, useApolloClient } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { useDextinityConfig } from "@dextinity/cms-admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import type { GQLTitleImageType } from "@src/graphql.generated";
import { type ReactNode, useState } from "react";
import { FormattedMessage } from "react-intl";

import { titleMetadataFragment } from "./titleMetadata";
import type { GQLUploadedTitleQuery, GQLUploadedTitleQueryVariables } from "./useUploadTitleImage.generated";

const uploadedTitleQuery = gql`
    query UploadedTitle($id: ID!, $language: Language!) {
        title(id: $id) {
            ...TitleMetadata
            lockedImages
            uploadedImages
        }
    }
    ${titleMetadataFragment}
`;

interface UseUploadTitleImageOptions {
    titleId: string;
    type: GQLTitleImageType;
    onUploaded: () => void;
}

export function useUploadTitleImage({ titleId, type, onUploaded }: UseUploadTitleImageOptions) {
    const { apiUrl } = useDextinityConfig();
    const { language } = useAdminLanguage();
    const client = useApolloClient();
    const [isUploading, setIsUploading] = useState(false);
    const [uploadError, setUploadError] = useState<ReactNode>();

    const upload = async (file: File) => {
        setIsUploading(true);
        setUploadError(undefined);
        try {
            const body = new FormData();
            body.append("file", file);
            const response = await fetch(`${apiUrl}/title-images/${titleId}/${type}`, { method: "PUT", body });
            if (!response.ok) {
                setUploadError(<UploadErrorReason status={response.status} />);
                return;
            }
            // Updates the image everywhere in the admin
            await client.query<GQLUploadedTitleQuery, GQLUploadedTitleQueryVariables>({
                query: uploadedTitleQuery,
                variables: { id: titleId, language },
                context: LocalErrorScopeApolloContext,
                fetchPolicy: "network-only",
            });
            onUploaded();
        } catch {
            setUploadError(<FormattedMessage id="common.apiError.unreachable" defaultMessage="The server could not be reached." />);
        } finally {
            setIsUploading(false);
        }
    };

    return { upload, isUploading, uploadError };
}

function UploadErrorReason({ status }: { status: number }) {
    if (status === 413) {
        return <FormattedMessage id="library.uploadImage.tooLarge" defaultMessage="The image is larger than 20 MB." />;
    }
    if (status === 400) {
        return (
            <FormattedMessage
                id="library.uploadImage.unsupported"
                defaultMessage="The file is not a JPEG, PNG or WebP image or has more than 70 megapixels."
            />
        );
    }
    return <FormattedMessage id="common.apiError.serverError" defaultMessage="The server responded with an error ({status})." values={{ status }} />;
}
