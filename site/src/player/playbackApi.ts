import { gql } from "@dextinity/site-nextjs";
import type { GQLPlaybackDeviceInput } from "@src/graphql.generated";
import { createGraphQLFetch } from "@src/util/graphQLClient";

import type {
    GQLRenewPlaybackMutation,
    GQLRenewPlaybackMutationVariables,
    GQLStartPlaybackMutation,
    GQLStartPlaybackMutationVariables,
} from "./playbackApi.generated";

export type Playback = GQLStartPlaybackMutation["startPlayback"];
export type PlaybackFile = NonNullable<Playback["file"]>;
export type PlaybackSource = NonNullable<Playback["source"]>;
export type Subtitle = PlaybackSource["subtitles"][number];

const graphQLFetch = createGraphQLFetch();

interface StartOptions {
    itemId: string;
    edition?: string;
    device: GQLPlaybackDeviceInput;
    fileId?: string;
    audioStreamIndex?: number;
    maxHeight?: number;
    signal: AbortSignal;
}

export async function startPlayback({ signal, ...input }: StartOptions): Promise<Playback> {
    const data = await graphQLFetch<GQLStartPlaybackMutation, GQLStartPlaybackMutationVariables>(
        gql`
            mutation StartPlayback($input: StartPlaybackInput!) {
                startPlayback(input: $input) {
                    problem
                    resumePositionMs
                    source {
                        method
                        url
                        stopUrl
                        token
                        renewIntervalSeconds
                        audioStreamIndex
                        maxHeight
                        selectableHeights
                        defaultSubtitleIndex
                        subtitles {
                            index
                            language
                            title
                            isForced
                            url
                        }
                    }
                    file {
                        id
                        edition
                        durationMs
                        videoStreams {
                            codec
                            bitDepth
                            width
                            height
                        }
                        audioStreams {
                            index
                            codec
                            channels
                            language
                            title
                            isHidden
                        }
                    }
                }
            }
        `,
        { input },
        { signal },
    );
    return data.startPlayback;
}

/** Returns the address that extends the playback, or `null` if it has to start again. */
export async function renewPlayback(token: string): Promise<string | null> {
    const data = await graphQLFetch<GQLRenewPlaybackMutation, GQLRenewPlaybackMutationVariables>(
        gql`
            mutation RenewPlayback($input: RenewPlaybackInput!) {
                renewPlayback(input: $input)
            }
        `,
        { input: { token } },
    );
    return data.renewPlayback;
}
