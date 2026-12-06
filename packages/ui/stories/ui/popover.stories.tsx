import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../../src/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../src/ui/popover";

const meta = {
  title: "UI/Popover",
  component: Popover,
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Help: Story = {
  render: () => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          Credits
        </Button>
      </PopoverTrigger>
      <PopoverContent>
        <p className="text-sm">Hosted AI spends one credit per model turn.</p>
      </PopoverContent>
    </Popover>
  ),
};
