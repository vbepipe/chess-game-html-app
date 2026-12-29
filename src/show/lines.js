/*
  What the puppet says. app/speech.js picks a random line from a list, never the same one twice in a row.
  {p} is a piece, {n} the name of an opening, and {t} the same name with "the" where it needs one.
  Keep lines short: the speech bubble has room for about 65 characters.
*/

/* The key says when a list is used. "Off" and "Short" are used when the AI does not learn from the game. */
const LINES = {
  start: [
    'Curtain up. Try not to knock anything over.',
    'I have rehearsed this. Mostly the falling over part.',
    'Places, everyone. Pawns to the front, as usual.',
    'Good luck. I say that to everyone I intend to beat.'
  ],
  first: [
    'My first real game. Be gentle, or at least be interesting.',
    'I know how the pieces move. The rest I will pick up from you.'
  ],
  opening: ['{n}. A classic.', 'Ah, {t}. I know it by name, at least.', '{n}, then. Very well.'],
  take: [
    'The {p} will not be needed in act two.',
    'Thank you for the {p}.',
    'One {p}, neatly folded and put away.',
    'I believe that {p} was loose.'
  ],
  takeBig: [
    'A {p}! And it is not even my birthday.',
    'The {p} exits, stage left, in pieces.',
    'That {p} had a speaking part. Not any more.'
  ],
  lost: [
    'My {p}! It had only just learned its lines.',
    'I was not using that {p}. I was about to, though.',
    'Fine. Keep the {p}.',
    'That {p} had a family. Eight pawns, mostly.'
  ],
  lostBig: [
    'Not the {p}! The whole second act was about the {p}!',
    'I meant to do that. I did not mean to do that.',
    'We do not speak of the {p}.'
  ],
  check: ['Check. Mind the king.', 'Check. Nothing personal.', 'Your majesty, there is someone at the door.'],
  checked: ['Excuse me, that is my king.', 'Rude. Effective, but rude.', 'The king asks that you stop doing that.'],
  castle: ['The king moves somewhere with better locks.', 'A sensible change of scenery.'],
  promo: ['From the chorus line to the lead. Bravo.', 'That is what I call an understudy.'],
  swingUp: ['Oh, I like this scene.', 'That helps me rather a lot.', 'Was that on purpose? Please do it again.'],
  swingDown: [
    'That was better than I hoped, for you.',
    'Hm. I will remember that one.',
    'A fine move. I am taking notes.',
    'I did not see that coming. I will next time.'
  ],
  mateSoon: ['I can see the ending from here.', 'Someone warm up the curtain.'],
  doomed: ['I have read ahead. I do not like how this ends.', 'Is it too late to change the script?'],
  memory: [
    'I have been here before, and it went badly. Trying something new.',
    'Last time I played the obvious move here, I regretted it.',
    'I remember this position. Let us not repeat ourselves.'
  ],
  ending: ['Down to the last few actors. This is the hard part.', 'Kings, you may leave your dressing rooms now.'],
  win: [
    'Bravo to us both. Mostly to me.',
    'And the curtain falls. Another round?',
    'I will still study it. I made mistakes too.'
  ],
  lose: [
    'Well played. I am already studying it.',
    'You win. I am writing all of that down.',
    'Defeated, and slightly smarter for it.'
  ],
  winShort: [
    'Bravo to us both. Mostly to me.',
    'Over already? I had a whole second act ready.',
    'And the curtain falls. Another round?'
  ],
  loseShort: ['Over already? I had barely found my mark.', 'You win. That was shorter than the overture.'],
  draw: ['A draw. The audience is confused, but polite.', 'Nobody wins. Everybody learns.'],
  idle: [
    'Take your time. I am only made of paper.',
    'The bishop has started humming.',
    'Still thinking? The pawns are getting restless.'
  ],
  hidden: [
    'One of these two is made of code. I am not saying which.',
    'A person and a machine walk onto a stage. Watch closely.'
  ],
  watch: ['I will watch from here and take notes.', 'Two humans! I will learn from whoever wins.'],
  watchOff: ['I will watch from here. No notes, I promise.', 'Two humans! I will just enjoy the show.'],
  watchTake: ['There goes the {p}. I would have hidden it better.', 'A {p} down. Noted.', 'Oof. The {p}.'],
  watchCheck: ['Check! The king has gone a little pale.', 'Check. This is getting good.'],
  watchEnd: ['Splendid. I am studying the winner.', 'What an ending. I took notes throughout.'],
  watchEndOff: ['What an ending. Take a bow, both of you.', 'And the curtain falls. Splendid.'],
  hint: ['Psst. Try this one.', 'If I were you, and I nearly am, I would look here.', 'You did not hear it from me.'],
  undo: ['Rewinding. I saw nothing.', 'From the top, then.'],
  back: ['Where were we? Ah, yes.', 'Back to it, then.']
};
