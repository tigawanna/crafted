/* Shown in an open card when an agent or another device changed the same field the user is editing. */
import { Button } from "../../../ui/button";

export function ChangedElsewhere({
  fields,
  onUseSaved,
}: {
  /** Labels of the fields both sides changed; nothing shows when empty. */
  fields: string[];
  onUseSaved: () => void;
}) {
  if (fields.length === 0) return null;
  return (
    <div
      role="status"
      className="border-warning/40 bg-warning/10 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
      data-test="changed-elsewhere"
    >
      <span>
        {fields.join(", ")} changed somewhere else while you were editing. Save keeps your version.
      </span>
      <Button type="button" variant="outline" size="sm" onClick={onUseSaved}>
        Use the other version
      </Button>
    </div>
  );
}
