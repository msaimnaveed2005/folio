import mongoose from "mongoose";

const annotationSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        bookId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Book",
            required: true,
            index: true,
        },
        chapterId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Chapter",
            required: true,
        },
        chapterIndex: {
            type: Number,
            required: true,
            default: 0,
        },
        chapterTitle: {
            type: String,
            default: "",
            trim: true,
        },
        type: {
            type: String,
            enum: ["highlight", "note", "bookmark"],
            required: true,
            default: "highlight",
        },
        color: {
            type: String,
            enum: ["yellow", "mint", "blue", "pink"],
            default: "yellow",
        },
        selectedText: {
            type: String,
            default: "",
            trim: true,
        },
        noteContent: {
            type: String,
            default: "",
            trim: true,
        },
        anchor: {
            textQuote: { type: String, default: "" },
            prefix: { type: String, default: "" },
            suffix: { type: String, default: "" },
            startOffset: { type: Number, default: -1 },
            endOffset: { type: Number, default: -1 },
        },
    },
    {
        timestamps: true,
    }
);

annotationSchema.index({ userId: 1, bookId: 1, chapterId: 1 });
annotationSchema.index({ userId: 1, bookId: 1, createdAt: -1 });

const annotationModel = mongoose.model("Annotation", annotationSchema);

export default annotationModel;
