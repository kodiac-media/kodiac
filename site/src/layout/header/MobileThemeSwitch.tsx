"use client";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { setTheme, useTheme } from "@src/util/theme";
import { FormattedMessage } from "react-intl";

import styles from "./MobileThemeSwitch.module.scss";

/** The theme switch as an entry of the mobile menu */
export const MobileThemeSwitch = () => {
    const theme = useTheme();

    return (
        <button type="button" className={styles.button} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {/* CSS selects the icon, because the server does not know the theme */}
            <SvgUse href="/assets/icons/sun.svg#root" className={styles.sun} width={20} height={20} />
            <SvgUse href="/assets/icons/moon.svg#root" className={styles.moon} width={20} height={20} />
            {theme === "dark" ? (
                <FormattedMessage id="header.themeSwitch.toLight" defaultMessage="Switch to light theme" />
            ) : (
                <FormattedMessage id="header.themeSwitch.toDark" defaultMessage="Switch to dark theme" />
            )}
        </button>
    );
};
