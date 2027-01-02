import { SelectField } from "@dextinity/admin";
import { BlocksFinalForm } from "@dextinity/cms-admin";
import type { SpaceBlockData } from "@src/blocks.generated";
import { BlockSection } from "@src/common/blocks/BlockSection";
import { spacingOptions } from "@src/common/blocks/SpaceBlock";
import { FormattedMessage } from "react-intl";

// Selects cannot have an empty value
const NO_SPACE = "none";

interface LayoutSectionProps {
    spaceBelow?: SpaceBlockData["spacing"];
    onChange: (spaceBelow?: SpaceBlockData["spacing"]) => void;
}

/** Space below a block with titles */
export function LayoutSection({ spaceBelow, onChange }: LayoutSectionProps) {
    return (
        <BlockSection title={<FormattedMessage id="layoutSection.title" defaultMessage="Layout" />}>
            <BlocksFinalForm<{ spaceBelow: string }>
                initialValues={{ spaceBelow: spaceBelow ?? NO_SPACE }}
                onSubmit={(values) => onChange(values.spaceBelow === NO_SPACE ? undefined : (values.spaceBelow as SpaceBlockData["spacing"]))}
            >
                <SelectField
                    name="spaceBelow"
                    required
                    fullWidth
                    variant="horizontal"
                    label={<FormattedMessage id="layoutSection.spaceBelow" defaultMessage="Space below" />}
                    options={[
                        { value: NO_SPACE, label: <FormattedMessage id="layoutSection.spaceBelow.none" defaultMessage="None" /> },
                        ...spacingOptions,
                    ]}
                />
            </BlocksFinalForm>
        </BlockSection>
    );
}
