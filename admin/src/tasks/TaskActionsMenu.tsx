import { Close, Play } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { FormattedMessage } from "react-intl";

import type { GQLTaskItemFragment } from "./taskFragment.generated";
import { useStartTask } from "./useStartTask";
import { useStopTask } from "./useStopTask";

export function TaskActionsMenu({ task: { name, status, isStopping } }: { task: GQLTaskItemFragment }) {
    const { start, loading: isStarting } = useStartTask(name);
    const { stop, loading: isRequestingStop } = useStopTask(name);

    return (
        <ActionsMenu
            actions={[
                status === "running"
                    ? {
                          label: <FormattedMessage id="tasks.stop" defaultMessage="Stop" />,
                          icon: <Close />,
                          onClick: stop,
                          disabled: isRequestingStop || isStopping,
                      }
                    : {
                          label: <FormattedMessage id="tasks.start" defaultMessage="Start now" />,
                          icon: <Play />,
                          onClick: start,
                          disabled: isStarting,
                      },
            ]}
        />
    );
}
