import { useEffect, useState } from "react";
import { fetchBookTypeface, fetchEmbeddedBookFont } from "../api/bookApi";

const GENERIC_FAMILIES = new Set([
    "serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-serif", "ui-sans-serif",
    "ui-monospace", "ui-rounded", "math", "emoji", "fangsong",
]);

export function useOriginalBookFont(bookId, token, enabled) {
    const [original, setOriginal] = useState(null);

    useEffect(() => {
        if (!bookId || !token || !enabled) return;

        const controller = new AbortController();
        const { signal } = controller;
        const installed = [];
        const downloads = new Map();

        async function loadTypeface() {
            const { families, faces } = await fetchBookTypeface(bookId, token, signal);
            if (!families.length) return;

            const aliases = new Map(families.map((family, index) =>
                [family.toLowerCase(), `folio-epub-${bookId}-${index}`]));
            const available = new Set();
            await Promise.all(faces.map(async (face) => {
                const alias = aliases.get(face.family.toLowerCase());
                for (const path of face.sources) {
                    if (signal.aborted) return;
                    try {
                        if (!downloads.has(path)) downloads.set(path, fetchEmbeddedBookFont(bookId, path, token, signal));
                        const bytes = await downloads.get(path);
                        const font = await new FontFace(alias, bytes, {
                            style: face.style || "normal",
                            weight: face.weight || "normal",
                            unicodeRange: face.unicodeRange || "U+0-10FFFF",
                        }).load();
                        if (signal.aborted) return;
                        document.fonts.add(font);
                        installed.push(font);
                        available.add(alias);
                        return;
                    } catch {
                        // Try the next embedded source before using the EPUB's fallback family.
                    }
                }
            }));

            const stack = families.map((family) => {
                const name = family.toLowerCase();
                const alias = aliases.get(name);
                if (available.has(alias)) return alias;
                return GENERIC_FAMILIES.has(name) ? name : JSON.stringify(family);
            });
            if (!signal.aborted) setOriginal({ bookId, fontFamily: [...stack, "var(--font-serif)"].join(", ") });
        }

        loadTypeface().catch(() => {
            if (!signal.aborted) setOriginal({ bookId, fontFamily: undefined });
        });
        return () => {
            controller.abort();
            installed.forEach((font) => document.fonts.delete(font));
        };
    }, [bookId, token, enabled]);

    return enabled && original?.bookId === bookId ? original?.fontFamily : undefined;
}
