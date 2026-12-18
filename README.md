# Stagecharts

Write chord charts in Obsidian and read them on stage. Keep one Markdown note per song, link the songs in set order, and choose a different key for each show. The chords in your notes stay in their original key.

A chart can fit on one screen with repeat signs, numbered endings and a single line for **Verse 2 → Pre-Chorus → Chorus**. If you prefer to read straight through, switch to **Expand**. Stagecharts writes out each pass on screen, taking the right ending each time.

![Neon Ferry in Text mode. The source on the left becomes a color-coded chart with first and second endings, a chain of sections and a break on the right.](docs/images/neon-ferry-text.png)

*Neon Ferry* by *The Last Platforms* is a fictional example. The 30 written bars expand to 72 bars in playing order. [Try the example song](docs/examples/Neon-Ferry.md) or [try the sample setlist](#try-the-demo).

[First chart](#write-your-first-chart) · [Editor](#edit-a-chart) · [Syntax](#chart-syntax) · [Stage controls](#read-on-stage) · [Settings](#key-and-appearance) · [Setlists](#setlists) · [Installation](#installation) · [По-русски](obsidian/README.md)

## Write your first chart

Paste this entire example into a new note in Source mode. Switch to Reading view and select **Open on stage** below the chart.

````markdown
---
title: Neon Ferry
artist: The Last Platforms
key: Em
---

```stagecharts
[Verse]
|: Em | G/D | 1: Cmaj7 | B7 :|
2: Am7 | D

[Chorus]
G | D/F# | Em | C D
G | D/F# | Am7 | B7

[Verse 2] -> [Chorus]

[Outro]
Em | % | Cmaj7 B7 | Em !Cut!
```
````

The verse ends on **Cmaj7, B7** the first time and **Am7, D** the second. The line with the arrow brings back both sections without duplicating their chords. Change the first verse and the second one follows.

You can also start with an empty note and run **Create or edit chord chart**. The editor adds the `stagecharts` block for you. Keep lyrics, rehearsal notes and recordings elsewhere in the same note.

### Commands

Open the command palette and search for **Stagecharts**. You can assign hotkeys in Obsidian.

| Command | What it opens |
| --- | --- |
| Open song or setlist | The current song or the linked songs in the current setlist. The music note in the ribbon does the same thing. |
| Open folder in playing order | The folder's default setlist, or the charts in filename order. |
| Create setlist from folder | A new, editable list of songs in the current folder. |
| Create or edit chord chart | The chart under the cursor, an existing chart in the note, or a new chart. |

You can also open a song or setlist from the file menu and start or create a setlist from the folder menu. In Reading view, native chart blocks have **Open on stage** and **Edit** buttons. A recognized setlist with song links has **Open setlist**.

## Edit a chart

Choose **Edit** under a chart or the pencil in stage view. **Bars** and **Text** edit the same draft. **Form** changes the order and structure of the song. Use undo and redo as you work. **Save** writes the draft to the note.

| Full screen | Bars | Key and appearance |
| --- | --- | --- |
| ![The complete song on a phone, including two endings, a one-line return and a half-time bridge](docs/images/neon-ferry-stage.png) | ![Bar 7 selected in the first ending with the chord keypad open](docs/images/neon-ferry-bars.png) | ![The settings panel with the stage key raised from Em to F-sharp minor, a live preview and dark theme selected](docs/images/key-and-appearance.png) |

### Bars

- **Chords** — Tap a bar and type its contents or use the keypad for roots, accidentals, chord qualities, slash basses, `%` and `N.C.`. Enter `C D` for two chords in one bar. Finish incomplete chords such as `D/` before moving on.
- **Insert** — Tap **+→** to insert a bar after the selection. With nothing selected, **Add bar at end** starts a new row. The dashed outline marks the insertion point. An empty insertion leaves the chart unchanged.
- **Bar** — Move the contents left or right, duplicate or delete a bar, add an accent, or mark the start of the **1st ending** or **2nd ending**. An attached cue moves with the chords. Barlines, repeat signs, ending brackets and separate cue lines stay in place.
- **Repeat** — Select the first bar, choose **Repeat**, tap the last bar in the same section and set the total number of passes. Choose **Set repeat**. Select the same range to update or remove a simple repeat. Use **Text** for complex endings or to remove a repeat with endings.
- **Sections and cues** — Use **+ Section** to name a section and set its pass count. Choose **No chords** for a return. For a chain, choose a name, **→ Next section**, another name, then **No chords**. **+ Cue** adds a separate instruction.

### Text

Type or paste the notation inside the block. The symbol bar inserts barlines, repeat counts, repeat signs, ending numbers, cues, section brackets and arrows. On a wide screen the preview sits beside the source. On a phone, switch to **Bars** to check the layout.

**Original key** sets the first chart's `key` property. It tells Stagecharts how to spell transposed chords. Changing this property does not rewrite the chords. Use [Key and appearance](#key-and-appearance) to change the key for a performance.

### Form

Tap a section title with a pencil or open **Form** and select a row. You can add the first heading to an untitled chart, rename sections, edit cues, change pass counts, copy sections and delete them.

- Move rows with **↑** and **↓**. The music, cues, repeats and endings travel together.
- Use the chain icon to join adjacent sections that have no bars of their own. Tap the link between names to split the row. A joined row moves as a unit.
- Copy a written section to make an independent variation. A copy of a return still points to the original music. Renaming a section updates its references.
- Review warnings when a move changes the target of a return or the bar represented by `%`. To keep a particular chord there, replace `%` with the chord before moving the section.

Choose **Apply** for a change, **Done** to finish arranging, then **Save**. **Cancel** in the form list restores the order you started with. To edit or delete a cue directly, tap it in the chart. Editing a cue in an expanded repeat changes its source and every pass that uses it.

## Chart syntax

### Chords, bars and cues

| Write | Meaning |
| --- | --- |
| `[Verse]` | Start a named section. Use brackets for custom names, including single letters such as `[A]`. |
| `[Bridge] Half-time` | Put an instruction under the section heading. |
| `Em \| Cmaj7 \| G \| D/F#` | Four bars. A slash after the chord gives the bass note. |
| `C D` | Two chords in one bar. Spaces separate chord symbols. |
| `%` or `𝄎` | Repeat the last bar played. Put the sign in a bar of its own. |
| `N.C.` | No chord. |
| `G >` | Mark an accent. |
| `B7 !Break!` | Attach a highlighted cue to a bar. |
| `!Cut on beat four!` | Put a highlighted cue on its own line. Plain text works for quieter reminders. |
| `Verse %t` | Force a line to display as text even if it looks like a heading or chord. |

Use uppercase roots **A–G** with `b`, `#`, `♭` or `♯`. Examples include `Bbmaj7`, `F#m7b5`, `Emadd9`, `G7(b9)`, `C6/9`, `Dsus4`, `Bdim`, `Eaug` and `G/B`. Both `B` and `H` mean B natural. Write `Bb` for B flat.

Time signatures such as `6/8`, beat slashes, `D.C.`, `D.S.`, `Segno`, `Coda` and `Fine` can appear in the chart. They are visual instructions. To put a jump into the expanded playing order, use a section return.

### Repeats and alternate endings

A count is the **total number of passes**. Its position determines what repeats.

```text
[Intro] x2
Emadd9 | Cmaj7 | G | D/F#

[Turnaround]
Am | D x3
G |: C | D :| Em
```

The intro runs twice. The two-bar row **Am, D** runs three times. In the last row, only **C, D** repeats. A pair of repeat signs defaults to two passes, can span several lines within a section, and accepts a count after the closing sign.

For alternate endings, also called *voltas*, put the first ending before the closing repeat sign and the next ending after it.

```text
[Verse]
|: Em | G/D | 1: Cmaj7 | B7 :|
2: Am7 | D
```

| Pass | Bar 1 | Bar 2 | Bar 3 | Bar 4 |
| --- | --- | --- | --- | --- |
| First | Em | G/D | Cmaj7 | B7 |
| Second | Em | G/D | Am7 | D |

Several passes can share an ending. In `|: C | 1,2: G :| x3 3: F`, play **C, G** twice, then **C, F**. Start the music that follows the last ending on a fresh line. Give each pass one ending and include a first ending.

### Section returns and chains

Write out a section once. A later heading with no bars of its own refers back to the music. A numbered return such as `[Verse 2]` uses `[Verse]` if there is no earlier definition of `[Verse 2]`.

```text
[Verse]
Em | G | Am | D

[Pre-Chorus]
C | D | Em | B7

[Chorus] x2
G | D/F# | Em | C D

[Verse 2] -> [Pre-Chorus] -> [Chorus] x1

[Tag] x1 as Chorus, 1-2, softer

[Outro]
Em | % | Em !Cut!
```

The three returns share one row in the compact chart. Either `->` or `→` joins the headings. Start a new section before adding fresh chords, or the last heading will take those chords as its own.

| Return | What to play |
| --- | --- |
| `[Chorus]` | Inherit the original pass count, twice in this example. |
| `[Chorus] x1` | Play it once. An explicit count overrides the inherited count. |
| `[Verse] 2-4` | Play bars 2 through 4, counting from 1 in performed order. |
| `[Verse] -2` | Skip the first two bars. `[Verse] 3-` has the same effect. |
| `[Tag] x1 as Chorus, 1-2, softer` | Use the first two bars of the chorus once, label them Tag and show the cue *softer*. |

Use an earlier section name after `as`. Separate a range or cue from that name with a comma. The Russian spelling `как` also works in either interface language.

## Read on stage

Select **Open on stage** or open a setlist. The footer shows your position and the next song. Tap the **Full screen** icon in the bottom-right corner. The editing controls disappear and the song, artist and position stay visible. Tap the same icon or press Esc to bring the controls back.

| Action | Control |
| --- | --- |
| Turn the page | In full screen, tap or click the lower half to move down or the upper half to move up. Hold to stop a turn. At the end of the chart, another tap keeps you on the same song. |
| Change songs | Swipe left for the next song or right for the previous one. Use the arrow buttons when visible, or press the left and right arrow keys. |
| Jump to a song | Tap **Setlist** or the counter. Search by song, artist, filename, alias, arrangement or position. Press Enter for the first match. |
| Change arrangement | Exit full screen and tap the arrangement name above the chart. This choice is temporary. Pin a version in the setlist with a heading link. |
| Return to the note | Leave full screen and choose **×**. Obsidian opens the current song, even if you started in another note. |

In **Key and appearance → Repeats**, choose **Repeat signs** for the compact chart or **Expand** to read every bar in order. The choice persists across songs and sessions. In the expanded view below, the two rows of each verse have different endings and the chain becomes three complete sections.

![Expanded stage view of Neon Ferry with two intro passes, both verse endings and the return to Verse 2](docs/images/neon-ferry-expanded.png)

Stagecharts is a chart reader. It does not play audio or advance to the next song automatically. It requests a screen wake lock where available. Check auto-lock on your device before a show.

## Key and appearance

Open the gear in stage view. The chart and sample update as you change the settings. Choose **Done** to return to the music.

**Transpose for this show.** Use **−** and **+** to move up to 12 semitones in either direction. Raising *Neon Ferry* by two semitones turns Em into F♯m and D/F♯ into E/G♯. The editor still shows Em and D/F♯. If the key is unknown, the controls show the relative shift. **Reset** returns to the written key.

Each setlist remembers its own shift for each song and arrangement. Two appearances of the same arrangement in one set share a shift. Opening a song outside a setlist and using folder order share a separate shift. Give arrangements unique headings so the plugin can remember them. After moving or renaming files or headings, check the saved keys.

| Setting | Options |
| --- | --- |
| Text size, Section title size, Chord size | Set cues and section titles independently from 10 to 36 px, and chords from 16 to 44 px. |
| Row spacing, Line transparency | Choose 0–20 px between rows. The horizontal separators range from fully visible at 0% transparency to hidden at 100%. |
| Chord font | System, Avenir Next, Georgia, Menlo or DIN Condensed. The device substitutes a local font if needed. |
| Chord alignment, Bars per row | Center or left-align chords. Choose 2, 3, 4, 6 or 8 bars per row. Dense bars shrink or wrap their chords. For larger symbols, try fewer bars per row. |
| Color sections, Section colors | Turn coloring off for a monochrome chart. Otherwise, assign one of eight colors or **No color** to each recognized section type across songs. You can restore a type's default color. |
| Theme | Auto follows Obsidian. Light and Dark work independently of the app theme. |
| Page turn distance | Move 50–100% of the reading area per tap. The default 80% keeps some of the previous page in view. |

Numbered verses share a color. Stagecharts also recognizes intros, pre-choruses, choruses, bridges, interludes, solos, breaks, outros and lettered sections A–D. Custom headings it does not recognize stay neutral.

**Restore default layout** resets sizes, font, spacing, lines, coloring and bar layout. It keeps your palette, theme, repeat view, page turn distance and transpositions. **Open note** takes you to the source file.

## Setlists

A setlist is a Markdown note with one song link per line. A song can appear more than once, in different arrangements and under different names. The setlist stores the running order. The song notes hold the music.

### File names and default order

| What you want | File name | How Stagecharts finds it |
| --- | --- | --- |
| A specific show or rehearsal | Any name, such as `!Friday.md` or `Harbor-Set.md` | Add the **text** property `stagecharts` with the value `setlist` at the top of the note. `playlist` also works. |
| A default order for a folder | `Setlist.md`, `Playlist.md`, `Сет-лист.md` or `Плейлист.md` | Keep exactly one such note in the folder. The property is optional. Case, spaces, underscores and hyphens are ignored. |
| A list recognized by name | For example, `Friday Setlist.md` or `Tour Tracklist.md` | Names containing Setlist, Playlist or Tracklist and their Russian equivalents work without a property. A dated name or a Tracklist is never the folder default. |

A leading `!` is fine. It does not give a set priority. For a custom name, put the property in **Properties** or between the two `---` lines at the very top of the file. A line in the body or a code block will not set the property. Keep chart blocks in separate song notes.

When you open a folder, the default set starts at its first song. Opening a chart that belongs to the default set takes you to its first matching position. If the folder has no single default, folder mode sorts filenames numerically, so `2` comes before `10`. It skips subfolders and notes without playable charts. If the current song is missing from the default list, swiping follows folder order.

### Write a setlist by hand

This is [Harbor-Set.md](docs/examples/Harbor-Set.md). It opens with the full band and brings back the same song as an acoustic encore.

```markdown
---
stagecharts: setlist
---

1. [[Breakwater#Full band]]
2. [[Neon-Ferry]]
3. [[Breakwater#Acoustic|Acoustic encore]]
```

- The order of the lines determines the playing order. Numbers and bullets are optional. Both wiki links and local Markdown links work.
- Add a folder path if two files share a name, for example `[[Live/Neon-Ferry]]`. A heading after `#` selects an arrangement. An alias after `|` changes the title for this appearance only.
- Start a line with prose to keep a reference out of a marked setlist, for example `Sound check at [[The Pier]]`.
- Missing songs and ambiguous headings keep their positions and show warnings. Fix the links before the show.

### Build and switch sets

Run **Create setlist from folder**, name the show and drag songs by their handles or move them with the arrows. **Add song** searches the vault. Removing an entry leaves its note intact. **Save** creates the note with its setlist property.

In stage view, tap **Setlist** or the counter, then **Edit setlist**. Leave full screen first. For lists with headings, nested notes or several links on a line, use **Open setlist note** and edit the Markdown directly to preserve the layout.

Use the picker above the song search to switch to another set in the same folder or to **All songs in folder**. Stagecharts looks for the same arrangement, then the same song. If neither is present, it starts at the top. An unchanged arrangement keeps your scroll position. Switching sets leaves the files untouched.

### Multiple arrangements in one note

Put a unique Markdown heading directly above each chart. Leave only blank lines between the heading and the opening fence. Put a different key **inside** the second block so a link such as `[[Breakwater#Acoustic]]` can still find the heading.

````markdown
---
title: Breakwater
key: G
---

## Full band

```stagecharts
[Verse]
Em7 | C | G | D
```

## Acoustic

```stagecharts
Key: D %t

[Verse]
Bm7 | G | D | A
```
````

The first chart uses the note's `key`. A later chart can declare its own key as shown above. A link without a heading normally opens the first nonempty, closed chart. If two headings match, make them unique before linking or saving separate transpositions.

## Try the demo

Copy these three files into the same folder in your vault. Keep their filenames so the links resolve.

1. [Neon-Ferry.md](docs/examples/Neon-Ferry.md) includes a repeat with two endings, a chain, a half-time bridge, a break and a final cut.
2. [Breakwater.md](docs/examples/Breakwater.md) contains full-band and acoustic arrangements in different keys.
3. [Harbor-Set.md](docs/examples/Harbor-Set.md) links the two notes in three positions.

Open **Harbor-Set** in Reading view and choose **Open setlist**. Go to song 2, turn on **Expand**, then raise the key two semitones. Return to the note to see the original Em chart. To use the demo order automatically when opening the folder, rename the setlist to `Setlist.md` in a folder with no other default.

## Installation

Stagecharts requires Obsidian 1.6.0 or later on desktop or mobile. It follows Obsidian's language when loaded. Russian selects the Russian interface, and all other languages use English. The plugin is listed as **Stagecharts** in either case. Song names, cues and section headings stay as written.

1. Put `main.js`, `manifest.json` and `styles.css` together in `.obsidian/plugins/stagecharts/` inside the vault. If you have an update ZIP, it already contains the `stagecharts` folder.
2. Restart Obsidian, open **Settings → Community plugins** and enable **Stagecharts**.
3. For an update, disable the plugin and replace only those three files. Keep `data.json` to retain settings and transpositions.

### Existing notes

Stagecharts reads `chord`, `chords`, `chordsheet` and `chordsheets` blocks and leaves their Reading view rendering to other plugins. Change a compatible block's language to `stagecharts` for the built-in preview. Familiar standalone labels such as `Verse:` and `INTRO` also work. Brackets make custom headings unambiguous.

The optional note properties are `title`, `artist` and `key` (for example `key: "F#m"`). Stagecharts also reads `stagecharts-key`. With no title, it uses the filename and omits a leading track number. You can use `Artist — Song.md` to supply both names. The first chord does not determine the key.

### Offline use and troubleshooting

- Download your notes to the device before going offline. Stagecharts reads the set when you open it. Reopen it after syncing edits from another device.
- Check warnings about unrecognized chords before transposing. Close any unfinished Markdown fence. Very large notes have a 2 MiB limit, and repeat expansion has a safety limit of 4,096 items.
- If the note changes while you edit, Stagecharts stops the save. Copy your draft from **Text**, reopen the note and reconcile the changes. Edit complex YAML properties in Obsidian itself.

### Local data

Stagecharts works offline and sends no song data to a server. It reads linked notes and neighboring Markdown files to build a set. The song picker uses filenames and note metadata across the vault. Saving a chart or setlist updates Markdown. Display preferences, section colors, paths, arrangement identifiers and transpositions live in the plugin's `data.json` in that vault. Include this file when transferring settings to another device.

### Build from source

Use Node.js 20 or later. No dependency installation is required.

```sh
node obsidian/build.cjs
node --test obsidian/tests/*.test.cjs tests/*.test.js
```

The installable folder is `obsidian/build/stagecharts`. Run `python3 obsidian/package.py` to create the full kit and the three-file update ZIP.

[Russian installation and usage guide](obsidian/README.md) · [Earlier standalone web app](docs/web-app.ru.md)
