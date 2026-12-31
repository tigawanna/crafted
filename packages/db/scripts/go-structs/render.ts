/**
 * Renders Go row structs from described tables: a struct with `db` / `json`
 * tags, `TableName()` for dbx, and a `<Name>Cols` value naming the columns.
 * The desktop (SQLite) and sync server (Postgres) generators share it.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type GoColumn = {
  field: string;
  column: string;
  goType: string;
  /** Trailing `// …` note, without the slashes. */
  comment?: string;
};

export type GoTable = {
  /** Source name in camelCase; becomes the struct name. */
  name: string;
  table: string;
  /** Finishes "X is one row of the y table". */
  note?: string;
  columns: GoColumn[];
};

/** Go style spells initialisms in one case: UserID, HomepageURL, ResumeAIChat. */
const initialisms = new Set(["id", "url", "ai", "json", "api", "html", "uri"]);

function goName({ name }: { name: string }): string {
  const words = name.split(/(?=[A-Z])|_/).filter(Boolean);
  return words
    .map((word) => {
      const lower = word.toLowerCase();
      if (initialisms.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("");
}

function renderTable({ table }: { table: GoTable }): string {
  const name = goName({ name: table.name });
  const fields = table.columns
    .map(
      ({ field, column, goType, comment }) =>
        `\t${goName({ name: field })} ${goType} \`db:"${column}" json:"${field}"\`${comment ? ` // ${comment}` : ""}`,
    )
    .join("\n");
  const colNames = table.columns.map((column) => goName({ name: column.field })).join(", ");
  const colValues = table.columns
    .map((column) => `\t${goName({ name: column.field })}: "${column.column}",`)
    .join("\n");
  return `// ${name} is one row of the ${table.table} table${table.note ? ` (${table.note})` : ""}.
type ${name} struct {
${fields}
}

// TableName is the SQL table; dbx's Model and Select(...).From read it.
func (${name}) TableName() string { return "${table.table}" }

// ${name}Cols names ${table.table}'s SQL columns for dbx expressions, so a typo
// is a compile error rather than a failed query.
var ${name}Cols = struct{ ${colNames} string }{
${colValues}
}
`;
}

/** Writes and formats one generated file; needs `gofmt`. */
export function writeGoStructs({
  outFile,
  header,
  tables,
}: {
  outFile: string;
  header: string;
  tables: GoTable[];
}) {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, [header, ...tables.map((table) => renderTable({ table }))].join("\n"));
  execFileSync("gofmt", ["-w", outFile], { stdio: "inherit" });
  console.log(`wrote ${tables.length} Go row structs to ${outFile}`);
}
