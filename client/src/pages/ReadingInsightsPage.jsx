import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchReadingInsights } from "../api/readingInsightsApi";
import { useAuth } from "../context/AuthContext";

const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
const DATE_LABEL = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

function formatTime(seconds) {
    if (!seconds) return "0 min";
    if (seconds < 60) return `${seconds} sec`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}

function GoalProgress({ label, value, target, detail }) {
    return (
        <div>
            <div className="mb-2 flex justify-between gap-3 text-sm">
                <span className="font-medium">{label}</span>
                <span className="tabular-nums text-ink-muted">{detail}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-raised" role="progressbar"
                aria-label={label} aria-valuenow={Math.min(value, target)} aria-valuemin={0} aria-valuemax={target}
                aria-valuetext={detail}>
                <div className="h-full rounded-full bg-forest" style={{ width: `${Math.min(100, (value / target) * 100)}%` }} />
            </div>
        </div>
    );
}

export default function ReadingInsightsPage() {
    const { accessToken } = useAuth();
    const [state, setState] = useState({ data: null, error: "" });
    const [reload, setReload] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        fetchReadingInsights(accessToken, controller.signal)
            .then((data) => setState({ data, error: "" }))
            .catch((error) => {
                if (!controller.signal.aborted) setState({ data: null, error: error.message });
            });
        return () => controller.abort();
    }, [accessToken, reload]);

    const { data, error } = state;
    const chartMax = data ? Math.max(data.goal.activeSeconds, ...data.recentDays.map((day) => day.activeSeconds)) : 1;

    return (
        <div className="min-h-screen bg-paper text-ink">
            <header className="border-b border-border bg-surface">
                <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
                    <span className="font-serif text-2xl font-semibold tracking-tight text-forest">Folio</span>
                    <Link to="/" className="inline-flex min-h-11 items-center rounded-control border border-border px-4 text-sm font-medium transition hover:bg-surface-raised">
                        ← Library
                    </Link>
                </div>
            </header>

            <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
                <h1 className="font-serif text-3xl font-semibold">Reading Insights</h1>

                {!data && !error && <p role="status" className="text-sm text-ink-muted">Loading your reading activity…</p>}
                {error && (
                    <div role="alert" className="rounded-card border border-border bg-surface p-5">
                        <p>{error}</p>
                        <button type="button" className="mt-3 min-h-10 rounded-control border border-border px-3 text-sm"
                            onClick={() => { setState({ data: null, error: "" }); setReload((value) => value + 1); }}>
                            Try again
                        </button>
                    </div>
                )}

                {data && (
                    <>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {[["Current streak", data.currentStreak], ["Longest streak", data.longestStreak]].map(([label, days]) => (
                                <section key={label} className="rounded-card border border-border bg-surface p-5">
                                    <h2 className="text-sm font-medium text-ink-muted">{label}</h2>
                                    <p className="mt-2 font-serif text-3xl font-semibold text-forest tabular-nums">
                                        {days} {days === 1 ? "day" : "days"}
                                    </p>
                                </section>
                            ))}
                        </div>

                        <section className="space-y-4 rounded-card border border-border bg-surface p-5">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <h2 className="font-serif text-xl font-semibold">Today’s reading goal</h2>
                                {data.today.qualified && <span className="text-sm font-medium text-forest">Goal met</span>}
                            </div>
                            <GoalProgress label="Active reading" value={data.today.activeSeconds} target={data.goal.activeSeconds}
                                detail={`${formatTime(data.today.activeSeconds)} / ${formatTime(data.goal.activeSeconds)}`} />
                            <GoalProgress label="Reading units" value={data.today.units} target={data.goal.units}
                                detail={`${data.today.units} / ${data.goal.units}`} />
                            <p className="text-sm text-ink-muted">One unit is {data.goal.wordsPerUnit} distinct words shown while you read. Meet both goals to earn a streak day.</p>
                        </section>

                        <section className="rounded-card border border-border bg-surface p-5">
                            <h2 className="font-serif text-xl font-semibold">Last 7 days</h2>
                            {data.recentDays.every((day) => !day.activeSeconds) && (
                                <p className="mt-2 text-sm text-ink-muted">Open a book and start reading to see your activity here.</p>
                            )}
                            <ul className="mt-5 space-y-3" aria-label="Daily reading activity">
                                {data.recentDays.map((day) => {
                                    const date = new Date(`${day.day}T00:00:00Z`);
                                    const label = `${WEEKDAY.format(date)}, ${DATE_LABEL.format(date)}`;
                                    return (
                                        <li key={day.day} className="grid grid-cols-[6.75rem_1fr] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[7.5rem_1fr_8.5rem]">
                                            <span className={day.day === data.today.day ? "font-semibold text-forest" : "text-ink-muted"}>
                                                {day.day === data.today.day ? "Today" : label}
                                            </span>
                                            <div className="h-2 overflow-hidden rounded-full bg-surface-raised" aria-hidden="true">
                                                <div className={`h-full rounded-full ${day.qualified ? "bg-forest" : "bg-forest/45"}`}
                                                    style={{ width: `${(day.activeSeconds / chartMax) * 100}%` }} />
                                            </div>
                                            <span className="col-start-2 text-xs text-ink-muted tabular-nums sm:col-start-auto sm:text-right">
                                                {formatTime(day.activeSeconds)} · {day.units} {day.units === 1 ? "unit" : "units"}
                                                {day.qualified && <span aria-label="Daily goal met"> ✓</span>}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    </>
                )}
            </main>
        </div>
    );
}
