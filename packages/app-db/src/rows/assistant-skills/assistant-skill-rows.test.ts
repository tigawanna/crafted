// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AppDb } from "../../collections/types";
import { composeSkillMarkdown } from "./assistant-skill-markdown";
import { ensureBuiltinAssistantSkills } from "./assistant-skill-rows";
import { openTestAppDb } from "../../testing/open-test-app-db";

let handle: ReturnType<typeof openTestAppDb>;
let db: AppDb;

beforeEach(async () => {
  handle = openTestAppDb();
  db = await handle.ensureDb();
});

afterEach(() => handle.close());

describe("assistant skills", () => {
  it("seeds the shipped skills once and leaves later edits in place", () => {
    ensureBuiltinAssistantSkills(db);
    ensureBuiltinAssistantSkills(db);
    const bullets = db.collections.assistantSkill.get("builtin-dev-bullets");
    expect(bullets?.isDefault).toBe(true);
    expect(bullets?.body).toContain("Never silently delete a bullet.");
    expect(bullets?.body).toContain("end date is before 2023");
    expect(bullets?.body).toContain("Do not delete what they typed.");
    expect(db.collections.assistantSkill.get("builtin-pragmatic-tailoring")?.body).toContain(
      "Developer bullets wins",
    );
    expect(db.collections.assistantSkill.toArray).toHaveLength(4);
    expect(db.collections.assistantSkill.get("builtin-empty-resume")?.body).toContain(
      "low-fidelity",
    );
    expect(db.collections.assistantSkill.get("builtin-import-resumes")?.body).toContain(
      "Portable recipe",
    );

    db.collections.assistantSkill.update("builtin-dev-bullets", (row) => {
      row.body = "Custom bullets.";
    });
    ensureBuiltinAssistantSkills(db);
    expect(db.collections.assistantSkill.get("builtin-dev-bullets")?.body).toBe("Custom bullets.");
  });

  it("replaces an untouched older shipped skill and leaves an edited one", () => {
    const previous = composeSkillMarkdown({
      name: "Developer bullets",
      description: "One shipped change per line, using only tools and facts that role already had.",
      body: [
        "Write each bullet as one change that was shipped:",
        "Verb + what changed in the system + the stack that role actually used + an outcome only when the source bullet already states one.",
        "Past roles use past tense. The current role uses present tense.",
        'Name the system, service, or pipeline. Drop "responsible for", "worked on", "helped with", "leveraged", and "utilized".',
        "A technology belongs in the line only if that role used it. Do not add AI, LLMs, or any later stack to a role whose dates end before the user used them. Rewording is allowed. New facts are not.",
        "Do not invent metrics, employers, titles, or dates. If the original line has no number, leave it unquantified.",
        "One change per line. If a sentence could sit on anyone's résumé, rewrite it with a fact from this role or delete it.",
        "Keep the user's own names for tools and products.",
      ].join("\n"),
    });
    ensureBuiltinAssistantSkills(db);
    db.collections.assistantSkill.update("builtin-dev-bullets", (row) => {
      row.body = previous;
    });
    ensureBuiltinAssistantSkills(db);
    expect(db.collections.assistantSkill.get("builtin-dev-bullets")?.body).toContain(
      "Never silently delete a bullet.",
    );
  });

  it("upgrades an untouched Pragmatic tailoring that pointed every chat at get_resume", () => {
    ensureBuiltinAssistantSkills(db);
    const current = db.collections.assistantSkill.get("builtin-pragmatic-tailoring")?.body ?? "";
    expect(current).toContain("ids from the résumé you read");
    db.collections.assistantSkill.update("builtin-pragmatic-tailoring", (row) => {
      row.body = current.replace("ids from the résumé you read", "ids from get_resume");
    });
    ensureBuiltinAssistantSkills(db);
    expect(db.collections.assistantSkill.get("builtin-pragmatic-tailoring")?.body).toContain(
      "ids from the résumé you read",
    );
  });

  it("upgrades an untouched Developer bullets that wrote the current role in present tense", () => {
    ensureBuiltinAssistantSkills(db);
    const current = db.collections.assistantSkill.get("builtin-dev-bullets")?.body ?? "";
    expect(current).toContain("Past tense for every role");
    const pastRule = current.slice(current.indexOf("# Tense"), current.indexOf("# Form"));
    db.collections.assistantSkill.update("builtin-dev-bullets", (row) => {
      row.body = current.replace(
        pastRule,
        '# Tense\n- Current role: present tense.\n- Past roles: past tense.\n- No end date, or "Present": current. Ended role: past, even if recent.\n\n',
      );
    });
    expect(db.collections.assistantSkill.get("builtin-dev-bullets")?.body).toContain(
      "Current role: present tense.",
    );
    ensureBuiltinAssistantSkills(db);
    expect(db.collections.assistantSkill.get("builtin-dev-bullets")?.body).toContain(
      "Past tense for every role",
    );
  });
});
