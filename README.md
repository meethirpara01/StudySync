# StudySync

<<<<<<< HEAD
StudySync is an AI-powered, real-time collaborative study platform.

It combines group chat, shared notes, and AI study tools into a single workspace for students.

## What This Project Does

- User authentication with secure cookie-based JWT sessions.
- Create and discover study groups by subject.
- Join groups and request membership when needed.
- Leave groups as a normal member at any time.
- Transfer admin ownership before leaving, or delete a group as the current admin.
- Review and manage incoming join requests from the group admin dashboard.
- Real-time group chat with typing indicators.
- Chat reactions (heart reactions).
- Link sharing in chat.
- File sharing in chat (base64 payloads).
- Collaborative notes editor with auto-save via sockets.
- Notes version history with restore support.
- AI assistant for question answering.
- AI notes summarization.
- AI quiz generation.
- Responsive UI with light/dark theme toggle.

## Architecture Overview

This repository is split into two main apps:

- client: React + Vite frontend.
- server: Express + MongoDB + Socket.IO backend.

At runtime:

- The frontend calls backend REST APIs under /api/*.
- Real-time collaboration is handled through Socket.IO.
- In production-style builds, the backend serves the built frontend from server/public.

## Tech Stack

### Frontend

- React 19
- Vite
- Redux Toolkit
- React Router
- Tailwind CSS
- Framer Motion
- Socket.IO Client
- React Quill
- React Markdown + remark-gfm

### Backend

- Node.js + Express
- MongoDB + Mongoose
- Socket.IO
- JWT authentication (httpOnly cookie token)
- LangChain + Gemini AI integration
- Winston logging

## Core Functionality

### Authentication

- Register, login, logout, and profile endpoints.
- JWT token is set in a secure httpOnly cookie.
- Protected routes use middleware that reads req.cookies.token.

### Study Groups

- Create a group with name, subject, and description.
- Public group listing for discovery.
- User-specific group listing.
- Request to join a group when you are not already a member.
- Leave a group at any time as a standard member.
- If you are the admin, choose one of the following before leaving:
  - delete the group permanently
  - transfer admin role to a current member and leave
  - assign a new admin and leave immediately
- The new admin can view, accept, or reject all pending join requests.
- A former admin can rejoin by sending a new request after leaving.

### Real-Time Chat

- Join group rooms and receive live messages.
- Message types: text, file, link, ai, system.
- Add and toggle emoji reactions (currently heart reaction flow).
- Typing and stop-typing events.

### Collaborative Notes

- Group notes are synced in real time.
- Auto-save after short debounce.
- Version history stored in noteHistory.
- Restore any previous note version.
- Note history keeps recent versions (up to the latest 10 entries).

### AI Features

- Ask AI questions in group context.
- Summarize notes.
- Generate quiz questions.
- Powered by Gemini through LangChain.

## API Routes

Base path: /api

### Auth

- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/logout

### Whiteboards

- GET /api/whiteboards/:groupId
- POST /api/whiteboards/:groupId
- PATCH /api/whiteboards/:groupId (body: { "title": "..." })
- POST /api/whiteboards/:groupId/images (multipart form field: image; PNG, JPEG, WebP, or GIF; 5 MB maximum)
- GET /api/whiteboards/:groupId/images/:fileId

All whiteboard endpoints require authentication and current study-group membership. Images are stored privately in MongoDB GridFS.
The authenticated Socket.IO whiteboard events are `whiteboard:join`, `whiteboard:leave`, `whiteboard:operation`, `whiteboard:undo`, `whiteboard:redo`, and `whiteboard:cursor-move`.

- GET /api/auth/profile (protected)

### Groups

- GET /api/groups
- POST /api/groups (protected)
- GET /api/groups/my-groups (protected)
- GET /api/groups/:id (protected)
- POST /api/groups/:id/request-join (protected)
- POST /api/groups/:id/approve-request (protected)
- POST /api/groups/:id/reject-request (protected)
- POST /api/groups/:id/join (protected)
- POST /api/groups/:id/leave (protected)

Group permissions:

- Any member may leave the group.
- An admin may delete the group or transfer admin rights before leaving.
- The current admin must select another existing member when transferring ownership.
- The transferred admin immediately gains full view/approve/reject rights for pending requests.

### Messages

- POST /api/messages (protected)
- GET /api/messages/:groupId (protected)

### AI

- POST /api/ai/ask (protected)
- POST /api/ai/summarize (protected)
- POST /api/ai/quiz (protected)

## Socket Events

### Client to Server

- join_group
- join_notes
- update_note
- send_message
- add_reaction
- typing
- stop_typing

### Server to Client

- receive_message
- message_updated
- note_update
- note_history_update
- user_typing
- user_stop_typing

## Environment Variables

Create a .env file in server with:

SERVER ENV

- MONGO_URI=your_mongodb_connection_string
- JWT_SECRET=your_long_random_secret
- GEMINI_API_KEY=your_gemini_api_key
- GEMINI_MODEL=gemini-3.5-flash-lite
- CLIENT_URL=http://localhost:5173
- PORT=5000
- NODE_ENV=development

Optional client-side env in client/.env:

- VITE_SOCKET_URL=http://localhost:5000

Notes:

- If VITE_SOCKET_URL is not set, client uses window.location.origin.
- `GEMINI_MODEL` is optional; the default is `gemini-3.5-flash-lite`.

## Local Development Setup

Prerequisites:

- Node.js 18+
- npm
- MongoDB instance (local or cloud)

Install dependencies:

1. Install client dependencies

```bash
cd client
npm install
```

2. Install server dependencies

```bash
cd ../server
npm install
```

Run development:

1. Start backend
=======
StudySync is a web application for collaborative study groups. Members can discover or create groups, discuss topics in real time, edit shared notes, and use an AI study assistant for questions, note summaries, and practice quizzes.

This repository contains a React single-page application and an Express/MongoDB API. Socket.IO supports group chat and shared-note updates. The current implementation is a project codebase rather than a fully production-hardened service; see [Current implementation notes](#current-implementation-notes).

## Contents

- [Features](#features)
- [Technology](#technology)
- [Repository layout](#repository-layout)
- [Application routes](#application-routes)
- [Backend API](#backend-api)
- [Realtime events](#realtime-events)
- [Data model](#data-model)
- [Run locally](#run-locally)
- [Environment variables](#environment-variables)
- [Available commands](#available-commands)
- [Current implementation notes](#current-implementation-notes)

## Features

- **Accounts:** register, sign in, and sign out. Passwords are hashed with bcrypt; the API issues a 30-day JWT in an HTTP-only cookie.
- **Study groups:** create a group with a name, subject, and description; browse groups; see your groups; join or leave groups.
- **Group workspace:** view group members and switch between discussions, shared notes, the AI assistant, and the collaborative whiteboard.
- **Live discussions:** exchange text and supported file/link message data through Socket.IO; view typing activity and add emoji reactions. Messages are persisted in MongoDB.
- **Shared notes:** edit rich-text notes collaboratively. Updates are saved to the group, broadcast to connected note viewers, and recorded in a history of up to ten versions. Previous versions can be restored.
- **Collaborative group whiteboard:** draw and edit shared objects in real time, including freehand pen/highlighter strokes, shapes, arrows, connectors, text, sticky notes, and private image uploads. Select, multi-select, transform, restyle, reorder, and delete objects; use undo/redo, grid snapping, zoom/pan, live cursors and presence, and PNG export. Local pending edits are queued for sync after reconnecting.
- **AI study tools:** ask Gemini questions, summarize notes, and request a five-question multiple-choice quiz. AI responses are rendered as Markdown. The assistant exchange history is stored in the browser's local storage.
- **Appearance:** light/dark theme follows the system preference initially and can be remembered in local storage.
- **Responsive interface:** the group workspace adapts its tab controls for smaller and larger screens.

## Technology

| Area | Technologies |
| --- | --- |
| Frontend | React 19, Vite 8, React Router, Redux Toolkit, React Redux |
| UI | Tailwind CSS 4 with the Vite plugin, Framer Motion, Lucide icons |
| Rich text and content | React Quill, React Markdown, remark-gfm, Markdown-it |
| HTTP and realtime client | Axios, Socket.IO Client |
| Backend | Node.js, Express 5, Socket.IO |
| Database | MongoDB with Mongoose |
| Authentication | JSON Web Tokens, bcrypt, cookie-parser |
| AI | Gemini via LangChain (`@langchain/google-genai`) |
| Logging | Winston |

## Repository layout

```text
.
├── README.md
├── client/
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── app/                 # Redux store and root reducer
│       ├── components/          # AI, chat, groups, layout, notes, and UI
│       ├── context/             # Theme context
│       ├── features/            # Redux slices and async actions
│       ├── hooks/               # Authentication and socket hooks
│       ├── pages/               # Route-level screens
│       ├── services/            # HTTP API clients
│       └── sockets/             # Socket.IO client
└── server/
    ├── package.json
    ├── server.js                # HTTP server, database and Socket.IO startup
    ├── public/                  # Static web assets served by Express
    └── src/
        ├── ai/                  # Gemini client and AI assistant prompts
        ├── config/              # MongoDB and Socket.IO setup
        ├── controllers/         # HTTP request handlers
        ├── middlewares/         # Authentication and error handling
        ├── models/              # Mongoose schemas
        ├── repositories/        # MongoDB queries
        ├── routes/              # Express route definitions
        ├── services/            # Application/business logic
        ├── sockets/             # Realtime chat and note handlers
        └── utils/               # Async wrapper, token and logger helpers
```

The client follows a feature-oriented Redux structure: components call feature actions, service modules make API requests, and slices hold client state. On the server, routes pass requests to controllers, services implement application operations, and repositories perform Mongoose queries.

## Application routes

| Path | Screen | Access |
| --- | --- | --- |
| `/` | Home/landing page | Public |
| `/login` | Sign-in form | Redirects to `/dashboard` when signed in |
| `/register` | Account registration | Redirects to `/dashboard` when signed in |
| `/dashboard` | Your groups and group discovery | Signed-in user |
| `/group/:id` | Discussions, shared notes, and AI assistant for a group | Signed-in user |
| `*` | Not-found page | Public |

## Backend API

The API is mounted under `/api`. Routes marked **Protected** require the JWT cookie set during login or registration.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Create an account and sign in |
| `POST` | `/api/auth/login` | Public | Sign in |
| `POST` | `/api/auth/logout` | Public | Clear the authentication cookie |
| `GET` | `/api/auth/profile` | Protected | Return the current user's profile |
| `GET` | `/api/groups` | Public | List study groups |
| `POST` | `/api/groups` | Protected | Create a group; its creator is added as a member |
| `GET` | `/api/groups/my-groups` | Protected | List groups for the current user |
| `GET` | `/api/groups/:id` | Protected | Fetch one group |
| `POST` | `/api/groups/:id/join` | Protected | Join a group |
| `POST` | `/api/groups/:id/leave` | Protected | Leave a group |
| `GET` | `/api/messages/:groupId` | Protected | Fetch group messages; accepts an optional `limit` query parameter |
| `POST` | `/api/messages` | Protected | Persist a message |
| `POST` | `/api/ai/ask` | Protected | Ask a question; JSON body: `{ "prompt": "...", "context": "..." }` |
| `POST` | `/api/ai/summarize` | Protected | Summarize notes; JSON body: `{ "notes": "..." }` |
| `POST` | `/api/ai/quiz` | Protected | Generate quiz questions; JSON body: `{ "topic": "..." }` |

The AI question endpoint returns `{ "success": true, "response": "..." }`; summary returns `{ "success": true, "summary": "..." }`; quiz returns `{ "success": true, "quiz": [...] }`. The quiz prompt requests five multiple-choice questions with four options, an answer, and an explanation per question.

## Realtime events

The Socket.IO server is attached to the same HTTP server as Express. The client uses the following event names:

| Event | Direction | Purpose / data |
| --- | --- | --- |
| `join_group` | Client → server | Join a chat room using a group ID |
| `send_message` | Client → server | Submit a message with group, sender, content, and optional type/file fields |
| `receive_message` | Server → room | Broadcast a persisted message |
| `add_reaction` | Client → server | Toggle a user's emoji reaction on a message |
| `message_updated` | Server → room | Broadcast an updated message after a reaction |
| `typing` | Client → server | Notify the group that a user is typing |
| `user_typing` | Server → room | Broadcast typing activity and user name |
| `stop_typing` | Client → server | Stop the typing notification |
| `user_stop_typing` | Server → room | Broadcast that typing stopped |
| `join_notes` | Client → server | Join the note room and receive current note content/history |
| `note_update` | Server → note room / joining client | Send the current shared note content |
| `update_note` | Client → server | Save note content and record the updating user |
| `note_history_update` | Server → note room / joining client | Send note-version history |

## Data model

- **User:** name, unique email, bcrypt-hashed password, role (`user` or `admin`), avatar, and timestamps.
- **StudyGroup:** name, subject, description, creator, members, current note content, up to ten note-history entries, and timestamps.
- **Message:** group, sender, content, type (`text`, `system`, `ai`, `file`, or `link`), optional file name/size/base64 data, reactions, and timestamps.

## Run locally

### Prerequisites

- Node.js and npm
- A MongoDB instance and its connection URI
- A Gemini API key for AI endpoints

### 1. Install dependencies

```bash
cd server
npm install

cd ../client
npm install
```

### 2. Configure the server

Create `server/.env` (this file is ignored by Git) and set the variables described in [Environment variables](#environment-variables). For local development, set `PORT=5001` to match the Vite API proxy.

### 3. Start the API and realtime server
>>>>>>> c95ae02 (add project info in readme file)

```bash
cd server
npm run dev
```

<<<<<<< HEAD
2. Start frontend in a second terminal
=======
The server connects to MongoDB, starts Express and Socket.IO, and listens on the configured port (5001 in the local setup above).

### 4. Start the frontend

In another terminal:
>>>>>>> c95ae02 (add project info in readme file)

```bash
cd client
npm run dev
```

<<<<<<< HEAD
Frontend default: http://localhost:5173

Backend default: http://localhost:5000

## Group Management Behavior

The group management flow supports the following experience:

1. Any member can leave a group from the group page.
2. If the current admin leaves, the app prompts them to either:
   - delete the group permanently
   - transfer admin role to another member before leaving
   - assign a new admin and leave immediately
3. The old admin is removed from the group membership when the transfer occurs and can submit a new request to rejoin later.
4. The new admin gains full authority over the join request queue and can approve or reject incoming requests.
5. Request management is shown from the group admin controls and remains available after the transfer.

This behavior is enforced in both the backend service logic and the frontend group UI.

## Production Build Flow (Current Script Behavior)

From server folder:

```bash
npm run build
```

This will:

- Build the client app.
- Move client/dist into server/public.

Then run:

```bash
npm start
```

Backend will serve API and built frontend from the same server.

## Project Structure

High-level structure:

```text
StudySync/
	client/
		src/
			components/
			features/
			pages/
			services/
			sockets/
			context/
	server/
		src/
			routes/
			controllers/
			services/
			repositories/
			models/
			sockets/
			ai/
			middlewares/
			config/
```

## Notable Implementation Details

- The app uses cookie-based auth instead of Authorization headers.
- Chat file attachments are stored as base64 strings in message records (simple but not ideal for large-scale production).
- AI responses are persisted in browser localStorage for chat continuity.
- Theme preference and active group tab are persisted in localStorage.

## Current Limitations and Improvement Opportunities

- File storage should move to object storage (S3, Cloudinary, etc.) for scalability.
- A centralized root-level script set could improve developer experience for running client and server together.
- Additional validation/rate-limiting around AI and message payload size would improve robustness.

## License

ISC
=======
Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The Vite configuration proxies `/api` requests to `http://localhost:5001`.

For realtime features while using Vite, set `VITE_SOCKET_URL=http://localhost:5001` in the client's Vite environment (for example, in `client/.env.local`). Without it, the socket client uses the Vite page's own origin. In a deployment where Express serves the built client and Socket.IO on the same origin, the default current-origin URL is suitable.

## Environment variables

| Variable | Required | Default / purpose |
| --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB connection string used by Mongoose |
| `JWT_SECRET` | Yes | Secret used to sign and verify 30-day JWTs |
| `GEMINI_API_KEY` | For AI features | API key used to initialize the Gemini model |
| `GEMINI_MODEL` | No | Gemini model ID; defaults to `gemini-3.5-flash-lite` |
| `PORT` | No | Express/Socket.IO port; defaults to `3000` |
| `CLIENT_URL` | No | Allowed CORS origin; defaults to `http://localhost:5173` |
| `NODE_ENV` | No | Controls environment-specific logging and whether auth cookies use the `secure` flag |
| `VITE_SOCKET_URL` | No | Client-side Socket.IO server URL; defaults to `window.location.origin` |

Keep server credentials in `server/.env` or the deployment platform's secret manager. Do not put server secrets in Vite variables: `VITE_*` values are exposed to browser code.

## Available commands

### Client (`cd client`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the frontend into `client/dist` |
| `npm run preview` | Preview a production build locally |
| `npm run lint` | Run ESLint on the client |

### Server (`cd server`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start the server with Node.js |
| `npm start` | Start the server with Node.js |
| `npm run build` | Run the client build and attempt to place its output under `server/public` |

The root `npm test` and server `npm test` scripts are placeholders that intentionally exit with an error; no automated test suite is wired to those commands yet.

## Current implementation notes

- The Vite API proxy is configured for port **5001**, while the backend defaults to **3000**. Set `PORT=5001` for the documented two-process development setup, or update the proxy if you choose another backend port.
- Socket.IO does not use Vite's `/api` proxy. Set `VITE_SOCKET_URL` to the backend origin when running the client and server separately.
- The server build script moves the client build into `server/public`. Since that directory already exists in this repository, verify the resulting file layout before relying on that script for deployment.
- AI quiz generation is implemented as a protected API endpoint and client service, but the currently visible AI assistant panel is focused on asking questions; note summarization is available from the shared-notes editor.
- AI conversation history and the selected group-workspace tab are stored in browser local storage, not in the database.
- The authentication response also includes the JWT, and the client stores the full response in local storage to restore its Redux user state. Treat this as a development implementation; avoid storing bearer credentials in browser-accessible storage for a production deployment.
- Socket handlers currently use group/user identifiers from event payloads and do not authenticate the Socket.IO connection with the HTTP JWT middleware. Add appropriate authorization before exposing realtime operations to untrusted clients in production.
- `RESPONSIVE_DESIGN_ANALYSIS.md` and `STYLING_ANALYSIS.md` contain design-analysis notes for the chat, notes, and AI UI.
>>>>>>> c95ae02 (add project info in readme file)
