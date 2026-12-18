# Stagecharts

Write chord charts and build setlists in Obsidian. Both are Markdown notes you can use offline on desktop and mobile.

**Turn pages in long charts with a tap.** In full screen, tap the lower half to go forward or the upper half to go back. Swipe left or right to change songs.

![Neon Ferry in Text mode. The notation on the left and the chart on the right show both verse endings, the return to Verse 2 and a break at the end of the bridge.](docs/images/neon-ferry-text.png)

- **Enter chords** with the keypad or type them in Markdown.
- **Reuse sections** and add cues for breaks and endings.
- **Follow repeats** with numbered endings or choose **Expand** to read every bar in playing order.
- **Transpose songs** for each setlist without changing the original charts.
- **Adjust the view** with larger chords, section colors and fewer bars per row.

[Open the full Neon Ferry chart](docs/examples/Neon-Ferry.md) or [try the sample setlist](#try-the-demo).

[First chart](#write-your-first-chart) · [Editor](#edit-a-chart) · [Syntax](#chart-syntax) · [Stage controls](#read-on-stage) · [Settings](#key-and-appearance) · [Setlists](#setlists) · [Installation](#installation) · [По-русски](obsidian/README.md)

## Write your first chart

Start with this shorter version of *Neon Ferry*. Paste the whole example into a new note in Source mode. Switch to Reading view and select **Open on stage** below the chart.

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

Play Em and G/D. The first time through, take the Cmaj7 and B7 ending back to Em. The second time, skip those two bars and play Am7 and D into the chorus.

The line with the arrow brings back the verse and chorus. If you change a chord in the first verse, you'll see the same change in Verse 2.

To start from scratch, run **Create or edit chord chart** in an empty note. The editor adds the `stagecharts` block for you. You can keep lyrics, rehearsal notes and recordings in the same note, outside the block.

### Commands

Open the command palette and search for **Stagecharts**. You can assign hotkeys in Obsidian.

| Command | What it opens |
| --- | --- |
| Open song or setlist | The current song or all the songs in the setlist. The musical note icon in the ribbon does the same thing. |
| Open folder in playing order | The folder's default setlist, or the charts in filename order. |
| Create setlist from folder | A new, editable list of songs in the current folder. |
| Create or edit chord chart | The chart under the cursor, an existing chart in the note, or a new chart. |

The file menu lets you open a song or setlist. Use the folder menu to open the songs in order or create a setlist. In Reading view, each `stagecharts` block has **Open on stage** and **Edit** buttons. Look for **Open setlist** above the first song link in a recognized setlist.

## Edit a chart

Choose **Edit** under a chart or tap the pencil in stage view. **Bars** and **Text** share the same draft, so you can switch between them as you work. Use **Form** to rearrange the song. You can undo and redo edits along the way. Tap **Save** to update the note.

| Full screen | Bars | Key and appearance |
| --- | --- | --- |
| ![The complete song on a phone, including two endings, a one-line return and a half-time bridge](docs/images/neon-ferry-stage.png) | ![Bar 7 selected in the first ending with the chord keypad open](docs/images/neon-ferry-bars.png) | ![The settings panel with the stage key raised from Em to F-sharp minor, a live preview and dark theme selected](docs/images/key-and-appearance.png) |

### Bars

Tap a bar to enter chords. Type `C D` to fit two chords in one bar, or use the **Chords** keypad to pick a root, an accidental, a chord quality and a bass note. The keypad also has `%` and `N.C.`. If you start a slash chord like `D/`, add the bass note before moving on.

| Task | How to do it |
| --- | --- |
| Insert a bar | Tap **+→** to add a bar after the selected one. With nothing selected, **Add bar at end** starts a new row. A dashed outline shows where the bar will go. Leave it empty to keep the chart as it was. |
| Move, copy or delete a bar | Open **Bar**. When you move the chords left or right, any cue attached to them moves too. Barlines, repeat signs, ending brackets and cues on separate lines stay put. |
| Mark an accent or ending | Select the bar and open **Bar** to add an accent or mark where the **1st ending** or **2nd ending** begins. |
| Repeat a passage | Tap the first bar, choose **Repeat**, then tap the last bar in the same section. Choose how many times to play the passage and tap **Set repeat**. Select the same bars to change or remove a simple repeat. Use **Text** for complex endings or to remove a repeat with endings. |
| Add a section | Tap **+ Section**, name it and choose how many times to play it. To bring back an earlier section, pick its name and choose **No chords**. |
| Put several sections on one line | Pick the first name, tap **→ Next section** and pick the next name. When the chain is complete, choose **No chords**. |
| Add a cue on its own line | Tap **+ Cue**. |

### Text

Type or paste just the music inside the block. The symbol bar has barlines, repeat counts and signs, ending numbers, cues, section brackets and arrows. On a wide screen, the chart updates beside the text as you type. On a phone, switch to **Bars** to check the layout.

Set **Original key** to the key you wrote the chart in. For the first chart, this sets the note's `key` property. Stagecharts uses it to spell transposed chords and leaves the written chords alone. To play in a different key, open [Key and appearance](#key-and-appearance).

### Form

To move the bridge or play the last chorus twice, open **Form**. Tap a section name in the list or the pencil next to its title in the chart. You can add a heading to an untitled chart, rename or delete sections, edit cues and set the number of passes.

- Move rows with **↑** and **↓**. The music, cues, repeats and endings travel together.
- Use the chain icon to join adjacent sections that have no bars of their own. Tap the link between names to split the row. A joined row moves as a unit.
- For a variation, copy the section that contains the chords. You can then change the copy independently. Copying a return still takes you back to the same music. If you rename a section, Stagecharts updates the references to it.
- Watch for warnings if a move changes which section you return to or which bar `%` repeats. To keep the same chords, replace `%` with all the chords in that bar before you move the section.

Choose **Apply** after an edit, **Done** when you've finished arranging, then **Save**. In the section list, **Cancel** restores the original order.

You can also tap a cue in the chart to edit or delete it. If you edit a cue in an expanded repeat, the change applies to the original and every pass that uses it.

## Chart syntax

### Chords, bars and cues

| Write | Meaning |
| --- | --- |
| `[Verse]` | Start a named section. Use brackets for custom names, including single letters such as `[A]`. |
| `[Bridge] Half-time` | Put an instruction under the section heading. |
| `Em \| Cmaj7 \| G \| D/F#` | Four bars. In the last bar, play a D chord with F♯ in the bass. |
| `C D` | Two chords in one bar. Spaces separate chord symbols. |
| `%` or `𝄎` | Repeat the last bar played. Put the sign in a bar of its own. |
| `N.C.` | No chord. |
| `G >` | Mark an accent. |
| `B7 !Break!` | Attach a highlighted cue to a bar. |
| `!Cut on beat four!` | Put a highlighted cue on its own line. Leave off the exclamation marks for a plain text reminder. |
| `Verse %t` | Force a line to display as text even if it looks like a heading or chord. |

Write chord roots in capitals, A through G. Use `b` or `♭` for flats and `#` or `♯` for sharps. Both `B` and `H` mean B natural. Write `Bb` for B flat.

You can use chord symbols such as `Bbmaj7`, `F#m7b5`, `Emadd9`, `G7(b9)`, `C6/9`, `Dsus4`, `Bdim`, `Eaug` and `G/B`. In a slash chord, the note after the slash is the bass note.

You can add time signatures such as `6/8`, beat slashes, `D.C.`, `D.S.`, `Segno`, `Coda` and `Fine` as reminders. **Expand** won't follow those jumps. To write out a return in playing order, use the section name.

### Repeats and alternate endings

The count includes the first pass, so `x2` means play it twice. Where you put the count determines how much to repeat.

```text
[Intro] x2
Emadd9 | Cmaj7 | G | D/F#

[Turnaround]
Am | D x3
G |: C | D :| Em
```

Play the whole intro twice, then the two bars of Am and D three times. In the last row, play G once, go through C and D twice, then land on Em.

Repeat signs can span several lines within a section. Play the passage twice unless there's a count after the closing sign.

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

If the first and second endings have the same number of bars, Stagecharts lines them up vertically. In this example, Am7 sits below Cmaj7 and D below B7.

Two or more passes can share an ending. In `|: C | 1,2: G :| x3 3: F`, play C to G twice, then C to F. Include a first ending and give each pass exactly one ending. Start the music after the last ending on a new line.

### Section returns and chains

To bring back a section, type its heading again and leave the chords out. For `[Verse 2]`, Stagecharts looks for an earlier section with that exact name. If it can't find one, it uses the chords from `[Verse]`.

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

The compact chart shows Verse 2, Pre-Chorus and Chorus on one line. Join their headings with `->` or `→`. Start a new section before writing any new chords. Otherwise, they'll belong to the last heading in the chain.

| Return | What to play |
| --- | --- |
| `[Chorus]` | Keep the original count. In this example, play the chorus twice. |
| `[Chorus] x1` | Play the chorus just once this time. A new count overrides the original one. |
| `[Verse] 2-4` | Play bars 2 through 4, counting from 1 in performed order. |
| `[Verse] -2` | Skip the first two bars. `[Verse] 3-` has the same effect. |
| `[Tag] x1 as Chorus, 1-2, softer` | Use the first two bars of the chorus once, label them Tag and show the cue *softer*. |

Use an earlier section name after `as`. Separate a range or cue from that name with a comma. The Russian spelling `как` also works in either interface language.

## Read on stage

Select **Open on stage** or open a setlist. The bottom bar shows your place in the set and the next song. Tap **Full screen** in the bottom right to hide the bar and editing controls. Tap the counter at the top to jump to another song. Tap the same full-screen icon or press Esc to bring the controls back.

By default, each tap scrolls by 80% of the screen height. Part of the previous page stays in view so you can keep your place. Adjust **Page turn distance** in [Key and appearance](#key-and-appearance).

| Action | Control |
| --- | --- |
| Turn the page | In full screen, tap or click the lower half to move down or the upper half to move up. Press and hold to stop a page turn. Tapping at the bottom of the last page keeps you on the same song. |
| Change songs | Swipe left for the next song or right for the previous one. Use the arrow buttons when visible, or press the left and right arrow keys. |
| Jump to a song | Tap **Setlist** or the counter. Search by song, artist, filename, alias, arrangement or position. Press Enter for the first match. |
| Change arrangement | Exit full screen and tap the arrangement name above the chart. This choice is temporary. To use that version every time, link to its heading in the setlist. |
| Return to the note | Leave full screen and choose **×**. Obsidian opens the current song, even if you started in another note. |

Under **Key and appearance → Repeats**, choose **Repeat signs** to keep the chart compact or **Expand** to read every bar in order. Stagecharts remembers your choice across songs and sessions.

In the chart below, the first line of the verse ends on Cmaj7 and B7. The second ends on Am7 and D. When you reach Verse 2, the pre-chorus and chorus follow in full.

![Expanded stage view of Neon Ferry with two intro passes, both verse endings and the return to Verse 2](docs/images/neon-ferry-expanded.png)

Stagecharts doesn't play audio or move to the next song automatically. It tries to keep the screen awake on supported devices. Check your auto-lock settings before the gig.

## Key and appearance

Tap the gear in stage view. The chart and the sample update as you adjust the settings. Choose **Done** to return to the music.

To take *Neon Ferry* up a whole step, tap **+** twice. Em becomes F♯m. The bass note moves up a whole step too, so D/F♯ becomes E/G♯. Open the editor and you'll still see Em and D/F♯.

Each tap on **−** or **+** moves the chart by a semitone, up to 12 in either direction. If the chart has no key, you'll see how many semitones you've moved. **Reset** takes you back to the written key.

You can play the same song in different keys at different gigs. Stagecharts saves each arrangement's transposition per setlist. If the same arrangement appears twice in one set, both entries share the same key change.

Outside a setlist, a song has a separate transposition that applies whether you open it on its own or in folder order. Give each arrangement a unique heading. Check the saved keys after moving or renaming files or headings.

| Setting | Options |
| --- | --- |
| Text size, Section title size, Chord size | Set cues and section titles independently from 10 to 36 px, and chords from 16 to 44 px. |
| Row spacing, Line transparency | Leave 0 to 20 px between rows. Set transparency to 0% for solid lines or 100% to hide them. |
| Chord font | System, Avenir Next, Georgia, Menlo or DIN Condensed. The device substitutes a local font if needed. |
| Chord alignment, Bars per row | Center or left-align chords. Choose 2, 3, 4, 6 or 8 bars per row. If the chords shrink or wrap in a crowded bar, try fewer bars per row. |
| Color sections, Section colors | Turn coloring off for a monochrome chart. Otherwise, assign one of eight colors or **No color** to each recognized section type across songs. You can restore a type's default color. |
| Theme | Auto follows Obsidian. Choose Light, Dark or **Contrast** to keep a fixed theme. Contrast uses a pure black background (`#000000`). Turn off **Color sections** for white chords on black. |
| Page turn distance | Choose how far each tap scrolls, from 50% to 100% of the reading area. |
| Full-screen navigation | Turn this on to keep the arrows and next song title at the bottom in full screen. Off by default. |

Numbered verses share a color. Stagecharts also recognizes intros, pre-choruses, choruses, bridges, interludes, solos, breaks, outros and sections labeled A through D. Unrecognized headings stay neutral.

**Restore default layout** resets sizes, font, spacing, lines, coloring and bar layout. It keeps your palette, theme, repeat view, page turn distance, full-screen navigation and transpositions. **Open note** takes you to the source file.

## Setlists

A setlist is a Markdown note with one song link per line, in playing order. You can link to the same song more than once and choose a different arrangement or title each time.

### File names and default order

| What you want | File name | How Stagecharts finds it |
| --- | --- | --- |
| A specific show or rehearsal | Any name, such as `!Friday.md` or `Harbor-Set.md` | Add the **text** property `stagecharts` with the value `setlist` at the top of the note. `playlist` also works. |
| A default order for a folder | `Setlist.md`, `Playlist.md`, `Сет-лист.md` or `Плейлист.md` | Keep exactly one such note in the folder. The property is optional. Case, spaces, underscores and hyphens are ignored. |
| A list recognized by name | For example, `Friday Setlist.md` or `Tour Tracklist.md` | Names containing Setlist, Playlist or Tracklist and their Russian equivalents work without a property. A dated name or a Tracklist is never the folder default. |

You can start a filename with `!` without changing which set opens by default. For a custom name, add `stagecharts: setlist` between the two `---` lines at the very top of the file, or set it in Obsidian's **Properties**. Stagecharts ignores that line in the note body or a code block. Keep the chords in the song notes.

Open a folder to start at the top of its default setlist. Open a song in that setlist to start at the first matching entry.

If there's no single default, Stagecharts follows filename order, with `2` before `10`. It skips subfolders and notes without a usable chart. Swiping also follows folder order when the current song is missing from the default setlist.

### Write a setlist by hand

In [Harbor-Set.md](docs/examples/Harbor-Set.md), the band opens with *Breakwater* and brings it back for an acoustic encore.

```markdown
---
stagecharts: setlist
---

1. [[Breakwater#Full band]]
2. [[Neon-Ferry]]
3. [[Breakwater#Acoustic|Acoustic encore]]
```

- Stagecharts follows the links from top to bottom. Use wiki links or local Markdown links, with or without numbers or bullets.
- Add a folder path if two files share a name, for example `[[Live/Neon-Ferry]]`. A heading after `#` selects an arrangement. An alias after `|` changes the title for this appearance only.
- To include a reminder in a marked setlist, put some text before the link. For example, `Sound check at [[The Pier]]` won't add *The Pier* to the running order.
- If a song is missing or a heading matches more than one arrangement, Stagecharts keeps the slot and shows a warning. Fix the link before the gig.

### Build and switch sets

Run **Create setlist from folder** and name the show. Drag songs by their handles or use the arrows to change the order. Removing a song from the set leaves its note intact. **Save** creates a note with the setlist property.

**Add song** searches the setlist's folder and songs already linked in the set. It skips subfolders. For a song elsewhere, paste a path from the vault root, such as `Live/Breakwater.md`, or a link like `[[Live/Breakwater#Acoustic|Acoustic encore]]`. Select the result to add it.

To edit a set, leave full screen, tap **Setlist** or the song counter and choose **Edit setlist**. If your list has headings, nested notes or several links on one line, choose **Open setlist note** and edit the Markdown directly to keep your layout.

Use the menu above the search box to switch to another set in the same folder or to **All songs in folder**. Stagecharts looks for the same arrangement first and keeps your place if the music hasn't changed. Otherwise it looks for another version of the same song. If the song isn't in the new set, you start at the top. Switching sets leaves your files untouched.

### Multiple arrangements in one note

Give each arrangement a unique Markdown heading. Leave only blank lines between the heading and the chart. In this example, the full band plays *Breakwater* in G and the acoustic version is in D. Put `Key: D %t` inside the second block so `[[Breakwater#Acoustic]]` still points to the right chart.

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

The first chart uses the note's `key`. Later charts can each have their own key. A link without a heading normally opens the first chart that contains music and has a closing fence. If two headings match, rename one before linking to it or saving separate transpositions.

## Try the demo

Copy these three files into the same folder in your vault. Keep their filenames so the links resolve.

1. [Neon-Ferry.md](docs/examples/Neon-Ferry.md) includes a repeat with two endings, a chain, a half-time bridge, a break and a final cut.
2. [Breakwater.md](docs/examples/Breakwater.md) contains full-band and acoustic arrangements in different keys.
3. [Harbor-Set.md](docs/examples/Harbor-Set.md) puts *Neon Ferry* between the two versions of *Breakwater*.

Open **Harbor-Set** in Reading view and choose **Open setlist**. Go to *Neon Ferry*, the second song. Turn on **Expand** and tap **+** twice. You'll see the chart in F♯ minor on stage and the original E minor chart when you return to the note.

To make this the folder's default order, rename the setlist to `Setlist.md`. Make sure the folder has no other default.

## Installation

In Obsidian 1.6.0 or later, open **Settings → Community plugins → Browse**, search for **Stagecharts**, then select **Install** and **Enable**. You can also open the [Stagecharts listing](https://community.obsidian.md/plugins/stagecharts) and choose **Add to Obsidian**.

Stagecharts uses Russian if Obsidian is set to Russian and English otherwise. Song names, cues and section headings stay as you wrote them.

### Manual installation

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest GitHub release](https://github.com/strannii-ya/stagecharts/releases/latest).
2. Put all three files in `.obsidian/plugins/stagecharts/` inside your vault. If you have the update ZIP, it already contains the `stagecharts` folder.
3. Restart Obsidian, open **Settings → Community plugins** and enable **Stagecharts**.

To update, disable the plugin, replace only those three files and enable it again. Keep `data.json` to retain your settings and transpositions.

### Existing notes

Stagecharts can read `chord`, `chords`, `chordsheet` and `chordsheets` blocks. Other plugins still control how those blocks look in Reading view. To use the built-in preview, change the block's language to `stagecharts`. Labels like `Verse:` and `INTRO` work on their own lines. Use brackets around custom headings.

You can set `title`, `artist` and `key` in the note's properties. If you leave out the title, Stagecharts uses the filename and drops a leading track number. A filename like `Artist - Song.md` supplies both names.

Set the key explicitly, for example `key: "F#m"`. Stagecharts also reads `stagecharts-key`. It won't guess the key from the opening chord.

### Offline use and troubleshooting

- Download your notes to the device before going offline. Stagecharts reads the set when you open it. Reopen it after syncing edits from another device.
- Check any warnings about unrecognized chords before you transpose. Make sure each chart has a closing fence. Stagecharts limits notes to 2 MiB and repeat expansion to 4,096 items.
- If the note changes while you're editing it, Stagecharts stops you from overwriting those changes. Copy your draft from **Text**, reopen the note and merge the edits. Use Obsidian itself to edit complex YAML properties.

### Local data

Stagecharts works offline and sends no song data to a server. Folder navigation reads Markdown notes directly in that folder. The setlist editor uses local filenames and metadata, plus songs you've linked. It can open a song elsewhere by its path or link without scanning the rest of the vault.

Saving a chart or setlist updates the Markdown note. The plugin keeps display preferences, section colors, paths, arrangement identifiers and transpositions in `data.json` in that vault. Include this file when transferring settings to another device.

### Build from source

Use Node.js 20 or later. The build has no third-party dependencies.

```sh
npm run build
npm test
```

The build writes `main.js` and `styles.css` next to `manifest.json` at the repository root. You can also build just the installable folder, `obsidian/build/stagecharts`, with `node obsidian/build.cjs`. Run `python3 obsidian/package.py` to create the full kit and the three-file update ZIP.

[Russian installation and usage guide](obsidian/README.md) · [Earlier standalone web app](docs/web-app.ru.md)
