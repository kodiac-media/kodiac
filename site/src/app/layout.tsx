import "@dextinity/site-nextjs/css";
import "@fontsource-variable/outfit";
import "@fontsource-variable/plus-jakarta-sans";
import "@src/styles/global.scss";

import { ErrorHandler } from "@src/util/ErrorHandler";
import type { ReactNode } from "react";

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
    return <ErrorHandler>{children}</ErrorHandler>;
}
