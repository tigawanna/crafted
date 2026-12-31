/* One subscription to what outside agents do, mounted by the dashboard shell:
   it feeds the status bar, opens the page an agent is working on, and
   highlights the change there. */
import { useAppDb } from "@repo/app-db/react";
import type { AppDb } from "@repo/app-db/collections/types";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";
import { agentsClient, type AgentCall } from "../agents-client";
import { flashTexts } from "../highlight/flash-texts";
import { afterCall, afterNavigation, afterQuiet, QUIET_MS } from "./agent-run";
import { getAgentRun, getFollowAgent, updateAgentRun } from "./agent-store";
import { isShowing, pageForWrites, resumeIdOf } from "./target";

/** How long a change may take to reach the page after Go reported it. */
const ARRIVAL_MS = 2000;
const POLL_MS = 40;

/** Checks until `ready` says yes. Gives up quietly: the edit itself is safe either way. */
async function until({ ready }: { ready: () => boolean }): Promise<boolean> {
  const deadline = performance.now() + ARRIVAL_MS;
  while (!ready()) {
    if (performance.now() > deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return true;
}

/** Someone typing, or answering a dialog, is never moved to another page. */
export function userIsBusy(): boolean {
  if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return true;
  const focused = document.activeElement;
  return (
    document.hasFocus() &&
    focused instanceof HTMLElement &&
    (focused.isContentEditable || focused.matches("input, textarea, select"))
  );
}

function resumeArrived({ db, target }: { db: AppDb; target: string }): boolean {
  const id = resumeIdOf({ path: target });
  return id === null || db.collections.resume.has(id);
}

export function useAgentLive() {
  const db = useAppDb();
  const navigate = useNavigate();
  const router = useRouter();
  const href = useLocation({ select: (location) => location.href });

  useEffect(() => {
    updateAgentRun({ change: (run) => afterNavigation({ run, path: href }) });
  }, [href]);

  useEffect(() => {
    let quietTimer: ReturnType<typeof setTimeout> | undefined;
    // Only the newest change may move the page; an older one still waiting for
    // its row would drag the user back.
    let latest = 0;

    async function follow(call: AgentCall) {
      latest += 1;
      const mine = latest;
      const current = router.state.location.href;
      const target = pageForWrites({
        writes: call.writes,
        resumes: db.collections.resume.toArray,
        current,
        previous: getAgentRun().target,
      });
      if (!target) return;
      updateAgentRun({ change: (run) => ({ ...run, target }) });

      const following = getFollowAgent() && !getAgentRun().held;
      if (following && !isShowing({ target, current })) {
        // A new résumé is reported a moment before its row gets here, and its
        // page would say "not found" until then.
        await until({ ready: () => resumeArrived({ db, target }) });
        if (mine !== latest || getAgentRun().held || userIsBusy()) return;
        updateAgentRun({ change: (run) => ({ ...run, followed: target }) });
        await navigate({ href: target });
      } else if (following) {
        updateAgentRun({ change: (run) => ({ ...run, followed: current }) });
      }
      if (call.texts.length === 0) return;
      await until({
        ready: () => flashTexts({ texts: call.texts, scroll: following && !userIsBusy() }),
      });
    }

    const off = agentsClient.onActivity({
      listener: (call) => {
        updateAgentRun({ change: (run) => afterCall({ run, call }) });
        clearTimeout(quietTimer);
        quietTimer = setTimeout(() => {
          updateAgentRun({ change: (run) => afterQuiet({ run, now: Date.now() }) });
        }, QUIET_MS + 100);
        if (call.outcome === "finished") {
          toast.success(`${getAgentRun().name} finished`, { description: call.message });
        } else if (call.writes.length > 0) {
          follow(call).catch((error: unknown) => console.error("[agents] follow", error));
        }
      },
    });
    return () => {
      off();
      clearTimeout(quietTimer);
    };
  }, [db, navigate, router]);
}
