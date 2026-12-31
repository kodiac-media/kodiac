import { Tooltip } from "@dextinity/admin";
import { Info } from "@dextinity/admin-icons";
import { IconButton } from "@mui/material";
import type { ReactNode } from "react";
import { useIntl } from "react-intl";

/** Explains a section. Use it after the title of a `FieldSet`. */
export function InfoTooltip({ children }: { children: ReactNode }) {
    const intl = useIntl();

    return (
        <Tooltip title={children} placement="right" describeChild>
            <IconButton
                // The header of a `FieldSet` is a button and cannot contain another one
                component="span"
                aria-label={intl.formatMessage({ id: "common.infoTooltip.label", defaultMessage: "Information" })}
                // Otherwise the click also collapses the section
                onClick={(event) => event.stopPropagation()}
            >
                <Info />
            </IconButton>
        </Tooltip>
    );
}
