import { useEffect, useState, type ChangeEvent } from "react";
import { Check, Pencil, X } from "lucide-react";
import { countries } from "./countries";

type FieldType = "text" | "email" | "tel" | "date" | "country" | "textarea";

export function EditableProfileField({
  label,
  value,
  type = "text",
  onSave,
}: {
  label: string;
  value: string;
  type?: FieldType;
  onSave: (value: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [editing, value]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await onSave(draft.trim());
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not save ${label.toLowerCase()}.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="profile-editable-field min-w-0">
      <label className="flex min-w-0 flex-col">
        <span className="mb-2 text-[13px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
        {editing && type === "country" ? (
          <select
            autoFocus
            value={draft}
            onChange={(event: ChangeEvent<HTMLSelectElement>) => setDraft(event.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 dark:border-border dark:bg-background dark:text-foreground"
          >
            <option value="">Select a country</option>
            {draft && !countries.includes(draft) && <option value={draft}>{draft}</option>}
            {countries.map((country) => <option key={country} value={country}>{country}</option>)}
          </select>
        ) : editing && type === "textarea" ? (
          <textarea
            autoFocus
            value={draft}
            rows={4}
            onChange={(event) => setDraft(event.target.value)}
            className="w-full resize-y rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 dark:border-border dark:bg-background dark:text-foreground"
          />
        ) : (
          <input
            autoFocus={editing}
            type={editing ? type : "text"}
            value={editing ? draft : value}
            readOnly={!editing}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={editing && type === "country" ? "Select a country" : ""}
            className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-700 outline-none placeholder:text-gray-400 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15 read-only:cursor-default dark:border-border dark:bg-background dark:text-foreground"
          />
        )}
      </label>
      <div className={`profile-editable-actions mt-2 flex min-h-8 items-center gap-2${editing ? " is-editing" : ""}`}>
        {editing ? (
          <>
            <button type="button" disabled={saving} onClick={() => void save()} className="inline-flex items-center gap-1 rounded-md bg-[#166534] px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-60">
              <Check className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save"}
            </button>
            <button type="button" disabled={saving} onClick={() => { setDraft(value); setError(null); setEditing(false); }} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-foreground disabled:opacity-60">
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
          </>
        ) : (
          <button type="button" aria-label={`Edit ${label}`} onClick={() => { setDraft(value); setError(null); setEditing(true); }} className="inline-flex items-center gap-1.5 rounded-lg border border-[#dfe5e1] px-2.5 py-1.5 text-xs font-semibold text-[#166534] transition hover:bg-emerald-50 dark:border-[#34493a] dark:text-emerald-300 dark:hover:bg-[#17251d]">
            <Pencil className="h-3.5 w-3.5" /> Edit
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
