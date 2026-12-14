export const REGION_JOURNAL_IDS = Object.freeze([
  'region-pine-ridge', 'region-honey-creek', 'region-cedar-loop',
  'region-lookout', 'region-mama-grove', 'region-parking-lot',
  'region-visitor-center', 'region-salmon-bend', 'region-meadow'
]);

export const JOURNAL_CATEGORIES = Object.freeze([
  { id: 'regions', label: 'Regions' },
  { id: 'field', label: 'Field notes' },
  { id: 'wildlife', label: 'Wildlife' },
  { id: 'people', label: 'People' },
  { id: 'family', label: 'Family' }
]);

export const JOURNAL_ENTRIES = Object.freeze([
  { id:'region-pine-ridge',category:'regions',title:'Pine Ridge Trailhead',region:'Pine Ridge',hint:'Visit the old ridge trail.',body:'The ridge path is older than the park boundary. The 1938 map drew a neat line around it, but the trail was already here. Mama says bears used this high ground first.' },
  { id:'region-honey-creek',category:'regions',title:'Honey Creek Campground',region:'Honey Creek',hint:'Walk the creekside campground.',body:'Mama remembers when salmon filled this creek. The campground came later, bringing tents, coolers, and people who thought the bank was empty. It never was.' },
  { id:'region-cedar-loop',category:'regions',title:'Cedar Loop Campground',region:'Cedar Loop',hint:'Explore the cedar campsites.',body:'Old camps circle the cedars. Mama remembers every tent that has come and gone, and every path that campers have tried to call their own.' },
  { id:'region-lookout',category:'regions',title:'Lookout Picnic Area',region:'Lookout',hint:'Find the lookout above the picnic area.',body:'Researchers mapped the slopes, picnic tables, and marked trails. Somehow, their maps missed the part that mattered to Mama: this is bear country.' },
  { id:'region-grove',category:'regions',title:'Mama’s Grove',region:'Mama’s Grove',hint:'Return to Mama’s den.',body:'The grove predates every park sign. The den sits beneath old roots, out of the wind. Mama calls this home. The park calls it a destination.' },
  { id:'region-parking',category:'regions',title:'Arrival Parking Lot',region:'Arrival Parking Lot',hint:'Explore the parking lanes carefully.',body:'The loud metal things arrive here and carry people deeper into the park. Mama warns the cubs to watch their paws and stay clear of the moving wheels.' },
  { id:'region-visitor-center',category:'regions',title:'Visitor Center',region:'Visitor Center',hint:'Visit the field station.',body:'The signs call this place a visitor attraction. The old trails on the maps are thinner than the roads and newer than the memories that made them.' },
  { id:'region-salmon-bend',category:'regions',title:'Salmon Bend',region:'Salmon Bend',hint:'Follow the water to the bend.',body:'Salmon still move through the bend. Mama remembers stronger runs, when the water seemed full of silver backs. She watches the river whenever the cubs let her.' },
  { id:'region-meadow',category:'regions',title:'Sunflower Meadow',region:'Sunflower Meadow',hint:'Find the flowers in the southern meadow.',body:'The meadow opens into warm light. Grandmama loved these flowers, Mama says. It is one of the few places where she remembers being a cub herself.' },

  { id:'note-mapboard',category:'field',title:'The 1938 Boundary Map',region:'Pine Ridge',hint:'Inspect the old mapboard.',body:'The park boundary is dated 1938. A smaller note says the campground was added later. The old bear trail is faintly visible beneath the newer ink.' },
  { id:'note-missing-flyer',category:'field',title:'Missing-Camper Notice',region:'Honey Creek',hint:'Look near the creekside notice board.',body:'A weather-softened notice lists missing campers. Someone has drawn a line through the old trail on the map beneath it. The creek bank has not moved.' },
  { id:'note-rusted-trap',category:'field',title:'Rusted Trap',region:'Cedar Loop',hint:'Search the cedar trail edge.',body:'The trap is old and rusted shut. Mama remembers the sharp click it made. She does not let the cubs touch it.' },
  { id:'note-ridge-journal',category:'field',title:'A Ridge Field Journal',region:'Lookout',hint:'Inspect the weathered journal.',body:'A researcher wrote that bears used the ridge long before the park opened. The next page is missing. The remaining notes are careful about measurements and strangely quiet about ownership.' },
  { id:'note-forgotten-toy',category:'field',title:'Forgotten Toy',region:'Honey Creek',hint:'Look around the campsite edge.',body:'A small toy has been left in the grass. Mama says she never had toys when she was little. She sniffs it once, then turns back toward the den.' },
  { id:'note-camp-register',category:'field',title:'Campground Register',region:'Cedar Loop',hint:'Find the campsite register.',body:'The register records arrivals, site numbers, and complaints about footprints. Several entries mention the same large tracks near the cedar loop.' },
  { id:'note-ranger-badge',category:'field',title:'Ranger’s Lost Badge',region:'Lookout',hint:'Search beside the lookout rail.',body:'A scratched badge lies in the dust. Its owner marked several bear sightings on the back. The sightings are dated before the newest picnic area was built.' },
  { id:'note-lot-manifest',category:'field',title:'Parking Lot Manifest',region:'Arrival Parking Lot',hint:'Inspect the parking office notice.',body:'A vehicle count and a list of arrival times are pinned to the board. The page is covered in coffee rings. Mama is not impressed by the number of cars.' },
  { id:'note-visitor-map',category:'field',title:'Visitor Center Map',region:'Visitor Center',hint:'Look inside the visitor center.',body:'The printed map marks trails, restrooms, and picnic tables. A pencilled line follows an older route through the trees. Someone has tried to erase it.' },
  { id:'note-river-log',category:'field',title:'River Observation Log',region:'Salmon Bend',hint:'Find the river notes.',body:'The log records salmon sightings through the seasons. Older pages describe heavier runs. Mama knows the river by smell, sound, and the movement beneath its surface.' },
  { id:'note-flower-press',category:'field',title:'Pressed Meadow Flowers',region:'Sunflower Meadow',hint:'Search the meadow edge.',body:'A folded page holds pressed flowers. One note says the meadow was once a family gathering place. The paper smells faintly of dry grass.' },
  { id:'note-creek-photo',category:'field',title:'Creekside Photograph',region:'Honey Creek',hint:'Look around the older creek camps.',body:'The photograph shows the creek before the campground expanded. The bank is open and the water is bright. The same bend is still there, just harder to reach.' },
  { id:'note-cedar-receipt',category:'field',title:'Cedar Camp Receipt',region:'Cedar Loop',hint:'Search near the old tent pads.',body:'A faded receipt lists lumber and supplies for the campground extension. Its date is decades newer than the oldest trail marks nearby.' },
  { id:'note-grove-sign',category:'field',title:'A Sign at the Grove',region:'Mama’s Grove',hint:'Look near the edge of Mama’s grove.',body:'The sign says visitors should stay on marked trails. Mama says the grove had paths long before anyone hammered the sign into the ground.' },

  { id:'wildlife-bears',category:'wildlife',title:'Brown Bears of the Grove',region:'Mama’s Grove',hint:'Spend time in Mama’s territory.',body:'Brown bears have used the grove and ridge for generations. Mama knows the old routes, resting places, and safe approaches better than any park map.' },
  { id:'wildlife-salmon',category:'wildlife',title:'Salmon Run',region:'Salmon Bend',hint:'Visit Salmon Bend.',body:'Salmon gather in the bend below the meadow. Mama remembers when the runs were much thicker. The river still draws her attention whenever it is quiet.' },
  { id:'wildlife-meadow',category:'wildlife',title:'Meadow Flowers',region:'Sunflower Meadow',hint:'Visit Sunflower Meadow.',body:'The meadow grows flowers in open patches between the grasses. Grandmama loved this place, and Mama still slows down when the cubs pass through.' },

  { id:'people-campers',category:'people',title:'Campers on the Trail',region:'Honey Creek',hint:'Approach a campground visitor.',body:'Most visitors arrive expecting a quiet campsite and marked paths. Few understand that the campground was built across an older bear territory.' },
  { id:'people-rangers',category:'people',title:'Park Staff',region:'Across the park',hint:'Observe a park ranger or guard.',body:'Rangers and other park staff patrol the marked areas. Their uniforms make them easy to recognize, but their maps do not show every route the bears use.' },
  { id:'people-rare',category:'people',title:'Unusual Visitors',region:'Across the park',hint:'Encounter a rare visitor.',body:'Occasionally a specialist, expedition leader, or filmmaker arrives with unusual equipment and a very particular plan. The plan rarely survives the first bear encounter.' },

  { id:'family-bramble',category:'family',title:'Bramble',region:'Mama’s Grove',hint:'Start a hunt as Bramble.',body:'Bramble is the cub the player guides. Balanced and still learning, Bramble is sent out with Clover and Biscuit to practice hunting and bring the family home.' },
  { id:'family-mama',category:'family',title:'Mama',region:'Mama’s Grove',hint:'Visit Mama at the den.',body:'Mama is hungry, protective, and furious that people built a campground on her territory. She sends the cubs out to practice hunting, then expects them back at the den.' },
  { id:'family-clover',category:'family',title:'Clover',region:'Mama’s Grove',hint:'Nuzzle Clover or watch her protect Bramble.',body:'Clover watches for danger near Bramble. She flanks visitors, pins targets, and gives up a nearby meal when a guard threatens her sibling.' },
  { id:'family-biscuit',category:'family',title:'Biscuit',region:'Mama’s Grove',hint:'Nuzzle Biscuit or watch him hunt.',body:'Biscuit is opportunistic. He chases weak or frightened visitors, watches for unclaimed food, and sometimes takes a meal before anyone else can.' }
]);

