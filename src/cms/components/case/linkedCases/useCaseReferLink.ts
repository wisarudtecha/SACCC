import { CreateCase, usePatchUpdateCaseMutation } from "@/cms/store/api/caseApi";
import { useLazyGetCaseSopQuery } from "@/cms/store/api/dispatch";
import { updateCaseInLocalStorage } from "@/cms/components/case/caseLocalStorage.tsx/caseListUpdate";
import { stripDisplayOnlyCaseFields } from "@/cms/utils/caseUpdatePayload";

/**
 * Link or unlink a child case by PATCHing its referCaseId.
 *
 * Shared by the link dialog (set a parent) and the linked-cases list (clear it),
 * so both flows build the update body the same way the case-detail save does:
 * spread the child's current SOP payload, override only referCaseId, mirror the
 * localStorage caseList cache afterwards.
 */
export const useCaseReferLink = () => {
    const [updateCase] = usePatchUpdateCaseMutation();
    const [fetchCaseSop] = useLazyGetCaseSopQuery();

    /** Set the child's parent (`parentCaseId`), or clear the link with "". */
    const setReferCase = async (childCaseId: string, parentCaseId: string): Promise<void> => {
        const childSop = await fetchCaseSop({ caseId: childCaseId }).unwrap();
        if (!childSop.data) {
            throw new Error(`Case ${childCaseId} not found`);
        }

        // The SOP read model is not a valid CaseUpdateInput (GraphQL):
        // - customerId is dropped by the mapper (omitInputFields on
        //   UPDATE_CASE_MUTATION) - it belongs to UpdateCaseCustomer.
        // - assignmentType/assignmentMode are display-only (the case reports how it
        //   was routed; it is never re-routed by a save) - stripped here so they
        //   are not sent whatever the transport.
        // - caseSla arrives as a computed number; the input types it String.
        //   Coerce it here - the mapper only omits, it does not convert.
        const body: Record<string, unknown> = { ...stripDisplayOnlyCaseFields(childSop.data) };
        if (body.caseSla !== undefined && body.caseSla !== null) {
            body.caseSla = String(body.caseSla);
        }

        // Mirror the case-detail save: full SOP payload back, with formAnswer
        // re-exposed under the formData key the BFF expects. Fields CaseSop does
        // not carry (deptId/commId/stnId, nodeId) are left absent - never invent
        // values for them. CaseSop is not cast-compatible with CreateCase, hence
        // the double cast.
        const updateJson = {
            ...body,
            caseId: childCaseId,
            referCaseId: parentCaseId,
            formData: childSop.data.formAnswer,
        } as unknown as CreateCase;
        await updateCase({ caseId: childCaseId, updateCase: updateJson }).unwrap();
        updateCaseInLocalStorage(updateJson, childCaseId);
    };

    return { setReferCase };
};
