# ZChecklist Groups and Analytics Upgrade

## Product scope
- Preserve existing authentication, profile, independent checklists, frameworks, history, exports, Liquid Glass styling, and Common Analytics.
- Add private group creation and editing with up to 100 members, labels, and a group calendar.
- Add group checklist creation and historical loading/editing, keeping each saved checklist's member labels and statuses independent of later roster changes.
- Add a separate Group Analytics path: attendance filters and student histories, plus simple named-checklist summaries for classwork, homework, and miscellaneous.

## Technical approach
- Extend Lovable Cloud with owner-scoped groups, members with effective membership dates, calendar exceptions, group checklists, and immutable member snapshots. Keep current checklist data untouched.
- Enforce ownership with row-level policies and indexes; use atomic, authenticated database operations for multi-record saves.
- Add isolated group data access and pure calculation modules, then connect screens to the existing home and analytics navigation without redesigning the app.
- Treat Sundays as holidays by default, persist explicit overrides, exclude holidays and pre-membership dates, and apply the requested recorded-day attendance formula.

## Validation
- Add concrete tests for attendance math, pending/holiday handling, Sunday overrides, membership dates, and named-checklist completion calculations.
- Verify group CRUD, checklist save/edit, calendar persistence, and analytics against saved records; confirm Common Analytics and existing checklist workflows remain intact.
