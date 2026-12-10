import { encodeReadingPosition } from "../utils/readerPosition";

const API_URL = "http://localhost:3000/api/ai";

export async function askReader(bookId, { chapterId, action, prompt, snapshot }, token, signal) {
    const position = await encodeReadingPosition(snapshot);

    const response = await fetch(`${API_URL}/${bookId}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ chapterId, action, prompt, position }),
        signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Ask Folio couldn’t complete the request.");
    return data;
}
