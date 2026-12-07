/* Modern template: banner header and two columns. */
import { Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ResumeDocumentV1, SectionKey } from "@repo/isomorphic/resume/schema";
import { Links, Notes, headerContactParts } from "./header-sections";
import { MODERN_COLOR, base } from "./styles";

export function ModernPdf({ doc }: { doc: ResumeDocumentV1 }) {
  const modernStyles = StyleSheet.create({
    twoCol: { flexDirection: "row", gap: 20 },
    main: { flex: 3 },
    side: { flex: 2 },
    name: { fontSize: 20, marginBottom: 2, color: MODERN_COLOR },
    headline: { fontSize: 11, marginBottom: 4, color: "#333" },
    contact: { fontSize: 9, marginBottom: 6, color: MODERN_COLOR },
    h2: {
      fontSize: 12,
      marginTop: 10,
      marginBottom: 6,
      borderBottomWidth: 1,
      borderBottomColor: MODERN_COLOR,
    },
  });

  const leftKeys: SectionKey[] = ["experience", "education", "talks"];
  const rightKeys: SectionKey[] = ["summary", "skills", "projects"];

  const buildSection = (key: SectionKey): React.ReactNode => {
    switch (key) {
      case "summary":
        if (!doc.summary.enabled) return null;
        return (
          <View>
            <Text style={modernStyles.h2}>Summary</Text>
            <Text style={base.body}>{doc.summary.text}</Text>
          </View>
        );
      case "experience":
        if (!doc.experience.enabled) return null;
        return (
          <View>
            <Text style={modernStyles.h2}>Experience</Text>
            {doc.experience.items.map((ex) => (
              <View key={ex.company + ex.role} wrap={false}>
                <Text style={base.h3}>
                  {ex.role} · <Text style={{ color: MODERN_COLOR }}>{ex.company}</Text>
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
        );
      case "education":
        if (!doc.education.enabled) return null;
        return (
          <View>
            <Text style={modernStyles.h2}>Education</Text>
            {doc.education.items.map((ed) => (
              <View key={`${ed.school}-${ed.degree}`} wrap={false}>
                <Text style={base.body}>
                  {ed.degree} — {ed.school} ({ed.year})
                </Text>
                {ed.description ? <Text style={base.body}>{ed.description}</Text> : null}
              </View>
            ))}
          </View>
        );
      case "projects":
        if (!doc.projects.enabled) return null;
        return (
          <View>
            <Text style={modernStyles.h2}>Projects</Text>
            {doc.projects.items.map((p) => (
              <View key={p.name} wrap={false}>
                <Link src={p.url} style={{ ...base.h3, color: MODERN_COLOR }}>
                  {p.name}
                </Link>
                <Text style={base.body}>{p.description}</Text>
                {p.tech.length > 0 ? (
                  <Text style={base.skillLine}>{p.tech.join(" · ")}</Text>
                ) : null}
              </View>
            ))}
          </View>
        );
      case "talks":
        if (!doc.talks.enabled) return null;
        return (
          <View>
            <Text style={modernStyles.h2}>Talks</Text>
            {doc.talks.items.map((t, idx) => (
              <View key={`${t.title}-${t.date}-${idx}`} wrap={false}>
                <Text style={base.h3}>{t.title}</Text>
                <Text style={base.body}>
                  {t.event}
                  {t.event && t.date ? " · " : ""}
                  {t.date}
                </Text>
                {t.links.length > 0 ? (
                  <View style={base.linkRow}>
                    {t.links.map((l, li) =>
                      l.url.trim() ? (
                        <Link
                          key={`${l.label}-${li}`}
                          src={l.url}
                          style={{ ...base.link, color: MODERN_COLOR }}
                        >
                          {l.label}
                        </Link>
                      ) : (
                        <Text key={`${l.label}-${li}`} style={base.body}>
                          {l.label}
                        </Text>
                      ),
                    )}
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        );
      case "skills":
        if (!doc.skills.enabled) return null;
        return (
          <View>
            <Text style={modernStyles.h2}>Skills</Text>
            {doc.skills.groups.map((g) => (
              <View key={g.name} style={{ marginBottom: 4 }}>
                <Text style={base.h3}>{g.name}</Text>
                {g.items.length > 0 ? (
                  <Text style={base.skillLine}>{g.items.join(", ")}</Text>
                ) : null}
              </View>
            ))}
          </View>
        );
      case "notes":
        return <Notes doc={doc} headingStyle={modernStyles.h2} />;
      default:
        return null;
    }
  };

  return (
    <Page size="A4" style={base.page}>
      {doc.header.enabled ? (
        <View style={{ marginBottom: 8 }}>
          <Text style={modernStyles.name}>{doc.header.fullName}</Text>
          <Text style={modernStyles.headline}>{doc.header.headline}</Text>
          <Text style={modernStyles.contact}>{headerContactParts(doc).join("  •  ")}</Text>
          <Links doc={doc} />
        </View>
      ) : null}
      <View style={modernStyles.twoCol}>
        <View style={modernStyles.main}>
          {doc.sectionOrder
            .filter((k) => leftKeys.includes(k))
            .map((key) => {
              const node = buildSection(key);
              return node ? <View key={key}>{node}</View> : null;
            })}
        </View>
        <View style={modernStyles.side}>
          {doc.sectionOrder
            .filter((k) => rightKeys.includes(k))
            .map((key) => {
              const node = buildSection(key);
              return node ? <View key={key}>{node}</View> : null;
            })}
        </View>
      </View>
      <Notes doc={doc} headingStyle={modernStyles.h2} />
    </Page>
  );
}
