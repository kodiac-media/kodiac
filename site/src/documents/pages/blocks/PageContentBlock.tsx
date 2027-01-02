"use client";
import { BlocksBlock, type PropsWithData, type SupportedBlocks } from "@dextinity/site-nextjs";
import type { PageContentBlockData } from "@src/blocks.generated";
import { AnchorBlock } from "@src/common/blocks/AnchorBlock";
import { PageContentHeadingBlock } from "@src/common/blocks/HeadingBlock";
import { PageContentRichTextBlock } from "@src/common/blocks/RichTextBlock";
import { SpaceBlock } from "@src/common/blocks/SpaceBlock";
import { StandaloneMediaBlock } from "@src/common/blocks/StandaloneMediaBlock";

import { MediaBarBlock } from "./MediaBarBlock";
import { TitleRowBlock } from "./TitleRowBlock";

const supportedBlocks: SupportedBlocks = {
    anchor: (props) => <AnchorBlock data={props} />,
    heading: (props) => <PageContentHeadingBlock data={props} />,
    media: (props) => <StandaloneMediaBlock data={props} />,
    mediaBar: (props) => <MediaBarBlock data={props} />,
    richtext: (props) => <PageContentRichTextBlock data={props} />,
    space: (props) => <SpaceBlock data={props} />,
    titleRow: (props) => <TitleRowBlock data={props} />,
};

export const PageContentBlock = ({ data }: PropsWithData<PageContentBlockData>) => {
    return <BlocksBlock data={data} supportedBlocks={supportedBlocks} />;
};
