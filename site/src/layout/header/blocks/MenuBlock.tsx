"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { MenuBlockData } from "@src/blocks.generated";
import { DesktopMenu } from "@src/layout/header/DesktopMenu";
import { MobileMenu } from "@src/layout/header/MobileMenu";
import type { ReactNode } from "react";

import type { GQLMenuNodeFragment } from "./MenuBlock.loader.generated";

interface MenuBlockProps extends PropsWithData<MenuBlockData & { loaded: GQLMenuNodeFragment[] }> {
    /** The switches of the header, which has no space for them on phones */
    mobileSwitches?: ReactNode;
}

export const MenuBlock = withPreview(
    ({ data: { loaded: nodes }, mobileSwitches }: MenuBlockProps) => (
        <nav>
            <DesktopMenu menu={nodes} />
            <MobileMenu menu={nodes}>{mobileSwitches}</MobileMenu>
        </nav>
    ),
    { label: "Menu" },
);
