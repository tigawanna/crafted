/* Web-only "JSON" import action for the résumé list (uses the assistant's résumé tools). */
import { Button } from "@/components/ui/button";
import { FileUp } from "lucide-react";
import { useState } from "react";
import { ImportResumeJsonDialog } from "./ImportResumeJsonDialog";

export function ImportResumeJsonButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        data-test="import-resume-json-btn"
      >
        <FileUp className="mr-1 size-4" /> JSON
      </Button>
      <ImportResumeJsonDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
