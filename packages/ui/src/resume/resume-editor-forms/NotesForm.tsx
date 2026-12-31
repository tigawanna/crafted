import { useResumeWorkspace } from "../resume-workspace/ResumeWorkspaceContext";
import { useAppForm } from "@repo/libs/tanstack/form";
import { unwrapUnknownError } from "@repo/utils/errors";
import { formOptions } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChangedElsewhere } from "./synced-draft/ChangedElsewhere";
import { useIncomingEdits } from "./synced-draft/use-synced-draft";

const formOpts = formOptions({
  defaultValues: { label: "Notes", text: "" },
});

type NotesDraft = typeof formOpts.defaultValues;

export function NotesForm() {
  const { resume, updateNotes } = useResumeWorkspace();

  const mutation = useMutation({
    mutationFn: async (values: { label: string; text: string }) => updateNotes(values),
    onSuccess() {
      toast.success("Notes saved");
    },
    onError(err: unknown) {
      toast.error("Failed to save notes", {
        description: unwrapUnknownError(err).message,
      });
    },
    meta: { invalidates: [["resumes"]] },
  });

  const saved = {
    label: resume?.notes[0]?.label || "Notes",
    text: resume?.notes[0]?.text ?? "",
  };

  const form = useAppForm({
    ...formOpts,
    defaultValues: saved,
    onSubmit: async ({ value }) => {
      await mutation.mutateAsync(value);
    },
  });

  function applyDraft(next: NotesDraft) {
    form.setFieldValue("label", next.label, { dontUpdateMeta: true });
    form.setFieldValue("text", next.text, { dontUpdateMeta: true });
  }

  if (!resume) return null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void form.handleSubmit();
      }}
      className="flex flex-col gap-4"
      data-test="notes-form"
    >
      <p className="text-muted-foreground text-sm">
        Printed full-width at the bottom of the résumé. Use a heading like “Cover letter” for a
        condensed note that does not belong in the summary.
      </p>
      <form.AppField name="label">{(field) => <field.TextField label="Heading" />}</form.AppField>
      <form.AppField name="text">{(field) => <field.TextAreaField label="Body" />}</form.AppField>

      <form.Subscribe selector={(state) => state.values}>
        {(values) => <NotesIncomingEdits value={values} saved={saved} apply={applyDraft} />}
      </form.Subscribe>

      <form.AppForm>
        <form.SubmitButton label="Save Notes" />
      </form.AppForm>
    </form>
  );
}

const NOTE_FIELD_LABELS = { label: "Heading", text: "Body" };

/** Merges edits made elsewhere into the open form, and says so when both sides changed a field. */
function NotesIncomingEdits({
  value,
  saved,
  apply,
}: {
  value: NotesDraft;
  saved: NotesDraft;
  apply: (next: NotesDraft) => void;
}) {
  const { conflicts, clearConflicts } = useIncomingEdits({ saved, draft: value, apply });
  return (
    <ChangedElsewhere
      fields={conflicts.map((key) => NOTE_FIELD_LABELS[key])}
      onUseSaved={() => {
        apply(saved);
        clearConflicts();
      }}
    />
  );
}
