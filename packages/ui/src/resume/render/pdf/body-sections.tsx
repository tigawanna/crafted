/* PDF body sections: experience, education, projects, talks, skills. */
import { Link, Text, View } from "@react-pdf/renderer";
import type { ResumeDocumentV1 } from "@repo/isomorphic/resume/schema";
import { base } from "./styles";

export function Experience({ doc, accentColor }: { doc: ResumeDocumentV1; accentColor?: string }) {
  if (!doc.experience.enabled) return null;
  return (
    <View>
      <Text style={base.h2}>Experience</Text>
      {doc.experience.items.map((ex) => (
        <View key={ex.company + ex.role} wrap={false}>
          <Text style={base.h3}>
            {ex.role} · <Text style={accentColor ? { color: accentColor } : {}}>{ex.company}</Text>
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
}

export function Education({ doc }: { doc: ResumeDocumentV1 }) {
  if (!doc.education.enabled) return null;
  return (
    <View>
      <Text style={base.h2}>Education</Text>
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
}

export function Projects({ doc }: { doc: ResumeDocumentV1 }) {
  if (!doc.projects.enabled) return null;
  return (
    <View>
      <Text style={base.h2}>Projects</Text>
      {doc.projects.items.map((p) => (
        <View key={p.name} wrap={false}>
          <Link src={p.url} style={base.h3}>
            {p.name}
          </Link>
          <Text style={base.body}>{p.description}</Text>
          {p.tech.length > 0 ? <Text style={base.skillLine}>{p.tech.join(" · ")}</Text> : null}
        </View>
      ))}
    </View>
  );
}

export function Talks({ doc }: { doc: ResumeDocumentV1 }) {
  if (!doc.talks.enabled) return null;
  return (
    <View>
      <Text style={base.h2}>Talks</Text>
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
                  <Link key={`${l.label}-${li}`} src={l.url} style={base.link}>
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
}

export function SkillsFlat({ doc }: { doc: ResumeDocumentV1 }) {
  if (!doc.skills.enabled) return null;
  const all = doc.skills.groups.flatMap((g) => g.items);
  return (
    <View>
      <Text style={base.h2}>Skills</Text>
      {all.length > 0 ? <Text style={base.skillLine}>{all.join(" · ")}</Text> : null}
    </View>
  );
}

export function SkillsGrouped({ doc }: { doc: ResumeDocumentV1 }) {
  if (!doc.skills.enabled) return null;
  return (
    <View>
      <Text style={base.h2}>Skills</Text>
      {doc.skills.groups.map((g) => (
        <View key={g.name} style={{ marginBottom: 4 }}>
          <Text style={base.h3}>{g.name}</Text>
          {g.items.length > 0 ? <Text style={base.skillLine}>{g.items.join(", ")}</Text> : null}
        </View>
      ))}
    </View>
  );
}

export function SkillsComma({ doc }: { doc: ResumeDocumentV1 }) {
  if (!doc.skills.enabled) return null;
  const all = doc.skills.groups.flatMap((g) => g.items);
  return (
    <View>
      <Text style={base.h2}>Skills</Text>
      {all.length > 0 ? <Text style={base.skillLine}>{all.join(", ")}</Text> : null}
    </View>
  );
}
