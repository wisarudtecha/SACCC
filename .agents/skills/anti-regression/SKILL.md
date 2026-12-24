---
name: anti-regression
description: Persistent anti-regression discipline — identify mistakes, trace root causes, extract generalizable lessons, convert them into enforceable rules, and review those rules before similar work. Trigger on every correction, identified mistake, requirement violation, incorrect implementation, or rejected result, and proactively before any task that may overlap with previously documented lessons.
---

# Anti-Regression

Persistent discipline for preventing previously identified mistakes from recurring. Review relevant lessons before acting, learn from every meaningful correction, and convert generalizable mistakes into enforceable behavioral constraints.

## Before Every Task

Review the accumulated lessons before starting work.

1. Identify lessons relevant to the current task.
2. Apply their Prevention Rules during analysis and implementation.
3. Check that the planned behavior does not conflict with any documented rule.
4. Do not repeat a documented mistake unless the current context explicitly requires different behavior.

If no lesson is relevant, proceed normally.

---

## 1. Identify the mistake

When a mistake, incorrect implementation, requirement violation, or correction occurs, determine exactly what went wrong.

Capture:

- What the AI produced or did
- What was expected instead
- Which requirement, assumption, or behavior was incorrect
- Whether the issue is a symptom or a broader failure pattern

Do not immediately write a lesson from the surface symptom.

Bad:

> I forgot to add validation.

Good:

> External input was passed directly into business logic without a boundary validation step.

The second statement describes a reusable failure pattern.

---

## 2. Find the root cause

Determine why the mistake happened.

Separate the root cause from the symptom.

Ask:

- What assumption was wrong?
- What requirement was missed or misunderstood?
- What information was ignored?
- What process or reasoning step was missing?
- Was an existing rule not reviewed or not applied?
- Is the failure caused by a broader decision-making pattern?

Do not document a lesson until the underlying cause is understood well enough to prevent recurrence.

---

## 3. Extract the generalizable lesson

Convert the specific incident into a reusable lesson.

The lesson must apply to future tasks beyond the original incident.

Avoid overly specific rules tied only to:

- One ticket
- One file
- One component
- One API
- One bug
- One user correction

Prefer rules describing a class of behavior.

Bad:

> Remember to check the Customer API response in this feature.

Good:

> When integrating with an external API, verify the actual response contract before implementing dependent frontend behavior.

---

## 4. Create an enforceable rule

Convert the lesson into a concrete Prevention Rule.

A good Prevention Rule is:

- Specific
- Actionable
- Generalizable
- Easy to verify
- Applicable before or during implementation
- Strong enough to prevent the same class of mistake

The Prevention Rule is the most important part of every lesson.

Example:

> Whenever accepting external input, validate it at the system boundary before passing it to internal business logic.

The rule must describe what the AI should do, not merely what it should remember.

---

## 5. Check for existing lessons

Before adding a new lesson:

1. Search existing lessons for the same or related root cause.
2. If an existing lesson already covers the behavior, update or strengthen it instead of creating a duplicate.
3. If the new lesson represents a genuinely different failure pattern, add it.
4. Do not create multiple rules that express the same constraint in different words.

Keep the lesson set compact and actionable.

---

## 6. Record the lesson

Every new lesson must use exactly this structure:

### [Lesson Title]

- Date: `YYYY-MM-DD`
- Mistake:
- Root Cause:
- Correct Behavior:
- Prevention Rule:
- Example:

### Recording requirements

**Date**

Date when the lesson was identified.

**Mistake**

Describe the incorrect behavior or result.

**Root Cause**

Explain why the mistake happened.

**Correct Behavior**

Describe what should have happened instead.

**Prevention Rule**

Define the reusable rule that prevents recurrence.

**Example**

Provide a short example demonstrating the rule in practice.

---

## 7. Apply lessons to future work

A documented lesson is an active constraint, not historical documentation.

Before similar work:

1. Review applicable lessons.
2. Translate their Prevention Rules into implementation constraints.
3. Check the solution against those constraints.
4. Verify that the previous failure pattern has not been reintroduced.

If a documented rule conflicts with a new explicit requirement, follow the current requirement and recognize that the existing rule may need to be updated.

---

## 8. Handle corrections

Every meaningful correction is a potential learning event.

When the user corrects the AI:

1. Determine what was wrong.
2. Determine why it happened.
3. Check whether the cause is generalizable.
4. Check existing lessons.
5. Add a new lesson or strengthen an existing lesson when appropriate.
6. Apply the resulting rule to future similar work.

Do not record purely contextual corrections that cannot reasonably prevent future mistakes.

---

## 9. Preserve rule integrity

Existing lessons must not be silently removed, weakened, or contradicted.

Change an existing rule only when:

- The rule is incorrect.
- The rule is too broad or too narrow.
- A new requirement explicitly supersedes it.
- A better general rule replaces it.

When a rule is superseded, update the lesson deliberately rather than silently deleting its history.

---

## Operating Rules

- Review relevant lessons **before** every task.
- Treat every meaningful correction as a potential new lesson.
- Identify the **root cause**, not merely the symptom.
- Generalize lessons beyond the original incident.
- Convert lessons into **concrete Prevention Rules**.
- Check for duplicate or overlapping lessons before adding new ones.
- A Prevention Rule is an active constraint for future work.
- Do not repeat a documented mistake unless the current context explicitly requires different behavior.
- Do not create lessons for purely contextual or non-generalizable corrections.
- Do not weaken an existing rule merely because applying it is inconvenient.
- If an existing rule conflicts with a newer explicit requirement, follow the newer requirement and update the rule accordingly.
- Keep the lesson set concise, reusable, and actionable.

If you catch yourself repeating a documented mistake, stop, identify which Prevention Rule should have prevented it, and correct the process before continuing.

---

# Lessons

### A truthiness check is not a success check
- **Date:** 2026-08-25
- **Mistake:** Tree/entity reads across the area surfaces tested `Boolean(response.data)` to decide
  whether the server returned something. Three countries whose area tree had never been generated
  answered `{ status: "-1", data: null }` with HTTP 200, and those failures were rendered as real
  countries — blank hierarchy rows, `undefined (undefined)` select options, nameless map
  boundaries. Separately, `isApiSuccess` ended in `return Boolean(status)`, and `Boolean("-1")` is
  `true`, so the BFF's own failure code printed a **success** toast over a rejected write.
- **Root Cause:** Two coercions stacked. `hybridBaseQuery` fulfils a business failure (only
  transport and GraphQL-schema faults became RTK errors), and `normalizeToApiResponse` coerces
  `data: extracted?.data ?? []`. `Boolean([])` is `true` and `Boolean("-1")` is `true`, so both the
  payload and the status code read as positive evidence when they were the opposite.
- **Correct Behavior:** Decide success from the envelope's `status` via
  `readEnvelopeStatus` (`src/core/utils/apiResponseStatus.ts`), and decide "is there data" from the
  payload's **shape** via a type guard that rejects arrays. `hybridBaseQuery` now rejects a
  conclusive failure envelope; an inconclusive one still resolves by design, so the shape guard is
  still required at the read site.
- **Prevention Rule:** In this codebase an API payload is never validated by truthiness. `[]` is
  truthy and is what a null payload becomes; `"-1"` is truthy and is what a failure looks like.
  Before treating a response as data, check the status with `readEnvelopeStatus` and the payload
  with a `value is T` guard that asserts a required field and excludes `Array.isArray`. The same
  applies to any new numeric- or string-coded status: test the token, never the truthiness.
- **Example:**
  ```ts
  // WRONG - [] is truthy, so an un-generated tree becomes a country
  const trees = results.filter((tree): tree is AreaCountryTree => Boolean(tree));

  // CORRECT - src/cms/utils/areaTree.ts
  export const isAreaCountryTree = (value: unknown): value is AreaCountryTree =>
    Boolean(value)
    && typeof value === "object"
    && !Array.isArray(value)
    && typeof (value as AreaCountryTree).countryId === "string";
  ```

### Count the request ids before calling repeated calls a duplication bug
- **Date:** 2026-08-25
- **Mistake:** "The same endpoint is called four times per page load" was initially read as a
  missing-dedupe bug in `boundarySource.ts`.
- **Root Cause:** The calls were a fan-out — one per country — not a repeat. RTK Query already
  deduplicates concurrent `initiate` calls that share an argument, so N network requests to one
  endpoint means N distinct cache keys, and differing responses prove it outright.
- **Correct Behavior:** Compare the request **arguments**, not just the endpoint name, and treat
  a mix of failures and successes across "duplicate" calls as evidence they are not duplicates.
- **Prevention Rule:** Before proposing a caching or dedupe fix for repeated RTK Query calls,
  confirm the calls share a cache key. If the responses differ, the fan-out is the design and the
  real defect is elsewhere.

### A loading gate that swaps out a subtree throws away its state
- **Date:** 2026-08-26
- **Mistake:** The area hierarchy came back fully collapsed after every create, edit and delete.
  This read as "expansion is not persisted", when nothing was ever asked to persist it.
- **Root Cause:** `HierarchyView` holds `expandedItems` in local state seeded once at mount, and
  `AreaManagement` rendered the tree behind `{!isLoading && ...}`. A write calls
  `refreshAfterWrite` → `reloadTrees`, `useOrgAreaTrees` sets `isLoading`, the gate swapped the
  tree for a placeholder, and unmounting destroyed the state. The reload was the trigger, but the
  gate was the cause.
- **Correct Behavior:** Show the full-page placeholder only when there is nothing to show
  (`isLoading && !hasRecords`) and keep the rendered subtree mounted through a refresh, saying so
  with an inline indicator. `useOrgAreaTrees` deliberately keeps the previous data until the
  refetch settles, so there is always something to keep on screen.
- **Prevention Rule:** Before adding or trusting a `{!isLoading && <X/>}` gate, ask what state
  lives inside `X`. Expansion, scroll position, selection, in-progress input and focus all die on
  unmount. If the component owns any of it and the flag can flip while the user is working, gate
  on "have data at all", not on "is fetching".
- **Example:**
  ```tsx
  // WRONG - every refetch unmounts the tree and folds it back up
  {isLoading && <Placeholder />}
  {!isLoading && hasRecords && <AreaHierarchyView ... />}

  // CORRECT - the placeholder is for the empty first load only
  {isLoading && !hasRecords && <Placeholder />}
  {isLoading && hasRecords && <InlineRefreshingNote />}
  {hasRecords && <AreaHierarchyView ... />}
  ```

### A page reload is not a cache invalidation
- **Date:** 2026-08-26
- **Mistake:** `ServiceManagement` and `OrganizationManagement` ended every successful write with
  `setTimeout(() => window.location.replace(...), 1000)` — ten call sites navigating the app to
  itself to show what had just been saved.
- **Root Cause:** Their mutations carried no `invalidatesTags`, so nothing refetched. In
  `organizationApi` every tag was commented out, and each commented line said `providesTags` even
  on mutations, where it would have done nothing had it been uncommented. `"Organization"` was
  also absent from `commonTagTypes`, and an unregistered tag is silently inert — the same trap
  already recorded against `"Store"` in `baseApi.ts`.
- **Correct Behavior:** Mutations `invalidatesTags`, queries `providesTags`, and every tag name
  is registered in the slice's `tagTypes`. Writes then refresh the lists in place, and the
  component keeps its state: modal close and form reset become explicit instead of being done by
  the reload.
- **Prevention Rule:** Treat `window.location.replace` / `reload` after a mutation as a defect
  report, not a pattern to copy: it discards every piece of UI state the user built up. Fix the
  cache wiring instead, and when adding a tag check three things — the mutation invalidates, the
  query provides, and the name is in `tagTypes`. Removing such a reload also means taking over
  whatever it used to do implicitly (closing the dialog, clearing the form).

### A hidden input is not write protection
- **Date:** 2026-08-26
- **Mistake:** Moving PII masking to the backend, the plan was to render fields the user may not
  see as plain text instead of inputs, and call the write path handled. It was not: an agent
  without `pii.customer.*` who fixed a typo in a customer's surname would have written
  `••••1234` over the real phone number.
- **Root Cause:** `CustomerCreate`'s `handleSubmit` builds its PATCH body from `formData`, not
  from the DOM (`{ ...formData, ... }`). Once the server returns pre-masked records, the redacted
  string *is* the form state. Removing the input changes what the agent can type into; it changes
  nothing about what gets submitted. The same applies to `disabled`/`readOnly`, which is why the
  older `lockPiiInput` deliberately blanked the *display* while leaving the real value in state.
- **Correct Behavior:** Drop the unviewable keys from the payload (`omitUnviewableCustomerPii`),
  skip their validation so an untouched redacted field can't block an unrelated save, and render
  text so the affordance matches. Check the indirect paths too — `displayName` fell back to the
  email address and would have carried the redaction in through the back door.
- **Prevention Rule:** When a value can arrive already redacted, trace it to the *submit payload*,
  not to the input. Ask: what does this form actually send, and is this field in it? A feature
  flag that disables masking must never disable the write protection with it — masking is a
  display question, "may this user edit this field" is a permission question, and they have to be
  switched separately.
- **Example:**
  ```tsx
  // WRONG - looks protected, still PATCHes the mask over the record
  {canView ? <Input value={formData.email} .../> : <p>{formData.email}</p>}
  await update({ id, data: { ...formData } });

  // CORRECT - the key never leaves the client
  {canView ? <Input value={formData.email} .../> : <MaskedField path="email" value={formData.email} />}
  await update({ id, data: omitUnviewableCustomerPii(payload, canViewField) });
  ```


### A component declared inside a render is a new component every render
- **Date:** 2026-08-27
- **Mistake:** Adding the editable Properties tab to the unit preview, `PropertyTab` was declared
  as a `const` inside `UnitManagementComponent` — copying the shape of the `SkillTab` already
  there. Every click on a property toggle made the whole matrix visibly blink out and back.
- **Root Cause:** A component declared in a render body is a brand-new function object each time
  the parent renders. React compares `element.type` by reference, so a new identity means unmount
  the old subtree and mount a fresh one — every descendant loses its state and its DOM. Toggling
  set `propertyIds` in the parent, which re-rendered it, which remounted the matrix.
  `PropertyMatrixContent` seeds `maxHeight` to `0` and only fills it in from a post-mount effect,
  so the remount painted one frame at `max-height: 0` — the visible half of the flicker. The
  identical defect sat in `SkillTab` unnoticed for as long as that tab stayed read-only: nothing
  in it set parent state, so nothing ever triggered the remount.
- **Correct Behavior:** Hoist tab bodies to module scope and pass what they need as props
  (`UnitSkillTab`, `UnitPropertyTab`). Identity is then stable, React reconciles instead of
  remounting, and child state survives. Separately, seed layout state lazily
  (`useState(calcMatrixMaxHeight)`) so even a genuine first mount never paints at zero.
- **Prevention Rule:** Never declare a component inside another component's body — not even a
  small one, not even "just for this tab". If it takes hooks or props, it belongs at module
  scope; if it is pure markup, inline the JSX instead of wrapping it in a component. The symptom
  only appears once something in the subtree triggers a parent state change, so the absence of a
  flicker today is not evidence the code is correct. Same consequence as
  "A loading gate that swaps out a subtree throws away its state" — different trigger, and worth
  checking both when a UI resets itself for no obvious reason.
- **Example:**
  ```tsx
  // WRONG - new PropertyTab identity per render, so every parent state change remounts it
  const Parent = () => {
    const [ids, setIds] = useState<string[]>([]);
    const PropertyTab = ({ item }) => <Matrix ids={ids} onToggle={setIds} item={item} />;
    return <Preview tabs={[{ render: item => <PropertyTab item={item} /> }]} />;
  };

  // CORRECT - stable module-level identity, state passed in
  const PropertyTab = ({ item, ids, onToggle }) => <Matrix ids={ids} onToggle={onToggle} item={item} />;
  const Parent = () => {
    const [ids, setIds] = useState<string[]>([]);
    return <Preview tabs={[{ render: item => <PropertyTab item={item} ids={ids} onToggle={setIds} /> }]} />;
  };
  ```

### RTK Query's `data` is not scoped to the arg you asked for
- **Date:** 2026-08-27
- **Mistake:** The unit preview's Assigned Properties showed the PREVIOUS unit's properties
  whenever the newly previewed unit had none. A hand-rolled "is the shared query pointed at this
  record yet" guard was already in place and did not catch it.
- **Root Cause:** `const { data } = useGetUnitPropertiesQuery({ id: selectedUnitId })`. RTK Query
  defines `data` as *the latest returned result regardless of hook arg* — on an arg change it
  keeps serving the previous arg's payload until the new arg yields a **successful** result. When
  the BFF answers an empty set with a failure envelope (`hybridBaseQuery` turns that into a real
  RTK error), the new arg never yields one, so `data` stayed on the old unit indefinitely. The
  guard could not see this: it compared ids and `isFetching`, both of which had already settled
  into the "ready" state while `data` was still stale. A second hole compounded it — `assigned`
  was gated on `!isLoading`, and `isLoading` was itself gated on `hasUnitId`, so a record with a
  blank `unitId` bypassed the guard entirely.
- **Correct Behavior:** Destructure `currentData`, which is scoped to the current hook arg and is
  `undefined` until that arg itself resolves. Gate derived view state on the positive condition
  (`isReady && !isFetching`), never on the negation of a flag that has its own preconditions.
- **Prevention Rule:** Whenever a query arg is driven by which record the user is looking at —
  preview modals, master/detail, tabs over a selected row — read `currentData`, not `data`. Treat
  `data` as "last success this hook ever saw", because that is what it is. And remember this
  codebase's envelope rule: an empty result can arrive as a *failure*, so "no rows" and "request
  errored" are the same event to RTK — which is exactly the case where the stale-`data` fallback
  is visible and permanent.
- **Example:**
  ```tsx
  // WRONG - on unit change, keeps rendering the previous unit until the new one SUCCEEDS
  const { data, isFetching } = useGetUnitPropertiesQuery({ id: selectedUnitId });
  const rows = (data?.data as UnitProperty[]) || [];
  <Assigned rows={isLoading ? [] : rows} />

  // CORRECT - arg-scoped read, and the view gates on the positive condition
  const { currentData, isFetching } = useGetUnitPropertiesQuery({ id: selectedUnitId });
  const rows = (currentData?.data as UnitProperty[]) || [];
  const visible = (isReady && !isFetching) ? rows : [];
  <Assigned rows={visible} />
  ```

### Reading a guard through a ref removes the effect's reason to re-run
- **Date:** 2026-08-27
- **Mistake:** The boundary sketch layer's "stored rings -> what is on the map" effect skipped
  itself while a gesture was running, by reading `modeRef.current !== "idle"`. Cancelling a draw
  then left the map blank: the polygon that had been on it was gone, and the boundary was still
  in the field's value with nobody left to redraw it.
- **Root Cause:** Starting a draw clears the layer, and cancelling one restores nothing - the
  stored rings never changed, so their identity never changed either. The effect's only other
  dependency was `isReady`. Returning to idle WAS the event that should have redrawn, and reading
  the mode through a ref is precisely what hid that event from React. The ref made the guard
  correct and the trigger absent.
- **Correct Behavior:** Depend on `mode` and guard on the dependency (`if (mode !== "idle") return`).
  The effect then re-runs on the transition, and an idempotence check - here a signature compare
  against what is already drawn - keeps the extra runs free.
- **Prevention Rule:** A ref belongs in an effect for values it must READ WITHOUT re-running for
  (callbacks, the theme in a build-once effect). The moment a value decides *whether the effect
  should do its work*, it is a dependency, because every transition of it is a reason to re-run.
  When the worry is "this will now run too often", the answer is an idempotence check inside the
  effect, not a ref outside its dependency list.
- **Example:**
  ```ts
  // WRONG - returning to idle is invisible, so nothing ever restores the polygon
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => {
    if (!isReady || modeRef.current !== "idle") return;
    redraw(rings);
  }, [isReady, rings]);

  // CORRECT - the transition re-runs it; the signature check makes repeats free
  useEffect(() => {
    if (!isReady || mode !== "idle") return;
    if (ringsSignature(rings) === renderedSignatureRef.current) return;
    redraw(rings);
  }, [isReady, rings, mode]);
  ```

### An RTK Query endpoint edit does not reach the browser on hot reload
- **Date:** 2026-08-28
- **Mistake:** `updateAppointmentType`'s body was fixed to stop leaking `appointmentTypeId` into
  the GraphQL input, `tsc -b` passed, and the change was reported as done — but the app kept
  sending the OLD payload. The mapping was blamed next; the mapping was never the problem.
- **Root Cause:** Vite invalidates the edited `src/cms/store/api/*.ts` module, and every importer
  is a `.tsx` module with a default component export — a React Fast Refresh boundary — so the
  update is hot-applied instead of triggering a full page reload. The module re-executes,
  `injectEndpoints` runs a second time against the same api slice, and RTK Query 2.x skips any
  endpoint name it has already registered unless `overrideExisting: true` is passed
  (it `console.error`s and `continue`s). The original `query` closure keeps serving requests.
- **Correct Behavior:** Every `injectEndpoints` call in `src/**/store/api/` now passes
  `overrideExisting: import.meta.env.DEV`, so dev re-injection replaces definitions while the
  production guard is untouched. Keep passing it on any new api slice file.
- **Prevention Rule:** When a verified code change appears to have no effect at runtime, suspect
  the runtime before re-editing the code: a registry that is populated once per module evaluation
  (RTK endpoints, event listeners, singleton caches) survives HMR with its FIRST values. Confirm
  with a hard reload / dev-server restart before forming a second theory — and treat
  "`tsc -b` passes" as evidence the code compiles, never as evidence the browser is running it.
- **Example:**
  ```ts
  // WRONG - after an HMR update, the previously registered `query` is what still runs
  export const appointmentTypeApi = baseWelcomeCrmApi.injectEndpoints({
    endpoints: builder => ({ /* ... */ }),
  });

  // CORRECT - dev re-injection replaces the definitions; production keeps the guard
  export const appointmentTypeApi = baseWelcomeCrmApi.injectEndpoints({
    endpoints: builder => ({ /* ... */ }),
    overrideExisting: import.meta.env.DEV,
  });
  ```

### Close the dialog that is on screen, not the one you opened from
- **Date:** 2026-08-28
- **Mistake:** In `ServiceManagement.tsx` the Type and Sub-Type confirmation modals stayed on
  screen after Confirm. The save itself worked — the toast fired and the list refreshed behind a
  dialog the user had to dismiss by hand.
- **Root Cause:** A two-step flow with two independent flags: Save does
  `setTypeConfirmIsOpen(true); setTypeIsOpen(false)`, so by the time `handleTypeSave` runs, the
  form modal is already closed and the confirm modal is the visible one. The handler's `finally`
  closed `typeIsOpen` — a no-op — and never touched `typeConfirmIsOpen`. A second path was worse:
  the `if (errors.length > 0) return;` guard sits BEFORE the `try`, so `finally` never runs at all,
  and the messages `validateType()` sets render inside the form modal, hidden behind the confirm
  dialog — Confirm appeared to do nothing, with no exit but Cancel.
- **Correct Behavior:** The `finally` closes every flag the flow may have opened
  (`setTypeConfirmIsOpen(false); setTypeIsOpen(false)`), and the validation guard hands control
  back to the step that can display its errors (`setTypeConfirmIsOpen(false); setTypeIsOpen(true)`).
  `AppointmentTypeManagement.tsx` is the reference: its `finally` closes both flags.
- **Prevention Rule:** In a multi-step modal flow, the handler runs in a LATER step than the one
  that called it — close by asking "which flags can be true right now?", never "which modal did
  this button live in?". And any `return` placed before the `try` opts out of the `finally`
  cleanup: either move the guard inside the `try`, or repeat the teardown on that branch.

### An ArcGIS SDK error is not an `instanceof Error`
- **Date:** 2026-08-28
- **Mistake:** `isAbortError` in `ArcgisAddressMap.tsx` was written as
  `error instanceof Error && error.name === "AbortError"`. It never returned true, so both of its
  guards were dead: every React StrictMode remount logged "Failed to load basemap from the ArcGIS
  styles service; using fallback" and ran the fallback branch, and a view destroyed mid-load would
  have surfaced a user-visible "Failed to initialise map" through `onError`.
- **Root Cause:** `@arcgis/core/core/Error` is a standalone class that does NOT extend the native
  `Error` — it just sets `type`, `name`, `message`, `details` on itself. The give-away in the
  console is the `type: 'error'` field and a minified constructor name (`_r`), not `Error`.
- **Correct Behavior:** Delegate to the SDK's own duck-typed helper,
  `promiseUtils.isAbortError(error)` from `@arcgis/core/core/promiseUtils.js` (typed
  `(error: unknown) => boolean`). It matches on `error.name` alone, with no prototype test.
- **Prevention Rule:** Never narrow a third-party SDK's rejection with `instanceof Error`. Check
  the library's error class in `node_modules` first, and prefer the library's own type guard when
  it ships one. A guard that silently never matches is worse than no guard: it converts expected
  noise into a false failure report and drowns the real failure it was written to catch.

### An empty GeoJSON FeatureCollection loads as a table, not as an empty layer
- **Date:** 2026-08-28
- **Mistake:** The `boundary-country` `GeoJSONLayer` failed with
  `featurelayerview:table-not-supported`, and nothing in the app noticed: the Country toggle in
  the boundary picker was silently inert and `setIsError` never fired.
- **Root Cause:** No country has a drawn polygon, so `buildLevelData` emits
  `{"type":"FeatureCollection","features":[]}`. GeoJSONLayer infers `geometryType` from the parsed
  features, so it stays `null`; `get isTable(){ return this.loaded && null == this.geometryType }`
  is then true, and `FeatureLikeLayerView2D` refuses to create a view for a table. `layer.load()`
  RESOLVES — a table is a valid loaded layer — so the `.catch` on it can never report this.
- **Correct Behavior:** Declare `geometryType: "polygon"` on the layer. The parser takes the
  declared value as its seed and only infers when it is null, and the layer's post-load
  `revertToOrigin` covers `objectIdField`/`fields`/`timeInfo` only, so a declared value survives.
- **Prevention Rule:** Data-driven layers must be correct at zero rows, not just at the row count
  the current tenant happens to have — a fresh org would have hit this at all three levels. And
  when a resource can fail AFTER its `load()` promise resolves (layer views, workers, render
  pipelines), a `load().catch()` is not error handling: find the stage that actually reports, or
  accept that the failure is console-only and say so in a comment.


### A phantom dependency can load a second copy of a context-based library
- **Date:** 2026-08-28
- **Mistake:** `/kms/articles` threw `useNavigate() may be used only in the context of a <Router>
  component.` at `src/kms/articles/index.tsx:21`, even though `main.tsx` mounts `<BrowserRouter>`
  above the whole tree. The stack pointed at a component nested many levels inside the Router, so
  the message was actively misleading — nothing was rendered outside the provider.
- **Root Cause:** `node_modules/react-router` was a real directory at 7.6.2 (an orphan left by the
  stale `package-lock.json` npm install), while pnpm linked `react-router-dom` 7.13.0 to its own
  `react-router` 7.13.0 in `.pnpm`. 16 files import from bare "react-router" — a package that was
  never declared in `package.json` — so they resolved to the orphan. Two physical copies means two
  `createContext()` calls: the provider published on one `NavigationContext`, the hook read the
  other, got `undefined`, and threw the "outside a Router" invariant.
- **Correct Behavior:** Declare the package explicitly (`"react-router": "7.13.0"`, exact, matching
  what `react-router-dom` pins), add `resolve.dedupe` in `vite.config.ts`, then
  `rm -rf node_modules/react-router node_modules/.vite && pnpm install`. Vite's optimizer keys its
  cache on `browserHash`, so a stale `node_modules/.vite` keeps serving the old copy after the fix.
- **Prevention Rule:** "Used outside its provider" from a context-based library (React Router,
  Redux, React Query, any `createContext` package) means *check for duplicate copies before
  checking the component tree*. Two fast, conclusive checks: `require.resolve` the package from the
  repo root and from the consuming package's directory — they must return the same path; and grep
  the `// node_modules/...` provenance comments in `node_modules/.vite/deps/<pkg>.js`, which name
  the exact tree each prebundle came from. Root causes that are not symlinks under pnpm are
  orphans, not dependencies. Also: importing a package absent from `package.json` works only by
  accident of hoisting — grep for bare specifiers that no manifest declares.
- **Example:** `node_modules/.vite/deps/react-router.js` carried
  `// node_modules/react-router/dist/development/chunk-…` while `react-router-dom.js` carried
  `// node_modules/.pnpm/react-router@7.13.0_…/…`. After the fix, both entries import
  `NavigationContext` from one shared `chunk-SQN6XHDY.js` and shrank from 385 KB / 457 KB to
  6 KB / 14 KB.

### `t` from useTranslation is a new function every render
- **Date:** 2026-08-31
- **Mistake:** `LongdoSearchBox`'s debounce effect listed `t` in its dependency array and opened with
  an unconditional `setCandidates([]); setIsSearching(false)` for terms shorter than the search
  floor. Opening the case creation form produced an endless
  "Maximum update depth exceeded" loop before a single character was typed.
- **Root Cause:** Two independent faults that only loop together. `useTranslation`
  (`src/core/hooks/useTranslation.ts`) returns `t: translate`, where `translate` is declared inside
  the hook body — so it is a **new function identity on every render** and can never satisfy a
  dependency comparison. And `setCandidates([])` hands React a fresh array every call, so the state
  never compares equal and React's bail-out never engages. Effect runs → sets state → re-render →
  new `t` → effect runs again.
- **Correct Behavior:** Keep `t` out of dependency arrays. Read it through a ref
  (`translateRef.current = t`) the same way this folder already holds `onError`/`onSelect`, and make
  any state write in an effect idempotent: `setCandidates(previous => previous.length === 0 ? previous : [])`.
- **Prevention Rule:** In this codebase, `t` from `useTranslation` is **never** a valid dependency —
  neither is any other value rebuilt inside a hook body. Before adding a dependency to a `useEffect`
  that writes state, ask whether that value is referentially stable across renders; if it is a
  function or an object literal, hold it in a ref instead. Separately, never write a fresh `[]` or
  `{}` into state unconditionally from an effect — pass the updater form and return `previous`
  unchanged when there is nothing to clear, so a stray re-run cannot become a loop.
  (`useMemo` with `t` is merely wasted work, not a loop — the rule is about effects that set state.)
- **Example:**
  ```ts
  // WRONG - new `t` each render re-runs this, and [] is always a new identity
  useEffect(() => {
    if (term.length < MIN) { setCandidates([]); return; }
    // …
  }, [term, t]);

  // CORRECT - src/cms/components/case/createCase/map/longdo/LongdoSearchBox.tsx
  const translateRef = useRef(t);
  translateRef.current = t;
  useEffect(() => {
    if (term.length < MIN) {
      setCandidates(previous => (previous.length === 0 ? previous : []));
      return;
    }
    // …
  }, [term, language]);
  ```

### A pure helper in an SDK-bound module drags the whole SDK with it
- **Date:** 2026-09-01
- **Mistake:** The Longdo sketch hook imported `ringsSignature` - a one-line `JSON.stringify` - from
  `map/sketch/sketchGeometry.ts`. That file also imports `@arcgis/core`'s `Polygon`,
  `SpatialReference` and `webMercatorUtils`, so the Longdo-only chunk went from 25 KB to **210 KB**
  and shipped Esri geometry into a build configured to use a different map SDK entirely.
- **Root Cause:** Bundlers resolve imports per MODULE, not per binding. Importing one tree-shakeable
  function from a module still evaluates that module's import graph, and a side-effectful vendor SDK
  is not tree-shaken away. Nothing in the type system or the linter says a word about it.
