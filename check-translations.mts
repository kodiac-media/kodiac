import { readFileSync } from "node:fs";

const languages = ["en", "de"];

const [sourceFile, directory] = process.argv.slice(2);
if (!sourceFile || !directory) {
    throw new Error("Usage: check-translations.mts <file with all messages> <directory with translations>");
}

const readMessages = (file: string): Record<string, string> => JSON.parse(readFileSync(file, "utf8"));

const sourceIds = Object.keys(readMessages(sourceFile));
const errors = languages.flatMap((language) => {
    const file = `${directory}/${language}.json`;
    const messages = readMessages(file);

    return [
        ...sourceIds.filter((id) => !messages[id]).map((id) => `${file}: "${id}" is missing or empty`),
        ...Object.keys(messages)
            .filter((id) => !sourceIds.includes(id))
            .map((id) => `${file}: "${id}" is not used anymore`),
    ];
});

if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
}
