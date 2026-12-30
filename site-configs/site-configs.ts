import { SiteConfig } from "./site-configs.d";
import main from "./main";

// Types for files in site-configs/
export type GetSiteConfig = () => SiteConfig;

// Called by `npx @dextinity/cli inject-site-configs`
const getSiteConfigs = async (): Promise<SiteConfig[]> => {
    return [main()];
};
export default getSiteConfigs;
