"use client";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { getLanguageName } from "@src/player/formatNames";
import { replaceLanguage } from "@src/util/replaceLanguage";
import { useSiteConfig } from "@src/util/SiteConfigProvider";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useIntl } from "react-intl";

import styles from "./MobileLanguageSwitch.module.scss";

/** The language switch as an entry of the mobile menu, which has enough space to show all languages */
export const MobileLanguageSwitch = () => {
    const intl = useIntl();
    const { languages } = useSiteConfig();
    const pathname = usePathname();

    if (languages.length < 2) {
        return null;
    }

    return (
        <div className={styles.root}>
            <SvgUse href="/assets/icons/globe.svg#root" className={styles.icon} width={20} height={20} />
            <ul className={styles.list} aria-label={intl.formatMessage({ id: "header.languages", defaultMessage: "Language" })}>
                {languages.map((language) => {
                    const isSelected = language === intl.locale;
                    return (
                        <li key={language}>
                            <Link
                                // The server doesn't know the path that the browser shows
                                suppressHydrationWarning
                                href={replaceLanguage(pathname, language)}
                                className={clsx(styles.link, isSelected && styles[`link--selected`])}
                                lang={language}
                                hrefLang={language}
                                aria-current={isSelected ? "true" : undefined}
                                scroll={false}
                            >
                                {getLanguageName(language, language) ?? language}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};
