"use client";
import type { PropsWithData } from "@dextinity/site-nextjs";
import type { InternalLinkBlockData } from "@src/blocks.generated";
import { createSitePath } from "@src/util/createSitePath";
import Link from "next/link";
import type { AnchorHTMLAttributes, PropsWithChildren } from "react";
import { useIntl } from "react-intl";

interface InternalLinkBlockProps
    extends PropsWithChildren<PropsWithData<InternalLinkBlockData>>, Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {}

export function InternalLinkBlock({ data: { targetPage, targetPageAnchor }, children, ...anchorProps }: InternalLinkBlockProps) {
    const { locale } = useIntl();

    if (!targetPage) {
        return <span className={anchorProps.className}>{children}</span>;
    }

    const path = targetPageAnchor !== undefined ? `${targetPage.path}#${targetPageAnchor}` : targetPage.path;

    return (
        <Link {...anchorProps} href={createSitePath({ language: locale, path })}>
            {children}
        </Link>
    );
}
