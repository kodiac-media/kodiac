import { PrettyBytes } from "@dextinity/admin";
import { Paper, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { EpisodeTiles } from "./EpisodeTiles";
import type { GQLEpisodeTileFragment } from "./EpisodeTiles.generated";
import { getSeasonName } from "./getSeasonName";
import { MediaTile, MediaTiles } from "./MediaTile";
import { NoFiles } from "./NoFiles";
import { SeasonActionsMenu } from "./SeasonActionsMenu";
import { SeasonPosterDialog } from "./SeasonPosterDialog";
import { getSeasonSize, getSeasonYear } from "./seasonSummary";

interface SeasonListProps {
    titleName: string;
    seasons: { id: string; number: number; posterUrl: string | null; episodes: GQLEpisodeTileFragment[] }[];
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
                                <SeasonDetails episodes={season.episodes} />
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
                    {seasons.map(({ id, number, posterUrl, episodes }) => (
                        <MediaTile
                            key={id}
                            format="poster"
                            name={getSeasonName(intl, number)}
                            pageName="season"
                            id={id}
                            imageUrl={posterUrl}
                            details={<SeasonDetails episodes={episodes} />}
                            menu={<SeasonActionsMenu onChangePoster={() => changePoster({ id, number })} />}
                        />
                    ))}
                </MediaTiles>
            )}
            {changedSeason && <SeasonPosterDialog season={changedSeason} onClose={() => setChangedSeason(undefined)} />}
        </Paper>
    );
}

function SeasonDetails({ episodes }: { episodes: GQLEpisodeTileFragment[] }) {
    const year = getSeasonYear(episodes);

    return (
        <>
            <FormattedMessage
                id="library.seasonList.episodeCount"
                defaultMessage="{count, plural, one {# episode} other {# episodes}}"
                values={{ count: episodes.length }}
            />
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
