// The compiler target does not allow the flag `u` in a literal
const IGNORED_CHARACTERS = new RegExp("[\\p{M}\\p{P}\\s]", "gu");

interface NamePart {
    text: string;
    isMatch: boolean;
}

/** Splits a name into the parts that fit the search and the rest. Ignores the same differences as the search of the API. */
export function highlightMatches(name: string, search: string): NamePart[] {
    const characters = Array.from(name);
    // Characters that count, with their position in the name
    const letters = characters.flatMap((character, position) =>
        Array.from(simplify(character)).map((letter) => ({ letter, position, isWordStart: position === 0 || /\s/.test(characters[position - 1]) })),
    );
    const text = letters.map(({ letter }) => letter).join("");
    const matches = new Set<number>();

    for (const word of search.split(/\s+/).map(simplify).filter(Boolean)) {
        const starts = letters.flatMap((_, index) => (text.startsWith(word, index) ? [index] : []));
        const start = starts.find((index) => letters[index].isWordStart) ?? starts.at(0);
        if (start !== undefined) {
            // Also marks the ignored characters in between, such as the hyphen in "Spider-Man"
            const lastPosition = letters[start + word.length - 1].position;
            for (let position = letters[start].position; position <= lastPosition; position++) {
                matches.add(position);
            }
        }
    }

    const parts: NamePart[] = [];
    characters.forEach((character, position) => {
        const isMatch = matches.has(position);
        const lastPart = parts.at(-1);
        if (lastPart?.isMatch === isMatch) {
            lastPart.text += character;
        } else {
            parts.push({ text: character, isMatch });
        }
    });
    return parts;
}

function simplify(text: string): string {
    return text.normalize("NFD").replace(IGNORED_CHARACTERS, "").toLowerCase();
}
