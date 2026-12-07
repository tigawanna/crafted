/* Picker searches over the snapshot taken when the workspace opened. */
import type { EventSourcedResumeSnapshots } from "@repo/isomorphic/resume/assemble-detail";
import { searchJobs } from "../../rows/jobs/job-rows";
import type { ResumeWorkspaceAdapter } from "./types";

function matchQuery(query: string, ...parts: Array<string | null | undefined>) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return parts.some((part) => (part ?? "").toLowerCase().includes(needle));
}

export function workspaceSearches({
  snapshots,
}: {
  snapshots: EventSourcedResumeSnapshots;
}): ResumeWorkspaceAdapter["searches"] {
  return {
    contacts: async (query) =>
      snapshots.contacts
        .filter((row) => matchQuery(query, row.type, row.value, row.label))
        .map((row) => ({
          id: row.id,
          type: row.type,
          value: row.value,
          label: row.label,
        })),
    links: async (query) =>
      snapshots.links
        .filter((row) => matchQuery(query, row.label, row.url))
        .map((row) => ({ id: row.id, label: row.label, url: row.url })),
    jobs: async (query) =>
      searchJobs(snapshots.jobs, query).map((job) => ({
        id: job.id,
        company: job.company,
        title: job.title,
        description: job.description,
        url: job.url,
        location: job.location,
        payRate: job.payRate,
        status: job.status,
        updatedAt: job.updatedAt,
      })),
    experiences: async (query) =>
      snapshots.experiences
        .filter((row) => matchQuery(query, row.company, row.role, row.location))
        .map((row) => ({
          id: row.id,
          company: row.company,
          role: row.role,
          startDate: row.startDate,
          endDate: row.endDate,
        })),
    experienceBullets: async (query, scope) => {
      const role = scope.role.trim().toLowerCase();
      if (!role) return [];
      const experienceIds = new Set(
        snapshots.experiences
          .filter((row) => row.role.trim().toLowerCase() === role)
          .map((row) => row.id),
      );
      const seen = new Set<string>();
      return snapshots.experienceBullets.flatMap((row) => {
        const text = row.text.trim();
        if (!experienceIds.has(row.experienceId) || !text || seen.has(text)) return [];
        if (!matchQuery(query, row.text)) return [];
        seen.add(text);
        return [{ id: row.id, text: row.text }];
      });
    },
    education: async (query) =>
      snapshots.education
        .filter((row) => matchQuery(query, row.school, row.degree, row.field))
        .map((row) => ({
          id: row.id,
          school: row.school,
          degree: row.degree,
          field: row.field,
        })),
    projects: async (query) =>
      snapshots.projects
        .filter((row) => matchQuery(query, row.name, row.description, row.url, row.tech))
        .map((row) => ({
          id: row.id,
          name: row.name,
          description: row.description,
          url: row.url,
          homepageUrl: row.homepageUrl,
          tech: row.tech,
        })),
    skills: async (query) =>
      snapshots.skills
        .filter((row) => matchQuery(query, row.name))
        .map((row) => ({ id: row.id, name: row.name })),
    talks: async (query) =>
      snapshots.talks
        .filter((row) => matchQuery(query, row.title, row.event, row.description))
        .map((row) => ({
          id: row.id,
          title: row.title,
          event: row.event,
          date: row.date,
        })),
  };
}
