import type { Meta, StoryObj } from "@storybook/react-vite";
import { DotsPulse } from "../../src/loaders/DotsPulse";

const meta = {
  title: "Loaders/DotsPulse",
  component: DotsPulse,
} satisfies Meta<typeof DotsPulse>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Sizes: Story = {
  render: () => (
    <div className="flex items-end gap-6">
      <DotsPulse size="sm" />
      <DotsPulse size="md" />
      <DotsPulse size="lg" />
      <DotsPulse size="xl" />
    </div>
  ),
};
