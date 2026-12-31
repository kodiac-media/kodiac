import { Link, Reload } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

interface TitleActionsMenuProps {
    onMatch: () => void;
    /** Without it, the metadata cannot be reloaded because its source is not set up */
    onRefresh?: () => void;
}

export function TitleActionsMenu({ onMatch, onRefresh }: TitleActionsMenuProps) {
    return (
        <ActionsMenu
            actions={[
                {
                    label: <FormattedMessage id="library.titleActions.match" defaultMessage="Reassign" />,
                    icon: <Link />,
                    onClick: onMatch,
                },
                {
                    label: <FormattedMessage id="library.titleActions.refresh" defaultMessage="Reload metadata" />,
                    icon: <Reload />,
                    onClick: () => onRefresh?.(),
                    disabled: !onRefresh,
                },
            ]}
        />
    );
}
