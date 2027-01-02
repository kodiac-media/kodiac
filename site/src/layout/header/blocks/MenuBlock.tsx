"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { MenuBlockData } from "@src/blocks.generated";
import { DesktopMenu } from "@src/layout/header/DesktopMenu";
import { MobileMenu } from "@src/layout/header/MobileMenu";

import type { GQLMenuNodeFragment } from "./MenuBlock.loader.generated";

export const MenuBlock = withPreview(
    ({ data: { loaded: nodes } }: PropsWithData<MenuBlockData & { loaded: GQLMenuNodeFragment[] }>) => (
        <nav>
            <DesktopMenu menu={nodes} />
            <MobileMenu menu={nodes} />
        </nav>
    ),
    { label: "Menu" },
);
