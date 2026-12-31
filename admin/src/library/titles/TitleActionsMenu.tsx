import { Link, Reload } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

import type { TitlesViewProps } from "./TitlesList";
import type { GQLTitlesListItemFragment } from "./TitlesList.generated";

interface TitleActionsMenuProps extends Pick<TitlesViewProps, "onRefresh" | "onMatch"> {
    title: GQLTitlesListItemFragment;
    onCard?: boolean;
}

export function TitleActionsMenu({ title, onRefresh, onMatch, onCard }: TitleActionsMenuProps) {
    return (
        <ActionsMenu
            onCard={onCard}
            actions={[
                {
                    label: <FormattedMessage id="library.titleActions.match" defaultMessage="Reassign" />,
                    icon: <Link />,
                    onClick: () => onMatch(title),
                },
                {
                    label: <FormattedMessage id="library.titleToolbar.refresh" defaultMessage="Reload metadata" />,
                    icon: <Reload />,
                    onClick: () => onRefresh?.(title),
                    disabled: !onRefresh,
                },
            ]}
        />
    );
}
