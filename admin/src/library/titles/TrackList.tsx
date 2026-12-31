import { Chip, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { MonospaceText } from "@src/common/MonospaceText";
import { FormattedMessage } from "react-intl";

import { getLanguageName, normalizeLanguages } from "../streamLanguages";

interface Track {
    index: number;
    language: string | null;
    title: string | null;
    isDefault: boolean;
    isForced?: boolean;
    formats: string[];
}

export function TrackList({ tracks }: { tracks: Track[] }) {
    return (
        <List>
            {tracks.map((track) => (
                <TrackRow key={track.index} track={track} />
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

function TrackRow({ track: { language, title, isDefault, isForced, formats } }: { track: Track }) {
    const { language: displayLanguage } = useAdminLanguage();
    const [code] = normalizeLanguages(language ? [language] : []);

    return (
        <Row>
            <Name>
                <Typography variant="body2">
                    {code ? (
                        getLanguageName(code, displayLanguage)
                    ) : (
                        <FormattedMessage id="library.trackList.unknownLanguage" defaultMessage="Unknown language" />
                    )}
                </Typography>
                {title && (
                    <Typography variant="body2" color="textSecondary" sx={{ fontWeight: 400 }}>
                        {title}
                    </Typography>
                )}
            </Name>
            {isForced && <Chip size="small" label={<FormattedMessage id="library.trackList.forced" defaultMessage="Forced" />} />}
            {isDefault && <Chip size="small" color="primary" label={<FormattedMessage id="library.trackList.default" defaultMessage="Default" />} />}
            {formats.map((format, index) => (
                <Format key={index}>{format}</Format>
            ))}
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
