import { RequiredPermission } from "@dextinity/cms-api";
import { Args, Field, Mutation, ObjectType, Query, registerEnumType, Resolver } from "@nestjs/graphql";
import { SettingsService } from "@src/settings/settings.service";

import { JellyfinSettingsInput } from "./dto/jellyfin-settings.input";
import { JellyfinSettings } from "./dto/jellyfin-settings.object";
import { JellyfinAuthService } from "./jellyfin-auth.service";
import { hashPassword } from "./password";

enum JellyfinSettingsMutationErrorCode {
    usernameMissing = "usernameMissing",
    passwordMissing = "passwordMissing",
}
registerEnumType(JellyfinSettingsMutationErrorCode, { name: "JellyfinSettingsMutationErrorCode" });

@ObjectType()
class JellyfinSettingsMutationError {
    @Field(() => JellyfinSettingsMutationErrorCode)
    code: JellyfinSettingsMutationErrorCode;

    @Field(() => String, { nullable: true })
    field?: string;
}

@ObjectType()
class UpdateJellyfinSettingsPayload {
    @Field(() => [JellyfinSettingsMutationError])
    errors: JellyfinSettingsMutationError[];
}

@Resolver(() => JellyfinSettings)
@RequiredPermission(["settings"], { skipScopeCheck: true })
export class JellyfinSettingsResolver {
    constructor(
        private readonly authService: JellyfinAuthService,
        private readonly settingsService: SettingsService,
    ) {}

    @Query(() => JellyfinSettings)
    async jellyfinSettings(): Promise<JellyfinSettings> {
        const { isJellyfinEnabled, jellyfinUsername, jellyfinPasswordHash } = await this.settingsService.get();
        return {
            isEnabled: isJellyfinEnabled,
            username: jellyfinUsername,
            hasPassword: Boolean(jellyfinPasswordHash),
            deviceCount: await this.authService.countSessions(),
        };
    }

    // The access log leaves out arguments named `input`, so the password is not logged
    @Mutation(() => UpdateJellyfinSettingsPayload, {
        description: "Signs out all devices if the username or the password changes or if the access is turned off",
    })
    async updateJellyfinSettings(
        @Args("input", { type: () => JellyfinSettingsInput }) { isEnabled, username, password }: JellyfinSettingsInput,
    ): Promise<UpdateJellyfinSettingsPayload> {
        const current = await this.settingsService.get();
        const jellyfinUsername = username?.trim() || null;
        const hasPassword = password === undefined ? Boolean(current.jellyfinPasswordHash) : password !== null;
        if (isEnabled && !jellyfinUsername) {
            return { errors: [{ code: JellyfinSettingsMutationErrorCode.usernameMissing, field: "username" }] };
        }
        if (isEnabled && !hasPassword) {
            return { errors: [{ code: JellyfinSettingsMutationErrorCode.passwordMissing, field: "password" }] };
        }

        await this.settingsService.update({
            isJellyfinEnabled: isEnabled,
            jellyfinUsername,
            ...(password === undefined ? {} : { jellyfinPasswordHash: password && (await hashPassword(password)) }),
        });
        if (!isEnabled || password !== undefined || jellyfinUsername !== current.jellyfinUsername) {
            await this.authService.signOutAll();
        }
        return { errors: [] };
    }

    @Mutation(() => Boolean)
    async signOutJellyfinDevices(): Promise<boolean> {
        await this.authService.signOutAll();
        return true;
    }
}
