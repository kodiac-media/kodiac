import { gql } from "@apollo/client";
import { AutocompleteField } from "@dextinity/admin";
import { createEditPageNode } from "@dextinity/cms-admin";
import { ListItemIcon, ListItemText, MenuItem } from "@mui/material";
import type { GQLPageTreeNodeIcon } from "@src/graphql.generated";
import { FormattedMessage, useIntl } from "react-intl";

import { pageTreeNodeIcons } from "./pageTreeNodeIcons";

// `AutocompleteField` only supports objects
interface IconOption {
    value: GQLPageTreeNodeIcon;
}

const iconOptions = (Object.keys(pageTreeNodeIcons) as GQLPageTreeNodeIcon[]).map((value) => ({ value }));

function IconField() {
    const intl = useIntl();

    return (
        <AutocompleteField
            fullWidth
            variant="horizontal"
            name="icon"
            label={<FormattedMessage id="pageTreeNode.icon" defaultMessage="Icon" />}
            helperText={<FormattedMessage id="pageTreeNode.icon.info" defaultMessage="The menu of the site shows it next to the name of the page." />}
            options={iconOptions}
            // The form contains the value itself, like the API
            format={(value: GQLPageTreeNodeIcon | null | undefined) => (value ? { value } : null)}
            parse={(option: IconOption | null) => option?.value ?? null}
            getOptionLabel={({ value }: IconOption) => intl.formatMessage(pageTreeNodeIcons[value].label)}
            isOptionEqualToValue={(option: IconOption, { value }: IconOption) => option.value === value}
            renderOption={({ key, ...props }, { value }: IconOption) => {
                const { icon: Icon, label } = pageTreeNodeIcons[value];
                return (
                    <MenuItem key={value} {...props}>
                        <ListItemIcon>
                            <Icon size={20} />
                        </ListItemIcon>
                        <ListItemText primary={intl.formatMessage(label)} />
                    </MenuItem>
                );
            }}
        />
    );
}

export const EditPageNode = createEditPageNode({
    additionalFormFields: <IconField />,
    nodeFragment: {
        name: "PageTreeNodeIcon",
        fragment: gql`
            fragment PageTreeNodeIcon on PageTreeNode {
                icon
            }
        `,
    },
    // Despite its type, the parameter contains the form values in `values`
    valuesToInput: ({ values }) => ({ icon: (values as { icon?: GQLPageTreeNodeIcon | null }).icon ?? null }),
});
