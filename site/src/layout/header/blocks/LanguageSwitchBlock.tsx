"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { LanguageSwitchBlockData } from "@src/blocks.generated";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { getLanguageName } from "@src/player/formatNames";
import { replaceLanguage } from "@src/util/replaceLanguage";
import { useSiteConfig } from "@src/util/SiteConfigProvider";
import { useEscapeKeyPressed } from "@src/util/useEscapeKeyPressed";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type FocusEvent, useId, useRef, useState } from "react";
import { useIntl } from "react-intl";
import { useEventListener } from "usehooks-ts";

import styles from "./LanguageSwitchBlock.module.scss";

export const LanguageSwitchBlock = withPreview(
    (_: PropsWithData<LanguageSwitchBlockData>) => {
        const intl = useIntl();
        const { languages } = useSiteConfig();
        const pathname = usePathname();
        const menuId = useId();
        const rootRef = useRef<HTMLDivElement>(null);
        const buttonRef = useRef<HTMLButtonElement>(null);
        const [isOpen, setIsOpen] = useState(false);
        const [isOnLeftHalf, setIsOnLeftHalf] = useState(false);

        useEscapeKeyPressed(() => {
            if (isOpen) {
                setIsOpen(false);
                buttonRef.current?.focus();
            }
        });

        useEventListener("pointerdown", ({ target }) => {
            if (!rootRef.current?.contains(target as Node)) {
                setIsOpen(false);
            }
        });

        const handleBlur = ({ relatedTarget, currentTarget }: FocusEvent) => {
            if (relatedTarget && !currentTarget.contains(relatedTarget)) {
                setIsOpen(false);
            }
        };

        const handleButtonClick = () => {
            if (buttonRef.current) {
                const { left, right } = buttonRef.current.getBoundingClientRect();
                setIsOnLeftHalf((left + right) / 2 < window.innerWidth / 2);
            }
            setIsOpen(!isOpen);
        };

        if (languages.length < 2) {
            return null;
        }

        return (
            <div className={styles.root} ref={rootRef} onBlur={handleBlur}>
                <button
                    ref={buttonRef}
                    type="button"
                    className={styles.button}
                    aria-label={intl.formatMessage(
                        { id: "header.languageSwitch.label", defaultMessage: "Language: {language}" },
                        { language: getLanguageName(intl.locale, intl.locale) },
                    )}
                    aria-expanded={isOpen}
                    aria-controls={menuId}
                    onClick={handleButtonClick}
                >
                    <SvgUse href="/assets/icons/globe.svg#root" width={20} height={20} />
                    <span className={styles.code}>{intl.locale}</span>
                    <SvgUse
                        href="/assets/icons/chevron-down.svg#root"
                        className={clsx(styles.chevron, isOpen && styles[`chevron--open`])}
                        width={18}
                        height={18}
                    />
                </button>
                {/* Not on the server, because it doesn't know the path that the browser shows */}
                {isOpen && (
                    <ul id={menuId} className={clsx(styles.menu, isOnLeftHalf && styles[`menu--alignedLeft`])}>
                        {languages.map((language) => {
                            const isSelected = language === intl.locale;
                            return (
                                <li key={language}>
                                    <Link
                                        href={replaceLanguage(pathname, language)}
                                        className={clsx(styles.item, isSelected && styles[`item--selected`])}
                                        lang={language}
                                        hrefLang={language}
                                        aria-current={isSelected ? "true" : undefined}
                                        scroll={false}
                                        onClick={() => setIsOpen(false)}
                                    >
                                        {getLanguageName(language, language) ?? language}
                                        {isSelected && <SvgUse href="/assets/icons/check.svg#root" className={styles.check} width={18} height={18} />}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        );
    },
    { label: "Language switch" },
);
