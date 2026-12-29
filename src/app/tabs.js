/*
  The three tabs of the panel.
*/

/* The ids of the tabs are "tab" and "p" with these names. */
const TABS = ['Play', 'Train', 'Set'];

/* Shows a tab: "Play", "Train" or "Set". */
function showTab(n) {
  for (const t of TABS) {
    $('tab' + t).setAttribute('aria-selected', t === n);
    $('tab' + t).tabIndex = t === n ? 0 : -1;
    $('p' + t).hidden = t !== n;
  }
  if (n === 'Train') {
    drawTraining();
    if (training) minis.queue({ fen: E.START, line: [] });
  }
}
