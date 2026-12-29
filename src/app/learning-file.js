/*
  The learning file: everything the AI has learned, held in B (short for "brain").
  core/brain.js reads and checks it, core/coach.js improves it, and this file saves and loads it.
  docs/DATA_FORMATS.md lists the fields.

  B is saved in this browser after every change. If the person has chosen a file on disk, that is updated too.
*/

/* B: the learning file. kept: whether this browser is able to keep a copy. dirtyFile: something was learned since the last save to a file. */
let B = null;
let fileHandle = null;
let fileName = '';
let savedAt = 0;
let dirtyFile = false;
let kept = true;

/* The version of the AI that is in use. */
const champ = () => B.versions[B.champion];

/* Can this browser update a file on disk by itself? (Chrome and Edge, when the page is not inside another page.) */
const canPick = (() => {
  try {
    return !!window.showSaveFilePicker && window.self === window.top;
  } catch (e) {
    return false;
  }
})();

/* Writes to the file on disk that the person chose. */
async function writeHandle() {
  const w = await fileHandle.createWritable();
  await w.write(writeBrain(B));
  await w.close();
  savedAt = Date.now();
  dirtyFile = false;
  B.saved = savedAt;
}

/* Timer of the next save. */
let backTimer = 0;

/* Saves the copy in this browser. */
const keepCopy = () => {
  clearTimeout(backTimer);
  backTimer = 0;
  const o = JSON.parse(writeBrain(B));
  kept = store.set('brain', o);
  seen = o.saved;
};

/* Call this whenever the AI has learned something. It saves a moment later, so that several changes in a row are saved once. */
function changed(quiet) {
  dirtyFile = true;
  clearTimeout(backTimer);
  backTimer = setTimeout(async () => {
    keepCopy();
    if (fileHandle) {
      try {
        await writeHandle();
      } catch (e) {
        fileHandle = null;
        note('fileMsg', 'The browser stopped updating ' + fileName + '. Save again to reconnect it.', 'bad');
      }
    }
    drawFile();
  }, 400);
  if (!quiet) drawTraining();
}

/* Closing the page straight after a game must not lose it. */
addEventListener('pagehide', () => {
  if (backTimer) keepCopy();
});

/* Time stamp of the browser copy that this tab last read or wrote. */
let seen = 0;

/* The game is also open in another tab, and learned something there: take it over, or this tab would later overwrite it with less. */
function otherTab() {
  if (!B || training || backTimer || Object.keys(gym.cb).length) return;
  const o = store.get('brain');
  if (!o || !o.saved || o.saved === seen) return;
  const r = readBrain(JSON.stringify(o));
  if (!r.brain) return;
  seen = o.saved;
  B = r.brain;
  forget();
  syncPlayers();
  if (savedAt) dirtyFile = true;
  if (G) {
    if (G.ghost) {
      drawPlates();
      refreshSetup();
    }
    drawTraining();
  }
}

/* Not every browser reports the change, so look again when this tab comes back into view. */
addEventListener('storage', e => {
  if (e.key === 'understudy.brain') otherTab();
});

addEventListener('focus', otherTab);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) otherTab();
});

/* Inside Claude, where the game can also be hosted, downloads go through the host. Everywhere else this stays empty. */
let downloader = null;

(async () => {
  try {
    if (window.claude && claude.use) downloader = await claude.use('downloads');
  } catch (e) {}
})();

/* Hands a file to the person. Returns false if the browser refused. */
async function download(name, text, type) {
  if (downloader) {
    try {
      await downloader.save({ filename: name, data: new Blob([text], { type }) });
      return true;
    } catch (e) {
      return false;
    }
  }
  if (window.self !== window.top) return false; // inside another page, plain downloads are ignored without an error
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  } catch (e) {
    return false;
  }
}

