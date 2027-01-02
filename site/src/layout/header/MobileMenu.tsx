"use client";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { PageLink } from "@src/layout/header/PageLink";
import { PageLayout } from "@src/layout/PageLayout";
import { useEscapeKeyPressed } from "@src/util/useEscapeKeyPressed";
import clsx from "clsx";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import FocusLock from "react-focus-lock";
import { FormattedMessage, useIntl } from "react-intl";

import { MenuIcon } from "./MenuIcon";
import type { GQLMobileMenuFragment } from "./MobileMenu.fragment.generated";
import styles from "./MobileMenu.module.scss";

interface Props {
    menu: GQLMobileMenuFragment[];
    /** Below the pages */
    children?: ReactNode;
}

/** The menu starts there. The header has several rows if its blocks don't fit next to each other, and it scrolls with the page. */
function getVisibleHeaderBottom(button: HTMLElement | null) {
    const header = button?.closest("header");
    const bar = header?.firstElementChild;
    if (!header || !bar) {
        return button?.getBoundingClientRect().bottom ?? 0;
    }
    // A sticky header loses as much space below its blocks as above them, see `HeaderContentBlock.module.scss`
    const inset = parseFloat(header.style.getPropertyValue("--header-inset")) || 0;
    const hiddenTop = Math.min(inset, Math.max(0, -header.getBoundingClientRect().top));
    return Math.max(0, bar.getBoundingClientRect().bottom - hiddenTop);
}

export const MobileMenu = ({ menu, children }: Props) => {
    const intl = useIntl();
    const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
    const [expandedSubLevelNavigation, setExpandedSubLevelNavigation] = useState<string | null>(null);

    const buttonRef = useRef<HTMLButtonElement>(null);
    const [menuTop, setMenuTop] = useState(0);

    useEffect(() => {
        if (!isMenuOpen) {
            return;
        }
        // The page can still scroll behind the open menu
        const update = () => setMenuTop(getVisibleHeaderBottom(buttonRef.current));
        window.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update);
        return () => {
            window.removeEventListener("scroll", update);
            window.removeEventListener("resize", update);
        };
    }, [isMenuOpen]);

    const handleMenuButtonClick = () => {
        if (isMenuOpen) {
            setExpandedSubLevelNavigation(null);
            setIsMenuOpen(false);
        } else {
            setMenuTop(getVisibleHeaderBottom(buttonRef.current));
            setIsMenuOpen(true);
        }
    };

    const handleSubLevelNavigationButtonClick = (id: string) => {
        if (expandedSubLevelNavigation === id) {
            setExpandedSubLevelNavigation(null);
        } else {
            setExpandedSubLevelNavigation(id);
        }
    };

    useEscapeKeyPressed(() => {
        if (expandedSubLevelNavigation !== null) {
            setExpandedSubLevelNavigation(null);
        } else {
            setIsMenuOpen(false);
        }
    });

    return (
        <div className={styles.root} style={{ "--menu-top": `${menuTop}px` } as CSSProperties}>
            <button
                ref={buttonRef}
                className={styles.menuButton}
                aria-label={intl.formatMessage({
                    id: "header.menu.arialLabel",
                    defaultMessage: "Menu",
                })}
                aria-expanded={isMenuOpen}
                onClick={handleMenuButtonClick}
            >
                <SvgUse href={isMenuOpen ? "/assets/icons/menu-open.svg#root" : "/assets/icons/menu.svg#root"} width={24} height={24} />
            </button>
            <div className={clsx(styles.menuContainer, isMenuOpen && styles[`menuContainer--open`])} aria-hidden={!isMenuOpen}>
                <PageLayout grid>
                    <div className={styles.pageLayoutContent}>
                        <FocusLock>
                            <ol className={styles.topLevelNavigation}>
                                <li>
                                    <button
                                        className={styles.backButton}
                                        aria-label={intl.formatMessage({
                                            id: "header.closeButton.arialLabel",
                                            defaultMessage: "Close Menu",
                                        })}
                                        onClick={() => setIsMenuOpen(false)}
                                    >
                                        <SvgUse href="/assets/icons/arrow-left.svg#root" width={16} height={16} />
                                        <FormattedMessage id="header.closeMenu" defaultMessage="Close Menu" />
                                    </button>
                                </li>
                                {menu.map((node) => {
                                    return (
                                        <li key={node.id}>
                                            {node.childNodes.length > 0 ? (
                                                <button
                                                    className={styles.menuItemButton}
                                                    aria-label={intl.formatMessage(
                                                        {
                                                            id: "header.subMenu.arialLabel",
                                                            defaultMessage: "Submenu of {name}",
                                                        },
                                                        { name: node.name },
                                                    )}
                                                    aria-expanded={expandedSubLevelNavigation === node.id}
                                                    onClick={() => handleSubLevelNavigationButtonClick(node.id)}
                                                >
                                                    <MenuIcon icon={node.icon} className={styles.icon} />
                                                    <span className={styles.label}>{node.name}</span>
                                                    <SvgUse
                                                        href="/assets/icons/arrow-right.svg#root"
                                                        className={styles.arrow}
                                                        width={16}
                                                        height={16}
                                                    />
                                                </button>
                                            ) : (
                                                <PageLink page={node} className={styles.link} activeClassName={styles[`link--active`]}>
                                                    <MenuIcon icon={node.icon} className={styles.icon} />
                                                    <span className={styles.label}>{node.name}</span>
                                                </PageLink>
                                            )}
                                            {node.childNodes.length > 0 && (
                                                <FocusLock disabled={expandedSubLevelNavigation !== node.id}>
                                                    <ol
                                                        className={clsx(
                                                            styles.subLevelNavigation,
                                                            expandedSubLevelNavigation === node.id && styles[`subLevelNavigation--expanded`],
                                                        )}
                                                    >
                                                        <PageLayout grid>
                                                            <div className={styles.pageLayoutContent}>
                                                                <li>
                                                                    <button
                                                                        className={styles.backButton}
                                                                        aria-label={intl.formatMessage({
                                                                            id: "header.backButton.arialLabel",
                                                                            defaultMessage: "Go back",
                                                                        })}
                                                                        onClick={() => setExpandedSubLevelNavigation(null)}
                                                                    >
                                                                        <SvgUse href="/assets/icons/arrow-left.svg#root" width={16} height={16} />
                                                                        <FormattedMessage id="header.back" defaultMessage="Back" />
                                                                    </button>
                                                                </li>
                                                                <li>
                                                                    <PageLink page={node} className={styles.overviewButton}>
                                                                        <SvgUse href="/assets/icons/overview.svg#root" width={16} height={16} />
                                                                        <FormattedMessage id="header.overview" defaultMessage="Overview" />
                                                                        <span aria-hidden="true"> | </span>
                                                                        {node.name}
                                                                    </PageLink>
                                                                </li>
                                                                {node.childNodes.map((childNode) => (
                                                                    <li key={childNode.id}>
                                                                        <PageLink
                                                                            page={childNode}
                                                                            className={styles.link}
                                                                            activeClassName={styles[`link--active`]}
                                                                        >
                                                                            <MenuIcon icon={childNode.icon} className={styles.icon} />
                                                                            <span className={styles.label}>{childNode.name}</span>
                                                                        </PageLink>
                                                                    </li>
                                                                ))}
                                                            </div>
                                                        </PageLayout>
                                                    </ol>
                                                </FocusLock>
                                            )}
                                        </li>
                                    );
                                })}
                            </ol>
                            {children && <div className={styles.switches}>{children}</div>}
                        </FocusLock>
                    </div>
                </PageLayout>
            </div>
        </div>
    );
};
