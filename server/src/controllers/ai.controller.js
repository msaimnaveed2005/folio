import mongoose from "mongoose";
import config from "../config/config.js";
import bookModel from "../models/book.model.js";
import chapterModel from "../models/chapter.model.js";
import progressModel from "../models/progress.model.js";
import { getReaderAnswer, INSUFFICIENT_CONTEXT } from "../services/ai.service.js";
import { createReadingExcerpts, verifyReadingPosition } from "../services/readingContext.js";

const ACTIONS = new Set(["ask", "explain", "translate", "recap"]);
const PROMPT_LIMITS = { ask: 600, translate: 60, recap: 100 };

function validPosition(position, needsSelection) {
    if (position == null) return !needsSelection;
    if (
        typeof position.digest !== "string" || !/^[a-f0-9]{64}$/.test(position.digest) ||
        !Number.isSafeInteger(position.end) || position.end <= 0
    ) return false;

    if (!needsSelection) return position.start === undefined;
    return Number.isSafeInteger(position.start) && position.start >= 0 &&
        position.start < position.end && position.end - position.start <= 1200;
}

export async function askReader(req, res) {
    const { bookId } = req.params;
    const { chapterId, action, position } = req.body || {};
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const needsSelection = action === "explain" || action === "translate";

    if (!mongoose.isObjectIdOrHexString(bookId) || !mongoose.isObjectIdOrHexString(chapterId)) {
        return res.status(400).json({ message: "A valid book and chapter are required." });
    }
    if (!ACTIONS.has(action) || (action !== "explain" && (!prompt || prompt.length > PROMPT_LIMITS[action]))) {
        return res.status(400).json({ message: "Enter a valid question, character name, or language." });
    }
    if (!validPosition(position, needsSelection)) {
        return res.status(400).json({ message: "Choose a shorter passage or reopen Ask Folio at your reading position." });
    }

    try {
        const userId = req.user.id;
        const book = await bookModel.findOne({ _id: bookId, userId }).select("_id").lean();
        if (!book) return res.status(404).json({ message: "Book not found." });

        const [chapter, progress] = await Promise.all([
            chapterModel.findOne({ _id: chapterId, bookId }).select("chapterIndex plainTextContent").lean(),
            progressModel.findOne({ userId, bookId }).select("currentChapterId").lean(),
        ]);
        if (!chapter) return res.status(404).json({ message: "Chapter not found." });

        // Resolve the saved chapter's index from the book, since progress's index comes from the client.
        const savedChapter = chapter._id.equals(progress?.currentChapterId)
            ? chapter
            : progress?.currentChapterId && await chapterModel.findOne({
                _id: progress.currentChapterId, bookId,
            }).select("chapterIndex").lean();
        if (!savedChapter || chapter.chapterIndex > savedChapter.chapterIndex) {
            return res.status(409).json({ message: "Your reading position is still syncing. Open the chapter in the reader and try again." });
        }
        if (!config.ai.apiKey || !config.ai.model) {
            return res.status(503).json({ message: "Ask Folio is unavailable until an AI provider is configured." });
        }

        const verified = verifyReadingPosition(chapter.plainTextContent, position);
        if (needsSelection && (!verified?.selection || verified.selection.length > 1800)) {
            return res.status(422).json({ message: "Folio couldn’t match that passage to the book. Select a shorter passage and try again." });
        }

        const selectedPassage = verified?.selection || undefined;
        let excerpts;
        if (action === "translate") {
            excerpts = [{ chapter: chapter.chapterIndex + 1, text: selectedPassage }];
        } else {
            const earlier = { bookId, chapterIndex: { $lt: chapter.chapterIndex } };
            const recentChapters = chapterModel.find(earlier)
                .sort({ chapterIndex: -1 }).limit(3).select("chapterIndex plainTextContent").lean();
            const characterChapters = action === "recap" ? chapterModel.find({
                ...earlier, plainTextContent: new RegExp(RegExp.escape(prompt), "i"),
            }).sort({ chapterIndex: -1 }).limit(4).select("chapterIndex plainTextContent").lean() : [];
            const [recent, mentions] = await Promise.all([recentChapters, characterChapters]);
            excerpts = createReadingExcerpts(chapter, verified, recent, mentions, action === "recap" ? prompt : "");
        }

        if (excerpts.length === 0) return res.json(INSUFFICIENT_CONTEXT);

        try {
            const answer = await getReaderAnswer({
                action, prompt: action === "explain" ? undefined : prompt, selectedPassage, excerpts,
            });
            return res.json(answer);
        } catch (error) {
            if (error.status === 429) {
                return res.status(429).json({ message: "Ask Folio reached the AI provider’s usage limit. Try again later." });
            }
            console.error("Reader AI provider request failed:", error.name);
            const timedOut = error.name === "TimeoutError";
            return res.status(timedOut ? 504 : 502).json({
                message: timedOut ? "Ask Folio timed out. Try again." : "Ask Folio couldn’t reach the AI provider. Try again.",
            });
        }
    } catch (error) {
        console.error("Reader AI request failed:", error.name);
        return res.status(500).json({ message: "Folio couldn’t load the reading context." });
    }
}
