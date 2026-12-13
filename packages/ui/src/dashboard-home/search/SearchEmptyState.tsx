/* Shown before anything is typed: a nudge plus a way to start a résumé from nothing. */
import { useState } from "react";
import { WhiskersIcon } from "../../icon/WhiskersIcon";
import { ResumeCreateFormDialog } from "../../library/resumes/ResumeCreateForm";
import { Button } from "../../ui/button";

export function SearchEmptyState() {
  const [createOpen, setCreateOpen] = useState(false);
  return (
    <div
      className="mx-auto flex h-full max-w-sm flex-col items-center gap-4 py-16 text-center"
      data-test="dashboard-search-empty"
    >
      <WhiskersIcon className="size-16 text-primary" />
      <div className="flex flex-col gap-1">
        <p className="text-base font-medium">Search your library</p>
        <p className="text-sm text-muted-foreground">
          Type above, or start a résumé with nothing in it yet.
        </p>
      </div>
      <Button
        type="button"
        onClick={() => setCreateOpen(true)}
        data-test="dashboard-search-create-resume"
      >
        Create a résumé from scratch
      </Button>
      <ResumeCreateFormDialog open={createOpen} setOpen={setCreateOpen} />
    </div>
  );
}
