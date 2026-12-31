// @vitest-environment jsdom
/* The real forms while someone else edits the saved résumé: autosave must not write the old copy back. */
import type { ResumeWorkspaceAdapter } from "@repo/app-db/resume/workspace/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResumeWorkspaceProvider } from "../../resume-workspace/ResumeWorkspaceContext";
import { ContactsForm } from "../ContactsForm";
import { ExperienceSection } from "../ExperienceSection";
import { SummaryForm } from "../SummaryForm";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const contact = (id: string, value: string) => ({ id, type: "email", value, label: "Email" });
const bullet = (id: string, text: string) => ({ id, text, sortOrder: 0 });

function resumeWith({
  summary = "First",
  emails = ["old@example.com"],
  role = "Engineer",
  bullets = ["one", "two"],
}) {
  return {
    summaries: [{ id: "s", text: summary }],
    contacts: emails.map((value, index) => contact(`c${index}`, value)),
    experiences: [
      {
        id: "e",
        role,
        company: "Acme",
        startDate: "2020",
        endDate: "",
        location: "",
        bullets: bullets.map((text, index) => bullet(`b${index}`, text)),
      },
    ],
  };
}

describe("open forms and edits made elsewhere", () => {
  let container: HTMLDivElement;
  let root: Root;
  const updateSummary = vi.fn(async () => {});
  const updateContacts = vi.fn(async () => {});
  const updateExperience = vi.fn(async () => {});
  const updateExperienceBullets = vi.fn(async () => {});

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  const client = new QueryClient();
  function show(options: Parameters<typeof resumeWith>[0]) {
    // Only what these three forms read; the adapter is far larger.
    const value = {
      resume: resumeWith(options),
      updateSummary,
      updateContacts,
      updateExperience,
      updateExperienceBullets,
    } as unknown as ResumeWorkspaceAdapter;
    act(() =>
      root.render(
        <QueryClientProvider client={client}>
          <ResumeWorkspaceProvider value={value}>
            <SummaryForm />
            <ContactsForm />
            <ExperienceSection />
          </ResumeWorkspaceProvider>
        </QueryClientProvider>,
      ),
    );
  }
  const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  function type(element: HTMLInputElement | HTMLTextAreaElement, text: string) {
    const proto = element instanceof HTMLInputElement ? HTMLInputElement : HTMLTextAreaElement;
    act(() => {
      Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set?.call(element, text);
      element.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  function field<T extends Element>(selector: string, index = 0): T {
    const found = container.querySelectorAll<T>(selector)[index];
    if (!found) throw new Error(`nothing matches ${selector} [${index}]`);
    return found;
  }
  const summary = () => field<HTMLTextAreaElement>('[data-test="summary-form"] textarea');
  const email = (row = 0) =>
    field<HTMLInputElement>('[data-test="contacts-form"] input', row * 3 + 1);
  const click = (label: string) =>
    act(async () => {
      const button = [...container.querySelectorAll("button")].find(
        (item) => item.textContent?.trim() === label || item.ariaLabel === label,
      );
      if (!button) throw new Error(`no button ${label}`);
      button.click();
    });

  it("shows an edit to an untouched form and saves nothing back", async () => {
    show({});
    show({ summary: "Agent's summary", emails: ["agent@example.com"] });
    await wait(5000);
    expect(summary().value).toBe("Agent's summary");
    expect(email().value).toBe("agent@example.com");
    expect(updateSummary).not.toHaveBeenCalled();
    expect(updateContacts).not.toHaveBeenCalled();
  });

  it("still takes edits after the user has typed and that was saved", async () => {
    show({});
    type(summary(), "Mine");
    await wait(2500);
    expect(updateSummary).toHaveBeenCalledExactlyOnceWith("Mine");
    show({ summary: "Mine" });
    show({ summary: "Agent's summary" });
    await wait(5000);
    expect(summary().value).toBe("Agent's summary");
    expect(updateSummary).toHaveBeenCalledTimes(1);
  });

  it("keeps text the user has not saved yet", async () => {
    show({});
    type(summary(), "Still typing");
    show({ summary: "Agent's summary" });
    expect(summary().value).toBe("Still typing");
    await wait(2500);
    expect(updateSummary).toHaveBeenCalledExactlyOnceWith("Still typing");
  });

  it("keeps the user's text when their own save is rolled back", async () => {
    show({});
    type(summary(), "Mine");
    await wait(2500);
    show({ summary: "Mine" });
    show({ summary: "First" });
    expect(summary().value).toBe("Mine");
  });

  it("merges an agent's row with the row the user is typing in", async () => {
    show({ emails: ["a@example.com", "b@example.com"] });
    type(email(0), "mine@example.com");
    show({ emails: ["a@example.com", "agent@example.com"] });
    await wait(2500);
    expect(updateContacts).toHaveBeenCalledExactlyOnceWith([
      { type: "email", value: "mine@example.com", label: "Email" },
      { type: "email", value: "agent@example.com", label: "Email" },
    ]);
  });

  it("saves an open card without undoing the fields the user left alone", async () => {
    show({});
    await click("Edit experience");
    type(field('[data-test="experience-card-e"] textarea'), "my bullet");
    show({ role: "Lead", bullets: ["one", "agent's bullet"] });
    await click("Save");
    expect(updateExperience).toHaveBeenCalledWith("e", expect.objectContaining({ role: "Lead" }));
    expect(updateExperienceBullets).toHaveBeenCalledWith("e", ["my bullet", "agent's bullet"]);
  });

  it("says so when both changed the same field, and can take the other version", async () => {
    show({});
    await click("Edit experience");
    type(field('[data-test="experience-card-e"] input'), "Principal");
    show({ role: "Lead" });
    expect(field('[data-test="changed-elsewhere"]').textContent).toContain("Job title");
    await click("Use the other version");
    expect(field<HTMLInputElement>('[data-test="experience-card-e"] input').value).toBe("Lead");
    expect(container.querySelector('[data-test="changed-elsewhere"]')).toBeNull();
  });
});
