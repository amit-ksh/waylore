import { useState } from "react";
import { datesText, isoDay } from "./lib";
import { nextTime } from "../shared/season";
import Season from "./Season";
import { Round, Sheet } from "./ui";

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
// 1 January 2024 was a Monday.
const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i));

/** Pick a first and last day. The first tap starts a range, the second ends it. */
export function DatesSheet({ open, onClose, onPick, start = "", end = "", action, busy, city }: { city?: { key: string; name: string }; open: boolean; onClose: () => void; onPick: (start: string, end: string) => void; start?: string; end?: string; action: string; busy?: boolean }) {
  const today = isoDay();
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const [month, setMonth] = useState(() => new Date(`${(start || today).slice(0, 7)}-01T00:00:00`));
  const y = month.getFullYear();
  const m = month.getMonth();
  const blanks = (new Date(y, m, 1).getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const last = to || from;

  const pick = (d: string) => {
    if (!from || to || d < from) {
      setFrom(d);
      setTo("");
    } else setTo(d);
  };

  return (
    <Sheet open={open} onClose={onClose} title="When are you going?">
      {city && <Season city={city} month={m + 1} onMonth={(n) => setMonth(nextTime(n))} />}
      <div>
        <div className="row apart" style={{ marginBottom: 8 }}>
          <Round icon="back" label="Previous month" tone="soft" disabled={iso(y, m, 1) <= today} onClick={() => setMonth(new Date(y, m - 1, 1))} />
          <h3 aria-live="polite">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h3>
          <Round icon="next" label="Next month" tone="soft" onClick={() => setMonth(new Date(y, m + 1, 1))} />
        </div>
        <div className="cal">
          {weekdays.map((d) => <b key={d.getDay()} aria-hidden="true">{d.toLocaleDateString(undefined, { weekday: "short" })}</b>)}
          {Array.from({ length: days }, (_, i) => {
            const d = iso(y, m, i + 1);
            const isFrom = d === from;
            const isTo = d === last && Boolean(from);
            const spans = from && last !== from;
            return (
              <button
                key={d}
                type="button"
                disabled={d < today}
                style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
                className={isFrom || isTo ? `edge ${spans ? (isFrom ? "from" : "to") : ""}` : from && d > from && d < last ? "in" : ""}
                aria-pressed={isFrom || isTo}
                aria-label={new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
                onClick={() => pick(d)}
              >
                <span>{i + 1}</span>
              </button>
            );
          })}
        </div>
      </div>
      <button className="btn full stick" disabled={!from || busy} onClick={() => onPick(from, last)}>
        {from ? `${action} · ${datesText(from, last)}` : "Pick your first day"}
      </button>
    </Sheet>
  );
}
