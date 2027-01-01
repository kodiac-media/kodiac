import { gql, useQuery } from "@apollo/client";
import { Field, LocalErrorScopeApolloContext, messages, Tooltip } from "@dextinity/admin";
import { ArrowDown, ArrowUp, Close } from "@dextinity/admin-icons";
import { IconButton, List, ListItem, ListItemText } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { QueryError } from "@src/common/QueryError";
import { TitleType } from "@src/library/enums/TitleType";
import { TitleAutocomplete, titleOptionFragment } from "@src/library/TitleAutocomplete";
import type { GQLTitleOptionFragment } from "@src/library/TitleAutocomplete.generated";
import { TitlePoster } from "@src/library/titles/TitlePoster";
import type { ReactNode } from "react";
import type { FieldRenderProps } from "react-final-form";
import { FormattedMessage, useIntl } from "react-intl";

import type { GQLChosenTitlesQuery, GQLChosenTitlesQueryVariables } from "./ChosenTitlesField.generated";

const MAX_TITLES = 30;

const chosenTitlesQuery = gql`
    query ChosenTitles($ids: [ID!]!, $limit: Int!, $language: Language!) {
        titles(filter: { id: { isAnyOf: $ids } }, limit: $limit, language: $language) {
            nodes {
                ...TitleOption
            }
        }
    }
    ${titleOptionFragment}
`;

/** Chooses titles of all libraries and sorts them. The value contains their IDs. */
export function ChosenTitlesField({ name }: { name: string }) {
    return (
        <Field
            name={name}
            fullWidth
            variant="horizontal"
            label={<FormattedMessage id="titleSelectionBlock.titles" defaultMessage="Titles" />}
            component={ChosenTitles}
        />
    );
}

function ChosenTitles({ input: { value: ids, onChange } }: FieldRenderProps<string[]>) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const { data, previousData, error, refetch } = useQuery<GQLChosenTitlesQuery, GQLChosenTitlesQueryVariables>(chosenTitlesQuery, {
        variables: { ids, limit: MAX_TITLES, language },
        context: LocalErrorScopeApolloContext,
        skip: ids.length === 0,
    });
    const titles = new Map((data ?? previousData)?.titles.nodes.map((title) => [title.id, title]));

    const add = (title: GQLTitleOptionFragment | null) => {
        if (title && !ids.includes(title.id)) {
            onChange([...ids, title.id]);
        }
    };
    const swap = (index: number, otherIndex: number) => {
        onChange(ids.map((id, position) => (position === index ? ids[otherIndex] : position === otherIndex ? ids[index] : id)));
    };

    if (error && !data) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    return (
        <>
            {ids.length < MAX_TITLES && (
                <TitleAutocomplete
                    isPlayable
                    withoutDuplicates
                    excludedIds={ids}
                    clearsOnSelect
                    label={intl.formatMessage({ id: "titleSelectionBlock.addTitle", defaultMessage: "Add title" })}
                    placeholder={intl.formatMessage({ id: "titleSelectionBlock.addTitle", defaultMessage: "Add title" })}
                    value={null}
                    onChange={add}
                />
            )}
            <List disablePadding>
                {ids.map((id, index) => {
                    const title = titles.get(id);
                    return (
                        <ListItem key={id} disableGutters divider={index < ids.length - 1}>
                            <TitlePoster url={title?.smallPosterUrl ?? null} width={32} />
                            <ListItemText
                                sx={{ marginLeft: 3 }}
                                primary={
                                    title?.name ?? (data && <FormattedMessage id="titleSelectionBlock.deletedTitle" defaultMessage="Deleted title" />)
                                }
                                secondary={
                                    title && (
                                        <>
                                            <TitleType value={title.type} />
                                            {title.year && ` · ${title.year}`}
                                        </>
                                    )
                                }
                            />
                            <RowButton
                                label={intl.formatMessage({ id: "titleSelectionBlock.moveUp", defaultMessage: "Move up" })}
                                disabled={index === 0}
                                onClick={() => swap(index, index - 1)}
                            >
                                <ArrowUp />
                            </RowButton>
                            <RowButton
                                label={intl.formatMessage({ id: "titleSelectionBlock.moveDown", defaultMessage: "Move down" })}
                                disabled={index === ids.length - 1}
                                onClick={() => swap(index, index + 1)}
                            >
                                <ArrowDown />
                            </RowButton>
                            <RowButton label={intl.formatMessage(messages.remove)} onClick={() => onChange(ids.filter((other) => other !== id))}>
                                <Close />
                            </RowButton>
                        </ListItem>
                    );
                })}
            </List>
        </>
    );
}

interface RowButtonProps {
    label: string;
    disabled?: boolean;
    onClick: () => void;
    children: ReactNode;
}

function RowButton({ label, disabled, onClick, children }: RowButtonProps) {
    return (
        <Tooltip title={label}>
            {/* A disabled button has no events for the tooltip */}
            <span>
                <IconButton aria-label={label} disabled={disabled} onClick={onClick}>
                    {children}
                </IconButton>
            </span>
        </Tooltip>
    );
}
