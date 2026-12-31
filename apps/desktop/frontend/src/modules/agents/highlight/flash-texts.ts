/* Lights up the wording an agent just changed in the résumé preview, and fades it out. */
import { RESUME_PAPER_SELECTOR } from "@/components/resume/render/ResumeComponentPaper";

const FLASH_MS = 2800;
/** Shorter texts ("Go", "C") sit inside other words, so they only match whole. */
const MIN_PARTIAL_LENGTH = 4;

function tidy(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * The smallest elements in `paper` that show any of `texts`. An element whose
 * whole text matches wins over one that only contains it.
 */
export function elementsShowing({
  paper,
  texts,
}: {
  paper: Element;
  texts: string[];
}): HTMLElement[] {
  const elements = [...paper.querySelectorAll<HTMLElement>("*")].map((element) => ({
    element,
    text: tidy(element.textContent ?? ""),
  }));
  const found = new Set<HTMLElement>();
  // A note or summary with several paragraphs is drawn as several elements.
  const wanted = new Set(texts.flatMap((text) => text.split("\n")).map(tidy));
  for (const text of wanted) {
    if (!text) continue;
    const whole = elements.filter((item) => item.text === text);
    const matches =
      whole.length > 0 || text.length < MIN_PARTIAL_LENGTH
        ? whole
        : elements.filter((item) => item.text.includes(text));
    for (const { element } of matches) {
      // Innermost only: every wrapper up to the page contains the text too.
      if (matches.some((other) => other.element !== element && element.contains(other.element))) {
        continue;
      }
      found.add(element);
    }
  }
  return [...found];
}

function flash({ element }: { element: HTMLElement }) {
  const color = "color-mix(in oklab, var(--color-primary) 35%, transparent)";
  // An animation, not a class or a style: React owns those, and nothing has to be cleaned up.
  element.animate(
    [
      { backgroundColor: color, boxShadow: `0 0 0 4px ${color}`, borderRadius: "2px" },
      { backgroundColor: color, boxShadow: `0 0 0 4px ${color}`, borderRadius: "2px", offset: 0.4 },
      { backgroundColor: "transparent", boxShadow: "0 0 0 4px transparent", borderRadius: "2px" },
    ],
    { duration: FLASH_MS, easing: "ease-out" },
  );
}

function outOfView({ element }: { element: HTMLElement }): boolean {
  const box = element.getBoundingClientRect();
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY !== "auto" && overflowY !== "scroll") continue;
    const view = parent.getBoundingClientRect();
    if (box.top < view.top || box.bottom > view.bottom) return true;
  }
  return box.top < 0 || box.bottom > window.innerHeight;
}

/** Highlights `texts` on the visible preview. False when none of them is on it yet. */
export function flashTexts({ texts, scroll }: { texts: string[]; scroll: boolean }): boolean {
  // Hidden tabs stay mounted, so there can be several papers; only one has a box.
  const paper = [...document.querySelectorAll(RESUME_PAPER_SELECTOR)].find(
    (element) => element.getClientRects().length > 0,
  );
  if (!paper) return false;
  const elements = elementsShowing({ paper, texts });
  const [first] = elements;
  if (!first) return false;
  if (scroll && outOfView({ element: first })) {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    first.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  }
  for (const element of elements) flash({ element });
  return true;
}
