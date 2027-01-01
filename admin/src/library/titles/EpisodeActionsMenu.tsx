import { Image, Link } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import { AssignFileDialog } from "../AssignFileDialog";

interface EpisodeActionsMenuProps {
    /** With several files, each one is assigned in its own menu on the page of the episode */
    files: { id: string; libraryId: string }[];
    onChangeStill: () => void;
    onAssigned?: () => void;
    hasLabel?: boolean;
}

export function EpisodeActionsMenu({ files, onChangeStill, onAssigned, hasLabel }: EpisodeActionsMenuProps) {
    const [isAssigning, setIsAssigning] = useState(false);
    const file = files.length === 1 ? files[0] : undefined;

    return (
        <>
            <ActionsMenu
                hasLabel={hasLabel}
                actions={[
                    {
                        label: <FormattedMessage id="library.episodeActions.changeStill" defaultMessage="Change scene image" />,
                        icon: <Image />,
                        onClick: onChangeStill,
                    },
                    ...(file
                        ? [
                              {
                                  label: <FormattedMessage id="library.assignFileDialog.title" defaultMessage="Assign file" />,
                                  icon: <Link />,
                                  onClick: () => setIsAssigning(true),
                              },
                          ]
                        : []),
                ]}
            />
            {file && isAssigning && (
                <AssignFileDialog fileId={file.id} libraryId={file.libraryId} onClose={() => setIsAssigning(false)} onAssigned={onAssigned} />
            )}
        </>
    );
}
