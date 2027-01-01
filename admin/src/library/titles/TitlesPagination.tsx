import { FillSpace, Tooltip } from "@dextinity/admin";
import { ChevronLeft, ChevronRight } from "@dextinity/admin-icons";
import { IconButton, MenuItem, Select, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { type ReactNode, useId } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import type { TitlesListState } from "./useTitlesListState";

const PAGE_SIZES = [25, 50, 100];

interface TitlesPaginationProps {
    totalCount: number;
    state: TitlesListState;
    onChange: (change: Partial<TitlesListState>) => void;
}

/** Looks like the footer of a grid, so that nothing moves when the view is switched. */
export function TitlesPagination({ totalCount, state: { page, pageSize }, onChange }: TitlesPaginationProps) {
    const intl = useIntl();
    const labelId = useId();
    const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));

    return (
        <Root>
            <Typography variant="body2">
                <FormattedMessage
                    id="library.titlesPagination.range"
                    defaultMessage="{from}–{to} of {count, plural, one {# title} other {# titles}}"
                    values={{ from: totalCount === 0 ? 0 : page * pageSize + 1, to: Math.min((page + 1) * pageSize, totalCount), count: totalCount }}
                />
            </Typography>
            <FillSpace />
            <PageSize>
                <Typography id={labelId} variant="body2">
                    <FormattedMessage id="library.titlesPagination.pageSize" defaultMessage="Titles per page" />
                </Typography>
                <Select labelId={labelId} value={pageSize} onChange={({ target }) => onChange({ pageSize: Number(target.value) })}>
                    {PAGE_SIZES.map((size) => (
                        <MenuItem key={size} value={size}>
                            {size}
                        </MenuItem>
                    ))}
                </Select>
            </PageSize>
            <Typography variant="body2" color="textSecondary">
                <FormattedMessage
                    id="library.titlesPagination.page"
                    defaultMessage="Page {page} of {pageCount}"
                    values={{ page: page + 1, pageCount }}
                />
            </Typography>
            <div>
                <PageButton
                    label={intl.formatMessage({ id: "library.titlesPagination.previous", defaultMessage: "Previous page" })}
                    icon={<ChevronLeft />}
                    disabled={page === 0}
                    onClick={() => onChange({ page: page - 1 })}
                />
                <PageButton
                    label={intl.formatMessage({ id: "library.titlesPagination.next", defaultMessage: "Next page" })}
                    icon={<ChevronRight />}
                    disabled={page + 1 >= pageCount}
                    onClick={() => onChange({ page: page + 1 })}
                />
            </div>
        </Root>
    );
}

/** Instead of the pages in a view that loads more titles while scrolling */
export function TitleCount({ totalCount }: { totalCount: number }) {
    return (
        <Root>
            <Typography variant="body2">
                <FormattedMessage
                    id="library.titlesPagination.count"
                    defaultMessage="{count, plural, one {# title} other {# titles}}"
                    values={{ count: totalCount }}
                />
            </Typography>
        </Root>
    );
}

interface PageButtonProps {
    label: string;
    icon: ReactNode;
    disabled: boolean;
    onClick: () => void;
}

function PageButton({ label, icon, disabled, onClick }: PageButtonProps) {
    return (
        <Tooltip title={label}>
            {/* A disabled button has no events for the tooltip */}
            <span>
                <IconButton size="small" aria-label={label} disabled={disabled} onClick={onClick}>
                    {icon}
                </IconButton>
            </span>
        </Tooltip>
    );
}

const Root = styled("div")(({ theme }) => ({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.spacing(1, 4),
    padding: theme.spacing(2, 3),
    borderTop: `1px solid ${theme.palette.divider}`,
}));

const PageSize = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(2),
    [theme.breakpoints.down("sm")]: { display: "none" },
}));