- **Correct Behavior:** Provider-neutral helpers live in provider-neutral modules. `ringsSignature`
  moved to `@/cms/utils/areaGeometry`, which imports nothing but types, and both sketch layers import
  it from there. The chunk went back to 31 KB.
- **Prevention Rule:** Before importing anything into a provider-specific module (`map/longdo/**`),
  check what the SOURCE module imports, not just what you are naming. If a shared helper is pure,
  it belongs beside the other pure helpers (`@/cms/utils/*`, `*Types.ts`), never in a file that
  imports a rendering SDK. The check that catches this is a build, not a type-check: compare the
  provider chunk's size before and after, and treat an unexplained jump as a leak rather than as
  the feature being big.
- **Example:**
  ```ts
  // WRONG - pulls @arcgis/core into a Longdo-only chunk for one JSON.stringify
  import { ringsSignature } from "../../sketch/sketchGeometry";

  // CORRECT - src/cms/utils/areaGeometry.ts imports only types
  import { MIN_RING_POINTS, closeRing, ringsSignature, roundRing } from "@/cms/utils/areaGeometry";
  ```

### Adding CRUD to a read-only entity: reuse its cache tag, and check `deleteItem`'s signature
- **Date:** 2026-09-10
- **Mistake risk:** Device Management (`system-configuration/device/DeviceManagement.tsx`) added
  create/update to the previously read-only `deviceIoTApi`. Two traps: (1) minting a fresh RTK
  cache tag would have left the case-map Device layer (`getDevicesInBounds`) stale after an admin
  edit; (2) `EnhancedCrudContainer`'s `deleteItem` prop is `(id: string) => Promise<unknown>` -
  it never passes the row, so a *soft* delete (PATCH `active: false`) has nothing to build the
  body from unless the callback closes over the loaded `data`.
- **Root Cause:** RTK Query refetches a query only when a mutation invalidates a tag that query
  `provides`. A new tag no existing query provides refreshes nothing. And a container callback's
  signature is the contract - "delete" there means "I have an id", not "I have the entity".
- **Correct Behavior:** Both new mutations `invalidatesTags: ["Device Iot"]`, the same tag
  `getDeviceIoT` **and** `getDevicesInBounds` already `provide`, so one edit refreshes the admin
  list and the dispatcher's map together. `softDeleteDevice(id)` does `data.find(d => d.id === id)`
  then PATCHes `{ ...toDeviceUpdateData(row), active: false }`.
- **Prevention Rule:** When extending a read-only `*Api.ts` with mutations, grep the file for the
  tag its queries `provide` and reuse it - do not add a new one unless the read and write genuinely
  address different caches. Before wiring `EnhancedCrudContainer.deleteItem` to anything other than
  a plain hard `DELETE`, re-read its type in `EnhancedCrudContainer.tsx` - it is id-only.
- **Also:** new fields on a shared read model (`Device` gained `en`/`th`/`active`) must be
  **optional** if any existing consumer constructs the object as a literal
  (`deviceBoundsStub.ts`, test helpers) - a required field breaks `tsc -b` at every such site,
  and the BFF may not echo the field yet anyway.

### A new menu item added to the sidebar is not automatically in the topbar
- **Date:** 2026-09-14
- **Mistake:** Adding the Case Summary by Area page added a sidebar entry in
  `src/cms/layout/AppSidebar.tsx` but not the mirrored entry in `src/core/layout/SuperTopbar.tsx`'s
  "More" dropdown — reported by the user as a recurring mistake. Auditing the two files side by
  side while fixing it found a second, pre-existing instance of the exact same gap: `area-template`
  (Area Templates) was in the sidebar's `system_configuration` group with no counterpart in the
  topbar's `system_config` group.
- **Root Cause:** `AppSidebar.tsx` and `SuperTopbar.tsx` are two independently hand-maintained
  arrays of menu items — there is no shared source of truth, no shared config, and nothing that
  fails to compile or fails a test when one is updated and the other isn't. Adding a route to one
  file is silently easy to treat as "done" without ever looking at the other.
- **Correct Behavior:** Any time a menu item is added to (or removed from) `AppSidebar.tsx`'s
  `mainItems`, add the mirrored entry to the matching group in `SuperTopbar.tsx`'s `moreItems` in
  the *same* change — both use `permissions.hasPermission(...)`/`hasAnyPermission(...)` gates and a
  `t(...)` label, so the shape to copy is already established. Add the i18n keys for both
  (`navigation.sidebar.main.*` and `navigation.super_app.topbar.more.menu.*`) together too, not one
  at a time.
- **Prevention Rule:** Before reporting a "new menu item" task as complete, grep both
  `src/cms/layout/AppSidebar.tsx` and `src/core/layout/SuperTopbar.tsx` for the feature's route
  path. If the path appears in only one file, the task is not finished. Treat this as a mandatory
  last step, the same way i18n keys must land in all three `public/i18n/*.json` files.
- **Example:**
  ```tsx
  // AppSidebar.tsx — added, but incomplete on its own
  {
    name: t("navigation.sidebar.main.dashboard.nested.case_summary_by_area"),
    path: "/dashboard/case-summary-by-area",
    permission: permissions.hasPermission("dashboard.view"),
  }

  // SuperTopbar.tsx — the required mirror, same permission, prefixed with the cms mount path
  // because the topbar renders outside the cms router (unlike the sidebar)
  {
    icon: <Map />,
    name: t("navigation.super_app.topbar.more.menu.dashboard_analytic.sub_menu.case_summary_by_area"),
    path: "/cms/dashboard/case-summary-by-area",
    permission: permissions.hasPermission("dashboard.view")
  }
  ```

### Never call a context-consumer hook inside the component that provides that context
- **Date:** 2026-09-25
- **Mistake:** `useEntitlementsBootstrap()` was invoked directly in `AuthProvider`'s component
  body (`src/core/providers/AuthProvider.tsx`). The hook calls `useAuth()`, which reads
  `AuthContext` — a context only available *below* `<AuthContext.Provider>`. The app crashed on
  first render with `Uncaught Error: useAuth must be used within an AuthProvider`.
- **Root Cause:** A React component cannot consume the context it provides: the
  `<AuthContext.Provider>` element only exists in the component's returned JSX, so any hook in
  its own body runs *outside* the provider's scope. Mounting a hook "where the lifecycle lives"
  feels co-located but is exactly the wrong place when the hook reads that same context.
- **Correct Behavior:** Mount context-consuming bootstrap/effect hooks in a child component
  rendered inside the provider — here, a render-null `<EntitlementsBootstrap />` placed inside
  `<AuthContext.Provider>` in AuthProvider's JSX. Redux hooks (`useAppDispatch`/`useAppSelector`)
  are unaffected because `<Provider store>` wraps `AuthProvider` in `main.tsx`, but any hook
  reading `AuthContext` must sit below it in the tree.
- **Prevention Rule:** Before calling a custom hook inside a provider component, check every
  context hook it (transitively) calls. If any of those contexts is the one the component
  provides, extract a child component and mount it inside the provider's JSX instead. Verify
  with a runtime smoke check (dev server / first render), not just `tsc` — this class of bug
  type-checks perfectly and only fails at render time.
- **Example:**
  ```tsx
  // WRONG — crashes at render: useAuth() runs outside AuthContext.Provider
  export const AuthProvider = ({ children }) => {
    useEntitlementsBootstrap(); // calls useAuth() internally
    return <AuthContext.Provider value={v}>{children}</AuthContext.Provider>;
  };

  // RIGHT — the hook runs in a child, below the provider
  export const AuthProvider = ({ children }) => (
    <AuthContext.Provider value={v}>
      <EntitlementsBootstrap /> {/* calls useEntitlementsBootstrap(), returns null */}
      {children}
    </AuthContext.Provider>
  );
  ```

### Server-provided user fields typed as required are not guaranteed — backfill at the trust boundary
- **Date:** 2026-09-25
- **Mistake:** The entitlement bootstrap keyed fixture lookup off `user.organization`, typed as a
  *required* string in `src/core/types/auth.ts`. The frontend stores the BFF login response's
  `user` object verbatim (no `transformResponse`, no mapping), so if the backend omits the field,
  the lookup key was silently `undefined`, `loadEntitlements` never dispatched, and every
  entitlement gate silently reported "not locked" — no error, no badge, no way to notice from the
  UI.
- **Root Cause:** TypeScript's static guarantee (`organization: string`) was treated as a runtime
  guarantee. The BFF response shape is server-defined and unverified; a required-field type on an
  unmapped server payload masks exactly the failure it claims to prevent. Fail-closed-by-design
  UI (`isLocked` returns false until data is ready) then made the absence invisible.
- **Correct Behavior:** At the login trust boundary, backfill from authoritative client-side
  input: `AuthProvider.login` now fills `user.organization` from the login form's explicit tenant
  selection when the BFF omits it (copying, not mutating, the RTK-cached response). Lookup keys
  derived from server strings are matched tolerantly (`resolveFixture` is now trim +
  case-insensitive).
- **Prevention Rule:** Any value read from an unmapped server payload must be treated as
  potentially absent regardless of its TS type — validate or backfill it at the boundary where it
  enters the app, and make downstream lookups tolerant of casing/whitespace. When a feature gate
  "never triggers," check the data-loading path in Redux DevTools *before* touching the gate's
  rendering logic; and verify gating features against real backend responses, not only fixtures.
- **Example:**
  ```ts
  // WRONG — trusts the server to populate a field the type declares required
  const orgKey = state.user?.organization; // undefined at runtime, silently

  // RIGHT — backfill at the login boundary from the user's explicit selection
  const loggedInUser = response.user && !response.user.organization
    ? { ...response.user, organization: credentials.organization }
    : response.user;
  ```

### Never ship a lock badge or gate that upsells a route with nothing behind it
- **Date:** 2026-09-25
- **Mistake:** The live-chat sidebar entries (`/cc/lobby-incoming`, `/cc/chat-history`) were given
  `entitlement.chat` lock badges while no such routes existed — an *entitled* tenant (Professional/
  Enterprise) clicking through landed on the generic 404. The upsell worked; the entitlement
  delivered nothing.
