import { BlockCategory, type BlockInterface, createBlockSkeleton } from "@dextinity/cms-admin";
import { Typography } from "@mui/material";
import type { ThemeSwitchBlockData, ThemeSwitchBlockInput } from "@src/blocks.generated";
import { FormattedMessage } from "react-intl";

const ThemeSwitchDescription = () => (
    <FormattedMessage id="themeSwitchBlock.description" defaultMessage="Switches the site between dark and light, dark is the default" />
);

export const ThemeSwitchBlock: BlockInterface<ThemeSwitchBlockData, Record<string, never>, ThemeSwitchBlockInput> = {
    ...createBlockSkeleton(),
    name: "ThemeSwitch",
    displayName: <FormattedMessage id="themeSwitchBlock.displayName" defaultMessage="Theme switch" />,
    category: BlockCategory.Navigation,
    defaultValues: () => ({}),
    AdminComponent: () => (
        <Typography>
            <ThemeSwitchDescription />
        </Typography>
    ),
    previewContent: () => [{ type: "text", content: <ThemeSwitchDescription /> }],
    extractTextContents: () => [],
};
