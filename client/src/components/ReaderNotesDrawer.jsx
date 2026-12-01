import { useState } from "react";

const COLOR_BARS = {
    yellow: "border-l-[#E2C246]",
    mint: "border-l-[#73B58C]",
    blue: "border-l-[#72A7DF]",
    pink: "border-l-[#D48BA4]",
};

const COLOR_FILTERS = [
    { id: "all", label: "All" },
    { id: "yellow", label: "Yellow", hex: "#F4D96B" },
    { id: "mint", label: "Mint", hex: "#B8DCC4" },
    { id: "blue", label: "Blue", hex: "#B8D5F3" },
    { id: "pink", label: "Pink", hex: "#EBC0CE" },
];

export default function ReaderNotesDrawer({
    isOpen,
    onClose,
    bookTitle,
    annotations,
    activeChapterId,
    activeChapterBookmark,
    unplacedIds,
    themeStyles,
    onJumpToAnnotation,
    onUpdateAnnotation,
    onDeleteAnnotation,
    onToggleChapterBookmark,
}) {
    const [tab, setTab] = useState("notes"); // "notes" | "bookmarks"
    const [colorFilter, setColorFilter] = useState("all");
    const [query, setQuery] = useState("");
    const [editingId, setEditingId] = useState(null);
    const [draftNote, setDraftNote] = useState("");

    if (!isOpen) return null;

    const noteItems = annotations.filter((a) => a.type !== "bookmark");
    const bookmarkItems = annotations.filter((a) => a.type === "bookmark");
    const q = query.trim().toLowerCase();

    const filteredNotes = noteItems.filter((item) => {
        if (colorFilter !== "all" && item.color !== colorFilter) return false;
        if (!q) return true;
        return (
            item.selectedText?.toLowerCase().includes(q) ||
            item.noteContent?.toLowerCase().includes(q) ||
            item.chapterTitle?.toLowerCase().includes(q)
        );
    });

    function startEditing(item) {
        setEditingId(item._id);
        setDraftNote(item.noteContent || "");
    }

    function saveDraft(e, id) {
        e.preventDefault();
        onUpdateAnnotation(id, { noteContent: draftNote.trim() });
        setEditingId(null);
    }

    return (
        <div className="fixed inset-0 z-50 flex justify-end font-sans">
            {/* Backdrop */}
            <div
                onClick={onClose}
                className="fixed inset-0 bg-black/40 backdrop-blur-xs"
                aria-hidden="true"
            />

            {/* Right Slide-Over Panel */}
            <aside
                aria-label="Notes, highlights, and bookmarks"
                className={`relative z-10 flex h-full w-96 max-w-[90vw] flex-col border-l shadow-2xl ${themeStyles.surface} ${themeStyles.border}`}
            >
                {/* Header */}
                <div className={`flex items-center justify-between border-b px-4 py-3 ${themeStyles.border}`}>
                    <div className="min-w-0">
                        <p className={`text-[11px] font-semibold uppercase tracking-wider ${themeStyles.muted}`}>
                            Notebook
                        </p>
                        <h2 className="font-serif text-base font-semibold truncate">{bookTitle}</h2>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close notebook"
                        className={`min-h-11 min-w-11 flex items-center justify-center rounded-control ${themeStyles.hoverItem} cursor-pointer`}
                    >
                        ✕
                    </button>
                </div>

                {/* Tabs */}
                <div className={`grid grid-cols-2 border-b p-2 gap-2 ${themeStyles.border}`}>
                    <button
                        type="button"
                        onClick={() => setTab("notes")}
                        className={`min-h-9 rounded-control border text-xs font-medium transition cursor-pointer ${
                            tab === "notes"
                                ? themeStyles.activeChip
                                : `${themeStyles.border} ${themeStyles.hoverItem}`
                        }`}
                    >
                        Highlights & Notes ({noteItems.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab("bookmarks")}
                        className={`min-h-9 rounded-control border text-xs font-medium transition cursor-pointer ${
                            tab === "bookmarks"
                                ? themeStyles.activeChip
                                : `${themeStyles.border} ${themeStyles.hoverItem}`
                        }`}
                    >
                        Bookmarks ({bookmarkItems.length})
                    </button>
                </div>

                {tab === "notes" ? (
                    <>
                        {/* Search & Color Filter */}
                        <div className={`border-b p-3 space-y-2.5 ${themeStyles.border}`}>
                            <input
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search quotes or notes..."
                                className={`w-full rounded-control border bg-transparent px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-forest ${themeStyles.border}`}
                            />
                            <div className="flex items-center gap-1.5">
                                {COLOR_FILTERS.map((f) => {
                                    const active = colorFilter === f.id;
                                    return (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => setColorFilter(f.id)}
                                            aria-label={`Filter by ${f.label}`}
                                            style={f.hex ? { backgroundColor: f.hex } : undefined}
                                            className={`h-7 rounded-full border text-[11px] font-medium transition cursor-pointer ${
                                                f.hex ? "w-7" : "px-2.5"
                                            } ${
                                                active
                                                    ? "ring-2 ring-current border-black/40"
                                                    : `${themeStyles.border} opacity-80 hover:opacity-100`
                                            }`}
                                        >
                                            {!f.hex && f.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Notes & Highlights List */}
                        <div className="flex-1 overflow-y-auto p-3 space-y-3">
                            {filteredNotes.length === 0 ? (
                                <p className={`py-10 text-center text-xs ${themeStyles.muted}`}>
                                    {noteItems.length === 0
                                        ? "Select any sentence in the book to highlight or add a note."
                                        : "No matching highlights or notes."}
                                </p>
                            ) : (
                                filteredNotes.map((item) => {
                                    const isUnplaced =
                                        item.chapterId === activeChapterId &&
                                        unplacedIds.includes(item._id);
                                    const barClass = COLOR_BARS[item.color] || COLOR_BARS.yellow;

                                    return (
                                        <article
                                            key={item._id}
                                            className={`rounded-control border border-l-4 p-3 space-y-2 ${themeStyles.border} ${barClass}`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className={`text-[11px] font-medium truncate ${themeStyles.muted}`}>
                                                    Ch. {(item.chapterIndex ?? 0) + 1} • {item.chapterTitle || "Passage"}
                                                </span>
                                                {isUnplaced && (
                                                    <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium bg-amber-500/15 text-amber-600">
                                                        Unplaced excerpt
                                                    </span>
                                                )}
                                            </div>

                                            {item.selectedText && (
                                                <p className="font-serif text-xs leading-relaxed opacity-90 line-clamp-4">
                                                    “{item.selectedText}”
                                                </p>
                                            )}

                                            {editingId === item._id ? (
                                                <form onSubmit={(e) => saveDraft(e, item._id)} className="space-y-2">
                                                    <textarea
                                                        rows={3}
                                                        value={draftNote}
                                                        onChange={(e) => setDraftNote(e.target.value)}
                                                        placeholder="Write your note..."
                                                        className={`w-full rounded-control border bg-transparent p-2 text-xs focus:outline-none focus:ring-2 focus:ring-forest ${themeStyles.border}`}
                                                    />
                                                    <div className="flex justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingId(null)}
                                                            className={`min-h-7 rounded-control border px-2 text-[11px] ${themeStyles.border} ${themeStyles.hoverItem} cursor-pointer`}
                                                        >
                                                            Cancel
                                                        </button>
                                                        <button
                                                            type="submit"
                                                            className="min-h-7 rounded-control bg-forest px-2.5 text-[11px] font-medium text-white cursor-pointer"
                                                        >
                                                            Save
                                                        </button>
                                                    </div>
                                                </form>
                                            ) : (
                                                item.noteContent && (
                                                    <p className="rounded bg-black/5 dark:bg-white/5 px-2.5 py-1.5 text-xs leading-relaxed">
                                                        {item.noteContent}
                                                    </p>
                                                )
                                            )}

                                            <div className="flex items-center justify-between pt-1 text-[11px]">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        onJumpToAnnotation(item);
                                                        onClose();
                                                    }}
                                                    className={`font-medium ${themeStyles.accentText} hover:underline cursor-pointer`}
                                                >
                                                    Open passage →
                                                </button>

                                                <div className="flex items-center gap-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => startEditing(item)}
                                                        className={`${themeStyles.muted} hover:underline cursor-pointer`}
                                                    >
                                                        {item.noteContent ? "Edit note" : "+ Add note"}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => onDeleteAnnotation(item._id)}
                                                        className="text-red-500 hover:underline cursor-pointer"
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })
                            )}
                        </div>
                    </>
                ) : (
                    /* Bookmarks Tab */
                    <div className="flex-1 flex flex-col overflow-hidden">
                        <div className={`border-b p-3 ${themeStyles.border}`}>
                            <button
                                type="button"
                                onClick={onToggleChapterBookmark}
                                className={`w-full min-h-10 rounded-control border px-3 text-xs font-medium transition cursor-pointer ${
                                    activeChapterBookmark
                                        ? themeStyles.activeChip
                                        : `${themeStyles.border} ${themeStyles.hoverItem}`
                                }`}
                            >
                                {activeChapterBookmark
                                    ? "Bookmarked Current Chapter (Click to Remove)"
                                    : "+ Bookmark Current Chapter"}
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-3 space-y-2">
                            {bookmarkItems.length === 0 ? (
                                <p className={`py-10 text-center text-xs ${themeStyles.muted}`}>
                                    No bookmarks yet. Bookmark chapters you want to revisit quickly.
                                </p>
                            ) : (
                                bookmarkItems.map((bm) => (
                                    <div
                                        key={bm._id}
                                        className={`flex items-center justify-between gap-2 rounded-control border px-3 py-2.5 ${themeStyles.border}`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => {
                                                onJumpToAnnotation(bm);
                                                onClose();
                                            }}
                                            className="min-w-0 flex-1 text-left cursor-pointer"
                                        >
                                            <span className={`block text-[10px] uppercase tracking-wider ${themeStyles.muted}`}>
                                                Chapter {(bm.chapterIndex ?? 0) + 1}
                                            </span>
                                            <span className="block truncate text-xs font-medium">
                                                {bm.chapterTitle || "Untitled Chapter"}
                                            </span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => onDeleteAnnotation(bm._id)}
                                            aria-label={`Remove bookmark for ${bm.chapterTitle}`}
                                            className={`min-h-8 min-w-8 rounded-control text-xs ${themeStyles.muted} hover:text-red-500 cursor-pointer`}
                                        >
                                            ✕
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </aside>
        </div>
    );
}
