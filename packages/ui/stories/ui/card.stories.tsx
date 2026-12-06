import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../../src/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../src/ui/card";

const meta = {
  title: "UI/Card",
  component: Card,
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ResumeCard: Story = {
  render: () => (
    <Card className="w-80">
      <CardHeader>
        <CardTitle>Staff engineer</CardTitle>
        <CardDescription>Last edited 2 hours ago</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Tailored for Acme. 3 experience items, 12 skills.
        </p>
      </CardContent>
      <CardFooter className="gap-2">
        <Button size="sm">Open</Button>
        <Button size="sm" variant="outline">
          Export
        </Button>
      </CardFooter>
    </Card>
  ),
};
