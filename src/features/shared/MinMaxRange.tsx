export function MinMaxRange({
  min,
  max,
  onChange,
  label = "Minutes per lesson",
  lowerBound = 5,
  upperBound = 720,
  step = 5,
}: {
  min: number;
  max: number;
  onChange: (range: { min: number; max: number }) => void;
  label?: string;
  lowerBound?: number;
  upperBound?: number;
  step?: number;
}) {
  const span = upperBound - lowerBound;
  const left = ((min - lowerBound) / span) * 100;
  const right = ((max - lowerBound) / span) * 100;

  function snap(value: number) {
    return Math.round(value / step) * step;
  }

  function setMin(value: number) {
    if (!Number.isFinite(value)) return;
    onChange({ min: Math.max(lowerBound, Math.min(snap(value), max)), max });
  }

  function setMax(value: number) {
    if (!Number.isFinite(value)) return;
    onChange({ min, max: Math.min(upperBound, Math.max(snap(value), min)) });
  }

  return (
    <fieldset>
      <legend className="w-full">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[16px] font-semibold text-heading">{label}</span>
          <span className="text-[15px] font-bold text-heading">
            {min}–{max} min
          </span>
        </span>
      </legend>
      <p className="mt-1 text-[14px] text-muted">Milestones are exempt and finish at your pace.</p>
      <div className="minmax">
        <div aria-hidden className="minmax-track" />
        <div
          aria-hidden
          className="minmax-fill"
          style={{ left: `${left}%`, right: `${100 - right}%` }}
        />
        <input
          type="range"
          aria-label="Minimum minutes per lesson"
          min={lowerBound}
          max={upperBound}
          step={step}
          value={min}
          onChange={(event) => setMin(Number(event.target.value))}
          className="minmax-input minmax-input-min"
          style={{ zIndex: min > (lowerBound + upperBound) / 2 ? 1 : 2 }}
        />
        <input
          type="range"
          aria-label="Maximum minutes per lesson"
          min={lowerBound}
          max={upperBound}
          step={step}
          value={max}
          onChange={(event) => setMax(Number(event.target.value))}
          className="minmax-input minmax-input-max"
          style={{ zIndex: min > (lowerBound + upperBound) / 2 ? 2 : 1 }}
        />
      </div>
      <div className="flex items-center justify-between gap-3 text-[14px] font-semibold text-muted">
        <span>{lowerBound} min</span>
        <span>{upperBound} min</span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="text-[14px] font-semibold text-muted">
          Min per lesson
          <input
            type="number"
            inputMode="numeric"
            min={lowerBound}
            max={max}
            step={step}
            value={min}
            onChange={(event) => setMin(Number(event.target.value))}
            className="field mt-1"
          />
        </label>
        <label className="text-[14px] font-semibold text-muted">
          Max per lesson
          <input
            type="number"
            inputMode="numeric"
            min={min}
            max={upperBound}
            step={step}
            value={max}
            onChange={(event) => setMax(Number(event.target.value))}
            className="field mt-1"
          />
        </label>
      </div>
    </fieldset>
  );
}
