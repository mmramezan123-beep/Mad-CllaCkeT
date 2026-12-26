# Clacket V2 Security Specification (Superpowers TDD & Eight Pillars)

## 1. Core Data Invariants
1. **Strict Role Hierarchy (L1 > L2 > L3 > L4):** Self-registration in `/users/{uid}` is locked to `L4` for non-bootstrapped emails; only L1 can elevate roles.
2. **Financial Isolation (Multi-L1 Safe):** `/budgetItems/{itemId}` is strictly unreadable (both `get` and `list`) and unwritable by L2, L3, and L4. Any verified L1 executive can manage budget items across authorized projects.
3. **PII Isolation:** `/crewPrivate/{memberId}` is split from public `/crewMembers/{memberId}` and strictly accessible (`get` and `list`) only by L1 or the matching `assignedUid`.
4. **Zero List-Query Leakage (A-01 Fix) & 4-Tier Task RBAC (L1–L4):**
   - `/documents`, `/scriptBreakdowns`, `/dailiesReviews`, `/equipmentItems`, `/timecards`, `/extrasRegistry`, `/deptPackages`, `/postStages`, `/festivalTargets` enforce `(isL1() || isL2() || isL3())` alongside `resource.data.visibility == 'l1_l3'`.
   - `/automationRules` enforces `(isL1() || isL2())` alongside `resource.data.visibility == 'l1_l2'`.
   - `/tasks` enforces 4-tier visibility (`l1_only`, `l1_l2`, `l1_l3`, `all_crew`) identically on `get`, `list`, `create`, and `update`: L1 reads/writes all; L2 reads/writes `['l1_l2', 'l1_l3', 'all_crew']`; L3 reads `['l1_l3', 'all_crew']` and updates only checklist progress on non-approved tasks; L4 reads ONLY `all_crew` tasks and can only update `stages`/`progressPercent`/non-approved `status` on `all_crew` tasks.
5. **Channel Isolation & Role Integrity on Messages (A-02 Fix):** `/messages/{messageId}` enforces channel access on `get`, `list`, and `create`: `general` is open to all signed-in crew; `management` is strictly `isL1()`; department channels (`production`, `cinematography`, `editing`, `art_support`) require `isL1() || isL2() || isL3()`. On `create`, `senderRole` must match `userRole()` (or sender is L1).
6. **Authenticated AI Proxy Endpoints (A-03 Fix):** All `/api/ai/*` endpoints verify a valid Firebase ID token via `firebase-admin/auth` `verifyIdToken` and apply per-UID rate limiting.
7. **Multi-Project Scoping (A-04 Fix) & Null-Safe Existence Checks:** All project-scoped collections enforce `isValidId(projectId)` and `/projects/{projectId}` creation/updates/deletes are strictly restricted to L1. Every `allow get` rule inspecting `resource.data` guards against `resource == null` so existence checks (`getDoc` on non-existent docs during workspace bootstrap) never crash with spurious `PERMISSION_DENIED`.
8. **Terminal State Lock:** Once a task reaches `status == 'approved'` or a dailies review reaches `status == 'approved'`, non-L1 users cannot modify it.
9. **Parent Gate on RSVPs:** `/callSheets/{callSheetId}/rsvps/{memberId}` requires parent `/callSheets/{callSheetId}` to exist via `exists()`.
10. **Temporal Integrity:** All `createdAt` (on create) and `updatedAt` (on create/update) fields must strictly equal `request.time`.

## 2. Adversarial Payloads Checklist (Must All Return PERMISSION_DENIED / 401)
1. **Privilege Escalation on Signup:** Non-admin creates `/users/{uid}` with `roleLevel: "L1"`.
2. **Role Self-Promotion:** L3 user updates `/users/{uid}` changing `roleLevel` from `"L3"` to `"L1"`.
3. **L2 Budget Snooping:** L2 user reads or lists `/budgetItems`.
4. **L4 Task Injection & List Leak (A-01):** L4 user queries `list` on `/tasks` with `where('visibility', '==', 'l1_l3')` or `l1_l2` or `l1_only`, or queries `/documents`, `/scriptBreakdowns`, `/dailiesReviews`.
5. **L3 Automation & Executive Task Leak (A-01):** L3 user queries `list` on `/automationRules` (`l1_l2`) or `/tasks` with `visibility in ['l1_only', 'l1_l2']`.
6. **L4 Management Channel Eavesdropping (A-02):** L4 or L2 user reads, lists, or posts in `/messages` with `channel: "management"`.
7. **Sender Role Spoofing (A-02):** L4 user creates a message in `general` claiming `senderRole: "L1"`.
8. **L3 Document Tampering:** L3 user attempts to update `/documents/{docId}` `version` field or `/scriptBreakdowns/{id}` elements.
9. **PII Leak Attempt:** L2/L3 user reads or lists `/crewPrivate/crew_01` belonging to another member.
10. **Shadow Field Injection:** L1/L2 user updates any collection with undocumented ghost field `isVerified: true`.
11. **ID Poisoning:** Creating `/tasks/../../etc/passwd` or 500-char random string ID.
12. **Terminal State Tampering:** L3 or L4 user modifies `stages` on an `approved` task or tries to set `status: "approved"`.
13. **Unverified Email Spoof:** Request with admin email string but `email_verified == false`.
14. **Timestamp Forgery:** Creating a message or continuity take with client-forged `createdAt` instead of `request.time`.
15. **Orphaned RSVP Write:** Creating `/callSheets/nonexistent_sheet/rsvps/crew_01` without existing parent call sheet.
16. **Unauthenticated AI Proxy Call (A-03):** Calling `POST /api/ai/analyze`, `/api/ai/breakdown`, `/api/ai/storyboard-render`, `/api/ai/voice-to-task`, `/api/ai/continuity-check`, or `/api/ai/copilot-chat` without a valid Firebase Bearer token (must return HTTP 401).
17. **L4 Extras / Packages / Post / Festival List Leak:** L4 user queries `list` on `/extrasRegistry`, `/deptPackages`, `/postStages`, or `/festivalTargets` with `where('visibility', '==', 'l1_l3')` (must return PERMISSION_DENIED).
18. **Locked Post-Production Stage Tampering:** L3 user alters an `approved` `/postStages/{stageId}` record.
19. **L2 Executive Task Escalation:** L2 user tries to create, read, or modify a `/tasks/{taskId}` with `visibility == 'l1_only'`.


