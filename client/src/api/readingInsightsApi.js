const API_URL = "http://localhost:3000/api/reading";

export function readingTimeZone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export async function saveReadingActivity(bookId, samples, token) {
    const response = await fetch(`${API_URL}/${bookId}/events`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ samples, timeZone: readingTimeZone() }),
        keepalive: true,
    });
    return response.ok || response.status === 400 || response.status === 404;
}

export async function fetchReadingInsights(token, signal) {
    const query = new URLSearchParams({ timeZone: readingTimeZone() });
    const response = await fetch(`${API_URL}/insights?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
        signal,
    });
    if (!response.ok) throw new Error("Could not load reading insights.");
    return response.json();
}
