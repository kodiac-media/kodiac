import { PageTreeNodeVisibility, PageTreeService, SitemapPageChangeFrequency, SitemapPagePriority } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { PageContentBlock } from "@src/documents/pages/blocks/page-content.block";
import { SeoBlock } from "@src/documents/pages/blocks/seo.block";
import { StageBlock } from "@src/documents/pages/blocks/stage.block";
import { Page } from "@src/documents/pages/entities/page.entity";
import { PageTreeNodeScope } from "@src/page-tree/dto/page-tree-node-scope";
import { PageTreeNode } from "@src/page-tree/entities/page-tree-node.entity";
import { PageTreeNodeCategory } from "@src/page-tree/page-tree-node-category";
import { randomUUID } from "crypto";

const defaultPages = [
    { name: "Start", slug: "home" }, // Dextinity serves the slug `home` as `/`
    { name: "Filme", slug: "movies" },
    { name: "Serien", slug: "series" },
    { name: "Anime", slug: "anime" },
];

@Injectable()
export class DefaultSiteService {
    private readonly logger = new Logger(DefaultSiteService.name);

    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly entityManager: EntityManager,
        private readonly pageTreeService: PageTreeService,
    ) {}

    async createMissing(): Promise<void> {
        for (const siteConfig of this.config.siteConfigs) {
            const scope = { domain: siteConfig.scope.domain };

            if ((await this.entityManager.count(PageTreeNode, { scope })) > 0) {
                continue;
            }

            this.logger.log(`Creating default site for ${scope.domain}`);
            for (const page of defaultPages) {
                await this.createPage({ ...page, scope });
            }
        }
    }

    private async createPage({ name, slug, scope }: { name: string; slug: string; scope: PageTreeNodeScope }): Promise<void> {
        const id = randomUUID();

        const node = await this.pageTreeService.createNode(
            { name, slug, attachedDocument: { id, type: "Page" } },
            PageTreeNodeCategory.mainNavigation,
            scope,
        );
        await this.pageTreeService.updateNodeVisibility(node.id, PageTreeNodeVisibility.Published);

        await this.entityManager.persistAndFlush(
            this.entityManager.create(Page, {
                id,
                content: PageContentBlock.blockInputFactory({
                    blocks: [{ key: randomUUID(), visible: true, type: "heading", props: createHeadingInput(name) }],
                }).transformToBlockData(),
                seo: SeoBlock.blockInputFactory({
                    noIndex: true,
                    priority: SitemapPagePriority._0_5,
                    changeFrequency: SitemapPageChangeFrequency.weekly,
                    openGraphImage: { visible: false },
                    alternativeLinks: [],
                }).transformToBlockData(),
                stage: StageBlock.blockInputFactory({ blocks: [] }).transformToBlockData(),
            }),
        );
    }
}

function createHeadingInput(headline: string) {
    return {
        eyebrow: { tipTapContent: { type: "doc", content: [{ type: "textBlock", attrs: { textBlock: "paragraph" } }] } },
        headline: {
            tipTapContent: {
                type: "doc",
                content: [
                    {
                        type: "textBlock",
                        attrs: { textBlock: "heading-1", textBlockStyle: "size600" },
                        content: [{ type: "text", text: headline }],
                    },
                ],
            },
        },
    };
}
