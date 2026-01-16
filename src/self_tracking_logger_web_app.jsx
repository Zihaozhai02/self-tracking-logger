import React, { useEffect, useMemo, useRef, useState } from "react";

// Self-Tracking Logger (single-file React app)
// - Logs EVENTS + STATES with controlled vocab
// - Stores in localStorage
// - Exports events.csv + states.csv
// - Works offline (after first load)

const SUBJECT_OPTIONS = [
  { value: "Z", label: "Z" },
  { value: "K", label: "K" },
];

const EVENT_CATEGORY_OPTIONS = [
  { value: "substance", label: "substance" },
  { value: "ingestion", label: "ingestion" },
  { value: "physiology", label: "physiology" },
  { value: "acute_event", label: "acute_event" },
];

const EVENT_SUBTYPE_OPTIONS_BY_CATEGORY = {
  substance: ["caffeine", "alcohol", "nicotine"],
  ingestion: ["meal_hot", "meal_cold", "hydration_water", "hydration_electrolyte"],
  physiology: ["toilet_urination", "toilet_defecation"],
  acute_event: ["physical_exertion", "cognitive_stress", "emotional_stress", "startle", "urgency"],
};

const INTENSITY_OPTIONS = ["low", "medium", "high"];

const STATE_OPTIONS = {
  posture: ["lying", "sitting", "standing"],
  recline: ["upright", "semi", "flat"],
  activity_level: ["sedentary", "light", "active"],
  cognitive_load: ["none", "low", "medium", "high"],
  task_type: ["studying", "problem_solving", "passive", "conversation", "work_admin", "other"],
  screen: ["none", "phone", "laptop"],
  light: ["dim", "indoor", "daylight"],
  social: ["alone", "conversation", "group"],
};

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatLocalDateTime(dateObj) {
  const y = dateObj.getFullYear();
  const m = pad2(dateObj.getMonth() + 1);
  const d = pad2(dateObj.getDate());
  const hh = pad2(dateObj.getHours());
  const mm = pad2(dateObj.getMinutes());
  const ss = pad2(dateObj.getSeconds());
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function toCsvValue(v) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[\n\r\t,"]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

function rowsToCsv(headers, rows) {
  const lines = [];
  lines.push(headers.map(toCsvValue).join(","));
  for (const row of rows) {
    lines.push(headers.map((h) => toCsvValue(row[h] ?? "")).join(","));
  }
  return lines.join("\n") + "\n";
}

function downloadTextFile(filename, text) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function generateNextId(prefix, existingIds) {
  // prefix: "E" or "S"; format E0001
  let maxNum = 0;
  for (const id of existingIds) {
    if (typeof id !== "string") continue;
    if (!id.startsWith(prefix)) continue;
    const n = Number.parseInt(id.slice(1), 10);
    if (Number.isFinite(n)) maxNum = Math.max(maxNum, n);
  }
  const next = maxNum + 1;
  return `${prefix}${String(next).padStart(4, "0")}`;
}

function getTodayRange() {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function withinRange(ts, startDate, endDate) {
  // ts: "YYYY-MM-DD HH:MM:SS"
  if (!ts) return false;
  const isoLike = ts.replace(" ", "T");
  const parsed = new Date(isoLike);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed >= startDate && parsed <= endDate;
}

const STORAGE_KEYS = {
  events: "self_tracking_logger_events_v1",
  states: "self_tracking_logger_states_v1",
};

function usePersistentArray(key) {
  const [items, setItems] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [key, items]);

  return [items, setItems];
}

function Pill({ children }) {
  return (
    <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs">
      {children}
    </span>
  );
}

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <div className="text-sm font-medium">{label}</div>
      <div className="mt-1">{children}</div>
      {hint ? <div className="mt-1 text-xs text-gray-600">{hint}</div> : null}
    </label>
  );
}

function Select({ value, onChange, options, placeholder }) {
  return (
    <select
      className="w-full rounded-xl border px-3 py-2 text-sm"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {placeholder ? <option value="">{placeholder}</option> : null}
      {options.map((opt) => {
        const o = typeof opt === "string" ? { value: opt, label: opt } : opt;
        return (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        );
      })}
    </select>
  );
}

