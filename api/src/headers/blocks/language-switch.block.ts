import { BlockData, BlockInput, blockInputToData, createBlock } from "@dextinity/cms-api";

/** Only marks the place of the language switch. The languages come from the site config. */
class LanguageSwitchBlockData extends BlockData {}

class LanguageSwitchBlockInput extends BlockInput {
    transformToBlockData(): LanguageSwitchBlockData {
        return blockInputToData(LanguageSwitchBlockData, this);
    }
}

export const LanguageSwitchBlock = createBlock(LanguageSwitchBlockData, LanguageSwitchBlockInput, "LanguageSwitch");
