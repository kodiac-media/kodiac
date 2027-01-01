import { Image } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

interface EpisodeActionsMenuProps {
    onChangeStill: () => void;
    hasLabel?: boolean;
}

export function EpisodeActionsMenu({ onChangeStill, hasLabel }: EpisodeActionsMenuProps) {
    return (
        <ActionsMenu
            hasLabel={hasLabel}
            actions={[
                {
                    label: <FormattedMessage id="library.episodeActions.changeStill" defaultMessage="Change scene image" />,
                    icon: <Image />,
                    onClick: onChangeStill,
                },
            ]}
        />
    );
}
