import type { Meta, StoryObj } from "@storybook/react-vite";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../src/ui/table";

const meta = {
  title: "UI/Table",
  component: Table,
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Waitlist: Story = {
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Email</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>ada@example.com</TableCell>
          <TableCell>invited</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>linus@example.com</TableCell>
          <TableCell>joined</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};
