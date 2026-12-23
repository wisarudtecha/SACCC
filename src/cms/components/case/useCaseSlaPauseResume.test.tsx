// The pause/resume request hook: payload per scope, per-scope pending flag, the
// envelope verdict, and the unconditional refresh (in `finally`) on every
// outcome. The arithmetic/types are covered by `slaPauseResume.test.ts`.
//
// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SlaPauseResumeAction } from "@/cms/types/dispatch";
import type { SlaScope, SlaToggleResult } from "./slaPauseResume";

const mocks = vi.hoisted(() => ({
    pauseImpl: null as null | ((input: unknown) => Promise<unknown>),
    resumeImpl: null as null | ((input: unknown) => Promise<unknown>),
    pauseCalls: [] as unknown[],
    resumeCalls: [] as unknown[]
}));

vi.mock("@/cms/store/api/dispatch", () => ({
    usePostPauseCaseSlaMutationMutation: () => [
        (input: unknown) => {
            mocks.pauseCalls.push(input);
            return { unwrap: () => mocks.pauseImpl!(input) };
        }
    ],
    usePostResumeCaseSlaMutationMutation: () => [
        (input: unknown) => {
            mocks.resumeCalls.push(input);
            return { unwrap: () => mocks.resumeImpl!(input) };
        }
    ]
}));

import { useCaseSlaPauseResume } from "./useCaseSlaPauseResume";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CASE_ID = "D261222-00007";

let container: HTMLDivElement;
let root: Root;
let api: ReturnType<typeof useCaseSlaPauseResume>;
let events: string[];

function Harness({ caseId, onChanged }: { caseId: string; onChanged?: () => void | Promise<void> }) {
    api = useCaseSlaPauseResume({ caseId, onChanged });
    return <span>{api.pendingKey ?? "idle"}</span>;
}

const mount = async (caseId = CASE_ID, onChanged?: () => void | Promise<void>) => {
    await act(async () => {
        root.render(<Harness caseId={caseId} onChanged={onChanged} />);
    });
};

const call = async (scope: SlaScope, next: SlaPauseResumeAction): Promise<SlaToggleResult> => {
    let result!: SlaToggleResult;
    await act(async () => {
        result = await api.toggle(scope, next);
    });
    return result;
};

beforeEach(() => {
    mocks.pauseImpl = async () => ({ status: "0", msg: "success", data: null });
    mocks.resumeImpl = async () => ({ status: "0", msg: "success", data: null });
    mocks.pauseCalls.length = 0;
    mocks.resumeCalls.length = 0;
    events = [];
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => {
        root.unmount();
    });
    container.remove();
});

describe("useCaseSlaPauseResume", () => {
    it("case scope sends { caseId } only and reports success after awaiting the refresh", async () => {
        mocks.pauseImpl = async () => {
            events.push("request");
            return { status: "0", msg: "success", data: null };
        };
        await mount(CASE_ID, async () => {
            events.push("changed");
        });

        const result = await call({}, "pause");

        expect(result).toEqual({ ok: true, action: "pause", target: "case", unitId: null });
        expect(mocks.pauseCalls).toEqual([{ caseId: CASE_ID }]);
        expect("unitId" in (mocks.pauseCalls[0] as object)).toBe(false);
        expect(events).toEqual(["request", "changed"]);
        expect(api.pendingKey).toBeNull();
    });

    it("unit scope sends { caseId, unitId } and uses the resume mutation for resume", async () => {
        await mount();

        const result = await call({ unitId: " UNIT-001 " }, "resume");

        expect(result).toEqual({ ok: true, action: "resume", target: "unit", unitId: "UNIT-001" });
        expect(mocks.resumeCalls).toEqual([{ caseId: CASE_ID, unitId: "UNIT-001" }]);
        expect(mocks.pauseCalls).toEqual([]);
    });

    it("an HTTP-style 401 envelope is a failure AND still triggers the refresh", async () => {
        const changed = vi.fn();
        mocks.pauseImpl = async () => ({ status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" });
        await mount(CASE_ID, changed);

        const result = await call({}, "pause");

        expect(result).toMatchObject({ ok: false, reason: "rejected", target: "case" });
        expect(result.ok === false && result.message).toContain("Unauthorized");
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it("a thrown request is a failure and still triggers the refresh", async () => {
        const changed = vi.fn();
        mocks.pauseImpl = async () => {
            throw new Error("network down");
        };
        await mount(CASE_ID, changed);

        const result = await call({ unitId: "UNIT-001" }, "pause");

        expect(result).toMatchObject({ ok: false, reason: "request", unitId: "UNIT-001", message: "network down" });
        expect(changed).toHaveBeenCalledTimes(1);
        expect(api.pendingKey).toBeNull();
    });

    it("a rejected envelope from the server carries its msg sentence", async () => {
        mocks.pauseImpl = async () => ({ status: "-1", msg: "SLA is already paused", data: null, desc: "" });
        await mount();

        const result = await call({}, "pause");

        expect(result).toMatchObject({ ok: false, reason: "rejected", message: "SLA is already paused" });
    });

    it("a blank case id sends nothing and does not refresh", async () => {
        const changed = vi.fn();
        await mount("   ", changed);

        const result = await call({}, "pause");

        expect(result).toMatchObject({ ok: false, reason: "invalid-payload" });
        expect(mocks.pauseCalls).toEqual([]);
        expect(changed).not.toHaveBeenCalled();
    });

    it("marks the scope pending during flight; a second click on the same scope sends nothing", async () => {
        let resolveRequest!: (value: unknown) => void;
        mocks.pauseImpl = () => new Promise((resolve) => {
            resolveRequest = resolve;
        });
        await mount();

        let first!: Promise<SlaToggleResult>;
        await act(async () => {
            first = api.toggle({}, "pause");
        });

        expect(api.pendingKey).toBe("case");

        let second!: SlaToggleResult;
        await act(async () => {
            second = await api.toggle({}, "pause");
        });
        expect(second).toMatchObject({ ok: false, reason: "busy" });
        expect(mocks.pauseCalls).toHaveLength(1);

        let firstResult!: SlaToggleResult;
        await act(async () => {
            resolveRequest({ status: "0", data: null });
            firstResult = await first;
        });
        expect(firstResult.ok).toBe(true);
        expect(api.pendingKey).toBeNull();
    });
});
