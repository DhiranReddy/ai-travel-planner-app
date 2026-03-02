import type { Itinerary, ItineraryDay } from './itinerary-service';

interface TripMeta {
  name: string;
  destination?: string;
  start_date?: string;
  end_date?: string;
}

// Sort helpers (mirror page.tsx logic)
const MEAL_TIMES: Record<string, string> = { Breakfast: '08:00', Lunch: '12:30', Dinner: '19:00' };
const BEST_TIME_MAP: Record<string, string> = { Morning: '09:30', Afternoon: '14:00', Evening: '18:00' };

interface TLRow { time: string; kind: string; label: string; sub?: string; loc?: string; cost?: string }

function buildRows(day: ItineraryDay): TLRow[] {
  const rows: TLRow[] = [];
  (day.activities ?? []).forEach((a) =>
    rows.push({ time: a.time || '10:00', kind: 'activity', label: a.activity, sub: a.notes, loc: a.location, cost: a.cost }));
  (day.restaurants ?? []).forEach((r) =>
    rows.push({ time: MEAL_TIMES[r.meal] ?? '12:00', kind: 'restaurant', label: `${r.meal}: ${r.name}`, sub: r.cuisine, loc: r.address, cost: r.cost }));
  (day.attractions ?? []).forEach((a) =>
    rows.push({ time: BEST_TIME_MAP[a.best_time ?? ''] ?? '10:00', kind: 'attraction', label: a.name, sub: undefined, loc: undefined, cost: a.cost }));
  return rows.sort((a, b) => a.time.localeCompare(b.time));
}

function esc(s?: string | null) {
  if (!s) return '';
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtDate(iso?: string) {
  if (!iso) return '';
  try { return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); }
  catch { return iso; }
}

function kindDot(kind: string) {
  if (kind === 'restaurant') return '#f59e0b';
  if (kind === 'attraction')  return '#3b82f6';
  return '#9ca3af';
}

