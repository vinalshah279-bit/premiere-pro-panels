# Media Organizer — Premiere Pro Panel

Sorts loose items in your project panel into bins by type: Video, Audio, Images, Graphics,
each nested one level deeper by extension (e.g. `Audio > WAV`, `Video > MP4`). Sequences
get their own bin. Re-running is safe — it only picks up items still sitting at the project
root, so anything already sorted into a bin is left alone.

## Install

**Enable debug mode first** (required to load unsigned extensions):

- **Windows**: open Registry Editor, go to `HKEY_CURRENT_USER\Software\Adobe\CSXS.11`
  (or `.9`/`.10` depending on your Premiere version), create a String value named
  `PlayerDebugMode` set to `1`.
- **Mac**: open Terminal and run:
  `defaults write com.adobe.CSXS.11 PlayerDebugMode 1`
  (swap `.11` for whatever CSXS version matches your Premiere install — same as your other panels).

**Copy the extension folder:**

- Windows: `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\MediaOrganizerPanel`
- Mac: `~/Library/Application Support/Adobe/CEP/extensions/MediaOrganizerPanel`

Copy the entire `MediaOrganizerPanel` folder (the one containing `CSXS/manifest.xml`) into
that extensions directory.

**Launch:** restart Premiere Pro, then go to `Window > Extensions > Media Organizer`.

## Use

1. Click **Organize Project**. Everything loose at the project root gets sorted into
   type-based bins.
2. Click **Edit** under "Category config" to see or change the extension mapping —
   add new extensions, rename categories, or set `"nested": false` on a category to
   skip the sub-bin split. Click **Save**.
3. Re-run any time — new imports get picked up, already-sorted items are untouched.

## Generated items (Color Matte, Black Video, Bars and Tone, etc.)

Premiere's scripting API doesn't expose a "what kind of generated item is this"
property, so sorting these works by name-matching against the item's default name:

- **Reliable**: Color Matte, Black Video, Bars and Tone, Universal Counting Leader,
  Transparent Video, Adjustment Layer all get caught and nested under `Generated`,
  *as long as the item still has its default name* (true unless you renamed it when
  creating it).
- **Offline File**: best-effort detection only. Premiere doesn't consistently expose
  an "offline" flag through scripting across versions, so some offline items may
  land in `Unknown` instead of `Offline`.
- **Project Shortcut**: not auto-detected. A shortcut keeps the name of the item it
  points to, so there's no name signal to catch it — it'll land in `Unknown`.

You can edit the `matchNames` list under `Generated` in the config if you rename
these items to something else as a habit (e.g. always naming color mattes
"CM - [purpose]") — just add your own prefix to the list.

## Unbin

Click **Unbin** to undo the sort — every item inside the category bins (Video, Audio,
Images, Graphics, Generated, Offline, Sequences, Unknown) gets moved back to the
project root, recursively including sub-bins like `Video > MP4`.

**Known limitation**: Premiere's scripting API has no documented way to delete a
project item or bin, so Unbin empties the category bins but can't remove the empty
bins themselves. After running it, select the leftover empty bins in the project
panel and press Delete — a normal Premiere action, just not something a script can
do here.

## Notes

- Only scans the project root, not inside existing bins — so it won't try to re-sort
  things you've already organized or moved manually.
- Unmatched file types land in an `Unknown` bin rather than being skipped silently,
  so nothing goes missing.
- Config lives at `config/categories.json` inside the extension folder — editing it
  through the panel is equivalent to editing that file directly.

## Possible next additions

- Auto-run on import (watch for new project items instead of manual trigger)
- Sub-sort video by resolution or camera via filename pattern matching
- Flag unused clips (0 sequence instances) while it's already walking the project tree
