import { Body, Get, HttpCode, HttpException, HttpStatus, Post, Req, UnauthorizedException } from "@nestjs/common";
import { SettingsService } from "@src/settings/settings.service";
import type { Request } from "express";

import { getClientInfo } from "./credentials";
import type { JellyfinSession } from "./entities/jellyfin-session.entity";
import { CurrentSession, JellyfinController, PublicRoute } from "./jellyfin.guard";
import { JellyfinAuthService, LoginError } from "./jellyfin-auth.service";
import { JellyfinIdentityService } from "./jellyfin-identity.service";

// Version of Jellyfin whose API this one follows. Apps refuse or warn about older ones.
const JELLYFIN_VERSION = "12.4.0";

@JellyfinController()
export class JellyfinSystemController {
    constructor(
        private readonly authService: JellyfinAuthService,
        private readonly identityService: JellyfinIdentityService,
        private readonly settingsService: SettingsService,
    ) {}

    @Get("System/Info/Public")
    @PublicRoute()
    publicInfo(): object {
        return {
            Id: this.identityService.serverId,
            ServerName: "Kodiac",
            Version: JELLYFIN_VERSION,
            // Apps do not accept another name
            ProductName: "Jellyfin Server",
            StartupWizardCompleted: true,
        };
    }

    @Get("System/Info")
    info(): object {
        return this.publicInfo();
    }

    @Get("System/Ping")
    @PublicRoute()
    ping(): string {
        return "Jellyfin Server";
    }

    @Get("Branding/Configuration")
    @PublicRoute()
    branding(): object {
        return { SplashscreenEnabled: false };
    }

    @Get("QuickConnect/Enabled")
    @PublicRoute()
    isQuickConnectEnabled(): boolean {
        return false;
    }

    /** Empty, so that the username is not visible before the login. */
    @Get("Users/Public")
    @PublicRoute()
    publicUsers(): object[] {
        return [];
    }

    @Post("Users/AuthenticateByName")
    @HttpCode(200)
    @PublicRoute()
    async signIn(@Req() request: Request, @Body() body: unknown): Promise<object> {
        const { Username: username, Pw: password } = (body ?? {}) as Record<string, unknown>;
        if (typeof username !== "string" || typeof password !== "string") {
            throw new UnauthorizedException();
        }
        const clientInfo = getClientInfo(request);
        const result = await this.authService.signIn({ username, password }, clientInfo);
        if ("error" in result) {
            throw result.error === LoginError.tooManyAttempts
                ? new HttpException("Too many attempts", HttpStatus.TOO_MANY_REQUESTS)
                : new UnauthorizedException();
        }
        const user = await this.getUser();
        const now = new Date();
        return {
            User: user,
            AccessToken: result.token,
            ServerId: this.identityService.serverId,
            SessionInfo: {
                Id: this.identityService.userId,
                UserId: user.Id,
                UserName: user.Name,
                ServerId: this.identityService.serverId,
                Client: clientInfo.client,
                DeviceId: clientInfo.deviceId,
                DeviceName: clientInfo.device,
                ApplicationVersion: clientInfo.version,
                LastActivityDate: now,
                LastPlaybackCheckIn: now,
                IsActive: true,
                SupportsMediaControl: false,
                SupportsRemoteControl: false,
                HasCustomDeviceName: false,
                PlayableMediaTypes: [],
                SupportedCommands: [],
            },
        };
    }

    @Post("Sessions/Logout")
    @HttpCode(204)
    async signOut(@CurrentSession() session: JellyfinSession): Promise<void> {
        await this.authService.signOut(session);
    }

    /** Each request for a video contains what the device can play. */
    @Post(["Sessions/Capabilities", "Sessions/Capabilities/Full"])
    @HttpCode(204)
    setCapabilities(): void {}

    @Get("Users")
    async users(): Promise<object[]> {
        return [await this.getUser()];
    }

    @Get(["Users/Me", "Users/:userId"])
    async user(): Promise<object> {
        return this.getUser();
    }

    private async getUser() {
        const { jellyfinUsername } = await this.settingsService.get();
        return {
            Id: this.identityService.userId,
            Name: jellyfinUsername,
            ServerId: this.identityService.serverId,
            HasPassword: true,
            HasConfiguredPassword: true,
            HasConfiguredEasyPassword: false,
            EnableAutoLogin: false,
            Configuration: {
                PlayDefaultAudioTrack: true,
                DisplayMissingEpisodes: false,
                GroupedFolders: [],
                SubtitleMode: "Default",
                DisplayCollectionsView: false,
                EnableLocalPassword: false,
                OrderedViews: [],
                LatestItemsExcludes: [],
                MyMediaExcludes: [],
                HidePlayedInLatest: false,
                RememberAudioSelections: true,
                RememberSubtitleSelections: true,
                EnableNextEpisodeAutoPlay: true,
            },
            // The apps hide what is not allowed. Kodiac is only managed in its own admin.
            Policy: {
                IsAdministrator: false,
                IsHidden: true,
                IsDisabled: false,
                EnableCollectionManagement: false,
                EnableSubtitleManagement: false,
                EnableLyricManagement: false,
                EnableUserPreferenceAccess: false,
                EnableRemoteControlOfOtherUsers: false,
                EnableSharedDeviceControl: false,
                EnableRemoteAccess: true,
                EnableLiveTvManagement: false,
                EnableLiveTvAccess: false,
                EnableMediaPlayback: true,
                EnableAudioPlaybackTranscoding: true,
                EnableVideoPlaybackTranscoding: false,
                EnablePlaybackRemuxing: true,
                ForceRemoteSourceTranscoding: false,
                EnableContentDeletion: false,
                EnableContentDownloading: false,
                EnableSyncTranscoding: false,
                EnableMediaConversion: false,
                EnableAllDevices: true,
                EnableAllChannels: false,
                EnableAllFolders: true,
                EnablePublicSharing: false,
                InvalidLoginAttemptCount: 0,
                LoginAttemptsBeforeLockout: -1,
                MaxActiveSessions: 0,
                RemoteClientBitrateLimit: 0,
                AuthenticationProviderId: "Kodiac",
                PasswordResetProviderId: "Kodiac",
                SyncPlayAccess: "None",
            },
        };
    }
}
