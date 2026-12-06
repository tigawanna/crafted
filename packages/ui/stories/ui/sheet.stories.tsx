import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../../src/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../src/ui/sheet";

const meta = {
  title: "UI/Sheet",
  component: Sheet,
} satisfies Meta<typeof Sheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FromRight: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Library</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Pick an experience</SheetTitle>
          <SheetDescription>Attach a library item to this résumé section.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
};
