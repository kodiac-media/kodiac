import { List } from "@dextinity/admin-icons";
import { useContentScope, useUserPermissionCheck } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";
import { useHistory } from "react-router-dom";

/** Action for `ActionsMenu` that opens the log of the current or last scan. Empty if the user must not see tasks. */
export function useScanLogAction(scanRunId: string | null) {
    const history = useHistory();
    const { match } = useContentScope();
    const isAllowed = useUserPermissionCheck();

    return isAllowed("settings")
        ? [
              {
                  label: <FormattedMessage id="library.showScanLog" defaultMessage="Show scan log" />,
                  icon: <List />,
                  disabled: !scanRunId,
                  onClick: () => history.push(`${match.url}/tasks/scanLibraries/edit/${scanRunId}/run`),
              },
          ]
        : [];
}
