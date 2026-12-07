import type { Meta, StoryObj } from "@storybook/react-vite";
import { sampleLibrarySeed } from "@repo/app-db/memory/sample-library";
import { appDbLoader, withAppDb } from "../../.storybook/decorators/app-db";
import { withDashboardRoute } from "../../.storybook/decorators/router";
import { NoteList } from "../../src/library/notes/NoteList";

const meta = {
  title: "Library/Notes",
  component: NoteList,
  decorators: [withDashboardRoute({ path: "notes/", initialUrl: "/notes" }), withAppDb],
  loaders: [appDbLoader({ seed: sampleLibrarySeed })],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof NoteList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Cards: Story = {};

export const Table: Story = {
  parameters: { routerUrl: "/notes?view=table" },
};

export const Empty: Story = {
  loaders: [appDbLoader()],
};
