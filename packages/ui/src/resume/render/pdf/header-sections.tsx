/* PDF header pieces: contact line, links, summary, notes. */
import { Link, Text, View } from "@react-pdf/renderer";
import type { ResumeDocumentV1 } from "@repo/isomorphic/resume/schema";
import { base } from "./styles";

export function headerContactParts(doc: ResumeDocumentV1): string[] {
  const extra = (doc.header.contacts ?? []).map((contact) =>
    contact.label.trim() ? `${contact.label}: ${contact.value}` : contact.value,
  );
  return [doc.header.email, doc.header.location, ...extra].filter((part) => part.trim());
}

export function ContactLine({ doc }: { doc: ResumeDocumentV1 }) {
  const parts = headerContactParts(doc);
  if (parts.length === 0) return null;
  return <Text style={base.contact}>{parts.join("  •  ")}</Text>;
}

export function Links({ doc }: { doc: ResumeDocumentV1 }) {
  if (doc.header.links.length === 0) return null;
  return (
    <View style={base.linkRow}>
      {doc.header.links.map((l) => (
        <Link key={l.url + l.label} src={l.url} style={base.link}>
          {l.label}
        </Link>
      ))}
    </View>
  );
}

export function Summary({ doc }: { doc: ResumeDocumentV1 }) {
  if (!doc.summary.enabled) return null;
  return (
    <View>
      <Text style={base.h2}>Summary</Text>
      <Text style={base.body}>{doc.summary.text}</Text>
    </View>
  );
}

export function Notes({
  doc,
  headingStyle,
}: {
  doc: ResumeDocumentV1;
  headingStyle?: typeof base.h2;
}) {
  if (!doc.notes.enabled || !doc.notes.text.trim()) return null;
  return (
    <View>
      <Text style={headingStyle ?? base.h2}>{doc.notes.label.trim() || "Notes"}</Text>
      <Text style={base.body}>{doc.notes.text}</Text>
    </View>
  );
}
