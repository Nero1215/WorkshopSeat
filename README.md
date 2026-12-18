# WorkshopSeat

A small MERN portfolio app for fictional workshop registrations. Create workshops with 1–30 seats, book by demo attendee code, cancel and refresh availability. React/JSX, JavaScript, HTML/CSS, Express and MongoDB.

## Run

Requires Node.js 24, npm and a local MongoDB 8+ server.

```sh
npm ci
npm test
npm run build
npm start
```

Default MongoDB URL is mongodb://127.0.0.1:27030, database workshopseat_demo. Set MONGO_URL to your own local server before testing/running. Set MONGO_DB for a separate demo database. PORT defaults to 8097 and the app binds to 127.0.0.1. Open http://127.0.0.1:8097 after building.

To demonstrate, create a one-seat workshop and book as demo-guest. Change the attendee code to another fictional code and refresh: the workshop is full. Switch back to demo-guest, cancel, and book with the other code. All workshop data persists in MongoDB; form fields reset on page reload. No seed command is required.

## API

- GET /api/workshops returns the latest 20 workshops by ObjectId order. No query parameters.
- POST /api/workshops accepts {"title":"Demo practice","capacity":2} and returns 201.
- GET /api/workshops/{id} returns the current document.
- POST /api/workshops/{id}/attendees accepts {"code":"demo-guest"}.
- DELETE /api/workshops/{id}/attendees/demo-guest cancels membership.

Invalid input returns 400, missing workshops 404, and a full workshop returns 409. A join that finds an existing normalized code returns 200 without adding it again. Cancellation returns 200 even when the code is already absent. Codes are trimmed, lowercased ASCII letters/digits/underscore/hyphen, 1–30 characters.

## Consistency

Each workshop is one MongoDB document. A single conditional findOneAndUpdate checks both spare capacity and absence of the attendee code before pushing it. Concurrent joins recheck this predicate on the document. Cancellation uses atomic pull. There is no cross-document seat counter to synchronize and no multi-document transaction requirement.

A successful retry returns the current workshop snapshot rather than an immutable receipt. Concurrent cancellations or other guests can change that snapshot. The browser disables controls while an action is running, refreshes after actions/conflicts and uses React text rendering for titles.

## Verification and limits

Eight real HTTP/MongoDB tests cover 12 concurrent guests competing for one seat, 12 repeats by the same guest, repeated cancellation, validation, listing limits and restarting the HTTP server. CI uses MongoDB 8 with a health check and Ubuntu 22.04, retaining the previously verified runner/container combination.

This is a local, unauthenticated demo. Anyone knowing a code can act for it. Use fictional attendee codes only. There are no real invitations, paid bookings, event schedules, editing, deletion, pagination beyond the latest twenty, authentication or cloud deployment. Creation retries can create separate workshops. A database/server restart is distinct from the tested HTTP restart.

## Project scope

This is an AI-assisted portfolio project for local use with sample data.
