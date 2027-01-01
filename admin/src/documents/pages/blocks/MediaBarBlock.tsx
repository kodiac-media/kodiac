import {
    BlockCategory,
    BlocksFinalForm,
    createCompositeBlock,
    createCompositeBlockField,
    createCompositeBlockSwitchField,
} from "@dextinity/cms-admin";
import type { MediaBarBlockData } from "@src/blocks.generated";
import { SliderField } from "@src/common/SliderField";
import { defineMessage, FormattedMessage } from "react-intl";

import { TitleSelectionBlock } from "./TitleSelectionBlock";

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
                        fieldLabel: <FormattedMessage id="mediaBarBlock.automaticChange" defaultMessage="Automatic change" />,
                        label: <FormattedMessage id="mediaBarBlock.changesAutomatically" defaultMessage="Change titles automatically" />,
                    }),
                },
                secondsPerTitle: {
                    block: createCompositeBlockField<number>({
                        defaultValue: 8,
                        AdminComponent: ({ state, updateState }) => (
                            <BlocksFinalForm<{ value: number }> initialValues={{ value: state }} onSubmit={({ value }) => updateState(value)}>
                                <SliderField
                                    name="value"
                                    fullWidth
                                    variant="horizontal"
                                    label={<FormattedMessage id="mediaBarBlock.secondsPerTitle" defaultMessage="Duration per title" />}
                                    min={4}
                                    max={30}
                                    formatValue={(seconds) => (
                                        <FormattedMessage id="mediaBarBlock.seconds" defaultMessage="{seconds} seconds" values={{ seconds }} />
                                    )}
                                />
                            </BlocksFinalForm>
                        ),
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
                        fieldLabel: <FormattedMessage id="mediaBarBlock.reason" defaultMessage="Selection" />,
                        label: <FormattedMessage id="mediaBarBlock.showReason" defaultMessage="Show selection, such as “Recently added”" />,
                    }),
                },
                showRating: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: true,
                        variant: "horizontal",
                        fieldLabel: <FormattedMessage id="mediaBarBlock.rating" defaultMessage="Rating" />,
                        label: <FormattedMessage id="mediaBarBlock.showRating" defaultMessage="Show rating" />,
                    }),
                },
                showDetails: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: true,
                        variant: "horizontal",
                        fieldLabel: <FormattedMessage id="mediaBarBlock.details" defaultMessage="Details" />,
                        label: <FormattedMessage id="mediaBarBlock.showDetails" defaultMessage="Show year, runtime and genres" />,
                    }),
                },
                showOverview: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: true,
                        variant: "horizontal",
                        fieldLabel: <FormattedMessage id="mediaBarBlock.overview" defaultMessage="Description" />,
                        label: <FormattedMessage id="mediaBarBlock.showOverview" defaultMessage="Show description" />,
                    }),
                },
                showThumbnails: {
                    block: createCompositeBlockSwitchField({
                        defaultValue: false,
                        variant: "horizontal",
                        fieldLabel: <FormattedMessage id="mediaBarBlock.thumbnails" defaultMessage="Thumbnails" />,
                        label: <FormattedMessage id="mediaBarBlock.showThumbnails" defaultMessage="Show thumbnails" />,
                    }),
                },
            },
        },
    },
});
