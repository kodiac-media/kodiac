import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { PlaybackState } from "@src/playback/entities/playback-state.entity";

import { MediaFile } from "./entities/media-file.entity";

@Injectable()
export class MediaFileEditionService {
    constructor(private readonly entityManager: EntityManager) {}

    /** `null` stands for the edition from the path. */
    async setEdition(fileId: string, edition: string | null): Promise<MediaFile> {
        const file = await this.entityManager.findOneOrFail(MediaFile, fileId);
        const previous = file.edition ?? "";
        file.manualEdition = edition?.trim() ?? null;
        await this.entityManager.flush();
        await this.movePlaybackStates(file, previous);
        return file;
    }

    /** Viewers keep their progress if the edition only has another name now. */
    private async movePlaybackStates(file: MediaFile, previous: string): Promise<void> {
        const edition = file.edition ?? "";
        if (!file.title || edition === previous) {
            return;
        }
        const files = await this.entityManager.find(MediaFile, { title: file.title });
        if (files.some((other) => (other.edition ?? "") === previous)) {
            return;
        }
        const existing = await this.entityManager.find(PlaybackState, { title: file.title, edition }, { fields: ["viewerId"] });
        await this.entityManager.nativeUpdate(
            PlaybackState,
            { title: file.title, edition: previous, viewerId: { $nin: existing.map(({ viewerId }) => viewerId) } },
            { edition },
        );
    }
}
