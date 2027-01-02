"use client";
import { type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { TitleGridBlockData } from "@src/blocks.generated";
import { Typography } from "@src/common/components/Typography";
import { PageLayout } from "@src/layout/PageLayout";
import { LibraryTitles } from "@src/library/LibraryTitles";
import { useId } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import type { LoadedTitleGrid } from "./TitleGridBlock.loader";
import styles from "./TitleGridBlock.module.scss";

type TitleGridProps = PropsWithData<TitleGridBlockData & { loaded: LoadedTitleGrid }>;

/** All titles that fit the selection, such as all movies. */
export const TitleGridBlock = withPreview(
    ({ data: { headingDe, headingEn, card, loaded } }: TitleGridProps) => {
        const { locale } = useIntl();
        const headingId = useId();
        const heading = locale === "de" ? headingDe : headingEn;
        const { titles, totalCount, variables } = loaded;

        return (
            <PageLayout grid>
                <section className={styles.root} aria-labelledby={heading ? headingId : undefined}>
                    {(heading || totalCount > 0) && (
                        <div className={styles.header}>
                            {heading && (
                                <Typography variant="headline550" as="h2" id={headingId} className={styles.heading}>
                                    {heading}
                                </Typography>
                            )}
                            {totalCount > 0 && (
                                <Typography className={styles.count}>
                                    <FormattedMessage
                                        id="titleGrid.count"
                                        defaultMessage="{count, plural, one {# title} other {# titles}}"
                                        values={{ count: totalCount }}
                                    />
                                </Typography>
                            )}
                        </div>
                    )}
                    {totalCount > 0 ? (
                        // The key drops the titles that were loaded for another selection, which changes in the preview of the admin
                        <LibraryTitles
                            key={JSON.stringify(variables)}
                            variables={variables}
                            initialTitles={titles}
                            totalCount={totalCount}
                            card={card}
                        />
                    ) : (
                        <Typography>
                            <FormattedMessage id="titleGrid.empty" defaultMessage="There are no titles here yet." />
                        </Typography>
                    )}
                </section>
            </PageLayout>
        );
    },
    { label: "Title grid" },
);
