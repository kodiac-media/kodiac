import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/outfit";
import "@fontsource-variable/plus-jakarta-sans";

import { ApolloProvider } from "@apollo/client";
import { ErrorDialogHandler, MasterLayout, MuiThemeProvider, RouterBrowserRouter, SnackbarProvider, useStoredState } from "@dextinity/admin";
import {
    ContentScopeProvider,
    createDamFileDependency,
    CurrentUserProvider,
    DextinityConfigProvider,
    MasterMenuRoutes,
    SitePreview,
} from "@dextinity/cms-admin";
import { css, Global } from "@emotion/react";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { FeedbackSnackbarProvider } from "@src/common/feedback/FeedbackSnackbarProvider";
import type { GQLPermission } from "@src/graphql.generated";
import {
    getClosestSupportedLanguageFromBrowserLanguages,
    getLanguageConfig,
    isSupportedLanguage,
    type SupportedLanguage,
    supportedLanguages,
} from "@src/lang";
import { pageTreeCategories } from "@src/pageTree/pageTreeCategories";
import { createTheme } from "@src/theme";
import { HTML5toTouch } from "rdndmb-html5-to-touch";
import { useEffect, useMemo } from "react";
import { DndProvider } from "react-dnd-multi-backend";
import { IntlProvider } from "react-intl";
import { Route, Switch } from "react-router";

import { AdminLanguageContext } from "./common/adminLanguage/AdminLanguageContext";
import { createApolloClient } from "./common/apollo/createApolloClient";
import { MasterHeader } from "./common/MasterHeader";
import { AppMasterMenu, masterMenuData, pageTreeDocumentTypes } from "./common/MasterMenu";
import { createConfig } from "./config";
import { Link } from "./documents/links/Link";
import { Page } from "./documents/pages/Page";
import { Footer } from "./footers/Footer";
import { Header } from "./headers/Header";

const GlobalStyle = () => (
    <Global
        styles={css`
            body {
                margin: 0;
                font-family: "Plus Jakarta Sans Variable", Helvetica, Arial, sans-serif;
            }
        `}
    />
);
const config = createConfig();
const apolloClient = createApolloClient(config.apiUrl);

export function App() {
    // Only an explicit choice is stored, so the browser language keeps applying until the user picks one
    const [selectedLanguage, setSelectedLanguage] = useStoredState<SupportedLanguage | null>("adminLanguage", null);
    const language = isSupportedLanguage(selectedLanguage) ? selectedLanguage : getClosestSupportedLanguageFromBrowserLanguages();
    const { messages, dateFnsLocale, muiLocale } = useMemo(() => getLanguageConfig(language), [language]);
    const theme = useMemo(() => createTheme(muiLocale), [muiLocale]);
    const adminLanguage = useMemo(
        () => ({
            language,
            languages: supportedLanguages,
            setLanguage: setSelectedLanguage,
        }),
        [language, setSelectedLanguage],
    );

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    return (
        <DextinityConfigProvider
            {...config}
            graphQLApiUrl={`${config.apiUrl}/graphql`}
            pageTree={{
                categories: pageTreeCategories,
                documentTypes: pageTreeDocumentTypes,
            }}
            dependencies={{
                entityDependencyMap: {
                    Page,
                    Link,
                    Header,
                    Footer,
                    DamFile: createDamFileDependency(),
                },
            }}
            siteConfigs={{
                configs: config.siteConfigs,
                resolveSiteConfigForScope: ([siteConfig]) => ({
                    url: siteConfig.url,
                    preloginEnabled: siteConfig.preloginEnabled || false,
                    blockPreviewBaseUrl: `${config.previewUrl}/block-preview/${language}`,
                    sitePreviewApiUrl: `${config.previewUrl}/site-preview`,
                }),
            }}
            buildInformation={{ date: config.buildDate, number: config.buildNumber, commitHash: config.commitSha }}
            redirects={{}}
        >
            <ApolloProvider client={apolloClient}>
                <AdminLanguageContext.Provider value={adminLanguage}>
                    <IntlProvider locale={language} messages={messages}>
                        <MuiThemeProvider theme={theme}>
                            <LocalizationProvider adapterLocale={dateFnsLocale} dateAdapter={AdapterDateFns}>
                                <DndProvider options={HTML5toTouch}>
                                    <SnackbarProvider>
                                        <FeedbackSnackbarProvider>
                                            <ErrorDialogHandler />
                                            <CurrentUserProvider>
                                                <RouterBrowserRouter>
                                                    <GlobalStyle />
                                                    <ContentScopeProvider>
                                                        {({ match }) => (
                                                            <Switch>
                                                                <Route
                                                                    path={`${match.path}/preview`}
                                                                    render={(props) => (
                                                                        <SitePreview
                                                                            resolvePath={(path: string) => {
                                                                                return `/${language}${path}`;
                                                                            }}
                                                                            {...props}
                                                                        />
                                                                    )}
                                                                />
                                                                <Route
                                                                    render={() => (
                                                                        <MasterLayout headerComponent={MasterHeader} menuComponent={AppMasterMenu}>
                                                                            <MasterMenuRoutes menu={masterMenuData} />
                                                                        </MasterLayout>
                                                                    )}
                                                                />
                                                            </Switch>
                                                        )}
                                                    </ContentScopeProvider>
                                                </RouterBrowserRouter>
                                            </CurrentUserProvider>
                                        </FeedbackSnackbarProvider>
                                    </SnackbarProvider>
                                </DndProvider>
                            </LocalizationProvider>
                        </MuiThemeProvider>
                    </IntlProvider>
                </AdminLanguageContext.Provider>
            </ApolloProvider>
        </DextinityConfigProvider>
    );
}

declare module "@dextinity/cms-admin" {
    export interface PermissionOverrides {
        permission: GQLPermission;
    }
}
