import type { Meta, StoryObj } from "@storybook/react-vite";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../src/ui/select";

const meta = {
  title: "UI/Select",
  component: Select,
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Template: Story = {
  render: () => (
    <Select defaultValue="onyx">
      <SelectTrigger className="w-56">
        <SelectValue placeholder="Template" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="onyx">Onyx</SelectItem>
        <SelectItem value="paper">Paper</SelectItem>
        <SelectItem value="serif">Serif</SelectItem>
      </SelectContent>
    </Select>
  ),
};
