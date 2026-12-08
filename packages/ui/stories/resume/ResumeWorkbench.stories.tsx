import type { Meta, StoryObj } from "@storybook/react-vite";
import { sampleLibrarySeed } from "@repo/app-db/memory/sample-library";
import {
  workbenchTabSchema,
  type WorkbenchTab,
} from "@repo/isomorphic/agentic/tool-schemas/resume/index";
import { useSearch } from "@tanstack/react-router";
import { appDbLoader, withAppDb } from "../../.storybook/decorators/app-db";
import { withQueryClient } from "../../.storybook/decorators/query-client";
import { withDashboardRoute } from "../../.storybook/decorators/router";
import { jsonWorkbenchPanel, promptWorkbenchPanel } from "../../src/resume/workbench/panels";
import { ResumeWorkbench } from "../../src/resume/workbench/ResumeWorkbench";
import { ResumeWorkbenchView } from "../../src/resume/workbench/ResumeWorkbenchView";

/** The shared workbench on the sample library, as desktop mounts it (no AI tab). */
function WorkbenchStory({ resumeId, tab }: { resumeId: string; tab: WorkbenchTab }) {
  // Tab clicks navigate with ?tab=; the story arg is the starting tab.
  const search: Record<string, unknown> = useSearch({ strict: false });
  const activeTab = workbenchTabSchema.catch(tab).parse(search.tab);
  return (
    <ResumeWorkbench key={resumeId} resumeId={resumeId}>
      <ResumeWorkbenchView
        tab={activeTab}
        panels={[jsonWorkbenchPanel(), promptWorkbenchPanel()]}
      />
    </ResumeWorkbench>
  );
}

const meta = {
  title: "Resume/Workbench",
  component: WorkbenchStory,
  decorators: [
    withDashboardRoute({ path: "resumes/$resumeId/", initialUrl: "/resumes/resume-frontend" }),
    withAppDb,
    withQueryClient,
  ],
  loaders: [appDbLoader({ seed: sampleLibrarySeed })],
  parameters: { layout: "fullscreen" },
  args: { resumeId: "resume-frontend", tab: "edit" },
} satisfies Meta<typeof WorkbenchStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Edit: Story = {};

export const Json: Story = { args: { tab: "json" } };

export const Prompt: Story = { args: { tab: "prompt" } };

export const NotFound: Story = { args: { resumeId: "missing" } };
