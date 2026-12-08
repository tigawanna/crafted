/* Header actions for a library list: host buttons, then "Add". */
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../ui/button";

type LibraryListActionsProps = {
  /** Host-only buttons before "Add" (web: legacy import). */
  extraActions?: ReactNode;
  onAdd: () => void;
  dataTest: string;
};

export function LibraryListActions({ extraActions, onAdd, dataTest }: LibraryListActionsProps) {
  return (
    <>
      {extraActions}
      <Button variant="outline" size="sm" onClick={onAdd} data-test={dataTest}>
        <Plus className="mr-1 size-4" /> Add
      </Button>
    </>
  );
}
