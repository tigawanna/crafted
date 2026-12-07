/* Find-or-create for header rows (contacts, links, summary, notes) and skill groups. */
import type { ResumeLayout } from "@repo/isomorphic/resume/layout";
import {
  contactIndex,
  linkIndex,
  noteIndex,
  resolveSkillGroup,
  resolveSkillIds,
  summaryIndex,
} from "../../rows/library-resolve";
import { joinSearchable, libraryRowBase, nowMs } from "../../rows/row-helpers";
import type { WorkspaceScope } from "./scope";
import type { ContactDraft, LinkDraft, SkillGroupDraft } from "./types";

export function libraryResolvers({ db, userId }: WorkspaceScope) {
  function contactIds(contacts: ContactDraft[]) {
    const index = contactIndex(db, userId);
    return contacts.map((contact) => {
      const id = index.resolve({ type: contact.type, value: contact.value }, () => {
        const base = libraryRowBase(userId);
        db.collections.resumeContact.insert({
          ...base,
          type: contact.type,
          value: contact.value,
          label: contact.label,
          searchableText: joinSearchable(contact.type, contact.value, contact.label),
        });
        return base.id;
      });
      // label is not part of the identity: propagate edits to the shared library row
      const row = db.collections.resumeContact.get(id);
      if (row && row.label !== contact.label) {
        db.collections.resumeContact.update(id, (draft) => {
          draft.label = contact.label;
          draft.searchableText = joinSearchable(contact.type, contact.value, contact.label);
          draft.updatedAt = nowMs();
        });
      }
      return id;
    });
  }

  function linkIds(links: LinkDraft[]) {
    const index = linkIndex(db, userId);
    return links.map((link) => {
      const id = index.resolve({ url: link.url }, () => {
        const base = libraryRowBase(userId);
        db.collections.resumeLink.insert({
          ...base,
          label: link.label,
          url: link.url,
          icon: link.icon ?? null,
          searchableText: joinSearchable(link.label, link.url),
        });
        return base.id;
      });
      // label / icon are not part of the identity: propagate edits to the shared library row
      const row = db.collections.resumeLink.get(id);
      if (row && (row.label !== link.label || row.icon !== (link.icon ?? null))) {
        db.collections.resumeLink.update(id, (draft) => {
          draft.label = link.label;
          draft.icon = link.icon ?? null;
          draft.searchableText = joinSearchable(link.label, link.url);
          draft.updatedAt = nowMs();
        });
      }
      return id;
    });
  }

  function summaryIds(text: string) {
    if (!text.trim()) return [];
    return [
      summaryIndex(db, userId).resolve({ text }, () => {
        const base = libraryRowBase(userId);
        db.collections.resumeSummary.insert({ ...base, text, searchableText: text });
        return base.id;
      }),
    ];
  }

  function noteIds(values: { label: string; text: string }) {
    if (!values.text.trim()) return [];
    const label = values.label.trim() || "Notes";
    return [
      noteIndex(db, userId).resolve({ label, text: values.text }, () => {
        const base = libraryRowBase(userId);
        db.collections.resumeNote.insert({
          ...base,
          label,
          text: values.text,
          searchableText: joinSearchable(label, values.text),
        });
        return base.id;
      }),
    ];
  }

  /** Groups resolve by name; two drafts with the same name become one group with both skill lists. */
  function skillGroupEntries(groups: SkillGroupDraft[]): ResumeLayout["skillGroups"] {
    const skillsByGroup = new Map<string, string[]>();
    for (const group of groups) {
      const groupId = resolveSkillGroup(db, userId, group.name);
      const skillIds = resolveSkillIds(db, userId, group.items);
      const existing = skillsByGroup.get(groupId) ?? [];
      skillsByGroup.set(groupId, [...new Set([...existing, ...skillIds])]);
    }
    return [...skillsByGroup].map(([id, skills]) => ({ id, skills }));
  }

  return { contactIds, linkIds, summaryIds, noteIds, skillGroupEntries };
}
