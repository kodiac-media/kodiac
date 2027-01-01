import { BlockCategory, createCompositeBlock, createCompositeBlockSelectField, createCompositeBlockSwitchField } from "@dextinity/cms-admin";
import type { MediaBarBlockData } from "@src/blocks.generated";
import { defineMessage, FormattedMessage } from "react-intl";

import { TitleSelectionBlock } from "./TitleSelectionBlock";

const DURATIONS = [5, 6, 8, 10, 15, 20, 30];

export const MediaBarBlock = createCompositeBlock({
    name: "MediaBar",
    displayName: <FormattedMessage id="mediaBarBlock.displayName" defaultMessage="Media bar" />,
    category: BlockCategory.Media,
    tags: [
        defineMessage({ id: "mediaBarBlock.tag.stage", defaultMessage: "Stage" }),
        defineMessage({ id: "mediaBarBlock.tag.titles", defaultMessage: "Titles" }),
    ],
    groups: {
        titles: {
            title: <FormattedMessage id="mediaBarBlock.titles" defaultMessage="Titles" />,
            paper: true,
            blocks: {
                selection: { block: TitleSelectionBlock },
            },
        },
        change: {
            title: <FormattedMessage id="mediaBarBlock.change" defaultMessage="Change" />,
            paper: true,
            blocks: {
                changesAutomatically: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: true,
                        variant: "horizontal",
                        label: <FormattedMessage id="mediaBarBlock.changesAutomatically" defaultMessage="Change titles automatically" />,
                    }),
                },
                secondsPerTitle: {
                    block: createCompositeBlockSelectField<number>({
                        defaultValue: 8,
                        required: true,
                        variant: "horizontal",
                        label: <FormattedMessage id="mediaBarBlock.secondsPerTitle" defaultMessage="Duration per title" />,
                        options: DURATIONS.map((seconds) => ({
                            value: seconds,
                            label: <FormattedMessage id="mediaBarBlock.seconds" defaultMessage="{seconds} seconds" values={{ seconds }} />,
                        })),
                    }),
                    hiddenForState: (state) => !(state as MediaBarBlockData).changesAutomatically,
                },
            },
        },
        content: {
            title: <FormattedMessage id="mediaBarBlock.content" defaultMessage="Content" />,
            paper: true,
            blocks: {
                showReason: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: true,
                        variant: "horizontal",
                        label: <FormattedMessage id="mediaBarBlock.showReason" defaultMessage="Show selection, such as “Recently added”" />,
                    }),
                },
                showRating: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: true,
                        variant: "horizontal",
                        label: <FormattedMessage id="mediaBarBlock.showRating" defaultMessage="Show rating" />,
                    }),
                },
                showDetails: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: true,
                        variant: "horizontal",
                        label: <FormattedMessage id="mediaBarBlock.showDetails" defaultMessage="Show year, runtime and genres" />,
                    }),
                },
                showOverview: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: true,
                        variant: "horizontal",
                        label: <FormattedMessage id="mediaBarBlock.showOverview" defaultMessage="Show description" />,
                    }),
                },
                showThumbnails: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: true,
                        variant: "horizontal",
                        label: <FormattedMessage id="mediaBarBlock.showThumbnails" defaultMessage="Show thumbnails" />,
                    }),
                },
            },
        },
    },
});
