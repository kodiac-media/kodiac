import { Play } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

import type { GQLTaskItemFragment } from "./taskFragment.generated";
import { useStartTask } from "./useStartTask";

export function TaskActionsMenu({ task: { name, status } }: { task: GQLTaskItemFragment }) {
    const { start, loading } = useStartTask(name);

    return (
        <ActionsMenu
            actions={[
                {
                    label: <FormattedMessage id="tasks.start" defaultMessage="Start now" />,
                    icon: <Play />,
                    onClick: start,
                    disabled: loading || status === "running",
                },
            ]}
        />
    );
}
