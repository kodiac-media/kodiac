import { MainContent, Stack, Toolbar } from "@dextinity/admin";
import { DashboardHeader, useUserPermissionCheck } from "@dextinity/cms-admin";
import { Grid } from "@mui/material";
import { useIntl } from "react-intl";

import backgroundImage from "./dashboard-image@1x.jpg";
import { LatestContentUpdates } from "./LatestContentUpdates";
import { MediaServiceStatus } from "./MediaServiceStatus";

export function DashboardPage() {
    const intl = useIntl();
    const isAllowed = useUserPermissionCheck();

    return (
        <Stack topLevelTitle={intl.formatMessage({ id: "dashboard", defaultMessage: "Dashboard" })}>
            <DashboardHeader
                backgroundImageUrl={{
                    "1x": backgroundImage,
                    "2x": backgroundImage,
                }}
            />
            <Toolbar />
            <MainContent>
                <Grid
                    container
                    direction="row"
                    spacing={4}
                    // The header of the widgets has smaller corners than the widget
                    sx={{ "& > * > .MuiPaper-root": { overflow: "hidden" } }}
                >
                    {isAllowed("pageTree") && (
                        <Grid
                            size={{
                                xs: 12,
                                lg: 6,
                            }}
                        >
                            <LatestContentUpdates />
                        </Grid>
                    )}
                    {isAllowed("mediaService") && (
                        <Grid
                            size={{
                                xs: 12,
                                lg: 6,
                            }}
                        >
                            <MediaServiceStatus />
                        </Grid>
                    )}
                </Grid>
            </MainContent>
        </Stack>
    );
}
