const API_URL = "http://localhost:3000/api/annotations";

/**
 * Shared fetch helper for annotations, highlights, notes, and bookmarks.
 */
async function request(endpoint, { method = "GET", body, token } = {}) {
    const headers = {};

    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    if (body) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
        method,
        headers,
        credentials: "include",
        body: body ? JSON.stringify(body) : undefined,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.message || "Failed to process annotation request");
    }

    return data;
}

export function fetchBookAnnotations(bookId, token) {
    return request(`/${bookId}`, {
        method: "GET",
        token,
    });
}

export function createAnnotation(bookId, payload, token) {
    return request(`/${bookId}`, {
        method: "POST",
        body: payload,
        token,
    });
}

export function updateAnnotation(annotationId, patch, token) {
    return request(`/${annotationId}`, {
        method: "PATCH",
        body: patch,
        token,
    });
}

export function deleteAnnotation(annotationId, token) {
    return request(`/${annotationId}`, {
        method: "DELETE",
        token,
    });
}
