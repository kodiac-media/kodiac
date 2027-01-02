import { BlockCategory, type BlockInterface, createBlockSkeleton } from "@dextinity/cms-admin";
import { Typography } from "@mui/material";
import type { LanguageSwitchBlockData, LanguageSwitchBlockInput } from "@src/blocks.generated";
import { FormattedMessage } from "react-intl";

const LanguageSwitchDescription = () => (
    <FormattedMessage
        id="languageSwitchBlock.description"
        defaultMessage="Shows all languages of the site and stays on the same page when switching"
    />
);

export const LanguageSwitchBlock: BlockInterface<LanguageSwitchBlockData, Record<string, never>, LanguageSwitchBlockInput> = {
    ...createBlockSkeleton(),
    name: "LanguageSwitch",
    displayName: <FormattedMessage id="languageSwitchBlock.displayName" defaultMessage="Language switch" />,
    category: BlockCategory.Navigation,
    defaultValues: () => ({}),
    AdminComponent: () => (
        <Typography>
            <LanguageSwitchDescription />
        </Typography>
    ),
    previewContent: () => [{ type: "text", content: <LanguageSwitchDescription /> }],
    extractTextContents: () => [],
};
