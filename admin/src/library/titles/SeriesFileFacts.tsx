import { gql } from "@apollo/client";
import { PrettyBytes } from "@dextinity/admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { Fragment } from "react";
import { FormattedMessage } from "react-intl";

import { VideoQuality } from "../enums/VideoQuality";
import { Fact } from "../Facts";
import { getLanguageName, normalizeLanguages } from "../streamLanguages";
import { Runtime } from "./Runtime";
import { countQualities, getTotalRuntime } from "./seasonSummary";
import type { GQLSeriesFileFactsFragment } from "./SeriesFileFacts.generated";

export const seriesFileFactsFragment = gql`
    fragment SeriesFileFacts on Title {
        fileSummary {
            size
            audioLanguages
        }
        files {
            id
            quality
        }
        seasons(includeMissing: true) {
            id
            episodes(includeMissing: true, isOnePerFile: true) {
                id
                fileRuntimeMinutes
                files {
                    id
                }
            }
        }
    }
`;

/** What all files of a series have together */
export function SeriesFileFacts({ title: { fileSummary, files, seasons } }: { title: GQLSeriesFileFactsFragment }) {
    const { language } = useAdminLanguage();
    const runtime = getTotalRuntime(seasons.flatMap(({ episodes }) => episodes));
    const qualities = countQualities(files);
    const languages = normalizeLanguages(fileSummary.audioLanguages);

    return (
        <>
            {runtime > 0 && (
                <Fact label={<FormattedMessage id="library.title.totalRuntime" defaultMessage="Total running time" />}>
                    <Runtime minutes={runtime} />
                </Fact>
            )}
            {files.length > 0 && (
                <Fact label={<FormattedMessage id="library.title.size" defaultMessage="Size" />}>
                    <PrettyBytes value={fileSummary.size} />
                </Fact>
            )}
            {qualities.length > 0 && (
                <Fact label={<FormattedMessage id="library.title.quality" defaultMessage="Quality" />}>
                    {qualities.map(({ quality, count }, index) => (
                        <Fragment key={quality}>
                            {index > 0 && ", "}
                            <VideoQuality value={quality} />
                            {qualities.length > 1 && ` (${count})`}
                        </Fragment>
                    ))}
                </Fact>
            )}
            {languages.length > 0 && (
                <Fact label={<FormattedMessage id="library.title.audio" defaultMessage="Audio" />}>
                    {languages.map((code) => getLanguageName(code, language)).join(", ")}
                </Fact>
            )}
        </>
    );
}
