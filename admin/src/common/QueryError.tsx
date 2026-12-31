import { Button, ErrorDialog } from "@dextinity/admin";
import { Error as ErrorIcon, Reload } from "@dextinity/admin-icons";
import { Stack } from "@mui/material";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import { EmptyState } from "./EmptyState";
import { ApiErrorReason, getApiErrorDialogOptions } from "./feedback/apiError";

interface QueryErrorProps {
    error: unknown;
    onRetry: () => void;
}

/** Run the query with `LocalErrorScopeApolloContext`, otherwise the error is also shown in a dialog. */
export function QueryError({ error, onRetry }: QueryErrorProps) {
    const [showDetails, setShowDetails] = useState(false);

    return (
        <>
            <EmptyState
                icon={<ErrorIcon color="error" />}
                title={<FormattedMessage id="common.queryError.title" defaultMessage="Loading failed" />}
                description={<ApiErrorReason error={error} />}
                action={
                    <Stack direction="row" spacing={2}>
                        <Button variant="textDark" onClick={() => setShowDetails(true)}>
                            <FormattedMessage id="common.queryError.details" defaultMessage="Details" />
                        </Button>
                        <Button startIcon={<Reload />} onClick={onRetry}>
                            <FormattedMessage id="common.queryError.retry" defaultMessage="Retry" />
                        </Button>
                    </Stack>
                }
            />
            <ErrorDialog show={showDetails} onCloseClicked={() => setShowDetails(false)} errorOptions={getApiErrorDialogOptions(error)} />
        </>
    );
}
