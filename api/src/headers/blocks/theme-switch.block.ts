import { BlockData, BlockInput, blockInputToData, createBlock } from "@dextinity/cms-api";

/** Only marks the place of the theme switch. The browser of the viewer stores the choice. */
class ThemeSwitchBlockData extends BlockData {}

class ThemeSwitchBlockInput extends BlockInput {
    transformToBlockData(): ThemeSwitchBlockData {
        return blockInputToData(ThemeSwitchBlockData, this);
    }
}

export const ThemeSwitchBlock = createBlock(ThemeSwitchBlockData, ThemeSwitchBlockInput, "ThemeSwitch");
