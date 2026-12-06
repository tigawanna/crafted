import type { Meta, StoryObj } from "@storybook/react-vite";
import { Loader } from "../../src/ui/loader";

const meta = {
  title: "UI/Loader",
  component: Loader,
  args: { variant: "dots-pulse", size: "lg" },
} satisfies Meta<typeof Loader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DotsPulse: Story = {};

export const Gallery: Story = {
  render: () => (
    <div className="grid grid-cols-4 gap-6 p-2">
      {(["classic-spinner", "dots-pulse", "pulse-ring", "bars", "orbit", "infinity"] as const).map(
        (variant) => (
          <div key={variant} className="flex flex-col items-center gap-2">
            <Loader variant={variant} size="lg" />
            <span className="text-muted-foreground text-xs">{variant}</span>
          </div>
        ),
      )}
    </div>
  ),
};
