import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

process.env.MONGO_URI = "mongodb://127.0.0.1/folio-ai-test";
process.env.JWT_SECRET = "folio-ai-test-secret";
process.env.GROQ_API_KEY = "mock-groq-key";
process.env.GROQ_MODEL = "";
process.env.OPENAI_API_KEY = "mock-provider-key";
process.env.OPENAI_MODEL = "mock-reader-model";

const { default: app } = await import("../src/app.js");
const { default: config } = await import("../src/config/config.js");
const { default: bookModel } = await import("../src/models/book.model.js");
const { default: chapterModel } = await import("../src/models/chapter.model.js");
const { default: progressModel } = await import("../src/models/progress.model.js");

const bookId = String(new mongoose.Types.ObjectId());
const userId = String(new mongoose.Types.ObjectId());
const token = jwt.sign({ id: userId }, config.jwtSecret);
const firstPassage = "Mira said, “Wait.”";
const chapters = [
    "Mira found a brass key years ago.",
    "The river thaws.",
    "A bell sounds.",
    "Someone brings tea.",
    "Mira said, &ldquo;Wait.&rdquo; She walked away. Secret: the key opens the vault.",
    "Future secret: the vault is empty.",
].map((plainTextContent, chapterIndex) => ({
    _id: new mongoose.Types.ObjectId(), chapterIndex, plainTextContent,
}));
const current = chapters[4];

function query(value) {
    return {
        select() { return this; },
        sort() { return this; },
        limit(count) { value = value.slice(0, count); return this; },
        lean: async () => value,
    };
}

function readingPosition(prefix, start) {
    const text = prefix.replace(/\s/gu, "");
    return { start, end: text.length, digest: createHash("sha256").update(text).digest("hex") };
}

