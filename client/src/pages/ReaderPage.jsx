import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { askReader } from "../api/aiApi";
import {
    createAnnotation,
    deleteAnnotation,
    fetchBookAnnotations,
    updateAnnotation,
} from "../api/annotationApi";
import { fetchBookDetails, fetchChapterContent } from "../api/bookApi";
import {
    deleteTrackById,
    fetchTrackBlobUrl,
    fetchUserTracks,
    uploadTrackFile,
} from "../api/musicApi";
import { fetchReadingProgress, saveReadingProgress } from "../api/progressApi";
import ReaderAiDialog from "../components/ReaderAiDialog";
import ReaderAppearanceMenu from "../components/ReaderAppearanceMenu";
import ReaderBookSpread from "../components/ReaderBookSpread";
import ReaderMusicMenu from "../components/ReaderMusicMenu";
import ReaderNotesDrawer from "../components/ReaderNotesDrawer";
import ReaderSelectionMenu from "../components/ReaderSelectionMenu";
import ReaderTocDrawer from "../components/ReaderTocDrawer";
import { useAuth } from "../context/AuthContext";
import { createAmbientEngine } from "../utils/ambientAudio";
import { captureReadingPosition } from "../utils/readerPosition";
import { applyHighlightsToHtml, captureSelectionAnchor } from "../utils/textAnchor";
import { useOriginalBookFont } from "../utils/useOriginalBookFont";
import { useReadingActivity } from "../utils/useReadingActivity";

const READER_THEMES = {
    light: {
        isDark: false,
        inkText: "text-[#202A25]",
        tintHex: null,
        surfaceHex: "#FFFFFF",
        page: "bg-[#F8F6F1] text-[#202A25]",
        surface: "bg-[#FFFFFF] text-[#202A25]",
        muted: "text-[#56635B]",
        border: "border-[#D8DDD5]",
        accentText: "text-[#2D5B4B]",
        progressBar: "bg-[#2D5B4B]",
        hoverItem: "hover:bg-black/5",
        activeItem: "bg-[#2D5B4B]/15 font-semibold text-[#1E4739] border-l-4 border-l-[#2D5B4B]",
        activeRing: "ring-2 ring-[#2D5B4B] border-[#2D5B4B]",
        activeChip: "border-[#2D5B4B] bg-[#2D5B4B]/15 text-[#1E4739]",
    },
    sepia: {
        isDark: false,
        inkText: "text-[#3D2E1E]",
        tintHex: "#E8D5B0",
        surfaceHex: "#FAF3E3",
        page: "bg-[#F1E7D3] text-[#3D2E1E]",
        surface: "bg-[#FAF3E3] text-[#3D2E1E]",
        muted: "text-[#6E5943]",
        border: "border-[#D6C7A9]",
        accentText: "text-[#7A4F26]",
        progressBar: "bg-[#7A4F26]",
        hoverItem: "hover:bg-black/5",
        activeItem: "bg-[#7A4F26]/15 font-semibold text-[#5B3715] border-l-4 border-l-[#7A4F26]",
        activeRing: "ring-2 ring-[#7A4F26] border-[#7A4F26]",
        activeChip: "border-[#7A4F26] bg-[#7A4F26]/15 text-[#5B3715]",
    },
    sage: {
        isDark: false,
        inkText: "text-[#1D2C24]",
        tintHex: "#CBE4D3",
        surfaceHex: "#F3F8F4",
        page: "bg-[#E8EFEA] text-[#1D2C24]",
        surface: "bg-[#F3F8F4] text-[#1D2C24]",
        muted: "text-[#4D6357]",
        border: "border-[#C8D8CE]",
        accentText: "text-[#255241]",
        progressBar: "bg-[#255241]",
        hoverItem: "hover:bg-black/5",
        activeItem: "bg-[#255241]/15 font-semibold text-[#1B3F31] border-l-4 border-l-[#255241]",
        activeRing: "ring-2 ring-[#255241] border-[#255241]",
        activeChip: "border-[#255241] bg-[#255241]/15 text-[#1B3F31]",
    },
    dusk: {
        isDark: true,
        inkText: "text-[#D8DEE9]",
        tintHex: null,
        surfaceHex: "#2B333E",
        page: "bg-[#222831] text-[#D8DEE9]",
        surface: "bg-[#2B333E] text-[#D8DEE9]",
        muted: "text-[#9AA5B5]",
        border: "border-[#3B4554]",
        accentText: "text-[#7AD4B0]",
        progressBar: "bg-[#6EE7B7]",
        hoverItem: "hover:bg-white/10",
        activeItem: "bg-[#2D5B4B]/45 font-semibold text-[#A7F3D0] border-l-4 border-l-[#6EE7B7]",
        activeRing: "ring-2 ring-[#6EE7B7] border-[#6EE7B7]",
        activeChip: "border-[#6EE7B7] bg-[#2D5B4B]/45 text-[#A7F3D0]",
    },
    solarized: {
        isDark: false,
        inkText: "text-[#3B4D54]",
        tintHex: "#F5E4B8",
        surfaceHex: "#EEE8D5",
        page: "bg-[#FDF6E3] text-[#3B4D54]",
        surface: "bg-[#EEE8D5] text-[#3B4D54]",
        muted: "text-[#657B83]",
        border: "border-[#DDD6C1]",
        accentText: "text-[#1E7E75]",
        progressBar: "bg-[#2AA198]",
        hoverItem: "hover:bg-black/5",
        activeItem: "bg-[#2AA198]/15 font-semibold text-[#15615A] border-l-4 border-l-[#2AA198]",
        activeRing: "ring-2 ring-[#2AA198] border-[#2AA198]",
        activeChip: "border-[#2AA198] bg-[#2AA198]/15 text-[#15615A]",
    },
    vintage: {
        isDark: false,
        inkText: "text-[#2B2E33]",
        tintHex: "#DFD4B8",
        surfaceHex: "#F4EFE2",
        page: "bg-[#EAE4D2] text-[#2B2E33]",
        surface: "bg-[#F4EFE2] text-[#2B2E33]",
        muted: "text-[#635E53]",
        border: "border-[#D5CCB6]",
        accentText: "text-[#8C5828]",
        progressBar: "bg-[#A36B39]",
        hoverItem: "hover:bg-black/5",
        activeItem: "bg-[#A36B39]/15 font-semibold text-[#6F4219] border-l-4 border-l-[#A36B39]",
        activeRing: "ring-2 ring-[#A36B39] border-[#A36B39]",
        activeChip: "border-[#A36B39] bg-[#A36B39]/15 text-[#6F4219]",
    },
    gruvbox: {
        isDark: true,
        inkText: "text-[#EBDBB2]",
        tintHex: null,
        surfaceHex: "#32302F",
        page: "bg-[#282828] text-[#EBDBB2]",
        surface: "bg-[#32302F] text-[#EBDBB2]",
        muted: "text-[#A89984]",
        border: "border-[#45403D]",
        accentText: "text-[#FABD2F]",
        progressBar: "bg-[#FABD2F]",
        hoverItem: "hover:bg-white/10",
        activeItem: "bg-[#FABD2F]/20 font-semibold text-[#FDE08D] border-l-4 border-l-[#FABD2F]",
        activeRing: "ring-2 ring-[#FABD2F] border-[#FABD2F]",
        activeChip: "border-[#FABD2F] bg-[#FABD2F]/20 text-[#FDE08D]",
    },
    rosepine: {
        isDark: true,
        inkText: "text-[#E0DEF4]",
        tintHex: null,
        surfaceHex: "#1F1D2E",
        page: "bg-[#191724] text-[#E0DEF4]",
        surface: "bg-[#1F1D2E] text-[#E0DEF4]",
        muted: "text-[#908CAA]",
        border: "border-[#393552]",
        accentText: "text-[#EBBCBA]",
        progressBar: "bg-[#EBBCBA]",
        hoverItem: "hover:bg-white/10",
        activeItem: "bg-[#EBBCBA]/20 font-semibold text-[#F5D6D4] border-l-4 border-l-[#EBBCBA]",
        activeRing: "ring-2 ring-[#EBBCBA] border-[#EBBCBA]",
        activeChip: "border-[#EBBCBA] bg-[#EBBCBA]/20 text-[#F5D6D4]",
    },
    dark: {
        isDark: true,
        inkText: "text-[#DCE7E1]",
        tintHex: null,
        surfaceHex: "#1A2622",
        page: "bg-[#121B18] text-[#DCE7E1]",
        surface: "bg-[#1A2622] text-[#DCE7E1]",
        muted: "text-[#8FA399]",
        border: "border-[#2A3B35]",
        accentText: "text-[#7AD4B0]",
        progressBar: "bg-[#6EE7B7]",
        hoverItem: "hover:bg-white/10",
        activeItem: "bg-[#2D5B4B]/50 font-semibold text-[#A7F3D0] border-l-4 border-l-[#6EE7B7]",
        activeRing: "ring-2 ring-[#6EE7B7] border-[#6EE7B7]",
        activeChip: "border-[#6EE7B7] bg-[#2D5B4B]/50 text-[#A7F3D0]",
    },
};

