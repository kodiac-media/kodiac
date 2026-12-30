import { FieldSet, FullHeightContent, RouterTab, RouterTabs, SaveBoundary, StackMainContent } from "@dextinity/admin";
import { FormattedMessage } from "react-intl";

import { TitleFiles } from "./TitleFiles";
import { TitleForm } from "./TitleForm";
import { TitleMatch } from "./TitleMatch";
import { TitleToolbar } from "./TitleToolbar";

export function TitlePage({ id }: { id: string }) {
    return (
        <SaveBoundary>
            <TitleToolbar id={id} />
            <StackMainContent>
                <RouterTabs>
                    <RouterTab forceRender path="" label={<FormattedMessage id="library.titlePage.details" defaultMessage="Details" />}>
                        <TitleForm id={id} />
                    </RouterTab>
                    <RouterTab path="/match" label={<FormattedMessage id="library.titlePage.match" defaultMessage="Assignment" />}>
                        <FieldSet
                            title={<FormattedMessage id="library.titlePage.match.title" defaultMessage="TMDB entry" />}
                            supportText={
                                <FormattedMessage
                                    id="library.tmdbNotice"
                                    defaultMessage="This product uses the TMDB API but is not endorsed or certified by TMDB."
                                />
                            }
                        >
                            <TitleMatch id={id} />
                        </FieldSet>
                    </RouterTab>
                    <RouterTab path="/files" label={<FormattedMessage id="library.titlePage.files" defaultMessage="Files" />}>
                        <FullHeightContent>
                            <TitleFiles id={id} />
                        </FullHeightContent>
                    </RouterTab>
                </RouterTabs>
            </StackMainContent>
        </SaveBoundary>
    );
}
