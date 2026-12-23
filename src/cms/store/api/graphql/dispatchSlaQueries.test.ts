// Pause / resume SLA mutations: routing + payload guards.
//
// 1. ROUTING. `GQL_MAP` answers with the FIRST key whose pattern matches, and the
//    case domain already claims `/case/:id`, `/case/caseId/:id`, `/case/result/…`.
//    `/case/sla/pause-event` has two segments after `/case`, so it must be
//    answered by its own entry (and not by any other registered key).
// 2. PAYLOAD. The case action carries `{ caseId }` with NO `unitId` key; the unit
//    action carries both. The mapper strips undefined/empty values, so an empty
//    unitId would silently turn a unit action into a case-level cascade — the
//    builder refuses blanks (`buildSlaEventInput`).
// 3. The entries are full literals on purpose: `scripts/validate-gql-map.mjs`
//    reads the file as TEXT and cannot see a spread-built entry.
import { describe, expect, it } from "vitest";
import { buildGraphQLQuery } from "@/core/utils/gqlMapper";
import { buildSlaEventInput } from "@/cms/components/case/slaPauseResume";

const CASE_ID = "D261222-00007";
const UNIT_ID = "UNIT-001";

const pauseBody = (input: unknown) => buildGraphQLQuery({
    url: "/case/sla/pause-event",
    method: "POST",
    body: { ...(input as object) }
});

const resumeBody = (input: unknown) => buildGraphQLQuery({
    url: "/case/sla/resume-event",
    method: "POST",
    body: { ...(input as object) }
});

describe("SLA pause / resume mapping", () => {
    it("maps the pause URL to CaseSlaEvent.PauseCaseSlaEvent with CaseSlaEventInput", () => {
        const body = pauseBody(buildSlaEventInput({ caseId: CASE_ID }));

        expect(body?.query).toContain("mutation");
        expect(body?.query).toMatch(/CaseSlaEvent\s*\{\s*PauseCaseSlaEvent\s*\(input: \$input\)\s*\{\s*status msg data desc\s*\}\s*\}/);
        expect(body?.query).toContain("$input: CaseSlaEventInput!");
        expect(body?.query).not.toContain("ResumeCaseSlaEvent");
    });

    it("maps the resume URL to CaseSlaEvent.ResumeCaseSlaEvent", () => {
        const body = resumeBody(buildSlaEventInput({ caseId: CASE_ID }));

        expect(body?.query).toMatch(/CaseSlaEvent\s*\{\s*ResumeCaseSlaEvent\s*\(input: \$input\)\s*\{\s*status msg data desc\s*\}\s*\}/);
        expect(body?.query).not.toContain("PauseCaseSlaEvent");
    });

    it("case-scope variables carry caseId only — no unitId key reaches the server", () => {
        const body = pauseBody(buildSlaEventInput({ caseId: CASE_ID }));

        expect(body?.variables).toEqual({ input: { caseId: CASE_ID } });
        expect(Object.keys((body?.variables as { input: object }).input)).toEqual(["caseId"]);
    });

    it("unit-scope variables carry caseId and unitId", () => {
        const body = pauseBody(buildSlaEventInput({ caseId: CASE_ID, unitId: UNIT_ID }));

        expect(body?.variables).toEqual({ input: { caseId: CASE_ID, unitId: UNIT_ID } });
    });

    it("an invalid scope sends nothing (no unit scope silently widened to the whole case)", () => {
        expect(buildSlaEventInput({ caseId: "" })).toBeNull();
        expect(buildSlaEventInput({ caseId: CASE_ID, unitId: "   " })).toBeNull();
    });

    it("neither URL is answered by the existing /case/:id or case-result mappings", () => {
        const pause = pauseBody(buildSlaEventInput({ caseId: CASE_ID }));
        const resume = resumeBody(buildSlaEventInput({ caseId: CASE_ID }));

        for (const body of [pause, resume]) {
            const query = body?.query ?? "";
            expect(query).not.toContain("CaseQuery");
            expect(query).not.toContain("GetCaseBy");
            expect(query).not.toContain("CaseResult");
        }
        expect(pause).not.toBeNull();
        expect(resume).not.toBeNull();
    });
});
