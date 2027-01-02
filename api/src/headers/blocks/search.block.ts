import { BlockData, BlockInput, blockInputToData, createBlock } from "@dextinity/cms-api";

/** Only marks the place of the button that opens the search. */
class SearchBlockData extends BlockData {}

class SearchBlockInput extends BlockInput {
    transformToBlockData(): SearchBlockData {
        return blockInputToData(SearchBlockData, this);
    }
}

export const SearchBlock = createBlock(SearchBlockData, SearchBlockInput, "Search");
