import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
    clampInteractiveTip,
    computePageCurl,
    easeOutCubic,
    tipAlongTurnArc,
} from "../utils/pageCurl";

const FRAMED_DESKTOP_GAP = 64;
const MOBILE_GAP = 28;
const TURN_ANIM_MS = 500;

const BOOK_WORLDS = {
    classic: {
        image: "/books/classic-novel.jpg",
        darkImage: "/books/classic-novel-dark.jpg",
        alt: "Open leather-bound classic novel resting on a mahogany library desk",
        stageBg: "bg-[#19110C]",
        mobileCard: "border-l-[#5A3825] bg-[#FAF3E3] text-[#2A2018] ring-[#D6C7A9]",
        mobileRibbon: "bg-gradient-to-b from-[#8B1E24] to-[#5E1116]",
        leafBox: { top: "6.4%", left: "9.8%", right: "10.6%", bottom: "16.0%" },
        contentInset: { top: "4.4%", right: "4.8%", bottom: "7.4%", left: "4.6%" },
        ornateCorners: false,
    },
    fantasy: {
        image: "/books/fantasy-tome.jpg",
        darkImage: "/books/fantasy-tome-dark.jpg",
        alt: "Open fantasy grimoire with aged parchment pages on a candlelit carved oak desk",
        stageBg: "bg-[#0D0F18]",
        mobileCard: "border-l-[#252B48] bg-[#EFE3C5] text-[#2B1F14] ring-[#C7B089]",
        mobileRibbon: "bg-gradient-to-b from-[#1D6B4A] to-[#0E422C]",
        leafBox: { top: "6.4%", left: "9.8%", right: "10.6%", bottom: "16.0%" },
        contentInset: { top: "4.4%", right: "4.8%", bottom: "7.4%", left: "4.6%" },
        ornateCorners: true,
    },
    journal: {
        image: "/books/life-improvement.jpg",
        darkImage: "/books/life-improvement-dark.jpg",
        alt: "Open sage-linen hardcover book resting on a sunlit Nordic oak desk",
        stageBg: "bg-[#2C241B]",
        mobileCard: "border-l-[#476150] bg-[#FAF7F0] text-[#1E2B23] ring-[#D4CFC2]",
        mobileRibbon: "bg-gradient-to-b from-[#B65E3D] to-[#8C4327]",
        leafBox: { top: "4.6%", left: "9.0%", right: "9.6%", bottom: "9.2%" },
        contentInset: { top: "3.8%", right: "4.2%", bottom: "5.4%", left: "3.8%" },
        ornateCorners: false,
    },
    minimal: {
        image: "/books/modern-minimal.jpg",
        darkImage: "/books/modern-minimal-dark.jpg",
        alt: "Open matte charcoal cloth book resting on a cool slate studio desk",
        stageBg: "bg-[#22272C]",
        mobileCard: "border-l-[#333840] bg-[#F5F4EE] text-[#20252A] ring-[#D4D6D2]",
        mobileRibbon: "bg-gradient-to-b from-[#64748B] to-[#475569]",
        leafBox: { top: "4.6%", left: "9.0%", right: "9.6%", bottom: "9.2%" },
        contentInset: { top: "3.8%", right: "4.2%", bottom: "5.4%", left: "3.8%" },
        ornateCorners: false,
    },
};

function BookNavIcon({ variant = "chevron", direction = "right", className = "" }) {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className={`shrink-0 ${direction === "left" ? "rotate-180" : ""} ${className}`}
        >
            {variant === "arrow" ? (
                <path
                    d="M2.5 8h11m-3.75-3.75L13.5 8l-3.75 3.75"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            ) : (
                <path
                    d="M6 3.5 10.5 8 6 12.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            )}
        </svg>
    );
}

function OrnateCornerClasp({ positionClass }) {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            preserveAspectRatio="none"
            className={`pointer-events-none absolute w-[4.0%] h-[6.8%] text-[#D4AF37] drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] z-20 ${positionClass}`}
            fill="none"
        >
            <path
                d="M2 32V6C2 3.8 3.8 2 6 2H32L25 8H10C8.9 8 8 8.9 8 10V25L2 32Z"
                fill="currentColor"
                fillOpacity="0.82"
            />
            <path
                d="M5 17C5 10.5 10.5 5 17 5"
                stroke="#FFF3C4"
                strokeWidth="1.2"
                strokeOpacity="0.65"
            />
            <circle cx="11.5" cy="11.5" r="2.2" fill="#FFF3C4" fillOpacity="0.85" />
        </svg>
    );
}

/**
 * Ramp fold shadows smoothly from 0 at lift-off back down to 0 before settle
 * so mounting/unmounting the peel layer never flashes or pops.
 */
function computeCurlShadowOpacity(dir, tipX, totalW) {
    if (totalW <= 0) return 0;
    const distFromStart = dir === "next" ? totalW - tipX : tipX;
    const distRemaining = dir === "next" ? tipX : totalW - tipX;
    const fadeIn = Math.min(1, Math.max(0, distFromStart / Math.max(1, totalW * 0.06)));
    const fadeOut = Math.min(1, Math.max(0, distRemaining / Math.max(1, totalW * 0.18)));
    return Math.min(fadeIn, fadeOut);
}

function round2(value) {
    return Math.round(value * 100) / 100;
}

function ChapterTrack({
    trackRef,
    spread,
    stride,
    columns,
    gap,
    viewportWidth,
    htmlStartsWithHeading,
    chapter,
    fontSize,
    contentFontFamily,
    lineHeightPx,
    isRealDeskSpread,
    themeStyles,
    onPassageMouseUp,
    onPassageClick,
}) {
    const effectiveFontSize = isRealDeskSpread
        ? Math.max(12, Math.round(fontSize * 0.8 * 10) / 10)
        : fontSize;

    return (
        <div
            ref={trackRef}
            className="h-full [&_img]:max-h-[var(--book-img-max-h,36vh)]"
            style={{
                width: viewportWidth ? `${viewportWidth}px` : "100%",
                columnCount: columns,
                columnGap: `${gap}px`,
                columnFill: "auto",
                transform: `translateX(-${spread * stride}px)`,
            }}
        >
            {htmlStartsWithHeading ? (
                <p
                    className={`${
                        isRealDeskSpread ? "mb-1.5 text-[10px]" : "mb-3 text-xs"
                    } font-sans font-semibold uppercase tracking-widest ${themeStyles.accentText}`}
                >
                    Chapter {chapter.chapterIndex + 1} • {chapter.unitCount}{" "}
                    {chapter.unitCount === 1 ? "unit" : "units"}
                </p>
            ) : (
                <header
                    className={`${
                        isRealDeskSpread ? "mb-3 pb-2" : "mb-5 pb-3"
                    } border-b break-after-avoid ${themeStyles.border}`}
                >
                    <p
                        className={`${
                            isRealDeskSpread ? "text-[10px]" : "text-xs"
                        } font-sans font-semibold uppercase tracking-widest ${themeStyles.accentText}`}
                    >
                        Chapter {chapter.chapterIndex + 1} • {chapter.unitCount}{" "}
                        {chapter.unitCount === 1 ? "unit" : "units"}
                    </p>
                    <h1
                        className={`mt-1 font-semibold leading-snug ${
                            isRealDeskSpread ? "text-base sm:text-lg lg:text-xl" : "text-xl sm:text-2xl"
                        }`}
                    >
                        {chapter.title}
                    </h1>
                </header>
            )}

            <div
                onMouseUp={onPassageMouseUp}
                onClick={onPassageClick}
                data-reader-typeface={contentFontFamily ? "" : undefined}
                className={`reader-prose ${isRealDeskSpread ? "reader-book-prose px-0.5" : ""} ${
                    themeStyles.isDark ? "folio-hl-dark" : ""
                }`}
                style={{
                    fontSize: `${effectiveFontSize}px`,
                    fontFamily: contentFontFamily,
                    lineHeight: lineHeightPx ? `${lineHeightPx}px` : undefined,
                }}
                dangerouslySetInnerHTML={{ __html: chapter.htmlContent }}
            />
        </div>
    );
}

