import { FieldSet } from "@dextinity/admin";
import { BlockAdminComponentPaper } from "@dextinity/cms-admin";
import type { ReactNode } from "react";

interface BlockSectionProps {
    title: ReactNode;
    /** For a single block that has its own padding */
    disablePadding?: boolean;
    children: ReactNode;
}

/** Group of fields in a block. Looks like a `FieldSet` on other pages, but is always open. */
export function BlockSection({ title, disablePadding, children }: BlockSectionProps) {
    return (
        <FieldSet
            title={title}
            collapsible={false}
            disablePadding
            sx={{ "&:not(:last-child)": { marginBottom: 4 } }}
            // The title starts at the same edge as the fields
            slotProps={{
                summary: { sx: { "&&": { paddingInline: 3 }, "& .MuiAccordionSummary-content": { marginLeft: 0 } } },
                headerColumn: { sx: { "&&": { paddingLeft: 0 } } },
            }}
        >
            {/* Blocks inside of it must not add a background of their own */}
            <BlockAdminComponentPaper disablePadding={disablePadding}>{children}</BlockAdminComponentPaper>
        </FieldSet>
    );
}
