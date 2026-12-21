// The fictional résumé imported into a local Auth Emulator account for the
// captures in public/screens. Amara Okafor is not a real person.

export const versionFiles = [
  { name: "resume.docx", note: "Edited 14 months ago" },
  { name: "resume_final.docx", note: "Edited 11 months ago" },
  { name: "resume_final_v2.docx", note: "Edited 9 months ago" },
  { name: "Resume - Backend (Acme).docx", note: "Edited 6 months ago" },
  { name: "resume_FINAL_use_this.pdf", note: "Edited 2 months ago" },
] as const;

// Top-level sections of the résumé JSON, and the library records each became.
export const jsonSections = [
  { line: '"header": { "fullName": "Amara Okafor", … }', record: null },
  {
    line: '"summary": { "text": "Backend engineer with six…" }',
    record: { kind: "Summary", label: "Backend engineer with six years…" },
  },
  {
    line: '"experience": { "items": [ 2 ] }',
    record: { kind: "Experience", label: "Sample Logistics Co. · Sample Retail Ltd." },
  },
  {
    line: '"education": { "items": [ 1 ] }',
    record: { kind: "Education", label: "Sample University · BSc" },
  },
  { line: '"projects": { "items": [ 1 ] }', record: { kind: "Project", label: "ledger-lite" } },
  {
    line: '"skills": { "groups": [ 2 ] }',
    record: { kind: "Skills", label: "Backend · Tools" },
  },
] as const;

type DiffLine = { readonly sign: " " | "-" | "+"; readonly text: string };

// What the LLM sent back for a payments role, as a diff of the parts it touched.
export const tailoringDiff: readonly DiffLine[] = [
  { sign: "-", text: '"headline": "Backend Engineer",' },
  { sign: "+", text: '"headline": "Backend Engineer, Payments",' },
  { sign: " ", text: '"bullets": [' },
  { sign: " ", text: '  "Built the delivery-tracking API in NestJS and Postgres.",' },
  { sign: "-", text: '  "Moved nightly batch jobs to a queue with retries and alerts."' },
  {
    sign: "+",
    text: '  "Moved nightly batch jobs to a queue with retries, idempotency keys and alerts.",',
  },
  {
    sign: "+",
    text: '  "Added a daily reconciliation job that flags payouts missing from the bank file."',
  },
  { sign: " ", text: "]," },
  { sign: "-", text: '"items": ["Node.js", "NestJS", "Postgres", "Redis"]' },
  { sign: "+", text: '"items": ["NodeJS", "NestJS", "Postgres", "Redis", "Kafka"]' },
];
