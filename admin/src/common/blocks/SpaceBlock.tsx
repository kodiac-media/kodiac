import { createSpaceBlock } from "@dextinity/cms-admin";
import type { SpaceBlockData } from "@src/blocks.generated";
import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

export const spacingOptions: { value: SpaceBlockData["spacing"]; label: ReactNode }[] = [
    { value: "d100", label: <FormattedMessage id="spaceBlock.d100" defaultMessage="Dynamic 100 (20–48 px)" /> },
    { value: "d200", label: <FormattedMessage id="spaceBlock.d200" defaultMessage="Dynamic 200 (28–72 px)" /> },
    { value: "d300", label: <FormattedMessage id="spaceBlock.d300" defaultMessage="Dynamic 300 (44–100 px)" /> },
    { value: "d400", label: <FormattedMessage id="spaceBlock.d400" defaultMessage="Dynamic 400 (72–172 px)" /> },
    { value: "s100", label: <FormattedMessage id="spaceBlock.s100" defaultMessage="Static 100 (4 px)" /> },
    { value: "s200", label: <FormattedMessage id="spaceBlock.s200" defaultMessage="Static 200 (8 px)" /> },
    { value: "s300", label: <FormattedMessage id="spaceBlock.s300" defaultMessage="Static 300 (12 px)" /> },
    { value: "s400", label: <FormattedMessage id="spaceBlock.s400" defaultMessage="Static 400 (16 px)" /> },
    { value: "s500", label: <FormattedMessage id="spaceBlock.s500" defaultMessage="Static 500 (24 px)" /> },
    { value: "s600", label: <FormattedMessage id="spaceBlock.s600" defaultMessage="Static 600 (32 px)" /> },
];

export const SpaceBlock = createSpaceBlock<SpaceBlockData["spacing"]>({ defaultValue: spacingOptions[0].value, options: spacingOptions });
