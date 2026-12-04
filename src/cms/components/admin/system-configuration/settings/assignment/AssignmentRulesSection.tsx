// The Assignment Rules section: assignment mode per case sub-type, routing criteria,
// AND/OR combine toggle, Workload Allocation and the advanced options. Purely
// presentational.
//
// Form state and Save live in the page shell (`OrganizationSettingsManagement`),
// because the backend stores this half, the map half and the `assignmentMode[]` array
// in ONE JSON document and the page saves them together.
//
// The org-wide Automatic/Manual toggle is GONE (2026-11-19 contract): auto/manual is
// decided per case sub-type by `AssignmentModeTable` - docs/ORG-SETTINGS-Assignment-Mode-Survey.md.
// Since 2026-11-25 that table also decides WHICH mode (PIC or CASE ASSIGNMENT) a
// sub-type uses, so this section passes the shell's `pendingTargets` straight through:
// a target chosen without a status is UI state with no document representation
// (decision T3) and only the shell can keep it alive across tab switches.
//
// Configuration only - selecting a routing or allocation method here does not change
// how any real case is assigned; no engine consumes these values yet.
//
// ENTITLEMENT: gated on `entitlement.cad` (the automated-assignment capability). The
// form is pure configuration with nothing behind it today, which is exactly why the
// gate belongs HERE rather than on a future dispatch screen: the moment the engine
// ships, these rules become the paid behaviour's configuration, and a tenant without
// the SKU must not be able to shape it. The shell knows the same rule
// (`settingsSectionAccess.ts`) so a hidden section can neither block a Save nor be
// focused as the tab holding an error.
import { EntitlementGate } from "@/core/components/entitlements/EntitlementGate";
import type {
  AssignmentModeEntry,
  AssignmentModeTarget,
  OrgAssignmentRuleSettings,
} from "@/core/types/organization";
import { AdvancedAssignmentSettings } from "./AdvancedAssignmentSettings";
import { AssignmentModeTable } from "./AssignmentModeTable";
import { SmartRoutingSettings } from "./SmartRoutingSettings";
import { WorkloadAllocationSettings } from "./WorkloadAllocationSettings";

export interface AssignmentRulesSectionProps {
  value: OrgAssignmentRuleSettings;
  /** The document-level `assignmentMode[]` - a sibling of this section, not a field in it. */
  assignmentMode: AssignmentModeEntry[];
  onChange: (patch: Partial<OrgAssignmentRuleSettings>) => void;
  onAssignmentModeChange: (entries: AssignmentModeEntry[]) => void;
  /** Target chosen but not staged yet - owned by the shell (decision T3). */
  pendingTargets: Readonly<Record<string, AssignmentModeTarget>>;
  onPendingTargetChange: (subTypeId: string, target: AssignmentModeTarget | null) => void;
  /** True once a Save has been attempted - the table then flags rows with no target (T7). */
  showTargetErrors?: boolean;
  /** Validation errors keyed by field (`routingModes`, `assignmentMode`), from the shell. */
  errors?: Record<string, string>;
}

export function AssignmentRulesSection({
  value,
  assignmentMode,
  onChange,
  onAssignmentModeChange,
  pendingTargets,
  onPendingTargetChange,
  showTargetErrors = false,
  errors = {},
}: AssignmentRulesSectionProps) {
  return (
    // Unentitled tenants get the gate's own treatment (lock panel, or nothing when the
    // deployment hides upsells) instead of the form. The shell still holds the loaded
    // document, so a Save from another section writes the stored rules back unchanged.
    <EntitlementGate feature="entitlement.cad">
      <div className="flex flex-col gap-5">
        <AssignmentModeTable
          entries={assignmentMode}
          onChange={onAssignmentModeChange}
          pendingTargets={pendingTargets}
          onPendingTargetChange={onPendingTargetChange}
          showTargetErrors={showTargetErrors}
          errorKey={errors["assignmentMode"]}
        />
        <SmartRoutingSettings
          routingModes={value.routingModes}
          errorKey={errors["routingModes"]}
          onRoutingModesChange={(routingModes) =>
            onChange({ routingModes: { ...value.routingModes, ...routingModes } })
          }
        />
        <WorkloadAllocationSettings
          value={value.allocationMethod}
          onChange={(allocationMethod) => onChange({ allocationMethod })}
        />
        <AdvancedAssignmentSettings
          options={value.advancedOptions}
          onChange={(advancedOptions) =>
            onChange({ advancedOptions: { ...value.advancedOptions, ...advancedOptions } })
          }
        />
      </div>
    </EntitlementGate>
  );
}
