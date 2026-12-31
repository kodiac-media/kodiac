import { StackLink, Tooltip } from "@dextinity/admin";
import { ArrowRight } from "@dextinity/admin-icons";
import { IconButton } from "@mui/material";
import { useIntl } from "react-intl";

/** Opens the same page as a click on the row. */
export function OpenRowAction({ pageName, id }: { pageName: string; id: string }) {
    const label = useIntl().formatMessage({ id: "common.openRowAction.open", defaultMessage: "Open" });

    return (
        <Tooltip title={label}>
            <IconButton color="primary" aria-label={label} component={StackLink} pageName={pageName} payload={id}>
                <ArrowRight />
            </IconButton>
        </Tooltip>
    );
}
