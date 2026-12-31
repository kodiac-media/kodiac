import { ApolloError } from "@apollo/client";
import type { ErrorDialogOptions } from "@dextinity/admin";
import { FormattedMessage } from "react-intl";

export function ApiErrorReason({ error }: { error: unknown }) {
    const apiMessages = getApiMessages(error);
    if (apiMessages.length > 0) {
        return apiMessages.join(" ");
    }
    if (!(error instanceof ApolloError) || !error.networkError) {
        return <FormattedMessage id="common.apiError.unknown" defaultMessage="An unexpected error occurred." />;
    }
    const status = getStatusCode(error);
    if (status === undefined) {
        return <FormattedMessage id="common.apiError.unreachable" defaultMessage="The server could not be reached." />;
    }
    return <FormattedMessage id="common.apiError.serverError" defaultMessage="The server responded with an error ({status})." values={{ status }} />;
}

export function getApiErrorDialogOptions(error: unknown): ErrorDialogOptions {
    const apiMessages = getApiMessages(error);
    const isNetworkError = error instanceof ApolloError && error.networkError;
    return {
        error: apiMessages.length > 0 ? apiMessages : error instanceof Error ? error.message : String(error),
        additionalInformation: {
            errorType: apiMessages.length > 0 ? "graphql" : isNetworkError ? "network" : "unknown",
            httpStatus: error instanceof ApolloError ? getStatusCode(error)?.toString() : undefined,
            url: window.location.href,
            timestamp: new Date().toISOString(),
        },
    };
}

function getApiMessages(error: unknown): string[] {
    return error instanceof ApolloError ? [...new Set(error.graphQLErrors.map(({ message }) => message))] : [];
}

function getStatusCode({ networkError }: ApolloError): number | undefined {
    return networkError && "statusCode" in networkError ? networkError.statusCode : undefined;
}
