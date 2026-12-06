import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox } from "../../src/ui/checkbox";
import { Label } from "../../src/ui/label";
import { RadioGroup, RadioGroupItem } from "../../src/ui/radio-group";
import { Switch } from "../../src/ui/switch";

const meta = {
  title: "UI/Controls",
  component: Checkbox,
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CheckboxRow: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Checkbox id="consent" defaultChecked />
      <Label htmlFor="consent">Include analytics</Label>
    </div>
  ),
};

export const SwitchRow: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Switch id="managed-sync" defaultChecked />
      <Label htmlFor="managed-sync">Managed sync</Label>
    </div>
  ),
};

export const RadioList: Story = {
  render: () => (
    <RadioGroup defaultValue="pdf" className="w-56">
      <div className="flex items-center gap-2">
        <RadioGroupItem value="pdf" id="fmt-pdf" />
        <Label htmlFor="fmt-pdf">PDF</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="json" id="fmt-json" />
        <Label htmlFor="fmt-json">JSON</Label>
      </div>
    </RadioGroup>
  ),
};
