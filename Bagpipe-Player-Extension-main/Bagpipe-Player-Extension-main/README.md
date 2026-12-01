# Bagpipe Player

A browser extension and JavaScript library that shows and plays Bagpipe Music Writer files (`.bww` and `.bmw`) as sheet music, with a chanter and drones for six types of pipes.

* Draws the score with gracenotes, embellishments, repeats and first and second time endings
* Plays Great Highland, Scottish smallpipes, Border, reel, Northumbrian and uilleann pipes, each with its own drone tuning
* Highlights each note as it plays, and plays from any note you click
* Lets you change tempo, pitch, gracenote length, drones, staccato and room echo
* Plays your own recordings of single notes instead of the synth if you load them

![The player showing Kessler Crossing with the current note in red](screenshots/viewer-score.png)

---

## Installing the extension

The extension is not on the Chrome Web Store yet, so it is installed as an unpacked extension. This works in Google Chrome, Microsoft Edge, Brave, Opera and other browsers built on Chromium.

### Step 1. Get the files

**Option A. Download a release zip**

1. Open the **Releases** page of this repository.
2. Download `bagpipe-player-extension.zip`.
3. Extract the zip.
   * **Windows** Right click the zip and choose **Extract All**, then **Extract**.
   * **macOS** Double click the zip.
   * **Linux** Run `unzip bagpipe-player-extension.zip`.
4. You now have a folder called `extension`. Move it somewhere permanent, such as your Documents folder. The browser loads the extension from this folder every time it starts, so **do not delete or move it after installing**.

**Option B. Download the repository**

1. Click the green **Code** button at the top of this page and choose **Download ZIP**.
2. Extract the zip as described above.
3. The extension is the `extension` folder inside it.

**Option C. Clone with Git**

```bash
git clone https://github.com/<your-username>/Bagpipe-Player-Extension.git
```

The extension is the `Bagpipe-Player-Extension/extension` folder.

> Make sure the folder you load is the one that contains `manifest.json` directly. If you see a folder inside a folder with the same name, choose the inner one.

### Step 2. Load it into your browser

**Google Chrome**

1. Go to `chrome://extensions` in the address bar.
2. Turn on **Developer mode** with the switch in the top right corner.
3. Click **Load unpacked**.
4. Select the `extension` folder and click **Select Folder**.
5. Bagpipe Player now appears in the list. Click the puzzle piece icon in the toolbar and pin it so the button is always visible.

**Microsoft Edge**

1. Go to `edge://extensions`.
2. Turn on **Developer mode** in the left hand panel.
3. Click **Load unpacked** and select the `extension` folder.

**Brave**

1. Go to `brave://extensions`.
2. Turn on **Developer mode** in the top right corner.
3. Click **Load unpacked** and select the `extension` folder.

### Step 3 (optional). Allow local files

To open `.bww` files saved on your computer by dragging them into the browser or double clicking them:

1. Go back to the extensions page.
2. Click **Details** on Bagpipe Player.
3. Turn on **Allow access to file URLs**.

The **Open file** button in the player works without this setting.

### Updating

1. Download or pull the new version and replace the old `extension` folder with the new one in the same place.
2. Go to the extensions page and click the reload button (the circular arrow) on Bagpipe Player.

### Removing

Go to the extensions page and click **Remove** on Bagpipe Player. You can then delete the folder.

---

## Using it

| What you do | What happens |
|---|---|
| Click the toolbar button | Opens the player. Drop a file on it, use **Open file**, or paste text |
| Visit a page with links to `.bww` or `.bmw` files | A small ▶ button appears beside each link |
| Right click a tune link | Choose **Play in Bagpipe Player** |
| Open a `.bww` web address directly | Shows the score and player instead of downloading |
| Click a note | Plays from that note |
| Press Space | Plays or pauses |
| Click **Edit source** | Shows the text above the score and redraws as you type |
| Change tempo, pitch or pipes while playing | Carries on from the same note, including inside a repeat |

### The player page

Clicking the toolbar button opens an empty player. Drop a file anywhere on the page, choose **Open file**, paste the text into the box, or click **Load sample** to try the included tune.

![The empty player page](screenshots/viewer-empty.png)

**Edit source** opens the file text above the score. The score is redrawn a moment after you stop typing. If the tune is playing, the redraw waits until it finishes.

![Editing the source of a tune](screenshots/viewer-edit.png)

### On other web pages

Links to `.bww` and `.bmw` files get a small ▶ button. Clicking it opens the tune in a new player tab.

![Play buttons beside tune links on a web page](screenshots/link-buttons.png)

Opening a `.bww` file address directly shows the score in the tab. **Show raw text** displays the original file below it.

![A .bww file opened directly in the browser](screenshots/bww-page.png)

### Pipes

