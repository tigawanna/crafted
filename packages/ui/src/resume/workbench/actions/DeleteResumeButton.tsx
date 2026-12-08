/* Delete button with a confirm dialog; library rows stay for other résumés. */
import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../../../ui/alert-dialog";
import { Button } from "../../../ui/button";

export function DeleteResumeButton({ title, onDelete }: { title: string; onDelete: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="destructive"
          className="h-10 w-full justify-center gap-2"
          data-test="delete-resume-btn"
        >
          <Trash2 className="size-4" />
          Delete résumé
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent data-test="delete-resume-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{title}”?</AlertDialogTitle>
          <AlertDialogDescription>
            Removes this résumé and its choices of what to show. Experiences, projects, skills and
            other library entries stay for your other résumés.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={onDelete}
            data-test="delete-resume-confirm"
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
