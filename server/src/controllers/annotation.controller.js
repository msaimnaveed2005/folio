import mongoose from "mongoose";
import annotationModel from "../models/annotation.model.js";
import bookModel from "../models/book.model.js";
import chapterModel from "../models/chapter.model.js";

const VALID_TYPES = new Set(["highlight", "note", "bookmark"]);
const VALID_COLORS = new Set(["yellow", "mint", "blue", "pink"]);

/**
 * Fetch all highlights, notes, and bookmarks for a book owned by the user.
 */
export async function getBookAnnotations(req, res) {
    try {
        const { bookId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(bookId)) {
            return res.status(400).json({ message: "Invalid book ID" });
        }

        const book = await bookModel.findOne({ _id: bookId, userId: req.user.id });
        if (!book) {
            return res.status(404).json({ message: "Book not found" });
        }

        const filter = { userId: req.user.id, bookId };
        if (req.query.chapterId && mongoose.Types.ObjectId.isValid(req.query.chapterId)) {
            filter.chapterId = req.query.chapterId;
        }
        if (req.query.type && VALID_TYPES.has(req.query.type)) {
            filter.type = req.query.type;
        }

        const annotations = await annotationModel
            .find(filter)
            .sort({ chapterIndex: 1, "anchor.startOffset": 1, createdAt: -1 });

        return res.status(200).json({
            message: "Annotations fetched successfully",
            annotations,
        });
    } catch (error) {
        console.error("Get annotations error:", error);
        return res.status(500).json({ message: "Server error fetching annotations" });
    }
}

/**
 * Create a highlight, note, or chapter bookmark for a book owned by the user.
 */
export async function createAnnotation(req, res) {
    try {
        const { bookId } = req.params;
        const {
            chapterId,
            type = "highlight",
            color = "yellow",
            selectedText = "",
            noteContent = "",
            anchor = {},
        } = req.body;

        if (!mongoose.Types.ObjectId.isValid(bookId) || !mongoose.Types.ObjectId.isValid(chapterId)) {
            return res.status(400).json({ message: "Valid bookId and chapterId are required" });
        }

        if (!VALID_TYPES.has(type)) {
            return res.status(400).json({ message: "Invalid annotation type" });
        }

        const chosenColor = VALID_COLORS.has(color) ? color : "yellow";

        const [book, chapter, existingBookmark] = await Promise.all([
            bookModel.findOne({ _id: bookId, userId: req.user.id }).select("_id").lean(),
            chapterModel.findOne({ _id: chapterId, bookId }).select("chapterIndex title").lean(),
            type === "bookmark"
                ? annotationModel.findOne({
                      userId: req.user.id,
                      bookId,
                      chapterId,
                      type: "bookmark",
                  })
                : Promise.resolve(null),
        ]);

        if (!book || !chapter) {
            return res.status(404).json({ message: "Book or chapter not found" });
        }

        // Keep at most one bookmark per chapter per user
        if (type === "bookmark") {
            if (existingBookmark) {
                return res.status(200).json({
                    message: "Chapter is already bookmarked",
                    annotation: existingBookmark,
                });
            }
        } else if (!selectedText?.trim() && !noteContent?.trim()) {
            return res.status(400).json({ message: "Highlight text or note content is required" });
        }

        const annotation = await annotationModel.create({
            userId: req.user.id,
            bookId,
            chapterId,
            chapterIndex: chapter.chapterIndex,
            chapterTitle: chapter.title,
            type,
            color: chosenColor,
            selectedText: selectedText.trim(),
            noteContent: noteContent.trim(),
            anchor: {
                textQuote: (anchor.textQuote || selectedText || "").slice(0, 2000),
                prefix: (anchor.prefix || "").slice(-64),
                suffix: (anchor.suffix || "").slice(0, 64),
                startOffset: typeof anchor.startOffset === "number" ? anchor.startOffset : -1,
                endOffset: typeof anchor.endOffset === "number" ? anchor.endOffset : -1,
            },
        });

        return res.status(201).json({
            message: "Annotation saved successfully",
            annotation,
        });
    } catch (error) {
        console.error("Create annotation error:", error);
        return res.status(500).json({ message: "Server error saving annotation" });
    }
}

/**
 * Update an annotation's color or note text.
 */
export async function updateAnnotation(req, res) {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid annotation ID" });
        }

        const existing = await annotationModel.findOne({ _id: id, userId: req.user.id });
        if (!existing) {
            return res.status(404).json({ message: "Annotation not found" });
        }

        if (req.body.color !== undefined) {
            if (!VALID_COLORS.has(req.body.color)) {
                return res.status(400).json({ message: "Invalid highlight color" });
            }
            existing.color = req.body.color;
        }

        if (req.body.noteContent !== undefined) {
            existing.noteContent = String(req.body.noteContent).trim();
            if (existing.type !== "bookmark") {
                existing.type = existing.noteContent ? "note" : "highlight";
            }
        }

        await existing.save();

        return res.status(200).json({
            message: "Annotation updated successfully",
            annotation: existing,
        });
    } catch (error) {
        console.error("Update annotation error:", error);
        return res.status(500).json({ message: "Server error updating annotation" });
    }
}

/**
 * Delete an annotation owned by the authenticated user.
 */
export async function deleteAnnotation(req, res) {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid annotation ID" });
        }

        const deleted = await annotationModel.findOneAndDelete({
            _id: id,
            userId: req.user.id,
        });

        if (!deleted) {
            return res.status(404).json({ message: "Annotation not found" });
        }

        return res.status(200).json({ message: "Annotation deleted successfully" });
    } catch (error) {
        console.error("Delete annotation error:", error);
        return res.status(500).json({ message: "Server error deleting annotation" });
    }
}
