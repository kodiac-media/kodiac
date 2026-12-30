import { Assets, Dashboard, PageTree, Snips, Video, Wrench } from "@dextinity/admin-icons";
import {
    ContentScopeIndicator,
    createRedirectsPage,
    DamPage,
    type DocumentInterface,
    MasterMenu,
    type MasterMenuData,
    PagesPage,
    UserPermissionsPage,
} from "@dextinity/cms-admin";
import { DashboardPage } from "@src/dashboard/DashboardPage";
import { Link } from "@src/documents/links/Link";
import { Page } from "@src/documents/pages/Page";
import { LibrariesPage } from "@src/library/libraries/LibrariesPage";
import { TitlesPage } from "@src/library/titles/TitlesPage";
import { SettingsPage } from "@src/settings/SettingsPage";
import { FormattedMessage } from "react-intl";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const pageTreeDocumentTypes: Record<string, DocumentInterface<any, any>> = {
    Page,
    Link,
};
const RedirectsPage = createRedirectsPage({});

export const masterMenuData: MasterMenuData = [
    {
        type: "route",
        primary: <FormattedMessage id="menu.dashboard" defaultMessage="Dashboard" />,
        icon: <Dashboard />,
        route: {
            path: "/dashboard",
            component: DashboardPage,
        },
    },
    {
        type: "collapsible",
        primary: <FormattedMessage id="menu.library" defaultMessage="Library" />,
        icon: <Video />,
        items: [
            {
                type: "route",
                primary: <FormattedMessage id="menu.titles" defaultMessage="Titles" />,
                route: {
                    path: "/library/titles",
                    component: TitlesPage,
                },
                requiredPermission: "library",
            },
            {
                type: "route",
                primary: <FormattedMessage id="menu.libraries" defaultMessage="Libraries" />,
                route: {
                    path: "/library/libraries",
                    component: LibrariesPage,
                },
                requiredPermission: "library",
            },
        ],
        requiredPermission: "library",
    },
    {
        type: "route",
        primary: <FormattedMessage id="menu.pageTree" defaultMessage="Page tree" />,
        icon: <PageTree />,
        route: {
            path: "/pages/pagetree/main-navigation",
            render: () => (
                <PagesPage
                    path="/pages/pagetree/main-navigation"
                    documentTypes={pageTreeDocumentTypes}
                    category="mainNavigation"
                    renderContentScopeIndicator={(scope) => <ContentScopeIndicator scope={scope} />}
                />
            ),
        },
        requiredPermission: "pageTree",
    },
    {
        type: "route",
        primary: <FormattedMessage id="menu.dam" defaultMessage="Assets" />,
        icon: <Assets />,
        route: {
            path: "/assets",
            component: DamPage,
        },
        requiredPermission: "dam",
    },
    {
        type: "route",
        primary: <FormattedMessage id="menu.userPermissions" defaultMessage="User Permissions" />,
        icon: <Snips />,
        route: {
            path: "/user-permissions",
            component: UserPermissionsPage,
        },
        requiredPermission: ["userPermissions", "impersonation"],
    },
    {
        type: "collapsible",
        primary: <FormattedMessage id="menu.system" defaultMessage="System" />,
        icon: <Wrench />,
        items: [
            {
                type: "route",
                primary: <FormattedMessage id="menu.redirects" defaultMessage="Redirects" />,
                route: {
                    path: "/system/redirects",
                    component: RedirectsPage,
                },
                requiredPermission: "pageTree",
            },
            {
                type: "route",
                primary: <FormattedMessage id="menu.settings" defaultMessage="Settings" />,
                route: {
                    path: "/system/settings",
                    component: SettingsPage,
                },
                requiredPermission: "settings",
            },
        ],
    },
];

export const AppMasterMenu = () => <MasterMenu menu={masterMenuData} />;
