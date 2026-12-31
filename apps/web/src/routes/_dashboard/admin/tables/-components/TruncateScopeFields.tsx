/* All rows, or only those older than a date in one of the table's date columns. */
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type TruncateScope = "all" | "older";

type TruncateScopeFieldsProps = {
  scope: TruncateScope;
  onScopeChange: (scope: TruncateScope) => void;
  columns: string[];
  loaded: boolean;
  column: string | null;
  onColumnChange: (column: string) => void;
  before: string;
  onBeforeChange: (before: string) => void;
};

export function TruncateScopeFields({
  scope,
  onScopeChange,
  columns,
  loaded,
  column,
  onColumnChange,
  before,
  onBeforeChange,
}: TruncateScopeFieldsProps) {
  const noDates = columns.length === 0;
  return (
    <>
      <RadioGroup
        value={scope}
        onValueChange={(value) => onScopeChange(value === "older" ? "older" : "all")}
        className="flex flex-col gap-2"
      >
        <Label className="flex items-center gap-2 font-normal">
          <RadioGroupItem value="all" data-test="admin-truncate-scope-all" />
          All rows
        </Label>
        <Label className="flex items-center gap-2 font-normal" aria-disabled={noDates}>
          <RadioGroupItem value="older" disabled={noDates} data-test="admin-truncate-scope-older" />
          Only rows older than a date
          {noDates && loaded ? (
            <span className="text-xs text-base-content/50">(no date columns)</span>
          ) : null}
        </Label>
      </RadioGroup>

      {scope === "older" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label className="text-xs">Column</Label>
            <Select value={column ?? undefined} onValueChange={onColumnChange}>
              <SelectTrigger data-test="admin-truncate-column">
                <SelectValue placeholder="Pick a column" />
              </SelectTrigger>
              <SelectContent>
                {columns.map((name) => (
                  <SelectItem key={name} value={name} className="font-mono">
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs" htmlFor="admin-truncate-before">
              Older than
            </Label>
            <Input
              id="admin-truncate-before"
              type="datetime-local"
              value={before}
              onChange={(event) => onBeforeChange(event.target.value)}
              data-test="admin-truncate-before"
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
