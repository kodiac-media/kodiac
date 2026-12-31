import { gql } from "@apollo/client";
import { Button } from "@dextinity/admin";
import { Image } from "@dextinity/admin-icons";
import { styled } from "@mui/material/styles";
import { FormattedMessage } from "react-intl";

import { Fact } from "../Facts";
import { useGenreNames } from "../useGenreNames";
import { MediaHead } from "./MediaHead";
import { Runtime } from "./Runtime";
import type { GQLTitleHeadFragment } from "./TitleHead.generated";

export const titleBackdropFragment = gql`
    fragment TitleBackdrop on Title {
        backdropUrl(width: 1200)
        backdropUrl2048: backdropUrl(width: 2048)
        backdropUrl2560: backdropUrl(width: 2560)
        backdropUrl3840: backdropUrl(width: 3840)
    }
`;

export const titleHeadFragment = gql`
    fragment TitleHead on Title {
        type
        originalName
        overview(language: $language)
        runtimeMinutes
        posterUrl(width: 320)
        ...TitleBackdrop
        genres
        episodeCount
        files {
            id
        }
    }
    ${titleBackdropFragment}
`;

interface TitleHeadProps {
    title: GQLTitleHeadFragment;
    onChangeImages: () => void;
}

export function TitleHead({ title, onChangeImages }: TitleHeadProps) {
    const { type, originalName, overview, runtimeMinutes, posterUrl, backdropUrl, genres, episodeCount, files } = title;
    const isMovie = type === "movie";
    const genreNames = useGenreNames(genres);

    return (
        <MediaHead
            bannerUrls={{ 1200: backdropUrl, 2048: title.backdropUrl2048, 2560: title.backdropUrl2560, 3840: title.backdropUrl3840 }}
            bannerAction={
                <ChangeImagesButton variant="textLight" startIcon={<Image />} onClick={onChangeImages}>
                    <FormattedMessage id="library.titleActions.changeImages" defaultMessage="Change images" />
                </ChangeImagesButton>
            }
            posterUrl={posterUrl}
            facts={
                <>
                    {runtimeMinutes && (
                        <Fact label={<FormattedMessage id="library.title.runtime" defaultMessage="Running time" />}>
                            {isMovie ? (
                                <Runtime minutes={runtimeMinutes} />
                            ) : (
                                <FormattedMessage
                                    id="library.title.runtimePerEpisode"
                                    defaultMessage="{minutes} min per episode"
                                    values={{ minutes: runtimeMinutes }}
                                />
                            )}
                        </Fact>
                    )}
                    {genreNames.length > 0 && (
                        <Fact label={<FormattedMessage id="library.title.genres" defaultMessage="Genres" />}>{genreNames.join(", ")}</Fact>
                    )}
                    {originalName && (
                        <Fact label={<FormattedMessage id="library.title.originalName" defaultMessage="Original title" />}>{originalName}</Fact>
                    )}
                    {isMovie ? (
                        <Fact label={<FormattedMessage id="library.title.files" defaultMessage="Files" />}>{files.length}</Fact>
                    ) : (
                        <Fact label={<FormattedMessage id="library.title.episodes" defaultMessage="Episodes" />}>{episodeCount}</Fact>
                    )}
                </>
            }
            overview={overview}
        />
    );
}

const ChangeImagesButton = styled(Button)({
    // Readable on every image
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    "&:hover": { backgroundColor: "rgba(0, 0, 0, 0.8)" },
});
