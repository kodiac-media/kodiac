import { PrettyBytes } from "@dextinity/admin";
import { Chip, Paper, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { EpisodeTiles } from "./EpisodeTiles";
import type { GQLEpisodeTileFragment } from "./EpisodeTiles.generated";
import { getSeasonName } from "./getSeasonName";
import { MediaTile, MediaTiles } from "./MediaTile";
import { EpisodeCountWithUnit, MissingEpisodesChip } from "./MissingEpisodes";
import { NoFiles } from "./NoFiles";
import { SeasonActionsMenu } from "./SeasonActionsMenu";
import { SeasonPosterDialog } from "./SeasonPosterDialog";
import { getSeasonSize } from "./seasonSummary";

interface Season {
    id: string;
    number: number;
    posterUrl: string | null;
    episodeCount: number;
    missingEpisodeCount: number;
    year: number | null;
    episodes: GQLEpisodeTileFragment[];
}

interface SeasonListProps {
    titleName: string;
    seasons: Season[];
}

/** Shows the episodes instead if there is only one season. The surrounding `StackSwitch` needs the pages `season` and `episode`. */
export function SeasonList({ titleName, seasons }: SeasonListProps) {
    const intl = useIntl();
    const [changedSeason, setChangedSeason] = useState<{ id: string; name: string }>();

    if (seasons.length === 0) {
        return <NoFiles />;
    }

    const changePoster = ({ id, number }: { id: string; number: number }) =>
        setChangedSeason({ id, name: `${titleName}, ${getSeasonName(intl, number)}` });
    const [season] = seasons;

    return (
        <Paper variant="outlined">
            {seasons.length === 1 ? (
                <>
                    <Header>
                        <HeaderTexts>
                            <Typography variant="h5">{getSeasonName(intl, season.number)}</Typography>
                            <Typography variant="body2" color="textSecondary" sx={{ fontWeight: 400 }}>
                                <SeasonDetails season={season} />
                                {" · "}
                                <PrettyBytes value={getSeasonSize(season.episodes)} />
                            </Typography>
                        </HeaderTexts>
                        <SeasonActionsMenu onChangePoster={() => changePoster(season)} />
                    </Header>
                    <EpisodeTiles seasonNumber={season.number} episodes={season.episodes} />
                </>
            ) : (
                <MediaTiles format="poster">
                    {seasons.map((season) => (
                        <MediaTile
                            key={season.id}
                            format="poster"
                            name={getSeasonName(intl, season.number)}
                            pageName="season"
                            id={season.id}
                            imageUrl={season.posterUrl}
                            isImagePale={season.episodeCount === 0}
                            warning={<SeasonWarning season={season} />}
                            details={<SeasonTileDetails season={season} />}
                            menu={<SeasonActionsMenu onChangePoster={() => changePoster(season)} />}
                        />
                    ))}
                </MediaTiles>
            )}
            {changedSeason && <SeasonPosterDialog season={changedSeason} onClose={() => setChangedSeason(undefined)} />}
        </Paper>
    );
}

function SeasonWarning({ season: { episodeCount, missingEpisodeCount } }: { season: Season }) {
    if (episodeCount === 0) {
        return <Chip color="warning" size="small" label={<FormattedMessage id="library.seasonList.missing" defaultMessage="Missing" />} />;
    }
    return missingEpisodeCount > 0 && <MissingEpisodesChip count={missingEpisodeCount} />;
}

function SeasonTileDetails({ season }: { season: Season }) {
    const { episodeCount, missingEpisodeCount } = season;
    if (episodeCount === 0) {
        return <SeasonDetails season={{ ...season, episodeCount: missingEpisodeCount, missingEpisodeCount: 0 }} />;
    }
    // The year does not fit next to both numbers
    return <SeasonDetails season={missingEpisodeCount > 0 ? { ...season, year: null } : season} />;
}

function SeasonDetails({ season: { episodeCount, missingEpisodeCount, year } }: { season: Season }) {
    return (
        <>
            <EpisodeCountWithUnit episodeCount={episodeCount} missingEpisodeCount={missingEpisodeCount} />
            {year && ` · ${year}`}
        </>
    );
}

const Header = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: theme.spacing(4, 4, 0),
}));

const HeaderTexts = styled("div")(({ theme }) => ({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: theme.spacing(3),
}));
