---
status: accepted
date: 2026-11-28
decision-makers: Marcel Bruckner
---

# Desktop layouts, several parts at once, and recording when the customer looked

## Context and Problem Statement

v0.2 was one narrow phone column everywhere. Marcel works at a desktop: he adds customers, adds models to send to them and reads their
feedback per model, and the customer's page hid the Rückmeldung card at the bottom right, showed the version twice and gave no sign
that a part was focused. He also wanted to know whether a customer had looked at what he sent. The design is
[`docs/superpowers/specs/2026-11-28-preview-v0.3-design.md`](../superpowers/specs/2026-11-28-preview-v0.3-design.md), agreed over four
rounds on an Open Design mock.

## Decision Outcome

What was built (branch `v0.3`):

- **The web app is wide.** The menu is a row under the header from 768 px and stays the tab bar on a phone. The customers are a list
  (search, "Neuer Kunde" in a dialog, the unseen feedback per customer written out) beside the open customer; on a phone the list and
  the customer are pages of their own. The customer is one card: name and note (a pencil edits them and the language), the link with
  Link kopieren, Öffnen, Neuer Link and Link widerrufen, **WhatsApp and Mail buttons** (`wa.me/?text=` and `mailto:` with a prepared
  text in the customer's language; preview sends nothing), when the customer last looked, the models (newest version, parts, "angesehen
  …", feedback counts) and a new model with its first 3MF in one form. The settings put the filaments and the tokens side by side.
- **The model page** has the title with a pencil (title and description in a dialog, no separate Modell box), "Wie <Name> es sieht" and
  Link kopieren, the versions as cards (picture, note, print time and weight, when the customer viewed that version, its feedback inline
  with colour wishes as chips) and the upload beside them.
- **Recording looks.** A migration adds `customers.seen_at` and `version_views`; only the last time is kept. The customer pages call
  `recordView` (starting from `customerByToken`) unless the request has an operator session, so Marcel's own look never counts; links
  into a model page there don't prefetch. MCP and REST answer `last_seen_at` on a customer and `seen_at` on a version.
- **The preview PNG is optional**: without one, the 3MF's own picture (`Metadata/plate_1.png`, else `Metadata/thumbnail.png`) is used; a
  3MF with neither is refused with that reason. The web app shows the pictures through `app/api/versions/[id]/preview`.
- **The customer's model page**: the view large with Maße and Druck side by side under it; beside it a sticky side panel with Teile &
  Farben (scrolling after about six rows) over Deine Rückmeldung; the drawings under Maße and Druck (after the side panel on a phone).
  One version picker, "Neu in Version n: …" under the title; the Versionen card is gone. **Several parts at once:** the focus button
  adds a part to what is shown, × takes it out, a bar over the view names the selection with "Ganzes Modell ×", and Maße measure the
  selection. The eye (hide a part) was dropped: showing some parts covers it, and two ways to reduce the view confused.
- **The language switch shows flags** (`components/flags.tsx`), each button named by its language in its own words; a language without
  a flag shows its code.
- **The Druck card follows the picked colours**: a slot's grams are shared among its parts by the volume the view measures, a picked
  part's share goes to its filament, the card says "mit deinen Farben" and that the split is an estimate; time and weight stay.
- **Black parts are shaded**: the view draws a filament at least at 16 % lightness (30 % on a dark page); swatches keep the real colour.
- **A 3MF without a picture** gets one drawn in the browser by the upload form (MCP and REST still need a PNG for such a file).
  Pictures sit on a light backdrop in both themes.
- **A view cube instead of 3D / Oben / Vorne / Seite**: a cube in the view's corner turns with the camera; clicking a side, an edge or a
  corner looks from there (26 directions, Unten and Hinten included). The six sides' middles are buttons, so the keyboard reaches them;
  a caption under the cube names the focused side, since a side turned away can't show its focus. Einpassen goes back to the opening
  direction. **Perspective or orthographic** is a switch over the view; orthographic keeps the model's size on screen and zooms instead
  of moving closer.
- New lucide icons in `components/icons.tsx` (copy, open link, chat, mail, edit, renew, search, upload, remove, feedback, revoke).

### Consequences

- Good: Marcel's daily path (customer → link → send → see whether they looked → read feedback per version) is one screen each on a desktop,
  and still one column on a phone.
- Good: whether a customer looked is answered without asking them, and Marcel's own checks don't spoil it.
- Bad: only the last look is kept, not a history; a customer who opens the link on two devices looks like one look.
- Neutral: WhatsApp has no lucide icon; the button uses the generic chat bubble (no second icon set).

### Not done here

Bambu projects laid out for a larger printer (SpoolBuddy: five H2C plates) were refused by the slicing service; that is fixed there
(3D-Bruckner/slicing#2: fitted to the A1 and arranged), not here. The view still shows such a project's plates side by side, so its
"ganzes Modell" Maße span the plates (992 × 642 mm for SpoolBuddy).
