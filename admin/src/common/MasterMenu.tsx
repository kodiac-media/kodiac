import { Assets, Dashboard, PageTree, Settings, Snips, Time, Video } from "@dextinity/admin-icons";
import {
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
import { EditFooterPage } from "@src/footers/EditFooterPage";
import { EditHeaderPage } from "@src/headers/EditHeaderPage";
import { LibrariesPage } from "@src/library/libraries/LibrariesPage";
import { SettingsPage } from "@src/settings/SettingsPage";
import { TasksPage } from "@src/tasks/TasksPage";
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
        type: "route",
        primary: <FormattedMessage id="menu.library" defaultMessage="Library" />,
        icon: <Video />,
        route: {
            path: "/library",
            component: LibrariesPage,
        },
        requiredPermission: "library",
    },
    {
        type: "collapsible",
        primary: <FormattedMessage id="menu.site" defaultMessage="Site" />,
        icon: <PageTree />,
        items: [
            {
                type: "route",
                primary: <FormattedMessage id="menu.header" defaultMessage="Header" />,
                route: {
                    path: "/pages/header",
                    component: EditHeaderPage,
                },
                requiredPermission: "pageTree",
            },
            {
                type: "route",
                primary: <FormattedMessage id="menu.pageTree" defaultMessage="Page tree" />,
                route: {
                    path: "/pages/pagetree/main-navigation",
                    render: () => (
                        <PagesPage
                            path="/pages/pagetree/main-navigation"
                            documentTypes={pageTreeDocumentTypes}
                            category="mainNavigation"
                            renderContentScopeIndicator={() => null}
                        />
                    ),
                },
                requiredPermission: "pageTree",
            },
            {
                type: "route",
                primary: <FormattedMessage id="menu.footer" defaultMessage="Footer" />,
                route: {
                    path: "/pages/footer",
                    component: EditFooterPage,
                },
                requiredPermission: "pageTree",
            },
            {
                type: "route",
                primary: <FormattedMessage id="menu.redirects" defaultMessage="Redirects" />,
                route: {
                    path: "/pages/redirects",
                    component: RedirectsPage,
                },
                requiredPermission: "pageTree",
            },
        ],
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
        type: "route",
        primary: <FormattedMessage id="menu.tasks" defaultMessage="Tasks" />,
        icon: <Time />,
        route: {
            path: "/tasks",
            component: TasksPage,
        },
        requiredPermission: "settings",
    },
    {
        type: "route",
        primary: <FormattedMessage id="menu.settings" defaultMessage="Settings" />,
        icon: <Settings />,
        route: {
            path: "/settings",
            component: SettingsPage,
        },
        requiredPermission: "settings",
    },
];

export const AppMasterMenu = () => <MasterMenu menu={masterMenuData} />;
