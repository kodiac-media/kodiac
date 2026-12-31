"use client";
import dynamic from "next/dynamic";

import { LoadingIndicator } from "./LoadingIndicator";
import styles from "./Player.module.scss";

/** Loads the code of the player only on its page. */
export const PlayerLoader = dynamic(() => import("./Player").then(({ Player }) => Player), {
    ssr: false,
    loading: () => (
        <div className={styles.root}>
            <LoadingIndicator />
        </div>
    ),
});
