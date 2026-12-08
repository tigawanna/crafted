import { MorphingShape } from "@/components/loaders/shadcn-loaders";
import { WhiskersIcon } from "@/components/icon/WhiskersIcon";
import { APP_WORDMARK } from "@repo/isomorphic/brand";
import { cn } from "@repo/utils/cn";
import { Link } from "@tanstack/react-router";

export function RouterPendingComponent({
  showHeader = true,
  height = "h-dvh",
}: {
  showHeader?: boolean;
  height?: string;
}) {
  return (
    <div className={cn("flex w-full flex-col items-center justify-center gap-4", height)}>
      {showHeader ? (
        <div className="flex w-full items-center justify-center gap-1 ">
          <Link
            to="/"
            className="flex w-fit items-center gap-2 text-lg font-medium hover:text-primary hover:underline"
          >
            <WhiskersIcon className="size-10" />
            {APP_WORDMARK}
          </Link>
        </div>
      ) : null}
      <div className="flex  w-full flex-col items-center justify-center gap-4">
        <MorphingShape />
      </div>
    </div>
  );
}
