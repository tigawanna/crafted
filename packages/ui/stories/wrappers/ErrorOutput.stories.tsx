import type { Meta, StoryObj } from "@storybook/react-vite";
import { ErrorOutput } from "../../src/wrappers/ErrorOutput";

const meta = {
  title: "Wrappers/ErrorOutput",
  component: ErrorOutput,
  args: {
    error: { name: "SyncError", message: "Could not push the local outbox." },
  },
} satisfies Meta<typeof ErrorOutput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
