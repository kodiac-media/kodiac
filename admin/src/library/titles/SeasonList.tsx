import { PrettyBytes } from "@dextinity/admin";
import { Paper, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useEffect, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { EpisodeTiles } from "./EpisodeTiles";
import type { GQLEpisodeTileFragment } from "./EpisodeTiles.generated";
import { getSeasonName } from "./getSeasonName";
import { MediaTile } from "./MediaTile";
import { NoFiles } from "./NoFiles";
import { SeasonActionsMenu } from "./SeasonActionsMenu";
import { SeasonPosterDialog } from "./SeasonPosterDialog";
import { getSeasonSize, getSeasonYear } from "./seasonSummary";

interface SeasonListProps {
    titleName: string;
    seasons: { id: string; number: number; posterUrl: string | null; episodes: GQLEpisodeTileFragment[] }[];
    /** The first season is shown if there is none with this ID. */
    selectedId: string | null;
    onSelect: (id: string) => void;
}

/** Posters of the seasons with the episodes of the selected one below. The surrounding `StackSwitch` needs a page `episode`. */
export function SeasonList({ titleName, seasons, selectedId, onSelect }: SeasonListProps) {
    const intl = useIntl();
    const rowRef = useRef<HTMLUListElement>(null);
    const [changedSeason, setChangedSeason] = useState<{ id: string; name: string }>();

    // The selected season can be outside the visible part when the user returns from an episode
    useEffect(() => {
        const row = rowRef.current;
        const poster = row?.querySelector("[aria-pressed=true]");
        if (row && poster) {
            row.scrollLeft += poster.getBoundingClientRect().right - row.getBoundingClientRect().right + row.clientWidth / 2;
        }
    }, []);

    if (seasons.length === 0) {
        return <NoFiles />;
    }

    const season = seasons.find(({ id }) => id === selectedId) ?? seasons[0];
    const hasSeveralSeasons = seasons.length > 1;
    const renderMenu = ({ id, number }: { id: string; number: number }) => (
        <SeasonActionsMenu onChangePoster={() => setChangedSeason({ id, name: `${titleName}, ${getSeasonName(intl, number)}` })} />
    );
    const year = getSeasonYear(season.episodes);

    return (
        <Paper variant="outlined">
            {hasSeveralSeasons && (
                <SeasonRow ref={rowRef} aria-label={intl.formatMessage({ id: "library.seasonList.seasons", defaultMessage: "Seasons" })}>
                    {seasons.map((item) => (
                        <MediaTile
                            key={item.id}
                            format="poster"
                            name={getSeasonName(intl, item.number)}
                            isSelected={item.id === season.id}
                            onSelect={() => onSelect(item.id)}
                            imageUrl={item.posterUrl}
                            details={<EpisodeCount count={item.episodes.length} />}
                            menu={renderMenu(item)}
                        />
                    ))}
                </SeasonRow>
            )}
            <Header>
                <HeaderTexts>
                    <Typography variant="h5">{getSeasonName(intl, season.number)}</Typography>
                    <Typography variant="body2" color="textSecondary" sx={{ fontWeight: 400 }}>
                        <EpisodeCount count={season.episodes.length} />
                        {year && ` · ${year}`}
                        {" · "}
                        <PrettyBytes value={getSeasonSize(season.episodes)} />
                    </Typography>
                </HeaderTexts>
                {!hasSeveralSeasons && renderMenu(season)}
            </Header>
            <EpisodeTiles seasonNumber={season.number} episodes={season.episodes} />
            {changedSeason && <SeasonPosterDialog season={changedSeason} onClose={() => setChangedSeason(undefined)} />}
        </Paper>
    );
}

function EpisodeCount({ count }: { count: number }) {
    return (
        <FormattedMessage
            id="library.seasonList.episodeCount"
            defaultMessage="{count, plural, one {# episode} other {# episodes}}"
            values={{ count }}
        />
    );
}

// One scrollable row, so that the episodes stay in sight with many seasons
const SeasonRow = styled("ul")(({ theme }) => ({
    display: "flex",
    gap: theme.spacing(4),
    margin: 0,
    padding: theme.spacing(4),
    overflowX: "auto",
    backgroundColor: theme.palette.grey[50],
    borderBottom: `1px solid ${theme.palette.divider}`,
    listStyle: "none",
    "& > li": { flex: "0 0 130px" },
    "& [aria-pressed=false] img": { opacity: 0.7, transition: "opacity 150ms" },
    "& [aria-pressed=false]:hover img, & [aria-pressed=false]:focus-visible img": { opacity: 1 },
}));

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
