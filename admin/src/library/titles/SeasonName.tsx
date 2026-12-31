import { FormattedMessage } from "react-intl";

export function SeasonName({ number }: { number: number }) {
    return number === 0 ? (
        <FormattedMessage id="library.season.specials" defaultMessage="Specials" />
    ) : (
        <FormattedMessage id="library.season.name" defaultMessage="Season {number}" values={{ number }} />
    );
}