const VALID_IDS = new Set(JOURNAL_ENTRIES.map(entry => entry.id));
const KEY = 'bcr-journal-v1';
const BACKUP_KEY = 'bcr-journal-backup-v1';
const decode = raw => { try { return JSON.parse(raw); } catch { return null; } };
const valid = value => value && value.version === 1 && Array.isArray(value.entries);

export function createJournalStore(storageOverride) {
  const storage = () => { try { return storageOverride || globalThis.localStorage || null; } catch { return null; } };
  const get = key => { try { return storage()?.getItem(key) ?? null; } catch { return null; } };
  const set = (key, value) => { try { const target = storage(); if (!target) return false; target.setItem(key, String(value)); return true; } catch { return false; } };

  function readSnapshot() {
    for (const key of [KEY, BACKUP_KEY]) {
      const value = decode(get(key));
      if (!valid(value)) continue;
      const seen = new Set();
      const entries = [];
      for (const record of value.entries) {
        if (!record || !VALID_IDS.has(record.id) || seen.has(record.id)) continue;
        seen.add(record.id);
        entries.push({
          id: record.id,
          wave: Number.isInteger(record.wave) && record.wave > 0 ? Math.min(9999, record.wave) : 1,
          read: record.read === true
        });
      }
      return { version: 1, entries };
    }
    return { version: 1, entries: [] };
  }

  function writeSnapshot(snapshot) {
    const current = get(KEY);
    if (valid(decode(current)) && !set(BACKUP_KEY, current)) return false;
    return set(KEY, JSON.stringify(snapshot));
  }

  function discover(id, wave = 1) {
    if (!VALID_IDS.has(id)) return false;
    const snapshot = readSnapshot();
    if (snapshot.entries.some(entry => entry.id === id)) return false;
    snapshot.entries.push({ id, wave: Number.isInteger(wave) && wave > 0 ? Math.min(9999, wave) : 1, read: false });
    return writeSnapshot(snapshot);
  }

  function markRead(id) {
    const snapshot = readSnapshot();
    const entry = snapshot.entries.find(item => item.id === id);
    if (!entry || entry.read) return false;
    entry.read = true;
    return writeSnapshot(snapshot);
  }

  function isDiscovered(id) { return readSnapshot().entries.some(entry => entry.id === id); }
  function list() {
    const snapshot = readSnapshot();
    const records = new Map(snapshot.entries.map(entry => [entry.id, entry]));
    return JOURNAL_ENTRIES.map(entry => {
      const record = records.get(entry.id);
      return { ...entry, discovered: !!record, isNew: !!record && !record.read, firstWave: record?.wave ?? null };
    });
  }
  function summary() {
    const entries = readSnapshot().entries;
    return { found: entries.length, total: JOURNAL_ENTRIES.length, unread: entries.filter(entry => !entry.read).length };
  }

  return Object.freeze({ discover, markRead, isDiscovered, list, summary, readSnapshot });
}
