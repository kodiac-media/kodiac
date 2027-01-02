import { gql } from "@apollo/client";
import { EditSitePartPage } from "@src/common/EditSitePartPage";
import { FormattedMessage } from "react-intl";

import { FooterContentBlock } from "./blocks/FooterContentBlock";

const editFooterQuery = gql`
    query EditFooter {
        sitePart: footer {
            id
            content
            updatedAt
        }
    }
`;

const saveFooterMutation = gql`
    mutation SaveFooter($input: FooterInput!, $lastUpdatedAt: DateTime) {
        sitePart: saveFooter(input: $input, lastUpdatedAt: $lastUpdatedAt) {
            id
            content
            updatedAt
        }
    }
`;

export function EditFooterPage() {
    return (
        <EditSitePartPage
            title={<FormattedMessage id="menu.footer" defaultMessage="Footer" />}
            block={FooterContentBlock}
            previewPath="footer"
            query={editFooterQuery}
            mutation={saveFooterMutation}
        />
    );
}
