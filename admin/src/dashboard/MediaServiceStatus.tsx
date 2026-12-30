import { gql, useQuery } from "@apollo/client";
import { Alert, Loading } from "@dextinity/admin";
import { DashboardWidgetRoot } from "@dextinity/cms-admin";
import { Chip, Stack, Typography } from "@mui/material";
import { FormattedMessage } from "react-intl";

import type { GQLMediaServiceStatusQuery, GQLMediaServiceStatusQueryVariables } from "./MediaServiceStatus.generated";

const mediaServiceStatusQuery = gql`
    query MediaServiceStatus {
        mediaServiceStatus {
            version
            ffmpegVersion
            videoEncoders {
                name
                hardware
            }
        }
    }
`;

export function MediaServiceStatus() {
    const { data, loading } = useQuery<GQLMediaServiceStatusQuery, GQLMediaServiceStatusQueryVariables>(mediaServiceStatusQuery);

    return (
        <DashboardWidgetRoot header={<FormattedMessage id="mediaServiceStatus.title" defaultMessage="Media service" />}>
            {loading ? <Loading behavior="fillParent" /> : <Status status={data?.mediaServiceStatus} />}
        </DashboardWidgetRoot>
    );
}

function Status({ status }: { status: GQLMediaServiceStatusQuery["mediaServiceStatus"] | undefined }) {
    if (!status) {
        return (
            <Alert severity="error">
                <FormattedMessage id="mediaServiceStatus.unavailable" defaultMessage="The media service cannot be reached." />
            </Alert>
        );
    }

    return (
        <Stack spacing={4} sx={{ padding: 4 }}>
            <Typography>
                <FormattedMessage
                    id="mediaServiceStatus.version"
                    defaultMessage="Version {version}, ffmpeg {ffmpegVersion}"
                    values={{ version: status.version, ffmpegVersion: status.ffmpegVersion }}
                />
            </Typography>
            <Stack direction="row" spacing={2}>
                {status.videoEncoders.map(({ name, hardware }) => (
                    <Chip
                        key={name}
                        color={hardware ? "success" : "default"}
                        label={
                            hardware ? <FormattedMessage id="mediaServiceStatus.hardware" defaultMessage="{name} (GPU)" values={{ name }} /> : name
                        }
                    />
                ))}
            </Stack>
            {!status.videoEncoders.some(({ hardware }) => hardware) && (
                <Alert severity="warning">
                    <FormattedMessage
                        id="mediaServiceStatus.noHardware"
                        defaultMessage="No GPU found for transcoding. Videos are transcoded with the CPU."
                    />
                </Alert>
            )}
        </Stack>
    );
}
