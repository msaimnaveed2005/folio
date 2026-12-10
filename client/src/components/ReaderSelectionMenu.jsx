import { useState } from "react";

const HIGHLIGHT_COLORS = [
    { id: "yellow", label: "Yellow", hex: "#F4D96B" },
    { id: "mint", label: "Mint", hex: "#B8DCC4" },
    { id: "blue", label: "Blue", hex: "#B8D5F3" },
    { id: "pink", label: "Pink", hex: "#EBC0CE" },
];

function SelectionPopoverBody({
    target,
    themeStyles,
    saving,
    onClose,
    onCreateHighlight,
    onUpdateAnnotation,
    onDeleteAnnotation,
    onAskFolio,
}) {
    const isEdit = target.mode === "edit";
    const initialColor = isEdit ? target.annotation.color || "yellow" : "yellow";
    const initialNote = isEdit ? target.annotation.noteContent || "" : "";

    const [selectedColor, setSelectedColor] = useState(initialColor);
    const [showNoteBox, setShowNoteBox] = useState(isEdit && Boolean(initialNote));
    const [noteText, setNoteText] = useState(initialNote);

    const popoverWidth = 304;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
    const vh = typeof window !== "undefined" ? window.innerHeight : 768;
    const rect = target.rect || { left: vw / 2, width: 0, top: 140, bottom: 165 };

    const rawLeft = rect.left + rect.width / 2 - popoverWidth / 2;
    const left = Math.max(12, Math.min(vw - popoverWidth - 12, rawLeft));
    const placeBelow = rect.top < 190;
    const top = placeBelow ? Math.min(vh - 220, rect.bottom + 10) : Math.max(72, rect.top - 12);

    function handleSwatchClick(colorId) {
        setSelectedColor(colorId);
        if (isEdit) {
            onUpdateAnnotation(target.annotation._id, { color: colorId });
        } else if (!showNoteBox) {
            onCreateHighlight({ color: colorId, noteContent: "" });
        }
    }

    function handleSaveNote(e) {
        e.preventDefault();
        if (isEdit) {
            onUpdateAnnotation(target.annotation._id, {
                color: selectedColor,
                noteContent: noteText.trim(),
            });
        } else {
            onCreateHighlight({
                color: selectedColor,
                noteContent: noteText.trim(),
            });
        }
    }

    const previewQuote = isEdit ? target.annotation.selectedText : target.selectedText;

    return (
        <>
            <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />

            <div
                role="dialog"
                aria-label={isEdit ? "Edit passage annotation" : "Selected passage actions"}
                style={{
                    left: `${left}px`,
                    top: `${top}px`,
                    width: `${popoverWidth}px`,
                    transform: placeBelow ? "none" : "translateY(-100%)",
                }}
                className={`fixed z-40 rounded-card border p-3 shadow-2xl font-sans ${themeStyles.surface} ${themeStyles.border}`}
            >
                {previewQuote && (
                    <p className={`mb-2.5 line-clamp-2 text-xs italic ${themeStyles.muted}`}>
                        “{previewQuote}”
                    </p>
                )}

                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2" role="group" aria-label="Highlight color">
                        {HIGHLIGHT_COLORS.map((c) => {
                            const active = selectedColor === c.id;
                            return (
                                <button
                                    key={c.id}
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleSwatchClick(c.id)}
                                    aria-label={`${isEdit ? "Change highlight to" : "Highlight"} ${c.label}`}
                                    title={c.label}
                                    style={{ backgroundColor: c.hex }}
                                    className={`h-7 w-7 rounded-full border transition cursor-pointer disabled:opacity-50 ${
                                        active
                                            ? "ring-2 ring-offset-1 ring-current border-black/40 scale-110"
                                            : "border-black/25 hover:scale-105"
                                    }`}
                                />
                            );
                        })}
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setShowNoteBox((prev) => !prev)}
                            className={`min-h-8 rounded-control border px-2.5 text-xs font-medium transition cursor-pointer ${
                                showNoteBox
                                    ? themeStyles.activeChip
                                    : `${themeStyles.border} ${themeStyles.hoverItem}`
                            }`}
                        >
                            {isEdit && initialNote ? "Edit Note" : "+ Note"}
                        </button>

                        {isEdit && (
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => onDeleteAnnotation(target.annotation._id)}
                                aria-label="Delete highlight"
                                className="min-h-8 rounded-control border border-red-500/30 px-2 text-xs font-medium text-red-500 transition hover:bg-red-500/10 disabled:opacity-50 cursor-pointer"
                            >
                                Delete
                            </button>
                        )}
                    </div>
                </div>

                {!isEdit && target.aiSnapshot && (
                    <div className={`mt-2 flex gap-2 border-t pt-2 ${themeStyles.border}`}>
                        {[["explain", "Explain"], ["translate", "Translate"]].map(([action, label]) => (
                            <button key={action} type="button" onClick={() => onAskFolio(action)}
                                className={`min-h-8 rounded-control border px-2.5 text-xs font-medium ${themeStyles.border} ${themeStyles.hoverItem}`}>
                                {label}
                            </button>
                        ))}
                    </div>
                )}

                {showNoteBox && (
                    <form onSubmit={handleSaveNote} className="mt-3 space-y-2">
                        <textarea
                            rows={3}
                            value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            placeholder="Write a personal thought about this passage..."
                            className={`w-full rounded-control border bg-transparent p-2 text-xs focus:outline-none focus:ring-2 focus:ring-forest ${themeStyles.border}`}
                        />
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className={`min-h-8 rounded-control border px-2.5 text-xs ${themeStyles.border} ${themeStyles.hoverItem} cursor-pointer`}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving || (!isEdit && !noteText.trim())}
                                className="min-h-8 rounded-control bg-forest px-3 text-xs font-medium text-white transition hover:bg-forest-hover disabled:opacity-50 cursor-pointer"
                            >
                                {saving ? "Saving..." : "Save Note"}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </>
    );
}

export default function ReaderSelectionMenu(props) {
    if (!props.target) return null;
    const key =
        props.target.mode === "edit"
            ? `edit-${props.target.annotation._id}`
            : `create-${props.target.anchor?.startOffset}-${props.target.anchor?.endOffset}`;

    return <SelectionPopoverBody key={key} {...props} />;
}
