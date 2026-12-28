// @vitest-environment jsdom
/* Signed-out desktop users can add résumés; without the host's opt-in (web) they cannot. */
import { ResumeCreateForm } from "@/components/library/resumes/ResumeCreateForm";
import { useResumeRowActions } from "@/components/library/resumes/use-resume-row-actions";
import type { AppDb } from "@repo/app-db/collections/types";
import { AppDbProvider } from "@repo/app-db/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { DesktopDbProvider } from "./DesktopDbProvider";
import { openDesktopDb } from "./open-desktop-db";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function CloneButton({ sourceId }: { sourceId: string }) {
  const { handleClone } = useResumeRowActions();
  return (
    <button type="button" data-test="clone" onClick={() => void handleClone(sourceId)}>
      Clone
    </button>
  );
}

describe("adding résumés while signed out", () => {
  let container: HTMLDivElement;
  let root: Root;
  let db: AppDb;
  let sourceId: string;

  beforeEach(async () => {
    // No Go host here, so this is the seeded memory database, signed out.
    db = await openDesktopDb();
    const source = db.collections.resume.toArray[0];
    if (!source) throw new Error("the sample library has no résumé to clone");
    sourceId = source.id;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const resumes = () => db.collections.resume.toArray;

  async function render({ wrap }: { wrap: (children: ReactNode) => ReactNode }) {
    const router = createRouter({
      routeTree: createRootRoute({
        component: () =>
          wrap(
            <>
              <ResumeCreateForm />
              <CloneButton sourceId={sourceId} />
            </>,
          ),
        notFoundComponent: () => null,
      }),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await act(async () => {
      await router.load();
      root.render(<RouterProvider router={router} />);
    });
    await vi.waitFor(() => expect(container.querySelector("form")).not.toBeNull());
  }

  async function submitCreateForm({ name }: { name: string }) {
    const input = container.querySelector<HTMLInputElement>("form input");
    const form = container.querySelector("form");
    if (!input || !form) throw new Error("the create form did not render");
    await act(async () => {
      // React ignores a plain `input.value = …`, so go through the native setter.
      Reflect.set(HTMLInputElement.prototype, "value", name, input);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => form.requestSubmit());
  }

  const clickClone = () =>
    act(async () => container.querySelector<HTMLButtonElement>("[data-test=clone]")?.click());

  it("creates a résumé with an empty owner on desktop", async () => {
    await render({ wrap: (children) => <DesktopDbProvider>{children}</DesktopDbProvider> });
    await submitCreateForm({ name: "Offline résumé" });

    await vi.waitFor(() =>
      expect(resumes().find((row) => row.name === "Offline résumé")).toMatchObject({ userId: "" }),
    );
  });

  it("clones a résumé on desktop", async () => {
    await render({ wrap: (children) => <DesktopDbProvider>{children}</DesktopDbProvider> });
    const before = resumes().length;
    await clickClone();

    await vi.waitFor(() => expect(resumes()).toHaveLength(before + 1));
  });

  it("adds nothing when the host does not allow ownerless résumés", async () => {
    await render({ wrap: (children) => <AppDbProvider db={db}>{children}</AppDbProvider> });
    const before = resumes().length;
    await submitCreateForm({ name: "Refused résumé" });
    await clickClone();

    expect(resumes()).toHaveLength(before);
  });
});
