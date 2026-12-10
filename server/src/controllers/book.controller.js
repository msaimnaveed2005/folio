import fs from "fs";
import annotationModel from "../models/annotation.model.js";
import bookModel from "../models/book.model.js";
import chapterModel from "../models/chapter.model.js";
import progressModel from "../models/progress.model.js";
import { extractEpubImage, parseEpubFile } from "../services/epub.service.js";
import { readEpubFont, readEpubTypeface } from "../services/epubTypeface.service.js";

/**
 * Upload and parse a new EPUB book.
 */
export async function uploadBook(req, res) {
    try {
        if (!req.file) {
            return res.status(400).json({ message: "Please provide an EPUB file to upload." });
        }

        // 1. Create initial book record
        const book = await bookModel.create({
            userId: req.user.id,
            title: req.file.originalname.replace(/\.epub$/i, ""),
            originalFileName: req.file.originalname,
            filePath: req.file.path,
            fileSize: req.file.size,
            format: "epub",
            processingStatus: "processing",
        });

        // 2. Parse the EPUB in the background/sync pipeline
        try {
            const parsed = await parseEpubFile(req.file.path);

            // 3. Bulk insert parsed chapters
            const chapterDocs = parsed.chapters.map((ch) => ({
                bookId: book._id,
                chapterIndex: ch.chapterIndex,
                title: ch.title,
                htmlContent: ch.htmlContent,
                plainTextContent: ch.plainTextContent,
                wordCount: ch.wordCount,
                unitCount: ch.unitCount,
            }));

            if (chapterDocs.length > 0) {
                await chapterModel.insertMany(chapterDocs);
            }

            // 4. Update book record with parsed metadata and mark ready
            book.title = parsed.title;
            book.author = parsed.author;
            book.coverImage = parsed.coverImage;
            book.totalWords = parsed.totalWords;
            book.totalUnits = parsed.totalUnits;
            book.totalChapters = parsed.totalChapters;
            book.processingStatus = "ready";
            await book.save();

            return res.status(201).json({
                message: "Book uploaded and processed successfully",
                book,
            });
        } catch (parseError) {
            book.processingStatus = "failed";
            book.processingError = parseError.message || "Failed to parse EPUB archive";
            await book.save();

            return res.status(422).json({
                message: "Uploaded file could not be parsed as a valid EPUB",
                error: parseError.message,
                book,
            });
        }
    } catch (error) {
        console.error("Upload book error:", error);
        return res.status(500).json({ message: "Server error during book upload" });
    }
}

/**
 * Fetch all books belonging to the authenticated user.
 */
export async function getUserBooks(req, res) {
    try {
        const books = await bookModel
            .find({ userId: req.user.id })
            .sort({ createdAt: -1 });

        return res.status(200).json({
            message: "Books fetched successfully",
            books,
        });
    } catch (error) {
        console.error("Get books error:", error);
        return res.status(500).json({ message: "Server error fetching books" });
    }
}

/**
 * Fetch a single book's details along with its table of contents
 * (or full chapter HTML when ?includeContent=true for instant whole-book caching).
 */
export async function getBookById(req, res) {
    try {
        const book = await bookModel.findOne({
            _id: req.params.id,
            userId: req.user.id,
        });

        if (!book) {
            return res.status(404).json({ message: "Book not found" });
        }

        const includeContent = req.query.includeContent === "true";
        const projection = includeContent
            ? "chapterIndex title wordCount unitCount htmlContent"
            : "chapterIndex title wordCount unitCount";

        const chapters = await chapterModel
            .find({ bookId: book._id })
            .select(projection)
            .sort({ chapterIndex: 1 });

        return res.status(200).json({
            message: "Book details fetched successfully",
            book,
            chapters,
        });
    } catch (error) {
        console.error("Get book by id error:", error);
        return res.status(500).json({ message: "Server error fetching book details" });
    }
}

/**
 * Fetch a single chapter's full HTML content for reading.
 */
