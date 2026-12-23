// The SOP countdown with pause/resume time accounting.
//
// 1. With no pause props the component must behave EXACTLY as before (it is also
//    used by inventory requests).
// 2. While a pause is open the remaining time is frozen (two clock readings
//    seconds apart show the same text).
// 3. After a closed pause the remaining time includes the paused offset.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompactCountdownTimer } from "./countDownSla";

vi.mock("@/core/hooks/useTranslation", () => ({
    useTranslation: () => ({
        t: (key: string) => key,
        language: "en"
    })
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MIN = 60 * 1000;
const START = "2026-12-22T07:00:00.000Z";
const START_MS = Date.parse(START);

let container: HTMLDivElement;
let root: Root;

const mount = async (props: Parameters<typeof CompactCountdownTimer>[0]) => {
    await act(async () => {
        root.render(<CompactCountdownTimer {...props} />);
    });
};

const advance = async (ms: number) => {
    await act(async () => {
        vi.advanceTimersByTime(ms);
    });
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(START_MS + 5 * MIN));
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => {
        root.unmount();
    });
    container.remove();
    vi.useRealTimers();
});

describe("CompactCountdownTimer pause accounting", () => {
    it("behaves as before without pause props: 10m SLA, 5m elapsed → 5m remaining, ticks down", async () => {
        await mount({ createdAt: START, sla: 10 });

        expect(container.textContent).toContain("5");

        await advance(MIN);
        expect(container.textContent).toContain("4");
    });

    it("freezes while paused (same text seconds apart) and stays overdue-aware", async () => {
        // paused at 4m, now is 5m → remaining is frozen at 6m
        await mount({
            createdAt: START,
            sla: 10,
            pausedBeforeMs: 0,
            pauseStartedAtMs: START_MS + 4 * MIN
        });
        const first = container.textContent;

        await advance(30 * 1000);
        expect(container.textContent).toBe(first);
        expect(container.textContent).toContain("6");
    });

    it("after a closed pause the remaining time shifts by the paused offset", async () => {
        // 3m paused (closed), now 5m after start → effective elapsed 2m → 8m remaining
        await mount({
            createdAt: START,
            sla: 10,
            pausedBeforeMs: 3 * MIN,
            pauseStartedAtMs: null
        });

        expect(container.textContent).toContain("8");

        await advance(MIN);
        expect(container.textContent).toContain("7");
    });

    it("shows overdue when the deducted elapsed exceeds the SLA", async () => {
        await mount({
            createdAt: START,
            sla: 1,
            pausedBeforeMs: 0,
            pauseStartedAtMs: null
        });

        expect(container.textContent).toContain("time.Overdue");
    });
});
