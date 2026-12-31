import { Check, Invisible, Remove, Visible } from "@dextinity/admin-icons";
import { Chip, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { ActionsMenu, contextMenuArea } from "@src/common/ActionsMenu";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { MonospaceText } from "@src/common/MonospaceText";
import { FormattedMessage } from "react-intl";

import { getLanguageName, normalizeLanguages } from "../streamLanguages";
import { useTrackActions } from "./useTrackActions";

interface Track {
    index: number;
    language: string | null;
    title: string | null;
    isDefault: boolean;
    isHidden: boolean;
    isForced?: boolean;
    formats: string[];
}

interface TrackListProps {
    fileId: string;
    type: "audio" | "subtitles";
    tracks: Track[];
}

export function TrackList({ fileId, type, tracks }: TrackListProps) {
    const visibleCount = tracks.filter(({ isHidden }) => !isHidden).length;

    return (
        <List>
            {tracks.map((track) => (
                <TrackRow key={track.index} fileId={fileId} type={type} track={track} isLastVisible={!track.isHidden && visibleCount === 1} />
            ))}
            {tracks.length === 0 && (
                <Row>
                    <Typography variant="body2" color="textSecondary">
                        <FormattedMessage id="library.trackList.empty" defaultMessage="None" />
                    </Typography>
                </Row>
            )}
        </List>
    );
}

interface TrackRowProps extends Omit<TrackListProps, "tracks"> {
    track: Track;
    isLastVisible: boolean;
}

function TrackRow({ fileId, type, track: { index, language, title, isDefault, isHidden, isForced, formats }, isLastVisible }: TrackRowProps) {
    const { language: displayLanguage } = useAdminLanguage();
    const [code] = normalizeLanguages(language ? [language] : []);
    const name = code ? (
        getLanguageName(code, displayLanguage)
    ) : (
        <FormattedMessage id="library.trackList.unknownLanguage" defaultMessage="Unknown language" />
    );
    const { makeDefault, removeDefaultSubtitle, hide, show } = useTrackActions({ fileId, index, name });

    return (
        <Row {...contextMenuArea}>
            <Name sx={{ opacity: isHidden ? 0.5 : 1 }}>
                <Typography variant="body2">{name}</Typography>
                {title && (
                    <Typography variant="body2" color="textSecondary" sx={{ fontWeight: 400 }}>
                        {title}
                    </Typography>
                )}
            </Name>
            {isHidden && <Chip size="small" label={<FormattedMessage id="library.trackList.hidden" defaultMessage="Hidden" />} />}
            {isForced && <Chip size="small" label={<FormattedMessage id="library.trackList.forced" defaultMessage="Forced" />} />}
            {isDefault && <Chip size="small" color="primary" label={<FormattedMessage id="library.trackList.default" defaultMessage="Default" />} />}
            {formats.map((format, index) => (
                <Format key={index} sx={{ opacity: isHidden ? 0.5 : 1 }}>
                    {format}
                </Format>
            ))}
            <ActionsMenu
                actions={[
                    isDefault && type === "subtitles"
                        ? {
                              label: <FormattedMessage id="library.trackList.removeDefault" defaultMessage="Remove as default" />,
                              icon: <Remove />,
                              onClick: removeDefaultSubtitle,
                          }
                        : {
                              label: <FormattedMessage id="library.trackList.makeDefault" defaultMessage="Set as default" />,
                              icon: <Check />,
                              onClick: makeDefault,
                              disabled: isDefault,
                          },
                    isHidden
                        ? {
                              label: <FormattedMessage id="library.trackList.show" defaultMessage="Show in player" />,
                              icon: <Visible />,
                              onClick: show,
                          }
                        : {
                              label: <FormattedMessage id="library.trackList.hide" defaultMessage="Hide in player" />,
                              icon: <Invisible />,
                              onClick: hide,
                              // A video needs at least one audio track
                              disabled: type === "audio" && isLastVisible,
                          },
                ]}
            />
        </Row>
    );
}

const List = styled("ul")({
    margin: 0,
    padding: 0,
    listStyle: "none",
});

const Row = styled("li")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(2),
    minHeight: 48,
    paddingBlock: theme.spacing(1),
    borderTop: `1px solid ${theme.palette.divider}`,
}));

const Name = styled("div")({
    flex: 1,
    minWidth: 0,
    overflowWrap: "anywhere",
});

const Format = styled(MonospaceText)({
    minWidth: 55,
    textAlign: "right",
});
