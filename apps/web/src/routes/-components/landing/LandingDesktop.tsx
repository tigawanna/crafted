import { ArrowUpRight, CircleHelp, Download } from "lucide-react";

import { CopyTextButton } from "@/components/custom-ui/CopyTextButton";
import { Laptop } from "@/components/ui/hairline";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import {
  DESKTOP_REPO,
  INSTALL_COMMANDS,
  INSTALLER_DOWNLOADS,
  INSTALLER_REPO,
} from "./desktop-install/commands";
import { FigureSplit, SectionIntro } from "./primitives";
import { Reveal } from "./reveal/Reveal";

const REPO = DESKTOP_REPO;
const INSTALL = [INSTALL_COMMANDS.unix, INSTALL_COMMANDS.windows];

const FACTS = [
  ["Platforms", "Linux · macOS · Windows"],
  ["Storage", "A local database on your machine"],
  ["Sync", "Your CraVfted account, or your own server"],
  ["AI", "Same assistant, your own OpenRouter key"],
] as const;

export function LandingDesktop() {
  return (
    <FigureSplit
      id="desktop"
      figure={Laptop}
      label="A laptop; the lid opens onto the workbench"
      captionLabel="fig. 05 — desktop"
      intensity={0.6}
    >
      <SectionIntro
        eyebrow="Desktop app"
        title={
          <>
            The same workbench, <span className="text-primary">on your desktop.</span>
          </>
        }
      >
        <p>
          Your library lives in a database on your machine and works offline. Sign in to keep it in
          step with the web app, or point it at a sync server you run yourself.
        </p>
      </SectionIntro>

      <Reveal delay={200}>
        <dl className="mt-8 grid max-w-xl grid-cols-1 border-t border-border/60 text-sm">
          {FACTS.map(([term, detail]) => (
            <div
              key={term}
              className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-b border-border/60 py-2.5"
            >
              <dt className="font-mono text-xs tracking-[0.2em] text-muted-foreground uppercase">
                {term}
              </dt>
              <dd className="text-base-content">{detail}</dd>
            </div>
          ))}
        </dl>
      </Reveal>

      <Reveal delay={280}>
        <div className="mt-8 flex max-w-xl flex-col gap-3" data-test="landing-desktop-install">
          <div className="border border-border/60 bg-base-100">
            <div className="border-b border-border/60 px-3 py-1.5 font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
              Download the installer
            </div>
            <div className="flex flex-col gap-3 px-3 py-3">
              <p className="text-sm text-muted-foreground">
                A small app that installs, updates and removes CraVfted for you.{" "}
                <a
                  href={`${INSTALLER_REPO}#open-it-the-first-time`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2 transition-colors hover:text-primary"
                >
                  Opening it the first time
                </a>
              </p>
              <div className="flex flex-wrap gap-2">
                {INSTALLER_DOWNLOADS.map(({ platform, href }) => (
                  <a
                    key={platform}
                    href={href}
                    className="flex items-center gap-2 border border-border/60 px-4 py-2 font-mono text-xs text-base-content transition-colors hover:border-primary/40 hover:text-primary"
                    data-test={`landing-desktop-installer-${platform.toLowerCase()}`}
                  >
                    <Download className="size-4" aria-hidden />
                    {platform}
                  </a>
                ))}
              </div>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">Or run one command in a terminal:</p>
          {INSTALL.map(({ platform, command }) => (
            <div key={platform} className="border border-border/60 bg-base-100">
              <div className="border-b border-border/60 px-3 py-1.5 font-mono text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
                {platform}
              </div>
              <div className="flex items-center gap-3 px-3 py-2">
                <code className="min-w-0 flex-1 overflow-x-auto font-mono text-xs whitespace-nowrap text-base-content">
                  <span aria-hidden className="mr-2 text-primary select-none">
                    $
                  </span>
                  {command}
                </code>
                <CopyTextButton
                  text={command}
                  label={`Copy the ${platform} install command`}
                  copiedMessage="Install command copied"
                  compact
                />
              </div>
            </div>
          ))}
        </div>
      </Reveal>

      <Reveal delay={360} className="mt-6 flex flex-wrap items-center gap-3">
        <a
          href={`${REPO}/releases`}
          target="_blank"
          rel="noreferrer"
          className="group flex items-center gap-2 bg-primary px-6 py-3 font-mono text-sm font-medium text-primary-content transition-opacity hover:opacity-90 active:scale-[0.98]"
          data-test="landing-desktop-releases"
        >
          Download from releases
          <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </a>
        <a
          href={`${REPO}/blob/main/apps/desktop/docs/install.md`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 border border-border/60 px-6 py-3 font-mono text-sm text-base-content transition-colors hover:border-primary/40 hover:text-primary"
        >
          Install guide <ArrowUpRight className="size-4" />
        </a>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Installer and commands versus direct downloads"
                className="flex size-11 items-center justify-center border border-border/60 text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                data-test="landing-desktop-install-help"
              >
                <CircleHelp className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
              The installer and the commands put the app where it can update itself. Direct
              downloads from the releases page (like the .deb) install fine, but a system install
              does not auto-update.
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </Reveal>
    </FigureSplit>
  );
}
