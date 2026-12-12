/* One cover letter by id: the editor, or a not-found state with a way back. */
import { Button } from "../ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../ui/empty";
import { useAppDb } from "@repo/app-db/react";
import { RouterPendingComponent } from "@repo/libs/tanstack/router/RouterPendingComponent";
import { eq, useLiveQuery } from "@tanstack/react-db";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, MailX } from "lucide-react";
import { CoverLetterEditor } from "./CoverLetterEditor";

export function CoverLetterPage({ coverLetterId }: { coverLetterId: string }) {
  const db = useAppDb();
  const { data, isLoading } = useLiveQuery(
    (q) =>
      q
        .from({ letter: db.collections.coverLetter })
        .where(({ letter }) => eq(letter.id, coverLetterId)),
    [coverLetterId],
  );
  const letter = data?.[0];

  if (isLoading) return <RouterPendingComponent />;

  if (!letter) {
    return (
      <Empty className="border-border/40 border" data-test="cover-letter-not-found">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MailX />
          </EmptyMedia>
          <EmptyTitle>Cover letter not found</EmptyTitle>
          <EmptyDescription>
            This cover letter doesn&apos;t exist or may have been deleted.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline" size="sm">
            <Link to="/cover-letters">
              <ArrowLeft className="size-4" />
              Back to cover letters
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  return <CoverLetterEditor letter={letter} />;
}
