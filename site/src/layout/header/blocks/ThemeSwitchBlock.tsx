"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { ThemeSwitchBlockData } from "@src/blocks.generated";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { setTheme, useTheme } from "@src/util/theme";
import { useIntl } from "react-intl";

import styles from "./ThemeSwitchBlock.module.scss";

export const ThemeSwitchBlock = withPreview(
    (_: PropsWithData<ThemeSwitchBlockData>) => {
        const intl = useIntl();
        const theme = useTheme();

        return (
            <button
                type="button"
                className={styles.button}
                aria-label={
                    theme === "dark"
                        ? intl.formatMessage({ id: "header.themeSwitch.toLight", defaultMessage: "Switch to light theme" })
                        : intl.formatMessage({ id: "header.themeSwitch.toDark", defaultMessage: "Switch to dark theme" })
                }
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
                {/* CSS selects the icon, because the server does not know the theme */}
                <SvgUse href="/assets/icons/sun.svg#root" className={styles.sun} width={22} height={22} />
                <SvgUse href="/assets/icons/moon.svg#root" className={styles.moon} width={22} height={22} />
            </button>
        );
    },
    { label: "Theme switch" },
);
