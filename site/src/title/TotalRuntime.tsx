import { FormattedMessage } from "react-intl";

interface TotalRuntimeProps {
    /** One per file, so that files with several episodes count once */
    episodes: { fileRuntimeMinutes?: number | null }[];
}

/** Shows nothing if no length is known. */
export const TotalRuntime = ({ episodes }: TotalRuntimeProps) => {
    const minutes = episodes.reduce((sum, { fileRuntimeMinutes }) => sum + (fileRuntimeMinutes ?? 0), 0);
    return (
        minutes > 0 && (
            <span>
                <FormattedMessage
                    id="title.totalRuntime"
                    defaultMessage="{hours, plural, =0 {} other {# hr }}{minutes} min"
                    values={{ hours: Math.floor(minutes / 60), minutes: minutes % 60 }}
                />
            </span>
        )
    );
};
