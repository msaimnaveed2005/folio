const API_URL = "http://localhost:3000/api/ai";

export async function askReader(bookId, { chapterId, action, prompt, snapshot }, token, signal) {
    let position = null;
    if (snapshot) {
        const bytes = new TextEncoder().encode(snapshot.text);
        const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
        const digest = Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
        position = { start: snapshot.start, end: snapshot.text.length, digest };
    }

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
