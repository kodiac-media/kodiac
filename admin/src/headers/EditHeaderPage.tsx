import { gql } from "@apollo/client";
import { EditSitePartPage } from "@src/common/EditSitePartPage";
import { FormattedMessage } from "react-intl";

import { HeaderContentBlock } from "./blocks/HeaderContentBlock";

const editHeaderQuery = gql`
    query EditHeader {
        sitePart: header {
            id
            content
            updatedAt
        }
    }
`;

const saveHeaderMutation = gql`
    mutation SaveHeader($input: HeaderInput!, $lastUpdatedAt: DateTime) {
        sitePart: saveHeader(input: $input, lastUpdatedAt: $lastUpdatedAt) {
            id
            content
            updatedAt
        }
    }
`;

export function EditHeaderPage() {
    return (
        <EditSitePartPage
            title={<FormattedMessage id="menu.header" defaultMessage="Header" />}
            block={HeaderContentBlock}
            previewPath="header"
            query={editHeaderQuery}
            mutation={saveHeaderMutation}
        />
    );
}
