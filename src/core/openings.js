/*
  Names of openings. Each line is "moves|name". The longest line that a game starts with gives the name.
  To add one, add a line in standard notation, without move numbers.
*/
const OPENINGS = `e4|King's Pawn Opening
e4 e5|Open Game
e4 e5 Nf3|King's Knight Opening
e4 e5 Nf3 Nc6 Bb5|Ruy Lopez
e4 e5 Nf3 Nc6 Bb5 a6|Ruy Lopez, Morphy Defence
e4 e5 Nf3 Nc6 Bb5 Nf6|Ruy Lopez, Berlin Defence
e4 e5 Nf3 Nc6 Bc4|Italian Game
e4 e5 Nf3 Nc6 Bc4 Bc5|Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 b4|Evans Gambit
e4 e5 Nf3 Nc6 Bc4 Nf6|Two Knights Defence
e4 e5 Nf3 Nc6 d4|Scotch Game
e4 e5 Nf3 Nc6 Nc3|Three Knights Opening
e4 e5 Nf3 Nc6 Nc3 Nf6|Four Knights Game
e4 e5 Nf3 Nf6|Petrov's Defence
e4 e5 Nf3 d6|Philidor Defence
e4 e5 Nf3 f5|Latvian Gambit
e4 e5 f4|King's Gambit
e4 e5 f4 exf4|King's Gambit Accepted
e4 e5 Nc3|Vienna Game
e4 e5 Bc4|Bishop's Opening
e4 e5 d4|Centre Game
e4 e5 d4 exd4 c3|Danish Gambit
e4 e5 Qh5|Wayward Queen Attack
e4 c5|Sicilian Defence
e4 c5 c3|Sicilian Defence, Alapin Variation
e4 c5 Nc3|Closed Sicilian
e4 c5 d4 cxd4 c3|Smith-Morra Gambit
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6|Sicilian Defence, Najdorf Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6|Sicilian Defence, Dragon Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5|Sicilian Defence, Sveshnikov Variation
e4 e6|French Defence
e4 e6 d4 d5 e5|French Defence, Advance Variation
e4 e6 d4 d5 Nc3 Bb4|French Defence, Winawer Variation
e4 e6 d4 d5 Nd2|French Defence, Tarrasch Variation
e4 c6|Caro-Kann Defence
e4 c6 d4 d5 e5|Caro-Kann Defence, Advance Variation
e4 d5|Scandinavian Defence
e4 d6|Pirc Defence
e4 g6|Modern Defence
e4 Nf6|Alekhine's Defence
e4 Nc6|Nimzowitsch Defence
e4 b6|Owen's Defence
d4|Queen's Pawn Opening
d4 d5|Closed Game
d4 d5 c4|Queen's Gambit
d4 d5 c4 dxc4|Queen's Gambit Accepted
d4 d5 c4 e6|Queen's Gambit Declined
d4 d5 c4 c6|Slav Defence
d4 d5 c4 e5|Albin Countergambit
d4 d5 Bf4|London System
d4 d5 Nf3 Nf6 Bf4|London System
d4 Nf6 Bf4|London System
d4 Nf6 Nf3 e6 Bf4|London System
d4 d5 e4|Blackmar-Diemer Gambit
d4 Nf6|Indian Defence
d4 Nf6 Bg5|Trompowsky Attack
d4 Nf6 c4 e6 Nc3 Bb4|Nimzo-Indian Defence
d4 Nf6 c4 e6 Nf3 b6|Queen's Indian Defence
d4 Nf6 c4 e6 g3|Catalan Opening
d4 Nf6 c4 g6 Nc3 Bg7|King's Indian Defence
d4 Nf6 c4 g6 Nc3 d5|Grünfeld Defence
d4 Nf6 c4 c5 d5 b5|Benko Gambit
d4 Nf6 c4 c5 d5 e6|Modern Benoni
d4 Nf6 c4 e5|Budapest Gambit
d4 f5|Dutch Defence
d4 e5|Englund Gambit
c4|English Opening
c4 e5|English Opening, Reversed Sicilian
c4 c5|English Opening, Symmetrical Variation
Nf3|Réti Opening
Nf3 d5 g3|King's Indian Attack
b3|Nimzowitsch-Larsen Attack
b4|Polish Opening
f4|Bird's Opening
g3|King's Fianchetto Opening
g4|Grob's Attack
Nc3|Van Geet Opening
f3 e5 g4 Qh4#|Fool's Mate`
  .split('\n')
  .map(l => l.split('|'));
/* The name for these moves, or an empty text. sans: the moves of a game in standard notation. */
function openingName(sans) {
  const s = sans.slice(0, 14).join(' ') + ' ';
  let best = '';
  let len = 0;
  for (const [m, n] of OPENINGS) {
    if (m.length > len && s.startsWith(m + ' ')) {
      best = n;
      len = m.length;
    }
  }
  return best;
}
