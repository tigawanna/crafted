import type { PromptAreaHandle } from "../../prompt-area/types";
import { useAppDb, useAppDbUserId } from "@repo/app-db/react";
import type { DashboardToolContext, ResumeHandoff } from "@repo/ai-chat/tools/tool-context";
import {
  CONTINUE_AFTER_ERROR_PROMPT,
  STALLED_INTERRUPT_MESSAGE,
  failedRunHasReply,
} from "@repo/ai-chat/openrouter/chat-error";
import { isApiKeyErrorMessage } from "@repo/ai-chat/openrouter/is-api-key-error";
import { aiModelLabels } from "@repo/ai-chat/openrouter/model-labels";
import { newId } from "@repo/app-db/rows/row-helpers";
import { getSessionChars } from "../resume-ai/resume-ai-message-utils";
import { dashboardChatConnection } from "@repo/ai-chat/client/chat-connections";
import { useChat } from "@tanstack/ai-react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  assistantRouteKey,
  assistantThreadId,
  conversationIdFromThread,
  conversationStateKey,
  createConversation,
  deleteConversation,
  firstUserTitle,
  loadConversations,
  migrateLegacyConversation,
  newestForRoute,
  touchConversation,
  type AssistantConversation,
} from "@repo/ai-chat/tools/assistant-conversations";
import {
  INITIAL_CONTEXT_COMPACTION,
  reduceContextCompaction,
} from "@repo/ai-chat/chat/context-compaction";
import { appendChatMessages } from "@repo/ai-chat/chat/event-sourced-chat-persistence";
import { createLocalChatPersistence } from "@repo/ai-chat/chat/local-chat-persistence";
import { pageAssistantClientTools } from "@repo/ai-chat/tools/page-assistant-client-tools";
import { instrumentClientTools } from "@repo/ai-chat/tools/inspector/instrument";
import { useAttachedTools } from "../dashboard-assistant/tool-inspector/use-inspector-store";
import { pageHeader, resolvePageContext } from "@repo/ai-chat/dashboard/page-context";
import {
  experienceGroup,
  experienceSnapshotText,
  readFocus,
} from "../dashboard-assistant/page-focus";
import {
  buildHandoffMessage,
  handoffPrompt,
  isHandoffMessage,
  queueHandoffPrompt,
} from "@repo/ai-chat/chat/resume-handoff";
import { useAssistantSkillInstructions } from "./use-assistant-skill-instructions";
import { useEventSourcedAiSettings } from "./use-event-sourced-ai-settings";
import { useSendPastApprovals } from "./use-send-past-approvals";

function localDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function stringParams(params: Record<string, unknown>) {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

// Dev builds time every tool call the model makes, for the tool inspector.
if (import.meta.env.DEV) instrumentClientTools({ tools: pageAssistantClientTools });

export const OPEN_ASSISTANT_EVENT = "dashboard-assistant-open";

export function openDashboardAssistant(options?: {
  fresh?: boolean;
  prompt?: string;
  send?: boolean;
}) {
  window.dispatchEvent(
    new CustomEvent(OPEN_ASSISTANT_EVENT, {
      detail: {
        fresh: options?.fresh === true,
        prompt: options?.prompt,
        send: options?.send === true,
      },
    }),
  );
}

/** The dashboard assistant's chat. Lives in the dashboard layout, so it survives navigation. */
export function useDashboardAssistantChat(options: { onHandedOff: () => void }) {
  const { settings, slopGuard } = useEventSourcedAiSettings();
  const dashboardSkills = useAssistantSkillInstructions("dashboard");
  const experienceSkills = useAssistantSkillInstructions("experience");
  const db = useAppDb();
  const viewerId = useAppDbUserId();
  const router = useRouter();
  const match = useRouterState({
    select: (state) => {
      const leaf = state.matches[state.matches.length - 1];
      return {
        routeId: leaf?.routeId ?? "",
        pathname: state.location.pathname,
        params: stringParams(leaf?.params ?? {}),
      };
    },
  });
  const composerRef = useRef<PromptAreaHandle>(null);
  const endOfMessagesRef = useRef<HTMLDivElement>(null);
  const userId = viewerId ?? "";
  const isReady = !!settings;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const activeIdRef = useRef("");
  const groupIdsRef = useRef<string[]>([]);
  const packRef = useRef(resolvePageContext(match.routeId).toolPack);
  const [persistence] = useState(() =>
    createLocalChatPersistence<typeof pageAssistantClientTools>(
      () => conversationStateKey(userIdRef.current, activeIdRef.current),
      {
        keyForThread: (threadId) =>
          conversationStateKey(userIdRef.current, conversationIdFromThread(threadId)),
      },
    ),
  );
  const pendingHandoffRef = useRef<ResumeHandoff | null>(null);
  const changesRef = useRef<DashboardToolContext["changes"]>([]);
  const [turn, setTurn] = useState(0);
  const [compaction, setCompaction] = useState(INITIAL_CONTEXT_COMPACTION);
  const [activeId, setActiveId] = useState("");
  const [conversations, setConversations] = useState<AssistantConversation[]>([]);
  const indexedUserRef = useRef<string | null>(null);
  const pinnedRef = useRef(false);
  const appliedRouteRef = useRef<string | null>(null);
  const queuedRouteRef = useRef<string | null>(null);

  const page = resolvePageContext(match.routeId);
  const group =
    page.toolPack === "experience" ? experienceGroup(db, match.params.experienceId) : null;
  groupIdsRef.current = group?.titles.map((title) => title.id) ?? [];
  packRef.current = page.toolPack;
  const focus = readFocus(
    db,
    page.focus.collection,
    page.focus.param ? match.params[page.focus.param] : undefined,
  );
  const routeKey = assistantRouteKey(match.routeId, match.params, group?.key ?? null);
  const routeLabel = pageHeader(page.label, group?.label ?? focus?.title ?? null);
  const routeKeyRef = useRef(routeKey);
  const routeLabelRef = useRef(routeLabel);
  routeKeyRef.current = routeKey;
  routeLabelRef.current = routeLabel;

  const context: DashboardToolContext = {
    db,
    userId,
    getActiveResumeId: () => null,
    setActiveResumeId() {},
    openResume() {},
    changes: changesRef.current,
    handOff(handoff) {
      pendingHandoffRef.current = handoff;
    },
    getGroupTitleIds: () => groupIdsRef.current,
    getActiveConversationId: () => activeIdRef.current,
    getToolPack: () => packRef.current,
  };

  const attachedTools = useAttachedTools();
  const inspectorTools = import.meta.env.DEV ? [...attachedTools] : [];

  const activeConversation =
    conversations.find((conversation) => conversation.id === activeId) ?? null;
  const skillInstructions = page.toolPack === "experience" ? experienceSkills : dashboardSkills;

  const chat = useChat({
    threadId: assistantThreadId(activeId || "pending"),
    connection: dashboardChatConnection({ getUserId: () => userIdRef.current }),
    persistence,
    tools: pageAssistantClientTools,
    context,
    queue: "drop",
    devtools: { name: "Dashboard assistant" },
    onCustomEvent(eventType, data) {
      setCompaction((state) => reduceContextCompaction(state, eventType, data, turn));
    },
    forwardedProps: {
      today: localDate(),
      slopGuard,
      skillInstructions,
      apiKey: settings?.apiKey,
      model: settings?.model,
      routing: settings?.routing,
      conversationId: activeId,
      ...(inspectorTools.length > 0 ? { inspectorTools } : {}),
      page: {
        routeId: page.routeId,
        pathname: match.pathname,
        label: page.label,
        summary: page.summary,
        instructions: page.instructions,
        toolPack: page.toolPack,
        params: match.params,
        focus,
        conversationStartedOn: activeConversation?.routeLabel ?? routeLabel,
        experienceSnapshot:
          page.toolPack === "experience"
            ? experienceSnapshotText(db, match.params.experienceId)
            : "",
      },
    },
  });

  const { messages, isLoading, status } = chat;

  function refreshIndex() {
    setConversations(loadConversations(localStorage, userIdRef.current));
  }

  function activate(id: string) {
    persistence.flush();
    activeIdRef.current = id;
    setActiveId(id);
    refreshIndex();
  }

  useEffect(() => {
    if (indexedUserRef.current !== userId) {
      indexedUserRef.current = userId;
      appliedRouteRef.current = null;
    }
    if (isLoading) {
      queuedRouteRef.current = routeKey;
      return;
    }
    const nextKey = queuedRouteRef.current ?? routeKey;
    queuedRouteRef.current = null;
    if (pinnedRef.current && appliedRouteRef.current === nextKey && activeIdRef.current) {
      const current = loadConversations(localStorage, userId).find(
        (conversation) => conversation.id === activeIdRef.current,
      );
      if (current && current.routeLabel !== routeLabel && current.routeKey === nextKey) {
        touchConversation(localStorage, userId, current.id, { routeLabel, now: current.updatedAt });
        refreshIndex();
      }
      return;
    }
    if (appliedRouteRef.current === nextKey && activeIdRef.current) {
      const current = loadConversations(localStorage, userId).find(
        (conversation) => conversation.id === activeIdRef.current,
      );
      if (current && current.routeKey === nextKey && current.routeLabel !== routeLabel) {
        touchConversation(localStorage, userId, current.id, { routeLabel, now: current.updatedAt });
        refreshIndex();
      }
      return;
    }
    pinnedRef.current = false;
    appliedRouteRef.current = nextKey;
    migrateLegacyConversation(localStorage, userId);
    const list = loadConversations(localStorage, userId);
    const newest = newestForRoute(list, nextKey);
    const next =
      newest ??
      createConversation(localStorage, userId, {
        id: newId(),
        routeKey: nextKey,
        routeLabel,
      });
    activate(next.id);
  }, [routeKey, routeLabel, isLoading, userId]);

  useEffect(() => {
    if (!activeId || messages.length === 0) return;
    const title = firstUserTitle(messages);
    const current = conversations.find((conversation) => conversation.id === activeId);
    if (!current) return;
    const nextTitle = title && current.title === current.routeLabel ? title : current.title;
    if (nextTitle === current.title && current.messageCount === messages.length) return;
    touchConversation(localStorage, userId, activeId, {
      title: nextTitle,
      messageCount: messages.length,
    });
    refreshIndex();
  }, [messages, activeId, userId, conversations]);

  useEffect(() => {
    if (!isLoading) persistence.flush();
  }, [isLoading, persistence]);

  useEffect(() => {
    window.addEventListener("pagehide", persistence.flush);
    return () => {
      window.removeEventListener("pagehide", persistence.flush);
      persistence.flush();
    };
  }, [persistence]);
  const { onHandedOff } = options;

  useEffect(() => {
    const handoff = pendingHandoffRef.current;
    if (!handoff || isLoading) return;
    pendingHandoffRef.current = null;
    appendChatMessages(db, userId, handoff.resumeId, [buildHandoffMessage(handoff)], {
      replaceTrailing: isHandoffMessage,
    });
    queueHandoffPrompt(handoff.resumeId, handoffPrompt(handoff));
    onHandedOff();
    void router.navigate({
      to: "/resumes/$resumeId",
      params: { resumeId: handoff.resumeId },
      search: { tab: "ai" },
    });
  }, [isLoading, db, onHandedOff, router, userId]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, isLoading, status, activeId]);

  const { awaitingApproval, releaseStuckRun, send, stalled } = useSendPastApprovals(chat);

  async function sendText(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isLoading || !isReady || !activeId) return false;
    setTurn((value) => value + 1);
    return send(trimmed);
  }

  async function retryLastRun() {
    if (isLoading || !isReady) return;
    setTurn((value) => value + 1);
    releaseStuckRun();
    if (failedRunHasReply(messages)) await send(CONTINUE_AFTER_ERROR_PROMPT);
    else await chat.reload();
  }

  function clear() {
    if (activeIdRef.current)
      deleteConversation(localStorage, userIdRef.current, activeIdRef.current);
    const next = createConversation(localStorage, userIdRef.current, {
      id: newId(),
      routeKey: routeKeyRef.current,
      routeLabel: routeLabelRef.current,
    });
    setCompaction(INITIAL_CONTEXT_COMPACTION);
    pinnedRef.current = false;
    activate(next.id);
  }

  function startNew() {
    const next = createConversation(localStorage, userIdRef.current, {
      id: newId(),
      routeKey: routeKeyRef.current,
      routeLabel: routeLabelRef.current,
    });
    pinnedRef.current = false;
    setCompaction(INITIAL_CONTEXT_COMPACTION);
    activate(next.id);
  }

  function selectConversation(id: string) {
    pinnedRef.current = true;
    setCompaction(INITIAL_CONTEXT_COMPACTION);
    activate(id);
  }

  const errorMessage = stalled ? STALLED_INTERRUPT_MESSAGE : (chat.error?.message ?? null);
  const { modelLabel, routingLabel } = aiModelLabels(settings);

  return {
    activeModelLabel: modelLabel,
    activeRoutingLabel: routingLabel,
    apiKeyRejected: isApiKeyErrorMessage(errorMessage),
    awaitingApproval,
    chat,
    clear,
    conversations,
    selectConversation,
    startNew,
    activeConversationId: activeId,
    page,
    toolContext: context,
    routeLabel,
    suggestions: page.suggestions,
    compacting: compaction.running?.turn === turn,
    lastCompaction: compaction.last,
    compactedThisTurn: compaction.last?.turn === turn,
    composerRef,
    endOfMessagesRef,
    errorMessage,
    isLoading,
    isReady,
    messages,
    retryLastRun,
    sendText,
    sessionChars: getSessionChars(messages),
    sessionGenerating: chat.sessionGenerating,
    settings,
    status,
    stop: chat.stop,
  };
}
