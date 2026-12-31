import { Button, ErrorDialog, messages, Tooltip } from "@dextinity/admin";
import { CheckmarkCircle, Close, Error as ErrorIcon } from "@dextinity/admin-icons";
import { Collapse, IconButton } from "@mui/material";
import { keyframes, styled } from "@mui/material/styles";
import { type PropsWithChildren, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { TransitionGroup } from "react-transition-group";

import { ApiErrorReason, getApiErrorDialogOptions } from "./apiError";
import { type Feedback, FeedbackSnackbarContext } from "./useFeedbackSnackbar";

type Severity = "success" | "error";

const DURATION_MS: Record<Severity, number> = { success: 5000, error: 10000 };
const MAX_VISIBLE = 3;
const FOCUS_KEY = "F8";

interface FeedbackItem extends Feedback {
    id: number;
    showDetails: boolean;
    hasKeyboardFocus: boolean;
}

export function FeedbackSnackbarProvider({ children }: PropsWithChildren) {
    const intl = useIntl();
    const [items, setItems] = useState<FeedbackItem[]>([]);
    const nextId = useRef(0);
    const stackRef = useRef<HTMLDivElement>(null);

    // The stack follows the whole page in the tab order, too far away to reach a button before the snackbar closes
    useEffect(() => {
        const focusNewest = (event: KeyboardEvent) => {
            const newestButton = stackRef.current?.querySelector<HTMLElement>("[data-newest] button");
            if (event.key === FOCUS_KEY && newestButton) {
                event.preventDefault();
                newestButton.focus();
            }
        };
        document.addEventListener("keydown", focusNewest);
        return () => document.removeEventListener("keydown", focusNewest);
    }, []);

    const show = useCallback((feedback: Feedback) => {
        const id = nextId.current++;
        setItems((current) => dropOldest([...current, { ...feedback, id, showDetails: false, hasKeyboardFocus: false }]));
    }, []);
    const contextValue = useMemo(
        () => ({
            showSuccess: (message: Feedback["message"]) => show({ message }),
            showError: (message: Feedback["message"], error: unknown) => show({ message, error }),
            showFailure: (message: Feedback["message"], reason: Feedback["reason"]) => show({ message, reason }),
        }),
        [show],
    );

    const updateItem = (id: number, change: Partial<FeedbackItem>) =>
        setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));

    return (
        <FeedbackSnackbarContext.Provider value={contextValue}>
            {children}
            <StackContainer
                ref={stackRef}
                role="region"
                aria-live="polite"
                aria-label={intl.formatMessage(
                    { id: "common.feedbackSnackbar.region", defaultMessage: "Notifications ({focusKey})" },
                    { focusKey: FOCUS_KEY },
                )}
            >
                <TransitionGroup component={null}>
                    {items.map((item, index) => (
                        <Collapse key={item.id}>
                            <StackItem data-newest={index === items.length - 1 || undefined}>
                                <FeedbackSnackbar
                                    item={item}
                                    onHide={() => setItems((current) => current.filter(({ id }) => id !== item.id))}
                                    onChange={(change) => updateItem(item.id, change)}
                                />
                            </StackItem>
                        </Collapse>
                    ))}
                </TransitionGroup>
            </StackContainer>
        </FeedbackSnackbarContext.Provider>
    );
}

// A snackbar in use stays, because its details would close with it and a keyboard user would lose the focus
function dropOldest(items: FeedbackItem[]): FeedbackItem[] {
    let excess = items.length - MAX_VISIBLE;
    return items.filter(({ showDetails, hasKeyboardFocus }) => {
        if (excess <= 0 || showDetails || hasKeyboardFocus) {
            return true;
        }
        excess--;
        return false;
    });
}

interface FeedbackSnackbarProps {
    item: FeedbackItem;
    onHide: () => void;
    onChange: (change: Partial<Pick<FeedbackItem, "showDetails" | "hasKeyboardFocus">>) => void;
}

