/*
  The settings: what they are called, and what happens when one changes.

  PREF holds the current values. To add a setting, add a line to SETS and use PREF.<key> where it matters.
*/

/* [key, text in the Settings tab]. Every setting starts switched on. */
const SETS = [
  ['sound', 'Sound'],
  ['motion', 'Animation'],
  ['faces', 'Faces on the pieces'],
  ['react', 'Pieces look worried when they can be taken'],
  ['talk', 'The AI talks during the game'],
  ['sky', 'The sky shows who is ahead'],
  ['coords', 'Letters and numbers round the board'],
  ['study', 'Practise in the background after every game'],
  ['learnTwo', 'Learn from two-player games too']
];

/* The current values: {sound: true, ...}. */
const PREF = {};
{
  const saved = store.get('prefs') || {};
  for (const [k] of SETS) PREF[k] = typeof saved[k] === 'boolean' ? saved[k] : true;
}

/* Changes a setting, and brings everything up to date that depends on it. */
function setPref(k, v) {
  PREF[k] = v;
  store.set('prefs', PREF);
  if (k === 'coords') stage.bg = null;
  if (k === 'motion' && !v) stage.finish();
  if (k === 'talk' && !v) $('bubble').textContent = '';
  if (k === 'react') react();
  if (k === 'study' && !v && training && autoRound) stopTraining();
  if (k === 'learnTwo') drawSetup();
  if (k === 'sky' && G) {
    setSky(G.scores[G.view]);
    drawStrip();
  }
  stage.dirty = true;
  drawSettings();
}

/* the Settings tab, and the speaker button */
function drawSettings() {
  fill(
    $('sets'),
    '<h2>Settings</h2>' +
      SETS.map(([k, t]) => `<label class="tick"><input type="checkbox" data-p="${k}" id="p_${k}"> ${t}</label>`).join(
        ''
      )
  );
  for (const [k] of SETS) $('p_' + k).checked = PREF[k];
  const waves = PREF.sound
    ? 'fill="#FFB52E"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>'
    : '/><path d="M16 9.5l5 5M21 9.5l-5 5"/>';
  fill(
    $('bSound'),
    `<svg viewBox="0 0 24 24" fill="none" stroke="#231A3D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" ${waves}</svg>`
  );
  $('bSound').setAttribute('aria-pressed', PREF.sound);
  document.body.classList.toggle('still', !PREF.motion);
}
