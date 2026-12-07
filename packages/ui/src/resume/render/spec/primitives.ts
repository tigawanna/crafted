/* Element builders for json-render specs. */
import type { Spec } from "@json-render/core";
import type { ResumeDocumentV1 } from "@repo/isomorphic/resume/schema";

export type Elements = NonNullable<Spec["elements"]>;

export function el(
  id: string,
  type: string,
  props: Record<string, unknown>,
  children: string[] = [],
): Elements[string] {
  return { type, props, children } as Elements[string];
}

export interface SpecCtx {
  elements: Elements;
  counter: number;
}

export function nid(ctx: SpecCtx): string {
  ctx.counter++;
  return `n${ctx.counter}`;
}

export function pushText(ctx: SpecCtx, parent: string[], text: string, variant = "body") {
  const id = nid(ctx);
  ctx.elements[id] = el(id, "Text", { text, variant });
  parent.push(id);
}

export function pushHeading(
  ctx: SpecCtx,
  parent: string[],
  text: string,
  level: "h1" | "h2" | "h3",
) {
  const id = nid(ctx);
  ctx.elements[id] = el(id, "Heading", { text, level });
  parent.push(id);
}

export function pushSeparator(ctx: SpecCtx, parent: string[]) {
  const id = nid(ctx);
  ctx.elements[id] = el(id, "Separator", {});
  parent.push(id);
}

export function headerContactParts(doc: ResumeDocumentV1): string[] {
  const extra = (doc.header.contacts ?? []).map((contact) =>
    contact.label.trim() ? `${contact.label}: ${contact.value}` : contact.value,
  );
  return [doc.header.email, doc.header.location, ...extra].filter((part) => part.trim());
}
