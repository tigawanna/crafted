import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "../../src/ui/input";
import { Label } from "../../src/ui/label";
import { Textarea } from "../../src/ui/textarea";

const meta = {
  title: "UI/Input",
  component: Input,
  args: { placeholder: "Full name" },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = {
  args: { disabled: true, value: "Locked" },
};

export const Invalid: Story = {
  args: { "aria-invalid": true, defaultValue: "not-an-email" },
};

export const WithLabel: Story = {
  render: () => (
    <div className="grid w-72 gap-2">
      <Label htmlFor="job-title">Target role</Label>
      <Input id="job-title" placeholder="Staff engineer" />
    </div>
  ),
};

export const TextareaField: Story = {
  render: () => (
    <div className="grid w-80 gap-2">
      <Label htmlFor="summary">Summary</Label>
      <Textarea id="summary" placeholder="A few sentences about your work…" />
    </div>
  ),
};
