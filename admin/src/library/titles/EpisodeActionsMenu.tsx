import { Image } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

interface EpisodeActionsMenuProps {
    onChangeImage: () => void;
    hasLabel?: boolean;
}

export function EpisodeActionsMenu({ onChangeImage, hasLabel }: EpisodeActionsMenuProps) {
    return (
        <ActionsMenu
            hasLabel={hasLabel}
            actions={[
                {
                    label: <FormattedMessage id="library.episodeActions.changeImage" defaultMessage="Change image" />,
                    icon: <Image />,
                    onClick: onChangeImage,
                },
            ]}
        />
    );
}
