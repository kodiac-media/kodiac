import { gql, useQuery } from "@apollo/client";
import { Field, Tooltip } from "@dextinity/admin";
import { ArrowLeft, ChevronDown, ChevronRight } from "@dextinity/admin-icons";
import { Autocomplete, Checkbox, FormHelperText, IconButton, InputBase, MenuItem, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import type { GQLMediaFoldersQuery, GQLMediaFoldersQueryVariables } from "./FoldersField.generated";

const mediaFoldersQuery = gql`
    query MediaFolders($parent: String!) {
        mediaFolders(parent: $parent)
    }
`;

const messages = defineMessages({
    open: { id: "library.folders.open", defaultMessage: "Show subfolders" },
    back: { id: "library.folders.back", defaultMessage: "Back to the parent folder" },
});

export function FoldersField() {
    return (
        <Field<string[]>
            required
            fullWidth
            variant="horizontal"
            name="folders"
            label={<FormattedMessage id="library.folders" defaultMessage="Folders" />}
        >
            {({ input }) => <FoldersInput {...input} />}
        </Field>
    );
}

interface FoldersInputProps {
    name: string;
    value?: string[];
    onChange: (value: string[]) => void;
}

function FoldersInput({ name, value, onChange }: FoldersInputProps) {
    const intl = useIntl();
    // The value of an empty field is an empty string
    const selected = value || [];
    const [inputValue, setInputValue] = useState("");
    const parentPrefix = inputValue.slice(0, inputValue.lastIndexOf("/") + 1);
    const { data, loading } = useQuery<GQLMediaFoldersQuery, GQLMediaFoldersQueryVariables>(mediaFoldersQuery, {
        variables: { parent: parentPrefix.slice(0, -1) },
        fetchPolicy: "cache-and-network",
    });
    const openFolder = (folder: string) => setInputValue(folder && `${folder}/`);
    const folders = (data?.mediaFolders ?? []).map((folder) => `${parentPrefix}${folder}`);

    return (
        <>
            <Autocomplete
                multiple
                fullWidth
                disableCloseOnSelect
                popupIcon={<ChevronDown />}
                loading={loading}
                loadingText={<FormattedMessage id="library.folders.loading" defaultMessage="Loading folders …" />}
                noOptionsText={
                    <>
                        {parentPrefix && <ParentFolder prefix={parentPrefix} onOpen={openFolder} />}
                        <FormattedMessage id="library.folders.noOptions" defaultMessage="No folders found" />
                    </>
                }
                groupBy={() => parentPrefix}
                renderGroup={({ key, children }) => (
                    <li key={key}>
                        {parentPrefix && <ParentFolder prefix={parentPrefix} onOpen={openFolder} />}
                        <FolderOptions>{children}</FolderOptions>
                    </li>
                )}
                options={[...new Set([...folders, ...selected])]}
                value={selected}
                onChange={(_, newValue) => onChange(newValue)}
                inputValue={inputValue}
                onInputChange={(_, newValue, reason) => {
                    if (reason === "input") {
                        setInputValue(newValue);
                    } else if (reason === "blur" || reason === "clear") {
                        setInputValue("");
                    } else if (reason === "selectOption") {
                        // Keeps showing the same folders, so that more of them can be selected
                        setInputValue(parentPrefix);
                    }
                }}
                renderOption={({ key, ...props }, folder, { selected }) => (
                    <MenuItem key={key} {...props}>
                        <Checkbox checked={selected} tabIndex={-1} />
                        <FolderName>{folder.startsWith(parentPrefix) ? folder.slice(parentPrefix.length) : folder}</FolderName>
                        <Tooltip title={intl.formatMessage(messages.open)}>
                            <IconButton
                                // The focus stays in the text field, where typing "/" opens a folder
                                tabIndex={-1}
                                aria-label={intl.formatMessage(messages.open)}
                                onClick={(event) => {
                                    // Otherwise the click also selects the folder
                                    event.stopPropagation();
                                    openFolder(folder);
                                }}
                            >
                                <ChevronRight />
                            </IconButton>
                        </Tooltip>
                    </MenuItem>
                )}
                renderInput={({ InputProps, inputProps }) => (
                    <InputBase {...InputProps} inputProps={{ ...inputProps, "aria-label": name }} name={name} fullWidth />
                )}
            />
            {data?.mediaFolders === null && (
                <FormHelperText error>
                    <FormattedMessage
                        id="library.folders.mediaServiceUnavailable"
                        defaultMessage="The folders cannot be loaded, because the media service is not running or outdated."
                    />
                </FormHelperText>
            )}
            {data?.mediaFolders?.length === 0 && parentPrefix === "" && (
                <FormHelperText error>
                    <FormattedMessage
                        id="library.folders.noFolders"
                        defaultMessage="The media folder of the server does not exist or contains no folders."
                    />
                </FormHelperText>
            )}
        </>
    );
}

interface ParentFolderProps {
    /** Ends with a slash */
    prefix: string;
    onOpen: (folder: string) => void;
}

function ParentFolder({ prefix, onOpen }: ParentFolderProps) {
    const intl = useIntl();
    const folder = prefix.slice(0, -1);

    return (
        <ParentFolderRoot>
            <Tooltip title={intl.formatMessage(messages.back)}>
                <IconButton
                    tabIndex={-1}
                    aria-label={intl.formatMessage(messages.back)}
                    // Keeps the focus in the text field, otherwise the menu closes
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onOpen(folder.slice(0, Math.max(folder.lastIndexOf("/"), 0)))}
                >
                    <ArrowLeft />
                </IconButton>
            </Tooltip>
            <Typography variant="subtitle2" noWrap>
                {folder}
            </Typography>
        </ParentFolderRoot>
    );
}

const ParentFolderRoot = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(2),
    padding: theme.spacing(1, 2),
    color: theme.palette.text.primary,
}));

const FolderOptions = styled("ul")({
    padding: 0,
});

const FolderName = styled("span")({
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
});