function TextInput({ value, onChange, placeholder, type = "text" }) {
  return (
    <input
      className="w-full rounded-xl border px-3 py-2 text-sm"
      value={value}
      placeholder={placeholder}
      type={type}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function TextArea({ value, onChange, placeholder }) {
  return (
    <textarea
      className="w-full rounded-xl border px-3 py-2 text-sm"
      rows={3}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function Toggle({ value, onChange, options }) {
  return (
    <div className="inline-flex overflow-hidden rounded-xl border">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`px-3 py-2 text-sm ${active ? "bg-black text-white" : "bg-white"}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl px-3 py-2 text-sm ${active ? "bg-black text-white" : "border"}`}
    >
      {children}
    </button>
  );
}

function SectionCard({ title, subtitle, children, right }) {
  return (
    <div className="rounded-2xl border bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-base font-semibold">{title}</div>
          {subtitle ? <div className="mt-0.5 text-sm text-gray-600">{subtitle}</div> : null}
        </div>
        {right}
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function DataTable({ rows, columns, onDeleteRow, rowKey }) {
  return (
    <div className="overflow-auto rounded-2xl border">
      <table className="min-w-full text-left text-sm">
        <thead className="bg-gray-50">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className="whitespace-nowrap px-3 py-2 font-medium">
                {c.label}
              </th>
            ))}
            {onDeleteRow ? <th className="px-3 py-2" /> : null}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td className="px-3 py-3 text-gray-600" colSpan={columns.length + (onDeleteRow ? 1 : 0)}>
                No rows yet.
              </td>
            </tr>
          ) : (
            rows.map((r) => (
              <tr key={r[rowKey]} className="border-t">
                {columns.map((c) => (
                  <td key={c.key} className="whitespace-nowrap px-3 py-2">
                    {r[c.key] ? <span>{r[c.key]}</span> : <span className="text-gray-400">—</span>}
                  </td>
                ))}
                {onDeleteRow ? (
                  <td className="whitespace-nowrap px-3 py-2">
                    <button
                      type="button"
                      className="rounded-xl border px-2 py-1 text-xs"
                      onClick={() => onDeleteRow(r[rowKey])}
                    >
                      Delete
                    </button>
                  </td>
                ) : null}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function SelfTrackingLoggerApp() {
  const [events, setEvents] = usePersistentArray(STORAGE_KEYS.events);
  const [states, setStates] = usePersistentArray(STORAGE_KEYS.states);

  const [activeTab, setActiveTab] = useState("event"); // "event" | "state" | "review"

  // Shared
  const [subjectId, setSubjectId] = useState("Z");

  // EVENT form state
  const [eventCategory, setEventCategory] = useState("substance");
  const [eventSubtype, setEventSubtype] = useState("caffeine");
  const [eventIntensity, setEventIntensity] = useState("medium");
  const [eventStartTime, setEventStartTime] = useState(() => formatLocalDateTime(new Date()));
  const [eventEndTime, setEventEndTime] = useState("");
  const [eventAmount, setEventAmount] = useState("");
  const [eventUnit, setEventUnit] = useState("");
  const [eventContext, setEventContext] = useState("");
  const [eventNotes, setEventNotes] = useState("");

  // STATE form state
  const [stateStartTime, setStateStartTime] = useState(() => formatLocalDateTime(new Date()));
  const [stateEndTime, setStateEndTime] = useState("");
  const [statePosture, setStatePosture] = useState("sitting");
  const [stateRecline, setStateRecline] = useState("upright");
  const [stateActivityLevel, setStateActivityLevel] = useState("sedentary");
  const [stateCognitiveLoad, setStateCognitiveLoad] = useState("low");
  const [stateTaskType, setStateTaskType] = useState("passive");
  const [stateScreen, setStateScreen] = useState("phone");
  const [stateLight, setStateLight] = useState("indoor");
  const [stateSocial, setStateSocial] = useState("alone");
  const [stateLocation, setStateLocation] = useState("");
  const [stateNotes, setStateNotes] = useState("");

  // “Now” button should not steal focus too aggressively
  const nowRef = useRef(null);

  const eventSubtypeOptions = useMemo(() => {
    return EVENT_SUBTYPE_OPTIONS_BY_CATEGORY[eventCategory] ?? [];
  }, [eventCategory]);

  useEffect(() => {
    // Keep subtype valid when category changes
    if (!eventSubtypeOptions.includes(eventSubtype)) {
      setEventSubtype(eventSubtypeOptions[0] ?? "");
    }
  }, [eventSubtypeOptions, eventSubtype]);

  const todayRange = useMemo(() => getTodayRange(), []);

  const todayEvents = useMemo(() => {
    return events
      .filter((e) => e.subject_id === subjectId)
      .filter((e) => withinRange(e.start_time, todayRange.start, todayRange.end))
      .sort((a, b) => (a.start_time < b.start_time ? 1 : -1));
  }, [events, subjectId, todayRange.start, todayRange.end]);

  const todayStates = useMemo(() => {
    return states
      .filter((s) => s.subject_id === subjectId)
      .filter((s) => withinRange(s.start_time, todayRange.start, todayRange.end))
      .sort((a, b) => (a.start_time < b.start_time ? 1 : -1));
  }, [states, subjectId, todayRange.start, todayRange.end]);

  function setNowForEventStart() {
    setEventStartTime(formatLocalDateTime(new Date()));
  }

  function setNowForEventEnd() {
    setEventEndTime(formatLocalDateTime(new Date()));
  }

  function setNowForStateStart() {
    setStateStartTime(formatLocalDateTime(new Date()));
  }

  function setNowForStateEnd() {
    setStateEndTime(formatLocalDateTime(new Date()));
  }

  function addEventRow() {
    const existingIds = events.map((e) => e.event_id);
    const eventId = generateNextId("E", existingIds);

    const row = {
      event_id: eventId,
      subject_id: subjectId,
      start_time: eventStartTime,
      end_time: eventEndTime,
      category: eventCategory,
      subtype: eventSubtype,
      intensity: eventIntensity,
      amount: eventAmount,
      unit: eventUnit,
      context: eventContext,
      notes: eventNotes,
    };

    // Basic validation: start_time required
    if (!row.start_time) return;
    if (!row.category || !row.subtype) return;
    if (!row.intensity) return;

    setEvents((prev) => [row, ...prev]);

    // Convenience: clear some fields but keep category/intensity
    setEventEndTime("");
    setEventAmount("");
    setEventUnit("");
    setEventContext("");
    setEventNotes("");
    setEventStartTime(formatLocalDateTime(new Date()));
  }

  function addStateRow() {
    const existingIds = states.map((s) => s.state_id);
    const stateId = generateNextId("S", existingIds);

    const row = {
      state_id: stateId,
      subject_id: subjectId,
      start_time: stateStartTime,
      end_time: stateEndTime,
      posture: statePosture,
      recline: stateRecline,
      activity_level: stateActivityLevel,
      cognitive_load: stateCognitiveLoad,
      task_type: stateTaskType,
      screen: stateScreen,
      light: stateLight,
      social: stateSocial,
      location: stateLocation,
      notes: stateNotes,
    };

    if (!row.start_time || !row.end_time) return;

    setStates((prev) => [row, ...prev]);

    // Convenience
    setStateNotes("");
    setStateLocation("");
    setStateStartTime(formatLocalDateTime(new Date()));
    setStateEndTime("");
  }

  function deleteEventRow(eventId) {
    setEvents((prev) => prev.filter((e) => e.event_id !== eventId));
  }

  function deleteStateRow(stateId) {
    setStates((prev) => prev.filter((s) => s.state_id !== stateId));
  }

  function exportEventsCsv() {
    const headers = [
      "event_id",
      "subject_id",
      "start_time",
      "end_time",
      "category",
      "subtype",
      "intensity",
      "amount",
      "unit",
      "context",
      "notes",
    ];
    const csv = rowsToCsv(headers, events);
    downloadTextFile("events.csv", csv);
  }

  function exportStatesCsv() {
    const headers = [
      "state_id",
      "subject_id",
      "start_time",
      "end_time",
      "posture",
      "recline",
      "activity_level",
      "cognitive_load",
      "task_type",
      "screen",
      "light",
      "social",
      "location",
      "notes",
    ];
    const csv = rowsToCsv(headers, states);
    downloadTextFile("states.csv", csv);
  }

  function clearAllData() {
    if (!confirm("Delete all stored events and states from this browser?")) return;
    setEvents([]);
    setStates([]);
  }

  const eventColumns = [
    { key: "event_id", label: "ID" },
    { key: "subject_id", label: "Subject" },
    { key: "start_time", label: "Start" },
    { key: "end_time", label: "End" },
    { key: "category", label: "Category" },
    { key: "subtype", label: "Subtype" },
    { key: "intensity", label: "Intensity" },
    { key: "amount", label: "Amount" },
    { key: "unit", label: "Unit" },
    { key: "context", label: "Context" },
  ];

  const stateColumns = [
    { key: "state_id", label: "ID" },
    { key: "subject_id", label: "Subject" },
    { key: "start_time", label: "Start" },
    { key: "end_time", label: "End" },
    { key: "posture", label: "Posture" },
    { key: "activity_level", label: "Activity" },
    { key: "cognitive_load", label: "Cog" },
    { key: "task_type", label: "Task" },
    { key: "screen", label: "Screen" },
    { key: "light", label: "Light" },
    { key: "social", label: "Social" },
    { key: "location", label: "Location" },
  ];

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="mx-auto max-w-6xl space-y-4">
        <header className="flex flex-col gap-3 rounded-2xl border bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-xl font-semibold">Self-Tracking Logger</div>
            <div className="mt-1 text-sm text-gray-600">
              Event + State logging with controlled vocab. Stored locally. Export to CSV for analysis.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-1 text-sm text-gray-600">Subject</div>
            <Toggle value={subjectId} onChange={setSubjectId} options={SUBJECT_OPTIONS} />
            <button
              type="button"
              onClick={() => {
                exportEventsCsv();
                exportStatesCsv();
              }}
              className="rounded-xl bg-black px-3 py-2 text-sm text-white"
            >
              Export CSVs
            </button>
            <button type="button" onClick={clearAllData} className="rounded-xl border px-3 py-2 text-sm">
              Clear
            </button>
          </div>
        </header>

        <div className="flex flex-wrap gap-2">
          <TabButton active={activeTab === "event"} onClick={() => setActiveTab("event")}>
            Log Event
          </TabButton>
          <TabButton active={activeTab === "state"} onClick={() => setActiveTab("state")}>
            Log State
          </TabButton>
          <TabButton active={activeTab === "review"} onClick={() => setActiveTab("review")}>
            Review Today
          </TabButton>
        </div>

        {activeTab === "event" ? (
          <SectionCard
            title="Event Log"
            subtitle="Discrete triggers (substance / ingestion / physiology / acute_event)."
            right={
              <div className="flex items-center gap-2">
                <Pill>Category = mechanism</Pill>
                <button
                  ref={nowRef}
                  type="button"
                  onClick={setNowForEventStart}
                  className="rounded-xl border px-3 py-2 text-sm"
                >
                  Set Start = Now
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <Field label="Start time">
                <div className="flex gap-2">
                  <TextInput value={eventStartTime} onChange={setEventStartTime} placeholder="YYYY-MM-DD HH:MM:SS" />
                  <button type="button" onClick={setNowForEventStart} className="rounded-xl border px-3 py-2 text-sm">
                    Now
                  </button>
                </div>
              </Field>

              <Field label="End time (optional)" hint="Use if duration > 1–2 min">
                <div className="flex gap-2">
                  <TextInput value={eventEndTime} onChange={setEventEndTime} placeholder="YYYY-MM-DD HH:MM:SS" />
                  <button type="button" onClick={setNowForEventEnd} className="rounded-xl border px-3 py-2 text-sm">
                    Now
                  </button>
                </div>
              </Field>

              <Field label="Intensity">
                <Select value={eventIntensity} onChange={setEventIntensity} options={INTENSITY_OPTIONS} />
              </Field>

              <Field label="Category">
                <Select value={eventCategory} onChange={setEventCategory} options={EVENT_CATEGORY_OPTIONS} />
              </Field>

              <Field label="Subtype">
                <Select value={eventSubtype} onChange={setEventSubtype} options={eventSubtypeOptions} />
              </Field>

              <Field label="Amount (optional)" hint="e.g. 200 ml, 1 unit, 1 count">
                <div className="flex gap-2">
                  <TextInput value={eventAmount} onChange={setEventAmount} placeholder="number" type="number" />
                  <TextInput value={eventUnit} onChange={setEventUnit} placeholder="ml / unit / count" />
                </div>
              </Field>

              <Field label="Context (optional)" hint="home / lab / commute / bar">
                <TextInput value={eventContext} onChange={setEventContext} placeholder="context" />
              </Field>

              <Field label="Notes (optional)">
                <TextArea value={eventNotes} onChange={setEventNotes} placeholder="short note" />
              </Field>

              <div className="md:col-span-3">
                <button
                  type="button"
                  onClick={addEventRow}
                  className="w-full rounded-2xl bg-black px-4 py-3 text-sm font-medium text-white"
                >
                  Add Event
                </button>
              </div>
            </div>
          </SectionCard>
        ) : null}

        {activeTab === "state" ? (
          <SectionCard
            title="State Log"
            subtitle="Continuous context (must have start + end)."
            right={
              <div className="flex items-center gap-2">
                <Pill>Non-overlapping per subject</Pill>
                <button type="button" onClick={setNowForStateStart} className="rounded-xl border px-3 py-2 text-sm">
                  Set Start = Now
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <Field label="Start time">
                <div className="flex gap-2">
                  <TextInput value={stateStartTime} onChange={setStateStartTime} placeholder="YYYY-MM-DD HH:MM:SS" />
                  <button type="button" onClick={setNowForStateStart} className="rounded-xl border px-3 py-2 text-sm">
                    Now
                  </button>
                </div>
              </Field>

              <Field label="End time">
                <div className="flex gap-2">
                  <TextInput value={stateEndTime} onChange={setStateEndTime} placeholder="YYYY-MM-DD HH:MM:SS" />
                  <button type="button" onClick={setNowForStateEnd} className="rounded-xl border px-3 py-2 text-sm">
                    Now
                  </button>
                </div>
              </Field>

              <Field label="Posture">
                <Select value={statePosture} onChange={setStatePosture} options={STATE_OPTIONS.posture} />
              </Field>

              <Field label="Recline">
                <Select value={stateRecline} onChange={setStateRecline} options={STATE_OPTIONS.recline} />
              </Field>

              <Field label="Activity level">
                <Select value={stateActivityLevel} onChange={setStateActivityLevel} options={STATE_OPTIONS.activity_level} />
              </Field>

              <Field label="Cognitive load">
                <Select value={stateCognitiveLoad} onChange={setStateCognitiveLoad} options={STATE_OPTIONS.cognitive_load} />
              </Field>

              <Field label="Task type">
                <Select value={stateTaskType} onChange={setStateTaskType} options={STATE_OPTIONS.task_type} />
              </Field>

              <Field label="Screen">
                <Select value={stateScreen} onChange={setStateScreen} options={STATE_OPTIONS.screen} />
              </Field>

              <Field label="Light">
                <Select value={stateLight} onChange={setStateLight} options={STATE_OPTIONS.light} />
              </Field>

              <Field label="Social">
                <Select value={stateSocial} onChange={setStateSocial} options={STATE_OPTIONS.social} />
              </Field>

              <Field label="Location (optional)">
                <TextInput value={stateLocation} onChange={setStateLocation} placeholder="home / lab / commute" />
              </Field>

              <Field label="Notes (optional)">
                <TextArea value={stateNotes} onChange={setStateNotes} placeholder="short note" />
              </Field>

              <div className="md:col-span-4">
                <button
                  type="button"
                  onClick={addStateRow}
                  className="w-full rounded-2xl bg-black px-4 py-3 text-sm font-medium text-white"
                >
                  Add State
                </button>
              </div>
            </div>
          </SectionCard>
        ) : null}

        {activeTab === "review" ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SectionCard
              title={`Today — Events (${subjectId})`}
              subtitle="Most recent first. Export for analysis."
              right={
                <button type="button" onClick={exportEventsCsv} className="rounded-xl border px-3 py-2 text-sm">
                  Export events.csv
                </button>
              }
            >
              <DataTable rows={todayEvents} columns={eventColumns} onDeleteRow={deleteEventRow} rowKey="event_id" />
            </SectionCard>

            <SectionCard
              title={`Today — States (${subjectId})`}
              subtitle="Make sure states don’t overlap per subject."
              right={
                <button type="button" onClick={exportStatesCsv} className="rounded-xl border px-3 py-2 text-sm">
                  Export states.csv
                </button>
              }
            >
              <DataTable rows={todayStates} columns={stateColumns} onDeleteRow={deleteStateRow} rowKey="state_id" />
            </SectionCard>

            <SectionCard title="Quick checks" subtitle="Prevents merge bugs later.">
              <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
                <li>Events: start_time present; end_time optional.</li>
                <li>States: start_time and end_time always present.</li>
                <li>Per subject: avoid overlapping states; keep them sequential.</li>
                <li>Keep category/subtype within the dropdowns (no custom text).</li>
              </ul>
            </SectionCard>

            <SectionCard title="Data storage" subtitle="Where your logs live.">
              <div className="space-y-2 text-sm text-gray-700">
                <div>
                  Stored in <Pill>localStorage</Pill> in this browser. Use <Pill>Export CSVs</Pill> regularly.
                </div>
                <div className="text-xs text-gray-600">
                  If you need cross-device sync, host this app and add a backend later (e.g., Google Sheets API, Supabase).
                </div>
              </div>
            </SectionCard>
          </div>
        ) : null}

        <footer className="rounded-2xl border bg-white p-4 text-xs text-gray-600">
          <div className="flex flex-wrap gap-2">
            <Pill>Subjects: Z, K</Pill>
            <Pill>Events: substance / ingestion / physiology / acute_event</Pill>
            <Pill>States: posture, activity, cognitive, environment</Pill>
          </div>
          <div className="mt-2">
            Tip: for toilet events, log a short event right before and right after (or add end_time) to support pre/post comparisons.
          </div>
        </footer>
      </div>
    </div>
  );
}
