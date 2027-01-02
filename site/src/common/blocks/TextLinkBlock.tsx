"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { TextLinkBlockData } from "@src/blocks.generated";
import { HiddenIfInvalidLink } from "@src/common/helpers/HiddenIfInvalidLink";
import { useIntl } from "react-intl";

import { LinkBlock } from "./LinkBlock";

interface TextLinkBlockProps extends PropsWithData<TextLinkBlockData> {
    className?: string;
}

export const TextLinkBlock = withPreview(
    ({ data: { link, textDe, textEn }, className }: TextLinkBlockProps) => {
        const { locale } = useIntl();
        const text = locale === "de" ? textDe || textEn : textEn || textDe;
        if (!text) {
            return null;
        }
        return (
            <HiddenIfInvalidLink link={link}>
                <LinkBlock data={link} className={className}>
                    {text}
                </LinkBlock>
            </HiddenIfInvalidLink>
        );
    },
    { label: "Link" },
);
