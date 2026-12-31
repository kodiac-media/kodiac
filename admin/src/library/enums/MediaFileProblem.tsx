import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import type { GQLMediaFileProblem } from "@src/graphql.generated";
import { defineMessage } from "react-intl";

export const { Component: MediaFileProblem, messageDescriptorMap: mediaFileProblemMessages } = createTranslatableEnum<GQLMediaFileProblem>({
    notRecognized: defineMessage({
        id: "library.mediaFileProblem.notRecognized",
        defaultMessage: "No title or episode number found in the path",
    }),
    unreadable: defineMessage({ id: "library.mediaFileProblem.unreadable", defaultMessage: "The file is damaged or not a video" }),
});
