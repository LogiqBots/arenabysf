import { HttpError } from '../../lib/helpers.js';

export const page = (q, per) => {
  const p = Math.max(1, parseInt(q.page, 10) || 1);
  return { page: p, per, skip: (p - 1) * per };
};
export const pages = (total, per) => Math.max(1, Math.ceil(total / per));

/** Send a CSV download (with BOM for Excel; formula-injection safe). */
export function sendCsv(res, filename, header, rows) {
  const cell = v => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;               // stop spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = '\uFEFF' + [header, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
  res.set('Content-Type', 'text/csv; charset=UTF-8');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(body);
}

export function superOnly(req, what = 'do this') {
  if (req.user.role !== 'super_admin') throw new HttpError(403, `Only a super admin can ${what}.`);
}

/** Simple CSV parser (RFC 4180: quotes, commas, newlines in quotes). */
export function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
