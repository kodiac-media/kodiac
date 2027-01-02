import { BlockCategory, type BlockInterface, createBlockSkeleton } from "@dextinity/cms-admin";
import { Typography } from "@mui/material";
import type { SearchBlockData, SearchBlockInput } from "@src/blocks.generated";
import { FormattedMessage } from "react-intl";

const SearchDescription = () => (
    <FormattedMessage id="searchBlock.description" defaultMessage="Shows a magnifying glass that opens the search for movies and series" />
);

export const SearchBlock: BlockInterface<SearchBlockData, Record<string, never>, SearchBlockInput> = {
    ...createBlockSkeleton(),
    name: "Search",
    displayName: <FormattedMessage id="searchBlock.displayName" defaultMessage="Search" />,
    category: BlockCategory.Navigation,
    defaultValues: () => ({}),
    AdminComponent: () => (
        <Typography>
            <SearchDescription />
        </Typography>
    ),
    previewContent: () => [{ type: "text", content: <SearchDescription /> }],
    extractTextContents: () => [],
};
