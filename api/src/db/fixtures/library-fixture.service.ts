import { EntityManager, ref } from "@mikro-orm/postgresql";
import { Injectable, Logger } from "@nestjs/common";
import { Episode } from "@src/library/entities/episode.entity";
import { EpisodeTranslation } from "@src/library/entities/episode-translation.entity";
import { Library } from "@src/library/entities/library.entity";
import { languages, MetadataStatus } from "@src/library/entities/library.enums";
import { Season } from "@src/library/entities/season.entity";
import { Title } from "@src/library/entities/title.entity";
import { TitleTranslation } from "@src/library/entities/title-translation.entity";
import { getDetectedKey, LibraryScanService } from "@src/library/scan/library-scan.service";
import { TitleImageStorageService } from "@src/library/title-image-storage.service";
import path from "path";

import { createDamagedVideo, createImage, createVideo } from "./fixture-files";
import { libraries, type LibraryFixture } from "./library-content";

// Inside of the media root, separate from other videos
const FOLDER = "kodiac-fixtures";

@Injectable()
export class LibraryFixtureService {
    private readonly logger = new Logger(LibraryFixtureService.name);

    constructor(
        private readonly entityManager: EntityManager,
        private readonly libraryScanService: LibraryScanService,
        private readonly titleImageStorageService: TitleImageStorageService,
    ) {}

    async createVideos(): Promise<void> {
        const { MEDIA_ROOT } = process.env;
        if (!MEDIA_ROOT) {
            throw new Error("MEDIA_ROOT must be set");
        }
        // Relative paths start at the repository, but the command runs in `api`
        const root = path.resolve("..", MEDIA_ROOT, FOLDER);
        for (const { folder, videos, damagedVideos } of libraries) {
            for (const [file, video] of Object.entries(videos)) {
                await createVideo(path.join(root, folder, file), video);
            }
            for (const file of damagedVideos) {
                await createDamagedVideo(path.join(root, folder, file));
            }
        }
    }

    async createLibraries(): Promise<void> {
        for (const fixture of libraries) {
            const library = this.entityManager.create(Library, {
                name: fixture.name,
                type: fixture.type,
                folders: [`${FOLDER}/${fixture.folder}`],
            });
            for (const title of fixture.titles) {
                await this.createTitle(library, title);
            }
        }
        await this.entityManager.flush();
        await this.scan();
    }

    private async createTitle(
        library: Library,
        { name, year, colors, genres, overview, episodes = [], ...values }: LibraryFixture["titles"][number],
    ) {
        const imageName = name.toLowerCase().replaceAll(" ", "-");
        const posterPath = `/fixture-${imageName}-poster.jpg`;
        const backdropPath = `/fixture-${imageName}-backdrop.jpg`;
        await this.titleImageStorageService.save(posterPath.slice(1), await createImage({ width: 500, height: 750, colors }), "image/jpeg");
        await this.titleImageStorageService.save(backdropPath.slice(1), await createImage({ width: 1920, height: 1080, colors }), "image/jpeg");

        const title = this.entityManager.create(Title, {
            ...values,
            library: ref(library),
            detectedName: name,
            detectedYear: year,
            detectedKey: getDetectedKey(name, year),
            sortName: name,
            originalName: name,
            year,
            posterPath,
            backdropPath,
            seasonEpisodeCounts: episodes.length > 0 ? [{ season: 1, episodes: episodes.length }] : [],
            // Without `metadataLoadedAt`, the next scan loads the real metadata if there is a token
            metadataStatus: MetadataStatus.matched,
        });
        for (const language of languages) {
            this.entityManager.create(TitleTranslation, { title: ref(title), language, name, overview: overview[language], genres });
        }
        if (episodes.length > 0) {
            this.createSeason(title, episodes);
        }
    }

    private createSeason(title: Title, episodes: string[]): void {
        const season = this.entityManager.create(Season, { title: ref(title), number: 1 });
        episodes.forEach((name, index) => {
            const episode = this.entityManager.create(Episode, { season: ref(season), number: index + 1 });
            for (const language of languages) {
                this.entityManager.create(EpisodeTranslation, { episode: ref(episode), language, name });
            }
        });
    }

    /** Adds the files to the titles and removes the episodes without a file. */
    private async scan(): Promise<void> {
        try {
            await this.libraryScanService.scanAll({ log: () => undefined, signal: new AbortController().signal });
        } catch (error) {
            this.logger.warn("The libraries have no files yet. Start the media service and scan them in the admin.", error);
        }
    }
}
