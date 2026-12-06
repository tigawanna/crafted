import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../src/ui/tabs";

const meta = {
  title: "UI/Tabs",
  component: Tabs,
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ResumeWorkbench: Story = {
  render: () => (
    <Tabs defaultValue="edit" className="w-96">
      <TabsList>
        <TabsTrigger value="edit">Edit</TabsTrigger>
        <TabsTrigger value="preview">Preview</TabsTrigger>
        <TabsTrigger value="ai">AI</TabsTrigger>
      </TabsList>
      <TabsContent value="edit">Form fields for the open résumé.</TabsContent>
      <TabsContent value="preview">PDF preview.</TabsContent>
      <TabsContent value="ai">Assistant thread.</TabsContent>
    </Tabs>
  ),
};