export function exportItineraryPDF(itinerary: Itinerary, trip: TripMeta) {
  const days: ItineraryDay[] = itinerary.daily_schedule ?? [];
  const tips: string[]       = (itinerary as any).travel_tips ?? [];
  const cost                  = itinerary.estimated_cost ?? {};

  const dayBlocks = days.map((day) => {
    const rows = buildRows(day);
    const rowHtml = rows.map((r) => `
      <div class="row">
        <div class="dot" style="background:${kindDot(r.kind)};"></div>
        <div class="row-body">
          <span class="time">${esc(r.time)}</span>
          <span class="row-label">${esc(r.label)}</span>
          ${r.sub  ? `<span class="row-sub">${esc(r.sub)}</span>`  : ''}
          ${r.loc  ? `<span class="row-loc">📍 ${esc(r.loc)}</span>` : ''}
          ${r.cost ? `<span class="badge">${esc(r.cost)}</span>` : ''}
        </div>
      </div>`).join('');

    return `
      <div class="day-block">
        <div class="day-header">
          <div class="day-num">Day ${day.day ?? '?'}</div>
          <div class="day-info">
            ${day.date  ? `<span class="day-date">${fmtDate(day.date)}</span>` : ''}
            ${day.theme ? `<span class="day-theme">${esc(day.theme)}</span>` : ''}
          </div>
          ${day.estimatedBudget != null ? `<span class="day-budget">~$${day.estimatedBudget}</span>` : ''}
        </div>
        <div class="rows">${rowHtml || '<p class="empty">No details for this day.</p>'}</div>
      </div>`;
  }).join('');

  const budgetRows = Object.entries(cost)
    .filter(([, v]) => v != null)
    .map(([k, v]) => `<tr><td>${esc(k.replace(/_/g, ' '))}</td><td>$${esc(String(v))}</td></tr>`)
    .join('');

  const tipsHtml = tips.length
    ? `<div class="section"><h2>Travel Tips</h2><ol>${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></div>`
    : '';

  const budgetHtml = budgetRows
    ? `<div class="section"><h2>Estimated Budget</h2><table class="budget-table">${budgetRows}</table></div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${esc(trip.name)} — Itinerary</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #111; background: #fff; font-size: 12px; line-height: 1.5; padding: 32px 40px; max-width: 860px; margin: 0 auto; }
  @page { margin: 24mm 18mm; }

  /* Cover */
  .cover { border-bottom: 2px solid #111; padding-bottom: 20px; margin-bottom: 28px; }
  .cover h1 { font-size: 26px; font-weight: 700; letter-spacing: -0.5px; }
  .cover .meta { margin-top: 6px; display: flex; gap: 20px; color: #555; font-size: 11px; }
  .cover .destination { font-size: 14px; color: #333; margin-top: 4px; }
  .cover .version { font-size: 11px; color: #888; margin-top: 4px; }

  /* Section */
  .section { margin-bottom: 32px; }
  .section h2 { font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #111; border-bottom: 1px solid #e5e5e5; padding-bottom: 6px; margin-bottom: 14px; }

  /* Day */
  .day-block { margin-bottom: 28px; page-break-inside: avoid; }
  .day-header { display: flex; align-items: baseline; gap: 10px; margin-bottom: 10px; }
  .day-num { font-size: 13px; font-weight: 700; min-width: 48px; }
  .day-date { font-size: 11px; color: #555; }
  .day-theme { font-size: 11px; color: #888; font-style: italic; }
  .day-info { display: flex; gap: 6px; flex-wrap: wrap; }
  .day-budget { margin-left: auto; font-size: 11px; font-weight: 600; background: #f3f4f6; padding: 2px 8px; border-radius: 99px; }

  /* Rows */
  .rows { padding-left: 8px; border-left: 2px solid #e5e5e5; }
  .row { display: flex; align-items: flex-start; gap: 10px; padding: 6px 0; }
  .dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; margin-top: 4px; }
  .row-body { flex: 1; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
  .time { font-size: 10px; color: #888; min-width: 36px; }
  .row-label { font-weight: 600; font-size: 12px; }
  .row-sub { color: #666; font-size: 11px; width: 100%; }
  .row-loc { color: #888; font-size: 10px; width: 100%; }
  .badge { font-size: 10px; font-weight: 600; background: #f3f4f6; padding: 1px 6px; border-radius: 99px; }
  .empty { color: #aaa; font-size: 11px; font-style: italic; padding: 4px 0; }

  /* Budget table */
  .budget-table { width: 100%; border-collapse: collapse; font-size: 11px; }
  .budget-table td { padding: 5px 8px; border-bottom: 1px solid #f0f0f0; text-transform: capitalize; }
  .budget-table td:last-child { text-align: right; font-weight: 600; }

  /* Tips */
  ol { padding-left: 18px; }
  ol li { margin-bottom: 6px; font-size: 11px; color: #444; line-height: 1.6; }

  /* Page break helpers */
  .day-block { page-break-inside: avoid; }
  .section { page-break-inside: avoid; }
</style>
</head>
<body>

<div class="cover">
  <h1>${esc(trip.name)}</h1>
  ${trip.destination ? `<div class="destination">${esc(trip.destination)}</div>` : ''}
  <div class="meta">
    ${trip.start_date ? `<span>✈ ${fmtDate(trip.start_date)}${trip.end_date ? ` → ${fmtDate(trip.end_date)}` : ''}</span>` : ''}
    <span>${days.length} day${days.length !== 1 ? 's' : ''}</span>
  </div>
  <div class="version">Version ${itinerary.version} · Generated ${fmtDate(itinerary.created_at)}</div>
</div>

<div class="section">
  <h2>Day-by-Day Plan</h2>
  ${dayBlocks}
</div>

${budgetHtml}
${tipsHtml}

</body>
</html>`;

  const w = window.open('', '_blank', 'width=900,height=700,scrollbars=yes');
  if (!w) { alert('Allow pop-ups to export the PDF.'); return; }
  w.document.write(html);
  w.document.close();
  w.focus();
  // slight delay so styles render before the print dialog opens
  setTimeout(() => { w.print(); }, 400);
}
