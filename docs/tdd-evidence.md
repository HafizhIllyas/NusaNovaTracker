# TDD Evidence Report — ClaimProof (`receipt-reimburse`)

## 1. Source Plan
User journeys and acceptance criteria were derived during the `/skill-router` + `tdd-workflow` implementation of the receipt reimbursement tracker.

## 2. User Journeys
1. **Employee Login & Registration:** As an employee (e.g., `Hafizh` / `24003866`), I want to sign in with an account so my receipts and owed reimbursement balance remain isolated and tracked to my profile.
2. **Receipt Upload & Auto-Read Amount:** As an employee, I want to upload a receipt image so the app automatically reads the total spent (while ignoring cash/change/tax/date/phone numbers) and stores the receipt image as proof.
3. **Owed Balance Tally:** As an employee, I want to see how much money is owed to me (`pending + approved`) separately from already reimbursed claims, using cent-accurate math.
4. **Admin Overview & Payout Tracking:** As an admin (`admin` / `admin`), I want a global overview of total money owed across all people, per-person breakdowns, receipt proof inspection, and approval/reimbursement status controls.

## 3. RED → GREEN Summary
- **RED (initial unit tests):** `npm test` failed on all 4 suites (`src/lib/receiptParser.test.ts`, `server/tally.test.ts`, `server/auth.test.ts`, `server/upload.test.ts`) because target modules did not yet exist.
- **GREEN (core helpers):** Implemented `src/lib/receiptParser.ts`, `server/tally.ts`, `server/auth.ts`, `server/upload.ts`, and `server/store.ts`; all 15 unit tests passed.
- **RED (API integration tests):** `npm test -- server/app.test.ts` failed because `server/app.ts` did not yet exist.
- **GREEN (Express API + frontend tests):** Implemented `server/app.ts`, `server/routes/*`, and frontend utilities/components; expanded edge-case coverage in `server/auth.test.ts` and `server/app.test.ts`. Final `npm run test:coverage` passed all 7 suites (26 tests).

## 4. Test Specification

| # | What is guaranteed | Test file | Test type | Result | Evidence |
|---|---|---|---|---|---|
| 1 | Extracts `GRAND TOTAL` / `TOTAL DUE` across currencies and ignores `CASH`, `CHANGE`, `SUBTOTAL`, tax, phone, and item counts | `src/lib/receiptParser.test.ts` | unit | PASS | `npm run test:coverage` |
| 2 | Cent-accurate tally sums (`0.1 + 0.2 === 0.3`), `owedTotal = pending + approved`, immutable aggregation | `server/tally.test.ts` | unit | PASS | `npm run test:coverage` |
| 3 | Scrypt password hashing with unique per-user salts, HMAC-SHA256 token verification, and rate-limiter enforcement | `server/auth.test.ts` | unit | PASS | `npm run test:coverage` |
| 4 | Magic-byte validation accepts PNG/JPEG/WebP and rejects spoofed text/HTML/EXE buffers | `server/upload.test.ts` | unit | PASS | `npm run test:coverage` |
| 5 | Auth cookies, seeded `Hafizh`/`admin` logins, user isolation, receipt upload/retrieval, admin status transitions, and error codes | `server/app.test.ts` | integration | PASS | `npm run test:coverage` |
| 6 | Currency formatting, short dates, and CSV escaping | `src/lib/format.test.ts` | unit | PASS | `npm run test:coverage` |
| 7 | LoginView demo credential fill, tab switching, and error alert rendering | `src/components/LoginView.test.tsx` | component | PASS | `npm run test:coverage` |

## 5. Coverage Summary
Command: `npm run test:coverage` (after final edits)
- **Test Files:** 7 passed (7)
- **Tests:** 26 passed (26)
- **Statements:** 95.53%
- **Branches:** 83.22%
- **Functions:** 100.00%
- **Lines:** 95.53%
