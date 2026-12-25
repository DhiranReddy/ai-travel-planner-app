'use client';

import { useMemo, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { toast } from 'sonner';
import { Check, Loader2, Pencil, Plus, Send, Trash2, X } from 'lucide-react';
import {
  itineraryService,
  type Itinerary,
  type ItineraryActivity,
  type ItineraryAttraction,
  type ItineraryDay,
  type ItineraryRestaurant,
} from '@/lib/itinerary-service';
import { formatCurrency } from '@/lib/currency';

type Section = 'activities' | 'restaurants' | 'attractions';

interface Stop {
  section: Section;
  index: number;
  title: string;
  when: string;
  detail: string;
  rank: number;
}

const MEALS = ['Breakfast', 'Lunch', 'Dinner'];
const SIGHT_TIMES = ['Morning', 'Afternoon', 'Evening'];
const KIND_LABEL: Record<Section, string> = { activities: 'Activity', restaurants: 'Meal', attractions: 'Sight' };
const WORD_RANK: Record<string, number> = { breakfast: 480, morning: 570, lunch: 750, afternoon: 840, evening: 1080, dinner: 1140 };

function rankOf(when: string) {
  const m = /^(\d{1,2}):(\d{2})/.exec(when);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return WORD_RANK[when.toLowerCase()] ?? 780;
}

function stopsOf(day?: ItineraryDay): Stop[] {
  if (!day) return [];
  const stops: Stop[] = [];
  (day.activities || []).forEach((a, index) => stops.push({
    section: 'activities', index, title: a.activity || 'Activity', when: a.time || '', detail: a.notes || a.location || '', rank: rankOf(a.time || ''),
  }));
  (day.restaurants || []).forEach((r, index) => stops.push({
    section: 'restaurants', index, title: r.name || 'Meal', when: r.meal || '', detail: [r.cuisine, r.specialty].filter(Boolean).join(', '), rank: rankOf(r.meal || ''),
  }));
  (day.attractions || []).forEach((a, index) => stops.push({
    section: 'attractions', index, title: a.name || 'Sight', when: a.best_time || '', detail: a.tip || a.address || '', rank: rankOf(a.best_time || ''),
  }));
  return stops.sort((a, b) => a.rank - b.rank);
}

interface Draft {
  section: Section;
  title: string;
  when: string;
  detail: string;
}

const emptyDraft = (section: Section = 'activities'): Draft => ({
  section,
  title: '',
  when: section === 'activities' ? '10:00' : section === 'restaurants' ? 'Lunch' : 'Morning',
  detail: '',
});

function WhenInput({ section, value, onChange }: { section: Section; value: string; onChange: (v: string) => void }) {
  const cls = 'h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-signal focus:ring-2 focus:ring-signal/15';
  if (section === 'activities') {
    return <input type="time" aria-label="Time" value={/^\d{1,2}:\d{2}$/.test(value) ? value.padStart(5, '0') : ''} onChange={(e) => onChange(e.target.value)} className={cls} />;
  }
  const options = section === 'restaurants' ? MEALS : SIGHT_TIMES;
  return (
    <select aria-label={section === 'restaurants' ? 'Meal' : 'Time of day'} value={options.includes(value) ? value : options[0]} onChange={(e) => onChange(e.target.value)} className={cls}>
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );
}

function StopForm({ draft, onChange, onSubmit, onCancel, submitLabel, allowKind }: {
  draft: Draft;
  onChange: (d: Draft) => void;
  onSubmit: () => void;
  onCancel: () => void;
  submitLabel: string;
  allowKind: boolean;
}) {
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (draft.title.trim()) onSubmit(); }}
      className="space-y-3 rounded-2xl border border-signal/30 bg-mint-soft/40 p-4"
    >
      <div className="flex flex-wrap gap-2">
        {allowKind && (
          <select
            aria-label="Kind of stop"
            value={draft.section}
            onChange={(e) => onChange({ ...emptyDraft(e.target.value as Section), title: draft.title, detail: draft.detail })}
            className="h-10 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-signal"
          >
            <option value="activities">Activity</option>
            <option value="restaurants">Meal</option>
            <option value="attractions">Sight</option>
          </select>
        )}
        <WhenInput section={draft.section} value={draft.when} onChange={(when) => onChange({ ...draft, when })} />
      </div>
      <input
        autoFocus
        value={draft.title}
        onChange={(e) => onChange({ ...draft, title: e.target.value })}
        placeholder={draft.section === 'restaurants' ? 'Restaurant name' : 'What and where, e.g. Sunset at Nahargarh Fort'}
        aria-label="Name"
        maxLength={140}
        className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-signal focus:ring-2 focus:ring-signal/15"
      />
      <input
        value={draft.detail}
        onChange={(e) => onChange({ ...draft, detail: e.target.value })}
        placeholder="Note (optional)"
        aria-label="Note"
        maxLength={200}
        className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-signal focus:ring-2 focus:ring-signal/15"
      />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="h-9 rounded-full border border-line bg-white px-4 text-sm text-neutral-700 hover:bg-fog">Cancel</button>
        <button type="submit" disabled={!draft.title.trim()} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-signal px-4 text-sm font-medium text-white hover:bg-signal-hover disabled:opacity-50">
          <Check className="h-4 w-4" /> {submitLabel}
        </button>
      </div>
    </form>
  );
}

