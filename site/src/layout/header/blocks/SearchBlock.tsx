"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { SearchBlockData } from "@src/blocks.generated";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { SearchPanel } from "@src/search/SearchPanel";
import { searchTitles } from "@src/search/searchTitles";
import { useEffect, useRef, useState } from "react";
import { useIntl } from "react-intl";
import { useEventListener } from "usehooks-ts";

import styles from "./SearchBlock.module.scss";

export const SearchBlock = withPreview(
    (_: PropsWithData<SearchBlockData>) => {
        const intl = useIntl();
        const dialogRef = useRef<HTMLDialogElement>(null);
        const [isOpen, setIsOpen] = useState(false);
        const [value, setValue] = useState("");

        const open = () => {
            setValue("");
            setIsOpen(true);
            // Focuses the field. Phones only show the keyboard if this happens directly in the click.
            dialogRef.current?.showModal();
        };
        const close = () => dialogRef.current?.close();

        // The page behind the search doesn't scroll, and keeps the space of its scrollbar so that nothing moves
        useEffect(() => {
            if (!isOpen) {
                return;
            }
            const { style, clientWidth } = document.documentElement;
            const hasScrollbar = window.innerWidth > clientWidth;
            style.overflow = "hidden";
            style.scrollbarGutter = hasScrollbar ? "stable" : "";
            return () => {
                style.overflow = "";
                style.scrollbarGutter = "";
            };
        }, [isOpen]);

        // So that the first titles are already there when the search opens
        const preload = () => {
            searchTitles("", intl.locale).catch(console.error);
        };

        useEventListener("keydown", (event) => {
            const isTyping = event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]") !== null;
            const isShortcut =
                event.ctrlKey || event.metaKey ? event.key.toLowerCase() === "k" && !event.altKey && !event.shiftKey : event.key === "/" && !isTyping;
            // Prevented if another search block was faster
            if (isShortcut && !event.defaultPrevented && !isOpen) {
                event.preventDefault();
                open();
            }
        });

        return (
            <>
                <button
                    type="button"
                    className={styles.button}
                    aria-label={intl.formatMessage({ id: "header.search.label", defaultMessage: "Search" })}
                    aria-haspopup="dialog"
                    aria-keyshortcuts="/ Control+K Meta+K"
                    onPointerEnter={preload}
                    onFocus={preload}
                    onClick={open}
                >
                    <SvgUse href="/assets/icons/search.svg#root" width={22} height={22} />
                </button>
                <dialog
                    ref={dialogRef}
                    className={styles.dialog}
                    aria-label={intl.formatMessage({ id: "header.search.label", defaultMessage: "Search" })}
                    onClose={() => setIsOpen(false)}
                    // The panel fills the dialog, so only the area around it is the dialog itself
                    onPointerDown={({ target, currentTarget }) => target === currentTarget && close()}
                >
                    <SearchPanel value={value} isOpen={isOpen} onChange={setValue} onClose={close} />
                </dialog>
            </>
        );
    },
    { label: "Search" },
);
