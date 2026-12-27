# Security Specification — Eli Z. Goetter Consultation CRM, Client Cabinet & Analytics

## 1. Data Invariants

1. **PII Isolation & Zero Public Reads**: No document in `/leads`, `/leads/{leadId}/messages`, `/visits`, `/client_profiles`, `/client_profiles/{userId}/progress`, or `/admins` is ever publicly readable. Reading `/client_profiles/{userId}` and its `/progress` subcollection is strictly limited to the verified owning client (`request.auth.uid == userId`) or verified `isAdmin()`.
2. **Verified Identity & Anti-Email-Spoofing**: Bootstrapped admin emails (`yashayocomon@gmail.com`, `elizgoetter@gmail.com`, `goettereliaszion@gmail.com`) and all authenticated mutations strictly require `request.auth.token.email_verified == true`.
3. **Guest Lead & Visit Append-Only Boundary**: Unauthenticated website visitors may only `create` a strictly validated `/leads/{leadId}` document (with `clientUid == 'guest'`, `status == 'new'`, `adminNotes == ''`, `createdAt == request.time`, `updatedAt == request.time`) or an append-only `/visits/{visitId}` document (`visitorType == 'guest'`, `visitorUid == 'guest'`, `createdAt == request.time`). Unauthenticated users can NEVER read, list, update, or delete any document.
4. **Master Gate Relational Sync (`/leads/{leadId}/messages/{messageId}` & `/client_profiles/{userId}/progress/{progressId}`)**: Subcollection reads and writes check parent existence via `exists()`/`get()` and verify parent ownership or `isAdmin()`. Clients cannot spoof `authorRole: 'admin'` or `senderRole: 'admin'`, and history documents are immutable (`allow update: if false`).
5. **Action-Based Updates & Terminal State Locking**: Updates on `/leads/{leadId}` and `/client_profiles/{userId}` wrap all branches inside `isValidLead(incoming())` / `isValidClientProfile(incoming())` and explicitly constrain changed fields with `affectedKeys().hasOnly(...)`. Archived leads reject client updates.
6. **Total Array & Volumetric Guarding**: Every string has an explicit `.size()` bound matching `firebase-blueprint.json`; `areas` is bounded `1..8` with `.hasOnly(...)`; `exercises` is bounded `0..6` with element-0 string/size validation when non-empty; all single-document path IDs use `isValidId()`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Payload 01 — Unverified Admin Email Spoof (`get /leads/lead_1`)**: Auth token has `email: "yashayocomon@gmail.com"` with `email_verified: false` -> `PERMISSION_DENIED`.
2. **Payload 02 — Non-Owner PII Scraping (`get /client_profiles/victim_uid`)**: Verified user `uid_attacker` reads another client's profile -> `PERMISSION_DENIED`.
3. **Payload 03 — Guest UID Impersonation (`get /leads/guest_lead`)**: Verified user attempts to read a lead where `clientUid == 'guest'` -> `PERMISSION_DENIED`.
4. **Payload 04 — Shadow Field Injection on Lead Create (`create /leads/lead_2`)**: Includes ghost key `"isVip": true` -> `PERMISSION_DENIED` via `keys().hasOnly(...)`.
5. **Payload 05 — Self-Assigned Status / Admin Notes on Create (`create /leads/lead_3`)**: Submits `status: "scheduled"` or `adminNotes: "Approved"` -> `PERMISSION_DENIED`.
6. **Payload 06 — Array Poisoning on `areas` (`create /leads/lead_4`)**: Submits unknown area `"arbitrary_script"` -> `PERMISSION_DENIED` via `.hasOnly(...)`.
7. **Payload 07 — Client Forging Timestamp (`create /client_profiles/uid_1`)**: Submits backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Payload 08 — Client Modifying `status` on Lead Update (`update /leads/lead_1`)**: Verified lead owner attempts to change `status` to `"replied"` -> `PERMISSION_DENIED`.
9. **Payload 09 — Client Updating Terminal Archived Lead (`update /leads/archived_1`)**: Verified owner edits `clientNote` after lead is `'archived'` -> `PERMISSION_DENIED`.
10. **Payload 10 — Value Poisoning on Whitelisted Update Key (`update /client_profiles/uid_1`)**: Verified owner sends `goalNote` exceeding 400 chars -> `PERMISSION_DENIED` via `isValidClientProfile(incoming())`.
11. **Payload 11 — Subcollection Role Spoofing (`create /client_profiles/uid_1/progress/prog_1`)**: Verified client attempts to create a progress snapshot with `authorRole: 'admin'` -> `PERMISSION_DENIED`.
12. **Payload 12 — Self-Promoting to `/admins/{uid}` (`create /admins/uid_attacker`)**: Non-admin verified user tries to insert their own UID into `/admins` -> `PERMISSION_DENIED`.
