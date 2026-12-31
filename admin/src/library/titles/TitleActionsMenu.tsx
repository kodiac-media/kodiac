import { ChangeImage, Link, Reload } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

interface TitleActionsMenuProps {
    onChangeImages: () => void;
    onMatch: () => void;
    /** Without it, the metadata cannot be reloaded because its source is not set up */
    onRefresh?: () => void;
    hasLabel?: boolean;
}

export function TitleActionsMenu({ onChangeImages, onMatch, onRefresh, hasLabel }: TitleActionsMenuProps) {
    return (
        <ActionsMenu
            hasLabel={hasLabel}
            actions={[
                {
                    label: <FormattedMessage id="library.titleActions.changeImages" defaultMessage="Change images" />,
                    icon: <ChangeImage />,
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
            ]}
        />
    );
}