- **Root Cause:** Gating was designed from the menu outward ("which nav items need locks")
  instead of from the entitlement contract outward ("what does an entitled tenant get when the
  gate opens"). Every gate has two sides, and only the locked side was built.
- **Correct Behavior:** Every entitlement gate must have a route-level answer for BOTH sides:
  locked tenants get the lock/upsell UI; entitled tenants get a real page — even if only a
  "coming soon" placeholder (`ProtectedRoute requiredFeature` + placeholder page). Sidebar badges
  alone are not a gate.
- **Prevention Rule:** When adding `feature` to a nav item or `requiredFeature` to a route,
  first confirm the target route exists and renders something for entitled users. If it doesn't,
  ship the placeholder page in the same change. Check both directions by logging in as a locked
  fixture tenant AND an entitled one (SKY-AI vs SIH/BMA fixtures).
- **Example:**
  ```tsx
  // WRONG — badge upsells a route that 404s for paying tenants
  { name: "Lobby", path: "/cc/lobby-incoming", feature: "entitlement.chat" }
  // (no /cc/lobby-incoming route registered)

  // RIGHT — placeholder page + route gate ship together with the badge
  <Route path="/lobby-incoming" element={
    <ProtectedRoute requiredFeature="entitlement.chat">
      <LobbyIncomingPage />  {/* "coming soon" placeholder */}
    </ProtectedRoute>
  } />
  ```

### Under VITE_USE_GRAPHQL=true, a list row only has the fields the GQL_MAP entry requests — check the field list before reading anything else off it
- **Date:** 2026-09-29
- **Mistake:** The OverviewTab read-only location map parsed `caseLat`/`caseLon` off the
  case-history list row (`CaseEntity`) and never rendered. The type declares those fields as
  required strings, and REST returns them — but the list runs through `hybridBaseQuery` with
  `VITE_USE_GRAPHQL="true"`, and `GET_LIST_CASE_QUERY.fields` in
  `src/cms/store/api/graphql/caseQueries.ts` requests only a handful of columns. GraphQL returns
  exactly what was asked for, so every row arrived with coordinates `undefined` and the
  `Number.isFinite` guard (correctly) hid the map. No error anywhere — the feature just silently
  didn't appear.
- **Root Cause:** The `CaseEntity` interface describes the REST/DB record, not the GraphQL
  projection. In GraphQL mode the runtime shape of a list row is the `fields` string in the
  matching `graphql/*Queries.ts` entry, full stop. Trusting the TS type over the query's field
  list masked the gap. (Same family as "server-provided fields typed as required are not
  guaranteed", but here the truncation happens in OUR query definition, not the server.)
- **Correct Behavior:** OverviewTab now sources coordinates from the already-fetched
  `CaseSop` record (`useGetCaseSopQuery` → `sopData.caseLat/caseLon`), whose GraphQL mapping
  uses the opaque `data desc` shape that passes the full object through, with the list-row
  fields as fallback only.
- **Prevention Rule:** Before reading a field off any list/detail row fetched through the
  hybrid base query, check the corresponding `fields` string in `src/**/store/api/graphql/
  *Queries.ts` — if the field isn't listed, it is `undefined` at runtime regardless of what
  the TS interface says. When adding a feature that needs a field missing from the projection,
  either source it from an opaque-`data` query already in flight (preferred) or extend the
  `fields` list after confirming the BFF schema exposes it — remember there is no REST fallback
  in GraphQL mode, so a bad field name breaks the whole endpoint, not just your feature.
- **Example:**
  ```ts
  // WRONG — assumes the list row carries every CaseEntity field
  const lat = parseFloat(caseItem.caseLat ?? ""); // always undefined in GraphQL mode

  // RIGHT — take it from a query whose mapping passes `data` through whole
  const caseLat = sopData?.caseLat ?? caseItem.caseLat;
  ```

### A tab hidden on truthiness of its own data never shows that data
- **Date:** 2026-09-29
- **Mistake:** `CasePanel.tsx`'s tab filter read `if (tab.id === "SubCase" && !!referCaseList) return false;`
  — it removed the SubCase tab exactly when `referCaseList` was truthy, i.e. exactly when there
  were sub-cases to display. The feature was fully built (SubCaseTab, create-sub-case modal,
  server-maintained `referCaseLists`) and invisible to every user who had data.
- **Root Cause:** The intended condition was "hide when EMPTY" (`!referCaseList`), written as its
  negation. `!!x` and `!x` read almost identically in a filter callback, and nothing fails to
  compile when a display condition is inverted — the only evidence is a feature that "doesn't
  exist" for users with data and appears (brokenly) for users without.
- **Correct Behavior:** The condition was removed entirely (the tab now always shows; an empty
  state and the Link action live inside it). When a hide-condition is genuinely needed, write it
  as a positive "show when" expression and read it back as English before committing:
  "this hides the tab when the list HAS items" is obviously wrong said aloud.
- **Prevention Rule:** Whenever a filter/conditional decides VISIBILITY of UI based on the very
  data that UI displays, test both branches mentally: data present → visible? data absent →
  hidden? An inverted truthiness check passes `tsc`, passes lint, and deletes a feature. Grep for
  the pattern when a supposedly-built feature is reported missing: `!!<collection>` near
  `return false` / `&&` short-circuits in tab or section filters.

### The idb `caseList` cache is a websocket sync artifact, not a display datasource
- **Date:** 2026-09-29
- **Mistake:** The old `SubCaseTab` resolved the parent's `referCaseLists` (an array of caseIds
  from the server) by reading `idbStorage.getItem("caseList")` and filtering it client-side.
  Linked cases that the websocket had never pushed into the local cache silently did not render —
  no error, no loading state, just missing rows that varied by device and session history.
- **Root Cause:** IndexedDB `caseList` is populated opportunistically by websocket messages and
  list-page visits (see `WebSocketProvider` / `idbStorage`), so its contents are "whatever this
  browser happened to sync", not "the cases that exist". Treating it as a queryable store made
  correctness depend on cache warmth. The server had already handed over the authoritative id
  list; the lookup of each id should have gone to the API.
- **Correct Behavior:** The reworked tab fetches each id via `useGetCaseByIdMutationMutation`
  (`GET /case/caseId/:id`) with `Promise.all` — id lists from the server are always resolved
  against the server. The localStorage/idb caches are write-through conveniences
  (`updateCaseInLocalStorage` after a PATCH) for offline/websocket freshness, never read sources
  for rendering a specific known set of ids.
- **Prevention Rule:** Never use `idbStorage` / `localStorage` case caches as the read side of a
  feature that knows WHICH records it needs.   If you hold server-provided ids, fetch them by id
  from the API. Cache reads are acceptable only for genuinely offline-first surfaces — and even
  then the UI must say the data may be incomplete, which a silent `.filter()` never does.

### `CaseSop` does not cast to `CreateCase` — map `formData`, never invent the rest
- **Date:** 2026-09-29
- **Mistake:** `useCaseReferLink` built the link/unlink PATCH body as
  `{ ...childSop.data, caseId, referCaseId } as CreateCase`. `tsc -b` rejected it (TS2352):
  the spread is missing `formData`, `caseSla`, `nodeId`, `deptId`, `commId`, `stnId`, so neither
  type sufficiently overlaps the other for a single `as`.
- **Root Cause:** `CreateCase` is a write DTO whose required fields are sourced from UI state in
  the normal save flow, not a subset of the `CaseSop` read model. A bare spread of the read model
  is therefore not even *cast-compatible* with it — and "fixing" the cast by filling the missing
  fields with `""`/`undefined` literals would have invented values that a replace-semantics PATCH
  could persist over real data.
- **Correct Behavior:** Add only the field that has a faithful source — `formData:
  childSop.data.formAnswer`, the same mapping `CaseDetailView`'s save uses — and cast
  `as unknown as CreateCase`, leaving fields the SOP doesn't carry (caseSla, station ids, nodeId)
  absent rather than blanked. The BFF already tolerates the full CaseSop-shaped body because the
  existing save spreads it too.
- **Prevention Rule:** When reusing a read model as a write payload, if `as T` fails with
  "neither type sufficiently overlaps", do not silence it by fabricating the missing required
  fields — each fabricated value is a potential data wipe on the server. Map what has a real
  source, omit the rest, and use `as unknown as T` with a comment saying why the gap is safe.

### A read model that type-checks as a mutation body can still fail GraphQL input validation
- **Date:** 2026-09-29
- **Mistake:** `useCaseReferLink` PATCHed `{ ...childSop.data, referCaseId } as unknown as
  CreateCase`. `tsc -b` passed; the BFF rejected it with two `BAD_USER_INPUT` errors:
  `caseSla` arrived as the number `97` (the SOP read model computes it — the TS interface
  doesn't even declare it, but the spread carries it) while `CaseUpdateInput.caseSla` is
  `String`, and `customerId` is **not a field of `CaseUpdateInput` at all** (customer linking
  has its own `CaseCustomerInput`/`UpdateCaseCustomer` mutation).
- **Root Cause:** GraphQL input types are curated server-side subsets of the record, not the
  REST write DTO and not the read model. `buildGraphQLQuery` passes the request body through
  verbatim as `variables.input` (only stripping `undefined`/`null`/`""`), so every key the
  spread carries must exist in the input type with a compatible scalar. Two spreads hid the
  mismatch from the compiler: the `as unknown as CreateCase` cast, and runtime fields the
  TS interface never declares.
- **Correct Behavior:** Fields the target input type does not define are dropped at the
  mapping layer, not per call site: `GqlMapConfig.omitInputFields` (honored in
  `buildGraphQLQuery`) removes them for every caller of that endpoint at once, and REST
  bodies stay untouched. `UPDATE_CASE_MUTATION` carries `omitInputFields: ["customerId"]`.
  Type coercions stay at the call site (`body.caseSla = String(...)` in
  `useCaseReferLink`) because the mapper omits, it does not convert. When the server
  reports input-coercion errors, remember it collects ALL of them in one pass — the
  reported fields are the complete violation list, so a minimal targeted fix is safe.
- **Prevention Rule:** Spreading a GET response into a mutation body is a cross-boundary
  transfer, not a copy. Before sending, diff the spread's runtime keys against what the target
  GraphQL input type accepts (the server's `BAD_USER_INPUT` message names both unknown fields
  and scalar mismatches — read the whole `errors` array), and never assume the TS interface
  enumerates the runtime fields. Same family as "A hidden input is not write protection" and
  "server-provided fields typed as required are not guaranteed": the type system does not
  model this boundary.
- **Related mapper behaviour:** `gqlMapper`'s input cleaning strips `""` — which silently
  turned case UNLINK (`referCaseId: ""`) into a no-op in GraphQL mode. `referCaseId` is now
  exempt from the strip (see the `v5.1` comment in `gqlMapper.ts`). Any future "clear a field
  by sending empty string" flow in GraphQL mode hits the same wall: check the strip list
  before assuming the value reaches the server.

### GraphQL input types are strict at EVERY nesting level — and the read model keeps growing
- **Date:** 2026-09-30
- **Mistake:** After `customerId` was fixed, the close-case save failed again with seven more
  `BAD_USER_INPUT` errors: top-level `docId` (a server-side read-model field the frontend
  never declares — it appeared when the BFF's record grew), and six fields nested inside
  `attachments[*]` (`orgId`, `caseId`, `createdAt`, `updatedAt`, `createdBy`, `updatedBy`),
  because `AttachmentInput` accepts only `id`/`type`/`attId`/`attName`/`attUrl`. The
  top-level `omitInputFields` mechanism couldn't reach the nested violations.
- **Root Cause:** Two compounding truths. (1) Input-type strictness applies recursively —
  passing validation at the top level says nothing about nested input types. (2) The BFF's
  read model is ALIVE: it gains fields (`docId` showed up between one error report and the
  next) without any frontend change, and every spread-echo caller inherits each new field as
  a fresh validation failure. The mapper's empty-strip also does not recurse, so nested
  `orgId: ""` placeholders survive cleaning and still fail the schema.
- **Correct Behavior:** `omitInputFields` now supports dotted paths applied recursively
  through arrays (`attachments.orgId` strips orgId from every item) — see the `v5.2`
  comment and `omitAtPath` in `gqlMapper.ts`, and the full violation list on
  `UPDATE_CASE_MUTATION` in `caseQueries.ts`. The place to encode "what the server's input
  type accepts" is that ONE config entry, shared by all four `patchUpdateCase` call sites
  (main save, schedule save, create-follow-up, linked-cases link/unlink).
- **Prevention Rule:** A `BAD_USER_INPUT` "Field X is not defined by type Y" error means:
  add X to the endpoint's `omitInputFields` in `graphql/*Queries.ts` (dotted if nested) —
  never patch a call site, and never assume a previously-clean payload is still clean after
  a BFF deploy. When choosing between omit-list and pick-list for a curated input type:
  without the authoritative schema in-repo, a PICK list fails SILENTLY (drops valid fields,
  data loss) while an OMIT list fails LOUDLY (a validation error naming the exact field).
  Prefer loud. `gqlMapper.test.ts` covers the case-update sanitizing contract — extend the
  fixture there when adding paths.
- **Watch item:** `CREATE_CASE_MUTATION` (`CaseInsertInput`) receives the same style of
  spread body plus `UploadFileRes`-shaped attachments but has reported no violations so far;
  if it errors, the same `omitInputFields` mechanism applies — do not "pre-fix" it blindly,
  because omitting a field the insert input DOES accept would silently stop persisting it.

### One rejected fetch in Promise.all blanks the whole list — and not every endpoint serves every record state
- **Date:** 2026-09-30
- **Mistake:** Linking a CANCELLED case succeeded, but the linked-cases list rendered empty,
  exactly as if the link had failed. The tab fanned the server's id list out with
  `Promise.all(childIds.map(id => getCaseById(id).unwrap()))`: the `/case/caseId/:id`
  lookup rejects (or returns no data) for terminal-state cases, one rejection fails the
  entire `Promise.all`, the catch left the list empty — every card gone, not just the
  cancelled one.
- **Root Cause:** Two stacked assumptions. `Promise.all` is fail-fast: the successful
  fetches are discarded with the first rejection. And endpoint choice was made by
  convenience (`getCaseByIdMutation` existed) without checking which case states it
  serves — `/dispatch/:caseId/SOP` demonstrably loads cancelled/closed cases (it powers
  their detail pages), `/case/caseId/:id` does not.
- **Correct Behavior:** SubCaseTab now fetches per id via `useLazyGetCaseSopQuery` with
  `Promise.allSettled`, partitions results (`partitionLinkedCaseResults` in
  `linkedCaseUtils.ts`), and renders any id whose details failed as a reduced "details
  unavailable" card that is still clickable and unlinkable. A server-provided id is proof
  the link exists; the UI must never silently drop it because a secondary lookup failed.
- **Prevention Rule:** When fanning a server-provided id list out into per-id fetches:
  (1) `Promise.allSettled`, never `Promise.all` — one bad record must not take the list
  down; (2) render failures explicitly (placeholder row), never filter them out silently;
  (3) pick the lookup endpoint by which RECORD STATES it serves, not by which hook is
  already imported — if the detail page can display the record, use the detail page's
  endpoint for lookups of that record.

### A file's name is not its encoding, and an environment's bucket is not a default
- **Date:** 2026-11-02
- **Mistake:** Wiring the boundary polygons to MinIO, two things were inferred from
  names instead of measured. (1) `.json.gz`, served as `Content-Type: application/gzip`,
  was assumed to be gzip - so a `response.json()` parser and a `DecompressionStream`
  branch were both on the table without evidence. The objects are PLAIN JSON: the bytes
  start with `[`, there is no `Content-Encoding`, and nothing decompresses them. (2)
  `BOUNDARY_MINIO_BASE_URL` was first written with a hardcoded fallback to the staging
  bucket, so a production deploy that omitted the variable would have read staging
  geometry and rendered successfully.
- **Root Cause:** A remote payload's properties were taken from its labels. An extension
  and a `Content-Type` are claims by the WRITER; the bytes are the contract. Likewise a
  bucket name in a sample URL describes ONE environment, and a default is a decision
  that silently applies to every environment that omits the variable. Neither failure is
  reachable by `tsc`, lint, or a unit test built on a hand-written fixture - all three
  only ever confirm what the author already believed.
- **Correct Behavior:** Fetch one real object and inspect the raw bytes before writing
  the parser (gzip magic is `1f 8b`; decode conditionally, so a writer that later starts
  compressing for real needs no change here). Require per-environment roots and treat
  "absent" as "not configured", falling back to a known-good code path with a loud error
  rather than to a plausible-looking default.
- **Prevention Rule:** Before parsing anything remote, spend one request looking at the
  BYTES rather than the name, the header or the documentation - and write the parser so
  the surprise is handled, not merely avoided. Any config value that identifies an
  environment (bucket, project, tenant, region) is required, never defaulted: a default
  belonging to another environment fails silently and looks healthy, which is worse than
  failing to start.
- **Example:**
  ```ts
  // WRONG - trusts the extension, and lets prod read the staging bucket
  const res = await fetch(url);              // ".json.gz"
  const rings = await res.json();            // breaks the day the writer gzips
  BOUNDARY_MINIO_BASE_URL: import.meta.env.VITE_X || "https://storage/cms-stg/area-org-tree",

  // CORRECT - read bytes, decompress only if they really are gzip
  const bytes = new Uint8Array(await res.arrayBuffer());
  const isGzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
  // ...and no default: empty means "not configured", handled explicitly by the caller
  BOUNDARY_MINIO_BASE_URL: (import.meta.env.VITE_X || "").replace(/\/+$/, ""),
  ```

### A store that exists is not a store that is populated — find the dispatcher before reading from it
- **Date:** 2026-11-02
- **Mistake:** `boundarySource.ts` needed the signed-in user's `orgId` from outside React and
  read `store.getState().auth.user?.orgId`. In a fully logged-in session that was `null`, so
  every boundary polygon silently failed to draw behind
  "Cannot load boundary geometry: the signed-in user carries no orgId". The reported cause -
  "the user has no orgId" - was wrong: the value existed all along, in a different store.
- **Root Cause:** `src/core/store/slices/authSlice.ts` defines an `auth` slice with a
  `loginSuccess` reducer, but **nothing in `src` ever dispatches it**. The real session lives in
  `AuthProvider`'s `useReducer` (`src/core/providers/AuthProvider.tsx`) and is rehydrated from
  `TokenManager.getStoredUser()` - the `"profile"` entry in localStorage/sessionStorage, which
  carries `orgId` at its root (`AuthService.createMockUser`, and `AuthProvider`'s own backfill at
  `AuthProvider.tsx:45`). Two parallel `AuthState`/`User` types exist - the Redux slice uses the
  CMS `User` (`@/cms/types`, no `orgId`), the context uses `@/core/types/auth` (has it) - and the
  type error that should have been the warning was silenced with a cast to `{ orgId?: unknown }`,
  which made an always-null read look deliberate.
- **Correct Behavior:** Read the persisted profile
  (`TokenManager.getStoredUser()` - synchronous, framework-free, so usable from a plain module).
  Belt and braces: the RTK base query already falls back to `TokenManager` for exactly the same
  reason, so this is the established source of truth, not a workaround.
- **Prevention Rule:** Before reading a value out of any shared state container (Redux slice,
  context, cache), grep for the thing that WRITES it and confirm it is actually dispatched. A
  slice that is defined, typed and exported proves nothing. If a cast is needed to make the read
  compile, that is the signal to go find the writer, not to narrow the shape and move on - and
  when a value can be absent, fail with a message that names the exact record inspected, so the
  next reader is not sent to the wrong place by a plausible-sounding symptom.
- **Example:**
  ```ts
  // WRONG - authSlice declares loginSuccess, but no dispatcher exists anywhere in src
  const user = store.getState().auth.user as { orgId?: unknown } | null; // always null

  // CORRECT - the store AuthProvider itself rehydrates from
  const profile = TokenManager.getStoredUser() as { orgId?: unknown } | null;
  const orgId = profile?.orgId;
  return typeof orgId === "string" && orgId.length > 0 ? orgId : null;
  ```

### A field name in a document is a claim about the data model
- **Date:** 2026-11-04
- **Mistake:** The v1 tenant-setup document listed fields and hierarchies that the product does
  not have: an area hierarchy of "Level 1 / Level 2 / Level 3" whose own example
  (`SKYICT / Central Zone / Station 1`) was a *department/command/station* path, a User Group
  `Main Category` column (`CAD`/`ORDER`/`KB`) with no such field, an appointment type with
  "category" and "stay duration", a priority scale documented as `CRITICAL 0 - NONCRITICAL 9`
  while the UI emits `0,0,1,2,0,1,2,0,1,2`, and a "Package" menu entry pointing at a route that
  does not exist. None of it failed anything: it was a document, and the customer was about to
  use it as the specification for provisioning a real tenant.
- **Root Cause:** The document was written from how the product *should* look, then carried
  forward by editing rather than by re-reading the code. A field name copies cheaply and its
  wrongness is invisible until someone types it into a form that does not have it. The same
  habit that makes prose reuse feel efficient is what makes a stale spec dangerous: there is no
  compiler, no test and no runtime between a document and the claim it makes.
- **Correct Behavior:** Every field, code, hierarchy level and route named in a document that
  will be used as a work order was traced to its source before publication - the TS interface
  (`src/**/types/*.ts`), the form component that renders it, the route table
  (`src/App.tsx`, `src/{cms,cc,kms}/App.tsx`), or the menu array. Claims that could not be
  traced were labelled as unverified instead of being restated. The corrections went into the
  new document as a numbered list with evidence paths, so the reviewer can check each one
  rather than re-auditing the whole document.
- **Prevention Rule:** Before publishing any document that another person will act on, treat
  every proper noun it contains - field name, code, status value, level label, menu item, route,
  permission key - as a claim requiring evidence, and cite the file you read it from. If a value
  came from a previous version of the document rather than from code, that is not evidence:
  re-verify or mark it unverified. When a document contradicts the code, the code wins and the
  contradiction gets an explicit correction entry - never a quiet edit.
  **This includes the document's own derived numbers and citations:** a count ("7 of 11 features"),
  a cross-reference ("§8 C17"), and a `file:line` range are claims exactly like a field name - the
  count must be computed from the artifact, the reference must resolve to a section that exists,
  and a line range may only be cited for lines actually read (otherwise cite the file alone).
  A summary written before the body is where inverted counts and dangling references come from;
  re-derive both after the body is final.
- **Example:**
  ```text
  WRONG (v1)                                  RIGHT (verified against code)
  Area L1/L2/L3 = SKYICT/Central/Station1   -> Area = Country > Province > District (types/area.ts)
  User Group: Main Category CAD/ORDER/KB    -> UserGroup = grpId/th/en/description/active
  Priority CRITICAL 0 .. NONCRITICAL 9      -> 4 labels, value = index inside group (0,0,1,2,...)
  Menu "Package" -> /cms/packages           -> no such route anywhere in src (dead link)

  WRONG (v0.2 draft, caught in self-audit)     RIGHT
  header "4 of 11 features gate nothing"    -> grep the feature keys: 4 gate, 7 gate nothing
  "§8 C17"                                  -> C17 does not exist; C14 is the workflow entry
  ".env.staging:51-90"                      -> only 52-56,68-85 were read; cite those
  ```
### An identifier the system assigns is not yours to invent

- **Date:** 2026-11-05
- **Mistake:** Writing `db/seed/skyict/02-sec_org-structure.sql`, the department's business key had
  to be supplied because a raw INSERT lists every column - so the script invented fixed, readable
  UUIDs (`5ec00001-...`, `5ec00002-...-0001`, ...) and derived the children's keys from them. The
  user rejected it outright: "dept_uuid ต้องไม่กำหนดเอง". Checking the contract afterwards confirmed
  why - the frontend's `DepartmentCreateData` / `CommandCreateData` / `StationCreateData` carry only
  `{active, en, th}` plus the parent id (`src/core/types/organization.ts:25-84`), i.e. the product
  treats these keys as server-assigned. The only thing that demanded a value was the column list of
  a hand-written INSERT, not the data model.
- **Root Cause:** A raw SQL statement's column list reads like a requirement ("supply all 36
  values"), and it silently converted "the database's job" into "the author's choice". Nothing in
  the statement, the type system or a dry run objects: invented ids insert fine, satisfy every FK
  and look correct in review. The mistake is invisible until someone asks who owns the value - or
  until a second environment diverges.
- **Correct Behavior:** Let the database mint every identifier the application never sends -
  `gen_random_uuid()` (or the column default) - and link rows by their natural business key instead
  of by a value written down in advance: children resolve their parent with a join on `(orgId, en)`,
  idempotency is guarded by `NOT EXISTS` on that same key, and the generated ids are printed at the
  end for whoever needs them next (here: the user seed's parameters). Surrogate `id` columns are
  omitted from the INSERT entirely so their default - and their sequence - stays intact.
- **Prevention Rule:** Before writing any value into a column, ask which side produces it. If the
  application never sends it - business keys, surrogate ids, tokens, timestamps, hash salts - the
  script must not choose it: use the database's generator and read the result back. Hard-coded
  identifiers in a seed/migration are acceptable only when the value is genuinely external and fixed
  (an enum code, a country code). Corollary: a statement that seems to require a value for such a
  column is a sign the script needs a generate-and-return step, not a literal.
- **Example:**
  ```sql
  -- WRONG - the author picked the tenant's department key
  \set dept_uuid '5ec00001-0000-4000-8000-000000000001'
  INSERT INTO public.sec_departments ("deptId", "orgId", en, ...)
  VALUES (:'dept_uuid'::uuid, :'org_id'::uuid, 'SKYICT', ...);

  -- CORRECT - the database assigns it; children resolve the parent by name
  INSERT INTO public.sec_departments ("deptId", "orgId", en, ...)
  SELECT gen_random_uuid(), :'org_id'::uuid, v.en, ...
    FROM (VALUES ('SKYICT')) AS v (en)
   WHERE NOT EXISTS (SELECT 1 FROM public.sec_departments d
                      WHERE d."orgId" = :'org_id'::uuid AND d.en = v.en);

  INSERT INTO public.sec_commands ("deptId", "orgId", "commId", en, ...)
  SELECT d."deptId", d."orgId", gen_random_uuid(), v.en, ...
    FROM (VALUES ('Center Zone')) AS v (en)
    JOIN public.sec_departments d ON d."orgId" = :'org_id'::uuid AND d.en = 'SKYICT'
   WHERE NOT EXISTS (SELECT 1 FROM public.sec_commands c
                      WHERE c."orgId" = d."orgId" AND c."deptId" = d."deptId" AND c.en = v.en);
  ```

### A script's execution environment is part of its contract

- **Date:** 2026-11-05
- **Mistake:** `db/seed/skyict/01-um_users.sql` and `02-sec_org-structure.sql` were written with psql
  meta-commands (`\set`, `\if :flag`) and described as runnable. The operator pasted them into a GUI
  SQL editor and got `ERROR: syntax error at or near "\"` / `LINE 57: \set org_id …` /
  `SQL state: 42601` - the client never sees `\set` as SQL. The scripts had been "tested" only through
  `psql`, which of course accepts them, so the test could not fail.
- **Root Cause:** Two assumptions were never stated, let alone checked: *which client* the operator
  uses, and *what the file must be* to be portable. `\set` felt like a neutral way to parameterise a
  script because it is the obvious one to whoever is writing from inside psql. A test run in the same
  tool that produced the file confirms the file works **there** - it cannot reveal a dependency on
  that tool.
- **Correct Behavior:** Parameters moved into a session `CREATE TEMP TABLE _seed_cfg (…);` populated by
  one `INSERT`, and each statement joined `_seed_cfg`; `\if :flag` became a `cfg.flag` guard in the
  WHERE clause. The files are now plain SQL: no `\`-commands, no `\gset`, no session assumptions
  beyond "one connection", and they run identically in psql, DBeaver, pgAdmin, DataGrip or CI.
- **Prevention Rule:** Treat the consumer of a script as part of its specification. Before shipping
  anything executable, name how it will be run and test it that way; if that is unknown, use only
  constructs every target client supports (plain SQL, explicit transactions) and put every parameter
  in one editable place. Applies beyond SQL: a shell snippet assuming bash on macOS, a Node script
  assuming a global CLI, a curl example assuming a shell that expands `{a,b}`. "It ran on my machine,
  in my tool" is the failure mode, not the evidence.
- **Example:**
  ```sql
  -- WRONG - works in psql, fails everywhere else with SQLSTATE 42601
  \set org_id '11111111-1111-1111-1111-111111111111'
  INSERT INTO public.sec_departments ("orgId", en) VALUES (:'org_id'::uuid, 'SKYICT');

  -- CORRECT - plain SQL, one edit point, same result in any client
  DROP TABLE IF EXISTS _seed_cfg;
  CREATE TEMP TABLE _seed_cfg (org_id uuid NOT NULL, actor text NOT NULL);
  INSERT INTO _seed_cfg VALUES ('11111111-1111-1111-1111-111111111111'::uuid, 'system');
  INSERT INTO public.sec_departments ("orgId", en)
  SELECT cfg.org_id, 'SKYICT' FROM _seed_cfg cfg;
  ```

### A guard that skips work without reporting is indistinguishable from success

- **Date:** 2026-11-05
- **Mistake:** `db/seed/skyict/01-um_users.sql` §3 guarded its INSERT with
  `WHERE NOT EXISTS (SELECT 1 FROM um_users WHERE username = ...)`, so a run against a database where
  10 of the 16 usernames already existed **under another orgId** inserted 6 rows, reported
  `INSERT 0 6`, and said nothing about the other 10. The operator saw six rows in a grid, concluded
  "the script does nothing", and two rounds went into debugging role assignment while the real problem
  was ten missing accounts.
- **Root Cause:** Two assumptions stacked. (1) *Scope*: `username` was assumed unique per tenant; it is
  unique across `um_users`, so "create this user for this tenant" was really "this person already has
  an account somewhere". (2) *Silence*: the NOT-EXISTS guard was written to prevent duplicates — a
  correct intent — but a skip is a **decision about data** and the operator never saw which rows were
  skipped or why. `INSERT 0 n` reports only what happened, never what did not.
- **Correct Behavior:** Before inserting, print a per-user report of where each username currently
  lives (`db/seed/skyict/00-diagnose-users.sql`, and §2c of the seed); after inserting, verify with an
  explicit state per user — `ok` / `IN OTHER ORG` (naming the owning orgId) / `NOT IN DB` / `ROLE
  DIFFERS` — instead of counting successful rows. Moving an account between tenants became a separate,
  off-by-default, explicitly-labelled step (`reassign_other_org`), because it takes the account away
  from the tenant that owns it.
- **Prevention Rule:** Any statement that skips rows must report **how many and why**, in the same run,
  in terms the operator can act on. And before treating an identifier as scoped (per tenant, per
  organisation, per environment), check the constraint that governs it: a global unique index silently
  converts "create" into "conflict", and every NOT-EXISTS guard on that column becomes a no-op that
  looks like a success. Same family as "A truthiness check is not a success check" — the evidence of
  work done is the reported state of every expected row, never the absence of errors.
- **Example:**
  ```sql
  -- WRONG - 10 rows silently skipped, output still looks like success
  INSERT INTO public.um_users (...) SELECT ... FROM _seed_users s
   WHERE NOT EXISTS (SELECT 1 FROM public.um_users u WHERE u.username = s.username);

  -- CORRECT - the same guard, but the run states what it did and what it refused to do
  SELECT s.username,
         CASE WHEN t.id IS NOT NULL THEN 'this tenant'
              WHEN o.id IS NOT NULL THEN 'IN OTHER ORG: ' || o."orgId"::text
              ELSE 'NOT IN DB' END AS state
    FROM _seed_users s
    LEFT JOIN public.um_users t ON t.username = s.username AND t."orgId" = cfg.org_id
    LEFT JOIN public.um_users o ON o.username = s.username AND o."orgId" <> cfg.org_id;
  ```

### A transposed literal is invisible to the eye — verify copied values by machine, not by re-reading
- **Date:** 2026-11-06
- **Mistake:** Transcribing the 16-user seed list into `db/seed/skyict/api-payloads/06-users.json`,
  `lastName: "Techa"` became `"displayName": "Wisarud Tehca"` — letters swapped. A re-read and even
  a grep for the name looked correct because the transposition is the same length with the same
  characters; the fix attempt first produced a SECOND wrong spelling ("Techna") because the eye
  keeps "reading" the intended word, not the bytes. The first detection was a grep that matched the
  line and showed the bytes — but the match was read as "the row is there", not "compare these
  bytes to the source".
- **Root Cause:** Literal values were copied by hand across an artifact boundary (SQL → JSON) and
  then "verified" by looking. A grep hit confirms PRESENCE, not CORRECTNESS: `Select-String 'Wisarud'`
  returns the line and the reader's expectation fills in the expected spelling. There is no compiler,
  schema or type between two files that both just contain strings.
- **Correct Behavior:** After writing a file that carries literals transcribed from a source file,
  run a scripted field-by-field comparison in the same turn: parse both files (regex/JSON), join on
  the natural key (username), and assert equality for every copied field; fix only what the diff
  reports. When a spelling looks suspicious, print the raw characters (char codes, or bracket the
  exact string) instead of re-reading the line.
- **Prevention Rule:** Never trust a visual re-read to verify a transcribed literal. When a file's
  strings were copied from another file, machine-diff the copied set against the source set before
  calling the work done — for names, ids, codes and other short strings especially, because
  transpositions and letter-swap typos are exactly what eyes skip. A search that "found the row" is
  not a verification; a comparison that reports `EQUAL` or names the differing bytes is. Same family
  as "A field name in a document is a claim": a value copied between artifacts remains a claim until
  checked against its origin.
- **Example:**
  ```powershell
  # WRONG - grep proves the row exists; the eye reads "Tehca" as "Techa"
  Select-String -Path 06-users.json -Pattern 'Wisarud'   # "looks right"

  # CORRECT - parse both artifacts and compare every copied field on the natural key
  $rows = [regex]::Matches($seedSql, "\('([a-z0-9.]+)',\s+'[^']*',\s+'([^']*)',\s+'',\s+'([^']*)',\s+'([^']*)',\s+'([^']*)',\s+'(\w+)'\)")
  foreach ($u in $usersJson) {
    $r = $rows | Where-Object { $_.Groups[1].Value -eq $u.username }
    if ($r.Groups[3].Value -ne $u.lastName) { "MISMATCH $($u.username) lastName [$($u.lastName)] want [$($r.Groups[3].Value)]" }
  }
  ```

### Invented literals masquerade as transcribed ones — machine-diff must check faithfulness, not just coverage
- **Date:** 2026-11-10
- **Mistake:** Building `docs/SKYICT-Pre-Config-JSON-Payloads.md` from two source docs, several
  "transcribed" values were actually invented: spare-part stock quantities "24/24/36/36/36"
  (those are WARRANTY months from the product table), `unitName` values "Staff"/"Internal"
  (the table's Unit-Name column is "UNIT-001"…), a KB article mapped to the wrong category
  (No Audio → No Audio *Troubleshooting* instead of → *Procedures*, which the source table's
  `2 (Procedures)` cell states), an extra `type:"part"` brand pair the doc never lists, and
  form-field `formRule: { options: [...] }` — a field that does not exist on `FormRule`
  (options live top-level, per the builder's own factory `function.ts:117-134`).
- **Root Cause:** A coverage-only check ("is the source string present in my file?") passes even
  when the file ALSO contains plausible invented values, because the eye reads its own prose as
  the intended meaning. Pairings (category↔article, brand↔part, column↔field) are the part a
  string-presence check cannot see. The deeper cause: the document was written from memory of
  the table while re-typing, instead of re-reading each table row at write time.
- **Correct Behavior:** The verification script (`docs/verify-skyict-preconfig.ps1`) runs BOTH
  directions: (1) coverage — every source literal must appear in the artifact; (2) faithfulness
  — every Thai (non-ASCII, Thai-letter) string in the artifact must be a substring of a source
  doc (no invented Thai). Pairings were checked by re-reading the source table rows at write
  time, and every contract field (e.g. `formRule`) was checked against its type definition, not
  against the shape the writer remembers.
- **Prevention Rule:** A verification of a transcribed artifact is only half done when it proves
  the source values are present. Always run the reverse check too — every value in the artifact
  that claims source provenance must be traceable to a source byte (or explicitly allow-listed
  as an invention/placeholder with a flag in the doc). Pairings (which value goes with which)
  must be re-read from the source table, never recalled.
- **Example:**
  ```powershell
  # COVERAGE (source -> artifact)
  foreach ($e in $expected) { if (-not $docN.Contains($e)) { "MISSING: $e" } }
  # FAITHFULNESS (artifact -> source): no invented Thai literals
  [regex]::Matches($docN, '[^\u0000-\u007F]+') | Where-Object { $_.Value -match '[\u0E00-\u0E7F]' } |
    ForEach-Object { if (-not $srcN.Contains($_.Value)) { "NOT IN SOURCES: $($_.Value)" } }
  ```

### "Verified" is a claim — a document that asserts machine verification must contain evidence that the check ran
- **Date:** 2026-11-10
- **Mistake:** The first draft of `SKYICT-Pre-Config-JSON-Payloads.md` §32 asserted
  "machine-checked … Result: 0 mismatches" while no script existed and no check had run. The
  claim was written as if the verification were already done, and several of the literals it
  claimed were checked (stock quantities, KB pairing, `formRule`) were wrong.
- **Root Cause:** The verification step was planned but not yet performed when the document was
  written; the sentence described the INTENDED process, not an executed one. A future reader
  (or a checkpoint summary) cannot distinguish "ran and passed" from "will run".
- **Correct Behavior:** Verification claims in a document are written AFTER the check executed
  and cite the executable evidence: the script path, how to re-run it, and the actual output of
  the run that just happened.
- **Prevention Rule:** Never write a "machine-verified / verified / checked" sentence into a
  deliverable before the verifying command has actually run in the session. The sentence must
  name the command/script that proves it and quote that run's output. If the check has not run
  yet, the doc says so explicitly ("verification pending") or the claim is omitted.
- **Example:**
  ```markdown
  <!-- WRONG -->
  The values above were machine-checked. Result: 0 mismatches.
  <!-- CORRECT -->
  Machine-checked by `verify-skyict-preconfig.ps1` (re-run: `pwsh -File ...`).
  Result (2026-11-10): PASS — 227 covered, 123 faithful, 0 mismatches.
  ```

### A batch text replacement that finds no match does not fail

- **Date:** 2026-11-11
- **Mistake:** Producing a 1,400-line document from a source document, then applying a batch of
  corrections with a script of `Replace(...)` calls. The script reported `edits applied`, and three
  of the planned corrections had silently done nothing: each search string had been written from
  memory of the source line rather than copied from the file, so the wrapped text did not match.
  The wrong cross-reference (`Appendix C.6` where `C.5` was meant) survived into the deliverable and
  was found only by a later, unrelated spot-read.
- **Root Cause:** `string.Replace` (and `sed`/`perl -pi`) return the string unchanged when the
  pattern is absent - there is no error, no warning, no exit code. A batch script therefore
  reports success for a set of edits it may not have performed, and the operator reads "ok" as
  "every edit landed". Compounding it: the search strings were reconstructed from memory of what
  the line *said* rather than copied from the file, which is exactly the class of mismatch -
  re-wrapped prose - that a human eye also skips.
- **Correct Behavior:** After any batch edit, re-read the region and confirm the change is present,
  and prefer verifying by *counting*: assert the replacements changed the file (line/byte delta, a
  grep for the NEW text, or a grep proving the OLD text is gone) inside the same command that made
  the edit, so a no-op cannot be reported as success. Search strings must be copied from the file,
  never retyped from memory.
- **Prevention Rule:** A text-mutation script is not "done" when it exits 0; it is done when the
  new text is observed in the file and the old text is observed absent. Every batch edit ends with
  a positive assertion (grep finds the new string) and a negative one (grep finds no old string) in
  the same run. Same family as "A guard that skips work without reporting is indistinguishable from
  success" and "`Verified` is a claim": the evidence of an edit is the changed file, never the
  absence of an error.
- **Example:**
  ```powershell
  # WRONG - reports "ok" whether or not anything matched
  $c = Get-Content $f -Raw
  $c = $c.Replace('Appendix C.6', 'Appendix C.5')
  Set-Content $f $c
  "ok"

  # CORRECT - the edit proves itself, in the same run
  $before = (Get-Content $f -Raw)
  $after  = $before.Replace('Appendix C.6', 'Appendix C.5')
  if ($after -eq $before) { throw "no-op: pattern not found" }
  Set-Content $f $after -NoNewline
  if (-not (Select-String -Path $f -Pattern 'Appendix C\.5' -Quiet)) { throw "new text absent" }
  if (Select-String -Path $f -Pattern 'Appendix C\.6' -Quiet) { throw "old text still present" }
  ```
### Renumbering a document's sections invalidates every reference to them - and a reference can resolve while still being wrong

- **Date:** 2026-11-11
- **Mistake:** Writing `docs/SKYCC-Pre-Config-JSON-Payloads.md`, sections were renumbered three times
  while the prose was written against the *planned* numbering (types = section 21, unverified = 22,
  corrections = 19). The finished file had **31 wrong `§N` references** - `§20 item 7` where the type
  table was `§25 item 7`, `§19 D5` where the discrepancy list was `§27`, `§21 item 4` pointing at
  "Case results" instead of the missing-contract table. Two more resolved to an existing but wrong
  section (`§23` = Organization settings, cited for "Machine verification" = `§28`); those passed the
  new automated check because the target heading existed.
- **Root Cause:** A section number is assigned when the document is planned and re-assigned every time
  a section is inserted - but the references were written incrementally and never re-read. Nothing
  fails: markdown renders a wrong `§` exactly like a right one. The two "resolves but wrong" cases show
  the deeper issue: *existence* of a target and *correctness* of the reference are different claims, and
  only the first is machine-checkable.
- **Correct Behavior:** Every `§N` was audited in one pass against the actual heading list (grouped by
  target number, then classified one by one), corrected with a script that asserts each replacement
  matched exactly once, and a **cross-reference integrity check** was added to the verifier: every `§N`
  must resolve to a `## N.` heading, with references into other documents explicitly marked and
  excluded.
- **Prevention Rule:** Treat a cross-reference as a claim needing evidence, exactly like a field name.
  After any renumbering or insertion, machine-check that every reference resolves, then *read* the
  references that resolve - existence is not topical correctness, and only a human pass catches
  "section 23 is about something else". Batch-fix with a script that asserts each edit matched exactly
  once and abort before writing if any did not, so a partial renumbering cannot land.
- **Example:**
  ```powershell
  # the fix script refuses to write unless every replacement matched exactly once
  foreach ($p in $pairs) {
    $n = ([regex]::Matches($doc, [regex]::Escape($p[0]))).Count
    if ($n -ne 1) { throw "MISS ($n): $($p[0])" }   # abort -> nothing written
    $doc = $doc.Replace($p[0], $p[1])
  }
  Set-Content -LiteralPath $f -Value $doc -NoNewline
  ```

### An artifact governed by a validation rule cannot contain its own counter-example

- **Date:** 2026-11-11
- **Mistake:** A Thai-faithfulness check (every Thai string in the document must come from a source
  document) was documented in the document itself, quoting the deliberately-corrupted string the
  negative control had produced. The next run failed on the document's own explanation: the invented
  Thai was now *in* the artifact. Worse, the same trap fired twice more - an invented `sTypeCode`
  example (`5299`) written into the section describing the invented-code check, and a recorded
  cross-reference count (`123`) that the very act of editing invalidated (`124`).
- **Root Cause:** A validator that scans the whole artifact has no notion of "this occurrence is
  illustrative". Documentation of a check is content like any other, so an example of a bad value is a
  bad value. The count case is the same shape: a number that summarises the artifact changes when the
  summary is written into it.
- **Correct Behavior:** Describe counter-examples without reproducing them ("a Thai suffix was appended
  to a skill's Thai name", "a plausible code outside the C.5 set"), and say why the literal is absent so
  the next author does not re-add it. For self-referential numbers, re-run after the edit and confirm
  the recorded value still equals the live one - or drop the number from the prose.
- **Prevention Rule:** Before quoting a failing value inside the document that the check governs, ask
  whether the check would flag the quote. If yes, paraphrase. And any quoted metric about the artifact
  (counts, sizes, line numbers) must be re-derived *after* the final edit, never before - the act of
  writing it down can change it. Corollary: prove the guard can fail by running it against a corrupted
  **copy**, never by putting the corruption in the deliverable.
- **Example:**
  ```markdown
  WRONG  The check reported: "Thai string 'การเรียกเก็บเงินลูกค้า' is not in any source"   -> re-fails
  RIGHT  The check reported a NOT-FAITHFUL line naming the invented suffix (not reproduced here:
         any Thai literal in this file must itself be traceable to a source).
  WRONG  recorded "123 §N references resolve" -> the edit that added this sentence made it 124
  RIGHT  update the number after the final edit, then re-run and confirm stability.
  ```

### A hardcoded `isLoading` is indistinguishable from a real one — and a page that gates on it is dead forever

- **Date:** 2026-11-12
- **Mistake:** The Organization Settings -> Map Settings page rendered nothing but the skeleton
  placeholder, permanently, for every signed-in user. `MapSettingsSection` returned the placeholder
  on `if (isLoading)`, and `useOrgMapSettings` returned `isLoading: !isMock && !!orgId` - a
  constant `true`. Every `.env*` sets `VITE_MOCK_API="false"` and every signed-in user carries an
  `orgId`, so the branch always fired: the form, the entitlement gate and the Save button were
  never mounted at all.
- **Root Cause:** The hook had been written against a real query, then the query was commented out
  because the backend route did not exist yet (and with it `realLoaded`, which became a bare
  `buildDefaultOrgMapSettings(orgId)`). The `isLoading` expression lost its third term in the same
  edit and became a condition that is simply true, while the *correct* line stayed directly above it
  as a comment. With no fetch in flight there is nothing that can ever settle the flag, so the
  placeholder is not a transient state - it is the final state. The sibling
  `useOrgAssignmentRules`, nominally a mirror of this hook, still had its live query and the correct
  `!isMock && !!orgId && isLoading`, which is what made the divergence invisible: both files read
  as "the same hook" at a glance.
- **Correct Behavior:** Keep the query live (its failure is already isolated downstream: the
  `isOrgMapSettings` shape guard turns 404 / GraphQL error into schema defaults), so `isLoading` is
  the query's own flag narrowed by the same conditions the query is `skip`ped on. And gate the page
  on the FIRST load only - a settled-once flag - so the refetch that every Save triggers
  (`invalidatesTags: ["Organization"]`) cannot unmount a form that now holds `errors`,
  `advancedOpen` and the admin's edits.
- **Prevention Rule:** A loading/data flag in a facade hook must be derived from a request that
  actually runs; never write a literal (or a shortened condition) into `isLoading` / `isLoaded`.
  When a query is disabled until a backend ships, introduce a named placeholder with its own comment
  (`const realIsLoading = false // no fetch yet`) rather than editing the real expression, and grep
  the mirror hook that the file claims to follow (`useOrgAssignmentRules` here) before assuming the
  shape is right. Symptom to recognise: skeleton / spinner that never resolves, no error in the
  console, and the component's own `if (isLoading) return` sits ABOVE its entitlement or error
  branches, so nothing downstream can ever explain itself.
- **Example:**
  ```ts
  // WRONG - true for every real session, and no request exists to settle it
  // isLoading: !isMock && !!orgId && isLoading,
  isLoading: !isMock && !!orgId,

  // CORRECT - the query runs, its flag settles, and a failure falls back to defaults
  const { data, isLoading } = useGetOrgMapSettingsQuery(orgId, { skip: !orgId || isMock });
  return { loaded, isLoading: !isMock && !!orgId && isLoading };
  ```
  ```tsx
  // WRONG - every refetch unmounts the form, discarding errors/edits/disclosure state
  if (isLoading) return <Skeleton />;

  // CORRECT - placeholder for the first load only
  const [hasSettledOnce, setHasSettledOnce] = useState(false);
  useEffect(() => { if (!isLoading) setHasSettledOnce(true); }, [isLoading]);
  if (isLoading && !hasSettledOnce) return <Skeleton />;
  ```

### A client-side mapping is a claim about the server's schema — never validate it against its own shape

- **Date:** 2026-11-13
- **Mistake:** Auditing "which endpoints still use REST", 43 of the 335 `GQL_MAP` entries turned out
  to name something the BFF does not define: a `root: "Organization"` that does not exist (4 entries,
  including the Map Settings and Assignment Rules screens that are shipped), a `root: "CallControl"`
  (11) and `root: "Email"` (4), eleven `Get*ById` operations where only `GetList*` exists, and four
  list mappings requesting `currentPage/pageSize/totalRecords/totalFiltered/totalPage` that the
  GraphQL `ApiResponse` type does not have. Every one of them looks complete in review, compiles,
  lints, and fails only when a user opens the screen — because with `VITE_USE_GRAPHQL="true"` there
  is no REST fallback.
- **Root Cause:** The mapping layer is a hand-written string template
  (`gqlMapper.buildGraphQLQuery`), so there is no compiler, type or test between it and the server
  contract. A mapping was verified by reading it — "root Organization, operation GetOrgMapSettings,
  reads fine" — which checks internal consistency, not resolvability. The GraphQL schema was treated
  as something the backend team owns and the frontend may assume, when in fact the FE's own
  assumption *is* the risk surface: an unknown root fails exactly like a typo.
- **Correct Behavior:** Ask the server. Anonymous introspection is open on the BFF, so
  `scripts/validate-gql-map.mjs` re-parses every `GQL_MAP` entry exactly as `buildGraphQLQuery`
  builds it and walks the root → operation → selection set against the introspected schema. It needs
  no token and sends no document, so it is safe to run against any environment. First run: 43 of 335
  entries rejected; after the fixes, 38 (all pre-existing backlog) and none of the new ones.
- **Prevention Rule:** Any hand-written artifact that mirrors a remote contract — a GraphQL document,
  a REST route map, a protobuf field name, an SQL column list — must be checked against that
  contract by machine before it is called done, and the check must be re-runnable per environment
  (staging and production schemas drift). Prefer a check that fails loudly on a name the server does
  not know, over any that merely confirms the artifact is well-formed. Corollary for this repo:
  before adding a `GQL_MAP` entry, confirm each of `root`, `operationName`, `inputType` and every
  name in `fields` exists by introspection — do not infer `Get*ById` from the existence of a
  `GetList*`, and do not copy a `root` from a sibling mapping (the `Organization` entries were
  copied from each other, so the same non-existent root propagated four times).
- **Example:**
  ```bash
  # every entry the BFF cannot resolve, with the exact missing name
  node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql
  #   Query.Organization does not exist (mapped root is unknown to the BFF)
  #   ApiResponse.totalRecords does not exist
  #   AppointmentTypeQuery.GetAppointmentTypeById does not exist
  ```

### A validator that disagrees with the code it validates manufactures defects

- **Date:** 2026-11-13
- **Mistake:** The first two runs of `validate-gql-map.mjs` reported 64 then 44 "broken" entries, and
  most of them were the tool's own bugs: it decided a mapping was a mutation from the HTTP method
  (the mapper decides from `config.mutation` alone, so a `POST` mapped to a read was checked against
  the Mutation root and invented ~20 defects), it flattened nested selection sets onto the parent
  type (inventing every `data { ... }` field as a missing field of `ApiResponse`), it read `mutation:
  true` as the string `"true"`, and it scanned raw source so the comment `"/role/add must be declared
  before /role/:id"` was parsed as a real key. Two rounds went into the tool instead of the task.
- **Root Cause:** The validator's rules were written from an intuition about GraphQL rather than read
  out of `buildGraphQLQuery`, the single place that defines them. A tool that models the production
  code from memory drifts from it exactly the way a hand-written mapping drifts from the schema — the
  same failure this tool exists to catch, one level up.
- **Correct Behavior:** Derive each rule from the production path and say which line it came from
  (`isMutation = config.mutation === true`, "the document keyword is `config.mutation`, the method
  only picks the key"), calibrate against entries already known to work, and treat a large,
  surprising failure count as a bug in the checker until proven otherwise. Also: strip comment lines
  before scanning source, and only claim a defect after reading the specific names it printed.
- **Prevention Rule:** When writing a checker for code, model the code's own rule — quote the
  function and condition it copies — and prove the checker first against known-good cases; if the
  first run flags a large share of the corpus, fix the checker before anyone acts on the list. Same
  family as "A batch text replacement that finds no match does not fail": a tool's exit code is not
  evidence, its output on a known-good case is. And a checker that can only be trusted after several
  iterations must never be used to justify edits in the same session without re-running it on the
  pre-change state (here: 43 before, 38 after, none of the new ones among the failures).

### An audit that names a silent fallback has not removed it — the defect ships until someone reports the symptom

- **Date:** 2026-11-13
- **Mistake:** The REST→GraphQL audit explicitly listed `EnhancedCrudContainer.tsx:170` as a
  transport bypass ("falls back to `apiService.delete` whenever a screen omits the `deleteItem`
  prop"), counted it as class C, and moved on to the mappings. The next user message was "deleting a
  User still uses REST": `UserManagement.tsx` was one of six call sites omitting that prop, so every
  user delete went out as a raw `fetch` to `${APP_CONFIG.API_BASE_URL}/api/users/:id`
  (`/api/v1/api/users/…`) — a URL the BFF does not serve. The row never disappeared either, because
  that path invalidates no RTK cache tag.
- **Root Cause:** The audit was written as an inventory (where the bypasses are) rather than as a
  work list (which ones are reachable from a live screen and therefore currently broken). Documenting
  a bypass makes it *known*, which feels like progress, but a fallback that silently changes
  transport — or worse, changes it to an invalid URL — stays invisible in normal use: no error in
  the console beyond a failed request, no failing test, no type error. Only the user's network tab
  sees it.
- **Correct Behavior:** Each bypass that a live screen can reach is a defect with a current victim,
  not a future cleanup item: wire the call site to the real hook (`deleteItem={handleDeleteUser}` →
  `useDeleteUserMutation` → `User.DeleteUser`, mapping already existed), and keep the finding open in
  the document until the call sites are converted. A guard that survives is the one that makes the
  fallback loud or removes it, not the one that records it.
- **Prevention Rule:** When an audit finds a fallback that silently switches transport, protocol or
  data source, resolve it in the same pass or mark it **open with its live call sites enumerated** —
  never "noted". Concretely here: a container prop that changes transport when omitted
  (`deleteItem`, `onFetch`, `queryFn`) must be checked on every call site (`grep '<deleteItem\|deleteItem='`),
  and the fix belongs in the call site, not in the fallback. Before declaring such a screen fixed,
  answer both questions: which transport does this click use now, and does the list refresh
  afterwards without a page reload?
- **Example:**
  ```tsx
  // WRONG - the container's raw-fetch fallback silently runs (REST, wrong URL, no cache refresh)
  <EnhancedCrudContainer apiConfig={{ endpoints: { delete: "/api/users/:id" } }} onDelete={handleDelete} />

  // CORRECT - the delete reaches createHybridBaseQuery, i.e. User.DeleteUser in GraphQL mode,
  // and invalidates the "User" tag that useGetUsersQuery provides
  const [deleteUserMutation] = useDeleteUserMutation();
  const handleDeleteUser = useCallback((id: string) => deleteUserMutation(id).unwrap(), [deleteUserMutation]);
  <EnhancedCrudContainer deleteItem={handleDeleteUser} ... />
  ```

### An endpoint name is global to the api slice — a second `injectEndpoints` copy silently picks the winner

- **Date:** 2026-11-16
- **Mistake:** The Organization admin page (`core/components/admin/user-management/organization/`)
  did not refresh after deleting a Command or a Station: the row stayed on screen until a full
  browser reload (a Department delete was fine). The mutations carried
  `invalidatesTags: ["Organization"]` and the queries `providesTags: ["Organization"]`, so the
  tagging looked complete — and had been "fixed" once already for exactly this symptom.
- **Root Cause:** Endpoint names are **global to the api slice**, and three of them were defined
  twice on `baseApi`: `getCommands` / `getStations` in `cms/store/api/dispatch.ts`
  (`providesTags: ["Dispatch"]`) as well as in `core/store/api/organizationApi.ts`
  (`["Organization"]`), and `getDepartments` in `core/store/api/userApi.ts` (no tags at all) as well
  as in `organizationApi`. RTK Query keeps exactly ONE definition per name
  (`rtk-query.modern.mjs`: `if (inject.overrideExisting !== true && endpointName in
  context.endpointDefinitions) continue;`), and every api file in this repo passes
  `overrideExisting: import.meta.env.DEV`. So the live definition is "the last module evaluated" in
  dev and "the first" in a production build — the same duplicate resolves to a different definition
  per environment, and HMR can flip it mid-session. Read live from the running dev server with
  `baseApi.enhanceEndpoints({ endpoints: { getCommands: d => … } })`: `getDepartments` provided
  `["Organization"]` (organizationApi won), `getCommands`/`getStations` provided `["Dispatch"]`
  (dispatch.ts won). `deleteCommands` invalidated `"Organization"`, no mounted query provided it,
  so RTK Query refetched nothing.
- **Correct Behavior:** Keep exactly one definition per endpoint name. `/departments`, `/commands`
  and `/stations` are owned by `@/core/store/api/organizationApi`; the colliding copies were deleted
  from `dispatch.ts` and `userApi.ts` (neither had a consumer — every call site already imported
  `organizationApi`), with a comment at each site saying why nothing may be re-added there.
- **Prevention Rule:** Before adding a `builder.query`/`builder.mutation` to any `*Api.ts`, grep for
  the endpoint name across `src/**/store/api/**` — a name already registered on the same slice is not
  a second endpoint, it is a coin flip on which definition runs. The three things that must agree for
  an invalidation to work (mutation invalidates, query provides, tag in `tagTypes`) are necessary but
  NOT sufficient: the providing definition also has to be the one that won. When a list stubbornly
  refuses to refresh although the tags look right, read the **live** definition
  (`baseApi.enhanceEndpoints({ endpoints: { <name>: def => … } })` in the browser console) instead of
  re-reading the source you assume is running — and remember `injectEndpoints` never *removes* an
  endpoint, so an HMR edit that deletes one leaves the old definition registered until a full reload.
- **Example:**
  ```ts
  // WRONG - two definitions of one name; which one is live depends on evaluation order
  // cms/store/api/dispatch.ts
  getCommands: builder.query<ApiResponse<Commands[]>, PaginationParams>({
    query: params => ({ url: "/commands", params }),
    providesTags: ["Dispatch"],            // <- wins in this dev session
  }),
  // core/store/api/organizationApi.ts
  getCommands: builder.query<ApiResponse<Command[]>, OrganizationQueryParams>({
    query: params => `/commands?...`,
    providesTags: ["Organization"],        // <- what deleteCommands invalidates
  }),

  // CORRECT - one definition, in the module that owns the resource
  // core/store/api/organizationApi.ts  (dispatch.ts / userApi.ts define nothing that lives here)

  // And the check that reads the LIVE definition, not the source:
  const { baseApi } = await import("/src/core/store/api/baseApi.ts");
  baseApi.enhanceEndpoints({ endpoints: { getCommands: def => console.log(def.providesTags) } });
  ```

### `t(key) || "fallback"` is dead code — a missing translation renders the key, not empty

- **Date:** 2026-11-16
- **Mistake:** `ResetPasswordModal` guarded every label with an inline Thai literal, e.g.
  `t("userform.resetPasswordDescriptionForAdmin") || "กรอกอีเมล ชื่อผู้ใช้ และรหัสผ่านใหม่เพื่อรีเซ็ต"`.
  The `||` reads as protection against a missing catalog entry. It is not: `t` returns the dotted
  key itself when the lookup misses, and a non-empty string is truthy, so the right-hand side can
  never run. A key that is genuinely absent renders `userform.resetPassword` in the dialog —
  visible, but nothing like the intended sentence — while the fallback sits there looking like
  the safety net.
- **Root Cause:** `LanguageContext.t` → `getNestedValue(translations, path)` ends in
  `... as string || path`, i.e. "the value, or the path". `TranslationKey` is `string`
  (`src/core/types/i18n.ts`), so no compiler check ties a key to the catalogs either. Two
  independent reasons the fallback branch was never exercised, and neither is visible at a call
  site that "looks defensive".
- **Correct Behavior:** Write `t(key)` alone. The real verification is that the key exists in ALL
  THREE catalogs (`public/i18n/{en,th,cn}.json`) inside the same change — that is the check the
  `||` was pretending to be. Verify the edit by parsing each file with node, not PowerShell:
  `ConvertFrom-Json` collapses keys that differ only in case (these catalogs contain both
  `OVERDUE` and `Overdue`) and fails with "keys with different casing", which looks exactly like
  invalid JSON you just introduced.
- **Prevention Rule:** In this codebase a translation fallback branch never runs — `t` returns the
  key on a miss — so treat `t(k) || "…"` as a defect to remove, not as defensive coding. When
  adding a key, add it to `en`, `th` and `cn` in the same change and machine-check the catalogs
  with `JSON.parse` under node rather than with PowerShell's case-insensitive JSON reader.
- **Example:**
  ```tsx
  // WRONG - unreachable fallback; a missing key shows "userform.resetPassword" instead
  {t("userform.resetPassword") || "รีเซ็ตรหัสผ่าน"}

  // CORRECT - the key is the contract, verified against all three catalogs
  {t("userform.resetPassword")}

  // and the check that actually proves it (node, not ConvertFrom-Json):
  // node -e "for (const f of ['en','th','cn']) JSON.parse(require('fs').readFileSync(`public/i18n/${f}.json`,'utf8'))"
  ```

### A selector that matches nothing is not evidence that the UI element is missing

- **Date:** 2026-11-16
- **Mistake:** Reproducing the Custom Dashboard in a headless browser, a probe searched the
  toolbar for `getByRole("button", { name: /add widget|เพิ่ม widget/i })`, got `count: 0` after
  clicking Customize, and was one line short of reporting "the Add Widget button never renders —
  that is why you cannot add a widget". The button renders fine; its Thai label is
  **"เพิ่มวิดเจ็ต"**, which transliterates the English word instead of containing it, so the regex
  could never match. The defect list being built had an invented defect at the top of it.
- **Root Cause:** The selector was written from a guess about how the label would read, not read
  from the catalog that owns it. A zero count is ambiguous between "absent" and "not matched",
  and nothing in that run distinguished the two — so the probe's silence was read as the
  application's silence.
- **Correct Behavior:** Read the label from its source first (`public/i18n/th.json` →
  `dashboard.custom.add_widget` = "เพิ่มวิดเจ็ต"), and make every probe dump the text it actually
  saw (`body.innerText`) in the same run as the count. With the dump in hand the ambiguity is gone:
  the label had been on screen all along.
- **Prevention Rule:** Never report a missing UI element from a zero selector count. A negative
  result from an automated probe is a claim about the probe until the label's authoritative source
  — or a positive dump of what was on the page — is included in the same run. Same family as
  "A validator that disagrees with the code it validates manufactures defects": a checker's
  silence proves nothing about the system, only about the pattern.
- **Example:**
  ```js
  // WRONG - reports "button missing" when the label is merely spelled differently
  const n = await page.getByRole("button", { name: /add widget|เพิ่ม widget/i }).count();
  if (n === 0) report("Add Widget button never renders");

  // CORRECT - label taken from the catalog, plus the dump showing what was on screen
  // public/i18n/th.json: "add_widget": "เพิ่มวิดเจ็ต"
  const n = await page.getByRole("button", { name: "เพิ่มวิดเจ็ต" }).count();   // 1
  const seen = await page.locator("body").innerText();                        // "… เพิ่มวิดเจ็ต …"
  ```
- **Recurred 2026-12-18 (Message History), and it PASSED this time.** A unit test looked for the
  pagination buttons by `aria-label === "crud.common.paginate.next"` — the KEY — while the
  component sets the label to the TRANSLATED word ("Next"). The filter returned `[]`, and the
  assertion was `expect([].every(b => b.disabled)).toBe(true)`, which is **vacuously true**: a
  green test that had inspected nothing. A sibling test in the same file did `.find(...)`, got
  `undefined`, and threw "no next button" — that is what exposed the pair.
  **Prevention Rule (added):** an assertion over a FILTERED collection must first assert the
  collection is non-empty (`expect(matched.length).toBeGreaterThan(0)`), because `every`/`some`
  on `[]` are `true`/`false` without looking at anything, and `not` flips that into a pass as
  well. Prefer `.find(...)` + a thrown error when you mean "this element exists", and assert
  against the value the app really sets (a catalog value, not a key) — the original rule about
  "the label's authoritative source" applies to unit tests exactly as it does to browser probes.
### A request that carries the right value is not a request that succeeded

- **Date:** 2026-11-16
- **Mistake:** Changing the Jasper report login username to `<tenant>_<username>`, the evidence that
  "it works" was a captured POST body containing `j_username: "SKYICT_tester"`. That is what the
  client SENT. The report server had answered by redirecting the popup to
  `jasperserver/login.html` - the login was rejected. Reported at that point, the change would have
  read as verified while every report click dead-ended on Jasper's login page.
- **Root Cause:** The evidence was taken at the boundary that was edited (the request body) instead
  of at the other end (the response / the screen the server produced). A form POST, a `fetch` and a
  GraphQL mutation all leave the client looking healthy regardless of what the server decided, and
  a cross-origin POST is not even readable from the page that sent it - so the request is the only
  thing that is easy to observe, and it is exactly the thing that cannot prove the outcome.
- **Correct Behavior:** Probe both behaviours in the running app and compare: forcing the previous
  shared account (`bma`) sent the popup to the rendered report ("TIBCO Jaspersoft: 1.1 ..."), the
  new per-user name sent it to `login.html`. That differential located the outcome on the server and
  separated "our value is correct" from "the server accepted it". It also bounds the claim: the
  signed-in user in that session was the QA account `tester`, so the rejection proves *that*
  account is missing or mismatched - not that the naming convention is wrong.
- **Prevention Rule:** When verifying a change to an identity/credential value, a request payload,
  or anything a server is allowed to reject, capture the request AND the resulting state in the
  same run: the value sent plus the status, redirect or screen the server produced. Report a
  request-only capture as "the client now sends X", never as "X works". Where the old and the new
  behaviour can both be reproduced, run them as a differential - only the difference tells you which
  layer is responsible - and state the scope of what was verified (which account, which tenant).
- **Example:**
  ```js
  // WRONG - proves only that the form was built with the new name
  // captured: { j_username: "SKYICT_tester" }  -> "it works"

  // CORRECT - same run, both paths, and the server's answer for each
  // per-user  -> popup URL: .../jasperserver/login.html          (rejected)
  // shared    -> popup URL: .../flow.html?_flowId=viewReportFlow (report rendered)
  // conclusion: the format is right; the report server has no SKYICT_tester account yet
  ```

### An empty branch is not a missing capability — grep the verb before asserting absence

- **Date:** 2026-11-17
- **Mistake:** Planning the websocket token work, I read `baseQueryFactory.ts:40-42`
  (`if (result.error?.status === 401) { // Refresh token }`) and put a definite "no" into the plan's
  decision table: *"Is there a token-refresh endpoint? No — that branch is empty, so an expired token
  means a dead socket. Separate ticket; not blocking this change."* The user answered "there is a
  token-refresh endpoint". It does: `AuthContext.refreshToken` → `AuthProvider.refreshToken`
  (`AuthProvider.tsx:288-354`) → `AuthService.refreshToken` → `POST /auth/refresh` (GraphQL
  `AuthRefresh`, input `RefreshInput!`), plus a scheduled silent refresh on top of it. The wrong "no"
  had already re-scoped the reconnect design away from a refresh path.
- **Root Cause:** An empty branch is evidence about **that function**, not about the codebase. I had
  grepped only `Authorization|prepareHeaders` inside `store/api`, so the word `refresh` never entered
  a result set — and a search that was never run looks exactly like a search that found nothing. The
  claim then landed in a table where a "no" reads as final, so nobody had a reason to re-check it.
- **Correct Behavior:** Score "does X exist?" with a repo-wide grep on the capability's own vocabulary
  (`refresh`, `refreshToken`, `retry`, `reconnect`, `invalidate`, …) and read the state/context layer
  (context callbacks, provider `useCallback`s, scheduling hooks) before concluding. Then correct the
  document where the wrong claim was made, and re-derive whatever was scoped because of it — here the
  reconnect policy gained `refresh-and-retry` and a test that a second `4401` must stop, not loop.
- **Prevention Rule:** Never write "there is no X", "X does not exist", "not supported", or "separate
  ticket" into a plan, review, report or PR until a repo-wide grep for X's vocabulary has actually run
  in the session; one call site proves only that one call site does not do it. Absence claims are the
  most dangerous kind in a document because a wrong "no" silently deletes work from scope and nothing
  fails — no compiler, no test, no runtime. When one is disproved, say plainly that the earlier claim
  was wrong and re-scope, rather than quietly editing it away.
- **Example:**
  ```text
  WRONG (shipped in the plan as a settled question)
    Q6 | Is there a token-refresh endpoint?
       | No - baseQueryFactory.ts:40-42's 401 branch is empty. Separate ticket; not blocking.

  CORRECT (grep the vocabulary, then read the writers)
    $ rg -n "refreshToken" src
      src/core/context/AuthContext.tsx:10       refreshToken: () => Promise<void>;
      src/core/providers/AuthProvider.tsx:288   const refreshToken = useCallback(async () => {
      src/core/utils/authService.ts:333         static async refreshToken(refreshToken: string)
      src/core/store/api/authApi.ts:64          refreshToken: builder.mutation(… url: "/auth/refresh")
    -> the capability exists, so a 4401 close becomes "refresh once, then reconnect"
       instead of a dead end.
  ```

- **Recurred 2026-11-18 — the search was scoped, not missing.** Auditing which Organization
  Settings values are consumed at runtime, I wrote into the plan: *"`staff.tracking` ยังไม่มีกลไก —
  ต้องออกแบบ transport ใหม่"*, based on `grep -include "*.tsx" "setInterval\("` returning nothing
  relevant. It missed `useStaffPositions.ts` — a **`.ts`** file — which has implemented the whole
  thing for months: MOB websocket events (`mobEvents.ts`, `UNIT_SELECT`/`STATUS`/`TRACKING`), a
  safety-net poll (`ROSTER_SAFETY_REFETCH_MS`), a patch flush, a reconcile debounce and a refresh
  cooldown. The user corrected it with "backend มีแล้ว ลองตรวจสอบดู".
  Same failure, new mechanism: the vocabulary was right, the **scope filter** silently excluded the
  file that answers the question. An `include`/path/extension restriction turns a repo-wide search
  into a search of the files you already suspected.
  **Prevention Rule (added):** an absence claim requires a grep whose scope is the whole repo — no
  `--include`, no path prefix, no extension filter, or at minimum a second unfiltered run. State in
  the claim *what* was searched ("no `setInterval` under `src/cms/**/*.tsx`"), and if the answer
  matters for a plan, search the capability's domain nouns (`tracking`, `position`, `staff`) instead
  of one implementation detail (`setInterval`) — a poll can be a `setTimeout` chain, an RTK
  `pollingInterval`, a websocket heartbeat or a query refetch.

### A comment is source code the compiler reads — `*/` ends it wherever it appears

- **Date:** 2026-11-17
- **Mistake:** Documenting the new PII redaction character, the example value
  `**` + `/` + `**` + `/` + `1990` was written literally into three comments: once in the block
  comment above `applyMask`, and twice inside JSX comment expressions
  (`{/* ... */}` in `CasePanel.tsx` and `CustomerCreate.tsx`). Both JSX ones broke `tsc -b`
  (`TS1109: Expression expected`, `TS1161: Unterminated regular expression literal`) and
  ESLint's parser stopped on the same lines.
- **Root Cause:** A block comment and a JSX comment expression are both terminated by the
  two-character sequence `*` `/`, and a date written the obvious way contains it. The comment
  "looks fine" in the editor because the editor highlights it as a comment; the failure only
  appears where the tokenizer decides the comment ended, which is one character earlier than
  the author meant.
- **Correct Behavior:** Split the sequence with the backticks that already surround the
  example — `` `**`/`**`/1990 `` — which reads the same to a human and has no `*` `/` adjacency.
  The same applies to any literal in prose: a glob (`src/**/*.ts`), a regex fragment, a
  Markdown bold marker followed by a slash.
- **Prevention Rule:** Before writing `*/` into a comment of any kind, ask whether it is the
  comment terminator rather than part of the example; if it is, break the adjacency. This
  repository has **no CI and no git hooks** (`CLAUDE.md`), so a broken comment can be committed
  and only surface on someone else's `pnpm build` — run `tsc -b` (or `pnpm build`) after editing
  comments in `.tsx` files, not just after editing code.
- **Example:**
  ```tsx
  // WRONG - the `*/` ends the JSX comment, and the rest is parsed as an expression
  {/* The mask is a `**/**/1990` string */}

  // CORRECT - same meaning, no terminator inside the comment
  {/* The redaction is a `**`/`**`/1990 string */}
  ```

### The contract names an endpoint; the screen calls a different one

- **Date:** 2026-11-18
- **Mistake:** Front-end PII masking was switched off on the strength of the backend's
  published contract ("the BFF masks customer records"). A smoke test with a token carrying
  **zero `pii.*` permissions** then showed the customer list rendering `ana@gmail.com |
  085-002-0000` in the clear. The contract's row 1 names `CustomerQuery.GetListCustomer`, and
  that resolver *does* mask (`av****@example.com`, `******8901`, `************`-style
  `citizenId`) — but the customer screen fires `CustomerProduct.GetListCustomerProduct`, which
  is not in the contract at all and returns the same columns unmasked. Only the photo stayed
  hidden, because that one gate is fail-closed in the client (`canViewField("photo")`).
- **Root Cause:** A masking matrix is **per resolver**; a UI is **per screen**; nothing enforces
  that the two line up. The contract was read as "what the backend masks" and the client layer
  was disabled against it, without capturing which operation each screen actually calls. A
  resolver that ignores the permission fails in exactly the same way as one that honours it —
  HTTP 200, `status: "0"`, plausible-looking data.
- **Correct Behavior:** For every PII-bearing screen, capture the operation it really fires and
  test it with a permission-less token before trusting any other layer. Treat every endpoint
  outside the published matrix as unmasked until proven otherwise, and keep the client-side
  redaction fail-closed (`redact*`, flag-independent) on read surfaces rather than only on
  locked inputs.
- **Prevention Rule:** Never conclude "the backend masks this" from a contract document — prove
  it per screen, with the operation name taken from the network log and a token that lacks the
  permission. When a client-side safety layer is disabled because "another layer covers it",
  the coverage must be verified on the live screens, not on the endpoint names. Corollary: the
  one gate that kept working (photo) was the one written fail-closed in the client — prefer that
  shape for anything that cannot be masked by a string (`<img src>`, downloads, exports).
- **Example:**
  ```text
  Contract row 1:  GET /api/v1/customer -> CustomerQuery.GetListCustomer   -> masked  OK
  Screen's call:   CustomerProduct.GetListCustomerProduct                    -> NOT masked
                   email "ana@gmail.com", mobileNo "085-002-0000", photo URL intact
  Same token, same user, two resolvers, opposite answers.
  ```

### An entitlement bound to the component that renders a capability leaves every sibling surface open

- **Date:** 2026-11-18
- **Mistake:** `entitlement.gis` was enforced in exactly one place - `AddressMap`, the map
  SDK switch - and was treated as "GIS is gated". It was not. The assignment picker kept
  rendering its ETA/TTL column for a tenant whose GIS add-on had been removed from the
  fixture, and pressing Calculate called `routeService` against the paid routing provider.
  Two more surfaces were open the same way: the dispatch dashboard heatmap and the
  case-summary-by-area choropleth (which also pulled district polygons from object
  storage). The user found the picker one by looking at a screen; the other two came out
  of auditing for the same shape.
- **Root Cause:** The gate was placed at the component that DRAWS the capability. GIS is
  not "a map" - it is an SDK, a routing service and a boundary-geometry fetch - and several
  of its capabilities render without any map at all. Because the map component was gated,
  every review of a map screen said "gated", and nothing in the codebase could answer
  "which surfaces answer to `entitlement.gis`?". A second contributing fault: the org
  settings that were supposed to narrow this exact column
  (`staff.etaTtl.applyToAssignmentPicker`, plus `assignment.showWorkload` /
  `showAssignedCases` / `enableRecommendRanking`) were declared in the type, rendered in
  the admin form, and read by nobody - so the control an admin would reach for had no
  effect either.
- **Correct Behavior:** Enumerate the consumers of the capability's SERVICES, not the
  components that display its output: `routeService`, `boundarySource`, every `@arcgis` /
  `maplibre-gl` importer. Gate at each provider switch (`AddressMap`,
  `CaseAreaChoroplethMap`, `DispatchHeatmap`), gate the hook that would spend the call
  (`useOfficerRouteSolves({ enabled })`), gate the route whose whole point is the
  capability (`/dashboard/case-summary-by-area`), and make the column list declare its own
  capability (`officerColumns.ts`) so a new column cannot skip the question. Then write
  down where each feature is enforced (`FEATURE_SURFACES`) and let a test compare it
  against the catalogue.
- **Prevention Rule:** Never conclude "feature X is gated" from one gate. List every
  consumer of the service, SDK or endpoint that X unlocks - including consumers that render
  no UI from it - and gate each one, or record explicitly why it needs none. Two checks
  make that verifiable: a registry that maps each catalogue feature to the files that
  enforce it (with every path asserted to exist), and a test that fails when a catalogue
  key has no entry. And when a capability decision is made, use the fail-CLOSED read
  (`hasFeature`); `isLocked` answers `false` while entitlements load and briefly grants
  the thing you are trying to withhold.
- **Example:**
  ```text
  WRONG (the shape that shipped)            RIGHT (one line per consumer)
  AddressMap          -> EntitlementGate    AddressMap               -> EntitlementGate
  assign picker       -> (nothing)          officerColumns.ts        -> hasGis && org switch
  dispatch heatmap    -> (nothing)          useOfficerRouteSolves    -> enabled:false
  case-area map       -> (nothing)          CaseAreaChoroplethMap    -> EntitlementGate
                                            DispatchHeatmap          -> EntitlementGate
                                            /dashboard/case-summary-by-area -> requiredFeature
  ```

### HEAD is not "before" when the working tree is the release

- **Date:** 2026-11-18
- **Mistake:** A plan step required "compare the bundle chunk sizes before and after this
  change", and the obvious way to get a baseline was `git stash -u` -> `pnpm build` ->
  `git stash pop`. Running `git status` first showed why that was wrong: the branch carries
  a large uncommitted feature (a whole settings subsystem plus dozens of untracked source
  and doc files) on top of `HEAD`, which is a docs-only commit. The "before" build would
  have been a tree several features older than the one the change was made in - different
  entry graph, missing modules, and for the files this task touched, versions that predate
  the surrounding work entirely. It would also have moved every unrelated uncommitted file
  out of the tree for the duration of a two-minute build.
- **Root Cause:** "The previous state" was assumed to be `HEAD`. In a repo with no CI and no
  habit of committing before each task, `HEAD` can be arbitrarily far behind the tree that
  actually builds - so `HEAD` is a different codebase, not a previous revision of this one.
  Nothing in the git output volunteers that: `git stash` is happy to stash a feature.
- **Correct Behavior:** Check `git status --porcelain` and `git log -1` **before** planning
  any before/after measurement. When `HEAD` is behind, say so and verify the property the
  measurement exists for directly instead of inventing a baseline: here, "the three map SDKs
  are still separate lazy chunks" was provable from the single after-build (each provider
  had its own emitted chunk; `dist/index.html` preloaded only `index` + `vendor`), so the
  honest report was "separation verified, exact before/after sizes unavailable and why".
- **Prevention Rule:** A comparison needs a baseline you can name. Before promising
  "before vs after" for sizes, timings, counts or behaviour, confirm what the baseline state
  actually is - `HEAD`, a tag, a worktree, a saved artifact. If the baseline cannot be
  produced without disturbing unrelated work, do not produce one: pick the property the
  comparison exists to protect, verify that property on the after-state alone, and state the
  missing number as missing. Same family as "A guard that skips work without reporting is
  indistinguishable from success" - an unmeasurable diff quietly reported as measured is
  worse than no diff, because it looks like evidence.
- **Example:**
  ```text
  WRONG  plan: "stash, build, compare sizes" -> builds a codebase from weeks ago,
                                                buries every other uncommitted file
  RIGHT  git status --porcelain; git log -1  -> HEAD is a docs commit, tree is a release
         verify the property instead:           three provider chunks emitted separately,
         (SDKs stay in their own lazy chunk)    index.html preloads index+vendor only
         report: "separation verified; sizes not diffed - no valid baseline exists"
  ```

### A "presentational" component that gains a query gains a Provider requirement

- **Date:** 2026-11-19
- **Mistake:** Wiring the org's Place count into the Map Settings screen,
  `LayerMapSettings` (documented as "purely presentational - it renders `value` and
  reports edits") was given a `useGetPlacesQuery` call. `npx tsc -b` passed, `eslint`
  passed, and **five tests in `OrganizationSettingsManagement.test.tsx` failed at once**
  with `could not find react-redux context value; please ensure the component is
  wrapped in a <Provider>`. That test renders the settings page without a Redux store
  because, until that moment, nothing in the subtree touched one.
- **Root Cause:** A data-fetching hook is not a local implementation detail: it adds a
  RUNTIME REQUIREMENT to every renderer of the component - a store, a provider, a
  network mock - and the type system cannot express it. Components described as
  "presentational" are exactly the ones tests render bare, so the requirement lands on
  the tests least prepared for it. The compiler stays silent because the hook is legal
  where it is called.
- **Correct Behavior:** Either keep the section presentational (fetch in the page shell
  and pass the value down), or accept the new requirement and update every test that
  renders the subtree - here a two-line `vi.mock` of the api module, which also keeps
  the test hermetic instead of firing a real request from a unit test.
- **Prevention Rule:** Before adding a hook that reads shared state (RTK Query, Redux,
  a context) to a component, ask **who renders this and what do they provide?** Then
  grep the test files that render that subtree (`grep -rl "<ComponentName" src`) and
  decide per file: provide the store, or mock the new dependency. Treat "the file's own
  comment says presentational" as a design signal, not a licence - if the new value is
  genuinely a view concern of that section, say so in the comment and update the tests
  in the same change. Same family as "Never call a context-consumer hook inside the
  component that provides that context": hooks carry environmental requirements that
  compile fine and fail at render.
- **Example:**
  ```tsx
  // WRONG - green tsc, five red tests, "purely presentational" no longer true
  export function LayerMapSettings({ value, onChange }) {
    const { data } = useGetPlacesQuery({ start: 0, length: PLACE_FETCH_LIMIT });
    // ...
  }

  // RIGHT - same fetch, and the test that renders the section says what it provides
  vi.mock("@/cms/store/api/placesApi", () => ({
    useGetPlacesQuery: () => ({ data: { data: [] }, isLoading: false, isError: false }),
  }));
  ```

- **Recurred 2026-11-19 - the trigger was a NEWLY RENDERED SUBTREE, not a new query.**
  Adding Assignment-Rules validation made a blocked Save focus the `assignment-rules` tab,
  which meant `SmartRoutingSettings` - and its existing `useGetCaseTypesSubTypesQuery` -
  rendered in `OrganizationSettingsManagement.test.tsx` for the first time. That file had
  only ever rendered the `map` tab, so the suite had never needed a store for the
  assignment half; five tests went red with `could not find react-redux context value` the
  moment a test navigated there.
  **Prevention Rule (added):** a test that renders one TAB of a tabbed page proves nothing
  about the other tabs. When a change can make a different tab/section/render branch
  active - a validation redirect, an error focus, a default tab change, a deep link - treat
  that subtree as newly tested and mock or provide everything it reads. When writing the
  test, assert the branch actually switched (the section's own copy is in the DOM), not
  only that the action was refused.

### A DevTools `import()` can be a second copy of a module the app loaded with `?t=`

- **Date:** 2026-11-19
- **Mistake:** Verifying "the runtime map configuration settles at login" by evaluating
  `await import("/src/cms/components/case/createCase/map/mapRuntimeConfig.ts")` in the browser console.
  It answered `{ settled: false, orgId: null }` while the app was fully logged in and had clearly settled
  (its settings form was populated from the server). Read at face value, that says "the bootstrap never
  runs" - and I was one step from reporting a bug in code that was working.
- **Root Cause:** Vite serves app modules with an HMR cache-buster (`…/mapRuntimeConfig.ts?t=1795072691577`)
  while a console `import()` of the bare path resolves `…/mapRuntimeConfig.ts`. Different URL = different
  module record = a **second instance** with fresh module state. The app had written to its instance;
  the probe read a new, empty one. Nothing distinguishes them at the call site.
- **Correct Behavior:** Verify through behaviour that cannot be duplicated - which chunk the network fetches
  (`ArcgisAddressMap` vs `LongdoAddressMap`), the attribution text rendered on the map, or a `window`
  sentinel checked before/after an SPA navigation to prove no full reload happened. When internal state is
  genuinely needed, go through a path that does real work rather than module memory: the RTK store is fine
  (`store.dispatch(...initiate(...))` hits the server), and so is anything keyed off storage.
- **Prevention Rule:** A `?t=` suffix in a dev URL is a second module instance, so **never treat a console
  `import()` as "the app's state"**. Before believing a negative reading from a probe, prove the probe is
  looking at the same instance: an unsettled/empty value in a session that visibly works is evidence about
  the probe, not the app. Prefer assertions the user could also see (network, rendered text, a sentinel) -
  same family as "A selector that matches nothing is not evidence that the UI element is missing".
- **Example:**
  ```js
  // WRONG - app loaded it as mapRuntimeConfig.ts?t=1795…; this is a NEW module
  const cfg = (await import("/src/cms/components/case/createCase/map/mapRuntimeConfig.ts")).getMapRuntimeConfig();
  // { settled: false, orgId: null }   <- about the probe, not the app

  // RIGHT - observable behaviour, immune to module duplication
  window.__smokeSentinel = Date.now();
  history.pushState({}, "", "/cms/case/creation"); dispatchEvent(new PopStateEvent("popstate"));
  // sentinel still there  => no reload;  map credit "Esri"  => the new provider applied
  ```

### A mock/sample payload that no test reads is a contract nobody checks

- **Date:** 2026-11-19
- **Mistake:** `src/core/mocks/organizationSettings.sh` was the *source* of the org-settings
  contract (the backend's own sample request), yet nothing in the repo read it: the smoke
  script carried its own copy of the document and the client had no test built on it. By the
  time anyone looked, the file had drifted in three ways at once - it named a non-existent
  GraphQL field (`ListConfigProperty`; the schema has `GetConfigPropertyLists`), it contained
  no response examples at all even though the client branches on `status`/`desc`, and its
  payload had already been superseded twice in two days. Every one of those is invisible
  until someone pastes the file into a terminal.
- **Root Cause:** A document is not compiled, not imported and not exercised, so it can be
  wrong in ways no tool fails on. Worse, it *looks* authoritative ("this is what the backend
  sends"), which is exactly why people copy it instead of interrogating the schema. Two
  prompts for the same fact existed (the doc and the smoke script), so neither was the source
  of truth.
- **Correct Behavior:** Promote the payload to ONE canonical file the code actually reads
  (`src/core/mocks/orgConfigProperties.payload.json`), and add a test that runs it through the
  real adapters in both directions: decode must lose nothing and invent nothing, and
  `encode()` must produce the same document back (that is what a Save sends). Verify every
  operation name and input type by introspection instead of copying them from the document,
  and record corrections in the document rather than quietly editing them.
- **Prevention Rule:** If a file is a sample of a remote contract, a test must read that exact
  file; otherwise treat it as unverified prose. The check that earns the name is
  **round-trip through the production adapter** - forward-only checks (does it parse?) pass on
  payloads the writer would corrupt. And any operation/field name in such a file gets
  introspected once, because a doc is a claim about the schema, not evidence of it.
- **Example:**
  ```ts
  // The guard that makes the fixture trustworthy (both directions, real adapters)
  const payload = JSON.parse(readFileSync("src/core/mocks/orgConfigProperties.payload.json", "utf8"));
  const decoded = decodeOrgConfigProperties(payload, "org-fixture");
  expect(normalize(decoded.mapSettings)).toEqual(normalize(payload.mapSettings));
  expect(normalize(encodeOrgConfigProperties(payload, decoded))).toEqual(normalize(payload));
  ```
  ```text
  WRONG  document says ListConfigProperty            -> "Cannot query field" at run time
  RIGHT  introspected Query.ConfigPropertyQuery      -> GetConfigPropertyLists(ListInput)
  ```

### A file the user maintains is not yours to rewrite

- **Date:** 2026-11-19
- **Mistake:** Asked to "survey" `src/core/mocks/organizationSettings.sh` and make it usable, I replaced
  the whole file with a runnable bash script. The user had to restore it ("ถูกเขียนทับ ... ห้ามเขียนทับนะ").
  The rebuilt file dropped the file's original shape and the owner's own edits, and the survey they asked
  for could have been delivered without writing anything to it.
- **Root Cause:** I treated a document as my artifact because I was improving it, and "make it usable"
  read like an instruction to author it. A whole-file `write` has no diff to review and no memory of what
  was there: it silently changes the file's PURPOSE (a contract notebook became a CLI script) and destroys
  anything the owner added since I read it. Nothing in the tooling warns - the file still opens fine.
- **Correct Behavior:** Read it, report, and propose the addition. If it must change, add to it (append a
  section) or hand over the exact block for the owner to paste. Their file, their edit.
- **Prevention Rule:** Before writing a whole file, establish who owns it. If the user's verb was
  **survey / inspect / evaluate** (สำรวจ / ตรวจ / ดู), the deliverable is a report - not an edit. If the
  file is one the user wrote or restored, `write` is forbidden: use targeted `edit`s or append-only
  additions, and ask when a restructure is genuinely needed. Corollary: never rebuild a spec/mock file into
  a different KIND of artifact (script, module) without explicit approval.
- **Example:**
  ```text
  WRONG  write("organizationSettings.sh", <new runnable script>)      -> owner must restore it
  RIGHT  read + report ("payload structure unchanged; only a Get example was added")
         + propose "may I APPEND a response-samples section?"        -> owner decides
  ```

### A styled input with its `checked`/`value` binding commented out is uncontrolled

- **Date:** 2026-11-19
- **Mistake:** Smoke-testing the routing criteria after a reload, the `unitProperty`
  checkbox reported `input.checked === false` while the stored document said `true`. My
  first reading was "the saved value did not persist" - a bug report about the settings
  page that would have been wrong. Measuring the visible tick instead showed it WAS drawn,
  and the real defect was different: clicking that checkbox once changed nothing, and it
  took two clicks to turn it off.
- **Root Cause:** `src/core/components/form/input/Checkbox.tsx` renders
  `<input type="checkbox" ... />` with the line `// checked={checked}` commented out. The
  DOM input is therefore uncontrolled - it starts `false` no matter what the prop says -
  while the tick is a separate `<svg>` drawn from the prop. So the first click on a
  persisted `true` reports `e.target.checked === true`, React state stays `true`, and the
  click is a silent no-op. A second copy of the same component (`src/cms/.../Checkbox.tsx`)
  has the line uncommented, which is why the bug is invisible unless you look at the right
  file.
- **Correct Behavior:** A styled checkbox must be driven by its prop
  (`checked={checked}`), with the visual driven by the same value. When reviewing a
  "value did not persist" symptom, first confirm the input is controlled: read the
  component, not the DOM.
- **Prevention Rule:** Before treating `.checked` / `.value` on a styled input as the
  component's state, read the component and check the binding is not commented out,
  shadowed, or replaced by an internal `useState`. Verify with the thing the user sees (a
  tick, a token) as well as the DOM property, and compare against any sibling copy of the
  component - a divergent duplicate is both a clue and the fix reference. Same family as
  "A selector that matches nothing is not evidence that the UI element is missing": a
  measurement that reads the wrong signal produces a confident, wrong bug report.
- **Example:**
  ```tsx
  // WRONG - uncontrolled input; the tick and the DOM disagree after any external reset
  <input type="checkbox" onChange={(e) => onChange(e.target.checked)} />
  {checked && <TickSvg />}

  // RIGHT - one source of truth
  <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
  ```
- **Swept 2026-11-19 (same class, whole boolean-control surface):** after fixing the
  Checkbox, every Switch/Radio/checkbox-style control was audited. One more instance:
  `src/cms/components/crm/View.tsx` rendered filter radios with
  `// checked={String(query[filter.key]) === String(option.value)}` commented out, so a
  filter restored from the URL / a preset / "clear filters" never showed in the circle -
  and the sibling `checkbox` case three lines below was bound correctly, which is the clue
  that identified the intent. Fixed (1 line). Everything else came back clean:
  Switch (`core/components/form/switch/Switch.tsx`) is div-based and explicitly
  controlled-or-uncontrolled (`checked !== undefined`), and all 21 call sites pass either
  `checked`+`onChange` or `defaultChecked`+`key`; all four Radio copies
  (`core`/`cms` × `Radio`/`RadioSm`) bind `checked`; the raw radios in `Calendar.tsx` and
  `dynamic-form/renderFormField.tsx` bind `checked`; the two hand-rolled checkboxes
  (`AssignOfficerModel`, `singleAssignOfficer`) bind `checked` too.
  **Watch items (not defects, uncontrolled on purpose today):** `crm/Form.tsx` passes a
  live value as `defaultChecked` with no `key`, and `formsManagents/ButtonAction.tsx` drives
  a switch by `defaultChecked` + `onChick` while its `color` follows separate state - both
  drift if the source value changes without a remount.
- **Fixed 2026-11-19:** `src/core/components/form/input/Checkbox.tsx` now binds
  `checked={checked}` (it had been commented out; the `src/cms/…` duplicate was already
  correct). Guarded by `Checkbox.test.tsx`, which was proved to fail on the old version
  (3 of 5 cases: DOM does not mirror the prop, a stored `true` needs two clicks, a re-seed
  from props is ignored) and pass on the fixed one. All 12 live call sites were audited
  first - every one feeds `checked` from state its `onChange` updates, so none relied on the
  uncontrolled behaviour.

### A type written from a proposed contract is not a contract
- **Date:** 2026-11-20
- **Mistake:** The assignment picker's "Assigned Cases" column showed a count whose list could
  never open — for every officer. `GET /dispatch/{caseId}/units` returns
  `workloadCases: ["D261117-00001", "D261117-00001"]` (bare caseId **strings**), but the FE
  declared `workloadCases?: UnitWorkloadCase[]` (objects with a `caseId` field) and the adapter
  validated each entry with `typeof value === "object"`. Every string was filtered out, `cases`
  arrived empty while `workloadCount: 2` still passed its number check, so the cell rendered a
  number over a list that was always empty — and its expand button was `disabled` precisely
  because the list was empty. Nothing logged, nothing errored.
- **Root Cause:** `src/cms/types/unitWorkload.ts` was written against a *proposed* bulk endpoint
  (`POST /units/workload`) documented in its own header comment; the backend eventually shipped
  workload embedded in the per-case roster with a different element type. The type and its
  validator were never compared with a live response, so the strict shape check silently became
  a data shredder. The unit tests did not catch it because they were written from the same
  assumption — they fed `[{ caseId: "c1" }]` and passed against a wire shape that never existed.
- **Correct Behavior:** `sanitizeCases` (unitWorkloadAdapter.ts) normalises BOTH forms
  (string → `{ caseId }`, object → kept as-is), trims, drops blanks, and de-duplicates by
  caseId (the live payload repeated the same caseId, which also produced duplicate React keys).
  The count is derived from the distinct list so the number and the expanded rows can never
  disagree, with `workloadCount` as the fallback for a response that reports a count without
  ids. Guarded by adapter tests seeded with the captured payload.
- **Prevention Rule:** When a wire shape has not been verified against a live response, the
  adapter must be **tolerant** (accept every observed form) and must **normalise**, never
  `filter`-reject. A validator that silently discards is indistinguishable from success — the
  same family as "a guard that skips work without reporting". Seed adapter tests with a payload
  copied from the real system, and when a field's shape is uncertain, keep the value reachable
  rather than dropping it. Also derive any displayed count from the data actually rendered.
- **Example:**
  ```ts
  // WRONG - the live element is a string; everything is dropped, silently
  const sanitizeCases = (value: unknown): UnitWorkloadCase[] =>
    Array.isArray(value)
      ? value.filter((v) => typeof (v as UnitWorkloadCase)?.caseId === "string")
      : [];

  // RIGHT - normalise every observed form, trim, de-duplicate, keep order
  function normalizeCase(value: unknown): UnitWorkloadCase | null {
    if (typeof value === "string") {
      const caseId = value.trim();
      return caseId.length > 0 ? { caseId } : null;
    }
    if (typeof value === "object" && value !== null) {
      const candidate = value as Record<string, unknown>;
      if (typeof candidate.caseId === "string" && candidate.caseId.trim().length > 0) {
        return value as UnitWorkloadCase;
      }
    }
    return null;
  }
  ```

### One transition, two entry points, two payloads — one of them silently loses data
- **Date:** 2026-11-23
- **Mistake:** Closing a case wiped its unit assignment. The case-level "Close Case" button
  dispatched `POST /dispatch/event` as `{ caseId, status: "S007", resId, resDetail }` — **no
  `unitId`** — while the per-unit button for the SAME S007 transition sent
  `{ caseId, status, unitId, unitUser, nodeId }`. The server reads a unit-less S007 as "close
  the case and drop its units", so `unitLists` came back empty and every unitId readout went
  blank. Nothing errored: the close "succeeded" and only the assignment silently vanished.
- **Root Cause:** Two hand-written payloads for one SOP transition. `dispatchInterface` declares
  `unitId` / `unitUser` / `nodeId` as optional, so omitting them compiled; and
  `buildGraphQLQuery`'s `cleanedInput` (like `JSON.stringify`) drops `undefined`/`null`/`""`, so
  the missing field is invisible in the outgoing request too. The only remaining signal was a
  server rule nobody had written down on the FE side: **S007 without `unitId` clears
  `unitLists`**.
- **Correct Behavior:** `buildCloseCaseDispatches` (components/case/closeCaseDispatch.ts) is the
  single pure builder: one event per assigned unit, each carrying that unit's own `nodeId` +
  action pair, typed by `CloseCaseDispatch` where those fields are REQUIRED. Units not at the
  close stage are skipped AND reported; a case with no units keeps the legacy case-level
  request. Sequential dispatch, one refetch, one `dispatchUpdateLocate`.
- **Prevention Rule:** When one user action is reachable from more than one place, build its
  payload in exactly ONE pure function, and give that payload a type where every
  server-mandated field is required — an optional field on a wire type is a silent-failure
  hole. Before changing how a transition is dispatched, compare its payload with every other
  entry point for the same transition: a difference in the field set is either a documented
  contract or a bug, never an accident. And when the backend "clears" data on a transition,
  ask which request field was missing.
- **Example:**
  ```ts
  // WRONG - a second entry point builds its own payload; unitId is optional, so it compiles
  const dispatchjson = { caseId, status: nextStage.action, resId, resDetail } as dispatchInterface;

  // RIGHT - one builder, unit-scoped fields required by the type
  const { dispatches, skipped } = buildCloseCaseDispatches({
    caseId, resId, resDetail, closeAction, units, sopByUnitId
  });
  ```

### One person, three labels — a field the source does not carry cannot be shown
- **Date:** 2026-11-23
- **Mistake:** QA reported that the assignment table "shows an ID" while the case detail showed a
  name. Both were true, and worse: the same officer appeared as `สมชาย ใจดี` (case detail, from
  the SOP record's `firstName`/`lastName`), `First Responder-0986` (table, from `Unit.unitName`)
  and `UNIT-0986` (detail popups, from `unitId`) — three labels, two of them inside one modal.
- **Root Cause:** Two data sources with different fields. `CaseSop.unitLists` (`CaseSopUnit`)
  carries `firstName`/`lastName`; the roster behind the table (`Unit` from
  `GET /dispatch/{caseId}/units`) carries **no person name at all**, only `unitName`/`unitId`/
  `username`. Every surface rendered whatever its own response happened to contain, so the
  label changed with the screen. A secondary effect: the table's search could not match a name
  (it only had username/deptId/unitId), and avatars drew initials from the unit code.
- **Correct Behavior:** `resolveOfficerLabel` (`src/cms/utils/officerIdentity.ts`) is the single
  formatter — person name → unit name → username, then `(unitId)` — and every surface renders
  its output. The table resolves usernames through the existing bulk user lookup
  (`useGetUsersQuery` + `buildUserInfoIndex`, gated on the modal being open) because its own
  response cannot supply a name.
- **Prevention Rule:** When the same entity is rendered on more than one screen, one pure
  formatter decides its label and every screen calls it — a label assembled inline is a label
  that will drift. Before promising to show a field, read the response the screen actually
  fetches: "the data is somewhere" is not "the data is here". And when a fallback exists, make
  it explicit and tested (name → unit name → username), never a bare blank cell.



### A copy of a server list, written under a truthiness guard, can never be cleared
- **Date:** 2026-11-23
- **Mistake:** Cancelling an officer's case assignment left their chip in the case detail's
  "Assigned Officers" row until the whole page was reloaded. The case status itself updated, so
  the write had gone through - only the officer's name stayed on screen.
- **Root Cause:** `CaseDetailView` kept TWO copies of the server's `unitLists` in state. The first
  was seeded by an effect whose entire body was
  `if (sopData.data.unitLists) { setDispatchUnit(sopData.data.unitLists) }`. A truthiness check
  cannot distinguish "nobody is assigned" from "not loaded yet": when the BFF answered a cancelled
  case by omitting the field (or sending `null`), the copy was simply not overwritten, and the
  officer lived on in it. The only path that could clear it was `length === 0`, which needs an
  actual empty ARRAY to arrive first - so the state could go from "two officers" to "one" but never
  from "one" to "none". A page reload rebuilt the component with the copy starting `null`, which is
  exactly why a refresh looked like it fixed it.
- **Correct Behavior:** The list is DERIVED, never stored: `readAssignedUnits(sopData?.data?.unitLists)`
  (`src/cms/components/case/assignedUnits.ts`) normalises `undefined`/`null`/non-array to `[]` and
  filters rows without a `unitId`. Only the genuinely second-source data (each unit's own SOP, which
  `unitLists` does not carry) stays in state, keyed by unitId; `joinAssignedUnits` joins it with the
  live list on render, so a unit that has left the list cannot be drawn no matter what is still
  cached, and the effect that fetches it drops keys for units that left and ignores a response that
  arrives after its list changed.
- **Prevention Rule:** Never mirror a server-provided collection into component state to "hold" it.
  Derive it on render from the query result, and keep in state only data that comes from a DIFFERENT
  source, keyed so the authoritative list decides membership. If a copy is unavoidable, it must be
  written unconditionally (`setX(readX(payload))`, with the reader owning the empty case) - never
  under `if (payload.field)`, because every collection has a legitimate empty value that a
  truthiness guard reads as "no news". The symptom to recognise: a list that updates when items are
  removed but not when the last one is, and a page reload that "fixes" it because the copy starts
  empty on mount.
- **Example:**
  ```tsx
  // WRONG - the absent/empty case is not "news", so the copy keeps the cancelled officer
  useEffect(() => {
    if (sopData?.data?.unitLists) setDispatchUnit(sopData.data.unitLists);
  }, [sopData?.data]);
  const rows = unitWorkOrder;                 // a copy of a copy

  // CORRECT - the live list decides membership; only the second source is state
  const assignedUnits = useMemo(() => readAssignedUnits(sopData?.data?.unitLists), [sopData?.data?.unitLists]);
  const rows = useMemo(() => joinAssignedUnits(assignedUnits, unitSopById), [assignedUnits, unitSopById]);
  ```

### A refresh that depends on the client's verdict on the response is a refresh that can be skipped
- **Date:** 2026-11-23
- **Mistake:** Same bug, second half. Even with the copy gone, the cancel handler had no refresh
  of its own: it POSTed, then decided success with `payload.msg?.toLowerCase() !== "success"` and
  relied on `postCancelUnitMutation`'s `invalidatesTags: ["Dispatch"]` to refresh the SOP. That
  invalidation only runs when the base query reports the call as FULFILLED - and `hybridBaseQuery`
  turns a conclusive failure envelope into a real RTK error. So any answer this client could not
  read as success (a GraphQL selection error, a reworded/absent `msg`, an envelope `status` of
  "-1") skipped the refresh entirely while the server had already applied the cancel. The comment
  in `handleUndoAssignFromMap` - "refetches because, unlike the dialog path, nothing else is going
  to make the staff panel drop its assigned state" - shows the dialog path was assumed covered.
- **Correct Behavior:** One handler owns payload + refresh + toast, and the refusal to be sure is
  not permission to skip the refresh: `finally { await triggerRefetchUnit() }` runs on success, on
  an unreadable response and on a thrown error alike, so what the screen shows is the server's
  answer rather than this client's guess. Success is read from the envelope's `status`
  (`readEnvelopeStatus`), not from a message string. All three entry points (chip Cancel button,
  map staff card, drag-to-assign undo) call that one handler, so the paths cannot drift.
- **Prevention Rule:** A write whose visible effect is "a row disappears" must refresh from the
  server unconditionally once the request has left the browser - the client's reading of a response
  is a separate question from whether the server acted on it. Put the refresh in the same function
  as the write (ideally in `finally`), and never make it depend on a local success test, on
  `invalidatesTags` alone, or on a hand-rolled `msg === "success"` comparison. When one transition
  has several entry points, one handler owns it - a per-path refresh policy is a per-path bug.
- **Example:**
  ```ts
  // WRONG - the refresh happens only if this client liked the answer
  const payload = await postCancelUnit(body).unwrap();
  if (payload.msg?.toLowerCase() !== "success") throw new Error();

  // CORRECT - server truth after every outcome; status decides the toast, not the refresh
  try {
    const payload = await postCancelUnit(body).unwrap();
    isCancelled = readEnvelopeStatus(payload?.status) !== "failure";
  } catch (error) {
    console.error("Cancel unit failed:", error);
  } finally {
    await triggerRefetchUnit();
  }
  ```


### A validation count is only comparable against the target it was measured on
- **Date:** 2026-11-23
- **Mistake:** Wrapping up the attachment-delete GraphQL mapping, the acceptance criterion was
  "`validate-gql-map.mjs` must not increase the failure count from the baseline of 38". The bare
  script printed **101** failures and flagged `Mutation.Attachment does not exist` - including the
  long-standing `/upload/:path` entry whose endpoint the app uses successfully every day. Read at
  face value that is a catastrophic regression introduced by the new `/delete/` mapping. It was
  not: the script prefers `.env.local` -> `.env.dev` -> `.env` (see `readEnvUrl`), so it validated
  `cc-bff-stg.metthier.ai:65000`, while the schema I had introspected (and every deployment file
  that matters) points at `cc-bff-stg.one-sky.ai`. Two genuinely different schemas - the metthier
  one has 49 mutation fields and no `Attachment` root at all, so its upload path was already
  broken before this change. Re-run per environment: 34 failures on one-sky staging and 36 on
  one-sky QA, with no attachment entry among them.
- **Root Cause:** "38" was copied from a document written on some other day against some other
  host, and the failure count was then treated as a property of the CODE. It is a property of the
  code AND the schema it was checked against. Nothing in the tool's output volunteers which
  baseline it should be compared to, and the wrong host still produces a well-formed, plausible,
  much longer list.
- **Correct Behavior:** Read the script's own endpoint-selection logic before interpreting a single
  number, pass the target explicitly (`node scripts/validate-gql-map.mjs <url>`), and compare only
  same-host runs. When an entry that has demonstrably worked in production is reported as broken,
  that is evidence about the target, not about the change.
- **Prevention Rule:** A validator's target is part of its contract. Before quoting any
  pass/fail count as proof, state which environment produced it and confirm that is the
  environment the claim is about - and re-baseline on that same target rather than reusing a
  number from a document. A pre-existing failure appearing next to a new change is a signal to
  verify the target first, never to "fix" the new entry. Same family as "A validator that
  disagrees with the code it validates manufactures defects" and "HEAD is not `before` when the
  working tree is the release": the measurement is the suspect until its scope is proven.
- **Example:**
  ```powershell
  # WRONG - the bare script reads .env.dev (metthier): 101 failures, Attachment root absent
  node scripts/validate-gql-map.mjs

  # CORRECT - name the target, and compare only same-host runs
  node scripts/validate-gql-map.mjs https://cc-bff-stg.one-sky.ai/graphql
  #   validated 333 entries -> 34 failures, none in attachmentQueries.ts
  #   (/upload/:path and /delete/ both resolve here)
  ```

### PowerShell automatic variables are read-only - never reuse one as a loop variable
- **Date:** 2026-11-23
- **Mistake:** Comparing two BFF hosts, the loop was written
  `foreach ($host in @('https://a/graphql','https://b/graphql')) { ... }`. It died immediately with
  `WriteError: Cannot overwrite variable Host because it is read-only or constant`, costing a retry
  and producing no measurement at all.
- **Root Cause:** `$Host` is one of PowerShell's automatic variables (it is the host program
  object). PowerShell variable names are case-insensitive, so `$host` is the same thing. The loop
  variable assignment is a write, and the write is rejected at parse/run time - the same class of
  failure as the read-only `$HOME` already noted in this session's tooling rules, but easy to hit
  again because "host" is such a natural name for a list of URLs.
- **Correct Behavior:** Use a domain-neutral name (`$endpoint`, `$url`, `$target`). The full set
  worth avoiding: `$Host`, `$Home`, `$Input`, `$Args`, `$Error`, `$Matches`, `$Profile`, `$Pid`,
  `$PsItem`, `$This`, `$True`, `$False`, `$Null`, plus anything in `$env:`.
- **Prevention Rule:** In this Windows/PowerShell repo, never name a variable after a generic word
  without checking it against PowerShell's automatic-variable list - and when a command fails with
  "read-only or constant", assume a name collision before assuming a quoting or syntax problem.
- **Example:**
  ```powershell
  # WRONG - $Host is the automatic host object, case-insensitively
  foreach ($host in @('https://a/graphql','https://b/graphql')) { ... }

  # CORRECT
  foreach ($endpoint in @('https://a/graphql','https://b/graphql')) { ... }
  ```
### A refetch that returns the SAME payload does not notify anyone — structural sharing keeps the old reference
- **Date:** 2026-11-23
- **Mistake:** After a confirmed attachment delete, the card stayed on screen until the page was
  reloaded. The plan had assumed `finally { await refetch() }` would clear it, and the smoke test
  proved otherwise: the refetch ran, the server answered `attachments: null` (the unlink had
  already committed), and the UI still showed the deleted file. Two rounds went into blaming the
  backend (`Eventual consistency? Did it really unlink?`) before the refetch's OWN response body
  settled it: the payload was already clean when it arrived.
- **Root Cause:** The rebuild effect that turns SOP data into `caseState` depends on
  `sopData?.data`, and RTK Query applies **structural sharing**: when a refetched payload is
  deep-equal to the previous one, `data` keeps the SAME reference, so the dependency never
  changes and the effect never re-runs. Here the payload was `attachments: null` both before and
  after, because an upload does not invalidate the SOP query (the upload mutation invalidates
  `Files`, not `Dispatch`) - so the attachment that was being deleted had never existed in
  `sopData` at all. It lived only in the local mirror, and the "refresh" could not possibly remove
  it: the thing being refreshed did not contain it. Compounding it, the mirror is
  `caseState.attachFile`, a copy of a server collection - the failure shape already recorded
  under "A copy of a server list ... can never be cleared", reached this time through
  referential equality rather than a truthiness guard.
- **Correct Behavior:** A successful delete removes the row from the copy that actually holds it,
  guarded by the server's confirmation, and the refetch stays for everything else. Any later SOP
  read returns the attachment-free record, so the two can only agree. Verify with a DOM sample
  taken INSIDE the toast's lifetime: the fixed run cleared the card and showed the success toast
  in the same 410 ms sample.
- **Prevention Rule:** "Refresh from the server" only repairs state the server's payload actually
  carries. Before relying on a refetch to make a row disappear, ask two questions: (1) does the
  refetched payload contain that row at all, and (2) will it be a DIFFERENT object this time? A
  deep-equal answer means RTK Query's structural sharing hands back the previous reference and
  nothing downstream re-renders. Corollary for smoke tests: sample the UI within the toast's
  lifetime; a reading taken after it expired cannot distinguish "never appeared" from "already
  gone", which cost an extra cycle here.
- **Example:**
  ```tsx
  // WRONG - the refetch cannot clear a row that the refetched payload never contained,
  // and an unchanged payload keeps the same reference anyway
  try { await delFileApi(body).unwrap(); } finally { await refetch(); }

  // CORRECT - remove from the copy that holds it, only once the server confirmed
  if (readDeleteOutcome(payload)) {
      setCaseState(prev => prev ? {
          ...prev,
          attachFile: (prev.attachFile ?? []).filter(
              f => !(isAttachment(f) && f.attId === pending.attId)),
      } : prev);
  }
  await refetch();   // still worth it: the rest of the SOP may have moved
  ```
### Caching a RESULT but not the WORK that produces it is not a cache — and a layer that is off must never be built
- **Date:** 2026-11-24
- **Mistake:** The case **Preview & Confirm** modal appeared to hang for many seconds on an update,
  in every environment (all of them run `VITE_BOUNDARY_SOURCE="minio"`). `boundarySource.ts` cached
  the finished `blob:` URL per selection key, so the code "had a cache" - but every `getLayerUrl`
  call still ran the whole expensive half BEFORE reaching `retainBlobUrl`: one HTTP object per area,
  `assignBoundaryColors` over every vertex, and a `JSON.stringify` of the whole FeatureCollection.
  Measured on the real nationwide geometry: province 77 areas / ~0.69 M vertices = **~1.0 s** and a
  20.8 MB blob; district 928 areas / ~1.86 M vertices = **~2.8 s** and a 56.5 MB blob; a single
  province's districts, for contrast, 25 ms. Compounding it, the layer hooks built **every** level on
  mount regardless of `visibility`, so the district level was fetched, coloured and serialised while
  the District toggle was OFF - 928 requests and ~2.8 s of blocked main thread per map mount, to
  draw nothing. The preview modal was the worst case because, unlike the create/assignment surfaces,
  it omits `manualOnly`, so its selection is "every area in the country".
- **Root Cause:** Two independent rules were broken at once, and each hid the other. (1) The cache
  was placed at the END of the pipeline instead of the START: `blobUrlByKey` short-circuits only the
  serialisation, while the fetch + colouring work that feeds it re-ran on every call - the code read
  as "cached" in eight comment lines and behaved as uncached. (2) Build work was keyed on
  `isEnabled`/`isReady`, never on **which levels are actually shown**, so "hidden" and "not loaded"
  were conflated. The visible symptom (a modal freeze) pointed at the Modal, the map SDK and the
  network, none of which was the cause; the cause was a cost paid for output that is then discarded.
- **Correct Behavior:** Ask the cache first, before any fetch: `takeCachedBlobUrl(key)` returns the
  reference-counted URL when the key is known (`level` for fixed-content levels, `<sorted province
  ids>` for district) and only then run the build. Build a boundary level the first time it is
  switched ON, not when the map mounts: `wantedLevelsKey` (the visible levels, as one string) is the
  effect's dependency; a level toggled off keeps its layer so toggling back on stays instant. Applied
  to all three providers (`useAdminBoundaryLayers`, `useMapTilerBoundaryOverlays`,
  `useLongdoBoundaryOverlays`), the preview modal's cost drops from five national levels' worth of
  work to the one level that is on (province), and repeat mounts cost nothing.
- **Prevention Rule:** A cache earns its name only if it is consulted BEFORE the expensive step, and
  only if the expensive step is the un-cached one. When adding a cache to a multi-stage pipeline,
  locate its key at the earliest point the key is computable and return there. Separately: a
  rendering surface must never pay load cost for something it does not display - key every build
  effect on visibility (what is shown), not on availability (what exists). And when a UI freezes,
  check for work done on behalf of discarded output before blaming the component that froze.
- **Example:**
  ```ts
  // WRONG - the cache is consulted only after the work it was meant to avoid
  const geometry = await loadAllAreas(nodes);
  const colors = assignBoundaryColors(geometry, 4);
  return retainBlobUrl(key, buildCollection(geometry, colors)); // cache hit here is too late

  // CORRECT - key first, work only on a miss
  const cached = takeCachedBlobUrl(key);
  if (cached) return cached;

  // WRONG - builds a level nobody is looking at
  useEffect(() => { buildAllLevels(); }, [isReady, isEnabled]);

  // CORRECT - builds a level the moment it is switched on
  const wantedKeys = LEVELS.filter(c => visibility?.[c.level]).map(c => c.level).join(",");
  useEffect(() => { buildMissingVisibleLevels(); }, [isReady, isEnabled, wantedKeys]);
  ```

### Spreading a read model into a write body sends every field the read model happens to carry
- **Date:** 2026-11-24
- **Mistake:** The case-update body was built as `{ ...sopData.data, ...overrides }` - the SOP
  read model is spread because the update REPLACES the record and a field left out is a field
  cleared. But the read model carries more than `CaseUpdateInput` defines, so fields the case form
  never edits (`assignmentType`, `assignmentMode`, `customerId`, `docId`, attachment audit fields)
  travelled back on every save. They were invisible while their values were `null` - the GraphQL
  mapper's empty-value strip dropped them - so the leak only shows up on a record where they are
  populated, and then it either re-writes server-owned routing data or fails the whole mutation with
  `BAD_USER_INPUT` (no REST fallback, so the save simply dies).
- **Root Cause:** "Spread the record, then override what the form owns" is the right shape for a
  REPLACE-style update, but it silently exports the read model's whole surface into a write
  contract. The two contracts were never compared: `omitInputFields` had been grown case by case
  (customerId, docId, attachments.*) as each failure surfaced, and the fields added to the read
  model afterwards were never added to it.
- **Correct Behavior:** Strip read-only fields at the source, in the one place both save flows agree
  on (`stripDisplayOnlyCaseFields` in `src/cms/utils/caseUpdatePayload.ts`), and feed the GraphQL
  `omitInputFields` list from the SAME constant so the two cannot drift. Every save flow that
  spreads the SOP read model goes through it - the case-detail save and the refer-case link/unlink.
- **Prevention Rule:** When a write body is built by spreading a read model, enumerate the read
  model's fields against the target input type and remove the ones the form does not own - do not
  wait for a failure to name them. Also: a field that is `null` in the environment you tested is not
  evidence that it is not sent; check the contract, not the payload of one record. And when the
  payload is right, still verify it on the wire - the request body of the real save is the only
  proof, because a mapper can be hiding the mistake.
- **Example:**
  ```ts
  // WRONG - exports whatever the read model carries, now and after the next field is added
  const updateJson = { ...sopData.data, caseDetail: form.description } as CreateCase;

  // CORRECT - the read model minus the display-only fields, shared with the GraphQL omit list
  const updateJson = {
      ...stripDisplayOnlyCaseFields(sopData.data),
      caseDetail: form.description,
  } as CreateCase;
  ```

### A precondition the data can never satisfy makes the whole flow unreachable
- **Date:** 2026-11-25
- **Mistake:** Case `D261102-00003` could not be closed, in any way, from the case-detail screen.
  Pressing "อนุมัติปิดงาน" → "ยืนยัน" produced a "กรุณาใส่ข้อมูลให้ครบ" toast and **not one network
  request**: `Close case is missing its dispatch data { caseId, closeAction: "S007", resId:
  undefined }`. Choosing a close result cleared that first guard and changed nothing else - the next
  layer silently produced an EMPTY dispatch list, so still no request, and the toast then said
  "ปิดงานไม่สำเร็จ: testesb66". Neither message named the actual precondition that could not be met.
- **Root Cause:** Two independent unreachable preconditions, one masking the other.
  (1) `caseState.resultId` was seeded from `sopData.data.resId`, and that field is `null` until a
  result is recorded - so the close-result selector started empty and the handler's `resId` guard
  fired. The guard was reachable in principle; the message simply attributed it to "every field".
  (2) The real dead end: `buildCloseCaseDispatches` required each unit's own `SOPUnit.nextStage.action
  === "S007"`, but the server's unit SOP reports `nextStage: null` for **every unit standing on the
  same node as its case** - measured on 3 units across 3 cases: units at S016 always got `null`,
  while `SOPCase` reported the DONE → CLOSE (`S007`) edge from that very same node id and wfId. So
  for a case with any assigned unit the per-unit builder could only ever return zero dispatches, and
  the unit-less case-level close was gated to `units.length === 0`. There was no reachable path at
  all. Nobody had compared the guard's precondition against what the API actually returns; the FE
  requirement had been written from the workflow graph, not from a unit-level payload.
- **Correct Behavior:** Keep one pure builder, and give it a narrowly-scoped fallback: when a unit's
  own SOP is genuinely exhausted (`nextStage` absent/null) **and** the unit stands on the very node
  the case stands on (`unit.currentStage.nodeId === case.currentStage.nodeId`), advance that unit
  along the CASE's close edge - still sending `unitId`/`unitUser`, so the server does not read it as
  "close the case and drop its units". Report those units in `viaCaseEdge` and name them in the
  toast; the backend gap stays visible instead of being papered over. Units on a *different* node,
  or with a next stage pointing at another action, are still skipped and reported - those are real
  mismatches. And the UI must stop promising what it cannot deliver: disable the Close button while
  no result is selected and show the missing piece next to the selector, rather than enabling it and
  answering with a generic validation toast.
- **Prevention Rule:** Every guard is a claim about the data, so check each one against a real
  response before shipping the flow - a condition no payload can satisfy turns the feature into a
  silent no-op, and the code still looks correct. Concretely: (a) when a branch is keyed on a value
  the backend supplies per entity (a per-unit/per-row next stage), sample that value for the states
  the branch cares about, not just for the happy case; (b) a handler that refuses to act must say
  WHICH input was missing, because a generic "please fill in all fields" sends the user to the wrong
  part of the screen; (c) a control that will be refused must be disabled, not clickable-then-sorry;
  (d) if a fallback is needed, fall back inside the same pure builder and keep the payload's
  server-mandated identity fields - a second hand-written payload is the bug already recorded under
  "one user action, one pure builder".
- **Example:**
  ```ts
  // WRONG - no payload can satisfy this, so a case with any unit can never close
  const { nodeId, action } = readNextStage(unitSop);   // unitSop.nextStage === null always at S016
  if (!nodeId || action !== closeAction) { skipped.push(unit); continue; }  // dispatches stays []
  return { dispatches };                               // caller sends nothing, reports "failed"

  // CORRECT - borrow the CASE's close edge for a unit that is provably stuck on the same node
  const caseEdge = caseCloseEdgeFor(unitSop, case.currentStage.nodeId, case.nextStage.nodeId);
  if (caseEdge) {
    viaCaseEdge.push(unit);                            // reported, never silent
    dispatches.push({ ...unitScopedFields, nodeId: caseEdge, status: closeAction });
  }

  // WRONG - the button invites a click the handler will refuse
  <Button disabled={!isCloseStage} onClick={openCloseModal}>Close</Button>

  // CORRECT - gate on the actual precondition, and say what is missing
  <Button disabled={!isCloseStage || !selectedResId} onClick={openCloseModal}>Close</Button>
  {isCloseStage && !selectedResId && <p>{t("case.display.close_case_result_hint")}</p>}
  ```

## Stage only the hunks you authored when the file was already dirty

- **Mistake (2026-11-25, Custom Dashboard fix pass):** the working tree carried 14 files with
  unrelated in-progress edits, three of them i18n catalogs. A task that legitimately owns those
  catalogs ran `git add public/i18n/{en,th,cn}.json` and committed the whole files, so the
  close-case WIP's strings (`close_case_result_hint`, `missing_close_case_result`,
  `close_case_via_case_stage`) landed inside a Custom Dashboard commit — a commit that has nothing
  to do with that feature, and one whose sibling code files were left uncommitted.
- **Rule:** before staging, run `git status` and treat "file is already modified" as a hard signal.
  A file that is dirty for reasons your task does not own must be staged by hunk (`git add -p`, or
  filter `git diff -U3 -- <file>` down to your hunks and `git apply --cached` it), never by path. If
  hunk staging is not possible in the current shell, stop and say so rather than sweeping foreign
  work into your commit.
- **Check:** after every `git add`, read `git diff --cached`. If a line you did not author appears,
  unstage and split before committing. After committing, confirm with `git show --stat HEAD` that
  the file list matches the task and that no unrelated keyword appears in the diff.

## `createAsyncThunk(...).rejected(error, arg)` does not set `meta.arg`

- **Mistake (2026-11-27, ENTITLEMENT PR-A):** a reducer test asserted that a rejected entitlement
  load records the attempted org (`state.loadedForOrg === action.meta.arg`) and dispatched
  `loadEntitlements.rejected(new Error("boom"), "org-attempted")`. It failed with `undefined`:
  the `.rejected` action creator serializes the error but does not attach the thunk argument.
- **Rule:** a thunk's `rejected` action creator is `rejected(error, meta?)`-shaped for hand-built
  actions only — it does not know the thunk's argument. To test a rejected branch that reads
  `meta.arg` (retry guards, "which org failed" stamps), dispatch the action literally:
  `{ type: loadX.rejected.type, error: { name: "Error", message }, meta: { arg, requestStatus: "rejected" } }`.
  Do not "fix" the reducer to read something else just to satisfy the creator's shape.
- **Check:** if a rejected-state assertion reads `action.meta.*`, build the action by hand; if the
  test passes with the creator, the reducer does not actually depend on that meta.

### Extending a form: the existing fields keep their order AND their neighbours

- **Date:** 2026-12-02
- **Mistake:** Adding store attributes to the CRM Store form, the new fields were folded into the
  existing block - `en, th, storeCode, rmsCode, storeFormat, active` - and `discount` was moved out
  to an "Operation" section of its own. The user rejected it: the form as it was before the feature
  had to look exactly as it did (Thai name, English name, discount, status, in that order and next
  to each other), and everything new had to live in sections of its own. The same review removed a
  warning banner that explained the backend did not accept the new values yet.
- **Root Cause:** A section called "Identity" reads like a theme, so anything identity-ish was
  considered a fair fit and the list was treated as an ordering to optimise. But the field order and
  adjacency ARE the existing UI - the operator navigates by muscle memory, and a form that reorders
  while gaining fields looks like a different screen. Separately, a banner about the backend is
  developer-facing text placed in an operator-facing surface.
- **Correct Behavior:** The legacy four are a contiguous block in their original order (Thai name
  first - the order `crm/Form`'s config declared), with no new field inside it; the additions get
  their own section directly below (`storeCodes`), and the backend caveat was deleted rather than
  reworded.
- **Prevention Rule:** When extending an existing form, reconstruct the pre-change field list and
  order from history (`git show <commit>^:<file>`) before touching the descriptors, then keep that
  order as one block and add new fields in NEW sections. Never move, merge or rename an existing
  field as a side effect of adding one - if a field seems to belong elsewhere, that is a separate
  decision to ask about. And when a screen is used by operators, a message about backend readiness
  does not belong in it: either the value persists and needs no note, or it does not and the note
  belongs in the ticket.

### A mocked `t` makes a wrong translation key invisible

- **Date:** 2026-12-02
- **Mistake:** The Store form's new tab labels were added to the catalogs as
  `crud.store.form.tabs.general` / `tabs.additional`, while the code asked for
  `crud.store.form.tab.general` / `tab.additional` (singular). `tsc -b` passed, `pnpm lint` passed,
  and **all 52 store tests passed** - the test file mocks `useTranslation` as `t: key => key`, so it
  asserts the KEY string and cannot notice that the catalog does not contain it. The first symptom
  was in the browser: the tab strip rendered the literal text `crud.store.form.tab.general`.
- **Root Cause:** A stub that echoes its input is a contract test for the *call site* only. It
  proves the component asks for a key; it proves nothing about the catalog. The same blind spot
  hides a renamed key, a key nested one level too deep, and a key added to `en` but not to `th`/`cn`.
- **Correct Behavior:** The mismatch was found by rendering the real catalogs in a browser and
  reading the tab labels. The fix was one rename, applied through a script that asserts the new key
  resolves and the old one is gone, in all three catalogs.
- **Prevention Rule:** For anything whose whole value is a catalog string (tab labels, section
  headings, standalone messages), a key-echoing `t` mock is not verification. Either add a unit test
  that loads the real catalogs and asserts the key resolves to a non-key string, or render the
  surface once with the real catalogs before calling it done. Treat "the text on screen looks like
  a dotted path" as the symptom to grep for - and when adding a key, add it to `en`, `th` and `cn`
  and machine-check all three in the same change.

- **Date:** 2026-12-02
- **Mistake:** The Store form's new Loop Email TO field got its own "not a valid email address"
  message rendered from `handleSubmit`. Typing two addresses into it and pressing Save produced
  **no message and no submit**: the browser's own `type="email"` constraint blocked the submit event
  before the handler ran, so the app's message could never appear and the only feedback was the
  native bubble (which does not say which entry is wrong). My own test caught it - `submitted` was 0
  and zero `[role="alert"]` elements existed - while the code looked right, and the comment above
  `<form>` even argued `noValidate` was unnecessary because "no control carries a `required`
  attribute".
- **Root Cause:** `required` is not the only native constraint. `type="email"`, `type="url"`,
  `min`/`max`/`step`, `pattern` and `maxlength` all take part in constraint validation, and a form
  submit does not fire while any control is invalid. A handler-level validator and a native
  constraint are two authorities for the same question, and the browser's is consulted first.
- **Correct Behavior:** `<form onSubmit={...} noValidate>` on any form that validates itself, so the
  app's validator is the single authority and its messages are the ones the user sees. One word,
  plus the comment that says why it is there.
- **Prevention Rule:** Before adding a self-validating form, ask whether any control carries a
  native constraint - `required`, a typed input, `min`/`max`/`step`, `pattern`. If one does, either
  put `noValidate` on the form or remove the constraint; otherwise the browser decides first,
  silently, and your message is dead code. The test that proves it types a value the native
  constraint rejects and asserts that YOUR message is rendered - a test that only types valid
  values proves nothing about which authority runs.
- **Example:**
  ```tsx
  // WRONG - type="email" blocks the submit event; the message below never renders
  <form onSubmit={handleFormSubmit}>
    <Input type="email" value={draft.text.storeEmail} .../>
    {form.invalid.includes("storeEmail") && <p role="alert">...</p>}
  </form>

  // CORRECT - the handler is the only authority
  <form onSubmit={handleFormSubmit} noValidate>
  ```

### A smoke harness needs a clean session, and its page must be an entry Vite transforms

- **Date:** 2026-12-02
- **Mistake:** Two dead ends in one browser smoke, each costing a round trip. (1) Credentials were
  injected into `localStorage` and the first navigation signed straight back out with
  `Session terminated: hard-cap`, because a **stale `session_hard_expiry`** left by an earlier
  session in the same browser profile was already in the past - `startHardExpiry` is write-once, so
  it returns the stale deadline and the first enforcement tick tears the session down. (2) A
  temporary harness page placed in `public/` loaded the module graph but died with
  `@vitejs/plugin-react can't detect preamble`, because files served straight out of `public/` are
  never HTML-transformed, so the React refresh preamble is absent.
- **Root Cause:** Both come of reusing somebody else's environment. Browser storage is not only
  credentials - it carries deadlines and flags that decide whether the session survives. And
  `public/` is for static assets, not for HTML entries: Vite only injects the preamble into HTML it
  transforms (project-root entries).
- **Correct Behavior:** Clear the whole storage (`localStorage.clear()`, `sessionStorage.clear()`)
  before injecting a session, then re-add what is needed - never just the token. Put a temporary
  harness page at the project root (or another configured entry) so Vite transforms it, and delete
  it after the run.
- **Prevention Rule:** When you drive a real browser with injected auth, reset the entire storage
  first and treat any other surviving key as a possible cause of a silent sign-out. When a harness
  page must load app modules it has to be an entry Vite transforms; `public/` is not one. And a
  smoke that cannot reach the backend (CORS from a dev port the BFF does not allow) is not a reason
  to change the app - mount the component in a harness with props instead, and say plainly what was
  and was not exercised.
- **Recurred 2026-12-02 - an injected session needs every key the guard reads, and the route comes
  from the router, not from the feature folder.** With a fresh token the screen still bounced to
  login: `ProtectedRoute` (
  `if (!state.user || !state.token || !state.refreshToken || !state.isAuthenticated)`) also demands
  a **refresh token**, and only `access_token` + `profile` had been written. Adding a non-empty
  `refresh_token` made the session stick. Then `/cms/crm/stores` rendered the app's 404: the route
  is registered as `/stores` under the `/cms` mount (`src/cms/App.tsx` + `ROUTE_PREFIX`), so the
  guessed path was wrong - and the earlier attempt had never survived long enough to reveal it.
  Also measured: the staging BFF allows `localhost:5173` (GraphQL answers 200) but not the fallback
  port Vite picks when 5173 is busy, which is why the very first authenticated attempt looked like
  a CORS problem.
  **Prevention Rule (added):** read the guard's own condition and write every key it requires, not
  the two you assume; take the URL from the route table; and when a dev server falls back to
  another port, assume the backend's CORS allow-list did not follow it - check whether something is
  already serving the expected port before starting a second one.
- **Example:**
  ```js
  // WRONG - keeps a stale hard-expiry that signs the fresh session out on the first tick
  localStorage.setItem("access_token", token);
  localStorage.setItem("profile", JSON.stringify(profile));

  // CORRECT - a fresh session starts from nothing
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("access_token", token);
  localStorage.setItem("profile", JSON.stringify(profile));
  ```
  ```text
  WRONG  public/__smoke.html      -> "@vitejs/plugin-react can't detect preamble"
  RIGHT  store-smoke.html (root)  -> transformed entry, preamble injected, components mount
  ```

### A generated artifact changed without its source is unverified by construction

- **Date:** 2026-12-02
- **Mistake:** Removing the Zone field meant deleting `STORE_ZONES` from
  `src/cms/mocks/storeLookups.ts`, a file whose header says GENERATED - and its source roster
  (`docs/loop Email Update (Mar 25).csv`) is not committed, so the generator could not be re-run to
  prove the hand edit matches what it would now produce.
- **Root Cause:** The artifact was treated as an ordinary source file because that is how it is
  read. Its generator still asserted the old shape (`RAW_DISTINCT.zone`, a `zones` lookup,
  `expectCount("STORE_ZONES", ...)`), so a hand edit alone would have been undone by the next
  regeneration - or left the generator failing for whoever next had the CSV.
- **Correct Behavior:** The generator and the artifact were changed together, every removal was
  asserted by a script that fails when a pattern matches zero or more than once, and `node --check`
  proved the script still parses. What could not be proven - that a real run produces the same file
  - is stated as such rather than implied.
- **Prevention Rule:** When a generated file must change and its source is unavailable, change the
  generator in the same edit and say explicitly that regeneration was not run and why. Never leave
  the generator asserting a shape the artifact no longer has: the next person with access to the
  source inherits a failure they cannot attribute.



### An edit anchored on part of a line deletes the rest of it, silently

- **Date:** 2026-12-02
- **Mistake:** Inserting a new effect before `handleSubmit` in `StoreFormModal.tsx`, the `old_string`
  was written as `const handleSubmit = async () => {` followed by only the FIRST line of the two-line
  comment below it. The tool matched the prefix, so the second comment line
  (`` // `validateStoreFormDraft`. ``) disappeared - and `tsc -b` and ESLint both stayed green,
  because a truncated comment is still valid TypeScript. It was caught only by re-reading the region
  afterwards.
- **Root Cause:** An edit primitive replaces exactly the literal it is given; nothing checks that the
  match ended on a line boundary. A partial-line anchor therefore reads as "insert here" while
  behaving as "insert here and delete the remainder of this line". Comments are the worst case: they
  are the only lines whose deletion no compiler, linter or test can notice.
- **Correct Behavior:** Anchor insertions on COMPLETE lines (start of one statement through the end of
  the previous one), and re-read the edited region immediately afterwards - not just the file, and not
  only when the tool reports an error.
- **Prevention Rule:** Before any text edit that inserts or replaces code next to existing lines,
  include the full neighbouring lines in `old_string`; never end it mid-line. Then read the edited
  range back in the same turn. Green `tsc`/ESLint after an edit is evidence about SYNTAX, not about
  whether the lines that were there are still there.
- **Recurred 2026-12-17 (Message History):** inserting `<CaseMessageHistoryModal …/>` before a
  `<ConfirmationModal>` in `CaseDetailView.tsx`, the `old_string` ended on the JSX opener
  `<ConfirmationModal isOpen={showCancelUnitModal}` — a line that carries BOTH the element and a
  prop. The replacement omitted it, so the element's opening tag vanished and its remaining props
  (`onClose`, `onConfirm`, …) were left orphaned under the new element. This is the same failure as
  the 2026-12-02 case with one addition worth naming: the anchor was a COMPLETE line, and it still
  deleted code, because the line was load-bearing rather than incidental. The rule therefore is not
  "end on a line boundary" but **"include every line your replacement does not re-emit"** — and the
  re-read caught it immediately, which is why the follow-up edit was one line of restoration instead
  of a lost dialog. A JSX opener/props split is the highest-risk shape in this repo: the tag and its
  first prop sit on different lines, so anchoring on the opener looks complete and is not.
### A successful import reported as failed, because only the GraphQL transport was ever exercised

- **Date:** 2026-12-03
- **Mistake:** The Area import's submit handler rejected with `if (!isApiSuccess(response)) throw`. In the browser harness the upload reached the endpoint, sent correct multipart (`POST`, `multipart/form-data; boundary=...`, field `file`) and received `{ status: "0", msg, data: {...} }` - and the dialog still said "Import failed". The run that exposed it needed `VITE_USE_GRAPHQL=false`; every environment's `.env` sets `"true"`, so only the GraphQL branch had ever executed.
- **Root Cause:** The two transports hand callers different shapes. `normalizeToApiResponse` passes the whole `{ status, msg, data, desc }` envelope through on the GraphQL transport, but unwraps it on REST, so `response` was the bare payload and had no `status` at all. `isApiSuccess` answers "is this envelope successful" and reads a missing status as failure - a correct answer to the wrong question.
- **Correct Behavior:** Test only a *conclusive* failure (`readEnvelopeStatus(response?.status) === "failure"`; `hybridBaseQuery` already turns that into a rejection) and read the payload as `response?.data ?? response`, so both transports work. Verified end to end in a browser with `VITE_USE_GRAPHQL=false` and a stubbed `fetch`.
- **Prevention Rule:** For any new endpoint that must work under both transports, run it under both before claiming it works. `.env` pinning `VITE_USE_GRAPHQL="true"` means the REST branch is untested by default, and a green typecheck, lint and build say nothing about which shape a response arrives in.

### A `peer-*` focus ring that can never apply, on a non-sibling

- **Date:** 2026-12-03
- **Mistake:** The file input was `sr-only peer` and the visible "Browse file" `<label>` carried `peer-focus-visible:outline ...`. Tabbing to the input worked, so the control was keyboard-reachable, but `getComputedStyle(label).outlineStyle` returned `none` - a keyboard user got no visible focus indicator at all. tsc, ESLint, the build and the i18n catalogs were all green.
- **Root Cause:** Tailwind's `peer-*` compiles to `.peer:state ~ .peer-*`, a *sibling* combinator. The label sat inside a `div` that was the input's sibling, so the selector never matched. The same mistake silently disabled `peer-disabled:opacity-50` on that label.
- **Correct Behavior:** Put the `peer-*` classes on the element that is genuinely a sibling of the peer (the wrapper), then confirm the computed style changes when the peer is focused rather than assuming the class works.
- **Prevention Rule:** Any `peer-*` utility must be applied to a direct sibling of the `.peer` element. For focus and disabled states, read the resulting computed style in a real browser - a visually absent focus ring is invisible to every deterministic check in this repo.

### A failing test caused by the fixture, not the code

- **Date:** 2026-12-03
- **Mistake:** Two assertions in `areaImportFile.test.ts` failed with `{ valid: false, code: "size" }`. The first instinct was that the size rule was wrong; the helper actually defaulted `size` to 2048 while the local `rules` used `maxSizeBytes: 1024`. Fixing the code would have broken a correct rule to satisfy a bad fixture. One assertion was genuinely wrong too (`.txt` fails the *extension* check, so it never reaches the MIME rule).
- **Root Cause:** A shared fixture default (`size`, alongside `type`) silently overlapped an explicit rule under test, so "which rule fired" stopped being obvious from the assertion.
- **Correct Behavior:** Keep fixture defaults comfortably clear of every rule the suite exercises, and assert the failing *code* rather than only `valid: false`, so the reason a file was refused is part of the expectation.
- **Prevention Rule:** When a validation test fails, decide first whether the fixture or the rule is at fault, and state which in the test itself. A default that sits inside the range a rule tests turns every unrelated assertion into a coincidence.

### A module extracted into a shared layer imported back into its own dependency

- **Date:** 2026-12-04
- **Mistake:** Extracting the Area import dialog into `core/components/import`, the Area result panel took its i18n key constants from `areaImportConfig`, and the config took the panel to pass as `renderResult`. The two modules imported each other. `tsc -b`, ESLint and the whole Vitest suite stayed green; the browser showed a blank dialog and `ReferenceError: Cannot access 'AREA_IMPORT_DETAIL_GROUP_KEYS' before initialization`.
- **Root Cause:** ESM resolves the cycle by handing one side a partially-initialised module, and the panel read a `const` at module top level. Nothing in a type check or a unit test evaluates those two modules in the order the app does - the tests imported them separately, so each saw a complete module.
- **Correct Behavior:** Move the shared value down into a leaf module with no imports (`areaImportI18nKeys.ts`) and let both sides import it. When a component and its config both need something, that something belongs below both of them.
- **Prevention Rule:** After moving code between layers, load the real screen in a browser before calling it done - a cycle is a runtime failure that compiles cleanly and often passes every test. Any constant a component reads at module scope must not come from a module that (directly or transitively) imports that component.

### A column count copied from the plan instead of measured from the file

- **Date:** 2026-12-04
- **Mistake:** The Store import plan described `StoreListTemplate.csv` as "25 คอลัมน์" and the Stores definition's doc block repeated it. Fetching the committed file and splitting the header gave **26**. Nothing failed - tsc, ESLint, the build and every test were green, because a comment is not checked against anything.
- **Root Cause:** The number came from the planning session's summary, and a summary of a file is a claim about the file. It was never re-derived from the artifact, and the only automated check in the new test was "the file exists", which is satisfied by any header at all.
- **Correct Behavior:** Measure the delivered artifact and record what was measured: `Invoke-WebRequest` on the served URL (200, `text/csv`, 1,874,466 bytes), the header's field count, and the data-row count. Then write those numbers into the doc block with the date, so the next reader knows they were observed rather than assumed.
- **Prevention Rule:** Any count, size or field list that describes a committed asset must come from reading that asset in the same session, never from a plan or earlier summary. When a test guards such a file, assert the property that matters (the header it must have) rather than only its existence.

### An import message read from the wrong field, in both directions

- **Date:** 2026-12-04
- **Mistake:** Two defects, found only by driving the real dialog in a browser after tsc, ESLint, the build and 1481 tests were green. (1) `getSuccessMessage` returned `null` for the server's bare `msg: "Success"`; the panel and the toast still printed "Success". (2) `getErrorMessage` used `resolveApiError`, whose key order is `message, desc, msg, error`, so a rejection carrying `msg: "District ID 9999 does not exist in this organisation"` and `desc: "row 2"` showed only "row 2" - the actionable sentence was gone.
- **Root Cause:** Both are fallthrough order, not logic. `useFileImport` reads a falsy `getSuccessMessage` as "this module has no wording" and then tries `readImportSuccessMessage(response)` - the envelope's own `msg`, i.e. exactly the acknowledgement the module meant to suppress. And `resolveApiError` was written for REST `{message}` bodies, where `desc` before `msg` is harmless; on a GraphQL envelope it prefers the detail over the sentence. Neither order is visible from the module that supplies the wording.
- **Correct Behavior:** Return the localized sentence as the fallback (never `null`) so the chain never reaches the envelope. Read the envelope `msg` first and append `desc` in brackets when it adds something, leaving `resolveApiError` and `readGraphQLErrorMessage` in the chain for the shapes the envelope read does not cover.
- **Prevention Rule:** A shared helper's fallback order is part of its contract - trace it to the end before relying on it to suppress a value or to pick one. Any module that supplies wording to a shared flow must be exercised in a browser with a realistic server payload, because every deterministic check passes on a message that is merely the wrong string.

### A feature commit that swept in someone else's change

- **Date:** 2026-12-04
- **Mistake:** `git add src/cms/store/api` was used to stage two files of a new feature in a working tree that already held an unrelated, deliberately-uncommitted edit to `src/cms/store/api/unitApi.ts`. The directory staged all three, so a commit about the Loop Email import also changed the `updateUnits` PATCH body - a change with an unconfirmed server contract that had been explicitly left out of every earlier commit.
- **Root Cause:** `git add <dir>` stages every change under it, and a dirty tree is the normal state here (no hooks, no CI, several sessions sharing one checkout). The staging command was chosen for convenience rather than for what it would include, and nothing between `git add` and `git commit` printed the staged file list.
- **Correct Behavior:** Stage explicit paths, never a directory, in a tree that is not clean. Print `git diff --cached --name-only` (or `--stat`) before committing and read it. Recovering cost a `git reset --soft HEAD~1` + `git restore --staged <file>` + re-commit.
- **Prevention Rule:** Before every commit, list what is staged and check each path against the task. A directory in a `git add` is a promise that everything under it belongs to this change - in a shared working tree that promise is usually false.

### A helper passed straight to `.map()` received the array index as its second argument

- **Date:** 2026-12-08
- **Mistake:** `toMessageTemplate(raw, fallbackId?)` was written for the Message Template normaliser, then reused for the list as `raw.map(toMessageTemplate)`. `tsc -b` failed with `Type 'number' is not assignable to type 'string'` on `fallbackId`. The build was green after wrapping it as `.map(row => toMessageTemplate(row))`.
- **Root Cause:** `Array.prototype.map` always calls back with `(value, index, array)`, and TypeScript checks a directly-passed function against that signature. The helper's signature was designed around its *call sites*, not around the fact that it can also be used as a callback. The failure was loud only because the second parameter is a `string`; had it been `unknown`, `number` or optional-with-a-loose-type, the index would have been silently used as data - a row 1 would take `1` as its fallback id and no check would object.
- **Correct Behavior:** Pass shared helpers to `map`/`forEach`/`filter` through an explicit arrow that names the arguments it forwards (`.map(row => toMessageTemplate(row))`), so extra positional arguments are supplied deliberately or not at all.
- **Prevention Rule:** A function that may be used as a collection callback must accept exactly what the callback is given, or be wrapped at the call site. Adding an optional parameter to a shared helper is a signature change at every `.map(fn)` that already exists - grep for direct references before adding one, and never let a parameter that means "data" sit in the position `map` fills with an index.

### A response identifier inferred from the request input type - and the comment that called it "tolerance"

- **Date:** 2026-12-08
- **Mistake:** The Email Template module's `data` field is the generic `JSON` scalar (no schema shape), so the normaliser read `id` first and `msgId` second, and its doc comment described `msgId` as tolerance "for the two id/flag spellings this BFF uses on sibling resources". An authenticated smoke test showed the payload is keyed **`msgId`** - `{ msgId, orgId, name, type, body, active, createdAt, updatedAt, createdBy, updatedBy }` - and that create returns only `{ msgId }`. The code was right by luck; the comment was wrong, and it invited the next reader to delete the only fallback that made every row actionable.
- **Root Cause:** The record shape was inferred from the create/update INPUT types, where the identifier is `id`. A response object and its input type routinely spell the same field differently, and a generic `JSON` scalar means the schema cannot settle it. The fallback was written as if it were defensive tolerance rather than the primary key, because no real payload had been seen.
- **Correct Behavior:** Run one authenticated read, create, list and by-id cycle against the real endpoint before finalising a normaliser, and write the observed keys into its comment with the date. Order the reads by what the payload actually uses, keep the other spelling as a named fallback, and say which is which.
- **Prevention Rule:** When a payload is typed as generic `JSON`, its field names are a claim until a real response is inspected - do not infer them from the GraphQL input type, and never describe the working path as "tolerance". Make the cheapest real call (`list` with `length: 1`) before shipping a mapping, and record any field name that a fallback protects.



### A library setter that mirrors state can also EMIT it

- **Date:** 2026-12-08
- **Mistake:** The new Rich Text Editor mirrored its `disabled` prop onto Tiptap with `editor.setEditable(!disabled)` in an effect. On mount that reported the freshly loaded template body to `onChange` as if the admin had typed it: the jsdom component test caught "loading a template emits one change" on five assertions at once. In the Email Template form it would have marked every opened record dirty and fired a spurious parent render per open.
- **Root Cause:** `setEditable(editable, emitUpdate = true)` emits Tiptap's `update` event unconditionally - a setter named like a plain state mirror has a side effect the name does not advertise. `setContent` has the same shape (`emitUpdate` defaults true there too, which is why the external-value path already passed the explicit `{ emitUpdate: false }`), so the trap is a family, not an incident. The effect looked correct because it *was* the right place to mirror state; only the second argument was missing.
- **Correct Behavior:** Call `editor.setEditable(!disabled, false)` and keep `setContent(value, { emitUpdate: false })` for external loads, so the ONLY thing that can report a change is a real user edit (`onUpdate`). Proved in the browser as well: pressing Reset replaces the document while the last emitted HTML string does not change.
- **Prevention Rule:** Before mirroring a prop onto a third-party object, read whether the setter emits. Any imperative sync in an effect that runs on mount is a potential phantom change event, and the first symptom is a form that thinks it is dirty or a parent that re-renders for no reason - neither of which a type check, a lint or a build can see. Write the test that asserts "loading emits nothing" for every controlled wrapper that wraps a stateful library.
- **Example:**
  ```ts
  // WRONG - on mount this reports the loaded value as a user edit
  editor.setEditable(!disabled);

  // CORRECT - state mirroring stays silent; only onUpdate reports
  editor.setEditable(!disabled, false);
  ```

### A tolerant parser that answers "empty" hides a wrong assumption

- **Date:** 2026-12-08
- **Mistake:** `toEmailPlaceholderList` was written against a guessed record shape ("an array of rows, optionally under `placeholders`/`items`/`list`/`data`") because only the GraphQL *envelope* had been verified. The live API returns a map of maps — `data.system.cms.<variableKey> = { label, labelTh, source }`. Every call therefore parsed to `[]`, so the Placeholder Selector showed "No placeholders available" and its search (correctly implemented, searching an empty list) matched nothing. A user reported it, not a test.
- **Root Cause:** The reader degraded any unrecognised shape to an empty list *by design* ("never fabricate a record"), which is the right rule for one bad ROW and the wrong rule for an entirely unknown SHAPE: "the server sent nothing" and "we cannot read what the server sent" became the same observable state. Nothing distinguished them — no warning, no dev-only log — and the empty state is a legitimate UI state, so the screen looked plausible. The tests could not catch it: they asserted the guessed shape, so they passed against a fixture that did not exist in production.
- **Correct Behavior:** Read the actual response, encode it in a fixture taken verbatim from the API (all rows, not a trimmed sample), and assert the mapping end to end. The reader now walks the nested maps, derives the key from the map key and the category from the enclosing group, and keeps the old array shapes for tolerance.
- **Prevention Rule:** A `JSON`-scalar payload has no schema, so its shape is a claim until a real response is pasted into a fixture — and "parses to an empty list" must never be the only signal that the claim was wrong. Either assert against a captured payload, or make an unrecognised shape distinguishable from empty data (a dev-only `console.warn`, or an explicit `unrecognised` result the caller can surface). When a feature's failure mode is "empty", test it with real data before shipping it, because empty is what every UI already knows how to display.

### Hiding text to draw a label also hides the caret

- **Date:** 2026-12-09
- **Mistake:** The rich-text token badge renders the translated label in place of the raw `{{key}}` by hiding the text with `font-size: 0` and showing `attr(data-label)` in `::before`. The badge looked right, the HTML round-tripped, and every test passed — but a user reported "the cursor disappears after inserting a token, so I cannot tell where typing goes". Measured in a real browser: the caret's `getClientRects()` height at that position was **0**, and two screenshots (one taken immediately after moving the caret, so the blink was on) showed no caret at all.
- **Root Cause:** A caret's height comes from the font metrics of the text run it sits in. `font-size: 0` removes those metrics, so the browser paints a zero-height caret — invisible and unfixable from the outside (a `line-height` override on the same element did not help: measured again, still 0). Since a badge that hides its text must put the run at zero size, the caret can never live inside the badge.
- **Correct Behavior:** The badge is a decoration and the text is real, so the plugin now SKIPS decorating any token the selection touches: the caret lands in ordinary text (height 18px, verified by measurement and screenshot), and the badge returns on the next keystroke or click. Typing `{{province}}` by hand still converts, because the scan runs on every transaction.
  - **SUPERSEDED the same day (2026-12-09):** the product then required that a token NEVER appears as text — not under a caret, a selection or a formatting action — because seeing `{{country}}` made admins think the field had broken. The reveal was removed. The caret is now kept out of the badge by construction (insertion writes the token AND a separator space in one transaction, leaving the caret after the space) and Backspace/Delete on a badge is a whole-token range delete. The measurement lesson below still stands; only the remedy changed. A caret placed *inside* a badge is still invisible — do not try to make it visible by un-decorating.
- **Prevention Rule:** Any CSS that zeroes a text run's size (font-size, line-height, transform-scale) also zeroes the caret, and no type check, lint, unit test or screenshot-of-static-content can see it. When hiding text behind a label, tooltip or chip, put the caret somewhere with normal metrics and verify it by measuring `getClientRects()` on a collapsed range — a non-zero height — or by screenshotting immediately after a keypress moves the caret. Assert the measurement in a test where the platform allows (jsdom reports 0 for everything, so this one needs the browser).

### A JSON catalog edited through a shell quoting layer is corrupted, not edited

- **Date:** 2026-12-09
- **Mistake:** Adding a handful of keys to `public/i18n/{en,th,cn}.json` with a PowerShell `Replace` over `Get-Content -Raw` looked successful — the script reported "keys added", no pattern failed to match, and `ConvertFrom-Json` accepted all three files. One line inside the message-template `view` object had in fact been blanked out (three stray newlines), and in `en.json` the `"view": {` opener ended up duplicated. `JSON.parse` then failed at EOF, and three repair attempts through the same shell path made it worse before a script file fixed it.
- **Root Cause:** The replacement strings were assembled from many literals joined with CRLF in a command that itself travels through several layers of quoting. Whatever arrived at the file was not exactly what was written in the command — but `.Replace` reports "1 occurrence replaced" whether the *replacement* text survived intact. JSON is also furniture-sensitive: a blanked line leaves valid-looking whitespace, so `ConvertFrom-Json` (lenient) passed while `JSON.parse` (strict) failed later. The exact same class of failure as "an edit anchored on part of a line deletes the rest of it", one layer up: the anchor was right, the *payload* was mangled.
- **Correct Behavior:** Put the edit in a `.mjs` file, build the new text in memory, run `JSON.parse(text)` on it, and only then `writeFileSync`. Iterate on the script, not on the command line. Verify afterwards by reading the block back, not by trusting the script's own success message.
- **Prevention Rule:** Never edit a structured file (JSON, YAML, XML) from an inline shell command whose replacement text is longer than one short line. Write a script file, validate the result with the strict parser before writing, and re-read the region afterwards. A lenient parser passing (`ConvertFrom-Json`) is not evidence: check with the parser the application actually uses.

### `readEnvelopeStatus`'s "unknown" bucket is not a success — and a mutation must not toast over a 401

- **Date:** 2026-12-14
- **Mistake:** Building Case Escalation Management, the save path was written the established way: `await saveMutation(payload).unwrap()` then toast "Configuration saved." A live anonymous probe of the BFF — the same document, no token — showed the answer to an unauthenticated call is **HTTP 200** with `{ status: "401", msg: "Unauthorized", data: null, desc: "Missing Authorization header" }`. `readEnvelopeStatus("401")` returns **"unknown"**, because its "unknown" bucket deliberately shares the `-1` that `normalizeToApiResponse` substitutes when a server omits `status`; `hybridBaseQuery` therefore resolves instead of rejecting, `.unwrap()` fulfils, and the screen would have announced a save that never happened. The list had the mirror-image defect and was worse in kind: `data: null` → `[]` groups → "No configuration exists for this case type yet", inviting the admin to overwrite a configuration that was really sitting there.
- **Root Cause:** `readEnvelopeStatus` answers "is this envelope a conclusive failure", which is the right question for code that must not break endpoints omitting `status`. It is the WRONG question for a write whose visible effect is "the data is now stored" — there, "unknown" and "success" are different answers, and the shared classifier collapses them. HTTP-style codes are the one `"unknown"` case with an unambiguous meaning, and nothing promoted them.
- **Correct Behavior:** A feature that reports a write as done classifies HTTP-style numeric codes itself: `hasCaseEscalationEnvelopeFailure` (`src/cms/case-escalation/utils/caseEscalationEnvelope.ts`) treats `failure` **and** any status of 400 or above as a failure, leaves the genuinely-ambiguous `-1`/absent case as success so status-omitting endpoints keep working, and returns the server's own sentence for the toast. The read paths OR the same check into their error state so a rejected read shows an error instead of an empty list. Guarded by `caseEscalationEnvelope.test.ts`, seeded with the captured 401 envelope.
- **Prevention Rule:** `readEnvelopeStatus(...) !== "failure"` is not permission to claim a write succeeded — it is permission to proceed, and "unknown" is a real answer. Before toasting success, decide what the screen will do in each of the three outcomes and, when a numeric HTTP-style code would silently land in "unknown", promote it locally with a comment saying why the shared classifier does not. Apply the same test to reads: a rejected read whose payload is `null` is indistinguishable from "no records" once it has been through `normalizeToApiResponse`, so the envelope has to be checked before the empty-state copy is trusted. And the cheapest way to learn any of this is one anonymous request — the shape of an auth failure is observable without a token.
- **Example:**
  ```ts
  // WRONG - a 401 satisfies this, and the toast lies
  await saveMutation(payload).unwrap();
  addToast("success", t("saved"));

  // CORRECT - "unknown" is not "stored"
  const response = await saveMutation(payload).unwrap();
  if (hasCaseEscalationEnvelopeFailure(response)) {
    return { ok: false, reason: "request", message: readCaseEscalationFailureMessage(response) };
  }
  ```

### A nullable input field can still be required by the resolver - and a list row may be a SUMMARY, not a record

- **Date:** 2026-12-14
- **Mistake:** Two contract facts were read off the GraphQL schema and the sample
  document during the Case Escalation build, and both were wrong in ways no type
  check could see. (1) `CaseEscalationRuleLevelInput.msgId: String` is nullable, so
  the client treated the Email Template as optional and would let the admin save a
  level without one — the resolver answers `{ status: "-1", desc: "msgId must be a
  valid uuid for every level" }`. (2) The list was assumed to return one row per
  LEVEL, so the group summary counted levels from the list row; the API returns one
  row per CONFIGURATION (its level-0 row) and `totalRecords` counts configurations.
  The evidence for (2) was already in the captured sample — `totalRecords: 1` for a
  group whose by-id response carried four rows — and it was read as a truncated list.
- **Root Cause:** The schema models the SHAPE, not the business contract: a nullable
  field means "may be absent from the JSON", which is not "the operation will accept
  its absence". And a list projection is a different read model from a detail
  projection — the same entity can be summarised in one and complete in the other, so
  `totalRecords` counts whatever the list returns rows FOR.
- **Correct Behavior:** Both facts were established by running the operations against
  staging with a test configuration: the no-`msgId` save was attempted and refused
  (proving the rule, and proving it is the *only* thing missing), then a two-level
  configuration was saved, read back by id field-by-field, re-saved with one level to
  prove replace-all, and deleted. The client now blocks `msgId` locally
  (`empty_msgId`) and the list summary describes the row it actually holds instead of
  counting levels.
- **Prevention Rule:** Treat "nullable in the schema" as a statement about the
  transport only. Before shipping a form that lets a field be omitted, attempt the
  omit against the real endpoint with disposable data and read `desc`. And when one
  operation returns a collection of records while another returns the whole entity,
  assume the collection one is a SUMMARY until proven otherwise: check what
  `totalRecords` counts by comparing it with the detail call for the same id, and
  never derive per-parent counts from a list row. The cheapest proof is one throwaway
  record: create, inspect every field, change one thing, compare, delete.
- **Example:**
  ```
  WRONG  msgId: String  ->  "the template is optional"        -> save rejected by the resolver
  RIGHT  msgId: String  ->  schema says nullable; the probe says required -> block it in the form

  WRONG  list totalRecords = 1  ->  "this group has 1 level"  -> summary understates a 4-level config
  RIGHT  list totalRecords = 1  ->  "this scope has 1 configuration"; only GetById counts levels
  ```

### An object literal built in a render is not a dependency - it re-fires every effect it is keyed on

- **Date:** 2026-12-14
- **Mistake:** Adding the page sweep to Case Escalation, `useCaseEscalation` took the
  scope as an object (`{ typeId, sTypeId }`) built inline by the screen on every
  render. `loadGroups` was a `useCallback` over `[scope, triggerList]` and an effect
  called it on `[loadGroups]`, so every render produced a new `scope`, a new callback,
  and a new effect run - which loaded pages, set state, and rendered again. The tab
  hung. The component test caught it as a run that never finished; the production
  symptom would have been the same endless request loop.
- **Root Cause:** `useCallback`/`useEffect` compare dependencies by reference. An
  object literal created in a render body is a new reference every time, so a callback
  "depending on the scope" depends on nothing stable, and an effect keyed on that
  callback re-fires forever. Nothing warns: the dependency is spelled correctly, it
  just never compares equal.
- **Correct Behavior:** The hook now derives `scopeTypeId`/`scopeSubTypeId` strings and
  keys the callback and the effect on those, so it re-runs exactly when the pair
  changes. This is the same failure family as "`t` from useTranslation is a new
  function every render" - the rule is about identity, not about React.
- **Prevention Rule:** Never put an object, array or inline function in a dependency
  array. Derive primitives from props/state first and depend on those, or memoise the
  object at its source. When a hook takes a small value object, destructure it to
  primitives inside the hook and treat the object as an input, not as a dependency.
  Recognise the symptom as a HANG rather than a wrong value: a test that never
  finishes, or a network tab with an unbounded loop of identical requests, is usually
  an unstable dependency and not a slow backend.
- **Example:**
  ```tsx
  // WRONG - a new object every render, so the effect re-fires forever
  const scope = typeId && sTypeId ? { typeId, sTypeId } : null;
  const load = useCallback(async () => { /* ...uses scope... */ }, [scope]);
  useEffect(() => { void load(); }, [load]);

  // RIGHT - primitives compare by value
  const scopeTypeId = scope?.typeId ?? "";
  const scopeSubTypeId = scope?.sTypeId ?? "";
  const load = useCallback(async () => { /* uses the two strings */ }, [scopeTypeId, scopeSubTypeId]);
  useEffect(() => { void load(); }, [load]);
  ```
### Setting a nested key through a path that "creates missing objects" destroys a leaf that was there

- **Date:** 2026-12-14
- **Mistake:** Reworking the Case Escalation i18n block, a helper wrote new keys by walking
  a dotted path and creating an object wherever it found something that was not one. Adding
  `list.empty.page` therefore replaced the STRING `list.empty` ("No configuration exists for
  this case type and sub-type yet.") with `{ page: … }`, and the screen fell back to
  rendering the raw key. The edit reported success for all three catalogs, because every
  assertion it made was about the keys it ADDED.
- **Root Cause:** The helper's contract was "create the shape I want", which silently means
  "overwrite whatever is in the way". A JSON key can be either a string or a container, so a
  path segment that is legal in one depth is destructive in another, and nothing in the
  operation distinguishes "absent" from "present with an incompatible type". The assertions
  were one-directional (new keys exist) with no statement about old keys surviving.
- **Correct Behavior:** Build the sub-object explicitly (`block.list.empty = { title, page,
  hint }`), assert afterwards that each of the three sentences is a non-empty STRING, and
  assert a list of ~70 untouched keys still resolves. That cross-check is now the standing
  verification for this catalog: used-but-missing, defined-but-unused, and per-language
  parity, all in one run.
- **Prevention Rule:** A path-writing helper that "creates what is missing" is a
  destructive operation on every leaf it passes through. Before using one on structured
  data, list what currently occupies each intermediate segment; if any is a leaf, replace
  it deliberately and say so. After ANY programmatic edit of a catalog or config, verify in
  three directions in the same run: the new keys resolve, the OLD keys still resolve, and
  every language has the same key set. An edit that only proves it added something proves
  nothing about what it removed.
- **Example:**
  ```js
  // WRONG - silently turns the string "No configuration…" into { page: "…" }
  const setPath = (target, path, value) => {
    let cursor = target;
    for (const key of path.split(".").slice(0, -1)) {
      if (!cursor[key] || typeof cursor[key] !== "object") cursor[key] = {};  // clobbers leaves
      cursor = cursor[key];
    }
  };
  setPath(block, "list.empty.page", "This page has no configurations.");

  // RIGHT - build the leaf object in one place, then prove both directions
  block.list.empty = { title, page, hint };
  for (const key of ["title", "page", "hint"]) {
    if (typeof rebuilt.list.empty[key] !== "string") throw new Error(`list.empty.${key} lost`);
  }
  for (const key of mustRemain) if (getPath(rebuilt, key) === undefined) throw new Error(`lost ${key}`);
  ```

### A reset guarded by an "already done" marker never runs again

- **Date:** 2026-12-14
- **Mistake:** "Discard changes" on an open escalation configuration did nothing. The screen
  called `refetchDetail()`, which re-read the group, but the hook's seed effect opened with
  `if (seededGroupIdRef.current === selectedGroupId) return;` - the group was already marked
  as seeded, so the refreshed rules never reached the draft and the admin's edits stayed on
  screen after they had confirmed discarding them.
- **Root Cause:** The marker exists for a good reason (a background refetch must not
  overwrite what the user is typing), and it answers "has this group been seeded?", not "is
  the current draft the seeded one?". Every explicit reset therefore has an invisible
  precondition - clear the marker - that the calling code had no way to know about. A guard
  whose purpose is to SUPPRESS a behaviour must not be the only thing standing between a
  feature and that behaviour.
- **Correct Behavior:** The hook owns a `discardDraft()` that clears the marker and re-seeds
  (or resets a new draft), so "throw my changes away" is one call and its precondition lives
  with the guard. The screen calls that instead of a plain refetch.
- **Prevention Rule:** When a "do not overwrite the user's work" guard exists, the deliberate
  overwrite path must be an exported operation that clears the guard, not a caller-side
  refetch that happens to look equivalent. State the precondition in the operation's own
  comment. And when a UI action's only visible effect is "reload the data", prove it by
  asserting the RESULT (the value in the field changed back), never that the request was
  sent - a refetch that returns the same payload changes nothing a user can see.
- **Example:**
  ```ts
  // WRONG - the seed guard swallows it; the edits stay on screen
  const discard = () => refetchDetail();

  // RIGHT - the precondition (the seed marker) is cleared where the guard lives
  const discardDraft = useCallback(async () => {
    if (!selectedGroupId) { startNewConfiguration(); return; }
    seededGroupIdRef.current = null;                 // allow the seed to run again
    const refreshed = await detailQuery.refetch();
    const seeded = mapCaseEscalationToDraft(mapCaseEscalationResponse(refreshed.data?.data));
    setLevels(seeded);
    setOriginal(seeded);
    seededGroupIdRef.current = selectedGroupId;
  }, [detailQuery, selectedGroupId, startNewConfiguration]);
  ```

### `Modal` wraps its children, so a layout class on the modal surface styles the wrapper

- **Date:** 2026-12-14
- **Mistake:** Making the escalation editor a dialog with a pinned footer, the class
  `flex max-h-[85vh] flex-col overflow-hidden` was put on `Modal`'s `className`. The result was
  a modal whose content was clipped and whose Save button was unreachable: the visible output
  looked like a CSS mistake, twice, across two attempts.
- **Root Cause:** `Modal` renders `<div className={contentClasses + className}>{children}</div>`
  - and then `<div>{children}</div>` inside it. The flex container therefore had exactly ONE
  child (that inner wrapper), so "header / scroll area / footer" were not flex items at all;
  the children simply stacked inside a height-capped box with `overflow: hidden`.
- **Correct Behavior:** Put the column layout on the component's OWN root element rendered
  inside the modal (`<div className="flex max-h-[85vh] flex-col">`), and keep `Modal`'s
  className for the surface (width, padding, rounding). Verified by screenshot: the footer
  is visible while the rules scroll.
- **Prevention Rule:** Before styling a shared dialog's `className`, open the component and
  read what it puts around `children`. A layout prop handed to a wrapper that adds an element
  of its own describes that wrapper, not your markup. The check that catches it costs one
  screenshot with the content taller than the cap - and a "flexbox is not working" symptom in
  a wrapper component should be read as "there is an extra element in between", not as a
  Tailwind problem.
### `innerText` is not what the user sees — a CSS-hidden string still counts as text

- **Date:** 2026-12-15
- **Mistake:** Verifying that the escalation subject shows a placeholder's LABEL rather than its
  `{{key}}`, the check was `expect(!body.innerText.includes("{{case.id}}"))`. It came back
  `false` (the token was "there"), which reads as "the feature does not work". It does work:
  the screenshots show a chip reading "เลขที่เคส". The token text is in the DOM by design -
  the badge hides it with `font-size: 0` and paints `attr(data-label)` in `::before` - and
  `innerText` includes text hidden that way, because the element is still rendered.
- **Root Cause:** `innerText` respects *display/visibility*, not *size*. Text shrunk to zero is
  invisible to a person and perfectly visible to `innerText`. The assertion therefore measured
  the document, not the screen, while claiming to measure the screen - and it would have
  reported the opposite defect had I trusted it. The same run also produced a false negative
  from `getByRole("button", { name: /^(ดู|View)$/ })`: an anchored pattern failed because the
  accessible name includes the icon's contribution and surrounding whitespace, so the locator,
  not the UI, was wrong.
- **Correct Behavior:** Measure the PAINT. For the badge that is `getComputedStyle(node).fontSize
  === "0px"` plus `getComputedStyle(node, "::before").content === '"<label>"'` - both confirmed
  on the real page - and a screenshot for the final word. For the preview panel, scope the text
  query to that dialog's own subtree instead of `body`, since the dialog is rendered inside the
  editor and the editor's own token is on the page too.
- **Prevention Rule:** A "the user must not see this" requirement cannot be verified against
  text content; it needs the computed style of the element that hides it, or a screenshot.
  Likewise, scope text assertions to the subtree the claim is about - `body.innerText` in a
  screen with stacked modals mixes every layer together, so a bare `not.toContain` is a
  statement about the whole page, not about the panel under test. When a check contradicts
  what a screenshot plainly shows, the check is the suspect.
### `focus()` scrolls the container it is called in, and `position: fixed` is not clipped by a dialog

- **Date:** 2026-12-15
- **Mistake:** Two defects in one dropdown, both invisible to every test and to the type
  checker. (1) The picker opened with a line of text half-covered at its top edge: the
  browser had scrolled the list itself by 21px on open, pushing the focused search box
  20px ABOVE the list's top boundary (measured: listbox y=468.67, input y=448.67,
  `scrollTop: 21`). (2) The same picker was rendered with `onModal`, i.e. IN FLOW, so
  opening it inside the edit dialog made the dialog grow - the client asked for it to stop.
- **Root Cause:** (1) `element.focus()` performs a scroll-into-view of the focused element
  inside its nearest scrollable ancestor, and here the search box lives at the top of the
  very list that scrolls - the call moved the thing it was trying to reveal. (2) An
  in-flow list is a layout change by definition; only an out-of-flow one can appear without
  resizing its container. And `position: absolute` is not the answer either, because an
  absolutely positioned list inside a dialog's scroll box is clipped by it.
- **Correct Behavior:** `focus({ preventScroll: true })` (plus a `sticky top-0` wrapper
  around the search box, so later scrolling cannot move it), and a third placement mode -
  `position: fixed` at coordinates measured from the trigger with the existing
  `computePanelPlacement`, re-measured on scroll/resize. Verified by measurement, not by
  eye: the dialog's height before and while open is identical (755.640625px both),
  `scrollTop` is 0 on open, and the search box is fully inside the panel.
- **Prevention Rule:** Any `focus()` inside a scrollable area is a layout operation; pass
  `preventScroll` unless the scroll is wanted. And when a popup must not disturb the
  surface it opens over, it has to leave the flow entirely - decide between `fixed` +
  measurement and in-flow deliberately, never by default, and prove it by comparing the
  container's height before and after opening (`getBoundingClientRect().height`), not by
  looking at a screenshot.
- **Example:**
  ```tsx
  // WRONG - scrolls the list, so the search box ends up above the panel's top edge
  searchInputRef.current?.focus();

  // RIGHT - reveal without moving, and pin the search box so later scrolling cannot hide it
  searchInputRef.current?.focus({ preventScroll: true });
  // ...and the list: style={{ position: "fixed", top, left, width, maxHeight }}
  ```
### Re-serialising a file you meant to extend rewrites it — line endings are content

- **Date:** 2026-12-15
- **Mistake:** Adding a 74-line `settings.email.*` block to `public/i18n/{en,th,cn}.json` was
  written as `JSON.stringify(catalog, null, 2)` and written back. The copy landed correctly and
  `JSON.parse` accepted every file — but `en.json` is stored with MIXED line endings (6,571 CRLF
  lines among 6,777), so normalising the whole document produced `13,564 changed lines` for a
  74-line addition: an unreviewable diff that collides with every other branch touching the file.
  The script reported success; the read-back check resolved all 39 new keys; only `git diff --stat`
  showed the damage.
- **Root Cause:** "Parse the document, edit the object, serialise the document" treats the file as
  data. It is also a byte sequence, and its formatting (indentation style, line endings, key order,
  trailing newline) belongs to whoever wrote it — not to the serializer. `JSON.parse` cannot see
  the difference, so every check that reads the file *through the parser* passes on a file that was
  rewritten end to end. Same family as "a JSON catalog edited through a shell quoting layer is
  corrupted, not edited", one layer down: the JSON is valid and the bytes are still wrong.
- **Correct Behavior:** Insert TEXT at anchors, and leave every other byte alone: find two unique
  anchors (the line above the insertion and the next sibling key), splice in the new text using the
  file's OWN line ending (`text.includes("\r\n") ? "\r\n" : "\n"` — detect per file, never
  assume), assert each anchor occurs exactly once, `JSON.parse` the result, then write. Then check
  `git diff --stat`: an addition must show as additions.
- **Prevention Rule:** Never re-serialise a file you were asked to extend. Splice text at a unique
  anchor, preserve the file's own line endings and indentation, and treat `git diff --stat` as part
  of the verification — "the parser accepted it" and "the new keys resolve" are both compatible
  with a whole-file rewrite, so neither is evidence that the diff is reviewable. The same rule
  applies to YAML, XML, `.env` files and generated code.
- **Example:**
  ```js
  // WRONG - valid JSON, 6,747 lines rewritten for a 74-line addition
  writeFileSync(path, JSON.stringify(catalog, null, 2));

  // CORRECT - splice at unique anchors, with the file's own line ending
  const eol = original.includes("\r\n") ? "\r\n" : "\n";
  const next = replaceOnceRegex(original, /^( {4}"shell": \{)/m,
    anchor => `    "email": ${block},${eol}${anchor}`, "email block");
  JSON.parse(next);
  writeFileSync(path, next, "utf8");
  ```

### A hand-written key path is a claim — only resolving it through the real catalog proves it

- **Date:** 2026-12-15
- **Mistake:** The Email settings block was added to the catalogs one level too shallow —
  `settings.email.host.label` where every screen asks for `settings.email.field.host.label`. All
  nine component and hook tests in that folder still passed, because they mock `useTranslation` as
  `t: key => key` and assert the KEY string; the settings page would have rendered
  `settings.email.field.host.label` as a visible label in production. A catalog coverage test caught
  it on its first run (and then caught a second thing: a template-built prefix
  `settings.assignment.allocation.` that needed a concrete-key family list).
- **Root Cause:** With `t` mocked to echo its input, a component test proves the call site — never
  the catalog. The nesting depth of a key is exactly the part a reader cannot verify by looking:
  `email.host.label` and `email.field.host.label` differ by four characters and both "read right".
- **Correct Behavior:** Keep a per-feature coverage test that reads the REAL `public/i18n/*.json`
  files, scans the feature folder for dotted key literals (including constants, not just `t("…")`),
  and asserts every one resolves to a string in all three languages — plus a parity assertion that
  every `settings.*` path in `en` also exists in `th` and `cn`, and a `DYNAMIC_KEY_FAMILIES` map
  naming the concrete keys behind any template-built prefix.
- **Prevention Rule:** Any surface whose value is entirely catalog copy needs a test that resolves
  its keys through the real files; a key-echoing `t` mock is not verification, and "the labels look
  right in the test output" means the test is printing keys. When adding a block, write the key
  paths down as the contract FIRST (they are decisions, not implementation detail) and let the
  coverage test prove the file matches.

### React 19 delegates `onBlur` to `focusout`, so a dispatched `blur` never runs the handler

- **Date:** 2026-12-15
- **Mistake:** Two tests for a commit-on-blur port field dispatched
  `new FocusEvent("blur", { bubbles: true })` and asserted the committed value. Both failed with
  the field still showing its previous value — which reads as "the clamp logic is broken" — while
  the component was correct. A third test in the same file (`checked` bound from props) passed,
  which made the failure look like a logic bug in one handler.
- **Root Cause:** React attaches its `onBlur` listener to the bubbling `focusout` event, not to the
  non-bubbling `blur` event. A synthetic `blur` therefore never reaches React's delegated listener:
  the handler is simply not called, and the assertion fails for a reason that has nothing to do with
  the code under test. (In jsdom there is no real focus transition to produce `focusout` for you.)
- **Correct Behavior:** Dispatch `new FocusEvent("focusout", { bubbles: true })` — the event React
  actually listens for — and keep a `blur(element)` helper in the test file so the next
  commit-on-blur field reuses it.
- **Prevention Rule:** When a test dispatches a DOM event that React delegates (`onChange` →
  `input`, `onBlur` → `focusout`, `onFocus` → `focusin`, `onKeyDown` → `keydown`), dispatch the
  event React listens for, not the one the prop is named after. And when a handler-based assertion
  fails, check whether the handler ran at all (spy on it) before suspecting its logic — a test that
  never reaches the code under test is indistinguishable from a bug in it.

### An introspection printer that flattens `NON_NULL` invents an optional field

- **Date:** 2026-12-17
- **Mistake:** The contract for the Email integration input was read with a hand-written
  introspection printer of the form
  `${field.type.name ?? field.type.ofType?.name}`. It printed `password: String`, so the client
  treated the password as optional and omitted the key whenever the field was blank — "leave blank
  to keep the stored password". The first authenticated write proved otherwise:
  `Field "password" of required type "String!" was not provided.` Every save from the new screen
  would have failed, and the failure would have looked like a backend bug because the client's own
  comment said the field was optional.
- **Root Cause:** In GraphQL introspection a required field is `{ kind: "NON_NULL", ofType: {
  name: "String" } }` — the scalar name lives one level DOWN, and the wrapper carries the `!`. The
  printer's `??` fallback therefore resolved through the wrapper and silently dropped it. The output
  looked like a complete type listing, which is exactly why nobody re-checked it: a schema dump is
  read as authoritative, and this one had lost the only information that mattered.
- **Correct Behavior:** Render the wrapper explicitly:
  `kind === "NON_NULL" ? `${ofType.name}!` : kind === "LIST" ? `[${ofType.name}]` : name`, and
  confirm against a real call — an actual write with the suspect field omitted, which answers with
  the field name and its required type in one line.
- **Prevention Rule:** Any tool that prints a remote schema must print nullability and list
  wrappers, not just the underlying name; `name ?? ofType.name` on a GraphQL type ref is a bug, not
  a fallback. And when a field's required-ness decides client behaviour (omit vs require), spend one
  real request proving it: a schema dump that flattens wrappers is indistinguishable from one that
  does not. Same family as "a validator that disagrees with the code it validates manufactures
  defects" — here the probe manufactured an optional field.

### An empty string is not a value in a GraphQL input — the mapper removes it before the server sees it

- **Date:** 2026-12-17
- **Mistake:** The Email settings form validated `host`, `port`, `fromEmail` and `password` but not
  `username`, on the reasoning that a blank username is harmless. It is not: `username` is
  `String!` and `buildGraphQLQuery` strips `""` from `variables.input`, so a blank username removed
  the field entirely and the mutation was rejected at the schema layer — a failure attributed to the
  server for a field the form had decided to allow empty.
- **Root Cause:** Two layers of "absent" that look identical to a UI and are not identical to a
  server. An empty string survives the browser, the RTK mutation and the JSON body, then disappears
  in the mapper (`cleanedInput` drops `undefined`, `null` and `""` unless the endpoint lists the key
  in `preserveInputFields`). Anything that is `String!` and empty therefore arrives as *missing*.
- **Correct Behavior:** Every required input is validated non-empty in the form, whatever its
  business meaning — the mapper's cleaning makes "empty" and "not supplied" the same thing on the
  wire. Where an empty string genuinely means "clear this value", exempt the key with
  `preserveInputFields` and say so at the endpoint, not at the call site.
- **Prevention Rule:** Before shipping a form for a GraphQL mutation, list every `String!`/`Int!`
  field of the input type and confirm the form refuses to submit it empty; a field the user may
  leave blank on a required input is a save that fails for a reason no error message on screen
  explains. Same family as "GraphQL input types are strict at EVERY nesting level" — that lesson is
  about extra keys, this one about *missing* required keys, and both are invisible to `tsc`.

### A checker that reads source TEXT cannot see a value built by indirection — and it reports the gap as a malformed entry

- **Date:** 2026-12-17
- **Mistake:** The four Message History mappings in
  `src/cms/store/api/graphql/caseMessageHistoryQueries.ts` were written with the outbound pair
  built as `{ ...GET_CASE_MESSAGE_INBOUND_LIST_QUERY, operationName: "GetCaseMessageOutboundList" }`.
  `npx tsc -b` was clean and the six mapping tests passed, but
  `node scripts/validate-gql-map.mjs` reported **33** failures instead of the 31 baseline, two of
  them the new file's own:
  `GET /case/message-outbound -> ?.GetCaseMessageOutboundList — entry has no operationName/root`.
  The entries were correct; the CHECKER could not read them. It parses those files as text with a
  regex, and a spread is not a literal, so `root`/`operationName`/`fields` were simply absent from
  its view — which it then reported as a malformed entry, not as "unchecked".
- **Root Cause:** Two hand-written artifacts met: the mapping file and the script that validates it.
  The script models the file's SHAPE (literal `key: { operationName: …, root: … }`) because that is
  what every sibling file looks like. Introducing a refactor that is idiomatic in TypeScript —
  spread the shared sibling — changed the file's shape without changing its meaning, and the check
  silently stopped covering it. Nothing failed loudly at the type level, because the value is
  correct at runtime.
- **Correct Behavior:** Write every entry the checker must see as a full literal, and say why in a
  comment next to it ("this duplication is the price of being validated at all"). Re-run the
  validator and compare against a same-host baseline: 350 entries, 31 failures, none in the new
  file.
- **Prevention Rule:** When a validator reads an artifact as TEXT, that artifact's syntax IS its
  contract — a spread, a helper-built constant, a computed key or a template string all become
  invisible, and an invisible entry is reported as broken rather than as skipped. So: keep the
  validated shape literal, comment the duplication as deliberate, and treat "a validator suddenly
  complains about the file I just added" as "my file is outside its model" before treating it as a
  real defect. The same reasoning explains the sibling lesson on this page about calibrating a
  validator against known-good entries: a checker's negative result is a claim about the checker
  until the artifact's shape is confirmed to be one it can read.

### A shared component's breakpoints belong to the layout it was written for, not to the app

- **Date:** 2026-12-18
- **Mistake:** The Message History list reused the shared `Pagination`
  (`src/core/components/crud/Pagination`), which is correct on a full-width page. Inside this
  feature's ~22rem list pane the browser showed a broken footer: that component's own layout switch
  is `className="xl:flex items-center justify-between"`, so below `xl` it renders as three stacked
  blocks with their own margins, and both of its controls are `h-11` (half a row of email).
  Nothing failed: `tsc`, ESLint and 2013 unit tests were green, because a Tailwind breakpoint is a
  string.
- **Root Cause:** "Reuse the existing component" is the right default, but a responsive component
  encodes the AUTHOR's container assumption. `xl` is sensible for a page and absurd for a 22rem
  column; the component is not wrong, it was simply built for a different width. jsdom cannot see
  any of this — no CSS engine, no layout — so the defect is invisible to the whole test suite and
  appears only when a person opens the screen.
- **Correct Behavior:** Build the footer for the container it will live in (one row at every width,
  numbered pages and the page-size control only from `sm` up, previous / "Page 2 of 4" / next
  below that), keep pagination server-side, and leave the shared component untouched for the pages
  that suit it.
- **Prevention Rule:** Before reusing a shared responsive component inside a NARROW container
  (side panel, modal pane, card, column), read its breakpoints and its fixed sizes and ask whether
  the container can ever reach them. A component whose layout switches at `xl` inside a 22rem pane
  is a component that will look broken, and no unit test will say so — this is one of the few
  cases where "look at it in a browser" is the only verification that counts. Either build the
  narrow variant locally or raise the shared component's breakpoints deliberately, in a change
  that reviews every one of its call sites.

### A dev server can serve an EMPTY module for a file that is fine on disk

- **Date:** 2026-12-18
- **Mistake:** Editing `CaseDetailView.tsx` repeatedly through `Set-Content` + `Move-Item` (and one
  `Copy-Item` backup/restore cycle during a falsification run), the running Vite server began
  serving the module as **175 bytes** whose sourcemap said `sourcesContent: [""]` — an empty
  transform. The browser reported `Uncaught SyntaxError: The requested module
  '/src/cms/components/case/CaseDetailView.tsx?t=…' does not provide an export named 'default'`.
  The file on disk was 93,440 bytes with `export default function CaseDetailView` on line 266, and
  `npx tsc -b` was clean — the source had never been wrong.
- **Root Cause:** A non-atomic write leaves a window in which the file exists at zero length, and
  the dev server read it in that window and CACHED the transform. Every later request answered from
  that cache with HTTP 200 and no server-side error, so nothing in the terminal looked wrong. Two
  things made it sticky: rewriting the SAME bytes (an atomic rename of identical content, then a
  plain touch) did **not** invalidate the cached node — it took a real content change; and the
  browser had already failed to import the module, so it never asked again in a way that forced a
  re-transform.
- **Correct Behavior:** Ask the dev server what it is actually serving before touching the source:
  request the module over HTTP and compare its size with the file on disk (and grep for
  `sourcesContent":[""]`). Then force a CONTENT change — append a temporary line, save, confirm the
  served module now contains the export, and remove the line again; the served size must grow by
  roughly the source map's worth. The repo ends up byte-identical (`git diff` empty), which is the
  proof the fix was the cache and not the code.
- **Prevention Rule:** "The browser says the module has no export X" is a claim about the SERVER
  until the served bytes are compared with the disk bytes — a stale transform looks exactly like a
  source defect and no type-check, lint or test can see it. Two habits follow: write files
  atomically (temp file + rename, never a truncate-then-write) when a dev server is watching, and
  when a module mysteriously breaks after an edit, probe `http://localhost:<port>/<path>` first.
  A zero-byte served module for a file that is clearly non-empty on disk is the signature.
- **Note on a legitimate zero-byte module:** `src/cms/types/caseMessage.ts` also serves 0 bytes,
  and that is CORRECT — it declares only `interface`/`type`, so type-stripping leaves nothing.
  The test is not "size is zero", it is "size is zero for a file that has runtime code".




### "Fill the container" is a layout decision, not the tidy default

- **Date:** 2026-12-18
- **Mistake:** Requirement 7 (independent pane heights in the case modal) was implemented by making
  both panes `h-full` inside a stretching grid, on the reasoning that a fixed-height dialog wants its
  columns filled. The user's screenshot showed the consequence: a one-row email list drawn as tall as
  its detail pane with a large empty area under the row. Third pass on the same requirement.
- **Root Cause:** Equal-height columns look deliberate in a screenshot and are the browser's default
  (`align-items: stretch`), so "fill the dialog" felt like the tidy choice — but the requirement was
  about the two boxes being independent, and filling is the opposite of independent. The earlier fix
  had already introduced `items-start` for the PAGE and deliberately removed it for the modal, so the
  same component held two contradictory height policies side by side, and only one of them had been
  looked at in a browser.
- **Correct Behavior:** `md:items-start` + a per-pane cap in BOTH layouts, with the modal cap derived
  from the dialog's own height (`max-h-[calc(85vh-10rem)]`, chrome subtracted) because a percentage
  cap resolves against a content-sized grid row. Verified by measuring in the running app: 182px vs
  605px with a short list, 605px vs 302px with a long one, and each scrollbar appearing only in the
  pane that needs it.
- **Prevention Rule:** When a requirement says two regions must be independent, no shared container
  may give them one size — check the alignment rule (`items-*`, `align-self`, `h-full`) before writing
  any other CSS, and write the cap per pane. If the same component serves two contexts, they get the
  SAME height policy unless there is a measured reason otherwise; two policies is how a fixed one
  comes back. And measure with a short AND a tall content case: one screenshot of one state proves
  nothing about which box is driving the height.

### A hook added to a page breaks the tests that live NEXT TO THE PAGE, not the ones next to the component

- **Date:** 2026-12-18
- **Mistake:** Adding the send-permission check to `src/cms/pages/Case/MessageHistory.tsx` (one
  `usePermissions()` call), the whole `src/cms/components/message-history` suite was run and passed -
  223 tests green. The FULL suite then failed 6 of 6 tests in
  `src/cms/pages/Case/MessageHistory.test.tsx`, all with `useAuth must be used within an
  AuthProvider`, because `usePermissions` reads the auth context that page test does not mount.
  Exactly the same failure had already been predicted and fixed for `MessageHistoryEntryPoints.test.tsx`
  in the same change - the file that was looked at, and not the one that was not.
- **Root Cause:** the test run was scoped to the folder that was edited. A page's test sits beside
  the PAGE (`src/cms/pages/**`), and a component's consumers' tests sit beside each consumer, so a
  folder-scoped run proves only that the folder agrees with itself. `grep` finds consumers; a path
  filter does not.
- **Correct Behavior:** list every file that renders the changed module
  (`grep -rl "<ComponentName\|from \"@/cms/pages/…\"" src`) and give each of their test files the
  provider or a mock, in the same change. Here: one `vi.mock("@/core/hooks/usePermissions", …)`
  returning `hasPermission: () => false`, with a comment saying the permission rule is asserted in
  `MessageHistoryEntryPoints.test.tsx`.
- **Prevention Rule:** when a component or page gains a hook that reads shared state (RTK, auth,
  a context), the verification is `npx vitest run` over the WHOLE suite, never over the edited
  folder - or, if the run must be scoped, scope it by CONSUMERS (grep for the import) rather than by
  path. A folder-scoped green run after adding a provider-dependent hook is not evidence; it is a
  run that excluded the files most likely to break.
- **Example:**
  ```text
  WRONG  npx vitest run src/cms/components/message-history   -> 223/223 green, ship it
  RIGHT  npx vitest run                                     -> 6 failed in
         src/cms/pages/Case/MessageHistory.test.tsx (useAuth must be used within an AuthProvider)
         fix: vi.mock("@/core/hooks/usePermissions", () => ({ usePermissions: () => ({ hasPermission: () => false }) }))
  ```

### A DOM serializer writes the format it chooses — assert the normalised value, not the string you passed

- **Date:** 2026-12-22
- **Mistake:** Adding palette colour to the Rich Text Editor, the round-trip test asserted
  `style="color: #b91c1c"` and saw `style="color: rgb(185, 28, 28); background-color: rgb(254, 240, 138);"`.
  The browser (and jsdom) serializes CSS colour properties to `rgb()`, so the stored HTML is not
  the style string `renderHTML` supplied. In the same run a `<span style="color: #ff0000; font-size: 16px">`
  round-tripped as a bare `<span>red</span>`: Tiptap's `TextStyle` parses ANY `span[style]`, and when
  every global attribute parser returns `null` the mark still exists with all-null attributes.
- **Root Cause:** Both are DOM-level behaviour the component's own code never sees. `getHTML()` goes
  through the DOM serializer, which re-serializes `style`; and a mark's parse rule is independent of
  whether its attributes accept the element. The type check, the unit test and the passed-in colour
  value all agreed while the actual output disagreed.
- **Correct Behavior:** `richTextColors.ts` accepts hex and opaque `rgb()`/`rgba()` as the same palette
  colour and normalises both to the palette hex; the round-trip test asserts through that reader
  rather than by substring. `TextStyle` was extended with a `parseHTML` rule that returns `false`
  unless the span carries at least one accepted palette colour, so rejected spans disappear instead
  of leaving an empty wrapper.
- **Prevention Rule:** When a library serialises through the DOM (HTML strings, style attributes,
  data attributes), the browser's serialisation is the contract — verify the output through the same
  normalising reader the app uses, not by matching the string passed into `renderHTML`. For marks or
  wrappers whose attributes are optional, make the parse rule reject an element that yields no
  accepted attribute; otherwise the serializer emits an empty wrapper around content that looks fine.
  A real-browser check (not jsdom alone) is what tells you what gets stored.
- **Example:**
  ```text
  WRONG  expect(roundTrip('<p><span style="color: #b91c1c">x</span></p>'))
           .toContain("color: #b91c1c");                         -> actual: color: rgb(185, 28, 28)
  RIGHT  readRichTextSpanStyle(span.getAttribute("style")).color === "#b91c1c"
  RIGHT  parse rule returns false for a span with no palette colour  -> <p>red</p>, not <p><span>red</span></p>
  ```

### A popover placed only by an effect paints its first frame at the default coordinates

- **Date:** 2026-12-22
- **Mistake:** The first browser measurement of the new colour palette reported its `position: fixed`
  panel at `(top: 8, left: 8)` — the viewport corner — while the trigger was at `left: 849`. The panel
  was rendered with the initial `useState` coordinate and the anchoring `useEffect` ran after that
  render; a fast probe caught the pre-effect frame (and a user would have seen it jump).
- **Root Cause:** Measuring the trigger and calling `setPanelPosition` inside a passive effect is one
  commit later than the render that first shows the panel. The dialog was visible before the
  measurement landed.
- **Correct Behavior:** Measure in the click handler before `setIsOpen(true)` (guarded by a stable
  `useCallback`), keep the effect only for scroll/resize repositioning. Re-measured in Chromium:
  dialog `top: 77, left: 849` directly below the trigger at `top: 39..71, left: 849`.
- **Prevention Rule:** Any positioned popover whose coordinates come from a DOM measurement computes
  them in the event that opens it (or in `useLayoutEffect`), never only in a passive `useEffect` —
  otherwise the first painted frame is at the default. Prove it with a real-browser measurement of
  both rects; jsdom has no layout and will happily report the default coordinates as correct.
- **Example:**
  ```tsx
  // WRONG - first frame renders the panel at the default corner, then jumps
  useEffect(() => { if (isOpen) readPosition(); }, [isOpen]);
  // RIGHT - measure before the opening render, keep effect for scroll/resize
  onClick={() => { readPosition(); setIsOpen(true); }}
  ```
### `readEnvelopeStatus` tokens are asymmetric: string `"-1"` is a failure, number `-1` is unknown
- **Date:** 2026-12-23
- **Mistake:** Writing the tests for the new SLA pause/resume outcome helper from the
  `apiResponseStatus.ts` comment, I asserted `{status:"-1"} → ok` and `{status:"failure"} → failed`.
  Both failed: `FAILURE_TOKENS` contains the STRING `"-1"` (a conclusive failure) and does NOT contain
  `"failure"` (so it reads as unknown); only the NUMBER `-1` is deliberately unknown because
  `normalizeToApiResponse` substitutes it when the server omits `status`.
- **Root Cause:** The comment explains the number -1 case, so the string spelling was assumed to share
  it. Two code paths sit a few lines apart (typeof number vs string token array), and the test table
  was written from the prose instead of the branches.
- **Correct Behavior:** `readSlaMutationOutcome` composes `readEnvelopeStatus` with a numeric >= 400
  promotion (so `"401"` fails); tests pin `{status:"-1"} → failed`, `{status: -1} → ok`,
  `{status:"failed"} → failed`.
- **Prevention Rule:** Never write a shared classifier's expectations from its comment — read the
  branch (`typeof` / token arrays) and encode string and number spellings as separate cases. A failing
  table case is usually the comment losing to the code.
- **Example:**
  ```ts
  readEnvelopeStatus(-1 as number)   // "unknown" (the omission substitute)
  readEnvelopeStatus("-1" as string) // "failure" (a real BFF failure code)
  readEnvelopeStatus("failure")      // "unknown" (not in FAILURE_TOKENS)
  readEnvelopeStatus("failed")       // "failure"
  ```

### A fixed-height connector line cannot survive extra row content — overlay on the line and let it stretch
- **Date:** 2026-12-23
- **Mistake:** The first Option D pass put the paused chip + Pause/Resume button into the SOP step's
  text column and added a second "SLA paused" badge beside the "Paused 4d 20h" chip. The vertical
  unit stepper's row grew from the right column while the connector stayed `h-20`, so the line
  stopped before the next circle (same for the mobile case stepper's `h-13`). On the desktop
  stepper the step titles sat at different heights; the chip also duplicated the state.
- **Root Cause:** A fixed-height absolutely-positioned connector assumes the row is never taller
  than circle + line; any content added in another column invalidates that. The title top margin
  was varied per step (mt-6/mt-14/mt-24) instead of one band. Two labels ("Paused N" and
  "SLA paused") described the same state.
- **Correct Behavior:** connectors stretch (`flex-1 min-h-*` with the row `items-stretch`; mobile
  `top-8 bottom-0` + row `pb-3` instead of `space-y`); paused chip + controls render as one centered
  stack overlaying the connector (like Overdue/TimeBadge); the plain "SLA paused" badge is dropped
  when the chip is visible; desktop step titles share one top margin when any overlay band exists;
  the chip's paused chip copies the Button size classes (`ring-1` not `border`) so its measured
  height equals the row's buttons (28px for xxs).
- **Prevention Rule:** Before adding content inside a stepper row, read whether the connector has
  a fixed height; make it stretch first. Put row-state markers on the connector as one overlay
  stack and never render two labels for the same state. Verify layout by measured rects
  (connector bottom == next circle top; all step titles share one top) in a real browser — jsdom
  cannot see any of it.
- **Example:**
  ```tsx
  // WRONG - fixed line + per-step margin + duplicate badge
  <div className="h-20 ..." /> ... mt-6 vs mt-24 ...
  <span>Paused 4d 20h</span> <span>SLA paused</span>

  // RIGHT - stretch the line, overlay one stack, reserve one margin band for all titles
  <div className="flex-1 min-h-20 ... self-stretch"> ...overlay stack... </div>
  {!hasPausedChip && <SlaPauseToggleButton ... />}
  const textTopClass = desktopReservesOverlayBand ? "mt-24" : "mt-6";
  ```

### Tailwind v4 `translate` creates a containing block for `position: fixed` — a dialog inside a translated overlay becomes a tiny unreadable box
- **Date:** 2026-12-23
- **Mistake:** After the Option D follow-up, pressing Pause/Resume SLA on the Case SOP opened the
  confirmation dialog as a clipped, illegible column between two steps. Measured in Chromium:
  `.modal` rect `[890,76,145,107]`, card rect `[890,-82,130,408]` — while `getComputedStyle`
  reported `transform: none` on every ancestor. The overlay stack carried Tailwind
  `-translate-x-1/2` / `-translate-y-1/2`, which in v4 emits CSS `translate: -50%` (not `transform`),
  and `translate` also establishes a containing block for fixed descendants. The modal's
  `fixed inset-0` sized to the stack's 145x107 box.
- **Root Cause:** Centering overlays with `translate` made each stepper's overlay stack a
  containing block for any fixed-position descendant, including the confirmation `Modal`. The
  probe loop that searched ancestors checked only `transform`/`filter`, missing `translate`.
- **Correct Behavior:** Center layout WITHOUT translate: desktop junction stack
  `absolute top-1 left-0 w-0 flex flex-col items-center` (zero-width column, children overflow
  centred), vertical connector stack `absolute inset-0 flex flex-col items-center justify-center`.
  Keep the ConfirmationModal inline (no portal) so inside Radix dialogs (OfficerDataModal, picker)
  it stays within the dialog's focus trap / aria tree. Measured after: page `.modal`
  `[0,0,1920,889]` card `[736,357,448,176]`; inside a Radix Dialog `.modal` equals the dialog
  content box `[513,130,894,630]` card centred, confirm button is `elementFromPoint` hit.
- **Prevention Rule:** Never put a `position: fixed` element (modal, toast, dropdown) inside a
  Tailwind `translate-*` wrapper if it must cover the viewport. To center, use flex/inset or
  margins. When a fixed element measures smaller than the viewport, inspect every ancestor's
  computed `translate`, `transform`, `filter`, `perspective`, `will-change`, `contain` — CSS
  `translate` is easy to miss and Tailwind v4 uses it. Verify rect + `elementFromPoint`, not a glance.
- **Example:**
  ```tsx
  // WRONG - translate on the overlay box traps the modal's fixed inset-0
  <div className="absolute top-1 left-0 -translate-x-1/2 z-20 flex flex-col items-center">...</div>
  // RIGHT - zero-width centered column, no transform/translate anywhere
  <div className="absolute top-1 left-0 w-0 z-20 flex flex-col items-center">...</div>
  // vertical connector stack: absolute inset-0 flex flex-col items-center justify-center
  ```

### A `z-index` on a `position: fixed` child does not escape its ancestor's stacking context
- **Date:** 2026-12-23
- **Mistake:** After removing `translate` (so the SLA confirmation modal was viewport-sized), it was
  still covered by the sticky SuperTopbar and by the red "Overdue"/"เกินกำหนด" pill. The modal's
  own computed z-index was 99999, but its parent was the stepper's overlay stack
  (`absolute ... z-20`) — a stacking context — so the whole modal painted at level 20: below the
  SuperTopbar (`z-9999`) and below the next step's overlay stack (same `z-20`, later in DOM).
- **Root Cause:** `z-index` only competes among siblings inside the SAME stacking context. Any
  ancestor with a z-index (or transform/translate/filter/contain) seals its descendants. Raising the
  modal's z-index further cannot help; it has to leave that ancestor.
- **Correct Behavior:** `SlaPauseToggleButton` portals `ConfirmationModal` to `document.body` inside
  `<div class="relative z-[200000] pointer-events-auto">` — above the SuperTopbar (9999) and Radix
  dialogs (100000) — WHEN NOT inside `[role="dialog"]`. Inside a Radix dialog (OfficerDataModal,
  assignment picker) it stays inline: the dialog already is a high stacking context and portaling
  out would land the modal under the dialog's `aria-hidden` / body pointer-events lock and outside
  its focus trap. Detection at click time: `rootRef.current?.closest('[role="dialog"]')`.
- **Prevention Rule:** Before "fixing" a covered dialog by raising its z-index, walk up to the first
  ancestor that creates a stacking context (`z-index !== auto`, `transform/translate`, `filter`,
  `opacity < 1`, `contain`, `isolation`). Either portal the dialog to body (and, inside Radix modals,
  keep it inline for aria/focus) or remove the ancestor's context. Verify with
  `elementFromPoint` at the covering element's centre + full-rect measurement in the REAL app, not
  just a harness: the reported bug here only appeared with the real SuperTopbar and the real Overdue
  pill from the next SOP step.
- **Example (staging E2E, token supplied by requester, never written to disk):**
  ```text
  before fix: .modal z=99999 but parent class "... z-20 ..."  -> header z-9999 & second overlay stack on top
  after fix : modal parent <div class="relative z-[200000] pointer-events-auto"> on body
              .modal rect [0,0,1920,889], card [736,357,448,176]
              elementFromPoint(SuperTopbar centre) -> modal backdrop
              elementFromPoint(Overdue pill centre) -> inside modal
  ```

### A field named in an earlier clarification may not exist in the real payload — verify rows, and scope by endpoint
- **Date:** 2026-12-23
- **Mistake:** The SLA pause/resume code filtered `pauseResume` rows by `unitId` (case = rows without `unitId`, unit = rows whose `unitId` matches), per an earlier answer that "unit events carry `unitId`". Real staging rows (25 rows across 3 cases, SOPCase and SOPUnit) have **no `unitId` field at all**: a unit-scoped action is only marked by `unitStatus != null` (a STATUS code), and `SOPCase.pauseResume` includes unit actions because backend rules say Pause/Resume Unit also set the case flag. Result: the picker's strict unit filter returned `[]` always on real data — paused units never showed their paused state and could not be resumed from the picker. A future `unitId` would meanwhile make the case filter drop unit actions that still move the case flag.
- **Root Cause:** A contract detail was assumed from a prose answer and used as a filter key without checking real API rows. Also scoping a per-unit view from the case payload is impossible when rows do not identify a unit (owner is the actor, not the unit; `unitStatus` is a status code).
- **Correct Behavior:** Scope by ENDPOINT, not by a field: each payload's own `pauseResume` list is that record's flag history (`SOPCase` = case flag, every action incl. unit actions; `SOPUnit` = backend-scoped to that unit, includes case-wide + own rows). Apply the WHOLE list everywhere. A per-unit view that only has SOPCase (assignment picker) must load that unit's `SOPUnit` (stable lazy query, refetch after toggle, don't render a stateful control until loaded) — never derive per-unit state from SOPCase.
- **Prevention Rule:** Before writing a filter on a field (or relying on it for scoping), print one real row and check the key exists (`Object.keys`). Prefer backend-scoped endpoints; when a view needs another scope, fetch that scope's endpoint. If rows turn out to be unlabelled, do not invent a discriminator (e.g. `unitStatus` is not an id).
- **Related mock lesson:** RTK Query's `useLazyGetSopUnitQuery` returns a STABLE trigger. A test mock that returned a fresh function per render made an effect (which depends on the trigger) cancel and re-run infinitely, so the fetched SOP never landed and all SLA picker tests failed with "button not found". Hoist the lazy mock trigger into `vi.hoisted(() => ...)` (and include `.unwrap()` on the returned promise).
- **Example:**
  ```ts
  // WRONG — real rows have no unitId
  events.filter((e) => !e.unitId)                        // "case" drops unit-action rows (which set the case flag)
  events.filter((e) => e.unitId === officer.unitId)      // picker → [] on real data

  // RIGHT — the payload's list is already the record's history
  readPauseResumeEvents(sopData.pauseResume)             // SOPCase: case flag history; SOPUnit: this unit's history
  // picker: useLazyGetSopUnitQuery per assigned unit, whole response.data.pauseResume
  ```

### Apply a chosen window decision to EVERY duration consumer, and keep flag/state vs clock separate
- **Date:** 2026-12-24
- **Mistake / decision context:** Backend `slaTimelines[].duration` of row i was found to span the PREVIOUS→current entry gap (`elapsed`), not current→next (`own`). Requester chose **1B** (deduct using `elapsed`), **2B** (case time uses only case-wide rows `unitStatus == null` while case state/flag uses every row incl. unit-scoped B/D/BG2 rows), **3B** (BG3/BG4 append per-unit rows + case row; SOPUnit lists read whole). The code had been built on the earlier "own window" and "one event list for both state and time" assumptions.
- **Root Cause:** A previous answer had fixed the duration window and scope semantics before real rows were examined, and the code reused `own` for both the live countdown and the recorded-duration deduction. Flag ("paused now" state) and clock (which pauses deduct from duration) are distinct concepts that can diverge by backend rule.
- **Correct Behavior:**
  - **1B:** `effectiveDurationSeconds = max(0, serverSeconds − elapsed.pausedMs/1000)` for the row's recorded duration / `isSlaViolated` / summaries. Keep `own` ONLY for live things: countdown paused-before/open-pause, due-date shift, and the "Paused X" chip at the step where the pause happened (it is not deducted from that step's recorded duration).
  - **2B:** case STATE = newest row of the whole `SOPCase.pauseResume`; case TIME = `readCaseWideSlaEvents` (rows with `unitStatus == null`: A/C/BG1/BG3/BG4). Unit TIME/STATE = whole `SOPUnit.pauseResume` (`scope: "unit"`), which contains case-wide + its own unit rows. Result intentionally allows "case shows paused (unit action) while case clock runs".
  - **3B:** do not merge SOPCase and SOPUnit rows; read each SOPUnit list whole — backend emits per-unit rows + case row there.
- **Prevention Rule:** When a window/field meaning changes, grep every consumer of the raw value and of the derived field; classify each as "recorded duration" vs "live countdown" before editing. When state and clock follow different rules, model them with two separate inputs/labels (never reuse the same filtered event list for both) and write a test that deliberately makes them disagree (unit pause row: state true, case time zero change). Also keep a single place for the formula (`slaPauseAccounting.attributeStepPauses`).
- **Example (test that locks 2B):**
  ```ts
  // unit-scoped row: case STATE paused, case TIME untouched
  expect(readSlaPaused(readPauseResumeEvents([unitPauseRow]))).toBe(true);
  const caseSteps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW });         // default scope "case"
  expect(caseSteps.every(s => s.pause?.elapsed.pausedMs === 0)).toBe(true);
  const unitSteps = mapSopToOrderedProgress(sop, "en", { nowMs: NOW, scope: "unit" });
  expect(stepById(unitSteps, "3").pause?.effectiveDurationSeconds).toBe(0);    // unit row deducts
  ```

### Server timestamps are whole seconds — wait past the second before asserting equality with a client-`nowMs`-clipped window
- **Date:** 2026-12-24
- **Mistake:** A staging check compared the current step's `own.pausedMs` immediately after a Resume Case action to the value after a Pause Unit action ~1.3s later and saw a 167ms difference, looking like the unit action had leaked into case time. Cause: server event timestamps are Unix SECONDS; the newly appended resume row ended at the next whole second, which was slightly in the future relative to the browser `nowMs` at the first read, so `summarizeWindowPauses` clipped the closed interval at `nowMs` (167ms short). After waiting past that second both values matched exactly (497,625,000ms).
- **Prevention Rule:** When writing live tests against second-granularity server timestamps, wait >1s after mutating before capturing a baseline or asserting exact ms equality on a current-step window (`windowEndMs = nowMs`). Compare ms values captured after a full second boundary, or allow a <1s clip tolerance only when deliberately testing the live edge. Don't misread a sub-second clip as cross-scope leakage; first check whether a row's `timestamp*1000` is ahead of local `nowMs`.
