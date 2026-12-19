/* Key hints on the left; on the right, what the search covers right now. */
import { closePalette } from "@/modules/global-search/palette-store";
import { Link } from "@tanstack/react-router";

export function PaletteFooter({
  commandMode,
  semanticReady,
}: {
  commandMode: boolean;
  semanticReady: boolean;
}) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-t border-base-content/10 px-3 py-1.5 text-[11px] text-muted-foreground">
      <span>↑↓ move</span>
      <span>↵ open</span>
      <span>esc close</span>
      <span className="ml-auto">
        {commandMode ? "Commands" : null}
        {!commandMode && semanticReady ? "Words and meaning" : null}
        {!commandMode && !semanticReady ? (
          <Link
            to="/embeddings"
            search={{ tab: "models" }}
            onClick={closePalette}
            className="hover:text-base-content"
          >
            Words only · set up search by meaning
          </Link>
        ) : null}
      </span>
    </div>
  );
}
