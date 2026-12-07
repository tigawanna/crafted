/* Sidebar template: skills and contacts in a side column. */
import { Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ResumeDocumentV1, SectionKey } from "@repo/isomorphic/resume/schema";
import { Education, Experience, Projects, SkillsGrouped, Talks } from "./body-sections";
import { ContactLine, Links, Notes, Summary } from "./header-sections";
import { base } from "./styles";

export function SidebarPdf({ doc }: { doc: ResumeDocumentV1 }) {
  const sidebarStyles = StyleSheet.create({
    twoCol: { flexDirection: "row", gap: 20 },
    main: { flex: 2 },
    side: { flex: 1 },
  });

  const mainKeys: SectionKey[] = ["summary", "experience", "talks"];
  const sideKeys: SectionKey[] = ["skills", "education", "projects"];

  const sectionMap: Record<SectionKey, React.ReactNode> = {
    header: null,
    summary: <Summary doc={doc} />,
    experience: <Experience doc={doc} />,
    education: <Education doc={doc} />,
    projects: <Projects doc={doc} />,
    talks: <Talks doc={doc} />,
    skills: <SkillsGrouped doc={doc} />,
    notes: null,
  };

  return (
    <Page size="A4" style={base.page}>
      {doc.header.enabled ? (
        <View style={{ marginBottom: 8 }}>
          <Text style={base.name}>{doc.header.fullName}</Text>
          <Text style={base.headline}>{doc.header.headline}</Text>
          <ContactLine doc={doc} />
          <Links doc={doc} />
        </View>
      ) : null}
      <View style={sidebarStyles.twoCol}>
        <View style={sidebarStyles.main}>
          {doc.sectionOrder
            .filter((k) => mainKeys.includes(k))
            .map((key) => {
              const node = sectionMap[key];
              return node ? <View key={key}>{node}</View> : null;
            })}
        </View>
        <View style={sidebarStyles.side}>
          {doc.sectionOrder
            .filter((k) => sideKeys.includes(k))
            .map((key) => {
              const node = sectionMap[key];
              return node ? <View key={key}>{node}</View> : null;
            })}
        </View>
      </View>
      <Notes doc={doc} />
    </Page>
  );
}
