import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { MediaModule } from "@src/media/media.module";
import { SettingsModule } from "@src/settings/settings.module";
import { TaskRunsModule } from "@src/tasks/task-runs.module";

import { AnimeListService } from "./anime/anime-list.service";
import { AnimeName } from "./entities/anime-name.entity";
import { Episode } from "./entities/episode.entity";
import { EpisodeTranslation } from "./entities/episode-translation.entity";
import { Library } from "./entities/library.entity";
import { MediaFile } from "./entities/media-file.entity";
import { Season } from "./entities/season.entity";
import { Title } from "./entities/title.entity";
import { TitleRating } from "./entities/title-rating.entity";
import { TitleTranslation } from "./entities/title-translation.entity";
import { EpisodeResolver } from "./episode.resolver";
import { LibraryResolver } from "./library.resolver";
import { LibraryService } from "./library.service";
import { MediaFileResolver } from "./media-file.resolver";
import { MediaFileAssignmentService } from "./media-file-assignment.service";
import { MediaFileEditionService } from "./media-file-edition.service";
import { MetadataProvider } from "./metadata/metadata-provider";
import { MetadataSettingsResolver } from "./metadata/metadata-settings.resolver";
import { TitleCandidatesService } from "./metadata/title-candidates.service";
import { TitleMetadataService } from "./metadata/title-metadata.service";
import { TmdbProvider } from "./metadata/tmdb.provider";
import { MetadataCandidateResolver } from "./metadata-candidate.resolver";
import { MdblistProvider } from "./ratings/mdblist.provider";
import { RatingsService } from "./ratings/ratings.service";
import { RatingsProvider } from "./ratings/ratings-provider";
import { LibraryScanService } from "./scan/library-scan.service";
import { SeasonResolver } from "./season.resolver";
import { TitleResolver } from "./title.resolver";
import { TitleService } from "./title.service";
import { TitleAssignmentService } from "./title-assignment.service";
import { TitleImageResolver } from "./title-image.resolver";
import { TitleImageStorageService } from "./title-image-storage.service";
import { TitleImagesController } from "./title-images.controller";
import { TitleListService } from "./title-list.service";
import { TitleLogoResolver } from "./title-logo.resolver";
import { TitleThumbnailResolver } from "./title-thumbnail.resolver";

@Module({
    imports: [
        MediaModule,
        SettingsModule,
        TaskRunsModule,
        MikroOrmModule.forFeature([Library, Title, TitleRating, TitleTranslation, Season, Episode, EpisodeTranslation, MediaFile, AnimeName]),
    ],
    controllers: [TitleImagesController],
    providers: [
        { provide: MetadataProvider, useExisting: TmdbProvider },
        AnimeListService,
        { provide: RatingsProvider, useExisting: MdblistProvider },
        EpisodeResolver,
        LibraryResolver,
        LibraryScanService,
        LibraryService,
        MdblistProvider,
        MediaFileAssignmentService,
        MediaFileEditionService,
        MediaFileResolver,
        MetadataCandidateResolver,
        MetadataSettingsResolver,
        RatingsService,
        SeasonResolver,
        TitleAssignmentService,
        TitleCandidatesService,
        TitleImageResolver,
        TitleImageStorageService,
        TitleListService,
        TitleLogoResolver,
        TitleThumbnailResolver,
        TitleMetadataService,
        TitleResolver,
        TitleService,
        TmdbProvider,
    ],
    exports: [AnimeListService, LibraryScanService, RatingsProvider, RatingsService, TitleImageStorageService, TitleListService],
})
export class LibraryModule {}
