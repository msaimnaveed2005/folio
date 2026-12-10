export const SLOT_SECONDS = 5;
export const ACTIVE_GOAL_SECONDS = 300;
export const WORDS_PER_UNIT = 250;

export function createReadingDayFormatter(timeZone) {
    if (typeof timeZone !== "string" || timeZone.length > 100) return null;
    try {
        const formatter = new Intl.DateTimeFormat("en", {
            timeZone, year: "numeric", month: "2-digit", day: "2-digit",
        });
        return (date) => {
            const parts = Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
            return `${parts.year}-${parts.month}-${parts.day}`;
        };
    } catch {
        return null;
    }
}

function offsetDay(day, offset) {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
}

function countUniqueWords(events) {
    const rangesByChapter = new Map();
    for (const event of events) {
        const key = String(event.chapterId);
        const ranges = rangesByChapter.get(key) || [];
        ranges.push(event);
        rangesByChapter.set(key, ranges);
    }

    let words = 0;
    for (const ranges of rangesByChapter.values()) {
        ranges.sort((a, b) => a.start - b.start);
        let coveredThrough = 0;
        for (const { start, end } of ranges) {
            words += Math.max(0, end - Math.max(start, coveredThrough));
            coveredThrough = Math.max(end, coveredThrough);
        }
    }
    return words;
}

export function summarizeReadingDays(records, today) {
    const days = new Map();
    let previousQualifiedDay;
    let run = 0;
    let longestStreak = 0;

    for (const { day, activeSeconds, readingEvents } of records) {
        const units = Math.floor(countUniqueWords(readingEvents || []) / WORDS_PER_UNIT);
        const qualified = activeSeconds >= ACTIVE_GOAL_SECONDS && units >= 1;
        days.set(day, { day, activeSeconds, units, qualified });
        if (!qualified) continue;
        run = previousQualifiedDay === offsetDay(day, -1) ? run + 1 : 1;
        longestStreak = Math.max(longestStreak, run);
        previousQualifiedDay = day;
    }

    const recentDays = Array.from({ length: 7 }, (_, index) => {
        const day = offsetDay(today, index - 6);
        return days.get(day) || { day, activeSeconds: 0, units: 0, qualified: false };
    });
    const currentStreak = previousQualifiedDay === today || previousQualifiedDay === offsetDay(today, -1) ? run : 0;

    return {
        today: recentDays.at(-1),
        recentDays,
        currentStreak,
        longestStreak,
        goal: { activeSeconds: ACTIVE_GOAL_SECONDS, units: 1, wordsPerUnit: WORDS_PER_UNIT },
    };
}
