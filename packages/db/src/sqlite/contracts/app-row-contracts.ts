/**
 * Compile-time guard: the app's hand-written Zod row contracts
 * (`@repo/app-db/collections/schemas`, defined in `@repo/isomorphic`) must
 * match the desktop Drizzle tables they are stored in. `pnpm check-types`
 * fails on drift; there is no runtime code here.
 *
 * Why the contracts stay hand-written instead of `createSelectSchema(table)`:
 * they carry what Drizzle can't (enums such as job status, the résumé layout
 * shape, defaults that let older local rows parse) and they ship to both
 * frontends, which don't bundle drizzle-orm. This check gives the coupling
 * without that cost.
 *
 * Checked per collection, per field:
 * - same field names on both sides (the derived `embedding` included);
 * - every value the contract produces can be stored (contract output is
 *   assignable to the table's insert type);
 * - every NULL the table can hold is accepted by the contract.
 *
 * On failure the error names the drifting `collection.field (reason)`.
 */
import type { InferInsertModel, InferSelectModel, Table } from "drizzle-orm";
import type { z } from "zod";
import type { appCollectionSchemas } from "@repo/app-db/collections/schemas";
import type * as desktopTables from "../desktop.ts";

/** Rows cross the wire as JSON: `timestamp_ms` dates are Unix ms, the embedding blob a number array. */
type WireValue<Value> = Value extends Date ? number : Value extends Buffer ? number[] : Value;
type Wire<Row> = { [Field in keyof Row]: WireValue<Row[Field]> };

type Schemas = typeof appCollectionSchemas;
type Tables = typeof desktopTables;
type Collection = keyof Tables & keyof Schemas;

type FieldDrift<Name extends string, Select, Insert, Input, Output> = {
  [Field in (keyof Select | keyof Output) & string]: Field extends keyof Select
    ? Field extends keyof Output
      ? Output[Field] extends (Field extends keyof Insert ? Insert[Field] : never)
        ? null extends Select[Field]
          ? null extends (Field extends keyof Input ? Input[Field] : never)
            ? never
            : `${Name}.${Field} (column is nullable, contract rejects null)`
          : never
        : `${Name}.${Field} (contract value can't be stored in the column)`
      : `${Name}.${Field} (column missing from the contract)`
    : `${Name}.${Field} (contract field has no column)`;
}[(keyof Select | keyof Output) & string];

type TableDrift<Name extends Collection> = Tables[Name] extends Table
  ? FieldDrift<
      Name,
      Wire<InferSelectModel<Tables[Name]>>,
      Wire<InferInsertModel<Tables[Name]>>,
      z.input<Schemas[Name]>,
      z.output<Schemas[Name]>
    >
  : never;

type Drift = { [Name in Collection]: TableDrift<Name> }[Collection];

/** Fails to compile while Drift is anything but `never`; hover it for the list. */
type AssertNoDrift<Found extends never> = Found;
export type AppRowContractsMatchDesktopTables = AssertNoDrift<Drift>;
