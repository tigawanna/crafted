import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ResourceCard,
  ResourceCardBody,
  ResourceCardFooter,
  ResourceCardHeader,
} from "../../src/resource-card/resource-card";

const meta = {
  title: "Cards/ResourceCard",
  component: ResourceCard,
} satisfies Meta<typeof ResourceCard>;

export default meta;
type Story = StoryObj<typeof ResourceCard>;

export const Experience: Story = {
  render: () => (
    <ResourceCard className="w-80">
      <ResourceCardHeader title="Staff engineer" meta={<span>Acme · 2022—now</span>} />
      <ResourceCardBody>
        Led the event-sourced résumé workspace and local-first sync.
      </ResourceCardBody>
      <ResourceCardFooter>
        <span className="text-muted-foreground text-xs">12 bullets</span>
      </ResourceCardFooter>
    </ResourceCard>
  ),
};
