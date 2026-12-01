---
status: accepted
date: 2026-11-27
decision-makers: Marcel Bruckner
---

# The customer's page is a review page: figures, colours and feedback, but no price and no order

Written on 2026-12-01 from the designs of 2026-11-27, which were working notes and are no longer committed.

## Context and Problem Statement

v0.1 showed the models and nothing else: not what printing takes, and every answer came back by mail or messenger, unstructured. What may the customer do on their page?

## Considered Options

- Figures: always from a slicing service, or from the file when it was sliced and from the service otherwise.
- Feedback: a pre-filled mail, or stored in preview against the version.
- A price on the page, or none.

## Decision Outcome

Marcel chose the review page without a price, the mixed figures, the feedback in preview, and parts over plates. The last two points were the design's own calls.

- **A review page, not an order:** no price, no confirmation, no checkout. Feedback is one message to the operator; there are no replies or threads, and preview collects no customer email address.
- **Figures are mixed.** A sliced Bambu project's own figures come from the operator's profiles; a service alone would ignore what the file knows. Files without figures go to the slicing service, if one is set.
- **Feedback lives in preview,** next to the version, in the web app and over MCP, with a mail to the operator if set. A pre-filled mail would store nothing beside the model and could be edited freely.
- **Parts, not plates** (2026-11-28): plates are the print layout and say nothing to a customer.
- **Customers only look:** they change no geometry or parameters, and a picked colour slices nothing again. They are offered only filaments the operator has.
- **The link is not a way to store data or send mail at will:** wishes are checked against the version's own parts and the filaments on offer, and feedback is limited by size and rate.
- **No draft state:** every published version is on the link at once.

### Consequences

- Good, because what a customer wants changed stands next to the version it is about, and Claude can read it.
- Bad, because a customer sees an unfinished version as soon as it is uploaded.
