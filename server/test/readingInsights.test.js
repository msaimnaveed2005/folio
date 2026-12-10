import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { recordReadingActivity } from "../src/controllers/readingInsights.controller.js";
import bookModel from "../src/models/book.model.js";
import chapterModel from "../src/models/chapter.model.js";
import dailyStreakModel from "../src/models/dailyStreak.model.js";
import { verifyReadingPosition } from "../src/services/readingContext.js";
import { createReadingDayFormatter, summarizeReadingDays } from "../src/services/readingInsights.service.js";

const bookId = "100000000000000000000001";
const chapterId = "100000000000000000000002";
const userId = "100000000000000000000003";

function position(prefix, start) {
    const text = prefix.replace(/\s/gu, "");
    return { start, end: text.length, digest: createHash("sha256").update(text).digest("hex") };
}

test("the visible reading window counts only complete words in the verified span", () => {
    const verified = verifyReadingPosition("First hidden &ldquo;visible words&rdquo; partially future", position("First hidden “visible words” parti", 7));
    assert.deepEqual(verified.wordRange, { start: 2, end: 4 });
    assert.equal(verifyReadingPosition("First hidden text", position("First changed", 0)), null);
});

test("reading activity uses local dates across UTC midnight and daylight changes", () => {
    const karachi = createReadingDayFormatter("Asia/Karachi");
    assert.equal(karachi(Date.parse("2026-12-10T18:59:55Z")), "2026-12-10");
    assert.equal(karachi(Date.parse("2026-12-10T19:00:00Z")), "2026-12-11");
    const newYork = createReadingDayFormatter("America/New_York");
    assert.equal(newYork(Date.parse("2026-03-08T04:59:55Z")), "2026-03-07");
    assert.equal(newYork(Date.parse("2026-03-08T05:00:00Z")), "2026-03-08");
    assert.equal(createReadingDayFormatter("Unknown/no"), null);
});

test("reading units and streaks use merged ranges and consecutive qualifying days", () => {
    const records = [
        { day: "2026-12-04", activeSeconds: 300, readingEvents: [{ chapterId, start: 0, end: 250 }] },
        { day: "2026-12-05", activeSeconds: 299, readingEvents: [{ chapterId, start: 0, end: 251 }] },
        { day: "2026-12-08", activeSeconds: 300, readingEvents: [{ chapterId, start: 0, end: 250 }] },
        { day: "2026-12-09", activeSeconds: 300, readingEvents: [
            { chapterId, start: 140, end: 260 }, { chapterId, start: 0, end: 200 },
            { chapterId, start: 20, end: 175 }, { chapterId, start: 0, end: 250 },
        ] },
        { day: "2026-12-10", activeSeconds: 315, readingEvents: [{ chapterId, start: 0, end: 249 }] },
    ];
    const summary = summarizeReadingDays(records, "2026-12-10");
    assert.equal(summary.currentStreak, 2);
    assert.equal(summary.longestStreak, 2);
    assert.equal(summary.today.qualified, false);
    assert.equal(summary.recentDays.find(({ day }) => day === "2026-12-09").units, 1);
    assert.equal(summary.recentDays.length, 7);
    assert.equal(summarizeReadingDays(records, "2026-12-11").currentStreak, 0);
});

test("activity validates chapter ownership and stores each batch using idempotent updates", async (t) => {
    let updates = [];
    const query = (result) => ({ select() { return this; }, lean: async () => result });
    t.mock.method(bookModel, "findOne", (filter) => {
        assert.deepEqual(filter, { _id: bookId, userId });
        return query({ _id: bookId });
    });
    t.mock.method(chapterModel, "find", ({ bookId: owner, _id }) => {
        assert.equal(owner, bookId);
        return query(_id.$in.includes(chapterId) ? [{ _id: chapterId, plainTextContent: "One two three four five six" }] : []);
    });
    t.mock.method(dailyStreakModel, "updateOne", async (filter, update, options) => {
        updates.push({ filter, update, options });
        if (updates.length === 1) throw Object.assign(new Error("Concurrent upsert"), { code: 11000 });
    });
    const slot = Math.floor(Date.now() / 5000) * 5000 - 5000;
    const sample = { chapterId, slot, position: position("One two three", 0) };

    async function post(samples) {
        const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json() {}, end() {} };
        await recordReadingActivity({ params: { bookId }, user: { id: userId }, body: { timeZone: "Asia/Karachi", samples } }, res);
        return res.statusCode;
    }

    assert.equal(await post([sample, sample]), 204);
    assert.equal(updates.length, 2);
    assert.deepEqual(updates[0].update, updates[1].update);
    assert.deepEqual(updates[0].options, { upsert: true });
    assert.equal(updates[1].options, undefined);
    assert.deepEqual(updates[0].update.$addToSet.activeSlots.$each, [slot]);
    assert.deepEqual(updates[0].update.$addToSet.readingEvents.$each[0], { chapterId, start: 0, end: 3 });
    updates = [];
    assert.equal(await post([{ ...sample, chapterId: "100000000000000000000004" }]), 400);
    assert.equal(updates.length, 0);
});
