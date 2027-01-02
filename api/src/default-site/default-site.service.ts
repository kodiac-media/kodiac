import { PageTreeNodeVisibility, PageTreeService, SitemapPageChangeFrequency, SitemapPagePriority } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Spacing } from "@src/common/blocks/space.block";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { MediaBarTextPosition } from "@src/documents/pages/blocks/media-bar.block";
import { PageContentBlock } from "@src/documents/pages/blocks/page-content.block";
import { SeoBlock } from "@src/documents/pages/blocks/seo.block";
import { TitleRowContent } from "@src/documents/pages/blocks/title-row.block";
import { RandomTitlesChange, TitleKind, TitleSelectionSource } from "@src/documents/pages/blocks/title-selection.block";
import { Page } from "@src/documents/pages/entities/page.entity";
import { HeaderContentBlock } from "@src/headers/blocks/header-content.block";
import { Header } from "@src/headers/entities/header.entity";
import { Genre } from "@src/library/entities/library.enums";
import { PageTreeNodeCreateInput } from "@src/page-tree/dto/page-tree-node.input";
import { PageTreeNode } from "@src/page-tree/entities/page-tree-node.entity";
import { PageTreeNodeCategory } from "@src/page-tree/page-tree-node-category";
import { PageTreeNodeIcon } from "@src/page-tree/page-tree-node-icon";
import { randomUUID } from "crypto";

const HOME_SLUG = "home"; // Dextinity serves it as `/`

const defaultPages = [
    { name: "Start", slug: HOME_SLUG, icon: PageTreeNodeIcon.house },
    { name: "Filme", slug: "movies", icon: PageTreeNodeIcon.film },
    { name: "Serien", slug: "series", icon: PageTreeNodeIcon.tv },
    { name: "Anime", slug: "anime", icon: PageTreeNodeIcon.sparkles },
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
        if ((await this.entityManager.count(PageTreeNode)) > 0) {
            return;
        }

        this.logger.log("Creating default site");
        for (const page of defaultPages) {
            await this.createPage(page);
        }
        if ((await this.entityManager.count(Header)) === 0) {
            await this.createHeader();
        }
    }

    private async createHeader(): Promise<void> {
        const types = ["logo", "menu", "search", "themeSwitch", "languageSwitch"] as const;
        const content = HeaderContentBlock.blockInputFactory({
            overlaysImage: true,
            isSticky: true,
            blocks: { blocks: types.map((type) => ({ key: randomUUID(), visible: true, type, props: {} })) },
        }).transformToBlockData();
        await this.entityManager.persistAndFlush(this.entityManager.create(Header, { content }));
    }

    private async createPage({ name, slug, icon }: (typeof defaultPages)[number]): Promise<void> {
        const id = randomUUID();

        const input: PageTreeNodeCreateInput = { name, slug, icon, attachedDocument: { id, type: "Page" } };
        const node = await this.pageTreeService.createNode(input, PageTreeNodeCategory.mainNavigation, this.config.contentScope);
        await this.pageTreeService.updateNodeVisibility(node.id, PageTreeNodeVisibility.Published);

        await this.entityManager.persistAndFlush(
            this.entityManager.create(Page, {
                id,
                content: PageContentBlock.blockInputFactory({
                    blocks: (slug === HOME_SLUG ? createHomeBlocks() : [{ type: "heading" as const, props: createHeadingInput(name) }]).map(
                        (block) => ({
                            key: randomUUID(),
                            visible: true,
                            ...block,
                        }),
                    ),
                }).transformToBlockData(),
                seo: SeoBlock.blockInputFactory({
                    noIndex: true,
                    priority: SitemapPagePriority._0_5,
                    changeFrequency: SitemapPageChangeFrequency.weekly,
                    alternativeLinks: [],
                }).transformToBlockData(),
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

/** Rows without titles are hidden, so they can also show what the library does not contain yet. */
function createHomeBlocks() {
    return [
        {
            type: "mediaBar" as const,
            props: {
                selection: createSelection({ source: TitleSelectionSource.random, count: 6 }),
                changesAutomatically: true,
                secondsPerTitle: 8,
                showReason: true,
                showRating: true,
                showDetails: true,
                showOverview: true,
                showThumbnails: false,
                textPosition: MediaBarTextPosition.bottom,
                showLogo: true,
            },
        },
        { type: "space" as const, props: { spacing: Spacing.s500 } },
        createRow({ content: TitleRowContent.continueWatching }),
        createRow({ content: TitleRowContent.watchlist }),
        createRow({ selection: { source: TitleSelectionSource.newest } }),
        createRow({ selection: { source: TitleSelectionSource.bestRated, count: 10 }, showRanks: true }),
        createRow({ content: TitleRowContent.recommendation }),
        createRow({ selection: { kind: TitleKind.series } }),
        createRow({ selection: { kind: TitleKind.anime } }),
        createRow({ selection: { kind: TitleKind.movies } }),
        createRow({ selection: { genre: Genre.scienceFiction } }),
        createRow({ content: TitleRowContent.upcomingEpisodes }),
    ];
}

interface Selection {
    source: TitleSelectionSource;
    count: number;
    kind?: TitleKind;
    genre?: Genre;
}

function createSelection({ source = TitleSelectionSource.random, count = 20, ...filter }: Partial<Selection>) {
    return { source, count, titleIds: [], randomChange: RandomTitlesChange.daily, ...filter };
}

interface Row {
    content: TitleRowContent;
    selection: Partial<Selection>;
    showRanks: boolean;
}

function createRow({ content = TitleRowContent.titles, selection = {}, showRanks = false }: Partial<Row>) {
    return { type: "titleRow" as const, props: { content, selection: createSelection(selection), showRanks, spaceBelow: Spacing.d200 } };
}
