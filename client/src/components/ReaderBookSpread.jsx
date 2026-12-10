import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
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
        paperLight: { center: "#EEE1C6", spine: "#C4AC85", edge: "#DFCFAF" },
        paperDark: { center: "#232428", spine: "#18191D", edge: "#1E1F23" },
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
        paperLight: { center: "#E9CD98", spine: "#C09C66", edge: "#D8B97F" },
        paperDark: { center: "#202125", spine: "#16171B", edge: "#1C1D21" },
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
        paperLight: { center: "#EAE8D8", spine: "#C5C0AA", edge: "#DEDBC9" },
        paperDark: { center: "#242529", spine: "#1A1B1F", edge: "#1F2024" },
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
        paperLight: { center: "#E8E8E2", spine: "#C4C0B1", edge: "#DCDCD4" },
        paperDark: { center: "#242529", spine: "#1A1B1F", edge: "#1F2024" },
        ornateCorners: false,
    },
};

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

function getPaperPageBackground(world, isDark) {
    const p = isDark ? world.paperDark : world.paperLight;
    return `linear-gradient(90deg, ${p.edge} 0%, ${p.center} 9%, ${p.center} 42%, ${p.spine} 50%, ${p.center} 58%, ${p.center} 91%, ${p.edge} 100%)`;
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
    hasNextChapter,
    nextChapterTitle,
    onNextChapter,
    canGoPrev,
    canGoNext,
    onPrevTrigger,
    onNextTrigger,
    onPassageMouseUp,
    onPassageClick,
    htmlStartsWithHeading,
}) {
    const isTwoPage = layout.columns === 2;
    const stride = layout.viewportWidth + layout.gap;
    const leftPageNum = isTwoPage ? spread * 2 + 1 : spread + 1;
    const rightPageNum = spread * 2 + 2;
    const spreadIsFirst = spread === 0;
    const spreadIsLast = spread >= layout.totalSpreads - 1;

    const surfaceStyle =
        withOpaquePaper && !isFramed
            ? { backgroundImage: getPaperPageBackground(world, themeStyles.isDark) }
            : undefined;

    return (
        <div
            style={surfaceStyle}
            className={`relative h-full w-full ${
                withOpaquePaper && isFramed ? `rounded-[10px] ${themeStyles.surface}` : ""
            } ${isRealDeskSpread ? themeStyles.inkText : ""}`}
        >
            {withOpaquePaper && isTwoPage && (
                <>
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 bg-gradient-to-r from-transparent via-black/15 to-transparent"
                    />
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-black/10"
                    />
                </>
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
                                <span className="font-serif text-2xl mb-2 opacity-70">❦</span>
                                <p className="text-xs font-sans uppercase tracking-widest opacity-70">
                                    End of Chapter {chapter.chapterIndex + 1}
                                </p>
                                {hasNextChapter && (
                                    <>
                                        <p className="mt-2 font-serif text-base font-medium max-w-xs line-clamp-2">
                                            Up next: {nextChapterTitle}
                                        </p>
                                        <button
                                            type="button"
                                            onClick={onNextChapter}
                                            className="mt-5 min-h-11 rounded-control bg-forest px-5 text-sm font-medium text-white transition hover:bg-forest-hover shadow-sm font-sans cursor-pointer"
                                        >
                                            Continue Reading →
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
                                className={`min-h-10 rounded-control px-3 font-medium transition ${themeStyles.hoverItem} disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer`}
                            >
                                {spreadIsFirst ? "← Prev Chapter" : "‹ Turn Back"}
                            </button>
                            <span className="hidden sm:inline font-serif opacity-70">{leftPageNum}</span>
                        </div>

                        <span className="text-[11px] tracking-wide opacity-60">
                            Spread {spread + 1} / {layout.totalSpreads}
                        </span>

                        <div className="flex items-center gap-3">
                            {isTwoPage && isDesktop && (
                                <span className="hidden sm:inline font-serif opacity-70">{rightPageNum}</span>
                            )}
                            <button
                                type="button"
                                disabled={!canGoNext}
                                onClick={onNextTrigger}
                                className={`min-h-10 rounded-control px-3 font-medium transition ${themeStyles.accentText} ${themeStyles.hoverItem} disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer`}
                            >
                                {spreadIsLast ? "Next Chapter →" : "Turn Page ›"}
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
    hasPrevChapter,
    hasNextChapter,
    nextChapterTitle,
    onPrevChapter,
    onNextChapter,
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
    const leafStageRef = useRef(null);
    const stageBoxRef = useRef(null);
    const viewportRef = useRef(null);
    const contentRef = useRef(null);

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

    const [spreadIndex, setSpreadIndex] = useState(0);
    // curlMeta only mounts/unmounts curl DOM once per turn: { dir, from, to, initialTip }
    const [curlMeta, setCurlMeta] = useState(null);
    const [rightPageEmpty, setRightPageEmpty] = useState(false);
    const [layout, setLayout] = useState(() => {
        const isDesk = typeof window !== "undefined" ? window.innerWidth >= 768 : true;
        return {
            leafW: 0,
            leafH: 0,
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
    const htmlStartsWithHeading = /^\s*(?:<div[^>]*>\s*)*<h[1-3]\b/i.test(
        chapter.htmlContent || ""
    );
    const fontSig = `${fontSize}:${fontClass}:${contentFontFamily || ""}`;

    const cancelAnimation = useCallback(() => {
        if (animRafRef.current) {
            cancelAnimationFrame(animRafRef.current);
            animRafRef.current = null;
        }
    }, []);

    useEffect(() => cancelAnimation, [cancelAnimation]);

    // Apply computed fold geometry directly to GPU-accelerated DOM styles & SVG gradients
    const applyCurlToDom = useCallback(
        (dir, tipX, tipY) => {
            const totalW = layout.leafW;
            const height = layout.leafH;
            const geom = computePageCurl({ dir, totalW, height, tipX, tipY });
            if (!geom) return;

            if (revealedWrapRef.current) {
                revealedWrapRef.current.style.clipPath = geom.revealedClip;
            }
            if (flapWrapRef.current) {
                flapWrapRef.current.style.clipPath = geom.flapClip;
            }
            if (flapTransformRef.current) {
                flapTransformRef.current.style.transformOrigin = geom.flapOrigin;
                flapTransformRef.current.style.transform = geom.flapTransform;
            }

            // Smoothly dissolve fold shadows in the last 18% of travel so settling never snaps
            const distRemaining = dir === "next" ? tipX : totalW - tipX;
            const fadeOpacity = Math.min(1, Math.max(0, distRemaining / Math.max(1, totalW * 0.16)));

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

    // Drive RAF sweep cleanly once curlMeta mounts or animates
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

            const startTime = performance.now();
            const endTip = complete
                ? { x: dir === "next" ? 0 : totalW, y: height }
                : { x: dir === "next" ? totalW : 0, y: height };

            function frame(now) {
                const rawT = Math.min(1, (now - startTime) / durationMs);
                const eased = easeOutCubic(rawT);

                let tip;
                if (startTip) {
                    const x = startTip.x + (endTip.x - startTip.x) * eased;
                    const arch = Math.sin(Math.PI * eased) * (height * 0.08) * (complete ? 1 : 0);
                    const y = startTip.y + (endTip.y - startTip.y) * eased - arch;
                    tip = { x, y };
                } else {
                    const arc = tipAlongTurnArc(eased, totalW, height);
                    tip = dir === "next" ? arc : { x: totalW - arc.x, y: arc.y };
                }

                applyCurlToDom(dir, tip.x, tip.y);

                if (rawT >= 1) {
                    animRafRef.current = null;
                    if (complete) {
                        setSpreadIndex(to);
                    }
                    setCurlMeta(null);
                    return;
                }

                animRafRef.current = requestAnimationFrame(frame);
            }

            animRafRef.current = requestAnimationFrame(frame);
        },
        [applyCurlToDom, cancelAnimation, layout.leafH, layout.leafW]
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
                setRightPageEmpty(maxRight > 0 && maxRight <= centerX);
            } else {
                setRightPageEmpty(false);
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

    const triggerTurn = useCallback(
        (dir) => {
            if (dragRef.current || animRafRef.current) return;

            if (dir === "prev") {
                if (spreadIndex > 0) {
                    if (!isTwoPage || layout.leafW <= 20) {
                        setSpreadIndex((s) => s - 1);
                        return;
                    }
                    const arc = tipAlongTurnArc(0.02, layout.leafW, layout.leafH);
                    const startTip = { x: layout.leafW - arc.x, y: arc.y };
                    const to = spreadIndex - 1;
                    setCurlMeta({ dir: "prev", from: spreadIndex, to, initialTip: startTip });
                    startRafTurn({ dir: "prev", to, durationMs: TURN_ANIM_MS, complete: true });
                } else if (hasPrevChapter) {
                    onPrevChapter();
                }
            } else {
                if (spreadIndex < layout.totalSpreads - 1) {
                    if (!isTwoPage || layout.leafW <= 20) {
                        setSpreadIndex((s) => s + 1);
                        return;
                    }
                    const startTip = tipAlongTurnArc(0.02, layout.leafW, layout.leafH);
                    const to = spreadIndex + 1;
                    setCurlMeta({ dir: "next", from: spreadIndex, to, initialTip: startTip });
                    startRafTurn({ dir: "next", to, durationMs: TURN_ANIM_MS, complete: true });
                } else if (hasNextChapter) {
                    onNextChapter();
                }
            }
        },
        [
            hasNextChapter,
            hasPrevChapter,
            isTwoPage,
            layout.leafH,
            layout.leafW,
            layout.totalSpreads,
            onNextChapter,
            onPrevChapter,
            spreadIndex,
            startRafTurn,
        ]
    );

    const handlePrevTrigger = useCallback(() => triggerTurn("prev"), [triggerTurn]);
    const handleNextTrigger = useCallback(() => triggerTurn("next"), [triggerTurn]);

    // Interactive mouse/touch edge drag-to-peel with zero React re-renders during drag
    function handleEdgePointerDown(dir, e) {
        if (e.button !== 0 || !isTwoPage || layout.leafW <= 20 || animRafRef.current) return;
        const canTurnInChapter =
            dir === "next" ? spreadIndex < layout.totalSpreads - 1 : spreadIndex > 0;
        const canSwitchChapter = dir === "next" ? hasNextChapter : hasPrevChapter;

        if (!canTurnInChapter) {
            if (canSwitchChapter) triggerTurn(dir);
            return;
        }

        e.preventDefault();
        cancelAnimation();
        e.currentTarget.setPointerCapture(e.pointerId);

        const targetIdx = dir === "next" ? spreadIndex + 1 : spreadIndex - 1;
        dragRef.current = {
            dir,
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            moved: false,
            from: spreadIndex,
            to: targetIdx,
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
            setCurlMeta({
                dir: drag.dir,
                from: drag.from,
                to: drag.to,
                initialTip: clamped,
            });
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
            const arc = tipAlongTurnArc(0.02, layout.leafW, layout.leafH);
            const startTip = drag.dir === "next" ? arc : { x: layout.leafW - arc.x, y: arc.y };
            setCurlMeta({ dir: drag.dir, from: drag.from, to: drag.to, initialTip: startTip });
            startRafTurn({
                dir: drag.dir,
                to: drag.to,
                durationMs: TURN_ANIM_MS,
                complete: true,
            });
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
            if (tocOpen || menuOpen || curlMeta || animRafRef.current) return;
            if (e.key === "ArrowLeft") {
                triggerTurn("prev");
            } else if (e.key === "ArrowRight") {
                triggerTurn("next");
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [tocOpen, menuOpen, curlMeta, triggerTurn]);

    const initialFoldGeometry = useMemo(() => {
        if (!curlMeta || !isTwoPage || layout.leafW <= 10) return null;
        return computePageCurl({
            dir: curlMeta.dir,
            totalW: layout.leafW,
            height: layout.leafH,
            tipX: curlMeta.initialTip.x,
            tipY: curlMeta.initialTip.y,
        });
    }, [curlMeta, isTwoPage, layout.leafW, layout.leafH]);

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
            onNextChapter,
            canGoPrev,
            canGoNext,
            onPrevTrigger: handlePrevTrigger,
            onNextTrigger: handleNextTrigger,
            onPassageMouseUp,
            onPassageClick,
            htmlStartsWithHeading,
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
            htmlStartsWithHeading,
            isDesktop,
            isFramed,
            isRealDeskSpread,
            layout,
            nextChapterTitle,
            onNextChapter,
            onPassageClick,
            onPassageMouseUp,
            rightPageEmpty,
            themeStyles,
            world,
        ]
    );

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
            {curlMeta && initialFoldGeometry && (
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
                            {...sharedSpreadProps}
                            spread={curlMeta.to}
                            withOpaquePaper
                        />

                        <svg
                            ref={underShadowSvgRef}
                            aria-hidden="true"
                            viewBox={`0 0 ${layout.leafW} ${layout.leafH}`}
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
                                willChange: "transform",
                            }}
                            className="relative overflow-hidden shadow-[0_8px_22px_rgba(0,0,0,0.22)]"
                        >
                            <div
                                style={{
                                    width: `${layout.leafW}px`,
                                    height: `${layout.leafH}px`,
                                    marginLeft: curlMeta.dir === "next" ? "0px" : `-${halfW}px`,
                                }}
                            >
                                <SpreadLeafFace
                                    {...sharedSpreadProps}
                                    spread={curlMeta.to}
                                    withOpaquePaper
                                />
                            </div>
                        </div>

                        {/* Soft Natural Fold-Crease Gradient (Never White Bar; Dissolves at Settle) */}
                        <svg
                            ref={flapShadowSvgRef}
                            aria-hidden="true"
                            viewBox={`0 0 ${layout.leafW} ${layout.leafH}`}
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
                    className="group absolute inset-y-0 left-0 w-10 sm:w-14 z-40 flex items-center justify-start pl-1 cursor-grab active:cursor-grabbing"
                >
                    <span
                        className={`h-10 w-7 rounded-full border flex items-center justify-center text-base shadow-sm opacity-0 group-hover:opacity-100 transition-opacity ${themeStyles.surface} ${themeStyles.border}`}
                    >
                        ‹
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
                    className="group absolute inset-y-0 right-0 w-10 sm:w-14 z-40 flex items-center justify-end pr-1 cursor-grab active:cursor-grabbing"
                >
                    <span
                        className={`h-10 w-7 rounded-full border flex items-center justify-center text-base shadow-sm opacity-0 group-hover:opacity-100 transition-opacity ${themeStyles.surface} ${themeStyles.border}`}
                    >
                        ›
                    </span>
                </div>
            )}
        </div>
    );

    return (
        <div className={outerWrapperClass}>
            {/* Stage Container: Original Black-Bound Framed Book | Full-Viewport Desk Book | Mobile Leaf */}
            <div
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

            {/* Real Desk Mode: Slim Translucent Navigation Pill Floating on Bottom Desk Rim */}
            {isRealDeskSpread && (
                <div
                    className={`absolute bottom-1.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full border px-3.5 py-0.5 text-[11px] font-sans backdrop-blur-md shadow-md opacity-85 hover:opacity-100 transition-opacity ${themeStyles.surface} ${themeStyles.border}`}
                >
                    <button
                        type="button"
                        disabled={!canGoPrev}
                        onClick={handlePrevTrigger}
                        className={`min-h-7 rounded-full px-2 font-medium transition ${themeStyles.hoverItem} disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer`}
                    >
                        {isFirstSpread ? "← Prev Chapter" : "‹ Turn Back"}
                    </button>
                    <span className={`text-[11px] tracking-wide ${themeStyles.muted}`}>
                        Spread {spreadIndex + 1} / {layout.totalSpreads}
                    </span>
                    <button
                        type="button"
                        disabled={!canGoNext}
                        onClick={handleNextTrigger}
                        className={`min-h-7 rounded-full px-2 font-medium transition ${themeStyles.accentText} ${themeStyles.hoverItem} disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer`}
                    >
                        {isLastSpread ? "Next Chapter →" : "Turn Page ›"}
                    </button>
                </div>
            )}
        </div>
    );
}