| Preset | Written Low A sounds at | Drones |
|---|---|---|
| Great Highland bagpipe | 480 Hz | Two tenor A drones and a bass A |
| Scottish smallpipes (A) | 440 Hz | Bass A, tenor A and alto E |
| Border pipes (B flat) | 466 Hz | Bass and two tenors |
| Reel pipes | 466 Hz | Bass and tenor |
| Northumbrian smallpipes | 357 Hz (G at F+ pitch) | G, d and g, played staccato |
| Uilleann pipes (concert D) | 293.7 Hz (D) | Tenor, baritone and bass D |

The **Low A** box changes the pitch for any preset.

Short recordings of each preset playing are in the repository root.

| Preset | Recording |
|---|---|
| Great Highland bagpipe | [preview-ghb.mp3](preview-ghb.mp3) |
| Scottish smallpipes | [preview-smallpipes.mp3](preview-smallpipes.mp3) |
| Border pipes | [preview-border.mp3](preview-border.mp3) |
| Reel pipes | [preview-reel.mp3](preview-reel.mp3) |
| Northumbrian smallpipes | [preview-northumbrian.mp3](preview-northumbrian.mp3) |
| Uilleann pipes | [preview-uilleann.mp3](preview-uilleann.mp3) |

### Using your own recordings

Click **Samples…** and choose recordings of single held notes named after the note, for example `LA.wav`, `B.wav`, `high g.wav`, plus an optional `drones.wav`. Two or three seconds of steady tone per note is enough. Notes without a recording are pitch shifted from the nearest one, so even one file works. Click **Use synth** to go back.

---

## Using the library on your own website

`lib/bww.js` has no dependencies.

```html
<div id="tune"></div>
<script src="bww.js"></script>
<script>
  fetch('my-tune.bww')
    .then(r => r.text())
    .then(text => BWW.createWidget(document.getElementById('tune'), text, { instrument: 'ghb' }));
</script>
```

| Call | Result |
|---|---|
| `BWW.parse(text)` or `BWW.parseAll(text)` | Tune object or objects |
| `BWW.renderSvg(tune, { width, scale })` | `{ svg, width, height }`, also runs in Node |
| `BWW.buildTimeline(tune, { tempo, graceMs })` | Timed notes with repeats expanded |
| `new BWW.Player(opts)` | `play(fromNoteId, fromIndex)`, `stop()`, `position`, `onNote`, `onEnd`, `loadSampleFiles(files)` |
| `BWW.INSTRUMENTS` | Pipe presets, all values can be changed |

---

## Repository layout

```
Bagpipe-Player-Extension/
├── extension/                      Load this folder in your browser
│   ├── manifest.json
│   ├── bww.js                      Copy of lib/bww.js
│   ├── viewer.html                 Player page
│   ├── background.js               Toolbar button and right click menu
│   ├── content-*.js                Link buttons and .bww page handling
│   └── rules.json                  Shows .bww files instead of downloading them
├── lib/bww.js                      The library
├── demo/index.html                 Single file demo, open it in any browser
├── samples/                        Example tune
├── screenshots/                    Images used in this file
├── preview-*.mp3                   Recordings of each preset
├── bagpipe-player-extension.zip    The extension folder, ready to download
└── bagpipe-player-source.zip       Everything above in one zip
```

After changing `lib/bww.js` or `extension/viewer.js`, copy the library into the extension, rebuild the demo page and reload the extension. The demo holds its own copy of both files so that it works when opened straight from disk.

```bash
cp lib/bww.js extension/bww.js
```

Then paste the new `lib/bww.js` and `extension/viewer.js` into the two `<script>` blocks of `demo/index.html`.

### Making a release zip

```bash
zip -r bagpipe-player-extension.zip extension -x "extension/_metadata/*"
```

Chrome writes a `_metadata` folder into an unpacked extension while it is loaded. It should not be committed or zipped, because the Chrome Web Store rejects packages that contain it.

Attach the zip to a new release on the **Releases** page.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| **Manifest file is missing or unreadable** | You selected the wrong folder. Select the one that contains `manifest.json` |
| The extension disappeared | The folder was moved or deleted. Put it back and load it again |
| No sound | Click Play once more, as browsers only allow sound after a click. Check the tab is not muted |
| A `.bww` link still downloads | Reload the extension and refresh the page |
| A `_metadata` folder appeared in `extension` | Chrome made it. It is safe to delete and is listed in `.gitignore` |
| A warning lists skipped symbols | The tune uses a rare embellishment the player does not know yet. The melody still plays |
| Edge or Chrome warns about developer mode extensions | This is normal for unpacked extensions. Click **Cancel** or close the message to keep it |

---

## Credits and licence

Clef, accidental and time signature shapes come from the [Bravura](https://github.com/steinbergmedia/bravura) music font by Steinberg Media Technologies, used under the SIL Open Font License 1.1 (see `extension/BRAVURA-OFL.txt`).