function FeedbackSnackbar({ item: { message, error, reason, showDetails, hasKeyboardFocus }, onHide, onChange }: FeedbackSnackbarProps) {
    const closeLabel = useIntl().formatMessage(messages.close);
    const [isHovered, setIsHovered] = useState(false);
    const isDocumentHidden = useIsDocumentHidden();
    const hasDetails = error !== undefined;
    const isError = hasDetails || reason !== undefined;
    const severity = isError ? "error" : "success";
    const errorOptions = useMemo(() => getApiErrorDialogOptions(error), [error]);

    return (
        <>
            <Card
                severity={severity}
                role={isError ? "alert" : undefined}
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
                onFocus={(event) => onChange({ hasKeyboardFocus: event.target.matches(":focus-visible") })}
                onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                        onChange({ hasKeyboardFocus: false });
                    }
                }}
            >
                <SeverityIcon severity={severity}>{isError ? <ErrorIcon /> : <CheckmarkCircle />}</SeverityIcon>
                <Text>
                    {isError ? (
                        <>
                            <strong>{message}</strong>
                            <br />
                            {reason ?? <ApiErrorReason error={error} />}
                        </>
                    ) : (
                        message
                    )}
                </Text>
                {hasDetails && (
                    <DetailsButton variant="textDark" size="small" onClick={() => onChange({ showDetails: true })}>
                        <FormattedMessage id="common.feedbackSnackbar.details" defaultMessage="Details" />
                    </DetailsButton>
                )}
                <Tooltip title={closeLabel}>
                    <IconButton size="small" aria-label={closeLabel} onClick={onHide}>
                        <Close />
                    </IconButton>
                </Tooltip>
                <TimeLeft severity={severity} paused={showDetails || isHovered || hasKeyboardFocus || isDocumentHidden} onAnimationEnd={onHide} />
            </Card>
            {isError && <ErrorDialog show={showDetails} onCloseClicked={() => onChange({ showDetails: false })} errorOptions={errorOptions} />}
        </>
    );
}

// A CSS animation keeps running in a background tab, so without this a snackbar is gone before the user returns
function useIsDocumentHidden(): boolean {
    return useSyncExternalStore(subscribeToVisibilityChange, () => document.hidden);
}

function subscribeToVisibilityChange(onChange: () => void): () => void {
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
}

const StackContainer = styled("div")(({ theme }) => ({
    position: "fixed",
    left: 0,
    right: 0,
    bottom: theme.spacing(2),
    // Below dialogs, otherwise the stack covers the details it opens
    zIndex: theme.zIndex.modal - 1,
    display: "flex",
    flexDirection: "column",
    pointerEvents: "none",

    [theme.breakpoints.up("sm")]: {
        left: "auto",
        right: theme.spacing(1),
        alignItems: "flex-end",
    },
}));

// Collapse clips its content, so the padding leaves room for the shadow of the card
const StackItem = styled("div")(({ theme }) => ({
    padding: theme.spacing(2, 3),

    [theme.breakpoints.up("sm")]: {
        padding: theme.spacing(2, 4),
    },
}));

interface SeverityProps {
    severity: Severity;
}

const Card = styled("div", { shouldForwardProp: (prop) => prop !== "severity" })<SeverityProps>(({ theme, severity }) => ({
    position: "relative",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: theme.spacing(3),
    boxSizing: "border-box",
    width: "100%",
    minHeight: 76,
    padding: theme.spacing(3, 2, 3, 4),
    backgroundColor: theme.palette.background.paper,
    borderRadius: theme.shape.borderRadius,
    borderLeft: `4px solid ${theme.palette[severity].main}`,
    boxShadow: theme.shadows[3],
    color: theme.palette.text.primary,
    ...theme.typography.body2,
    pointerEvents: "auto",

    [theme.breakpoints.up("sm")]: {
        width: theme.spacing(96),
    },
}));

const SeverityIcon = styled("span", { shouldForwardProp: (prop) => prop !== "severity" })<SeverityProps>(({ theme, severity }) => ({
    display: "flex",
    flexShrink: 0,
    color: theme.palette[severity].main,
}));

const Text = styled("span")({
    flex: 1,
    minWidth: 0,
    overflowWrap: "anywhere",
});

const DetailsButton = styled(Button)({
    flexShrink: 0,
    minWidth: 0,
});

const shrink = keyframes({
    from: { transform: "scaleX(1)" },
    to: { transform: "scaleX(0)" },
});

// The animation is the timer: the snackbar closes when it ends, so the bar always matches the time left
const TimeLeft = styled("span", { shouldForwardProp: (prop) => prop !== "severity" && prop !== "paused" })<SeverityProps & { paused: boolean }>(
    ({ theme, severity, paused }) => ({
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: 3,
        backgroundColor: theme.palette[severity].main,
        opacity: 0.6,
        transformOrigin: "left",
        animation: `${shrink} ${DURATION_MS[severity]}ms linear forwards`,
        animationPlayState: paused ? "paused" : "running",
    }),
);