const READER_FONTS = {
    serif: "font-serif",
    cormorant: "font-cormorant",
    lora: "font-lora",
    merriweather: "font-merriweather",
    crimson: "font-crimson",
    atkinson: "font-atkinson",
    sans: "font-sans",
};

const PREFS_KEY = "folio-reader-prefs";
const DEFAULT_PREFS = {
    theme: "light",
    fontFamily: "original",
    fontSize: 18,
    layout: "scroll",
    bookStyle: "classic",
    pageTurnAnimation: true,
};

function loadSavedPrefs() {
    try {
        const raw = localStorage.getItem(PREFS_KEY);
        return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
    } catch {
        return DEFAULT_PREFS;
    }
}

function resolveChapterImages(html, bookId) {
    if (!html) return "";
    return html.replace(
        /(<img\b[^>]*\bsrc=["'])\/images\/([^"']+)(["'])/gi,
        (_, prefix, assetPath, quote) =>
            `${prefix}http://localhost:3000/api/books/${bookId}/asset?path=${encodeURIComponent(assetPath)}${quote}`
    );
}

export default function ReaderPage() {
    const { bookId } = useParams();
    const { accessToken } = useAuth();

    const [book, setBook] = useState(null);
    const [chapters, setChapters] = useState([]);
    const [activeChapterId, setActiveChapterId] = useState(null);
    const [chapter, setChapter] = useState(null);
    const [loadingBook, setLoadingBook] = useState(true);
    const [loadingChapter, setLoadingChapter] = useState(true);
    const [error, setError] = useState("");

    const [tocOpen, setTocOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [musicOpen, setMusicOpen] = useState(false);
    const [notesOpen, setNotesOpen] = useState(false);
    const [aiTarget, setAiTarget] = useState(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [prefs, setPrefs] = useState(loadSavedPrefs);
    const [openAtEnd, setOpenAtEnd] = useState(false);

    // Annotations, highlights, notes & bookmarks state
    const [annotations, setAnnotations] = useState([]);
    const [selectionTarget, setSelectionTarget] = useState(null);
    const [activeHighlightId, setActiveHighlightId] = useState(null);
    const [pendingFocusId, setPendingFocusId] = useState(null);
    const [savingAnnotation, setSavingAnnotation] = useState(false);

    // Persistent reading music state (never autoplays on mount)
    const [musicSource, setMusicSource] = useState({ kind: "preset", id: "soft-rain" });
    const [isPlaying, setIsPlaying] = useState(false);
    const [isLoadingTrack, setIsLoadingTrack] = useState(false);
    const [volume, setVolume] = useState(0.45);
    const [tracks, setTracks] = useState([]);
    const [uploadingTrack, setUploadingTrack] = useState(false);
    const [musicError, setMusicError] = useState("");

    const chapterCacheRef = useRef(new Map());
    const readerRef = useRef(null);
    const headerRef = useRef(null);
    const progressWriteRef = useRef(null);
    const bookmarkPendingRef = useRef(false);
    const ambientEngineRef = useRef(null);
    const audioElRef = useRef(null);
    const blobCacheRef = useRef(new Map());
    const streamAbortRef = useRef(null);

    const themeStyles = READER_THEMES[prefs.theme] || READER_THEMES.light;
    const fontClass = READER_FONTS[prefs.fontFamily] || "font-serif";
    const originalFont = useOriginalBookFont(
        book?._id === bookId ? bookId : null, accessToken, prefs.fontFamily === "original"
    );
    const contentFontFamily = prefs.fontFamily === "original" ? originalFont : "inherit";
    const isBookMode = (prefs.layout || "scroll") === "spread";
    const isBookModeRef = useRef(isBookMode);
    useEffect(() => {
        isBookModeRef.current = isBookMode;
    }, [isBookMode]);
    const activeIndex = chapters.findIndex((c) => c._id === activeChapterId);
    const aiOpen = aiTarget?.bookId === bookId && aiTarget?.chapterId === activeChapterId;
    useReadingActivity({
        bookId,
        chapterId: activeChapterId,
        token: accessToken,
        enabled: Boolean(book?._id === bookId && chapter?._id === activeChapterId && !loadingBook &&
            !loadingChapter && !error && !tocOpen && !menuOpen && !musicOpen && !notesOpen && !selectionTarget && !aiOpen),
        readerRef,
        headerRef,
    });
    const prevChapter = activeIndex > 0 ? chapters[activeIndex - 1] : null;
    const nextChapter =
        activeIndex >= 0 && activeIndex < chapters.length - 1
            ? chapters[activeIndex + 1]
            : null;
    const afterNextChapter =
        activeIndex >= 0 && activeIndex < chapters.length - 2
            ? chapters[activeIndex + 2]
            : null;

    const completionPct =
        chapters.length > 0 && activeIndex >= 0
            ? Math.round(((activeIndex + 1) / chapters.length) * 100)
            : 0;

    const chapterAnnotations = useMemo(
        () => annotations.filter((a) => a.chapterId === chapter?._id && a.type !== "bookmark"),
        [annotations, chapter?._id]
    );

    const { html: annotatedHtml, unplacedIds } = useMemo(
        () =>
            applyHighlightsToHtml(
                chapter?.htmlContent || "",
                chapterAnnotations,
                activeHighlightId
            ),
        [chapter?.htmlContent, chapterAnnotations, activeHighlightId]
    );

    const annotatedChapter = useMemo(
        () => (chapter ? { ...chapter, htmlContent: annotatedHtml } : null),
        [chapter, annotatedHtml]
    );

    const activeChapterBookmark = useMemo(
        () => annotations.find((a) => a.type === "bookmark" && a.chapterId === activeChapterId) || null,
        [annotations, activeChapterId]
    );

    const noteCount = useMemo(
        () => annotations.filter((a) => a.type !== "bookmark").length,
        [annotations]
    );

    function updatePrefs(patch) {
        setPrefs((prev) => {
            const next = { ...prev, ...patch };
            localStorage.setItem(PREFS_KEY, JSON.stringify(next));
            return next;
        });
    }

    const clearInitialAtEnd = useCallback(() => setOpenAtEnd(false), []);
    const clearPendingFocus = useCallback(() => setPendingFocusId(null), []);

    const switchToChapter = useCallback((chapterId, atEnd = false) => {
        if (!chapterId) return;
        setSelectionTarget(null);
        setOpenAtEnd(atEnd);
        const cached = chapterCacheRef.current.get(chapterId);
        if (cached) {
            setChapter(cached);
            setLoadingChapter(false);
        } else {
            setLoadingChapter(true);
        }
        setActiveChapterId(chapterId);
    }, []);

    const handlePrevChapter = useCallback(() => {
        if (prevChapter) {
            switchToChapter(prevChapter._id, true);
        }
    }, [prevChapter, switchToChapter]);

    const handleNextChapter = useCallback(() => {
        if (nextChapter) {
            switchToChapter(nextChapter._id, false);
        }
    }, [nextChapter, switchToChapter]);

    // Annotate a cached chapter for zero-flicker cross-chapter page curls
    const annotateChapterRecord = useCallback(
        (rawChapter) => {
            if (!rawChapter) return null;
            const list = annotations.filter(
                (a) => a.chapterId === rawChapter._id && a.type !== "bookmark"
            );
            const { html } = applyHighlightsToHtml(
                rawChapter.htmlContent || "",
                list,
                activeHighlightId
            );
            return { ...rawChapter, htmlContent: html };
        },
        [annotations, activeHighlightId]
    );

    const getCachedAnnotatedChapter = useCallback(
        (chapterId) => {
            if (!chapterId) return null;
            const cached = chapterCacheRef.current.get(chapterId);
            return cached ? annotateChapterRecord(cached) : null;
        },
        [annotateChapterRecord]
    );

    const prepareAnnotatedChapter = useCallback(
        async (chapterId) => {
            if (!chapterId) return null;
            const existing = chapterCacheRef.current.get(chapterId);
            if (existing) {
                return annotateChapterRecord(existing);
            }
            const data = await fetchChapterContent(bookId, chapterId, accessToken);
            const resolved = {
                ...data.chapter,
                htmlContent: resolveChapterImages(data.chapter.htmlContent, bookId),
            };
            chapterCacheRef.current.set(chapterId, resolved);
            return annotateChapterRecord(resolved);
        },
        [bookId, accessToken, annotateChapterRecord]
    );

    const commitCrossChapterTurn = useCallback((chapterId) => {
        if (!chapterId) return;
        setSelectionTarget(null);
        setOpenAtEnd(false);
        const cached = chapterCacheRef.current.get(chapterId);
        if (cached) {
            setChapter(cached);
            setLoadingChapter(false);
        }
        setActiveChapterId(chapterId);
    }, []);

    function selectChapter(chapterId) {
        if (!chapterId || chapterId === activeChapterId) return;
        switchToChapter(chapterId, false);
    }

    // 1. Load book metadata, TOC, saved progress, and annotations; preload whole book in background
    useEffect(() => {
        let cancelled = false;
        chapterCacheRef.current.clear();

        async function loadBookAndProgress() {
            if (!accessToken || !bookId) return;
            try {
                const [bookData, progressData, annotationsData] = await Promise.all([
                    fetchBookDetails(bookId, accessToken),
                    fetchReadingProgress(bookId, accessToken).catch(() => ({ progress: null })),
                    fetchBookAnnotations(bookId, accessToken).catch(() => ({ annotations: [] })),
                ]);

                if (cancelled) return;

                const toc = bookData.chapters || [];
                setBook(bookData.book);
                setChapters(toc);
                setAnnotations(annotationsData.annotations || []);

                const savedId = progressData.progress?.currentChapterId;
                const hasSaved = toc.some((c) => c._id === savedId);
                const startId = hasSaved ? savedId : toc[0]?._id || null;

                setActiveChapterId(startId);
                if (!startId) {
                    setLoadingChapter(false);
                }

                // Background whole-book fetch so subsequent chapter turns & jumps happen in 0 ms
                fetchBookDetails(bookId, accessToken, { includeContent: true })
                    .then((fullData) => {
                        if (cancelled) return;
                        (fullData.chapters || []).forEach((ch) => {
                            if (ch.htmlContent && !chapterCacheRef.current.has(ch._id)) {
                                chapterCacheRef.current.set(ch._id, {
                                    ...ch,
                                    htmlContent: resolveChapterImages(ch.htmlContent, bookId),
                                });
                            }
                        });
                    })
                    .catch(() => {});
            } catch (err) {
                if (!cancelled) {
                    setError(err.message || "Failed to load book");
                    setLoadingChapter(false);
                }
            } finally {
                if (!cancelled) {
                    setLoadingBook(false);
                }
            }
        }

        loadBookAndProgress();
        return () => {
            cancelled = true;
        };
    }, [bookId, accessToken]);

    // 2. Load active chapter HTML (serving instantly from cache when available) and save progress
    useEffect(() => {
        let cancelled = false;

        async function loadChapter() {
            if (!accessToken || !bookId || !activeChapterId) return;
            try {
                let resolved = chapterCacheRef.current.get(activeChapterId);
                if (!resolved) {
                    const data = await fetchChapterContent(bookId, activeChapterId, accessToken);
                    if (cancelled) return;
                    resolved = {
                        ...data.chapter,
                        htmlContent: resolveChapterImages(data.chapter.htmlContent, bookId),
                    };
                    chapterCacheRef.current.set(activeChapterId, resolved);
                } else {
                    await Promise.resolve();
                    if (cancelled) return;
                }

                setChapter(resolved);
                if (!isBookModeRef.current) {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                }

                const idx = chapters.findIndex((c) => c._id === activeChapterId);
                const cumulativeUnits = chapters
                    .slice(0, Math.max(0, idx + 1))
                    .reduce((sum, c) => sum + (c.unitCount || 1), 0);
                const pct =
                    chapters.length > 0 && idx >= 0
                        ? Math.round(((idx + 1) / chapters.length) * 100)
                        : 0;

                // Preserve chapter order when a newer turn occurs before the last progress write finishes.
                const previousWrite = progressWriteRef.current;
                const pending = previousWrite?.bookId === bookId ? previousWrite.pending : Promise.resolve();
                const nextWrite = pending.then(() => {
                    if (cancelled) return;
                    return saveReadingProgress(
                        bookId,
                        {
                            chapterId: activeChapterId,
                            chapterIndex: resolved.chapterIndex,
                            unit: cumulativeUnits,
                            completionPercentage: pct,
                        },
                        accessToken
                    );
                }).catch(() => {});
                progressWriteRef.current = { bookId, chapterId: activeChapterId, pending: nextWrite };
            } catch (err) {
                if (!cancelled) {
                    setError(err.message || "Failed to load chapter");
                }
            } finally {
                if (!cancelled) {
                    setLoadingChapter(false);
                }
            }
        }

        loadChapter();
        return () => {
            cancelled = true;
        };
    }, [bookId, activeChapterId, accessToken, chapters]);

    // 3. Load user's saved custom audio tracks and clean up audio resources on unmount
    useEffect(() => {
        let cancelled = false;
        async function loadTracks() {
            if (!accessToken) return;
            try {
                const data = await fetchUserTracks(accessToken);
                if (!cancelled) {
                    setTracks(data.tracks || []);
                }
            } catch {
                // Keep offline presets usable even if track list fails silently
            }
        }
        loadTracks();
        return () => {
            cancelled = true;
        };
    }, [accessToken]);

    useEffect(() => {
        const blobCache = blobCacheRef.current;
        return () => {
            streamAbortRef.current?.abort();
            ambientEngineRef.current?.dispose();
            if (audioElRef.current) {
                audioElRef.current.pause();
                audioElRef.current.src = "";
            }
            blobCache.forEach((url) => URL.revokeObjectURL(url));
            blobCache.clear();
        };
    }, []);

    function getAudioElement() {
        if (!audioElRef.current) {
            const el = new Audio();
            el.loop = true;
            audioElRef.current = el;
        }
        return audioElRef.current;
    }

    function stopAllAudio() {
        streamAbortRef.current?.abort();
        ambientEngineRef.current?.stop();
        if (audioElRef.current) {
            audioElRef.current.pause();
        }
        setIsLoadingTrack(false);
        setIsPlaying(false);
    }

    function startPreset(presetId, nextVol = volume) {
        streamAbortRef.current?.abort();
        if (audioElRef.current) {
            audioElRef.current.pause();
        }
        setMusicError("");
        setIsLoadingTrack(false);
        if (!ambientEngineRef.current) {
            ambientEngineRef.current = createAmbientEngine();
        }
        ambientEngineRef.current.play(presetId, nextVol);
        setMusicSource({ kind: "preset", id: presetId });
        setIsPlaying(true);
    }

    async function startCustomTrack(track, nextVol = volume) {
        streamAbortRef.current?.abort();
        ambientEngineRef.current?.stop();
        const audio = getAudioElement();
        audio.pause();

        setMusicError("");
        setMusicSource({ kind: "custom", id: track._id, title: track.title });
        setIsLoadingTrack(true);

        const controller = new AbortController();
        streamAbortRef.current = controller;

        try {
            let blobUrl = blobCacheRef.current.get(track._id);
            if (!blobUrl) {
                blobUrl = await fetchTrackBlobUrl(track._id, accessToken, controller.signal);
                if (controller.signal.aborted) {
                    URL.revokeObjectURL(blobUrl);
                    return;
                }
                blobCacheRef.current.set(track._id, blobUrl);
            }

            audio.src = blobUrl;
            audio.loop = true;
            audio.volume = nextVol;
            await audio.play();
            if (!controller.signal.aborted) {
                setIsPlaying(true);
            }
        } catch (err) {
            if (err.name !== "AbortError") {
                setIsPlaying(false);
                setMusicError(err.message || "Could not play audio track");
            }
        } finally {
            if (!controller.signal.aborted) {
                setIsLoadingTrack(false);
            }
        }
    }

    function handleTogglePlay() {
        if (isPlaying) {
            stopAllAudio();
            return;
        }
        if (musicSource.kind === "custom") {
            const match = tracks.find((t) => t._id === musicSource.id);
            if (match) {
                startCustomTrack(match, volume);
                return;
            }
        }
        startPreset(musicSource.id || "soft-rain", volume);
    }

    function handleSelectPreset(presetId) {
        startPreset(presetId, volume);
    }

    function handleSelectCustomTrack(track) {
        startCustomTrack(track, volume);
    }

    function handleVolumeChange(nextVol) {
        setVolume(nextVol);
        ambientEngineRef.current?.setVolume(nextVol);
        if (audioElRef.current) {
            audioElRef.current.volume = nextVol;
        }
    }

    async function handleUploadTrack(file) {
        if (file.size > 25 * 1024 * 1024) {
            setMusicError("Audio file exceeds the 25 MB limit.");
            return;
        }
        setMusicError("");
        setUploadingTrack(true);
        try {
            const data = await uploadTrackFile(file, "", accessToken);
            if (data.track) {
                setTracks((prev) => [data.track, ...prev]);
                if (!isPlaying) {
                    setMusicSource({ kind: "custom", id: data.track._id, title: data.track.title });
                }
            }
        } catch (err) {
            setMusicError(err.message || "Failed to upload audio track");
        } finally {
            setUploadingTrack(false);
        }
    }

    async function handleDeleteTrack(trackId) {
        setMusicError("");
        try {
            await deleteTrackById(trackId, accessToken);
            setTracks((prev) => prev.filter((t) => t._id !== trackId));

            const cachedUrl = blobCacheRef.current.get(trackId);
            if (cachedUrl) {
                URL.revokeObjectURL(cachedUrl);
                blobCacheRef.current.delete(trackId);
            }

            if (musicSource.kind === "custom" && musicSource.id === trackId) {
                stopAllAudio();
                setMusicSource({ kind: "preset", id: "soft-rain" });
            }
        } catch (err) {
            setMusicError(err.message || "Failed to delete track");
        }
    }

    // 4. Annotation capture, click editing, bookmark toggle & scroll jump
    function handlePassageMouseUp(e) {
        const proseEl = e.currentTarget;
        const sel = window.getSelection();
        const captured = captureSelectionAnchor(proseEl, sel);
        if (captured) {
            setActiveHighlightId(null);
            const headerBottom = headerRef.current?.getBoundingClientRect().bottom ?? 0;
            const aiSnapshot = captureReadingPosition(proseEl, headerBottom, sel.getRangeAt(0));
            setSelectionTarget({ mode: "create", ...captured, aiSnapshot });
        }
    }

    function openAskFolio(action = "ask") {
        if (loadingChapter || !chapter || chapter._id !== activeChapterId) return;

        const fromSelection = action !== "ask";
        const headerBottom = headerRef.current?.getBoundingClientRect().bottom ?? 0;
        const snapshot = fromSelection
            ? selectionTarget?.aiSnapshot
            : captureReadingPosition(readerRef.current?.querySelector(".reader-prose"), headerBottom);
        if (fromSelection && !snapshot) return;

        setMenuOpen(false);
        setMusicOpen(false);
        setNotesOpen(false);
        setTocOpen(false);
        setSelectionTarget(null);
        window.getSelection()?.removeAllRanges();
        setAiTarget({
            bookId,
            chapterId: activeChapterId,
            chapterNumber: chapter.chapterIndex + 1,
            quote: fromSelection ? selectionTarget.selectedText : "",
            action,
            snapshot,
        });
    }

    async function handleAskFolio(input, signal) {
        const progress = progressWriteRef.current;
        if (progress?.bookId === bookId && progress.chapterId === input.chapterId) {
            await progress.pending;
        }
        return askReader(bookId, input, accessToken, signal);
    }

    function handlePassageClick(e) {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.toString().trim()) return;

        const mark = e.target.closest("mark[data-annotation-id]");
        if (!mark) return;

        const match = annotations.find((a) => a._id === mark.dataset.annotationId);
        if (!match) return;

        setActiveHighlightId(match._id);
        setSelectionTarget({
            mode: "edit",
            annotation: match,
            rect: mark.getBoundingClientRect(),
        });
    }

    async function handleCreateHighlight({ color, noteContent }) {
        if (!selectionTarget || selectionTarget.mode !== "create" || !activeChapterId) return;
        setSavingAnnotation(true);
        try {
            const type = noteContent ? "note" : "highlight";
            const data = await createAnnotation(
                bookId,
                {
                    chapterId: activeChapterId,
                    type,
                    color,
                    selectedText: selectionTarget.selectedText,
                    noteContent,
                    anchor: selectionTarget.anchor,
                },
                accessToken
            );
            if (data.annotation) {
                setAnnotations((prev) => [...prev, data.annotation]);
                setActiveHighlightId(data.annotation._id);
            }
            window.getSelection()?.removeAllRanges();
            setSelectionTarget(null);
        } catch (err) {
            setError(err.message || "Failed to save highlight");
        } finally {
            setSavingAnnotation(false);
        }
    }

    async function handleUpdateAnnotation(annotationId, patch) {
        setSavingAnnotation(true);
        try {
            const data = await updateAnnotation(annotationId, patch, accessToken);
            if (data.annotation) {
                setAnnotations((prev) =>
                    prev.map((a) => (a._id === annotationId ? data.annotation : a))
                );
            }
            if (patch.noteContent !== undefined) {
                setSelectionTarget(null);
            }
        } catch (err) {
            setError(err.message || "Failed to update annotation");
        } finally {
            setSavingAnnotation(false);
        }
    }

    async function handleDeleteAnnotation(annotationId) {
        if (!annotationId || String(annotationId).startsWith("temp-")) return;
        setSavingAnnotation(true);
        try {
            await deleteAnnotation(annotationId, accessToken);
            setAnnotations((prev) => prev.filter((a) => a._id !== annotationId));
            if (activeHighlightId === annotationId) {
                setActiveHighlightId(null);
            }
            if (
                selectionTarget?.mode === "edit" &&
                selectionTarget.annotation._id === annotationId
            ) {
                setSelectionTarget(null);
            }
        } catch (err) {
            setError(err.message || "Failed to delete annotation");
        } finally {
            setSavingAnnotation(false);
        }
    }

    async function handleToggleChapterBookmark() {
        if (!activeChapterId || bookmarkPendingRef.current) return;
        bookmarkPendingRef.current = true;

        const existing = activeChapterBookmark;
        const targetChapterId = activeChapterId;

        if (existing) {
            // 0ms optimistic removal with clean rollback on failure
            setAnnotations((prev) => prev.filter((a) => a._id !== existing._id));
            try {
                await deleteAnnotation(existing._id, accessToken);
            } catch (err) {
                setAnnotations((prev) => [...prev, existing]);
                setError(err.message || "Failed to remove bookmark");
            } finally {
                bookmarkPendingRef.current = false;
            }
            return;
        }

        const tempId = `temp-bm-${targetChapterId}-${Date.now()}`;
        const optimisticBookmark = {
            _id: tempId,
            bookId,
            chapterId: targetChapterId,
            chapterIndex: chapter?.chapterIndex ?? Math.max(0, activeIndex),
            chapterTitle: chapter?.title || "",
            type: "bookmark",
            selectedText: chapter?.title || "",
            createdAt: new Date().toISOString(),
        };

        // 0ms optimistic pin with seamless swap to server record
        setAnnotations((prev) => [...prev, optimisticBookmark]);
        try {
            const data = await createAnnotation(
                bookId,
                {
                    chapterId: targetChapterId,
                    type: "bookmark",
                    selectedText: chapter?.title || "",
                },
                accessToken
            );
            if (data.annotation) {
                setAnnotations((prev) =>
                    prev.map((a) => (a._id === tempId ? data.annotation : a))
                );
            }
        } catch (err) {
            setAnnotations((prev) => prev.filter((a) => a._id !== tempId));
            setError(err.message || "Failed to save bookmark");
        } finally {
            bookmarkPendingRef.current = false;
        }
    }

    function handleJumpToAnnotation(ann) {
        if (!ann) return;
        if (ann.type === "bookmark") {
            setActiveHighlightId(null);
            setPendingFocusId(null);
            if (ann.chapterId !== activeChapterId) {
                switchToChapter(ann.chapterId, false);
            }
            return;
        }
        setActiveHighlightId(ann._id);
        setPendingFocusId(ann._id);
        if (ann.chapterId !== activeChapterId) {
            switchToChapter(ann.chapterId, false);
        }
    }

    useEffect(() => {
        if (isBookMode || loadingChapter || !pendingFocusId) return;

        const rafId = requestAnimationFrame(() => {
            const safeId = CSS.escape(pendingFocusId);
            const mark = document.querySelector(`mark[data-annotation-id="${safeId}"]`);
            if (mark) {
                mark.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            setPendingFocusId(null);
        });

        return () => cancelAnimationFrame(rafId);
    }, [isBookMode, loadingChapter, pendingFocusId, chapter?._id]);

    // 5. Keyboard arrow navigation between chapters + fullscreen state sync
    useEffect(() => {
        function syncFullscreen() {
            setIsFullscreen(Boolean(document.fullscreenElement));
        }
        document.addEventListener("fullscreenchange", syncFullscreen);
        return () => document.removeEventListener("fullscreenchange", syncFullscreen);
    }, []);

    async function handleToggleFullscreen() {
        try {
            if (!document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
            } else {
                await document.exitFullscreen();
            }
        } catch {
            // Ignore browser fullscreen blocks
        }
    }

    useEffect(() => {
        function handleKeyDown(e) {
            if (
                isBookMode ||
                tocOpen ||
                menuOpen ||
                musicOpen ||
                notesOpen ||
                aiOpen ||
                Boolean(selectionTarget)
            ) {
                return;
            }
            if (e.key === "ArrowLeft" && prevChapter) {
                selectChapter(prevChapter._id);
            } else if (e.key === "ArrowRight" && nextChapter) {
                selectChapter(nextChapter._id);
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        isBookMode,
        prevChapter,
        nextChapter,
        tocOpen,
        menuOpen,
        musicOpen,
        notesOpen,
        aiOpen,
        selectionTarget,
        activeChapterId,
    ]);

    if (loadingBook) {
        return (
            <div className={`min-h-screen flex items-center justify-center ${themeStyles.page}`}>
                <p className={`font-serif text-lg ${themeStyles.muted}`}>Opening book...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className={`min-h-screen flex flex-col items-center justify-center p-4 text-center ${themeStyles.page}`}>
                <p className="text-red-600 font-medium mb-4">{error}</p>
                <Link
                    to="/"
                    className="min-h-11 inline-flex items-center rounded-control bg-forest px-5 text-sm font-medium text-white"
                >
                    Back to Library
                </Link>
            </div>
        );
    }

    return (
        <div
            ref={readerRef}
            className={`min-h-screen transition-colors duration-200 ${themeStyles.page} ${fontClass}`}
        >
            {/* Top Reader Bar */}
            <header ref={headerRef} className={`sticky top-0 z-30 border-b ${themeStyles.surface} ${themeStyles.border}`}>
                <div
                    className={`mx-auto flex flex-wrap items-center justify-between gap-2 py-2.5 font-sans sm:flex-nowrap sm:gap-3 ${
                        isBookMode ? "max-w-full px-4 sm:px-6" : "max-w-4xl px-4"
                    }`}
                >
                    <div className="flex items-center gap-3 min-w-0">
                        <Link
                            to="/"
                            className={`min-h-11 inline-flex items-center rounded-control border px-3 text-sm font-medium transition ${themeStyles.hoverItem} ${themeStyles.border}`}
                        >
                            ← Shelf
                        </Link>
                        <span className="hidden sm:inline truncate text-sm font-medium">
                            {book?.title}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        {chapters.length > 0 && activeIndex >= 0 && (
                            <span className={`hidden md:inline text-xs mr-1 ${themeStyles.muted}`}>
                                Ch. {activeIndex + 1} of {chapters.length} • {completionPct}%
                            </span>
                        )}

                        <button
                            type="button"
                            onClick={() => {
                                setMenuOpen(false);
                                setMusicOpen(false);
                                setNotesOpen(false);
                                setTocOpen(true);
                            }}
                            className={`min-h-11 rounded-control border px-3.5 text-sm font-medium transition cursor-pointer ${themeStyles.hoverItem} ${themeStyles.border}`}
                        >
                            Contents
                        </button>

                        <button
                            type="button"
                            onClick={handleToggleChapterBookmark}
                            aria-label={
                                activeChapterBookmark
                                    ? "Remove bookmark from this chapter"
                                    : "Bookmark this chapter"
                            }
                            title={
                                activeChapterBookmark ? "Bookmarked" : "Bookmark chapter"
                            }
                            className={`min-h-11 rounded-control border px-3 text-sm font-medium transition cursor-pointer ${
                                activeChapterBookmark
                                    ? themeStyles.activeChip
                                    : `${themeStyles.hoverItem} ${themeStyles.border}`
                            }`}
                        >
                            <span aria-hidden="true">{activeChapterBookmark ? "★" : "☆"}</span>
                            <span className="hidden md:inline ml-1">
                                {activeChapterBookmark ? "Saved" : "Bookmark"}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setTocOpen(false);
                                setMenuOpen(false);
                                setMusicOpen(false);
                                setNotesOpen((prev) => !prev);
                            }}
                            aria-label="Open highlights and notes notebook"
                            className={`min-h-11 rounded-control border px-3 text-sm font-medium transition cursor-pointer ${
                                notesOpen
                                    ? themeStyles.activeChip
                                    : `${themeStyles.hoverItem} ${themeStyles.border}`
                            }`}
                        >
                            Notes{noteCount > 0 ? ` (${noteCount})` : ""}
                        </button>

                        <button
                            type="button"
                            onClick={() => openAskFolio()}
                            disabled={loadingChapter || !chapter || chapter._id !== activeChapterId}
                            aria-haspopup="dialog"
                            aria-label="Ask Folio"
                            className={`min-h-11 rounded-control border px-2.5 text-sm font-medium sm:px-3 cursor-pointer disabled:opacity-40 ${themeStyles.border} ${themeStyles.hoverItem}`}
                        >
                            Ask<span className="hidden sm:inline"> Folio</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setTocOpen(false);
                                setMusicOpen(false);
                                setNotesOpen(false);
                                setMenuOpen((prev) => !prev);
                            }}
                            aria-label="Reader appearance settings"
                            className={`min-h-11 min-w-11 rounded-control border px-3 text-sm font-serif font-semibold transition cursor-pointer ${themeStyles.hoverItem} ${themeStyles.border}`}
                        >
                            Aa
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setTocOpen(false);
                                setMenuOpen(false);
                                setNotesOpen(false);
                                setMusicOpen((prev) => !prev);
                            }}
                            aria-label="Reading music settings"
                            className={`min-h-11 rounded-control border px-3 text-sm font-medium transition flex items-center gap-1.5 cursor-pointer ${
                                isPlaying
                                    ? themeStyles.activeChip
                                    : `${themeStyles.hoverItem} ${themeStyles.border}`
                            }`}
                        >
                            <span aria-hidden="true">♪</span>
                            <span className="hidden sm:inline">{isPlaying ? "Playing" : "Music"}</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleToggleFullscreen}
                            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                            title={isFullscreen ? "Exit fullscreen" : "Fullscreen reading"}
                            className={`hidden sm:inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border px-2.5 text-sm transition cursor-pointer ${
                                isFullscreen
                                    ? themeStyles.activeChip
                                    : `${themeStyles.hoverItem} ${themeStyles.border}`
                            }`}
                        >
                            {isFullscreen ? "⤫" : "⛶"}
                        </button>
                    </div>
                </div>

                {/* Reading Progress Bar */}
                <div className="h-0.5 w-full bg-forest/15">
                    <div
                        className={`h-full ${themeStyles.progressBar} transition-all duration-300`}
                        style={{ width: `${completionPct}%` }}
                    />
                </div>

                <ReaderAppearanceMenu
                    isOpen={menuOpen}
                    onClose={() => setMenuOpen(false)}
                    prefs={prefs}
                    onUpdatePrefs={updatePrefs}
                    themeStyles={themeStyles}
                />

                <ReaderMusicMenu
                    isOpen={musicOpen}
                    onClose={() => setMusicOpen(false)}
                    themeStyles={themeStyles}
                    musicSource={musicSource}
                    isPlaying={isPlaying}
                    isLoadingTrack={isLoadingTrack}
                    volume={volume}
                    tracks={tracks}
                    uploading={uploadingTrack}
                    error={musicError}
                    onTogglePlay={handleTogglePlay}
                    onSelectPreset={handleSelectPreset}
                    onSelectCustomTrack={handleSelectCustomTrack}
                    onVolumeChange={handleVolumeChange}
                    onUploadTrack={handleUploadTrack}
                    onDeleteTrack={handleDeleteTrack}
                />
            </header>

            {/* Main Reading Canvas */}
            {loadingChapter ? (
                <div className="mx-auto max-w-[68ch] px-5 py-24 text-center">
                    <p className={`text-sm ${themeStyles.muted}`}>Loading chapter...</p>
                </div>
            ) : !annotatedChapter ? (
                <p className={`text-center py-24 ${themeStyles.muted}`}>
                    No readable chapters found in this book.
                </p>
            ) : isBookMode ? (
                <ReaderBookSpread
                    bookTitle={book?.title || ""}
                    chapter={annotatedChapter}
                    fontSize={prefs.fontSize}
                    fontClass={fontClass}
                    contentFontFamily={contentFontFamily}
                    themeStyles={themeStyles}
                    bookStyle={prefs.bookStyle || "classic"}
                    pageTurnEnabled={prefs.pageTurnAnimation !== false}
                    hasPrevChapter={Boolean(prevChapter)}
                    hasNextChapter={Boolean(nextChapter)}
                    prevChapterId={prevChapter?._id || null}
                    nextChapterId={nextChapter?._id || null}
                    nextChapterTitle={nextChapter?.title || ""}
                    afterNextChapterTitle={afterNextChapter?.title || ""}
                    onPrevChapter={handlePrevChapter}
                    onNextChapter={handleNextChapter}
                    getCachedChapter={getCachedAnnotatedChapter}
                    prepareChapter={prepareAnnotatedChapter}
                    onCommitChapterTurn={commitCrossChapterTurn}
                    initialAtEnd={openAtEnd}
                    onClearInitialAtEnd={clearInitialAtEnd}
                    menuOpen={menuOpen || musicOpen || notesOpen || aiOpen || Boolean(selectionTarget)}
                    tocOpen={tocOpen}
                    onPassageMouseUp={handlePassageMouseUp}
                    onPassageClick={handlePassageClick}
                    focusAnnotationId={pendingFocusId}
                    onFocusAnnotationHandled={clearPendingFocus}
                />
            ) : (
                <main className="mx-auto max-w-[68ch] px-5 py-10 sm:py-14">
                    <article>
                        <header className={`mb-8 pb-6 border-b ${themeStyles.border}`}>
                            <p className={`text-xs font-sans font-semibold uppercase tracking-wider ${themeStyles.accentText}`}>
                                Chapter {annotatedChapter.chapterIndex + 1} • {annotatedChapter.unitCount}{" "}
                                {annotatedChapter.unitCount === 1 ? "unit" : "units"}
                            </p>
                            <h1 className="mt-2 text-2xl sm:text-3xl font-semibold leading-snug">
                                {annotatedChapter.title}
                            </h1>
                        </header>

                        <div
                            onMouseUp={handlePassageMouseUp}
                            onClick={handlePassageClick}
                            data-reader-typeface={contentFontFamily ? "" : undefined}
                            className={`reader-prose ${themeStyles.isDark ? "folio-hl-dark" : ""}`}
                            style={{ fontSize: `${prefs.fontSize}px`, fontFamily: contentFontFamily }}
                            dangerouslySetInnerHTML={{ __html: annotatedChapter.htmlContent }}
                        />

                        {/* Bottom Chapter Navigation */}
                        <nav
                            className={`mt-14 pt-8 border-t flex items-center justify-between gap-4 font-sans ${themeStyles.border}`}
                        >
                            <button
                                type="button"
                                disabled={!prevChapter}
                                onClick={() => selectChapter(prevChapter._id)}
                                className={`group inline-flex min-h-11 items-center gap-2 rounded-full border px-5 text-sm font-serif font-medium tracking-wide transition-all duration-200 hover:-translate-y-0.5 ${themeStyles.hoverItem} disabled:opacity-35 disabled:pointer-events-none ${themeStyles.border} cursor-pointer`}
                            >
                                <span
                                    aria-hidden="true"
                                    className="transition-transform duration-200 group-hover:-translate-x-0.5"
                                >
                                    ←
                                </span>
                                <span>Previous</span>
                            </button>

                            <span className={`hidden sm:inline font-serif text-xs italic ${themeStyles.muted}`}>
                                Use ← and → keys to turn chapters
                            </span>

                            <button
                                type="button"
                                disabled={!nextChapter}
                                onClick={() => selectChapter(nextChapter._id)}
                                className={`group relative inline-flex min-h-11 items-center gap-2.5 rounded-full border px-6 text-sm font-serif font-medium tracking-wide transition-all duration-200 hover:-translate-y-0.5 ${themeStyles.surface} ${themeStyles.border} ${themeStyles.accentText} hover:shadow-sm disabled:opacity-35 disabled:pointer-events-none cursor-pointer`}
                            >
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-[3px] rounded-full border border-current/15 transition-colors group-hover:border-current/30"
                                />
                                <span>Next Chapter</span>
                                <span
                                    aria-hidden="true"
                                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                                >
                                    →
                                </span>
                            </button>
                        </nav>
                    </article>
                </main>
            )}

            <ReaderSelectionMenu
                target={selectionTarget}
                themeStyles={themeStyles}
                saving={savingAnnotation}
                onClose={() => setSelectionTarget(null)}
                onCreateHighlight={handleCreateHighlight}
                onUpdateAnnotation={handleUpdateAnnotation}
                onDeleteAnnotation={handleDeleteAnnotation}
                onAskFolio={openAskFolio}
            />

            {aiOpen && (
                <ReaderAiDialog
                    target={aiTarget}
                    themeStyles={themeStyles}
                    onAsk={handleAskFolio}
                    onClose={() => setAiTarget(null)}
                />
            )}

            <ReaderTocDrawer
                isOpen={tocOpen}
                onClose={() => setTocOpen(false)}
                bookTitle={book?.title || ""}
                chapters={chapters}
                activeChapterId={activeChapterId}
                onSelectChapter={selectChapter}
                themeStyles={themeStyles}
            />

            <ReaderNotesDrawer
                isOpen={notesOpen}
                onClose={() => setNotesOpen(false)}
                bookTitle={book?.title || ""}
                annotations={annotations}
                activeChapterId={activeChapterId}
                activeChapterBookmark={activeChapterBookmark}
                unplacedIds={unplacedIds}
                themeStyles={themeStyles}
                onJumpToAnnotation={handleJumpToAnnotation}
                onUpdateAnnotation={handleUpdateAnnotation}
                onDeleteAnnotation={handleDeleteAnnotation}
                onToggleChapterBookmark={handleToggleChapterBookmark}
            />
        </div>
    );
}
