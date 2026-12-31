import { describe, expect, it } from "vite-plus/test";
import { selectResumesThatFit } from "./resume-limit";

const refused = ({
  eventId,
  key,
  timestamp,
  code = "RESUME_LIMIT",
}: {
  eventId: string;
  key: string;
  timestamp: number;
  code?: string;
}) => ({ eventId, key, timestamp, code });

const events = [
  refused({ eventId: "b-create", key: "b", timestamp: 2 }),
  refused({ eventId: "a-edit", key: "a", timestamp: 3 }),
  refused({ eventId: "a-create", key: "a", timestamp: 1 }),
  refused({ eventId: "other", key: "c", timestamp: 0, code: "UNKNOWN_COLLECTION" }),
];

describe("résumés refused for the plan's limit", () => {
  it("resends none while the plan is full, or over it after a downgrade", () => {
    expect(selectResumesThatFit({ events, usage: { used: 20, limit: 20 } })).toEqual([]);
    expect(selectResumesThatFit({ events, usage: { used: 30, limit: 20 } })).toEqual([]);
  });

  it("gives one free credit to the oldest résumé, with its later edits", () => {
    expect(selectResumesThatFit({ events, usage: { used: 19, limit: 20 } })).toEqual([
      "a-create",
      "a-edit",
    ]);
  });

  it("resends all of them in order after an upgrade, and nothing refused for another reason", () => {
    expect(selectResumesThatFit({ events, usage: { used: 20, limit: 40 } })).toEqual([
      "a-create",
      "b-create",
      "a-edit",
    ]);
  });
});
