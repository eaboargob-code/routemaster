// Minimal unit tests for canSuperviseTrip gating logic
// Run with: npm run test:roles

import { canSuperviseTrip } from "../src/lib/roles";

type Trip = {
  supervisorId?: string;
  allowDriverAsSupervisor?: boolean;
  driverSupervisionLocked?: boolean;
};

type Profile = {
  supervisorMode?: boolean;
};

let passed = 0;
let failed = 0;

function expectCase(name: string, profile: Profile | undefined, trip: Trip | undefined, userId: string | undefined, expected: boolean) {
  const actual = canSuperviseTrip(profile as any, trip as any, userId as any);
  const ok = actual === expected;
  if (ok) {
    passed++;
    console.log(`✔ ${name}`);
  } else {
    failed++;
    console.error(`✘ ${name} → expected ${expected}, got ${actual}`);
  }
}

// Profiles
const pOff: Profile = { supervisorMode: false };
const pOn: Profile = { supervisorMode: true };

// Trips
const baseTrip: Trip = { allowDriverAsSupervisor: true, driverSupervisionLocked: false };
const lockedTrip: Trip = { allowDriverAsSupervisor: true, driverSupervisionLocked: true };
const disallowedTrip: Trip = { allowDriverAsSupervisor: false, driverSupervisionLocked: false };
const assignedSupervisorTrip: Trip = { supervisorId: "user-1", allowDriverAsSupervisor: false, driverSupervisionLocked: false };

// Cases
expectCase("Missing inputs returns false", undefined, undefined, undefined, false);

// Assigned supervisor always allowed
expectCase("Assigned supervisor can supervise regardless of toggle", pOff, assignedSupervisorTrip, "user-1", true);
expectCase("Assigned supervisor allowed even when toggle ON", pOn, assignedSupervisorTrip, "user-1", true);

// Not locked: require BOTH supervisorMode ON AND allowDriverAsSupervisor
expectCase("Not locked: toggle OFF + allow=true → false", pOff, baseTrip, "user-1", false);
expectCase("Not locked: toggle ON + allow=false → false", pOn, disallowedTrip, "user-1", false);
expectCase("Not locked: toggle ON + allow=true → true", pOn, baseTrip, "user-1", true);

// Locked: still require BOTH (explicit driver consent and admin allow)
expectCase("Locked: toggle OFF + allow=true → false", pOff, lockedTrip, "user-1", false);
expectCase("Locked: toggle ON + allow=true → true", pOn, lockedTrip, "user-1", true);

// Summary
console.log(`\nTest Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exitCode = 1;
}