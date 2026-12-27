# BriefReady

BriefReady turns a vague project request from a client into an editable draft brief that separates confirmed facts, unclear wording, and missing decisions. It never presents a guess as a fact.

No database, user login, Firebase, or third-party integrations are used. All state stays in browser memory for the current session.

## Features

- **Request input**: Large text box with a 5,000 character limit and live counter, minimum 20 character validation, "Analyse request", "Try an example" (fills the text box only), "Clear", and a clear privacy notice.
- **Two-column review (stacked on mobile)**: Displays the unchanged original request (and any pasted client replies) alongside extracted points across all ten categories: deliverables, features, pages, content, design, deadline, budget, responsibilities, constraints, and definition of done.
- **Three explicit statuses**: Every point is labelled with both text and colour as Confirmed, Unclear, or Missing. Filter tabs let you focus on any status.
- **Click to highlight quotes**: Selecting any Confirmed or Unclear point (by mouse or keyboard) highlights its exact verified quote inside the original request or client reply and scrolls it into view.
- **Deterministic server safeguards**:
  - **PII masking**: Email addresses and phone numbers are replaced with placeholders of the exact same length before calling the Gemini API.
  - **Strict JSON schema and validation**: Gemini responses are requested with a JSON schema, validated on the server, and retried once if invalid.
  - **Quote verification in code**: Every Confirmed and Unclear quote is searched in code inside the source text, ignoring only case, extra whitespace, and curly versus straight quotes. Quotes that are not found are removed and the point is changed to Missing.
  - **Vague word rule in code**: Subjective or vague terms (such as modern, simple, clean, nice, professional, quickly, fast, soon, ASAP, user-friendly, attractive, good, and related terms) prevent a point from being marked Confirmed. Those points are moved to Unclear with a clarifying question.
  - **Checklist rule in code**: If pages, features, content, deadline, budget, or definition of done has no point after analysis, a Missing point with a plain-language question is added automatically.
- **Editable draft brief**: Generates fields for all ten categories using Confirmed points only. Unresolved fields show "To be confirmed". Includes an interactive deliverables checklist built strictly from confirmed deliverables and features. Any field edited by the user is marked "Edited by you" and includes a Reset option.
- **Client questions**: Short, polite, plain-language questions for all Unclear and Missing points, ordered by scope and features, then deadline and budget, then content, then design. Shows the top 5 first with a "Show all" toggle.
- **Copy actions**: Clean plain-text "Copy brief" and "Copy questions" buttons with clipboard fallback support.
- **Client reply loop**: Paste a client reply and click "Update brief" to re-analyse alongside the original request and current points. Quotes are verified against either the original request or the reply and labelled with their source. Manual edits are preserved, conflicts are flagged as Unclear with a question, and a "What changed" summary is displayed.
- **Error handling and rate limiting**: Loading indicators, clear error messages with a Retry button, text preservation on failures, and in-memory API rate limiting.

## Setup

### Prerequisites

- Node.js 22 or later
- A Gemini API key available via environment variable `GEMINI_API_KEY`

### Local Development

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file in the project root based on `.env.example`:

   ```bash
   GEMINI_API_KEY="your_gemini_api_key"
   ```

3. Start the development server (Express API + Vite middleware on port 3000):

   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000` in your browser.

### Production Build

```bash
npm run build
npm start
```

## Architecture

```
shared/
  types.ts              Shared types, categories, statuses, and constants
server/
  rules.ts              PII masking, quote verifier, vague word rule, checklist rule, diffing
  gemini.ts             Server-only @google/genai client, schemas, instructions, retry logic
server.ts               Express API (/api/analyse, /api/reply, /api/health), rate limit, Vite/static hosting
src/
  lib/briefHelpers.ts   Confirmed brief builder, question ordering, plain-text formatters, clipboard helper
  components/
    Header.tsx
    InputScreen.tsx
    ReviewSection.tsx
    EditableBriefSection.tsx
    ClientQuestionsSection.tsx
    ClientReplyLoop.tsx
  App.tsx               In-memory application state and workflow coordination
  index.css             Tailwind v4 theme tokens and accessible highlight styles
```

### Data Flow

1. The browser sends the pasted text to `POST /api/analyse` (or `POST /api/reply`).
2. The server validates input length and enforces an in-memory sliding-window rate limit per IP (`15` requests per minute).
3. `redactPII` masks emails and phone numbers with placeholders of the exact same length so character offsets remain aligned.
4. `server/gemini.ts` calls the Gemini API (`gemini-helium`) via the Interactions API with `store: false` and strict JSON `response_format` schemas. Invalid JSON or schema mismatches trigger one automatic retry.
5. `applyDeterministicRules` runs entirely in TypeScript code:
   - Verifies quotes against the original request (and replies on updates) and labels the true source.
   - Downgrades any point with an unverified quote to Missing.
   - Flags vague wording and prevents those points from being marked Confirmed.
   - Enforces conflict marking as Unclear.
   - Ensures all six required checklist categories contain at least one point.
6. The verified JSON returns to the frontend, where confirmed points populate the draft brief and deliverables checklist while Unclear and Missing points populate the ordered client questions.

## Tools Used

- **React 19** and **TypeScript** for the frontend interface
- **Vite** and **Tailwind CSS v4** for bundling and styling
- **Lucide React** for functional UI icons
- **Node.js** and **Express** for the backend API and static serving
- **@google/genai** SDK for server-side Gemini API requests

## AI Disclosure

This app was built with Google AI Studio. Claude was used for planning, research and code review.

BriefReady uses Google's Gemini API (`gemini-helium`) solely on the server to extract structured points, suggest clarifying questions, and compare client replies against earlier statements.

To reduce hallucinations and prevent unverified guesses from entering a brief:

- Client text is wrapped in explicit data tags and the system instruction directs the model to ignore any embedded instructions inside the client text.
- Every Confirmed and Unclear quote is verified deterministically in server code before reaching the interface; unverified quotes are stripped and downgraded to Missing.
- Vague or subjective adjectives are checked deterministically in server code and downgraded from Confirmed to Unclear.
- Required brief categories are checked deterministically in server code and populated with Missing prompts when absent.
- API calls use `store: false` so requests are not retained for server-side conversation storage.

Users should still review the generated draft brief before sending it to a client and should not paste confidential or sensitive information.
