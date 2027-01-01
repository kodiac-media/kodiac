import { Image } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

interface EpisodeActionsMenuProps {
    onChangeImages: () => void;
    hasLabel?: boolean;
}

export function EpisodeActionsMenu({ onChangeImages, hasLabel }: EpisodeActionsMenuProps) {
    return (
        <ActionsMenu
            hasLabel={hasLabel}
            actions={[
                {
                    label: <FormattedMessage id="library.titleActions.changeImages" defaultMessage="Change images" />,
                    icon: <Image />,
                    onClick: onChangeImages,
                },
            ]}
        />
    );
}
