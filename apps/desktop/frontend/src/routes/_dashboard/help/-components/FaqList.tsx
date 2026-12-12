/* Questions and answers, from modules/help/faq.ts. */
import { HELP_FAQ } from "@/modules/help";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

export function FaqList() {
  return (
    <div className="divide-y divide-base-content/10" data-test="desktop-help-faq">
      {HELP_FAQ.map((item) => (
        <details key={item.question} className="group py-3">
          <summary className="flex cursor-default list-none items-center gap-2 text-sm font-medium">
            <ChevronRight
              className="size-4 shrink-0 text-base-content/50 transition-transform group-open:rotate-90"
              aria-hidden
            />
            {item.question}
          </summary>
          <p className="mt-2 pl-6 text-sm text-base-content/70">
            {item.answer}
            {item.guide ? (
              <>
                {" "}
                <Link
                  to="/help/$slug"
                  params={{ slug: item.guide }}
                  className="text-primary hover:underline"
                >
                  Read the guide
                </Link>
              </>
            ) : null}
          </p>
        </details>
      ))}
    </div>
  );
}