function applyDraft(day: ItineraryDay, draft: Draft, at?: { section: Section; index: number }): ItineraryDay {
  const next: ItineraryDay = {
    ...day,
    activities: [...(day.activities || [])],
    restaurants: [...(day.restaurants || [])],
    attractions: [...(day.attractions || [])],
  };
  // Moving a stop to another kind: take it out of its old list first.
  if (at && at.section !== draft.section) {
    (next[at.section] as unknown[]).splice(at.index, 1);
    at = undefined;
  }
  const title = draft.title.trim();
  const detail = draft.detail.trim();
  if (draft.section === 'activities') {
    const old = at ? next.activities[at.index] : undefined;
    const item: ItineraryActivity = { ...(old || {}), activity: title, time: draft.when, notes: detail || undefined };
    if (at) next.activities[at.index] = item; else next.activities.push(item);
  } else if (draft.section === 'restaurants') {
    const old = at ? next.restaurants![at.index] : undefined;
    const item: ItineraryRestaurant = { ...(old || {}), name: title, meal: draft.when };
    if (!old || detail !== [old.cuisine, old.specialty].filter(Boolean).join(', ')) {
      item.cuisine = detail || undefined;
      item.specialty = undefined;
    }
    if (at) next.restaurants![at.index] = item; else next.restaurants!.push(item);
  } else {
    const old = at ? next.attractions![at.index] : undefined;
    const item: ItineraryAttraction = { ...(old || {}), name: title, best_time: draft.when, tip: detail || undefined };
    if (at) next.attractions![at.index] = item; else next.attractions!.push(item);
  }
  return next;
}

