/* Classic template: one column. */
import { Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ResumeDocumentV1, SectionKey } from "@repo/isomorphic/resume/schema";
import { Education, Experience, Projects, SkillsFlat, Talks } from "./body-sections";
import { Notes, Summary, headerContactParts } from "./header-sections";
import { base } from "./styles";

export function ClassicPdf({ doc }: { doc: ResumeDocumentV1 }) {
  const centeredName = StyleSheet.create({
    name: { fontSize: 20, textAlign: "center", marginBottom: 2 },
    headline: { fontSize: 11, textAlign: "center", marginBottom: 4, color: "#333" },
    contact: { fontSize: 9, textAlign: "center", marginBottom: 6, color: "#555" },
    linkRow: { flexDirection: "row", justifyContent: "center", flexWrap: "wrap", marginBottom: 8 },
  });

  const sectionMap: Record<SectionKey, React.ReactNode> = {
    header: doc.header.enabled ? (
      <View>
        <Text style={centeredName.name}>{doc.header.fullName}</Text>
        <Text style={centeredName.headline}>{doc.header.headline}</Text>
        <Text style={centeredName.contact}>{headerContactParts(doc).join("  •  ")}</Text>
        <View style={centeredName.linkRow}>
          {doc.header.links.map((l) => (
            <Link key={l.url + l.label} src={l.url} style={base.link}>
              {l.label}
            </Link>
          ))}
        </View>
      </View>
    ) : null,
    summary: <Summary doc={doc} />,
    experience: <Experience doc={doc} />,
    education: <Education doc={doc} />,
    projects: <Projects doc={doc} />,
    talks: <Talks doc={doc} />,
    skills: <SkillsFlat doc={doc} />,
    notes: <Notes doc={doc} />,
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
