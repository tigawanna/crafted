import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../../src/ui/accordion";

const meta = {
  title: "UI/Accordion",
  component: Accordion,
} satisfies Meta<typeof Accordion>;

export default meta;
type Story = StoryObj<typeof Accordion>;

export const Faq: Story = {
  render: () => (
    <Accordion type="single" collapsible className="w-96">
      <AccordionItem value="sync">
        <AccordionTrigger>Where is my data?</AccordionTrigger>
        <AccordionContent>Events stay on this device until managed sync runs.</AccordionContent>
      </AccordionItem>
      <AccordionItem value="ai">
        <AccordionTrigger>Does AI need credits?</AccordionTrigger>
        <AccordionContent>Hosted models do. Bring-your-own key does not.</AccordionContent>
      </AccordionItem>
    </Accordion>
  ),
};
