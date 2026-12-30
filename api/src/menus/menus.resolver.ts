import { PageTreeNodeInterface, PageTreeReadApiService, RequiredPermission } from "@dextinity/cms-api";
import { Inject } from "@nestjs/common";
import { Query, Resolver } from "@nestjs/graphql";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { PageTreeNode } from "@src/page-tree/entities/page-tree-node.entity";
import { PageTreeNodeCategory } from "@src/page-tree/page-tree-node-category";

@Resolver()
@RequiredPermission(["pageTree"], { skipScopeCheck: true })
export class MenusResolver {
    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly pageTreeReadApi: PageTreeReadApiService,
    ) {}

    @Query(() => [PageTreeNode])
    async mainMenu(): Promise<PageTreeNodeInterface[]> {
        const scope = this.config.contentScope;
        // Preload all page-tree nodes in a single query to avoid N+1 queries
        await this.pageTreeReadApi.preloadNodes(scope);
        return this.pageTreeReadApi.pageTreeRootNodeList({ scope, category: PageTreeNodeCategory.mainNavigation, excludeHiddenInMenu: true });
    }
}
