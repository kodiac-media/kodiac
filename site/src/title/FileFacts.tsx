import { getLanguageName } from "@src/player/formatNames";
import { formatFileSize } from "@src/util/formatFileSize";
import type { ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./FileFacts.module.scss";
import { dynamicRangeNames, qualityNames } from "./qualityNames";
import type { GQLTitleDetailFragment } from "./TitleDetail.fragment.generated";

interface FileFactsProps {
    summary: GQLTitleDetailFragment["fileSummary"];
}

/** What all files of a series have to offer together */
export const FileFacts = ({ summary: { size, quality, dynamicRange, audioLanguages } }: FileFactsProps) => {
    const intl = useIntl();
    const qualities = [quality && qualityNames[quality], dynamicRange && dynamicRangeNames[dynamicRange]].filter(Boolean);
    // Files use different codes for the same language, for example `ger` and `deu`
    const languages = Array.from(new Set(audioLanguages.map((language) => getLanguageName(language, intl.locale)).filter((name) => name !== null)));
    return (
        <dl className={styles.root}>
            {size > 0 && <Fact label={<FormattedMessage id="title.fileSize" defaultMessage="File size" />}>{formatFileSize(intl, size)}</Fact>}
            {qualities.length > 0 && (
                <Fact label={<FormattedMessage id="title.bestQuality" defaultMessage="Best quality" />}>{qualities.join(" · ")}</Fact>
            )}
            {languages.length > 0 && (
                <Fact label={<FormattedMessage id="title.audioLanguages" defaultMessage="Audio" />}>{languages.join(", ")}</Fact>
            )}
        </dl>
    );
};

const Fact = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
    <div>
        <dt className={styles.label}>{label}</dt>
        <dd className={styles.value}>{children}</dd>
    </div>
);
