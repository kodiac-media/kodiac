import { SvgUse } from "@src/common/helpers/SvgUse";
import { getTitleImagePath } from "@src/library/titleImage";
import { createSitePath } from "@src/util/createSitePath";
import { useIsAppleDevice } from "@src/util/useIsAppleDevice";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { Fragment, type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./SearchPanel.module.scss";
import { SearchPreview } from "./SearchPreview";
import { SearchResult } from "./SearchResult";
import { searchTitles } from "./searchTitles";
import { useTitleSearch } from "./useTitleSearch";

// Results around the selected one whose images are loaded for the background
const MAX_GLOW_DISTANCE = 6;

interface SearchPanelProps {
    value: string;
    isOpen: boolean;
    onChange: (value: string) => void;
    onClose: () => void;
}

/** The field keeps the focus all the time, and the arrow keys only move the selection. */
export const SearchPanel = ({ value, isOpen, onChange, onClose }: SearchPanelProps) => {
    const intl = useIntl();
    const router = useRouter();
    const listId = useId();
    const resultsRef = useRef<HTMLDivElement>(null);
    const endRef = useRef<HTMLDivElement>(null);
    const isAppleDevice = useIsAppleDevice();
    const [activeIndex, setActiveIndex] = useState(0);
    const search = value.trim();
    const selectFirst = useCallback(() => {
        setActiveIndex(0);
        resultsRef.current?.scrollTo({ top: 0 });
    }, []);
    const { state, isLoading, loadMore } = useTitleSearch(search, { isEnabled: isOpen, onLoad: selectFirst });

    const titles = state?.results?.titles ?? [];
    const activeTitle = titles.at(activeIndex);
    const hasMore = titles.length < (state?.results?.totalCount ?? 0);
    const getOptionId = (id: string) => `${listId}-${id}`;

    useEffect(() => {
        if (!hasMore || !endRef.current) {
            return;
        }
        const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && loadMore(), {
            root: resultsRef.current,
            rootMargin: "300px",
        });
        observer.observe(endRef.current);
        return () => observer.disconnect();
    }, [hasMore, loadMore]);

    /** Only the keyboard scrolls to the selected result. With a pointer, the list would move below it. */
    const moveSelection = (step: 1 | -1) => {
        let index = activeIndex + step;
        if (index < 0 || index >= titles.length) {
            if (hasMore) {
                // The other end is not known yet
                return;
            }
            index = (index + titles.length) % titles.length;
        }
        setActiveIndex(index);
        if (index === 0) {
            resultsRef.current?.scrollTo({ top: 0 });
        } else {
            document.getElementById(getOptionId(titles[index].id))?.scrollIntoView({ block: "nearest" });
        }
    };

    const openSelected = async () => {
        // Whoever types fast and presses Enter means the first result of the whole search, not of the previous letters
        const title = isLoading ? (await searchTitles(search, intl.locale)).titles.at(0) : activeTitle;
        if (title) {
            onClose();
            router.push(createSitePath({ language: intl.locale, path: `/title/${title.id}` }));
        }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
        // Enter also confirms a word while writing Japanese, for example
        if (event.nativeEvent.isComposing) {
            return;
        }
        if (event.key === "Enter") {
            event.preventDefault();
            openSelected().catch(console.error);
        } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && titles.length > 0) {
            event.preventDefault();
            moveSelection(event.key === "ArrowDown" ? 1 : -1);
        }
    };

    return (
        <div className={styles.root}>
            <div className={styles.glow} aria-hidden>
                {titles.map(
                    ({ id, backdrop384 }, index) =>
                        backdrop384 &&
                        Math.abs(index - activeIndex) <= MAX_GLOW_DISTANCE && (
                            <img
                                key={id}
                                className={clsx(styles.glowImage, id === activeTitle?.id && styles["glowImage--active"])}
                                src={getTitleImagePath(backdrop384)}
                                alt=""
                                decoding="async"
                            />
                        ),
                )}
            </div>
            <div className={styles.field}>
                <SvgUse href="/assets/icons/search.svg#root" className={styles.icon} width={24} height={24} />
                <input
                    className={styles.input}
                    type="text"
                    role="combobox"
                    aria-label={intl.formatMessage({ id: "search.label", defaultMessage: "Search for movies and series" })}
                    aria-autocomplete="list"
                    aria-expanded={titles.length > 0}
                    aria-controls={listId}
                    aria-activedescendant={activeTitle && getOptionId(activeTitle.id)}
                    placeholder={intl.formatMessage({ id: "search.placeholder", defaultMessage: "Movie, series or anime" })}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="go"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    onKeyDown={handleKeyDown}
                />
                <button
                    type="button"
                    className={styles.close}
                    aria-label={intl.formatMessage({ id: "search.close", defaultMessage: "Close search" })}
                    onClick={onClose}
                >
                    <SvgUse href="/assets/icons/close.svg#root" width={22} height={22} />
                </button>
                {isLoading && <span className={styles.loading} />}
            </div>
            <div className={styles.content}>
                <div ref={resultsRef} className={styles.results}>
                    <p className={styles.heading} role="status">
                        {state?.results && titles.length > 0 && !state.search && (
                            <FormattedMessage id="search.recentlyAdded" defaultMessage="Recently added" />
                        )}
                        {state?.results && titles.length > 0 && state.search && (
                            <FormattedMessage
                                id="search.resultCount"
                                defaultMessage="{count, plural, one {# result} other {# results}}"
                                values={{ count: state.results.totalCount }}
                            />
                        )}
                        {state?.results && titles.length === 0 && state.search && (
                            <FormattedMessage id="search.noResults" defaultMessage="Nothing found for “{search}”" values={{ search: state.search }} />
                        )}
                        {state && !state.results && (
                            <FormattedMessage id="search.error" defaultMessage="The search does not work at the moment. Please try again." />
                        )}
                    </p>
                    <div id={listId} role="listbox" aria-label={intl.formatMessage({ id: "search.results", defaultMessage: "Results" })}>
                        {titles.map((title, index) => (
                            <SearchResult
                                key={title.id}
                                id={getOptionId(title.id)}
                                title={title}
                                search={state?.search ?? ""}
                                isActive={index === activeIndex}
                                onSelect={() => setActiveIndex(index)}
                                onOpen={onClose}
                            />
                        ))}
                    </div>
                    {hasMore && <div ref={endRef} />}
                </div>
                {activeTitle && <SearchPreview key={activeTitle.id} title={activeTitle} />}
            </div>
            <div className={styles.hints} aria-hidden>
                <span>
                    <kbd>↑</kbd>
                    <kbd>↓</kbd>
                    <FormattedMessage id="search.hint.select" defaultMessage="Select" />
                </span>
                <span>
                    <kbd>↵</kbd>
                    <FormattedMessage id="search.hint.open" defaultMessage="Open" />
                </span>
                <span>
                    <kbd>Esc</kbd>
                    <FormattedMessage id="search.hint.close" defaultMessage="Close" />
                </span>
                <span className={styles.shortcut}>
                    <FormattedMessage
                        id="search.hint.shortcut"
                        defaultMessage="Shortcut for the search: {slash} or {combination}"
                        values={{
                            slash: <kbd key="slash">/</kbd>,
                            combination: (
                                <Fragment key="combination">
                                    <kbd>{isAppleDevice ? "⌘" : <FormattedMessage id="search.hint.controlKey" defaultMessage="Ctrl" />}</kbd>+
                                    <kbd>K</kbd>
                                </Fragment>
                            ),
                        }}
                    />
                </span>
            </div>
        </div>
    );
};
