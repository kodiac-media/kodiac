import { Video } from "@dextinity/admin-icons";
import { Paper } from "@mui/material";
import { EmptyState } from "@src/common/EmptyState";
import { FormattedMessage } from "react-intl";

export function NoFiles() {
    return (
        <Paper variant="outlined">
            <EmptyState
                icon={<Video />}
                title={<FormattedMessage id="library.noFiles.title" defaultMessage="No files" />}
                description={
                    <FormattedMessage
                        id="library.noFiles.description"
                        defaultMessage="The next scan removes titles without files from the library."
                    />
                }
            />
        </Paper>
    );
}
