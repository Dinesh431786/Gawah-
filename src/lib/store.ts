import { del, get, set } from "idb-keyval";
import { GENESIS, seal, type Entry, type EntryFields } from "./chain";

export interface Worker {
  id: string;
  name: string;
  hiName: string;
  site: string;
  /** The thekedar's name as the worker said it; empty when not known. */
  contractor: string;
}

/** What the phone's owner has told Gawah about themselves. */
export interface Profile {
  name: string;
  site: string;
  contractor: string;
}

export const SITE = "Green Mall site, Sector 62";
const DEMO_CONTRACTOR = "Ramesh Thekedar";
const DEMO_CREW: [string, string][] = [["Raju", "राजू"], ["Sunita", "सुनीता"], ["Imran", "इमरान"], ["Dev", "देव"], ["Kavita", "कविता"]];

/** The phone's owner first, then the demo crew; every id carries the phone's id, so phones never mix records on the server. */
export function crewOf(device: string, me: Profile): Worker[] {
  return [
    { id: `${device}-me`, name: me.name, hiName: me.name, site: me.site, contractor: me.contractor },
    ...DEMO_CREW.map(([name, hiName]) => ({ id: `${device}-${name.toLowerCase()}`, name, hiName, site: SITE, contractor: DEMO_CONTRACTOR })),
  ];
}

const ENTRIES = "gawah.entries";
const CURRENT = "gawah.worker";
const DEVICE = "gawah.device";
const PROFILE = "gawah.profile";

/** A random id made once per phone. */
export async function loadDevice(): Promise<string> {
  const known = (await get(DEVICE)) as string | undefined;
  if (known) return known;
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  await set(DEVICE, id);
  return id;
}

export const loadProfile = async (): Promise<Profile> => ({ name: "", site: "", contractor: "", ...((await get(PROFILE)) as Partial<Profile> | undefined) });
export const saveProfile = (profile: Profile) => set(PROFILE, profile);
export const loadEntries = async () => ((await get(ENTRIES)) as Entry[] | undefined) ?? [];
export const loadWorker = async () => (await get(CURRENT)) as string | undefined;
export const saveWorker = (id: string) => set(CURRENT, id);
export const saveEntries = (entries: Entry[]) => set(ENTRIES, entries);
export const resetAll = () => Promise.all([del(ENTRIES), del(CURRENT), del(PROFILE), del("gawah.receipts")]);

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
