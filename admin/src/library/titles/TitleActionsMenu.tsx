import { Image, Link, Reload, StatusWarningSolid } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

interface TitleActionsMenuProps {
    onChangeImages: () => void;
    onMatch: () => void;
    /** Without it, the metadata cannot be reloaded because its source is not set up */
    onRefresh?: () => void;
    /** Only if there are hidden warnings */
    onShowFileProblems?: () => void;
    hasLabel?: boolean;
}

export function TitleActionsMenu({ onChangeImages, onMatch, onRefresh, onShowFileProblems, hasLabel }: TitleActionsMenuProps) {
    return (
        <ActionsMenu
            hasLabel={hasLabel}
            actions={[
                {
                    label: <FormattedMessage id="library.titleActions.changeImages" defaultMessage="Change images" />,
                    icon: <Image />,
                    onClick: onChangeImages,
                },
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
                ...(onShowFileProblems
                    ? [
                          {
                              label: <FormattedMessage id="library.titleActions.showFileProblems" defaultMessage="Show hidden warnings" />,
                              icon: <StatusWarningSolid />,
                              onClick: onShowFileProblems,
                          },
                      ]
                    : []),
            ]}
        />
    );
}
