# Supervision Gating

Centralized gating for supervisor features uses `canSuperviseTrip(profile, trip, userId)` from `src/lib/roles.ts`.

Key rules:
- Assigned supervisor (`trip.supervisorId === userId`) can always supervise.
- Driver supervision requires BOTH:
  - `profile.supervisorMode === true` (driver explicitly turned on), and
  - `trip.allowDriverAsSupervisor === true` (admin allowed for the trip).
- If `trip.driverSupervisionLocked === true`, the above driver requirements remain enforced.

UI expectations:
- Supervisor-only features (e.g., QR scan, roster edits, board/drop actions) should check `canSuperviseTrip`.
- Buttons may remain visible, but opening actions must verify `canSuperviseTrip` and an active trip, otherwise show a clear message and do not proceed.

Rationale:
- Reduces surprise by ensuring features don’t appear when the toggle is OFF.
- Aligns driver and route pages to a single source of truth.

Testing:
- See `scripts/test-canSuperviseTrip.ts` and run `npm run test:roles`.