# QuisLive

A Kahoot-style real-time interactive live quiz application powered by **PadiBase** (Backend + Realtime SSE + Storage) and **Vue 3 + Buefy** (Frontend).

## Key Features

- **Host & Quiz Management**
  - Host registration & login via PadiBase built-in authentication.
  - Create quizzes with unique join codes, plus **Edit Join Code** with an option to clear previous participants.
  - **WYSIWYG** question editor with **Image Upload, Crop & Compress** (WebP/JPEG) to PadiBase Storage and interactive image width/height resizing.
  - Big-screen **Live Room** controls: animated lobby, countdown timer, game-style option cards, **5-second Leaderboard Intermission**, and **1st–3rd Place Podium**.
  - Real-time participant management: remove individual participants, clear all participants, or **Start Fresh** (reset quiz to 0 participants).
- **Participants (Real-Time)**
  - Join any live quiz using a **Join Code** & **Nickname** without needing an account.
  - Session persistence in `localStorage` so refreshing keeps your session (**Resume Quiz** or **Leave / Cancel**).
  - Screen transitions (`waiting` → `active` → `leaderboard` → `finished`) are driven in real time by the Host via **Realtime SSE**.
  - Speed-based scoring calculated server-side (`50%–100%` of `max_points` for correct answers).

---

## Project Structure

```text
quislive/
├── backend/
│   ├── padiBase.exe
│   ├── .env
│   ├── migrations/
│   │   └── 001_create_quiz_tables.json
│   ├── padi_functions/
│   │   ├── quiz_join.js
│   │   ├── quiz_control.js
│   │   ├── quiz_question.js
│   │   ├── submit_answer.js
│   │   ├── quiz_leave.js
│   │   ├── quiz_remove_participant.js
│   │   └── quiz_update_code.js
│   ├── padi_data/
│   └── padi_public/
├── frontend/
│   ├── .env.development
│   ├── .env.production
│   ├── public/
│   │   ├── favicon.svg
│   │   └── logo.svg
│   └── src/
│       ├── components/
│       ├── lib/
│       ├── router/
│       ├── stores/
│       └── views/
└── start-dev.bat
```

---

## Running in Development

### Quick Start (Windows)
Double-click or run:
```powershell
.\start-dev.bat
```
This launches two terminal windows for the backend (`http://127.0.0.1:8085`) and frontend (`http://localhost:5173`).

### Manual Start
1. **Start Backend** (run `migrate` on first setup):
   ```powershell
   cd backend
   .\padiBase.exe migrate
   .\padiBase.exe serve
   ```
2. **Start Frontend**:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

---

## Frontend Environment Configuration

- **Development** ([frontend/.env.development](frontend/.env.development)):
  ```env
  VITE_APP_NAME=QuisLive (Dev)
  VITE_APP_API_URL=http://127.0.0.1:8085
  ```
- **Production** ([frontend/.env.production](frontend/.env.production)):
  ```env
  VITE_APP_NAME=QuisLive
  VITE_APP_API_URL=./
  ```

---

## Production Build (Hosting via `padi_public`)

1. Build the frontend:
   ```powershell
   cd frontend
   npm run build
   ```
2. Copy the contents of `frontend/dist/` into `backend/padi_public/`.
3. Ensure `PADI_PUBLIC_ENABLED=true` in `backend/.env`, then run `.\padiBase.exe serve`.