export function PlanEditor({ itinerary, currency, onClose, onSaved, onRegenerateRequest }: {
  itinerary: Itinerary;
  currency: string;
  onClose: () => void;
  onSaved: () => void;
  onRegenerateRequest: () => void;
}) {
  const [schedule, setSchedule] = useState<ItineraryDay[]>(() => JSON.parse(JSON.stringify(itinerary.daily_schedule || [])));
  const [dayIdx, setDayIdx] = useState(0);
  const [editing, setEditing] = useState<{ section: Section; index: number } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const day = schedule[dayIdx];
  const stops = useMemo(() => stopsOf(day), [day]);

  const updateDay = (next: ItineraryDay) => {
    setSchedule((s) => s.map((d, i) => (i === dayIdx ? next : d)));
    setDirty(true);
  };

  const remove = (stop: Stop) => {
    const next = { ...day, [stop.section]: [...((day[stop.section] as unknown[]) || [])] } as ItineraryDay;
    (next[stop.section] as unknown[]).splice(stop.index, 1);
    updateDay(next);
    setEditing(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await itineraryService.updateItinerarySchedule(itinerary.id, schedule);
      setDirty(false);
      toast.success('Plan saved');
      res.overlap_warnings?.slice(0, 2).forEach((w) => toast.warning(w));
      onSaved();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Couldn't save the plan. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const close = () => {
    if (dirty && !window.confirm('Discard your unsaved changes to the plan?')) return;
    onClose();
  };

  const askAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = aiPrompt.trim();
    if (!text) return;
    if (dirty) {
      toast.error('Save or discard your edits first. The AI works from the saved plan.');
      return;
    }
    setAiBusy(true);
    try {
      await itineraryService.optimizeItinerary(itinerary.id, `Day ${day?.day ?? dayIdx + 1}: ${text}`, 'general');
      toast.success('New version of the plan ready');
      setAiPrompt('');
      onSaved();
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "The AI couldn't change the plan. Try again in a minute.");
    } finally {
      setAiBusy(false);
    }
  };

  const dayDate = day?.date && isValid(parseISO(day.date)) ? format(parseISO(day.date), 'EEEE d MMMM') : '';

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-serif text-3xl text-neutral-950">Edit plan</h2>
          <p className="mt-1 text-sm text-neutral-500">Change, add or remove stops, then save. To start over from the group&apos;s answers, regenerate instead.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onRegenerateRequest} className="h-10 rounded-full border border-line bg-white px-4 text-sm font-medium text-neutral-700 hover:bg-fog">Regenerate</button>
          <button type="button" onClick={close} className="h-10 rounded-full border border-line bg-white px-4 text-sm font-medium text-neutral-700 hover:bg-fog">{dirty ? 'Discard' : 'Done'}</button>
          <button type="button" onClick={save} disabled={!dirty || saving} className="inline-flex h-10 items-center gap-2 rounded-full bg-signal px-5 text-sm font-medium text-white hover:bg-signal-hover disabled:opacity-50">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save changes
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Days" className="flex gap-2 overflow-x-auto no-scrollbar lg:flex-col lg:overflow-visible">
          {schedule.map((d, i) => (
            <button
              key={i}
              type="button"
              onClick={() => { setDayIdx(i); setEditing(null); setAdding(false); }}
              aria-current={i === dayIdx ? 'true' : undefined}
              className={`shrink-0 rounded-2xl border px-4 py-3 text-left transition lg:w-full ${i === dayIdx ? 'border-forest bg-forest text-white' : 'border-line bg-white text-neutral-700 hover:bg-fog'}`}
            >
              <span className={`block text-xs ${i === dayIdx ? 'text-white/70' : 'text-neutral-500'}`}>Day {d.day ?? i + 1}</span>
              <span className="block max-w-[14rem] text-sm font-medium lg:max-w-none">{d.theme || `${stopsOf(d).length} stops`}</span>
            </button>
          ))}
        </nav>

        <section className="surface p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-4">
            <div>
              <p className="text-sm text-neutral-500">Day {day?.day ?? dayIdx + 1}{dayDate ? `, ${dayDate}` : ''}</p>
              <input
                value={day?.theme || ''}
                onChange={(e) => day && updateDay({ ...day, theme: e.target.value })}
                placeholder="Name this day"
                aria-label="Day title"
                maxLength={80}
                className="mt-1 w-full rounded-lg bg-transparent font-serif text-2xl text-neutral-950 outline-none focus:bg-fog max-md:font-sans max-md:!text-[20px] max-md:font-[700] max-md:tracking-[-0.01em]"
              />
            </div>
            {typeof day?.estimatedBudget === 'number' && day.estimatedBudget > 0 && (
              <span className="text-sm text-neutral-500">About {formatCurrency(day.estimatedBudget, currency)} for the day</span>
            )}
          </div>

          <ul className="space-y-3">
            {stops.map((stop) => {
              const isEditing = editing?.section === stop.section && editing.index === stop.index;
              return (
                <li key={`${stop.section}-${stop.index}`}>
                  {isEditing && draft ? (
                    <StopForm
                      draft={draft}
                      onChange={setDraft}
                      allowKind
                      submitLabel="Update stop"
                      onCancel={() => setEditing(null)}
                      onSubmit={() => { updateDay(applyDraft(day, draft, editing!)); setEditing(null); }}
                    />
                  ) : (
                    <div className="flex items-start gap-3 rounded-2xl border border-line p-3.5 sm:gap-4 sm:p-4">
                      <span className="hidden w-20 shrink-0 pt-0.5 text-sm font-medium text-neutral-700 sm:block">{stop.when || '—'}</span>
                      <div className="min-w-0 flex-1">
                        {/* Phones: time and kind sit above the name, so the name gets the full width. */}
                        <p className="text-[12px] text-neutral-500 sm:hidden">{[stop.when, KIND_LABEL[stop.section]].filter(Boolean).join(' · ')}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="break-words font-medium text-neutral-950">{stop.title}</h3>
                          <span className="hidden rounded-full bg-fog px-2 py-0.5 text-[11px] text-neutral-600 sm:inline">{KIND_LABEL[stop.section]}</span>
                        </div>
                        {stop.detail && <p className="mt-1 text-sm text-neutral-500">{stop.detail}</p>}
                      </div>
                      <div className="-mr-1.5 -mt-1.5 flex shrink-0 sm:m-0 sm:gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${stop.title}`}
                          onClick={() => { setAdding(false); setEditing({ section: stop.section, index: stop.index }); setDraft({ section: stop.section, title: stop.title, when: stop.when, detail: stop.detail }); }}
                          className="grid h-10 w-10 place-items-center rounded-full text-neutral-500 hover:bg-fog hover:text-ink sm:h-8 sm:w-8 sm:rounded-lg"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${stop.title}`}
                          onClick={() => remove(stop)}
                          className="grid h-10 w-10 place-items-center rounded-full text-neutral-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8 sm:rounded-lg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
            {stops.length === 0 && !adding && (
              <li className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-neutral-500">Nothing planned for this day yet.</li>
            )}
          </ul>

          <div className="mt-4">
            {adding && draft ? (
              <StopForm
                draft={draft}
                onChange={setDraft}
                allowKind
                submitLabel="Add stop"
                onCancel={() => setAdding(false)}
                onSubmit={() => { updateDay(applyDraft(day, draft)); setAdding(false); }}
              />
            ) : (
              <button
                type="button"
                onClick={() => { setEditing(null); setDraft(emptyDraft()); setAdding(true); }}
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line text-sm font-medium text-neutral-600 hover:border-signal hover:text-ink"
              >
                <Plus className="h-4 w-4" /> Add a stop
              </button>
            )}
          </div>

          <form onSubmit={askAi} className="mt-6 border-t border-line pt-5">
            <label htmlFor="ai-adjust" className="text-sm font-medium text-neutral-800">Ask the AI to change this day</label>
            <p className="mt-0.5 text-xs text-neutral-500">Makes a new version of the plan. It keeps the group&apos;s answers in mind.</p>
            <div className="mt-2 flex gap-2">
              <input
                id="ai-adjust"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                disabled={aiBusy}
                placeholder="e.g. a slower morning and a rooftop dinner"
                className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-4 text-sm outline-none focus:border-signal focus:ring-2 focus:ring-signal/15"
              />
              <button type="submit" disabled={aiBusy || !aiPrompt.trim()} aria-label="Ask the AI" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-signal text-white hover:bg-signal-hover disabled:opacity-50">
                {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
            {aiBusy && <p className="mt-2 text-xs text-neutral-500">Working on it. This can take a minute.</p>}
          </form>
        </section>
      </div>
      {dirty && (
        <div className="sticky bottom-4 z-20 mx-auto flex w-fit items-center gap-3 rounded-full border border-line bg-white px-4 py-2 text-sm shadow-lg">
          Unsaved changes
          <button type="button" onClick={() => { setSchedule(JSON.parse(JSON.stringify(itinerary.daily_schedule || []))); setDirty(false); setEditing(null); setAdding(false); }} className="inline-flex items-center gap-1 text-neutral-600 hover:text-ink"><X className="h-3.5 w-3.5" /> Undo all</button>
          <button type="button" onClick={save} disabled={saving} className="rounded-full bg-signal px-3 py-1 font-medium text-white hover:bg-signal-hover disabled:opacity-50">Save</button>
        </div>
      )}
    </div>
  );
}
