function compactText(fragment) {
    return fragment.textContent.replace(/\s/gu, "");
}

function findVisibleEdge(prose, headerBottom, atEnd) {
    const spread = prose.closest("[data-reader-viewport]")?.getBoundingClientRect();
    const bounds = {
        left: Math.max(0, spread?.left ?? 0),
        right: Math.min(document.documentElement.clientWidth, spread?.right ?? Infinity),
        top: Math.max(headerBottom, spread?.top ?? 0),
        bottom: Math.min(window.innerHeight, spread?.bottom ?? Infinity),
    };
    const range = document.createRange();
    const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);

    function hasVisibleLine() {
        return Array.from(range.getClientRects()).some((rect) =>
            rect.width > 0 && rect.right > bounds.left && rect.left < bounds.right &&
            rect.top >= bounds.top && rect.bottom <= bounds.bottom
        );
    }

    for (let node = atEnd ? walker.lastChild() : walker.nextNode(); node;
        node = atEnd ? walker.previousNode() : walker.nextNode()) {
        const length = node.length;
        if (!node.data.trim()) continue;
        range.selectNodeContents(node);
        if (!hasVisibleLine() || getComputedStyle(node.parentElement).visibility !== "visible") continue;

        // Search prefixes or suffixes so wrapped text stops at the visible column.
        let first = 0;
        let last = length;
        while (last - first > 1) {
            const middle = Math.floor((first + last) / 2);
            if (atEnd) range.setStart(node, middle);
            else range.setEnd(node, middle);
            if (hasVisibleLine() === atEnd) first = middle;
            else last = middle;
        }

        range.setStart(node, first);
        range.setEnd(node, last);
        const rect = range.getBoundingClientRect();
        if (rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1) {
            range.collapse(!atEnd);
            return range;
        }
    }

    return null;
}

/** Snapshot the visible position before a modal takes focus or changes the viewport. */
export function captureReadingPosition(prose, headerBottom, selectedRange) {
    if (!prose) return null;
    if (selectedRange && (!prose.contains(selectedRange.startContainer) || !prose.contains(selectedRange.endContainer))) {
        return null;
    }
    const visibleEnd = findVisibleEdge(prose, headerBottom, true);
    if (!visibleEnd) return null;

    const endpoint = selectedRange || visibleEnd;
    const prefix = document.createRange();
    prefix.selectNodeContents(prose);
    prefix.setEnd(endpoint.endContainer, endpoint.endOffset);
    const text = compactText(prefix.cloneContents());
    if (!text) return null;
    if (!selectedRange) return { text };

    if (selectedRange.compareBoundaryPoints(Range.END_TO_END, visibleEnd) > 0) {
        // An element boundary can sort after its last visible text node without adding any text.
        prefix.setEnd(visibleEnd.endContainer, visibleEnd.endOffset);
        if (text.length > compactText(prefix.cloneContents()).length) return null;
    }

    prefix.setEnd(selectedRange.startContainer, selectedRange.startOffset);
    const start = compactText(prefix.cloneContents()).length;
    if (text.length - start > 1200 || start >= text.length) return null;

    return { text, start };
}

export function captureVisibleReadingWindow(prose, headerBottom) {
    const visible = captureReadingPosition(prose, headerBottom);
    if (!visible) return null;

    const first = findVisibleEdge(prose, headerBottom, false);
    if (!first) return null;

    const prefix = document.createRange();
    prefix.selectNodeContents(prose);
    prefix.setEnd(first.startContainer, first.startOffset);
    const start = compactText(prefix.cloneContents()).length;
    return start < visible.text.length ? { ...visible, start } : null;
}

export async function encodeReadingPosition(snapshot) {
    if (!snapshot) return null;
    const bytes = new TextEncoder().encode(snapshot.text);
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const digest = Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return { start: snapshot.start, end: snapshot.text.length, digest };
}
