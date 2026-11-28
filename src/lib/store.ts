import { del, get, set } from "idb-keyval";
import { GENESIS, seal, type Entry, type EntryFields } from "./chain";

export interface Worker {
  id: string;
  name: string;
  hiName: string;
  site: string;
}

export const SITE = "Green Mall site, Sector 62";
export const CONTRACTOR = "Ramesh Thekedar";
const NAMES: [string, string][] = [["Raju", "राजू"], ["Sunita", "सुनीता"], ["Imran", "इमरान"], ["Dev", "देव"], ["Kavita", "कविता"]];
export const WORKERS: Worker[] = NAMES.map(([name, hiName]) => ({ id: name.toLowerCase(), name, hiName, site: SITE }));

const ENTRIES = "gawah.entries";
const CURRENT = "gawah.worker";

export const loadEntries = async () => ((await get(ENTRIES)) as Entry[] | undefined) ?? [];
export const loadWorker = async () => ((await get(CURRENT)) as string | undefined) ?? "raju";
export const saveWorker = (id: string) => set(CURRENT, id);
export const saveEntries = (entries: Entry[]) => set(ENTRIES, entries);
export const resetAll = () => Promise.all([del(ENTRIES), del(CURRENT), del("gawah.receipts")]);

export async function append(entries: Entry[], fields: EntryFields): Promise<Entry[]> {
  const next = [...entries, await seal(fields, entries.at(-1)?.hash ?? GENESIS)];
  await saveEntries(next);
  return next;
}

export async function appendMany(fieldsList: EntryFields[]): Promise<Entry[]> {
  const out: Entry[] = [];
  for (const f of fieldsList) out.push(await seal(f, out.at(-1)?.hash ?? GENESIS));
  await saveEntries(out);
  return out;
}
