import { BlockData, BlockInput, blockInputToData, createBlock } from "@dextinity/cms-api";

/** Only marks the place of the menu. Its entries come from the page tree. */
class MenuBlockData extends BlockData {}

class MenuBlockInput extends BlockInput {
    transformToBlockData(): MenuBlockData {
        return blockInputToData(MenuBlockData, this);
    }
}

export const MenuBlock = createBlock(MenuBlockData, MenuBlockInput, "Menu");
