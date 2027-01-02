import type { GQLLibraryScanError, GQLMediaFileProblem, GQLTaskLogCode } from "@src/graphql.generated";
import { libraryScanErrorMessages } from "@src/library/enums/LibraryScanStatusChip";
import { mediaFileProblemMessages } from "@src/library/enums/MediaFileProblem";
import { defineMessages, type IntlShape, type MessageDescriptor } from "react-intl";

const codeMessages: Record<GQLTaskLogCode, MessageDescriptor> = defineMessages({
    libraryScanned: {
        id: "tasks.taskLog.libraryScanned",
        defaultMessage: "Library “{library}” read: {files, plural, one {# file} other {# files}}, {added} new, {changed} changed, {removed} removed",
    },
    libraryScanFailed: { id: "tasks.taskLog.libraryScanFailed", defaultMessage: "Library “{library}” could not be scanned: {error}" },
    libraryScanStopped: { id: "tasks.taskLog.libraryScanStopped", defaultMessage: "Scan of library “{library}” stopped by hand" },
    libraryAlreadyScanning: {
        id: "tasks.taskLog.libraryAlreadyScanning",
        defaultMessage: "Library “{library}” skipped, because another scan was already running",
    },
    allLibrariesAlreadyScanning: {
        id: "tasks.taskLog.allLibrariesAlreadyScanning",
        defaultMessage: "Nothing to do, because all libraries were already being scanned",
    },
    noLibraries: {
        id: "tasks.taskLog.noLibraries",
        defaultMessage: "Nothing to do, because there are no libraries yet",
    },
    fileAdded: { id: "tasks.taskLog.fileAdded", defaultMessage: "New file: {path}" },
    fileChanged: { id: "tasks.taskLog.fileChanged", defaultMessage: "Changed file: {path}" },
    fileRemoved: { id: "tasks.taskLog.fileRemoved", defaultMessage: "Removed file: {path}" },
    fileNotProcessed: { id: "tasks.taskLog.fileNotProcessed", defaultMessage: "File not processed: {path} ({problem})" },
    metadataLoaded: { id: "tasks.taskLog.metadataLoaded", defaultMessage: "Metadata loaded: {title}" },
    metadataNotFound: { id: "tasks.taskLog.metadataNotFound", defaultMessage: "No metadata found: {title}" },
    metadataFailed: { id: "tasks.taskLog.metadataFailed", defaultMessage: "Metadata could not be loaded: {title} ({error})" },
    storingImagesIsOff: {
        id: "tasks.taskLog.storingImagesIsOff",
        defaultMessage: "Storing images is turned off, so all stored images are deleted",
    },
    imageDeleted: { id: "tasks.taskLog.imageDeleted", defaultMessage: "Image deleted: {file}" },
    imagesChecked: {
        id: "tasks.taskLog.imagesChecked",
        defaultMessage: "{checked, plural, one {# stored image} other {# stored images}} checked, {deleted} deleted",
    },
    ratingsKeyMissing: {
        id: "tasks.taskLog.ratingsKeyMissing",
        defaultMessage: "No API key for MDBList is saved in the settings, so only the ratings of TMDB are shown",
    },
    ratingsKeyRejected: { id: "tasks.taskLog.ratingsKeyRejected", defaultMessage: "{provider} rejected the API key" },
    ratingsFailed: { id: "tasks.taskLog.ratingsFailed", defaultMessage: "Ratings could not be loaded from {provider}: {error}" },
    ratingsNotFound: { id: "tasks.taskLog.ratingsNotFound", defaultMessage: "No ratings found: {title}" },
    ratingsLimitReached: {
        id: "tasks.taskLog.ratingsLimitReached",
        defaultMessage:
            "Daily limit of {provider} reached. {waiting, plural, one {# title is} other {# titles are}} still waiting, the next run continues there.",
    },
    ratingsUpdated: {
        id: "tasks.taskLog.ratingsUpdated",
        defaultMessage:
            "Ratings of {updated, plural, one {# title} other {# titles}} updated, {notFound} without ratings, {withoutImdbId} without an IMDb ID",
    },
    animeListUpdated: {
        id: "tasks.taskLog.animeListUpdated",
        defaultMessage: "Anime list updated: {names, plural, one {# name} other {# names}}",
    },
    animeListUpToDate: {
        id: "tasks.taskLog.animeListUpToDate",
        defaultMessage: "Anime list not loaded, because AniDB allows this only once a day",
    },
    animeListLoadedRecently: {
        id: "tasks.taskLog.animeListLoadedRecently",
        defaultMessage: "Anime list is up to date, loaded on {loadedAt}. AniDB allows loading it only once a day, again from {nextUpdateAt}.",
    },
    animeListLastLoadFailed: {
        id: "tasks.taskLog.animeListLastLoadFailed",
        defaultMessage:
            "Anime list not loaded, because the last attempt was not successful and AniDB allows only one a day. Possible again from {nextUpdateAt}.",
    },
    animeListAlreadyLoading: {
        id: "tasks.taskLog.animeListAlreadyLoading",
        defaultMessage: "Anime list not loaded, because it was already being loaded",
    },
    animeListFailed: {
        id: "tasks.taskLog.animeListFailed",
        defaultMessage: "Anime list could not be loaded, so anime are only searched on TMDB: {error}",
    },
    animeListIsOff: {
        id: "tasks.taskLog.animeListIsOff",
        defaultMessage: "Anime list not loaded, because recognition with AniDB is turned off in the settings",
    },
    stopped: {
        id: "tasks.taskLog.stopped",
        defaultMessage: "Stopped by hand. Everything up to this point is kept, the next run does the rest.",
    },
    unexpectedError: { id: "tasks.taskLog.unexpectedError", defaultMessage: "Unexpected error: {error}" },
});

export function getTaskLogText(intl: IntlShape, entry: { code: GQLTaskLogCode; values: unknown }): string {
    const { code } = entry;
    const values = entry.values as Record<string, string | number>;
    switch (code) {
        case "libraryScanFailed":
            return intl.formatMessage(codeMessages[code], {
                ...values,
                error: intl.formatMessage(libraryScanErrorMessages[values.error as GQLLibraryScanError]),
            });
        case "fileNotProcessed":
            return intl.formatMessage(codeMessages[code], {
                ...values,
                problem: intl.formatMessage(mediaFileProblemMessages[values.problem as GQLMediaFileProblem]),
            });
        case "animeListLoadedRecently":
        case "animeListLastLoadFailed":
            return intl.formatMessage(codeMessages[code], {
                loadedAt: formatTime(intl, values.loadedAt),
                nextUpdateAt: formatTime(intl, values.nextUpdateAt),
            });
        default:
            return intl.formatMessage(codeMessages[code], values);
    }
}

function formatTime(intl: IntlShape, value?: string | number): string | undefined {
    return value === undefined ? undefined : intl.formatDate(value, { dateStyle: "medium", timeStyle: "short" });
}
