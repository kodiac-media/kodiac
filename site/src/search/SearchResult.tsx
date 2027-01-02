import { genreMessages } from "@src/library/genreMessages";
import { TitlePoster } from "@src/library/TitlePoster";
import { createSitePath } from "@src/util/createSitePath";
import clsx from "clsx";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useIntl } from "react-intl";

import { highlightMatches } from "./highlightMatches";
import type { GQLSearchResultFragment } from "./SearchResult.fragment.generated";
import styles from "./SearchResult.module.scss";
import { titleTypeMessages } from "./titleTypeMessages";

interface SearchResultProps {
    id: string;
    title: GQLSearchResultFragment;
    search: string;
    isActive: boolean;
    onSelect: () => void;
    onOpen: () => void;
}

export const SearchResult = ({ id, title, search, isActive, onSelect, onOpen }: SearchResultProps) => {
    const intl = useIntl();
    const ref = useRef<HTMLAnchorElement>(null);
    const { type, name, year, genres, posterSmall, posterLarge } = title;
    const details = [intl.formatMessage(titleTypeMessages[type]), year, genres.length > 0 && intl.formatMessage(genreMessages[genres[0]])];

    useEffect(() => {
        if (isActive) {
            ref.current?.scrollIntoView({ block: "nearest" });
        }
    }, [isActive]);

    return (
        <Link
            ref={ref}
            id={id}
            role="option"
            aria-selected={isActive}
            tabIndex={-1}
            className={clsx(styles.root, isActive && styles["root--active"])}
            href={createSitePath({ language: intl.locale, path: `/title/${title.id}` })}
            // Otherwise every letter would load the pages of all results
            prefetch={isActive ? undefined : false}
            // Not when entering, because results also appear below a pointer that does not move
            onPointerMove={isActive ? undefined : onSelect}
            onClick={(event) => {
                const opensNewTab = event.metaKey || event.ctrlKey || event.shiftKey;
                if (!opensNewTab) {
                    onOpen();
                }
            }}
        >
            <TitlePoster
                className={styles.poster}
                name={name.slice(0, 1)}
                posterSmall={posterSmall}
                posterLarge={posterLarge}
                sizes="44px"
                isPriority
            />
            <span className={styles.text}>
                <span className={styles.name}>
                    {highlightMatches(name, search).map(({ text, isMatch }, index) =>
                        isMatch ? (
                            <mark key={index} className={styles.match}>
                                {text}
                            </mark>
                        ) : (
                            text
                        ),
                    )}
                </span>
                <span className={styles.details}>{details.filter(Boolean).join(" · ")}</span>
            </span>
        </Link>
    );
};