test("Ask Folio's authenticated route enforces the reading boundary", async (t) => {
    let providerCalls = [];
    let ownsBook = true;
    let providerAnswer;
    let providerStatus = 200;
    let expectedProvider = {
        endpoint: "https://api.groq.com/openai/v1/responses",
        apiKey: "mock-groq-key",
        model: "openai/gpt-oss-20b",
    };
    let savedChapterId = current._id;

    t.mock.method(bookModel, "findOne", (filter) => {
        assert.deepEqual(filter, { _id: bookId, userId });
        return query(ownsBook ? { _id: bookId } : null);
    });
    t.mock.method(chapterModel, "findOne", ({ _id, bookId: scope }) => {
        assert.equal(scope, bookId);
        return query(chapters.find((chapter) => chapter._id.equals(_id)));
    });
    t.mock.method(progressModel, "findOne", (filter) => {
        assert.deepEqual(filter, { bookId, userId });
        return query({ currentChapterId: savedChapterId, currentChapterIndex: 999 });
    });
    t.mock.method(chapterModel, "find", ({ bookId: scope, chapterIndex, plainTextContent }) => {
        assert.equal(scope, bookId);
        assert.ok(Number.isInteger(chapterIndex.$lt));
        return query(chapters.filter((chapter) => chapter.chapterIndex < chapterIndex.$lt &&
            (!plainTextContent || plainTextContent.test(chapter.plainTextContent))).reverse());
    });

    const localFetch = globalThis.fetch;
    t.mock.method(globalThis, "fetch", async (url, request) => {
        assert.equal(url, expectedProvider.endpoint);
        assert.equal(request.headers.Authorization, `Bearer ${expectedProvider.apiKey}`);
        const body = JSON.parse(request.body);
        assert.equal(body.store, false);
        assert.equal(body.model, expectedProvider.model);
        assert.equal(body.text.format.type, "json_schema");
        assert.equal(body.text.format.strict, true);
        const input = JSON.parse(body.input);
        providerCalls.push(input);
        if (providerStatus !== 200) return Response.json({}, { status: providerStatus });
        const first = input.excerpts[0];
        return Response.json({ status: "completed", output: [{ type: "message", content: [{
            type: "output_text",
            text: JSON.stringify(providerAnswer || {
                answer: "A grounded answer.", evidence: [{ chapter: first.chapter, quote: first.text }],
            }),
        }] }] });
    });

    const server = app.listen(0);
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await once(server, "listening");
    const endpoint = `http://127.0.0.1:${server.address().port}/api/ai/${bookId}`;
    const defaults = { chapterId: String(current._id), action: "ask", prompt: "What did Mira say?", position: readingPosition(firstPassage) };
    function post(input = {}, auth = token) {
        return localFetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(auth && { Authorization: `Bearer ${auth}` }) },
            body: JSON.stringify({ ...defaults, ...input }),
        });
    }

    await t.test("requires authentication and book ownership", async () => {
        assert.equal((await post({}, "")).status, 401);
        ownsBook = false;
        assert.equal((await post()).status, 404);
        ownsBook = true;
        assert.equal(providerCalls.length, 0);
    });

    await t.test("rejects a chapter ahead of actual saved progress", async () => {
        assert.equal((await post({ chapterId: String(chapters[5]._id) })).status, 409);
        savedChapterId = new mongoose.Types.ObjectId();
        assert.equal((await post()).status, 409);
        savedChapterId = current._id;
        assert.equal(providerCalls.length, 0);
    });

    await t.test("sends no text beyond the exact visible prefix or from future chapters", async () => {
        const response = await post({ prompt: "What does the key open later?" });
        assert.equal(response.status, 200);
        assert.equal((await response.json()).evidence[0].quote, firstPassage);
        assert.deepEqual(providerCalls.at(-1).excerpts[0], { chapter: 5, text: firstPassage });
        assert.equal(providerCalls.at(-1).excerpts.some(({ chapter, text }) => chapter > 5 || /vault|She walked/.test(text)), false);
    });

    await t.test("uses only earlier chapters when a position cannot be verified", async () => {
        const response = await post({ position: readingPosition("A different position") });
        assert.equal(response.status, 200);
        assert.ok(providerCalls.at(-1).excerpts.every(({ chapter }) => chapter < 5));
        assert.equal((await post({ chapterId: String(chapters[0]._id), position: null })).status, 200);
        assert.equal(providerCalls.length, 2);
    });

    await t.test("explains a verified selection and translates only the selected text", async () => {
        const prefix = `${firstPassage} She walked away.`;
        const selection = readingPosition(prefix, firstPassage.replace(/\s/gu, "").length);
        const response = await post({ action: "translate", prompt: "Urdu", position: selection });
        assert.equal(response.status, 200);
        const input = providerCalls.at(-1);
        assert.equal(input.selectedPassage, "She walked away.");
        assert.deepEqual(input.excerpts, [{ chapter: 5, text: "She walked away." }]);
        assert.equal((await post({ action: "explain", position: selection })).status, 200);
        assert.equal(providerCalls.at(-1).selectedPassage, "She walked away.");
        assert.equal((await post({ action: "explain", position: readingPosition("Fabricated text", 0) })).status, 422);
        assert.equal(providerCalls.length, 4);
    });

    await t.test("recaps a character using earlier mentions beyond the recent chapters", async () => {
        assert.equal((await post({ action: "recap", prompt: "Mira" })).status, 200);
        assert.ok(providerCalls.at(-1).excerpts.some(({ chapter, text }) => chapter === 1 && text.includes("brass key")));
    });

    await t.test("discards provider answers that cite text outside the excerpts", async () => {
        providerAnswer = { answer: "A future secret.", evidence: [{ chapter: 5, quote: "the key opens the vault" }] };
        const response = await post();
        assert.deepEqual(await response.json(), { answer: null, evidence: [] });
        providerAnswer = undefined;
    });

    await t.test("reports GroqCloud rate limits with no request to OpenAI", async () => {
        const before = providerCalls.length;
        providerStatus = 429;
        try {
            const response = await post();
            assert.equal(response.status, 429);
            assert.match((await response.json()).message, /usage limit/);
            assert.equal(providerCalls.length, before + 1);
        } finally {
            providerStatus = 200;
        }
    });

    await t.test("selects OpenAI if no GroqCloud key is configured", async () => {
        const groqConfig = config.ai;
        const groqProvider = expectedProvider;
        process.env.GROQ_API_KEY = "";
        try {
            const { default: openAiConfig } = await import("../src/config/config.js?test-openai");
            config.ai = openAiConfig.ai;
            expectedProvider = {
                endpoint: "https://api.openai.com/v1/responses",
                apiKey: "mock-provider-key",
                model: "mock-reader-model",
            };
            const response = await post();
            assert.equal(response.status, 200);
            assert.equal((await response.json()).evidence[0].quote, firstPassage);
        } finally {
            config.ai = groqConfig;
            expectedProvider = groqProvider;
            process.env.GROQ_API_KEY = "mock-groq-key";
        }
    });

    await t.test("reports an unavailable provider without sending a request", async () => {
        providerCalls = [];
        config.ai.apiKey = "";
        assert.equal((await post()).status, 503);
        assert.equal(providerCalls.length, 0);
    });
});
