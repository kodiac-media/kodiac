import { SwitchField } from "@dextinity/admin";
import { BlocksFinalForm } from "@dextinity/cms-admin";
import type { PosterCardBlockData } from "@src/blocks.generated";
import { BlockSection } from "@src/common/blocks/BlockSection";
import { FormattedMessage } from "react-intl";

/** For viewers who look for something to watch. The rating helps them to decide. The same as `discoveryCard` in the site. */
export const discoveryCard: PosterCardBlockData = {
    showRating: true,
    showGenres: true,
    showBookmark: true,
    showProgress: true,
    showName: true,
    showYear: false,
};

/** For lists of all titles, where viewers look for a certain one. The year tells titles with the same name apart. */
export const catalogCard: PosterCardBlockData = { ...discoveryCard, showRating: false, showYear: true };

interface PosterCardSectionProps {
    state: PosterCardBlockData;
    onChange: (card: PosterCardBlockData) => void;
}

/** What the cards of a block with titles show */
export function PosterCardSection({ state, onChange }: PosterCardSectionProps) {
    return (
        <BlockSection title={<FormattedMessage id="posterCardSection.title" defaultMessage="Cards" />}>
            <BlocksFinalForm<PosterCardBlockData> initialValues={state} onSubmit={onChange}>
                <SwitchField
                    name="showRating"
                    fullWidth
                    variant="horizontal"
                    fieldLabel={<FormattedMessage id="posterCardSection.rating" defaultMessage="Rating" />}
                    label={<FormattedMessage id="posterCardSection.showRating" defaultMessage="Show rating" />}
                />
                <SwitchField
                    name="showGenres"
                    fullWidth
                    variant="horizontal"
                    fieldLabel={<FormattedMessage id="posterCardSection.genres" defaultMessage="Genres" />}
                    label={<FormattedMessage id="posterCardSection.showGenres" defaultMessage="Show genres on hover" />}
                />
                <SwitchField
                    name="showBookmark"
                    fullWidth
                    variant="horizontal"
                    fieldLabel={<FormattedMessage id="posterCardSection.bookmark" defaultMessage="Bookmark" />}
                    label={<FormattedMessage id="posterCardSection.showBookmark" defaultMessage="Show bookmark" />}
                />
                <SwitchField
                    name="showProgress"
                    fullWidth
                    variant="horizontal"
                    fieldLabel={<FormattedMessage id="posterCardSection.progress" defaultMessage="Progress" />}
                    label={<FormattedMessage id="posterCardSection.showProgress" defaultMessage="Show progress and watched titles" />}
                />
                <SwitchField
                    name="showName"
                    fullWidth
                    variant="horizontal"
                    fieldLabel={<FormattedMessage id="posterCardSection.name" defaultMessage="Name" />}
                    label={<FormattedMessage id="posterCardSection.showName" defaultMessage="Show name" />}
                />
                <SwitchField
                    name="showYear"
                    fullWidth
                    variant="horizontal"
                    fieldLabel={<FormattedMessage id="posterCardSection.year" defaultMessage="Year" />}
                    label={<FormattedMessage id="posterCardSection.showYear" defaultMessage="Show year" />}
                />
            </BlocksFinalForm>
        </BlockSection>
    );
}
