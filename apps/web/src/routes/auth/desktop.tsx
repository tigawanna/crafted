import { AppConfig } from "@/utils/system";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AuthSplitShell } from "./-components/AuthSplitShell";
import { DesktopHandoffComponent } from "./-components/DesktopHandoffComponent";

/** Loose here; the component validates against the shared contract and explains failures. */
const searchparams = z.object({
  codeChallenge: z.string().catch(""),
  state: z.string().catch(""),
  redirectUri: z.string().catch(""),
});

export const Route = createFileRoute("/auth/desktop")({
  ssr: false,
  component: DesktopHandoffPage,
  validateSearch: (search) => searchparams.parse(search),
  beforeLoad(ctx) {
    if (!ctx.context?.viewer?.user) {
      throw redirect({ to: "/auth", search: { returnTo: ctx.location.href } });
    }
  },
  head: () => ({
    meta: [
      {
        title: `${AppConfig.name} | Sign in to desktop`,
        description: "Finish signing in to the desktop app",
      },
    ],
  }),
});

function DesktopHandoffPage() {
  const search = Route.useSearch();
  return (
    <AuthSplitShell>
      <DesktopHandoffComponent {...search} />
    </AuthSplitShell>
  );
}
