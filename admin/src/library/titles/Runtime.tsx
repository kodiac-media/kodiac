import { FormattedMessage } from "react-intl";

export function Runtime({ minutes }: { minutes: number }) {
    return minutes < 60 ? (
        <FormattedMessage id="library.title.runtimeMinutes" defaultMessage="{minutes} min" values={{ minutes }} />
    ) : (
        <FormattedMessage
            id="library.title.runtimeHours"
            defaultMessage="{hours} hr {minutes} min"
            values={{ hours: Math.floor(minutes / 60), minutes: minutes % 60 }}
        />
    );
}
