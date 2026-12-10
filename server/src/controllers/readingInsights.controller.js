import mongoose from "mongoose";
import bookModel from "../models/book.model.js";
import chapterModel from "../models/chapter.model.js";
import dailyStreakModel from "../models/dailyStreak.model.js";
import { verifyReadingPosition } from "../services/readingContext.js";
import { createReadingDayFormatter, SLOT_SECONDS, summarizeReadingDays } from "../services/readingInsights.service.js";

const SLOT_MS = SLOT_SECONDS * 1000;
const MAX_SAMPLES = 12;
const MAX_SAMPLE_AGE_MS = 24 * 60 * 60 * 1000;

function validPosition(position) {
    return position == null || (
        Number.isSafeInteger(position.start) && position.start >= 0 &&
        Number.isSafeInteger(position.end) && position.end > position.start &&
        typeof position.digest === "string" && /^[a-f0-9]{64}$/.test(position.digest)
    );
}

async function saveDay(userId, day, { activeSlots, readingEvents }) {
    const filter = { userId, day };
    const additions = { activeSlots: { $each: [...activeSlots] } };
    if (readingEvents.length) additions.readingEvents = { $each: readingEvents };
    const update = { $addToSet: additions };
    try {
        await dailyStreakModel.updateOne(filter, update, { upsert: true });
    } catch (error) {
        if (error.code !== 11000) throw error;
        await dailyStreakModel.updateOne(filter, update);
    }
}

export async function recordReadingActivity(req, res) {
    const { bookId } = req.params;
    const { timeZone, samples } = req.body || {};
    const readingDay = createReadingDayFormatter(timeZone);
    const now = Date.now();
    if (!readingDay || !mongoose.isObjectIdOrHexString(bookId) || !Array.isArray(samples) ||
        samples.length === 0 || samples.length > MAX_SAMPLES || !samples.every((sample) =>
            sample && mongoose.isObjectIdOrHexString(sample.chapterId) &&
            Number.isSafeInteger(sample.slot) && sample.slot % SLOT_MS === 0 &&
            sample.slot >= now - MAX_SAMPLE_AGE_MS && sample.slot <= now && validPosition(sample.position)
        )) {
        return res.status(400).json({ message: "Invalid reading activity." });
    }

    try {
        const userId = req.user.id;
        const book = await bookModel.findOne({ _id: bookId, userId }).select("_id").lean();
        if (!book) return res.status(404).json({ message: "Book not found." });

        const chapters = await chapterModel.find({
            bookId, _id: { $in: [...new Set(samples.map(({ chapterId }) => chapterId))] },
        }).select("plainTextContent").lean();
        const byId = new Map(chapters.map((chapter) => [String(chapter._id), chapter]));
        if (!samples.every(({ chapterId }) => byId.has(chapterId))) {
            return res.status(400).json({ message: "The reading activity must belong to this book." });
        }

        const days = new Map();
        for (const { slot, chapterId, position } of samples) {
            const day = readingDay(slot);
            const record = days.get(day) || { activeSlots: new Set(), readingEvents: [] };
            record.activeSlots.add(slot);
            const range = verifyReadingPosition(byId.get(chapterId).plainTextContent, position)?.wordRange;
            if (range && range.end > range.start) record.readingEvents.push({ chapterId, ...range });
            days.set(day, record);
        }

        await Promise.all([...days].map(([day, activity]) => saveDay(userId, day, activity)));
        return res.status(204).end();
    } catch (error) {
        console.error("Record reading activity error:", error.name);
        return res.status(500).json({ message: "Could not record reading activity." });
    }
}

export async function getReadingInsights(req, res) {
    const readingDay = createReadingDayFormatter(req.query.timeZone);
    if (!readingDay) return res.status(400).json({ message: "A valid time zone is required." });

    try {
        const today = readingDay(Date.now());
        const records = await dailyStreakModel.aggregate([
            { $match: { userId: new mongoose.Types.ObjectId(req.user.id), day: { $lte: today } } },
            { $sort: { day: 1 } },
            { $project: { _id: 0, day: 1, readingEvents: 1, activeSeconds: { $multiply: [{ $size: "$activeSlots" }, SLOT_SECONDS] } } },
        ]);
        return res.json(summarizeReadingDays(records, today));
    } catch (error) {
        console.error("Get reading insights error:", error.name);
        return res.status(500).json({ message: "Could not load reading insights." });
    }
}
