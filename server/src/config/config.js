import dotenv from "dotenv";

dotenv.config();

if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is not defined in environment variables");
}

if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not defined in environment variables");
}

const groqApiKey = process.env.GROQ_API_KEY?.trim();

const config = {
    port: process.env.PORT || 3000,
    mongoURI: process.env.MONGO_URI,
    jwtSecret: process.env.JWT_SECRET,
    ai: groqApiKey ? {
        apiKey: groqApiKey,
        model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
        endpoint: "https://api.groq.com/openai/v1/responses",
    } : {
        apiKey: process.env.OPENAI_API_KEY?.trim(),
        model: process.env.OPENAI_MODEL?.trim(),
        endpoint: "https://api.openai.com/v1/responses",
    },
};

export default config;
