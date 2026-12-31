import { ResponsiveGenericToolbar } from "@/routes/auth/-components/ResponsiveGenericToolbar";
import { connectGithubMutationOptions } from "@/data-access-layer/github/auth";
import { readGithubToken } from "@/data-access-layer/github/github-session";
import { returnToNavigate } from "@/services/auth/return-to";
import { AppConfig } from "@/utils/system";
import { unwrapUnknownError } from "@repo/utils/errors";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { GithubIcon } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

const searchparams = z.object({
  returnTo: z.string().default("/"),
});

export const Route = createFileRoute("/auth/github")({
  ssr: false,
  component: RouteComponent,
  validateSearch: (search) => searchparams.parse(search),
  async beforeLoad(ctx) {
    const viewer = ctx.context?.viewer;
    const returnTo = ctx.search?.returnTo ?? "/";
    if (viewer?.user && readGithubToken()) {
      throw redirect({ to: returnTo });
    }
  },
  head: () => ({
    meta: [
      {
        title: `${AppConfig.name} | GitHub Sign in`,
        description: "Sign in to manage your GitHub repositories and exports",
      },
    ],
  }),
});

function RouteComponent() {
  const { returnTo } = Route.useSearch();
  const router = useRouter();
  const navigate = useNavigate();
  const mutation = useMutation({
    ...connectGithubMutationOptions,
    async onSuccess() {
      await router.invalidate();
      void navigate(returnToNavigate({ value: returnTo }));
    },
    onError(error: unknown) {
      toast.error("Could not connect GitHub", { description: unwrapUnknownError(error).message });
    },
  });

  return (
    <div className="flex min-h-screen flex-col items-center justify-center">
      <ResponsiveGenericToolbar>
        <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
          <div className="bg-base-300/40 pointer-events-none absolute inset-0 backdrop-blur-[2px]" />

          <div className="bg-base-100/95 border-base-content/10 relative w-full max-w-md rounded-2xl border p-8 shadow-[0_22px_48px_rgba(0,0,0,0.12)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_24px_56px_rgba(16,185,129,0.18)]">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="bg-base-200 text-base-content grid size-14 place-items-center rounded-full">
                <GithubIcon className="size-7" />
              </div>
              <h1 className="text-2xl font-semibold tracking-tight">Sign in with GitHub</h1>
              <p className="text-base-content/70 text-sm">
                Connect your account to list your public repositories.
              </p>
            </div>

            <button
              type="button"
              data-test="github-signin-btn"
              disabled={mutation.isPending}
              className="btn btn-primary mt-7 w-full"
              onClick={() => mutation.mutate()}
            >
              <GithubIcon className="size-4" />
              {mutation.isPending ? "Waiting for GitHub..." : "Continue with GitHub"}
            </button>
          </div>
        </div>
      </ResponsiveGenericToolbar>
    </div>
  );
}
