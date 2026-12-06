import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../../src/ui/button";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "../../src/ui/hover-card";

const meta = {
  title: "UI/HoverCard",
  component: HoverCard,
} satisfies Meta<typeof HoverCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const User: Story = {
  render: () => (
    <HoverCard>
      <HoverCardTrigger asChild>
        <Button variant="link">dennis</Button>
      </HoverCardTrigger>
      <HoverCardContent>Signed in with GitHub. Waitlist claimed.</HoverCardContent>
    </HoverCard>
  ),
};