/**
 * Renders one complete spread face (paper + header + columns + folio numbers).
 * Memoized strictly so 60fps DOM-ref animations never trigger React re-renders.
 */
const SpreadLeafFace = memo(function SpreadLeafFace({
    trackRef,
    stageBoxRef,
    viewportRef,
    bookTitle,
    chapter,
    spread,
    layout,
    fontSize,
    contentFontFamily,
    isFramed,
    isDesktop,
    isRealDeskSpread,
    world,
    themeStyles,
    withOpaquePaper,
    rightPageEmpty,
    totalSpreadsOverride,
    hasNextChapter,
    nextChapterTitle,
    canGoPrev,
    canGoNext,
    onPrevTrigger,
    onNextTrigger,
    onPassageMouseUp,
    onPassageClick,
}) {
    const isTwoPage = layout.columns === 2;
    const stride = layout.viewportWidth + layout.gap;
    const totalSpreadsCount = totalSpreadsOverride ?? layout.totalSpreads;
    const leftPageNum = isTwoPage ? spread * 2 + 1 : spread + 1;
    const rightPageNum = spread * 2 + 2;
    const spreadIsFirst = spread === 0;
    const spreadIsLast = spread >= totalSpreadsCount - 1;
    const htmlStartsWithHeading = useMemo(
        () => /^\s*(?:<div[^>]*>\s*)*<h[1-3]\b/i.test(chapter.htmlContent || ""),
        [chapter.htmlContent]
    );

    const deskPaperImgSrc =
        withOpaquePaper && isRealDeskSpread && layout.stageW > 0
            ? themeStyles.isDark
                ? world.darkImage
                : world.image
            : null;

    return (
        <div
            className={`relative h-full w-full ${
                withOpaquePaper ? "overflow-hidden" : ""
            } ${withOpaquePaper && isFramed ? `rounded-[8px] ${themeStyles.surface}` : ""} ${
                isRealDeskSpread ? themeStyles.inkText : ""
            }`}
        >
            {deskPaperImgSrc && (
                <img
                    src={deskPaperImgSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    style={{
                        width: `${layout.stageW}px`,
                        height: `${layout.stageH}px`,
                        left: `${-layout.leafLeft}px`,
                        top: `${-layout.leafTop}px`,
                        maxWidth: "none",
                    }}
                    className="pointer-events-none absolute select-none object-fill"
                />
            )}

            <div
                style={isRealDeskSpread ? world.contentInset : undefined}
                className={
                    isRealDeskSpread
                        ? "absolute flex flex-col"
                        : isFramed
                        ? "relative h-full w-full flex flex-col px-4 py-3 sm:px-8 sm:py-3.5"
                        : "relative flex flex-col h-[calc(100vh-155px)] min-h-[420px]"
                }
            >
                {/* Running Header Separated Cleanly per Left & Right Page */}
                <div
                    className={`${
                        isRealDeskSpread
                            ? "mb-2 text-[9.5px] tracking-[0.18em]"
                            : "mb-3 text-[11px] tracking-widest"
                    } shrink-0 flex items-center justify-between gap-8 font-serif uppercase opacity-65`}
                >
                    <span className="truncate w-[44%] text-left">{bookTitle}</span>
                    <span className="truncate w-[44%] text-right">
                        Ch. {chapter.chapterIndex + 1} • {chapter.title}
                    </span>
                </div>

                {/* Available Height + Integer Line-Height Snapped Viewport */}
                <div ref={stageBoxRef} className="relative flex-1 min-h-0 w-full flex items-start">
                    <div
                        ref={viewportRef}
                        data-reader-viewport=""
                        style={{
                            height: layout.snappedHeight ? `${layout.snappedHeight}px` : "100%",
                            "--book-img-max-h": `${layout.imgMaxHeight}px`,
                        }}
                        className="relative w-full overflow-hidden select-text"
                    >
                        {isFramed && isTwoPage && (
                            <>
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-y-0 left-0 w-1/2 z-10 bg-gradient-to-r from-black/[0.03] via-transparent to-black/[0.07]"
                                />
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-y-0 right-0 w-1/2 z-10 bg-gradient-to-l from-black/[0.03] via-transparent to-black/[0.07]"
                                />
                                <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 z-30 w-10 flex justify-center bg-gradient-to-r from-transparent via-black/[0.08] to-transparent"
                                >
                                    <div className={`w-px h-full border-r opacity-70 ${themeStyles.border}`} />
                                </div>
                            </>
                        )}

                        <ChapterTrack
                            trackRef={trackRef}
                            spread={spread}
                            stride={stride}
                            columns={layout.columns}
                            gap={layout.gap}
                            viewportWidth={layout.viewportWidth}
                            htmlStartsWithHeading={htmlStartsWithHeading}
                            chapter={chapter}
                            fontSize={fontSize}
                            contentFontFamily={contentFontFamily}
                            lineHeightPx={layout.lineHeightPx}
                            isRealDeskSpread={isRealDeskSpread}
                            themeStyles={themeStyles}
                            onPassageMouseUp={onPassageMouseUp}
                            onPassageClick={onPassageClick}
                        />

                        {isTwoPage && spreadIsLast && rightPageEmpty && (
                            <div className="absolute inset-y-0 right-0 w-1/2 pl-8 flex flex-col items-center justify-center p-6 text-center z-20">
                                <div className="flex items-center gap-3 mb-2.5 opacity-60">
                                    <span className="h-px w-8 bg-current opacity-40" />
                                    <span className="font-serif text-xl leading-none">❦</span>
                                    <span className="h-px w-8 bg-current opacity-40" />
                                </div>
                                <p className="text-[10.5px] font-sans uppercase tracking-[0.26em] opacity-65">
                                    End of Chapter {chapter.chapterIndex + 1}
                                </p>
                                {hasNextChapter && (
                                    <>
                                        <span className="mt-3 font-serif text-xs italic opacity-60">
                                            Up next
                                        </span>
                                        <p className="mt-0.5 font-serif text-[17px] font-medium leading-snug max-w-xs line-clamp-2">
                                            {nextChapterTitle}
                                        </p>
                                        <button
                                            type="button"
                                            onClick={onNextTrigger}
                                            className="group relative mt-6 inline-flex min-h-11 items-center gap-3 rounded-full border border-current/30 bg-current/[0.04] px-6 py-2.5 font-serif text-[14.5px] font-medium tracking-[0.04em] shadow-[0_2px_12px_rgba(0,0,0,0.06)] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-current/55 hover:bg-current/[0.09] hover:shadow-[0_10px_22px_-8px_rgba(0,0,0,0.28)] active:translate-y-0 cursor-pointer"
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="pointer-events-none absolute inset-[3px] rounded-full border border-current/15 transition-colors duration-300 group-hover:border-current/30"
                                            />
                                            <span>Continue Reading</span>
                                            <BookNavIcon
                                                variant="arrow"
                                                direction="right"
                                                className="h-4 w-4 opacity-75 transition-transform duration-300 group-hover:translate-x-1 group-hover:opacity-100"
                                            />
                                        </button>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Printed Page Corner Numbers / Framed Controls */}
                {isRealDeskSpread ? (
                    <div className="mt-1 shrink-0 flex items-center justify-between font-serif text-xs opacity-70">
                        <span>{leftPageNum}</span>
                        <span>{rightPageNum}</span>
                    </div>
                ) : (
                    <footer className="mt-3 pt-1 shrink-0 flex items-center justify-between gap-2 font-sans text-xs">
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                disabled={!canGoPrev}
                                onClick={onPrevTrigger}
                                className={`group inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 font-medium transition-all duration-200 ${themeStyles.border} ${themeStyles.hoverItem} hover:-translate-y-px disabled:opacity-30 disabled:pointer-events-none cursor-pointer`}
                            >
                                <BookNavIcon
                                    variant={spreadIsFirst ? "arrow" : "chevron"}
                                    direction="left"
                                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
                                />
                                <span>{spreadIsFirst ? "Prev Chapter" : "Turn Back"}</span>
                            </button>
                            <span className="hidden sm:inline font-serif opacity-70">{leftPageNum}</span>
                        </div>

                        <span className="font-serif text-xs italic tracking-wider opacity-65 tabular-nums">
                            Spread {spread + 1} / {totalSpreadsCount}
                        </span>

                        <div className="flex items-center gap-3">
                            {isTwoPage && isDesktop && (
                                <span className="hidden sm:inline font-serif opacity-70">{rightPageNum}</span>
                            )}
                            <button
                                type="button"
                                disabled={!canGoNext}
                                onClick={onNextTrigger}
                                className={`group inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 font-medium transition-all duration-200 ${themeStyles.border} ${themeStyles.accentText} ${themeStyles.hoverItem} hover:-translate-y-px disabled:opacity-30 disabled:pointer-events-none cursor-pointer`}
                            >
                                <span>{spreadIsLast ? "Next Chapter" : "Turn Page"}</span>
                                <BookNavIcon
                                    variant={spreadIsLast ? "arrow" : "chevron"}
                                    direction="right"
                                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                                />
                            </button>
                        </div>
                    </footer>
                )}
            </div>
        </div>
    );
});

export default function ReaderBookSpread({
    bookTitle,
    chapter,
    fontSize,
    fontClass,
    contentFontFamily,
    themeStyles,
    bookStyle = "classic",
    pageTurnEnabled = true,
    hasPrevChapter,
    hasNextChapter,
    prevChapterId,
    nextChapterId,
    nextChapterTitle,
    afterNextChapterTitle,
    onPrevChapter,
    onNextChapter,
    getCachedChapter,
    prepareChapter,
    onCommitChapterTurn,
    initialAtEnd,
    onClearInitialAtEnd,
    menuOpen,
    tocOpen,
    onPassageMouseUp,
    onPassageClick,
    focusAnnotationId,
    onFocusAnnotationHandled,
}) {
    const uid = useId().replace(/:/g, "");
    const deskStageRef = useRef(null);
    const leafStageRef = useRef(null);
    const stageBoxRef = useRef(null);
    const viewportRef = useRef(null);
    const contentRef = useRef(null);
    const overlayViewportRef = useRef(null);
    const overlayTrackRef = useRef(null);

    // Direct DOM refs for 60-120 FPS page-curl animation with zero per-frame React re-renders
    const revealedWrapRef = useRef(null);
    const flapWrapRef = useRef(null);
    const flapTransformRef = useRef(null);
    const underShadowSvgRef = useRef(null);
    const underShadowGradRef = useRef(null);
    const flapShadowSvgRef = useRef(null);
    const flapShadowGradRef = useRef(null);

    const animRafRef = useRef(null);
    const dragRef = useRef(null);
    const curlMetaRef = useRef(null);
    const spreadMetaCacheRef = useRef(new Map());
    const justCommittedChapterRef = useRef(null);
    const pendingChapterFetchRef = useRef(null);
    const launchChapterCurlRef = useRef(null);
    const prevChapterIdRef = useRef(chapter._id);

    const [spreadIndex, setSpreadIndex] = useState(0);
    // curlMeta only mounts/unmounts curl DOM once per turn
    const [curlMeta, setCurlMeta] = useState(null);
    const [rightPageEmpty, setRightPageEmpty] = useState(false);
    const [layout, setLayout] = useState(() => {
        const isDesk = typeof window !== "undefined" ? window.innerWidth >= 768 : true;
        return {
            leafW: 0,
            leafH: 0,
            stageW: 0,
            stageH: 0,
            leafLeft: 0,
            leafTop: 0,
            viewportWidth: 0,
            snappedHeight: 0,
            lineHeightPx: 0,
            imgMaxHeight: 280,
            totalSpreads: 1,
            isDesktop: isDesk,
            columns: isDesk ? 2 : 1,
            gap: isDesk ? FRAMED_DESKTOP_GAP : MOBILE_GAP,
        };
    });

    const isFramed = bookStyle === "framed";
    const world = BOOK_WORLDS[bookStyle] || BOOK_WORLDS.classic;
    const fontSig = `${fontSize}:${fontClass}:${contentFontFamily || ""}`;
    const layoutSig = `${layout.viewportWidth}:${layout.gap}:${layout.snappedHeight}:${layout.lineHeightPx}:${layout.columns}:${fontSig}:${bookStyle}`;
    const canAnimatePageTurn = pageTurnEnabled && layout.columns === 2 &&
        layout.leafW > 20 && layout.leafH > 20 && layout.viewportWidth > 0;
    const activeCurlMeta = canAnimatePageTurn ? curlMeta : null;

    const cancelAnimation = useCallback(() => {
        if (animRafRef.current) {
            cancelAnimationFrame(animRafRef.current);
            animRafRef.current = null;
        }
    }, []);

    useEffect(() => cancelAnimation, [cancelAnimation]);

    // Invalidate an uncached turn when the reader leaves its source chapter or layout.
    useLayoutEffect(() => () => {
        pendingChapterFetchRef.current = null;
    }, [chapter._id]);

    // Sync spread state when chapter switches directly (TOC / bookmark) vs after a seamless page-curl commit
    useEffect(() => {
        if (prevChapterIdRef.current === chapter._id) return;
        prevChapterIdRef.current = chapter._id;
        const committed = justCommittedChapterRef.current;
        if (committed && committed.chapterId === chapter._id) {
            justCommittedChapterRef.current = null;
            setSpreadIndex(committed.spread);
            if (typeof committed.rightPageEmpty === "boolean") {
                setRightPageEmpty(committed.rightPageEmpty);
            }
            return;
        }

        justCommittedChapterRef.current = null;
        cancelAnimation();
        dragRef.current = null;
        curlMetaRef.current = null;
        setCurlMeta(null);
        setSpreadIndex(0);
    }, [chapter._id, cancelAnimation]);

    // Stop an active curl when its overlay can no longer render.
    useLayoutEffect(() => {
        if (canAnimatePageTurn) return;
        cancelAnimation();
        dragRef.current = null;
        curlMetaRef.current = null;
        const rafId = requestAnimationFrame(() => setCurlMeta(null));
        return () => cancelAnimationFrame(rafId);
    }, [canAnimatePageTurn, cancelAnimation]);

    // Synchronously compute spread count & right-page empty status for an incoming target chapter before first frame paints
    useLayoutEffect(() => {
        const curlMeta = activeCurlMeta;
        curlMetaRef.current = curlMeta;
        if (!curlMeta?.toChapter || !curlMeta.resolveOverlayMeta) return;
        const track = overlayTrackRef.current;
        const vp = overlayViewportRef.current;
        if (!track || !vp || layout.viewportWidth <= 0) return;

        const stride = layout.viewportWidth + layout.gap;
        const totalWidth = track.scrollWidth;
        const totalSpreads = Math.max(1, Math.ceil((totalWidth + layout.gap - 4) / stride));
        const targetSpread = curlMeta.dir === "prev" ? totalSpreads - 1 : 0;

        let computedRightEmpty = false;
        if (layout.columns === 2 && targetSpread >= totalSpreads - 1) {
            const trackLeft = track.getBoundingClientRect().left;
            const nodes = track.querySelectorAll(
                ".reader-prose p, .reader-prose h1, .reader-prose h2, .reader-prose h3, .reader-prose blockquote, .reader-prose img, .reader-prose li, header"
            );
            let maxOffset = 0;
            nodes.forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.width > 0 || r.height > 0) {
                    maxOffset = Math.max(maxOffset, r.right - trackLeft);
                }
            });
            computedRightEmpty =
                maxOffset > 0 && maxOffset <= targetSpread * stride + layout.viewportWidth / 2 + 4;
        }

        spreadMetaCacheRef.current.set(`${curlMeta.toChapter._id}|${layoutSig}`, {
            totalSpreads,
            rightPageEmpty: computedRightEmpty,
        });

        const updated = {
            ...curlMeta,
            to: targetSpread,
            toTotalSpreads: totalSpreads,
            toRightPageEmpty: computedRightEmpty,
            resolveOverlayMeta: false,
        };
        curlMetaRef.current = updated;
        setCurlMeta(updated);
    }, [activeCurlMeta, layout.columns, layout.gap, layout.viewportWidth, layoutSig]);

    // Apply computed fold geometry directly to GPU-accelerated DOM styles & SVG gradients
    const applyCurlToDom = useCallback(
        (dir, tipX, tipY) => {
            const totalW = layout.leafW;
            const height = layout.leafH;
            const geom = computePageCurl({ dir, totalW, height, tipX, tipY });
            if (!geom) return;

            const fadeOpacity = computeCurlShadowOpacity(dir, tipX, totalW);

            if (revealedWrapRef.current) {
                revealedWrapRef.current.style.clipPath = geom.revealedClip;
            }
            if (flapWrapRef.current) {
                flapWrapRef.current.style.clipPath = geom.flapClip;
            }
            if (flapTransformRef.current) {
                flapTransformRef.current.style.transformOrigin = geom.flapOrigin;
                flapTransformRef.current.style.transform = geom.flapTransform;
                flapTransformRef.current.style.boxShadow =
                    fadeOpacity > 0.01
                        ? `0 8px 22px rgba(0, 0, 0, ${(0.2 * fadeOpacity).toFixed(3)})`
                        : "none";
            }

            if (underShadowSvgRef.current) {
                underShadowSvgRef.current.style.opacity = fadeOpacity.toFixed(3);
            }
            if (underShadowGradRef.current) {
                underShadowGradRef.current.setAttribute("x1", geom.underShadowGrad.x1.toFixed(1));
                underShadowGradRef.current.setAttribute("y1", geom.underShadowGrad.y1.toFixed(1));
                underShadowGradRef.current.setAttribute("x2", geom.underShadowGrad.x2.toFixed(1));
                underShadowGradRef.current.setAttribute("y2", geom.underShadowGrad.y2.toFixed(1));
            }
            if (flapShadowSvgRef.current) {
                flapShadowSvgRef.current.style.opacity = fadeOpacity.toFixed(3);
            }
            if (flapShadowGradRef.current) {
                flapShadowGradRef.current.setAttribute("x1", geom.flapHighlightGrad.x1.toFixed(1));
                flapShadowGradRef.current.setAttribute("y1", geom.flapHighlightGrad.y1.toFixed(1));
                flapShadowGradRef.current.setAttribute("x2", geom.flapHighlightGrad.x2.toFixed(1));
                flapShadowGradRef.current.setAttribute("y2", geom.flapHighlightGrad.y2.toFixed(1));
            }
        },
        [layout.leafW, layout.leafH]
    );

    // Drive RAF sweep cleanly once curlMeta commits in the DOM
    const startRafTurn = useCallback(
        ({ dir, to, startTip, durationMs = TURN_ANIM_MS, complete = true }) => {
            cancelAnimation();
            const totalW = layout.leafW;
            const height = layout.leafH;
            if (totalW <= 20 || height <= 20) {
                if (complete) setSpreadIndex(to);
                setCurlMeta(null);
                return;
            }

            let startTime = null;
            const endTip = complete
                ? { x: dir === "next" ? 0 : totalW, y: height }
                : { x: dir === "next" ? totalW : 0, y: height };

            function frame(now) {
                // Wait until React commits the curl overlay DOM nodes & target chapter layout before starting clock
                if (
                    !revealedWrapRef.current ||
                    !flapWrapRef.current ||
                    curlMetaRef.current?.resolveOverlayMeta
                ) {
                    animRafRef.current = requestAnimationFrame(frame);
                    return;
                }
                if (startTime === null) {
                    startTime = now;
                }

                const rawT = Math.min(1, (now - startTime) / durationMs);
                const eased = easeOutCubic(rawT);

                let tip;
                if (startTip) {
                    const x = startTip.x + (endTip.x - startTip.x) * eased;
                    const arch = Math.sin(Math.PI * eased) * (height * 0.08) * (complete ? 1 : 0);
                    const y = startTip.y + (endTip.y - startTip.y) * eased - arch;
                    tip = { x, y };
                } else {
                    const arc = tipAlongTurnArc(0.004 + eased * 0.996, totalW, height);
                    tip = dir === "next" ? arc : { x: totalW - arc.x, y: arc.y };
                }

                applyCurlToDom(dir, tip.x, tip.y);

                if (rawT >= 1) {
                    animRafRef.current = null;
                    const active = curlMetaRef.current;
                    const resolvedTo = active?.to ?? to;
                    const resolvedToChapter = active?.toChapter ?? null;
                    const resolvedRightEmpty = active?.toRightPageEmpty ?? null;
                    const resolvedTotalSpreads = active?.toTotalSpreads ?? null;
                    curlMetaRef.current = null;

                    if (complete) {
                        if (resolvedToChapter) {
                            justCommittedChapterRef.current = {
                                chapterId: resolvedToChapter._id,
                                spread: resolvedTo,
                                rightPageEmpty: resolvedRightEmpty,
                            };
                            onCommitChapterTurn?.(resolvedToChapter._id);
                        }
                        setSpreadIndex(resolvedTo);
                        if (resolvedRightEmpty !== null) {
                            setRightPageEmpty(resolvedRightEmpty);
                        }
                        if (resolvedTotalSpreads !== null) {
                            setLayout((prev) =>
                                prev.totalSpreads === resolvedTotalSpreads
                                    ? prev
                                    : { ...prev, totalSpreads: resolvedTotalSpreads }
                            );
                        }
                    }
                    setCurlMeta(null);
                    return;
                }

                animRafRef.current = requestAnimationFrame(frame);
            }

            animRafRef.current = requestAnimationFrame(frame);
        },
        [applyCurlToDom, cancelAnimation, layout.leafH, layout.leafW, onCommitChapterTurn]
    );

    // Measure full leaf stage dimensions + snap column viewport height cleanly to integer lines
    useEffect(() => {
        const stageBox = stageBoxRef.current;
        const viewport = viewportRef.current;
        const content = contentRef.current;
        const leafEl = leafStageRef.current;
        if (!stageBox || !viewport || !content || !leafEl || curlMeta) return;

        function measure() {
            const leafW = leafEl.clientWidth;
            const leafH = leafEl.clientHeight;
            const deskRect = deskStageRef.current?.getBoundingClientRect();
            const leafRect = leafEl.getBoundingClientRect();
            const stageW = deskRect ? round2(deskRect.width) : 0;
            const stageH = deskRect ? round2(deskRect.height) : 0;
            const leafLeft = deskRect ? round2(leafRect.left - deskRect.left) : 0;
            const leafTop = deskRect ? round2(leafRect.top - deskRect.top) : 0;
            const w = stageBox.clientWidth;
            const availH = stageBox.clientHeight;
            const isDesk = typeof window !== "undefined" ? window.innerWidth >= 768 : true;
            const isReal = !isFramed && isDesk;
            const cols = isDesk ? 2 : 1;
            const rawGap =
                cols === 2
                    ? isFramed
                        ? FRAMED_DESKTOP_GAP
                        : Math.max(48, Math.round(w * 0.074))
                    : MOBILE_GAP;
            const gap = cols === 2 ? rawGap - (rawGap % 2) : MOBILE_GAP;
            const stride = w + gap;

            const effectiveFs = isReal
                ? Math.max(12, Math.round(fontSize * 0.8 * 10) / 10)
                : fontSize;
            const lineHeightPx = Math.round(effectiveFs * (isReal ? 1.56 : 1.75));
            const snappedHeight =
                availH > lineHeightPx * 4
                    ? Math.floor(availH / lineHeightPx) * lineHeightPx
                    : availH;

            const imgMaxHeight =
                snappedHeight > 0 ? Math.max(140, Math.round(snappedHeight * 0.62)) : 280;
            if (w <= 0 || stride <= 0) return;

            const totalWidth = content.scrollWidth;
            const totalSpreads = Math.max(1, Math.ceil((totalWidth + gap - 4) / stride));

            setLayout((prev) => {
                if (
                    prev.leafW === leafW &&
                    prev.leafH === leafH &&
                    prev.stageW === stageW &&
                    prev.stageH === stageH &&
                    prev.leafLeft === leafLeft &&
                    prev.leafTop === leafTop &&
                    prev.viewportWidth === w &&
                    prev.snappedHeight === snappedHeight &&
                    prev.lineHeightPx === lineHeightPx &&
                    prev.imgMaxHeight === imgMaxHeight &&
                    prev.totalSpreads === totalSpreads &&
                    prev.isDesktop === isDesk &&
                    prev.columns === cols &&
                    prev.gap === gap
                ) {
                    return prev;
                }
                return {
                    leafW,
                    leafH,
                    stageW,
                    stageH,
                    leafLeft,
                    leafTop,
                    viewportWidth: w,
                    snappedHeight,
                    lineHeightPx,
                    imgMaxHeight,
                    totalSpreads,
                    isDesktop: isDesk,
                    columns: cols,
                    gap,
                };
            });

            if (cols === layout.columns) {
                if (initialAtEnd) {
                    setSpreadIndex(totalSpreads - 1);
                    onClearInitialAtEnd();
                } else {
                    setSpreadIndex((prev) => Math.min(prev, totalSpreads - 1));
                }
            }

            let computedRightEmpty = false;
            if (cols === 2) {
                const centerX = viewport.getBoundingClientRect().left + w / 2 + 4;
                const nodes = content.querySelectorAll(
                    ".reader-prose p, .reader-prose h1, .reader-prose h2, .reader-prose h3, .reader-prose blockquote, .reader-prose img, .reader-prose li, header"
                );
                let maxRight = 0;
                nodes.forEach((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width > 0 || r.height > 0) {
                        maxRight = Math.max(maxRight, r.right);
                    }
                });
                computedRightEmpty = maxRight > 0 && maxRight <= centerX;
                setRightPageEmpty(computedRightEmpty);
            } else {
                setRightPageEmpty(false);
            }

            if (spreadIndex >= totalSpreads - 1 || totalSpreads === 1) {
                const sig = `${w}:${gap}:${snappedHeight}:${lineHeightPx}:${cols}:${fontSig}:${bookStyle}`;
                spreadMetaCacheRef.current.set(`${chapter._id}|${sig}`, {
                    totalSpreads,
                    rightPageEmpty: computedRightEmpty,
                });
            }
        }

        function scheduleMeasure() {
            return requestAnimationFrame(measure);
        }

        const rafId = scheduleMeasure();
        const observer = new ResizeObserver(scheduleMeasure);
        observer.observe(stageBox);
        window.addEventListener("resize", scheduleMeasure);
        content.addEventListener("load", scheduleMeasure, true);

        return () => {
            cancelAnimationFrame(rafId);
            observer.disconnect();
            window.removeEventListener("resize", scheduleMeasure);
            content.removeEventListener("load", scheduleMeasure, true);
        };
    }, [
        chapter._id,
        fontSize,
        fontSig,
        bookStyle,
        isFramed,
        layout.columns,
        spreadIndex,
        initialAtEnd,
        onClearInitialAtEnd,
        curlMeta,
    ]);

    // Jump directly to the spread containing a target annotation <mark>
    useEffect(() => {
        if (!focusAnnotationId || !contentRef.current || layout.viewportWidth <= 0) return;

        const rafId = requestAnimationFrame(() => {
            const content = contentRef.current;
            if (!content) return;
            const safeId = CSS.escape(focusAnnotationId);
            const mark = content.querySelector(`mark[data-annotation-id="${safeId}"]`);
            if (!mark) {
                onFocusAnnotationHandled?.();
                return;
            }
            const strideVal = layout.viewportWidth + layout.gap;
            const rawLeft = mark.getBoundingClientRect().left - content.getBoundingClientRect().left;
            const targetSpread = Math.min(
                layout.totalSpreads - 1,
                Math.max(0, Math.floor(Math.max(0, rawLeft + 2) / strideVal))
            );
            cancelAnimation();
            setCurlMeta(null);
            setSpreadIndex(targetSpread);
            onFocusAnnotationHandled?.();
        });

        return () => cancelAnimationFrame(rafId);
    }, [
        focusAnnotationId,
        layout.viewportWidth,
        layout.gap,
        layout.totalSpreads,
        chapter._id,
        onFocusAnnotationHandled,
        cancelAnimation,
    ]);

    const isTwoPage = layout.columns === 2;
    const isDesktop = layout.isDesktop;
    const isRealDeskSpread = !isFramed && isDesktop;
    const isFirstSpread = spreadIndex === 0;
    const isLastSpread = spreadIndex >= layout.totalSpreads - 1;
    const canGoPrev = !isFirstSpread || hasPrevChapter;
    const canGoNext = !isLastSpread || hasNextChapter;

    const buildCurlMeta = useCallback(
        ({ dir, from, to, toChapter = null, initialTip }) => {
            if (!toChapter) {
                return { dir, from, to, toChapter: null, initialTip, resolveOverlayMeta: false };
            }
            const cachedMeta = spreadMetaCacheRef.current.get(`${toChapter._id}|${layoutSig}`);
            if (cachedMeta) {
                return {
                    dir,
                    from,
                    to: dir === "prev" ? cachedMeta.totalSpreads - 1 : 0,
                    toChapter,
                    toTotalSpreads: cachedMeta.totalSpreads,
                    toRightPageEmpty: cachedMeta.rightPageEmpty,
                    initialTip,
                    resolveOverlayMeta: false,
                };
            }
            return {
                dir,
                from,
                to: 0,
                toChapter,
                toTotalSpreads: null,
                toRightPageEmpty: null,
                initialTip,
                resolveOverlayMeta: true,
            };
        },
        [layoutSig]
    );

    const launchCurl = useCallback(
        ({ dir, to, toChapter = null, startTip = null, durationMs = TURN_ANIM_MS, complete = true }) => {
            const arc = tipAlongTurnArc(0.004, layout.leafW, layout.leafH);
            const fallbackTip = dir === "next" ? arc : { x: layout.leafW - arc.x, y: arc.y };
            const meta = buildCurlMeta({
                dir,
                from: spreadIndex,
                to,
                toChapter,
                initialTip: startTip || fallbackTip,
            });
            curlMetaRef.current = meta;
            setCurlMeta(meta);
            startRafTurn({
                dir,
                to: meta.to,
                startTip: startTip || undefined,
                durationMs,
                complete,
            });
        },
        [buildCurlMeta, layout.leafH, layout.leafW, spreadIndex, startRafTurn]
    );

    useLayoutEffect(() => {
        launchChapterCurlRef.current = canAnimatePageTurn ? launchCurl : null;
    }, [canAnimatePageTurn, launchCurl]);

    const triggerTurn = useCallback(
        (dir) => {
            if (dragRef.current || animRafRef.current || pendingChapterFetchRef.current) return;

            const isPrev = dir === "prev";
            const canTurnInChapter = isPrev ? spreadIndex > 0 : spreadIndex < layout.totalSpreads - 1;

            if (canTurnInChapter) {
                const targetSpread = isPrev ? spreadIndex - 1 : spreadIndex + 1;
                if (!canAnimatePageTurn) {
                    setSpreadIndex(targetSpread);
                    return;
                }
                launchCurl({ dir, to: targetSpread });
                return;
            }

            const targetId = isPrev ? prevChapterId : nextChapterId;
            if (!targetId) return;

            const navigateChapter = isPrev ? onPrevChapter : onNextChapter;
            if (!canAnimatePageTurn) {
                navigateChapter();
                return;
            }

            const syncTarget = getCachedChapter?.(targetId);
            if (syncTarget) {
                launchCurl({ dir, to: 0, toChapter: syncTarget });
                return;
            }

            if (!prepareChapter) {
                navigateChapter();
                return;
            }

            const pendingTurn = {};
            pendingChapterFetchRef.current = pendingTurn;
            prepareChapter(targetId)
                .catch(() => null)
                .then((loaded) => {
                    if (pendingChapterFetchRef.current !== pendingTurn) return;
                    pendingChapterFetchRef.current = null;
                    const launchChapterCurl = launchChapterCurlRef.current;
                    if (loaded && launchChapterCurl) {
                        launchChapterCurl({ dir, to: 0, toChapter: loaded });
                    } else {
                        navigateChapter();
                    }
                });
        },
        [
            canAnimatePageTurn,
            getCachedChapter,
            launchCurl,
            layout.totalSpreads,
            nextChapterId,
            onNextChapter,
            onPrevChapter,
            prepareChapter,
            prevChapterId,
            spreadIndex,
        ]
    );

    const handlePrevTrigger = useCallback(() => triggerTurn("prev"), [triggerTurn]);
    const handleNextTrigger = useCallback(() => triggerTurn("next"), [triggerTurn]);

    // Interactive mouse/touch edge drag-to-peel (including cached cross-chapter edges)
    function handleEdgePointerDown(dir, e) {
        if (
            e.button !== 0 ||
            !isTwoPage ||
            layout.leafW <= 20 ||
            animRafRef.current ||
            pendingChapterFetchRef.current
        ) {
            return;
        }
        const canTurnInChapter =
            dir === "next" ? spreadIndex < layout.totalSpreads - 1 : spreadIndex > 0;
        const targetChapId = dir === "next" ? nextChapterId : prevChapterId;

        if (!canAnimatePageTurn) {
            if (canTurnInChapter || targetChapId) triggerTurn(dir);
            return;
        }

        let targetChapter = null;
        if (!canTurnInChapter) {
            if (!targetChapId) return;
            targetChapter = getCachedChapter?.(targetChapId) || null;
            if (!targetChapter) {
                triggerTurn(dir);
                return;
            }
        }

        e.preventDefault();
        cancelAnimation();
        e.currentTarget.setPointerCapture(e.pointerId);

        const targetIdx = canTurnInChapter
            ? dir === "next"
                ? spreadIndex + 1
                : spreadIndex - 1
            : 0;
        dragRef.current = {
            dir,
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            moved: false,
            from: spreadIndex,
            to: targetIdx,
            toChapter: targetChapter,
            lastTip: null,
        };
    }

    function handleEdgePointerMove(e) {
        const drag = dragRef.current;
        if (!drag || e.pointerId !== drag.pointerId || !leafStageRef.current) return;

        if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) <= 5) {
            return;
        }

        const rect = leafStageRef.current.getBoundingClientRect();
        const rawX = e.clientX - rect.left;
        const rawY = e.clientY - rect.top;
        const clamped = clampInteractiveTip(drag.dir, rawX, rawY, layout.leafW, layout.leafH);
        drag.lastTip = clamped;

        if (!drag.moved) {
            drag.moved = true;
            const meta = buildCurlMeta({
                dir: drag.dir,
                from: drag.from,
                to: drag.to,
                toChapter: drag.toChapter,
                initialTip: clamped,
            });
            curlMetaRef.current = meta;
            setCurlMeta(meta);
            return;
        }

        applyCurlToDom(drag.dir, clamped.x, clamped.y);
    }

    function handleEdgePointerUp(e) {
        const drag = dragRef.current;
        if (!drag || e.pointerId !== drag.pointerId) return;
        dragRef.current = null;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }

        if (!drag.moved) {
            launchCurl({ dir: drag.dir, to: drag.to, toChapter: drag.toChapter });
            return;
        }

        const clamped = drag.lastTip || { x: layout.leafW / 2, y: layout.leafH };
        const passedMidline =
            drag.dir === "next" ? clamped.x < layout.leafW * 0.62 : clamped.x > layout.leafW * 0.38;

        startRafTurn({
            dir: drag.dir,
            to: drag.to,
            startTip: clamped,
            durationMs: passedMidline ? 320 : 220,
            complete: passedMidline,
        });
    }

    // Keyboard arrow page turning
    useEffect(() => {
        function handleKeyDown(e) {
            if (tocOpen || menuOpen || activeCurlMeta || animRafRef.current) return;
            if (e.key === "ArrowLeft") {
                triggerTurn("prev");
            } else if (e.key === "ArrowRight") {
                triggerTurn("next");
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [tocOpen, menuOpen, activeCurlMeta, triggerTurn]);

    const initialFoldGeometry = useMemo(() => {
        if (!activeCurlMeta || !isTwoPage || layout.leafW <= 10) return null;
        return computePageCurl({
            dir: activeCurlMeta.dir,
            totalW: layout.leafW,
            height: layout.leafH,
            tipX: activeCurlMeta.initialTip.x,
            tipY: activeCurlMeta.initialTip.y,
        });
    }, [activeCurlMeta, isTwoPage, layout.leafW, layout.leafH]);

    const initialShadowOpacity = activeCurlMeta
        ? computeCurlShadowOpacity(activeCurlMeta.dir, activeCurlMeta.initialTip.x, layout.leafW)
        : 0;

    const halfW = layout.leafW / 2;

    const sharedSpreadProps = useMemo(
        () => ({
            bookTitle,
            chapter,
            layout,
            fontSize,
            contentFontFamily,
            isFramed,
            isDesktop,
            isRealDeskSpread,
            world,
            themeStyles,
            rightPageEmpty,
            hasNextChapter,
            nextChapterTitle,
            canGoPrev,
            canGoNext,
            onPrevTrigger: handlePrevTrigger,
            onNextTrigger: handleNextTrigger,
            onPassageMouseUp,
            onPassageClick,
        }),
        [
            bookTitle,
            canGoNext,
            canGoPrev,
            chapter,
            contentFontFamily,
            fontSize,
            handleNextTrigger,
            handlePrevTrigger,
            hasNextChapter,
            isDesktop,
            isFramed,
            isRealDeskSpread,
            layout,
            nextChapterTitle,
            onPassageClick,
            onPassageMouseUp,
            rightPageEmpty,
            themeStyles,
            world,
        ]
    );

    const overlaySpreadProps = useMemo(() => {
        if (!activeCurlMeta?.toChapter) return sharedSpreadProps;
        const isPrevTarget = activeCurlMeta.dir === "prev";
        return {
            ...sharedSpreadProps,
            chapter: activeCurlMeta.toChapter,
            totalSpreadsOverride: activeCurlMeta.toTotalSpreads ?? undefined,
            rightPageEmpty: activeCurlMeta.toRightPageEmpty ?? false,
            hasNextChapter: isPrevTarget ? true : Boolean(afterNextChapterTitle),
            nextChapterTitle: isPrevTarget ? chapter.title : afterNextChapterTitle || "",
            canGoPrev: isPrevTarget ? Boolean(prevChapterId) : true,
            canGoNext: isPrevTarget ? true : Boolean(afterNextChapterTitle),
        };
    }, [afterNextChapterTitle, chapter.title, activeCurlMeta, prevChapterId, sharedSpreadProps]);

    const outerWrapperClass = isRealDeskSpread
        ? `relative w-full h-[calc(100vh-65px)] overflow-hidden select-none flex items-center justify-center ${world.stageBg}`
        : "w-full px-2 sm:px-3 pt-1.5 pb-6 select-none";

    const leafContent = (
        <div
            ref={leafStageRef}
            style={isRealDeskSpread ? world.leafBox : undefined}
            className={
                isRealDeskSpread
                    ? "absolute z-10"
                    : isFramed
                    ? `relative h-[calc(100vh-140px)] min-h-[480px] rounded-[14px] border-y border-x-[6px] border-double shadow-inner ${themeStyles.surface} ${themeStyles.border}`
                    : "relative"
            }
        >
            {/* Base Spread (Stationary Current Spread) */}
            <SpreadLeafFace
                {...sharedSpreadProps}
                trackRef={contentRef}
                stageBoxRef={stageBoxRef}
                viewportRef={viewportRef}
                spread={spreadIndex}
                withOpaquePaper={false}
            />

            {/* GPU-Composited Diagonal Paper Peel Layers (Ref-updated at 60-120fps) */}
            {activeCurlMeta && initialFoldGeometry && (
                <>
                    {/* 1. Revealed Underlying Page Half inside Peeled Polygon */}
                    <div
                        ref={revealedWrapRef}
                        style={{
                            clipPath: initialFoldGeometry.revealedClip,
                            willChange: "clip-path",
                        }}
                        className="pointer-events-none absolute inset-0 z-20"
                    >
                        <SpreadLeafFace
                            {...overlaySpreadProps}
                            trackRef={activeCurlMeta.toChapter ? overlayTrackRef : undefined}
                            viewportRef={activeCurlMeta.toChapter ? overlayViewportRef : undefined}
                            spread={activeCurlMeta.to}
                            withOpaquePaper
                        />

                        <svg
                            ref={underShadowSvgRef}
                            aria-hidden="true"
                            viewBox={`0 0 ${layout.leafW} ${layout.leafH}`}
                            style={{ opacity: initialShadowOpacity }}
                            className="pointer-events-none absolute inset-0 h-full w-full"
                        >
                            <defs>
                                <linearGradient
                                    ref={underShadowGradRef}
                                    id={`under-shadow-${uid}`}
                                    gradientUnits="userSpaceOnUse"
                                    x1={initialFoldGeometry.underShadowGrad.x1}
                                    y1={initialFoldGeometry.underShadowGrad.y1}
                                    x2={initialFoldGeometry.underShadowGrad.x2}
                                    y2={initialFoldGeometry.underShadowGrad.y2}
                                >
                                    <stop offset="0%" stopColor="#000000" stopOpacity="0.34" />
                                    <stop offset="45%" stopColor="#000000" stopOpacity="0.11" />
                                    <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                                </linearGradient>
                            </defs>
                            <rect
                                width={layout.leafW}
                                height={layout.leafH}
                                fill={`url(#under-shadow-${uid})`}
                            />
                        </svg>
                    </div>

                    {/* 2. Turned-Over Flap Sheet Carrying Destination Page */}
                    <div
                        ref={flapWrapRef}
                        style={{
                            clipPath: initialFoldGeometry.flapClip,
                            willChange: "clip-path",
                        }}
                        className="pointer-events-none absolute inset-0 z-30"
                    >
                        <div
                            ref={flapTransformRef}
                            style={{
                                width: `${halfW}px`,
                                height: `${layout.leafH}px`,
                                transformOrigin: initialFoldGeometry.flapOrigin,
                                transform: initialFoldGeometry.flapTransform,
                                boxShadow:
                                    initialShadowOpacity > 0.01
                                        ? `0 8px 22px rgba(0, 0, 0, ${(
                                              0.2 * initialShadowOpacity
                                          ).toFixed(3)})`
                                        : "none",
                                willChange: "transform",
                            }}
                            className="relative overflow-hidden"
                        >
                            <div
                                style={{
                                    width: `${layout.leafW}px`,
                                    height: `${layout.leafH}px`,
                                    marginLeft: activeCurlMeta.dir === "next" ? "0px" : `-${halfW}px`,
                                }}
                            >
                                <SpreadLeafFace
                                    {...overlaySpreadProps}
                                    spread={activeCurlMeta.to}
                                    withOpaquePaper
                                />
                            </div>
                        </div>

                        {/* Soft Natural Fold-Crease Gradient (Never White Bar; Dissolves at Settle) */}
                        <svg
                            ref={flapShadowSvgRef}
                            aria-hidden="true"
                            viewBox={`0 0 ${layout.leafW} ${layout.leafH}`}
                            style={{ opacity: initialShadowOpacity }}
                            className="pointer-events-none absolute inset-0 h-full w-full"
                        >
                            <defs>
                                <linearGradient
                                    ref={flapShadowGradRef}
                                    id={`flap-ridge-${uid}`}
                                    gradientUnits="userSpaceOnUse"
                                    x1={initialFoldGeometry.flapHighlightGrad.x1}
                                    y1={initialFoldGeometry.flapHighlightGrad.y1}
                                    x2={initialFoldGeometry.flapHighlightGrad.x2}
                                    y2={initialFoldGeometry.flapHighlightGrad.y2}
                                >
                                    <stop
                                        offset="0%"
                                        stopColor="#000000"
                                        stopOpacity={themeStyles.isDark ? "0.34" : "0.14"}
                                    />
                                    <stop
                                        offset="35%"
                                        stopColor={themeStyles.isDark ? "#000000" : "#FFF8EA"}
                                        stopOpacity={themeStyles.isDark ? "0.12" : "0.06"}
                                    />
                                    <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                                </linearGradient>
                            </defs>
                            <rect
                                width={layout.leafW}
                                height={layout.leafH}
                                fill={`url(#flap-ridge-${uid})`}
                            />
                        </svg>
                    </div>
                </>
            )}

            {/* Outer Margin Grab-or-Click Turn Zones (Zero React Overhead on Hover) */}
            {isDesktop && isTwoPage && canGoPrev && (
                <div
                    role="button"
                    tabIndex={-1}
                    aria-label={isFirstSpread ? "Previous chapter" : "Turn page back (drag or click)"}
                    onPointerDown={(e) => handleEdgePointerDown("prev", e)}
                    onPointerMove={handleEdgePointerMove}
                    onPointerUp={handleEdgePointerUp}
                    onPointerCancel={handleEdgePointerUp}
                    className={`group absolute inset-y-0 left-0 w-10 sm:w-14 z-40 flex items-center justify-start pl-1.5 ${
                        pageTurnEnabled ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                    }`}
                >
                    <span
                        className={`h-11 w-8 rounded-full border backdrop-blur-md flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.22)] opacity-0 group-hover:opacity-95 group-hover:scale-105 transition-all duration-200 ${themeStyles.surface} ${themeStyles.border}`}
                    >
                        <BookNavIcon variant="chevron" direction="left" className="h-4 w-4 opacity-80" />
                    </span>
                </div>
            )}

            {isDesktop && isTwoPage && canGoNext && (
                <div
                    role="button"
                    tabIndex={-1}
                    aria-label={isLastSpread ? "Next chapter" : "Turn page forward (drag or click)"}
                    onPointerDown={(e) => handleEdgePointerDown("next", e)}
                    onPointerMove={handleEdgePointerMove}
                    onPointerUp={handleEdgePointerUp}
                    onPointerCancel={handleEdgePointerUp}
                    className={`group absolute inset-y-0 right-0 w-10 sm:w-14 z-40 flex items-center justify-end pr-1.5 ${
                        pageTurnEnabled ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                    }`}
                >
                    <span
                        className={`h-11 w-8 rounded-full border backdrop-blur-md flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.22)] opacity-0 group-hover:opacity-95 group-hover:scale-105 transition-all duration-200 ${themeStyles.surface} ${themeStyles.border}`}
                    >
                        <BookNavIcon variant="chevron" direction="right" className="h-4 w-4 opacity-80" />
                    </span>
                </div>
            )}
        </div>
    );

    return (
        <div className={outerWrapperClass}>
            {/* Stage Container: Original Black-Bound Framed Book | Full-Viewport Desk Book | Mobile Leaf */}
            <div
                ref={deskStageRef}
                className={
                    isFramed
                        ? "mx-auto w-full"
                        : isDesktop
                        ? "relative mx-auto overflow-visible shadow-[0_24px_70px_-10px_rgba(0,0,0,0.85)]"
                        : `relative mx-auto w-full rounded-r-2xl rounded-l-md border border-l-[10px] shadow-xl p-4 ${
                              themeStyles.isDark ? `${themeStyles.surface} ${themeStyles.border}` : world.mobileCard
                          }`
                }
                style={
                    isRealDeskSpread
                        ? {
                              width: "100%",
                              height: "min(calc(100vh - 66px), calc(100vw / 1.48))",
                          }
                        : undefined
                }
            >
                {/* Original Clean Framed Book (Matte Black Hardcover & Charcoal Ribbon) */}
                {isFramed && (
                    <div className="relative rounded-[22px] p-2 sm:p-2.5 shadow-[0_26px_65px_-15px_rgba(0,0,0,0.65)] bg-gradient-to-b from-[#232529] via-[#141518] to-[#08090B] ring-1 ring-white/10">
                        <div
                            aria-hidden="true"
                            className="bookmark-ribbon pointer-events-none absolute -bottom-5 left-1/2 translate-x-4 w-4 h-7 shadow-md z-10 bg-gradient-to-b from-[#3B3F47] to-[#1D2025]"
                        />
                        {leafContent}
                    </div>
                )}

                {/* Real Desk Open Book Stage & Mobile Card */}
                {!isFramed && (
                    <>
                        {!isDesktop && (
                            <div
                                aria-hidden="true"
                                className={`bookmark-ribbon pointer-events-none absolute -bottom-4 right-8 w-3.5 h-6 shadow ${world.mobileRibbon}`}
                            />
                        )}

                        {isDesktop && (
                            <>
                                <img
                                    src={themeStyles.isDark ? world.darkImage : world.image}
                                    alt={world.alt}
                                    draggable={false}
                                    className="pointer-events-none absolute inset-0 h-full w-full object-fill transition duration-300"
                                />

                                {world.ornateCorners && (
                                    <div
                                        className={`pointer-events-none transition duration-300 ${
                                            themeStyles.isDark ? "opacity-50" : "opacity-95"
                                        }`}
                                    >
                                        <OrnateCornerClasp positionClass="top-[2.8%] left-[2.8%]" />
                                        <OrnateCornerClasp positionClass="top-[2.8%] right-[2.8%] scale-x-[-1]" />
                                        <OrnateCornerClasp positionClass="bottom-[6.0%] left-[2.8%] scale-y-[-1]" />
                                        <OrnateCornerClasp positionClass="bottom-[6.0%] right-[2.8%] scale-x-[-1] scale-y-[-1]" />
                                    </div>
                                )}
                            </>
                        )}

                        {leafContent}
                    </>
                )}
            </div>

            {/* Real Desk Mode: Slim Floating Navigation Dock on Bottom Desk Rim */}
            {isRealDeskSpread && (
                <div
                    className={`absolute bottom-1.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 rounded-full border px-1.5 py-1 text-[11.5px] font-sans backdrop-blur-md shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/10 opacity-85 hover:opacity-100 transition-all duration-300 ${themeStyles.surface} ${themeStyles.border}`}
                >
                    <button
                        type="button"
                        disabled={!canGoPrev}
                        onClick={handlePrevTrigger}
                        className={`group inline-flex min-h-7 items-center gap-1.5 rounded-full px-3 font-medium tracking-wide transition-all duration-200 ${themeStyles.hoverItem} active:scale-[0.98] disabled:opacity-30 disabled:pointer-events-none cursor-pointer`}
                    >
                        <BookNavIcon
                            variant={isFirstSpread ? "arrow" : "chevron"}
                            direction="left"
                            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
                        />
                        <span>{isFirstSpread ? "Prev Chapter" : "Turn Back"}</span>
                    </button>
                    <span aria-hidden="true" className="h-3.5 w-px bg-current/15" />
                    <span className={`px-2.5 font-serif text-[11.5px] italic tracking-wider tabular-nums ${themeStyles.muted}`}>
                        {spreadIndex + 1} / {layout.totalSpreads}
                    </span>
                    <span aria-hidden="true" className="h-3.5 w-px bg-current/15" />
                    <button
                        type="button"
                        disabled={!canGoNext}
                        onClick={handleNextTrigger}
                        className={`group inline-flex min-h-7 items-center gap-1.5 rounded-full px-3 font-medium tracking-wide transition-all duration-200 ${themeStyles.accentText} ${themeStyles.hoverItem} active:scale-[0.98] disabled:opacity-30 disabled:pointer-events-none cursor-pointer`}
                    >
                        <span>{isLastSpread ? "Next Chapter" : "Turn Page"}</span>
                        <BookNavIcon
                            variant={isLastSpread ? "arrow" : "chevron"}
                            direction="right"
                            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                        />
                    </button>
                </div>
            )}
        </div>
    );
}
