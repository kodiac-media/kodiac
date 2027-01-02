import { PageTreeNodeVisibility, PageTreeService, SitemapPageChangeFrequency, SitemapPagePriority } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Spacing } from "@src/common/blocks/space.block";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { MediaBarTextPosition } from "@src/documents/pages/blocks/media-bar.block";
import { PageContentBlock } from "@src/documents/pages/blocks/page-content.block";
import { SeoBlock } from "@src/documents/pages/blocks/seo.block";
import { StageBlock } from "@src/documents/pages/blocks/stage.block";
import { TitleRowContent } from "@src/documents/pages/blocks/title-row.block";
import { RandomTitlesChange, TitleKind, TitleSelectionSource } from "@src/documents/pages/blocks/title-selection.block";
import { Page } from "@src/documents/pages/entities/page.entity";
import { Genre } from "@src/library/entities/library.enums";
import { PageTreeNode } from "@src/page-tree/entities/page-tree-node.entity";
import { PageTreeNodeCategory } from "@src/page-tree/page-tree-node-category";
import { randomUUID } from "crypto";

const HOME_SLUG = "home"; // Dextinity serves it as `/`

const defaultPages = [
    { name: "Start", slug: HOME_SLUG },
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
        if ((await this.entityManager.count(PageTreeNode)) > 0) {
            return;
        }

        this.logger.log("Creating default site");
        for (const page of defaultPages) {
            await this.createPage(page);
        }
    }

    private async createPage({ name, slug }: { name: string; slug: string }): Promise<void> {
        const id = randomUUID();

        const node = await this.pageTreeService.createNode(
            { name, slug, attachedDocument: { id, type: "Page" } },
            PageTreeNodeCategory.mainNavigation,
            this.config.contentScope,
        );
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
    return { type: "titleRow" as const, props: { content, selection: createSelection(selection), showRanks, spaceBelow: Spacing.s500 } };
}
