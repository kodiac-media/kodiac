import { Field, Int, ObjectType, registerEnumType } from "@nestjs/graphql";

export enum LibraryScanPhase {
    waiting = "waiting",
    listing = "listing",
    files = "files",
    titles = "titles",
}
registerEnumType(LibraryScanPhase, {
    name: "LibraryScanPhase",
    valuesMap: {
        waiting: { description: "Starts after the scans of other libraries" },
        listing: { description: "Searches the folders for files" },
        files: { description: "Analyzes new and changed files" },
        titles: { description: "Loads metadata" },
    },
});

@ObjectType()
export class LibraryScanProgress {
    @Field(() => LibraryScanPhase)
    phase: LibraryScanPhase;

    @Field(() => Int, { description: "Finished files or titles of the phase" })
    done: number;

    @Field(() => Int, { description: "0 as long as the number is not known" })
    total: number;

    @Field({ description: "The scan was stopped, but still finishes its current step" })
    isStopping: boolean;
}