export async function getChapter(req, res) {
    try {
        const { bookId, chapterId } = req.params;

        // Verify book belongs to the authenticated user
        const book = await bookModel.findOne({
            _id: bookId,
            userId: req.user.id,
        });

        if (!book) {
            return res.status(404).json({ message: "Book not found" });
        }

        const chapter = await chapterModel.findOne({
            _id: chapterId,
            bookId,
        });

        if (!chapter) {
            return res.status(404).json({ message: "Chapter not found" });
        }

        return res.status(200).json({
            message: "Chapter fetched successfully",
            chapter,
        });
    } catch (error) {
        console.error("Get chapter error:", error);
        return res.status(500).json({ message: "Server error fetching chapter content" });
    }
}

/** Resolve publisher typography for an owned book, including books uploaded before this feature. */
export async function getBookTypeface(req, res) {
    try {
        const { font } = req.query;
        if (font !== undefined && typeof font !== "string") {
            return res.status(400).json({ message: "A single font path is required." });
        }

        const book = await bookModel.findOne({ _id: req.params.id, userId: req.user.id })
            .select("format filePath").lean();
        if (!book) return res.status(404).json({ message: "Book not found." });

        const hasEpub = book.format === "epub" && fs.existsSync(book.filePath);
        if (font !== undefined) {
            const asset = hasEpub ? await readEpubFont(book.filePath, font) : null;
            if (!asset) return res.status(404).json({ message: "Embedded font not found." });

            res.setHeader("Content-Type", asset.mime);
            res.setHeader("X-Content-Type-Options", "nosniff");
            res.setHeader("Cache-Control", "private, max-age=3600");
            return res.send(asset.font);
        }

        const typography = hasEpub ? await readEpubTypeface(book.filePath) : { families: [], faces: [] };
        return res.json(typography);
    } catch (error) {
        console.error("Get EPUB typeface error:", error.name);
        return res.status(500).json({ message: "Could not load the original book font." });
    }
}

/**
 * Delete a book, all its chapters, and its file from disk.
 */
export async function deleteBook(req, res) {
    try {
        const book = await bookModel.findOne({
            _id: req.params.id,
            userId: req.user.id,
        });

        if (!book) {
            return res.status(404).json({ message: "Book not found" });
        }

        // 1. Delete associated chapters, progress, and annotations
        await Promise.all([
            chapterModel.deleteMany({ bookId: book._id }),
            progressModel.deleteMany({ bookId: book._id, userId: req.user.id }),
            annotationModel.deleteMany({ bookId: book._id, userId: req.user.id }),
        ]);

        // 2. Delete physical file from disk
        if (book.filePath && fs.existsSync(book.filePath)) {
            await fs.promises.unlink(book.filePath).catch(() => { });
        }

        // 3. Delete book document
        await book.deleteOne();

        return res.status(200).json({
            message: "Book and its chapters deleted successfully",
        });
    } catch (error) {
        console.error("Delete book error:", error);
        return res.status(500).json({ message: "Server error deleting book" });
    }
}


/**
 * Stream an embedded image from inside the book's EPUB archive to its owner.
 */
export async function getBookAsset(req, res) {
    try {
        const assetPath = req.query.path;
        if (!assetPath) {
            return res.status(400).json({ message: "Asset path query parameter is required" });
        }

        const book = await bookModel.findOne({
            _id: req.params.id,
            userId: req.user.id,
        });

        if (!book || !book.filePath || !fs.existsSync(book.filePath)) {
            return res.status(404).json({ message: "Book archive not found" });
        }

        const asset = await extractEpubImage(book.filePath, assetPath);
        if (!asset) {
            return res.status(404).json({ message: "Asset not found in book" });
        }

        res.setHeader("Content-Type", asset.mimeType);
        res.setHeader("Cache-Control", "private, max-age=86400");
        return res.send(asset.buffer);
    } catch (error) {
        console.error("Get book asset error:", error);
        return res.status(500).json({ message: "Server error loading book asset" });
    }
}
