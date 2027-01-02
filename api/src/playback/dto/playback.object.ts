import { Field, Float, ID, Int, ObjectType, registerEnumType } from "@nestjs/graphql";
import { Episode } from "@src/library/entities/episode.entity";
import { MediaFile } from "@src/library/entities/media-file.entity";
import { Title } from "@src/library/entities/title.entity";

import { PlaybackMethod, PlaybackProblem } from "../decide-playback";
import { PlaybackState } from "../entities/playback-state.entity";

registerEnumType(PlaybackMethod, {
    name: "PlaybackMethod",
    valuesMap: {
        directPlay: { description: "The URL leads to the unchanged file" },
        remux: { description: "The URL leads to an HLS playlist. Video and audio are copied." },
        convertAudio: { description: "The URL leads to an HLS playlist. The video is copied and the audio converted." },
        convertVideo: { description: "The URL leads to an HLS playlist. The video is converted to H.264, and the audio only if necessary." },
    },
});
registerEnumType(PlaybackProblem, {
    name: "PlaybackProblem",
    valuesMap: {
        videoProfile: { description: "The device plays the codec, but not with this profile or bit depth" },
        dolbyVision: { description: "The video has no picture for devices without Dolby Vision" },
        container: { description: "The device plays the video, but neither in this container nor with HLS" },
    },
});

@ObjectType()
export class PlaybackSubtitle {
    @Field(() => Int, { description: "Index of the stream in the file" })
    index: number;

    @Field(() => String, { nullable: true, description: "Code from ISO 639" })
    language?: string;

    @Field(() => String, { nullable: true })
    title?: string;

    @Field()
    isForced: boolean;

    @Field({
        description:
            "Returns WebVTT for one part of the video. Clients add the parameters `from` and `to` in milliseconds, which are at most 10 minutes apart.",
    })
    url: string;
}

@ObjectType()
export class PlaybackSource {
    @Field(() => PlaybackMethod)
    method: PlaybackMethod;

    @Field({ description: "Address at the media service. HLS starts faster with the position in seconds in the parameter `start`." })
    url: string;

    @Field({ description: "Clients send a POST request to this address when they stop. Without it, resources are freed later." })
    stopUrl: string;

    @Field(() => String, {
        nullable: true,
        description: "Returns technical details of the conversion as JSON. Missing for unchanged files.",
    })
    statisticsUrl?: string;

    @Field({ description: "For `renewPlayback`" })
    token: string;

    @Field(() => Int, { description: "Clients renew the playback in this interval, also while it is paused" })
    renewIntervalSeconds: number;

    @Field(() => Int, { nullable: true, description: "Index of the selected audio stream in the file" })
    audioStreamIndex?: number;

    @Field()
    isAudioConverted: boolean;

    @Field(() => Int, { nullable: true, description: "Quality that the viewer has chosen. Missing for the original." })
    maxHeight?: number;

    @Field(() => [Int], { description: "Lower qualities that the viewer can choose, from the best to the worst" })
    selectableHeights: number[];

    @Field(() => [PlaybackSubtitle], { description: "Only subtitles that clients can show" })
    subtitles: PlaybackSubtitle[];

    @Field(() => Int, { nullable: true, description: "Index of the subtitles that are shown if users choose no other ones" })
    defaultSubtitleIndex?: number;
}

@ObjectType()
export class Playback {
    @Field(() => MediaFile, { nullable: true })
    file?: MediaFile;

    @Field(() => Float, {
        nullable: true,
        description: "Position at which the viewer continues this edition. 0 for the beginning, missing without a file.",
    })
    resumePositionMs?: number;

    @Field(() => PlaybackSource, { nullable: true })
    source?: PlaybackSource;

    @Field(() => PlaybackProblem, { nullable: true, description: "Reason why there is no source" })
    problem?: PlaybackProblem;
}

@ObjectType()
export class ItemToWatch {
    @Field(() => Title)
    title: Title;

    @Field(() => Episode, { nullable: true, description: "Missing for movies" })
    episode?: Episode;

    @Field(() => PlaybackState, { nullable: true, description: "Missing if the viewer has not started the movie or episode" })
    state?: PlaybackState;

    @Field({ description: "Whether the viewer has started the movie or series without finishing it" })
    canContinue: boolean;
}

@ObjectType()
export class PlayableItem {
    @Field(() => ID)
    id: string;

    @Field(() => Title)
    title: Title;

    @Field(() => Episode, { nullable: true, description: "Missing for movies" })
    episode?: Episode;

    @Field(() => Episode, { nullable: true })
    nextEpisode?: Episode;
}