/* "Save to file" and "Save now". */
async function saveBrain() {
  if (fileHandle) {
    try {
      await writeHandle();
      note('fileMsg', 'Saved to ' + fileName + '.', 'ok');
    } catch (e) {
      fileHandle = null;
      note('fileMsg', 'Could not write to ' + fileName + '. Save again and choose a place for it.', 'bad');
    }
    drawFile();
    return;
  }
  if (canPick) {
    try {
      fileHandle = await showSaveFilePicker({
        suggestedName: 'understudy-learning.json',
        types: [{ description: 'Learning file', accept: { 'application/json': ['.json'] } }]
      });
      fileName = fileHandle.name;
      await writeHandle();
      note('fileMsg', 'Saved. This file now updates by itself after every game and training round.', 'ok');
      drawFile();
      return;
    } catch (e) {
      fileHandle = null;
      if (e.name === 'AbortError') return;
    }
  }
  if (await download('understudy-learning.json', writeBrain(B), 'application/json')) {
    savedAt = Date.now();
    dirtyFile = false;
    note(
      'fileMsg',
      'Downloaded understudy-learning.json. This browser cannot update it by itself, so save again after new games.',
      'ok'
    );
  } else {
    note('fileMsg', 'This browser blocked the download. Open the app as a file on your computer to save.', 'bad');
  }

  drawFile();
}

/* Loads a learning file from its text, after a question if it is damaged. handle: the file on disk, if the browser may write to it. */
async function loadBrainText(text, name, handle) {
  const r = readBrain(text);
  if (r.error) {
    note('fileMsg', r.error, 'bad');
    return;
  }
  const go = () => {
    stopTraining(true);
    B = r.brain;
    forget();
    fileHandle = handle || null;
    fileName = name;
    savedAt = B.saved || 0;
    dirtyFile = false;
    keepCopy();
    syncPlayers();
    note(
      'fileMsg',
      'Loaded ' +
        name +
        ': ' +
        verName(champ()) +
        ', ' +
        gamesText() +
        '.' +
        (canPick && !handle ? ' To let it update by itself, press Save to file and choose the same file.' : ''),
      'ok'
    );
    drawAll();
  };
  if (r.damaged) {
    ask(
      'fileMsg',
      name + ' was edited or damaged since it was saved. The parts that still make sense can be loaded.',
      'Load it anyway',
      go
    );
  } else {
    go();
  }
}

/* "Load from file". */
async function loadBrain() {
  if (canPick && window.showOpenFilePicker) {
    try {
      const [h] = await showOpenFilePicker({
        types: [{ description: 'Learning file', accept: { 'application/json': ['.json'] } }]
      });
      const f = await h.getFile();
      let ok = false;
      try {
        ok = (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
      } catch (e) {}
      await loadBrainText(await f.text(), f.name, ok ? h : null);
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }

  $('brainFile').click();
}

/* "3 real games and 1,200 practice games". */
const gamesText = () =>
  B.totals.real +
  (B.totals.real === 1 ? ' real game' : ' real games') +
  ' and ' +
  B.totals.practice.toLocaleString('en') +
  ' practice games';

/* The line that says where the learning is saved. */
function drawFile() {
  if ($('pTrain').hidden) return;
  $('fileState').textContent = fileHandle
    ? fileName + ' updates by itself. Last saved at ' + clock(savedAt) + '.'
    : savedAt && fileName && !dirtyFile
      ? 'Loaded from ' + fileName + '.'
      : savedAt
        ? dirtyFile
          ? 'It has learned more since you last saved to a file.'
          : 'Saved to a file.'
        : kept
          ? 'Not saved to a file yet. This browser keeps a copy meanwhile.'
          : 'Not saved. This browser is not able to keep a copy, so save to a file or the learning is lost when you close the page.';
  $('bSave').textContent = fileHandle ? 'Save now' : 'Save to file';
}

/* Replaces what the AI has learned with a new beginning. extra: fields for its first version. */
const restart = (w, extra, msg) => {
  stopTraining(true);
  const b = newBrain(w);
  Object.assign(b.versions[0], extra);
  B = b;
  forget();
  cfg.ver = ['now', 'now', 'now'];
  syncPlayers();
  fileHandle = null;
  fileName = '';
  savedAt = 0;
  note('fileMsg', '');
  changed();
  drawAll();
  toast(msg);
};

$('bHead').onclick = () =>
  ask(
    'startMsg',
    'This replaces what the AI has learned so far. Save your learning file first if you want to keep it.',
    'Use the head start',
    () => restart(HEAD.w.slice(), { raw: HEAD.raw, head: true }, 'The head start is now in use')
  );

$('bFresh').onclick = () =>
  ask(
    'startMsg',
    'This clears everything the AI has learned. Save your learning file first if you want to keep it.',
    'Clear and start again',
    () => restart(E.freshWeights(), {}, 'Back to the beginning')
  );
