/**
 * M5-D09: Legacy bulk Karma recalculation is retired.
 * Atomic ledger insertion + balance updates are enforced inside `m2_record_karma`.
 * This job is retained only as a safe no-op export to avoid accidental historical overwrites.
 */
export async function runKarmaRecalculationJob(): Promise<number> {
  return 0;
}
