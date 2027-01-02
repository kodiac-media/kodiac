import { BlockCategory, type BlockInterface, createBlockSkeleton } from "@dextinity/cms-admin";
import { Typography } from "@mui/material";
import type { MenuBlockData, MenuBlockInput } from "@src/blocks.generated";
import { FormattedMessage } from "react-intl";

const MenuDescription = () => (
    <FormattedMessage id="menuBlock.description" defaultMessage="Shows all pages of the page tree that are visible in the menu" />
);

export const MenuBlock: BlockInterface<MenuBlockData, Record<string, never>, MenuBlockInput> = {
    ...createBlockSkeleton(),
    name: "Menu",
    displayName: <FormattedMessage id="menuBlock.displayName" defaultMessage="Menu" />,
    category: BlockCategory.Navigation,
    defaultValues: () => ({}),
    AdminComponent: () => (
        <Typography>
            <MenuDescription />
        </Typography>
    ),
    previewContent: () => [{ type: "text", content: <MenuDescription /> }],
    extractTextContents: () => [],
};
