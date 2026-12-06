import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar, AvatarFallback } from "../../src/ui/avatar";
import { Kbd, KbdGroup } from "../../src/ui/kbd";
import { Progress } from "../../src/ui/progress";
import { Separator } from "../../src/ui/separator";
import { Skeleton } from "../../src/ui/skeleton";
import { Spinner } from "../../src/ui/spinner";
import { Toggle } from "../../src/ui/toggle";

const meta = {
  title: "UI/Feedback",
  component: Avatar,
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AvatarFallbackOnly: Story = {
  render: () => (
    <Avatar>
      <AvatarFallback>DW</AvatarFallback>
    </Avatar>
  ),
};

export const Loading: Story = {
  render: () => (
    <div className="flex w-64 flex-col gap-4">
      <div className="flex items-center gap-2">
        <Spinner />
        <span className="text-sm">Saving draft…</span>
      </div>
      <Progress value={42} />
      <Skeleton className="h-16 w-full" />
      <Separator />
      <KbdGroup>
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>
      <Toggle aria-label="Bold">B</Toggle>
    </div>
  ),
};
