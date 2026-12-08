import type { Meta, StoryObj } from "@storybook/react-vite";
import { sampleLibrarySeed } from "@repo/app-db/memory/sample-library";
import type { ComponentType } from "react";
import { appDbLoader, withAppDb } from "../../.storybook/decorators/app-db";
import { withQueryClient } from "../../.storybook/decorators/query-client";
import { withDashboardRoute } from "../../.storybook/decorators/router";
import { CertificationList } from "../../src/library/certifications/CertificationList";
import { ContactList } from "../../src/library/contacts/ContactList";
import { EducationList } from "../../src/library/education/EducationList";
import { ExperienceList } from "../../src/library/experiences/ExperienceList";
import { JobList } from "../../src/library/jobs/JobList";
import { LanguageList } from "../../src/library/languages/LanguageList";
import { LinkList } from "../../src/library/links/LinkList";
import { ProjectList } from "../../src/library/resume-projects/ProjectList";
import { ResumeList } from "../../src/library/resumes/ResumeList";
import { SkillGroupList } from "../../src/library/skill-groups/SkillGroupList";
import { SummaryList } from "../../src/library/summaries/SummaryList";
import { TalkList } from "../../src/library/talks/TalkList";
import { VolunteerList } from "../../src/library/volunteers/VolunteerList";

/** Every library page on the sample library, mounted at the same route as web and desktop. */
const meta = {
  title: "Library/Pages",
  decorators: [withAppDb, withQueryClient],
  loaders: [appDbLoader({ seed: sampleLibrarySeed })],
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function page(slug: string, List: ComponentType): Story {
  return {
    render: () => <List />,
    decorators: [withDashboardRoute({ path: `${slug}/`, initialUrl: `/${slug}` })],
  };
}

export const Resumes = page("resumes", ResumeList);
export const Jobs = page("jobs", JobList);
export const Experiences = page("experiences", ExperienceList);
export const Education = page("education", EducationList);
export const Projects = page("resume-projects", ProjectList);
export const SkillGroups = page("skill-groups", SkillGroupList);
export const Certifications = page("certifications", CertificationList);
export const Talks = page("talks", TalkList);
export const Volunteers = page("volunteers", VolunteerList);
export const Languages = page("languages", LanguageList);
export const Contacts = page("contacts", ContactList);
export const Links = page("links", LinkList);
export const Summaries = page("summaries", SummaryList);
