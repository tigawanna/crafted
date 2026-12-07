/* Workbench page shell: header, template save, and tabs. Edit is always there; hosts add the rest. */
import {
  workbenchTabSchema,
  type WorkbenchTab,
} from "@repo/isomorphic/agentic/tool-schemas/resume/index";
import { unwrapUnknownError } from "@repo/utils/errors";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Save } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "../../ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../ui/tabs";
import { ResumeEditPanel } from "../ResumeEditPanel";
import { useResumeWorkspace } from "../resume-workspace/ResumeWorkspaceContext";
import { useResumeWorkbenchActions, useWorkbenchTemplate } from "./workbench-context";

export type WorkbenchPanel = {
  value: Exclude<WorkbenchTab, "edit">;
  label: string;
  content: ReactNode;
  /** Keep the panel mounted while hidden (editors that hold local state). */
  forceMount?: boolean;
  className?: string;
  triggerDataTest?: string;
};

type ResumeWorkbenchViewProps = {
  tab: WorkbenchTab;
  /** Host tabs after Edit, in order. A `tab` the host does not offer falls back to Edit. */
  panels?: WorkbenchPanel[];
  /** Host buttons left of "Save template". */
  headerActions?: ReactNode;
  /** Host dialogs mounted once under the page. */
  footer?: ReactNode;
};

export function ResumeWorkbenchView({
  tab,
  panels = [],
  headerActions,
  footer,
}: ResumeWorkbenchViewProps) {
  const workspace = useResumeWorkspace();
  const { resume } = workspace;
  const { templateId, hasUnsavedChange } = useWorkbenchTemplate();
  const { goToTab } = useResumeWorkbenchActions();
  const activeTab = panels.some((panel) => panel.value === tab) ? tab : "edit";

  async function handleSaveTemplate() {
    try {
      await workspace.updateMetadata({
        name: resume.name,
        fullName: resume.fullName,
        headline: resume.headline,
        description: resume.description,
        templateId,
      });
      toast.success("Template saved");
    } catch (err: unknown) {
      toast.error("Failed to save template", { description: unwrapUnknownError(err).message });
    }
  }

  return (
    <div className="flex w-full flex-col gap-6 pb-24" data-test="resume-workbench">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Button asChild variant="ghost" size="icon-sm">
            <Link to="/resumes" aria-label="Back to résumés">
              <ArrowLeft />
            </Link>
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold">{resume.name}</h1>
            {resume.headline ? (
              <p className="text-muted-foreground mt-1 truncate text-sm">{resume.headline}</p>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {headerActions}
          <Button
            type="button"
            onClick={() => void handleSaveTemplate()}
            disabled={!hasUnsavedChange}
            className="gap-2"
            size="sm"
            data-test="resume-save-button"
          >
            <Save className="size-4" />
            {hasUnsavedChange ? "Save template" : "Saved"}
          </Button>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => void goToTab(workbenchTabSchema.catch("edit").parse(value))}
        className="w-full"
      >
        <TabsList className="w-[95%]">
          <TabsTrigger value="edit">Edit</TabsTrigger>
          {panels.map((panel) => (
            <TabsTrigger key={panel.value} value={panel.value} data-test={panel.triggerDataTest}>
              {panel.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="edit" forceMount className="mt-4 data-[state=inactive]:hidden">
          <ResumeEditPanel />
        </TabsContent>

        {panels.map((panel) => (
          <TabsContent
            key={panel.value}
            value={panel.value}
            forceMount={panel.forceMount ? true : undefined}
            className={
              panel.forceMount
                ? `mt-4 data-[state=inactive]:hidden ${panel.className ?? ""}`
                : `mt-4 ${panel.className ?? ""}`
            }
          >
            {panel.content}
          </TabsContent>
        ))}
      </Tabs>

      {footer}
    </div>
  );
}
