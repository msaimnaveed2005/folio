import { useEffect, useRef, useState } from "react";

const MODES = {
    ask: { title: "Ask Folio", label: "Your question", limit: 600, submit: "Ask" },
    recap: { title: "Ask Folio", label: "Character name", limit: 100, submit: "Recap character" },
    explain: { title: "Explain passage", submit: "Explain" },
    translate: { title: "Translate passage", label: "Translate into", limit: 60, submit: "Translate" },
};

export default function ReaderAiDialog({ target, themeStyles, onAsk, onClose }) {
    const dialogRef = useRef(null);
    const requestRef = useRef(null);
    const [action, setAction] = useState(target.action);
    const [prompt, setPrompt] = useState("");
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");
    const mode = MODES[action];

    useEffect(() => {
        const dialog = dialogRef.current;
        dialog.showModal();
        return () => {
            dialog.close();
            requestRef.current?.abort();
        };
    }, []);

    function switchAction(next) {
        setAction(next);
        setPrompt("");
        setResult(null);
        setError("");
    }

    async function handleSubmit(event) {
        event.preventDefault();
        if (requestRef.current || (mode.label && !prompt.trim())) return;

        const controller = new AbortController();
        requestRef.current = controller;
        setLoading(true);
        setResult(null);
        setError("");
        try {
            const answer = await onAsk({ ...target, action, prompt: prompt.trim() }, controller.signal);
            if (!controller.signal.aborted) setResult(answer);
        } catch (error) {
            if (!controller.signal.aborted) setError(error.message);
        } finally {
            requestRef.current = null;
            if (!controller.signal.aborted) setLoading(false);
        }
    }

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby="reader-ai-title"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            className={`m-auto max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-card border p-5 font-sans shadow-2xl backdrop:bg-black/45 ${themeStyles.surface} ${themeStyles.border}`}
        >
            <div className="flex items-center justify-between gap-4">
                <h2 id="reader-ai-title" className="font-serif text-xl font-semibold">{mode.title}</h2>
                <button type="button" onClick={onClose} aria-label="Close Ask Folio"
                    className={`min-h-10 min-w-10 rounded-control text-lg ${themeStyles.hoverItem}`}>
                    <span aria-hidden="true">×</span>
                </button>
            </div>

            <p className={`mb-4 text-sm ${themeStyles.muted}`}>
                {target.snapshot
                    ? `Chapter ${target.chapterNumber} · ${target.quote ? "Through your selection" : "Through your visible text"}`
                    : `Earlier chapters · No passage visible in Chapter ${target.chapterNumber}`}
            </p>

            {target.quote && (
                <blockquote className={`mb-4 max-h-24 overflow-y-auto border-l pl-3 font-serif text-sm italic ${themeStyles.border}`}>
                    {target.quote}
                </blockquote>
            )}

            {!target.quote && (
                <div className="mb-4 flex gap-2" role="group" aria-label="Type of assistance">
                    {[["ask", "Question"], ["recap", "Character recap"]].map(([id, label]) => (
                        <button key={id} type="button" aria-pressed={action === id} disabled={loading}
                            onClick={() => switchAction(id)}
                            className={`min-h-9 rounded-control border px-3 text-sm ${action === id ? themeStyles.activeChip : `${themeStyles.border} ${themeStyles.hoverItem}`}`}>
                            {label}
                        </button>
                    ))}
                </div>
            )}

            <form className="space-y-3" onSubmit={handleSubmit}>
                {mode.label && (
                    <label className="block text-sm font-medium">
                        {mode.label}
                        <input className={`mt-1 block w-full rounded-control border bg-transparent px-3 py-2 ${themeStyles.border}`}
                            value={prompt} maxLength={mode.limit} disabled={loading} required
                            onChange={(event) => setPrompt(event.target.value)} />
                    </label>
                )}
                <button type="submit" disabled={loading || Boolean(mode.label && !prompt.trim())}
                    className="min-h-10 rounded-control bg-forest px-4 text-sm font-medium text-white hover:bg-forest-hover disabled:opacity-50">
                    {loading ? "Finding an answer…" : mode.submit}
                </button>
            </form>

            {error && <p role="alert" className="mt-4 text-sm text-red-500">{error}</p>}
            <div aria-live="polite">
                {result && (
                    <div className={`mt-4 space-y-3 border-t pt-4 text-sm ${themeStyles.border}`}>
                        <p className="whitespace-pre-wrap">{result.answer || "The available passages don’t contain enough information to answer that."}</p>
                        {result.evidence?.map(({ chapter, quote }, index) => (
                            <blockquote key={`${chapter}-${index}`} className={`border-l pl-3 ${themeStyles.border} ${themeStyles.muted}`}>
                                <p className="italic">{quote}</p>
                                <p className="text-xs">Chapter {chapter}</p>
                            </blockquote>
                        ))}
                    </div>
                )}
            </div>
        </dialog>
    );
}
