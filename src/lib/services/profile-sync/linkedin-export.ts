// Parses LinkedIn's official "Get a copy of your data" export CSVs. This
// is the reliable alternative to profile scraping — LinkedIn requires a
// logged-in session to serve full profile data to any visitor (see
// linkedin.ts), so scraping can't reliably get this data, but the export
// (which LinkedIn generates for the account owner) always has it in full.

export interface ParsedLinkedInExperience {
  position: string;
  company: string;
  location: string;
  description: string;
  startDate: string; // free-text, e.g. "Jan 2020"
  endDate: string;
}

export interface ParsedLinkedInEducation {
  institution: string;
  degree: string;
  field: string;
  startDate: string;
  endDate: string;
  notes: string;
}

// Minimal RFC4180-ish CSV parser: handles quoted fields, embedded commas,
// escaped quotes ("" inside a quoted field), and multi-line quoted fields
// (LinkedIn's Description column frequently spans multiple lines).
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  // Strip a UTF-8 BOM if present — LinkedIn's exports include one.
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else {
      if (c === '"') {
        inQuotes = true;
      } else if (c === ",") {
        row.push(field);
        field = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field);
        field = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else {
        field += c;
      }
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

// LinkedIn's export column names are fairly stable but this maps
// case-insensitively with a few historical aliases as a safety margin,
// rather than requiring an exact header match.
function buildColumnMap(header: string[]): Map<string, number> {
  const map = new Map<string, number>();
  header.forEach((col, i) => map.set(col.trim().toLowerCase(), i));
  return map;
}

function getCol(row: string[], colMap: Map<string, number>, ...names: string[]): string {
  for (const name of names) {
    const idx = colMap.get(name.toLowerCase());
    if (idx !== undefined && row[idx] !== undefined) return row[idx].trim();
  }
  return "";
}

export function parsePositionsCsv(text: string): ParsedLinkedInExperience[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const colMap = buildColumnMap(rows[0]);

  return rows.slice(1).map((row) => ({
    company: getCol(row, colMap, "Company Name", "Company"),
    position: getCol(row, colMap, "Title", "Position"),
    location: getCol(row, colMap, "Location"),
    description: getCol(row, colMap, "Description"),
    startDate: getCol(row, colMap, "Started On", "Start Date"),
    endDate: getCol(row, colMap, "Finished On", "End Date"),
  })).filter((e) => e.company || e.position);
}

export function parseEducationCsv(text: string): ParsedLinkedInEducation[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const colMap = buildColumnMap(rows[0]);

  return rows.slice(1).map((row) => ({
    institution: getCol(row, colMap, "School Name", "School"),
    degree: getCol(row, colMap, "Degree Name", "Degree"),
    field: getCol(row, colMap, "Field Of Study", "Field"),
    startDate: getCol(row, colMap, "Start Date", "Started On"),
    endDate: getCol(row, colMap, "End Date", "Finished On"),
    notes: getCol(row, colMap, "Notes", "Activities"),
  })).filter((e) => e.institution);
}

export function parseSkillsCsv(text: string): string[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const colMap = buildColumnMap(rows[0]);
  return rows
    .slice(1)
    .map((row) => getCol(row, colMap, "Name", "Skill"))
    .filter(Boolean);
}
