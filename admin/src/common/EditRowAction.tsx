import { messages, StackLink, Tooltip } from "@dextinity/admin";
import { Edit } from "@dextinity/admin-icons";
import { IconButton } from "@mui/material";
import { useIntl } from "react-intl";

/** Opens the same page as a click on the row. */
export function EditRowAction({ pageName, id }: { pageName: string; id: string }) {
    const label = useIntl().formatMessage(messages.edit);

    return (
        <Tooltip title={label}>
            <IconButton color="primary" aria-label={label} component={StackLink} pageName={pageName} payload={id}>
                <Edit />
            </IconButton>
        </Tooltip>
    );
}
