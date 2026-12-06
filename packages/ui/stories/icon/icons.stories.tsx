import type { Meta, StoryObj } from "@storybook/react-vite";
import { CabinetDocuments } from "../../src/icon/CabinetDocuments";
import { SiteIcon as OldSiteIcon } from "../../src/icon/OldSiteIcon";
import { SiteIcon } from "../../src/icon/SiteIcon";
import { WhiskersIcon } from "../../src/icon/WhiskersIcon";

const meta = {
  title: "Brand/Icons",
  component: SiteIcon,
} satisfies Meta<typeof SiteIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = {
  render: () => (
    <div className="flex items-end gap-6 text-primary">
      <div className="flex flex-col items-center gap-2">
        <SiteIcon size={48} />
        <span className="text-muted-foreground text-xs">Site</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <OldSiteIcon size={48} />
        <span className="text-muted-foreground text-xs">Old site</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <WhiskersIcon className="size-12" />
        <span className="text-muted-foreground text-xs">Whiskers</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <CabinetDocuments size={48} />
        <span className="text-muted-foreground text-xs">Cabinet</span>
      </div>
    </div>
  ),
};
