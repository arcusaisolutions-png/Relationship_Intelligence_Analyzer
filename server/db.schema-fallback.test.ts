import { describe, expect, it } from "vitest";
import { isSchemaAvailabilityError } from "./db";

describe("isSchemaAvailabilityError", () => {
  it("treats missing-table query failures as safe schema fallbacks", () => {
    const error = new Error(
      "Failed query: select * from watchlist_alert_events where session_id = ? Table 'watchlist_alert_events' doesn't exist",
    );

    expect(isSchemaAvailabilityError(error)).toBe(true);
  });

  it("treats unknown-column query failures as safe schema fallbacks", () => {
    const error = new Error(
      "Failed query: select assignment_role from session_analyst_assignments Unknown column 'assignment_role' in 'field list'",
    );

    expect(isSchemaAvailabilityError(error)).toBe(true);
  });

  it("does not swallow unrelated runtime failures", () => {
    const error = new Error("Socket connection timed out while streaming live transcript chunks");

    expect(isSchemaAvailabilityError(error)).toBe(false);
  });
});
