import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../../src/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../src/ui/tooltip";

const meta = {
  title: "UI/Tooltip",
  component: Tooltip,
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OnButton: Story = {
  render: () => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="outline">Sync</Button>
      </TooltipTrigger>
      <TooltipContent>Push local events</TooltipContent>
    </Tooltip>
  ),
};
