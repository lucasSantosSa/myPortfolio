/**
 * The text `:help` opens, written in Vim's help-file style: a *tag* on the first line,
 * headings in capitals, and |links| to other topics. It lists only what this site supports.
 */
export const HELP_FILE = 'portfolio.txt'

export const HELP_LINES: string[] = `*portfolio.txt*   For Lucas Santos's portfolio        Last change: 2026 Nov 29

                        LUCAS SANTOS - portfolio help

                                                                       k
      Move around:  Use the cursor keys, or "h" to go left,            h   l
                    "j" to go down, "k" to go up, "l" to go right.     j
Close this window:  Use ":q<Enter>".
  Leave Vim mode:   Use ":q<Enter>" in the page below. The cursor goes back
                    to the logo, waiting for the next text you select.

This page is a file you can read but not write: it is opened read-only with
'modifiable' off, so changes answer just as Neovim does.

==============================================================================
1. Getting the cursor                                       *portfolio-cursor*

Select any text with the mouse to wake the cursor up. From then on a click
puts it on a character, the arrow keys move it, and Enter on a link follows
it.
  CTRL-Left / CTRL-Right   jump a word or a run of spaces
  CTRL-Up / CTRL-Down      jump between section titles
Click a picture to select it whole. The first Vim key opens this Vim mode.

==============================================================================
2. Moving                                                  *portfolio-motions*

  h j k l      left, down, up, right            (a count repeats: 5j)
  w b e ge     next word, back a word, word end, previous word end
  W B E gE     the same for WORDs (anything between blanks)
  0 ^ $ g_     line start, first non-blank, line end, last non-blank
  gg G :{n}    first line, last line, line {n}
  H M L        top, middle, bottom of the window
  { }          previous / next block of text
  %            matching bracket
  f F t T      to (or till) a character on the line; ; and , repeat it
  CTRL-D CTRL-U    half a page down / up
  CTRL-F CTRL-B    a page down / up
  CTRL-E CTRL-Y    scroll a line, the cursor stays
  zt zz zb     put the cursor's line at the top, middle, bottom
  m{a-z}       set a mark; '{a-z} and \`{a-z} jump back to it; '' returns

A "line" here is a line on screen: the page has no real lines.

==============================================================================
3. Searching                                                *portfolio-search*

  /{pattern}   search forward        ?{pattern}   search backward
  n N          next / previous match, wrapping around the page
  * #          search for the word under the cursor
  :noh         clear the highlighted matches

==============================================================================
4. Commands                                               *portfolio-commands*

  :q  :x  ZZ   leave Vim mode          :{n}  go to line {n}
  :w           E45, the file is read-only
  :w!          E212, and you cannot write it anyway
  CTRL-G       file name and position

Editing keys (x, d, p, u...) answer E21. Insert keys (i, a, o, A...) let you
type anyway, but the edit never takes: it undoes itself and then shows E21.
The contact form at the bottom of the home page is writable: there the
status line drops [RO], and i, a, o or A enter Insert mode in its fields.
<Esc> leaves it.

==============================================================================
5. Easter eggs                                                *portfolio-eggs*

Each one plays one of my favourite things for a few seconds (<Esc> stops it).
User commands start with a capital letter, as Vim requires.
  :Quantum     a quantum field excitation
  :Spider      spider-sense
  :Campfire    a campfire under the stars
  :BlackHole   past the event horizon
  :Konami      the next one in line, like the Konami code
               (Up Up Down Down Left Right Left Right B A) does anywhere
  :Claude      open a Claude session (<Esc> leaves)

==============================================================================
6. About                                                     *portfolio-about*

Built with React, TypeScript, Vite and Tailwind. The cursor's glide copies
Neovide's: each corner moves on its own clock, so the block smears toward
where it is going. The messages were recorded in a real Neovim, not guessed.

 vim:tw=78:ts=8:ft=help:norl:`.split('\n')

/** Easter-egg scenes the `:` commands start, by command name. */
export const EGG_COMMANDS: Record<string, string> = {
  Quantum: 'quantum',
  Spider: 'spider',
  Campfire: 'campfire',
  BlackHole: 'blackhole',
  Konami: 'next',
  Claude: 'claude',
}
