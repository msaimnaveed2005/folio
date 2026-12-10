import mongoose from "mongoose";

// Store verified reading coverage without retaining book text or user selections.
const readingEventSchema = new mongoose.Schema({
    chapterId: { type: mongoose.Schema.Types.ObjectId, required: true },
    start: { type: Number, required: true },
    end: { type: Number, required: true },
}, { _id: false });

const dailyStreakSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true },
    day: { type: String, required: true },
    activeSlots: [Number],
    readingEvents: [readingEventSchema],
});

dailyStreakSchema.index({ userId: 1, day: 1 }, { unique: true });

export default mongoose.model("DailyStreak", dailyStreakSchema);
