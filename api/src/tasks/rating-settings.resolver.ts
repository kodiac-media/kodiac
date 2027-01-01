import { RequiredPermission } from "@dextinity/cms-api";
import { Args, Field, Mutation, ObjectType, Query, registerEnumType, Resolver } from "@nestjs/graphql";
import { RatingSettingsInput } from "@src/library/dto/rating-settings.input";
import { RatingSettings } from "@src/library/dto/rating-settings.object";
import { RatingsService } from "@src/library/ratings/ratings.service";
import { RatingsProvider } from "@src/library/ratings/ratings-provider";
import { SettingsService } from "@src/settings/settings.service";

import { TaskName } from "./entities/task.enums";
import { TaskService } from "./task.service";

enum RatingSettingsMutationErrorCode {
    keyRejected = "keyRejected",
    providerUnavailable = "providerUnavailable",
}
registerEnumType(RatingSettingsMutationErrorCode, { name: "RatingSettingsMutationErrorCode" });

@ObjectType()
class RatingSettingsMutationError {
    @Field(() => RatingSettingsMutationErrorCode)
    code: RatingSettingsMutationErrorCode;

    @Field(() => String, { nullable: true })
    field?: string;
}

@ObjectType()
class UpdateRatingSettingsPayload {
    @Field(() => [RatingSettingsMutationError])
    errors: RatingSettingsMutationError[];
}

/** Not in the library module, because a new key starts the task. */
@Resolver(() => RatingSettings)
@RequiredPermission(["settings"], { skipScopeCheck: true })
export class RatingSettingsResolver {
    constructor(
        private readonly ratingsProvider: RatingsProvider,
        private readonly ratingsService: RatingsService,
        private readonly settingsService: SettingsService,
        private readonly taskService: TaskService,
    ) {}

    @Query(() => RatingSettings)
    async ratingSettings(): Promise<RatingSettings> {
        const { mdblistApiKey, mainRatingSource } = await this.settingsService.get();
        return { hasMdblistApiKey: Boolean(mdblistApiKey), mainRatingSource };
    }

    // The access log leaves out arguments named `input`, so the key is not logged
    @Mutation(() => UpdateRatingSettingsPayload)
    async updateRatingSettings(@Args("input", { type: () => RatingSettingsInput }) input: RatingSettingsInput): Promise<UpdateRatingSettingsPayload> {
        const mdblistApiKey = input.mdblistApiKey === undefined ? undefined : input.mdblistApiKey?.trim() || null;
        if (mdblistApiKey) {
            const error = await this.checkKey(mdblistApiKey);
            if (error) {
                return { errors: [{ code: error, field: "mdblistApiKey" }] };
            }
        }

        await this.settingsService.update({
            mainRatingSource: input.mainRatingSource,
            ...(mdblistApiKey === undefined ? {} : { mdblistApiKey }),
        });
        if (mdblistApiKey) {
            await this.taskService.start(TaskName.updateRatings, { isManual: true });
        } else if (mdblistApiKey === null) {
            this.taskService.stop(TaskName.updateRatings);
            await this.ratingsService.removeAll();
        }
        return { errors: [] };
    }

    private async checkKey(key: string): Promise<RatingSettingsMutationErrorCode | undefined> {
        try {
            return (await this.ratingsProvider.isKeyValid(key)) ? undefined : RatingSettingsMutationErrorCode.keyRejected;
        } catch {
            return RatingSettingsMutationErrorCode.providerUnavailable;
        }
    }
}
