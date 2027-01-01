import { Image } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

interface SeasonActionsMenuProps {
    onChangePoster: () => void;
    hasLabel?: boolean;
}

export function SeasonActionsMenu({ onChangePoster, hasLabel }: SeasonActionsMenuProps) {
    return (
        <ActionsMenu
            hasLabel={hasLabel}
            actions={[
                {
                    label: <FormattedMessage id="library.seasonActions.changePoster" defaultMessage="Change poster" />,
                    icon: <Image />,
                    onClick: onChangePoster,
                },
            ]}
        />
    );
}
