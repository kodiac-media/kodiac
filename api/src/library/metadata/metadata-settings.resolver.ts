import { RequiredPermission } from "@dextinity/cms-api";
import { Args, Field, Mutation, ObjectType, Query, registerEnumType, Resolver } from "@nestjs/graphql";
import { SettingsService } from "@src/settings/settings.service";

import { MetadataSettingsInput } from "../dto/metadata-settings.input";
import { MetadataSettings } from "../dto/metadata-settings.object";
import { LibraryScanService } from "../scan/library-scan.service";
import { TmdbProvider } from "./tmdb.provider";

enum MetadataSettingsMutationErrorCode {
    tokenRejected = "tokenRejected",
    tmdbUnavailable = "tmdbUnavailable",
}
registerEnumType(MetadataSettingsMutationErrorCode, { name: "MetadataSettingsMutationErrorCode" });

@ObjectType()
class MetadataSettingsMutationError {
    @Field(() => MetadataSettingsMutationErrorCode)
    code: MetadataSettingsMutationErrorCode;

    @Field(() => String, { nullable: true })
    field?: string;
}

@ObjectType()
class UpdateMetadataSettingsPayload {
    @Field(() => [MetadataSettingsMutationError])
    errors: MetadataSettingsMutationError[];
}

@Resolver(() => MetadataSettings)
@RequiredPermission(["settings"], { skipScopeCheck: true })
export class MetadataSettingsResolver {
    constructor(
        private readonly libraryScanService: LibraryScanService,
        private readonly settingsService: SettingsService,
        private readonly tmdbProvider: TmdbProvider,
    ) {}

    @Query(() => MetadataSettings)
    async metadataSettings(): Promise<MetadataSettings> {
        const { tmdbAccessToken, storeImages, isAnimeListUsed } = await this.settingsService.get();
        return { hasTmdbAccessToken: Boolean(tmdbAccessToken), storeImages, isAnimeListUsed };
    }

    // The access log leaves out arguments named `input`, so the token is not logged
    @Mutation(() => UpdateMetadataSettingsPayload)
    async updateMetadataSettings(
        @Args("input", { type: () => MetadataSettingsInput }) input: MetadataSettingsInput,
    ): Promise<UpdateMetadataSettingsPayload> {
        const tmdbAccessToken = input.tmdbAccessToken === undefined ? undefined : input.tmdbAccessToken?.trim() || null;
        if (tmdbAccessToken) {
            const error = await this.checkToken(tmdbAccessToken);
            if (error) {
                return { errors: [{ code: error, field: "tmdbAccessToken" }] };
            }
        }

        const { storeImages, isAnimeListUsed } = input;
        await this.settingsService.update({ storeImages, isAnimeListUsed, ...(tmdbAccessToken === undefined ? {} : { tmdbAccessToken }) });
        if (tmdbAccessToken) {
            // Loads the metadata of titles that were found without a token
            await this.libraryScanService.startAll();
        }
        return { errors: [] };
    }

    private async checkToken(token: string): Promise<MetadataSettingsMutationErrorCode | undefined> {
        try {
            return (await this.tmdbProvider.isTokenValid(token)) ? undefined : MetadataSettingsMutationErrorCode.tokenRejected;
        } catch {
            return MetadataSettingsMutationErrorCode.tmdbUnavailable;
        }
    }
}
