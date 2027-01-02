"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { CallToActionBlockData } from "@src/blocks.generated";
import { Button } from "@src/common/components/Button";

import { TextLinkBlock } from "./TextLinkBlock";

export const CallToActionBlock = withPreview(
    ({ data: { textLink, variant } }: PropsWithData<CallToActionBlockData>) => <Button as={TextLinkBlock} variant={variant} data={textLink} />,
    { label: "Button" },
);
