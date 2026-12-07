import type { Meta, StoryObj } from "@storybook/react-vite";
import { sampleLibrarySeed } from "@repo/app-db/memory/sample-library";
import { appDbLoader, withAppDb } from "../../.storybook/decorators/app-db";
import { withDashboardRoute } from "../../.storybook/decorators/router";
import { LibraryQuickLinks } from "../../src/dashboard-home/LibraryQuickLinks";
import { RecentResumes } from "../../src/dashboard-home/RecentResumes";

const meta = {
  title: "Dashboard/Home",
  component: RecentResumes,
  decorators: [withDashboardRoute({ path: "/", initialUrl: "/" }), withAppDb],
  loaders: [appDbLoader({ seed: sampleLibrarySeed })],
  parameters: { layout: "padded" },
} satisfies Meta<typeof RecentResumes>;

export default meta;
type Story = StoryObj<typeof meta>;

const noop = () => {};

export const WithResumes: Story = {
  args: {
    onStartFromJob: noop,
  },
};

export const EmptyLibrary: Story = {
  loaders: [appDbLoader()],
  args: { onStartFromJob: noop, onCreateFromScratch: noop },
};

export const WithoutAssistant: Story = {
  args: {},
};

export const Library: Story = {
  render: () => <LibraryQuickLinks />,
};
