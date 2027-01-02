import type { PosterCardBlockData } from "@src/blocks.generated";

/** For viewers who look for something to watch. The rating helps them to decide. The same as `discoveryCard` in the admin. */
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
