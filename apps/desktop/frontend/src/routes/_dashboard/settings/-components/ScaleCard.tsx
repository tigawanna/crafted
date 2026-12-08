import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { DEFAULT_SCALE, SCALE_MAX, SCALE_MIN, SCALE_STEP } from "@/lib/appearance/constants";
import { clampScale, setTextScale, setUiScale, useAppearance } from "@/lib/appearance/store";
import { Maximize2, Type, type LucideIcon } from "lucide-react";
import { SettingsCard } from "./SettingsCard";

interface ScaleControlProps {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  value: number;
  onChange: (args: { value: number }) => void;
}

function ScaleControl({ id, title, description, icon: Icon, value, onChange }: ScaleControlProps) {
  const percent = Math.round(value * 100);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-4 text-primary" aria-hidden />
        <div className="flex-1">
          <label htmlFor={id} className="text-sm font-medium">
            {title}
          </label>
          <p className="text-xs text-base-content/60">{description}</p>
        </div>
        <output htmlFor={id} className="text-sm font-semibold tabular-nums">
          {percent}%
        </output>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Decrease ${title.toLowerCase()}`}
          disabled={value <= SCALE_MIN}
          onClick={() => onChange({ value: clampScale({ value: value - SCALE_STEP }) })}
        >
          −
        </Button>
        <Slider
          id={id}
          className="flex-1"
          min={SCALE_MIN}
          max={SCALE_MAX}
          step={SCALE_STEP}
          value={[value]}
          aria-label={title}
          aria-valuetext={`${percent} percent`}
          onValueChange={([next]) => {
            if (next !== undefined) onChange({ value: next });
          }}
        />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Increase ${title.toLowerCase()}`}
          disabled={value >= SCALE_MAX}
          onClick={() => onChange({ value: clampScale({ value: value + SCALE_STEP }) })}
        >
          +
        </Button>
      </div>
      <div className="flex items-center justify-between text-xs text-base-content/60">
        <span>{Math.round(SCALE_MIN * 100)}%</span>
        <Button
          variant="ghost"
          size="xs"
          disabled={value === DEFAULT_SCALE}
          onClick={() => onChange({ value: DEFAULT_SCALE })}
        >
          Reset to 100%
        </Button>
        <span>{Math.round(SCALE_MAX * 100)}%</span>
      </div>
    </div>
  );
}

export function ScaleCard() {
  const appearance = useAppearance();
  return (
    <SettingsCard
      eyebrow="Readability"
      title="Size"
      description="Scale the whole interface, or grow text without changing the layout around it."
    >
      <ScaleControl
        id="settings-ui-scale"
        title="Scale everything"
        description="Enlarges text, controls and spacing together."
        icon={Maximize2}
        value={appearance.uiScale}
        onChange={setUiScale}
      />
      <ScaleControl
        id="settings-text-scale"
        title="Scale text only"
        description="Enlarges font sizes while keeping the layout as-is."
        icon={Type}
        value={appearance.textScale}
        onChange={setTextScale}
      />
    </SettingsCard>
  );
}
