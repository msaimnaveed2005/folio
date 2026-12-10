import { createHash } from "node:crypto";
import { decodeHTML } from "entities";

/** Match the reader's whitespace-independent prefix against the stored EPUB text. */
export function verifyReadingPosition(plainText, position) {
    if (!plainText || !position) return null;

    const text = decodeHTML(plainText);
    let count = 0;
    let selectionStart = 0;
    let wordIndex = 0;
    let firstCompleteWord = 0;

    for (const word of text.matchAll(/\S+/gu)) {
        const nextCount = count + word[0].length;
        if (position.start >= count && position.start < nextCount) {
            selectionStart = word.index + position.start - count;
            firstCompleteWord = wordIndex + Number(position.start > count);
        }
        if (position.end <= nextCount) {
            const prefix = text.slice(0, word.index + position.end - count);
            const digest = createHash("sha256").update(prefix.replace(/\s/gu, "")).digest("hex");
            if (digest !== position.digest) return null;

            return {
                prefix: prefix.replace(/\s+/gu, " ").trim(),
                selection: position.start === undefined
                    ? ""
                    : prefix.slice(selectionStart).replace(/\s+/gu, " ").trim(),
                wordRange: position.start === undefined ? null : {
                    start: firstCompleteWord,
                    end: wordIndex + Number(position.end === nextCount),
                },
            };
        }
        count = nextCount;
        wordIndex++;
    }

    return null;
}

export function createReadingExcerpts(chapter, position, recentChapters, characterChapters, characterName) {
    const excerpts = [];

    if (position?.prefix) {
        excerpts.push({ chapter: chapter.chapterIndex + 1, text: position.prefix.slice(-3600) });
    }

    for (const earlier of recentChapters) {
        const text = decodeHTML(earlier.plainTextContent || "").replace(/\s+/gu, " ").trim();
        if (text) excerpts.push({ chapter: earlier.chapterIndex + 1, text: text.slice(-1400) });
    }

    if (characterName) {
        const pattern = new RegExp(RegExp.escape(characterName), "iu");
        const sources = characterChapters.map((earlier) => ({
            chapter: earlier.chapterIndex + 1,
            text: decodeHTML(earlier.plainTextContent || "").replace(/\s+/gu, " ").trim(),
        }));
        if (position?.prefix) sources.unshift({ chapter: chapter.chapterIndex + 1, text: position.prefix });
        for (const source of sources) {
            const index = source.text.search(pattern);
            if (index === -1) continue;
            const text = source.text.slice(Math.max(0, index - 350), index + 650);
            if (!excerpts.some((excerpt) => excerpt.chapter === source.chapter && excerpt.text.includes(text))) {
                excerpts.push({ chapter: source.chapter, text });
            }
        }
    }

    return excerpts;
}
