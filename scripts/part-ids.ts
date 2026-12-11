// npm run part-ids: adds every new catalog part id (and RETIRED_IDS key) to data/part-ids.json, in order. It never
// removes an id: an id that left the catalog needs a RETIRED_IDS stand-in instead (scripts/part-ids-guard.mjs, run by
// check-data). Reads src/data and the list only; no network.
import { readFileSync, writeFileSync } from 'node:fs';
import { PLATFORMS, RETIRED_IDS } from '../src/data/index';
import { withNewIds } from './part-ids-guard.mjs';

const FILE = 'data/part-ids.json';
const before: unknown = JSON.parse(readFileSync(FILE, 'utf8'));
const after = withNewIds(before, PLATFORMS.flatMap((p) => p.parts.map((part) => part.id)), RETIRED_IDS);
const added = after.filter((id) => !(before as string[]).includes(id));
writeFileSync(FILE, `${JSON.stringify(after, null, 2)}\n`);
console.log(added.length ? `Added ${added.length} part id(s) to ${FILE}: ${added.join(', ')}.` : `${FILE}: no new part ids (${after.length} listed).`);
