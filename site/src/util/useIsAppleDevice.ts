import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/** Whether the keyboard has a Command key. The server doesn't know, so it is `false` at first. */
export const useIsAppleDevice = () =>
    useSyncExternalStore(
        subscribe,
        () => /Mac|iPhone|iPad/.test(navigator.platform),
        () => false,
    );
