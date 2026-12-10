import { useEffect, useLayoutEffect, useRef } from "react";
import { saveReadingActivity } from "../api/readingInsightsApi";
import { captureVisibleReadingWindow, encodeReadingPosition } from "./readerPosition";

const SAMPLE_MS = 5000;
const IDLE_MS = 120000;
const MAX_BATCH = 12;
const MAX_QUEUE = 120;

export function useReadingActivity({ bookId, chapterId, token, enabled, readerRef, headerRef }) {
    const current = useRef(null);

    useLayoutEffect(() => {
        current.current = { enabled, chapterId, since: Date.now() };
    }, [chapterId, enabled]);

    useEffect(() => {
        if (!bookId || !token) return;

        let lastInteraction = Date.now();
        let lastMovement = lastInteraction;
        let lastSuspended = lastInteraction;
        let lastTick = lastInteraction;
        let lastView;
        let lastWindow;
        let sending = false;
        let drainRequested = false;
        const queue = [];

        async function flush(drain = false) {
            drainRequested ||= drain;
            if (sending || !queue.length) return;
            const batch = queue.slice(0, MAX_BATCH);
            sending = true;
            let accepted = false;
            try {
                const samples = await Promise.all(batch);
                accepted = await saveReadingActivity(bookId, samples, token);
                if (accepted) queue.splice(0, batch.length);
            } catch {
                // Keep the batch for the next heartbeat. The server deduplicates retries.
            } finally {
                sending = false;
            }
            if (accepted && drainRequested) {
                drainRequested = false;
                if (queue.length) void flush(true);
            }
        }

        function interact() {
            lastInteraction = Date.now();
        }

        function move() {
            interact();
            lastMovement = lastInteraction;
        }

        function visibilityChanged() {
            lastSuspended = Date.now();
            lastView = undefined;
            if (!document.hidden && document.hasFocus()) interact();
            else void flush(true);
        }

        const onPageHide = () => { void flush(true); };

        function sample() {
            const now = Date.now();
            const slot = Math.floor(now / SAMPLE_MS) * SAMPLE_MS - SAMPLE_MS;
            const elapsed = now - lastTick;
            lastTick = now;
            const reading = current.current;
            const prose = readerRef.current?.querySelector(".reader-prose");
            const headerBottom = headerRef.current?.getBoundingClientRect().bottom ?? 0;
            const spread = prose?.closest("[data-reader-viewport]");
            const bounds = (spread || prose)?.getBoundingClientRect();
            const visible = bounds && bounds.bottom > headerBottom && bounds.top < window.innerHeight;
            const active = reading?.enabled && prose && visible && !document.hidden && document.hasFocus() &&
                now - lastInteraction <= IDLE_MS;

            if (!active) {
                lastSuspended = now;
                lastView = undefined;
                void flush();
                return;
            }

            const view = JSON.stringify([
                reading.chapterId, window.scrollY, window.innerWidth, window.innerHeight,
                headerBottom, bounds.width, prose.style.fontSize, prose.style.fontFamily,
                spread && prose.parentElement.style.transform,
            ]);
            const steadyView = view === lastView || !lastView;
            if (view !== lastView) lastWindow = undefined;
            lastView = view;

            // Resuming after sleep, a hidden tab, or an obstructed reader only starts a new observation.
            if (elapsed > SAMPLE_MS * 1.6 || slot < Math.max(reading.since, lastSuspended)) return;
            if (queue.length >= MAX_QUEUE) return;

            if (!lastWindow && steadyView && now - lastMovement >= SAMPLE_MS) {
                const snapshot = captureVisibleReadingWindow(prose, headerBottom);
                lastWindow = encodeReadingPosition(snapshot).catch(() => null);
            }
            const position = steadyView && now - lastMovement >= SAMPLE_MS ? lastWindow : null;
            queue.push(Promise.resolve(position || null).then((encoded) => ({ chapterId: reading.chapterId, slot, position: encoded })));
            if (queue.length >= 3) void flush();
        }

        const timer = window.setInterval(sample, SAMPLE_MS);
        window.addEventListener("pointerdown", interact);
        window.addEventListener("keydown", interact);
        window.addEventListener("scroll", move, { passive: true });
        window.addEventListener("focus", visibilityChanged);
        window.addEventListener("blur", visibilityChanged);
        window.addEventListener("pagehide", onPageHide);
        document.addEventListener("visibilitychange", visibilityChanged);

        return () => {
            window.clearInterval(timer);
            window.removeEventListener("pointerdown", interact);
            window.removeEventListener("keydown", interact);
            window.removeEventListener("scroll", move);
            window.removeEventListener("focus", visibilityChanged);
            window.removeEventListener("blur", visibilityChanged);
            window.removeEventListener("pagehide", onPageHide);
            document.removeEventListener("visibilitychange", visibilityChanged);
            void flush(true);
        };
    }, [bookId, token, readerRef, headerRef]);
}
