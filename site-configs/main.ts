import { GetSiteConfig } from "./site-configs";

// Only used in development. The Docker images create their site config from KODIAC_HOST, see docker/entrypoint.sh.
export default (() => {
    return {
        name: "Kodiac",
        domains: {
            main: `${process.env.SERVER_HOST ?? "localhost"}:${process.env.SITE_PORT || "3000"}`,
        },
        preloginEnabled: false,
        public: {
            scope: {
                domain: "main",
                languages: ["en", "de"],
            },
        },
    };
}) satisfies GetSiteConfig;
