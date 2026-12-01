function collectTextNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const parent = node.parentElement;
            if (parent && /^(SCRIPT|STYLE)$/i.test(parent.tagName)) {
                return NodeFilter.FILTER_REJECT;
            }
            return node.nodeValue ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
    });

    const entries = [];
    let offset = 0;
    let current = walker.nextNode();
    while (current) {
        const len = current.nodeValue.length;
        entries.push({ node: current, start: offset, end: offset + len });
        offset += len;
        current = walker.nextNode();
    }

    return {
        entries,
        fullText: entries.map((e) => e.node.nodeValue).join(""),
    };
}

/**
 * Capture a stable character-offset + quote anchor from a user selection inside .reader-prose.
 */
export function captureSelectionAnchor(proseEl, selection) {
    if (!proseEl || !selection || selection.rangeCount === 0 || selection.isCollapsed) {
        return null;
    }

    const range = selection.getRangeAt(0);
    if (
        !proseEl.contains(range.startContainer) ||
        !proseEl.contains(range.endContainer)
    ) {
        return null;
    }

    const selectedText = selection.toString().trim();
    if (!selectedText) return null;

    const preRange = document.createRange();
    preRange.selectNodeContents(proseEl);
    preRange.setEnd(range.startContainer, range.startOffset);

    const startOffset = preRange.cloneContents().textContent.length;
    const rawQuote = range.cloneContents().textContent;
    if (!rawQuote) return null;

    const endOffset = startOffset + rawQuote.length;
    const { fullText } = collectTextNodes(proseEl);

    const prefix = fullText.slice(Math.max(0, startOffset - 40), startOffset);
    const suffix = fullText.slice(endOffset, endOffset + 40);

    return {
        selectedText,
        anchor: {
            textQuote: rawQuote.slice(0, 2000),
            prefix,
            suffix,
            startOffset,
            endOffset,
        },
        rect: range.getBoundingClientRect(),
    };
}

function resolveAnchorRange(fullText, annotation) {
    const anchor = annotation.anchor || {};
    const quote = anchor.textQuote || annotation.selectedText || "";
    if (!quote) return null;

    const { startOffset = -1, endOffset = -1, prefix = "", suffix = "" } = anchor;

    // 1. Primary check: exact character offset match
    if (
        startOffset >= 0 &&
        endOffset > startOffset &&
        endOffset <= fullText.length &&
        fullText.slice(startOffset, endOffset) === quote
    ) {
        return { start: startOffset, end: endOffset };
    }

    // 2. Fallback quote matching scored by prefix/suffix context
    let bestIdx = -1;
    let bestScore = -1;
    let searchFrom = 0;

    while (searchFrom < fullText.length) {
        const idx = fullText.indexOf(quote, searchFrom);
        if (idx === -1) break;

        let score = 1;
        if (prefix && fullText.slice(Math.max(0, idx - prefix.length), idx) === prefix) {
            score += 2;
        }
        if (
            suffix &&
            fullText.slice(idx + quote.length, idx + quote.length + suffix.length) === suffix
        ) {
            score += 2;
        }

        if (score > bestScore) {
            bestScore = score;
            bestIdx = idx;
        }
        searchFrom = idx + Math.max(1, quote.length);
    }

    return bestIdx !== -1 ? { start: bestIdx, end: bestIdx + quote.length } : null;
}

/**
 * Inject <mark> highlight spans into raw chapter HTML cleanly in memory before rendering.
 * Returns { html, unplacedIds } so any unresolved anchors remain tracked in the drawer.
 */
export function applyHighlightsToHtml(rawHtml, annotations, activeId = null) {
    if (!rawHtml || !annotations || annotations.length === 0) {
        return { html: rawHtml || "", unplacedIds: [] };
    }

    const highlightItems = annotations.filter((a) => a.type !== "bookmark");
    if (highlightItems.length === 0) {
        return { html: rawHtml, unplacedIds: [] };
    }

    const doc = new DOMParser().parseFromString(rawHtml, "text/html");
    const { entries, fullText } = collectTextNodes(doc.body);
    const unplacedIds = [];
    const resolved = [];

    highlightItems.forEach((ann) => {
        const span = resolveAnchorRange(fullText, ann);
        if (!span) {
            unplacedIds.push(ann._id);
            return;
        }
        resolved.push({
            id: ann._id,
            color: ann.color || "yellow",
            hasNote: Boolean(ann.noteContent?.trim()),
            start: span.start,
            end: span.end,
        });
    });

    if (resolved.length === 0) {
        return { html: rawHtml, unplacedIds };
    }

    // Sort earliest first and trim overlapping ranges cleanly
    resolved.sort((a, b) => a.start - b.start || a.end - b.end);
    const nonOverlapping = [];
    let cursor = 0;
    for (const seg of resolved) {
        const clippedStart = Math.max(seg.start, cursor);
        if (clippedStart < seg.end) {
            nonOverlapping.push({ ...seg, start: clippedStart });
            cursor = seg.end;
        }
    }

    // Wrap segments right-to-left so earlier text node offsets remain valid
    for (let s = nonOverlapping.length - 1; s >= 0; s--) {
        const seg = nonOverlapping[s];
        const affected = entries.filter((e) => e.end > seg.start && e.start < seg.end);

        for (let i = affected.length - 1; i >= 0; i--) {
            const entry = affected[i];
            const localStart = Math.max(0, seg.start - entry.start);
            const localEnd = Math.min(entry.node.nodeValue.length, seg.end - entry.start);
            if (localStart >= localEnd) continue;

            const sliceLen = localEnd - localStart;
            const targetNode =
                localStart > 0 ? entry.node.splitText(localStart) : entry.node;
            if (sliceLen < targetNode.nodeValue.length) {
                targetNode.splitText(sliceLen);
            }

            const mark = doc.createElement("mark");
            mark.dataset.annotationId = seg.id;
            if (seg.hasNote) {
                mark.dataset.hasNote = "true";
            }
            mark.className = `folio-hl folio-hl-${seg.color}${
                activeId === seg.id ? " folio-hl-active" : ""
            }`;
            targetNode.parentNode.insertBefore(mark, targetNode);
            mark.appendChild(targetNode);
        }
    }

    return {
        html: doc.body.innerHTML,
        unplacedIds,
    };
}
