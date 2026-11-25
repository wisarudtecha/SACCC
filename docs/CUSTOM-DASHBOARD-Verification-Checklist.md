# Custom Dashboard — BFF & WebSocket Verification Checklist

Manual, environment-bound verification for the Custom Dashboard (`/dashboard/custom`). The
automated suite covers the frontend logic; this file covers the parts only a real BFF and a
real WebSocket can answer.

**Do not paste `.env` values, tokens, base URLs or customer data into this file.** Record only
pass/fail, the operation name, and the payload *shape*.

## Run header

| field | value |
|---|---|
| Environment (dev / qa / sit / staging) | |
| Date | |
| Tester | |
| App commit tested | |
| BFF build / branch (if known) | |
| Browser + version | |

## How to capture

1. `pnpm dev`, log in, open `/dashboard/custom`.
2. DevTools → Network → filter `graphql`. With `VITE_USE_GRAPHQL="true"` there is **no REST
   fallback**: a missing operation is a hard, user-visible failure, not a silent degrade.
3. DevTools → Console → filter `[custom-dashboard]`, `useDashboardLayout`, `DashboardSourceProvider`.
4. Work top to bottom; a failed G-row stops the pass (nothing later is meaningful).

## G — GraphQL operations (`layout_configurations`)

Expected contract is the BFF's own examples in `src/cms/mocks/layoutConfigCURL.sh`.

| id | do this | expected | observed | verdict |
|---|---|---|---|---|
| G1 | open the page | `GetListLayout` input `{type:"dashboard", start:0, length:100}`; response `data` = array of rows, each **without** `widgets` | | |
| G2 | select a saved layout | `GetLayoutById` input `{id}`; response `data.widgets` is an array | | |
| G3 | save the built-in layout the first time | `CreateLayout` input `{type,name,isShared,isDefault,widgets}`; record whether `data` echoes a **complete** layout (with `widgets`) or only `{id}`/nothing | | |
| G4 | rename / set default / share | `UpdateLayout` input carries `id` **inside** `input` plus the full `widgets` array | | |
| G5 | delete a layout | `DeleteLayout` input `{id}`; the row is gone from the next `GetListLayout` | | |

## W — WebSocket message types

Subscribe frame is `{EVENT:"DASHBOARD", orgId, username}` sent once per connection. Confirm each
`message.data.additionalJson.type` below.

| id | type | the widget that depends on it | arrives? | notes |
|---|---|---|---|---|
| W1 | `CASE-SUMMARY` | Case Summary | | |
| W2 | `SLA-PERFORMANCE` | SLA Performance | | |
| W3 | `CASE-DAILY-SUMMARY` | Daily Cases, Case Status Overview | | |
| W4 | `CASE-MONTHLY-SUMMARY` | Monthly Cases | | |
| W5 | `CASE-DAILY-SUMMARY-AREA` | Top Districts, Case Heatmap by Area | | |
| W6 | `DASHBOARD_GROWTH` | Growth Metrics | | |
| W7 | `DASHBOARD_SUMMARY_ALL` | Module Overview | | |
| W8 | `ORDER_TOP` | Top Ordered | | |
| W9 | `DASHBOARD_REVENUE` | Estimated Revenue | | |
| W10 | `DASHBOARD_INVENTORY_ALERT` | Inventory Alert | | |

A type that never arrives means its widget is a permanent skeleton (`WidgetHost` has no failure
state). File it as `F-WS-<type>` below.

## B — Behaviour

| id | do this | expected | observed | verdict |
|---|---|---|---|---|
| B1 | switcher → New layout → name → Create | lands on the new layout and **stays** (no bounce back), `?layout=<new id>`, reload keeps it | | |
| B2 | duplicate the current layout | same as B1, widget set copied | | |
| B3 | save the built-in layout the first time | lands on the saved layout, no "Unsaved changes" badge, Done closes without a discard prompt | | |
| B4 | open a shared layout owned by another user | read-only badge, only Duplicate offered, widgets cannot be edited | | |
| B5 | force a detail failure (block the `GetLayoutById` request, or point `?layout=` at an id that returns 500) | toolbar + switcher still render, switching to another layout works | | |
| B6 | set a second layout as default | exactly one `Default` badge in the switcher (if two: record the DEV warning, file `F-DEF`) | | |
| B7 | switch UI language to `th`, then `cn` | every widget title and every Add-Widget entry reads as prose — no `dashboard.custom.` substring anywhere | | |
| B8 | compare the switcher list with the tenant's layouts | every layout the tenant should see is listed (cap is 100; shared rows depend on the BFF's filter) | | |

## Follow-ups

| id | finding | owner | ticket |
|---|---|---|---|
| | | | |

## Sign-off

| field | value |
|---|---|
| Pass complete | |
| Blocking findings | |
| Signed off by | |
