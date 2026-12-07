/* Accent template: coloured headings. */
import { Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ResumeDocumentV1, SectionKey } from "@repo/isomorphic/resume/schema";
import { SkillsComma, Talks } from "./body-sections";
import { Links, Notes, headerContactParts } from "./header-sections";
import { ACCENT_COLOR, base } from "./styles";

export function AccentPdf({ doc }: { doc: ResumeDocumentV1 }) {
  const accentStyles = StyleSheet.create({
    name: { fontSize: 20, marginBottom: 2 },
    headline: { fontSize: 11, marginBottom: 4, color: "#333" },
    contact: { fontSize: 9, marginBottom: 6, color: ACCENT_COLOR },
    h2: {
      fontSize: 12,
      marginTop: 10,
      marginBottom: 6,
      borderBottomWidth: 1,
      borderBottomColor: ACCENT_COLOR,
    },
  });

  const sectionMap: Record<SectionKey, React.ReactNode> = {
    header: doc.header.enabled ? (
      <View>
        <Text style={accentStyles.name}>{doc.header.fullName}</Text>
        <Text style={accentStyles.headline}>{doc.header.headline}</Text>
        <Text style={accentStyles.contact}>{headerContactParts(doc).join("  •  ")}</Text>
        <Links doc={doc} />
      </View>
    ) : null,
    summary: doc.summary.enabled ? (
      <View>
        <Text style={accentStyles.h2}>Summary</Text>
        <Text style={base.body}>{doc.summary.text}</Text>
      </View>
    ) : null,
    experience: doc.experience.enabled ? (
      <View>
        <Text style={accentStyles.h2}>Experience</Text>
        {doc.experience.items.map((ex) => (
          <View key={ex.company + ex.role} wrap={false}>
            <Text style={base.h3}>
              {ex.role} · <Text style={{ color: ACCENT_COLOR }}>{ex.company}</Text>
            </Text>
            <Text style={base.body}>
              {ex.start} – {ex.end}
            </Text>
            {ex.bullets.map((b) => (
              <Text key={b} style={base.bullet}>
                • {b}
              </Text>
            ))}
          </View>
        ))}
      </View>
    ) : null,
    education: doc.education.enabled ? (
      <View>
        <Text style={accentStyles.h2}>Education</Text>
        {doc.education.items.map((ed) => (
          <View key={`${ed.school}-${ed.degree}`} wrap={false}>
            <Text style={base.body}>
              {ed.degree} — {ed.school} ({ed.year})
            </Text>
            {ed.description ? <Text style={base.body}>{ed.description}</Text> : null}
          </View>
        ))}
      </View>
    ) : null,
    projects: doc.projects.enabled ? (
      <View>
        <Text style={accentStyles.h2}>Projects</Text>
        {doc.projects.items.map((p) => (
          <View key={p.name} wrap={false}>
            <Link src={p.url} style={{ ...base.h3, color: ACCENT_COLOR }}>
              {p.name}
            </Link>
            <Text style={base.body}>{p.description}</Text>
            {p.tech.length > 0 ? <Text style={base.skillLine}>{p.tech.join(", ")}</Text> : null}
          </View>
        ))}
      </View>
    ) : null,
    talks: <Talks doc={doc} />,
    skills: <SkillsComma doc={doc} />,
    notes: <Notes doc={doc} headingStyle={accentStyles.h2} />,
  };

  return (
    <Page size="A4" style={base.page}>
      {doc.sectionOrder.map((key) => {
        const node = sectionMap[key];
        return node ? <View key={key}>{node}</View> : null;
      })}
    </Page>
  );
}
