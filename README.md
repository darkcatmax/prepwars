# PrepWars — Real-Time Competitive Study Arena

PrepWars is a competitive multiplayer quiz web application built for students preparing for technical interviews and placements.

## Features Implemented

- **Auth & Profiles**: Email/password signup & login, guest instant play, Google OAuth via Supabase, custom username & avatar colors, XP/level/rank progression (Bronze → Grandmaster), daily streaks, achievement badges, bookmarked questions.
- **AI Quiz Studio**:
  - Natural language prompt generation via Gemini AI
  - Upload materials (`PDF`, `PPTX`, `DOCX`, `Images`, `TXT`, `CSV`, `JSON`) + pasted notes + Strict Source-Only mode
  - Import questions from ChatGPT / external AI tools (Plain text, JSON, CSV, XLSX) — works without an API key for structured formats
  - Full Manual Quiz Creator & Editor (all 9 question types, code snippets with syntax highlighting, image uploads, timers, reorder, regenerate single question, hide answers while previewing, flagged/uncertain validation)
  - Blind generation mode (host plays without seeing answers beforehand)
- **Real-Time Multiplayer**:
  - Private 6-digit room codes & shareable invite links (`/join/:code`)
  - 2–10 players with live WebSocket sync, presence indicators, reconnect handling, ready/unready toggle
  - Host configures rules AND participates in the match
  - Server-authoritative countdown timers & scoring — opponent answers and correct keys are never leaked before round end
  - Modes: Classic Battle, Rapid Fire, Survival (3 lives), Code Prediction, Bug Hunter, Knowledge Auction (coin wagering), Custom Battle, Solo Practice
  - Power-ups (1 each per match): Double XP, Shield, 50/50, Extra Time (+10s), AI Hint
- **Results, Analytics & Gamification**:
  - Winner banner, animated podium, confetti, sudden-death tie-breakers / draws
  - Final standings, accuracy, avg time, fastest answer, longest streak, head-to-head comparison, Recharts topic bar chart
  - AI Coach performance analysis
  - Review All / Review Mistakes with bookmarking, Rematch, Practice Weak Topics, and **Battle Again on Weak Topics**
  - Daily, Weekly, Monthly, All-Time & Friends leaderboards + friend requests + H2H lookup
  - Match history & Recharts analytics dashboard (score trend, accuracy area chart, topic mastery)
- **11 Original Sample Quizzes**: Python, DSA, SQL, DBMS, Operating Systems, Computer Networks, OOP, System Design, Machine Learning, Aptitude, and Bug Hunter Drills.

---

## Local Installation & Running

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy the environment template:
   ```bash
   cp .env.example .env
   ```
   *(Optional)* Add your `GEMINI_API_KEY` inside `.env` to enable live Gemini AI generation, hints, and coaching. Manual quiz creation, imports, sample quizzes, and real-time multiplayer work even without a key.
3. Start both the backend server (`http://localhost:8787`) and Vite dev server (`http://localhost:5173`):
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173`. Vite automatically proxies `/api` and `/ws` to the local server.

---

## Gemini API Configuration

1. Create a key at [Google AI Studio](https://aistudio.google.com/apikey).
2. Add it to `.env` (never prefix with `VITE_`, so it stays strictly server-side):
   ```env
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
3. Restart `npm run dev`. For Supabase Edge Functions deployment, run:
   ```bash
   supabase secrets set GEMINI_API_KEY=your_key_here
   ```

---

## Supabase Database & Edge Functions Setup

1. Create a new Supabase project.
2. Run the SQL migrations in order in the Supabase SQL Editor (or via Supabase CLI):
   - `supabase/migrations/0001_initial_schema.sql` — creates `profiles`, `friendships`, `quizzes`, `questions`, `answer_keys`, `rooms`, `room_players`, `matches`, `match_questions`, `player_responses`, `match_results`, `achievements`, `player_achievements`, `bookmarked_questions`, and `ai_usage`, plus indexes, strict RLS policies, and Realtime publication.
   - `supabase/migrations/0002_seed_achievements.sql` — seeds default achievements.
3. Deploy the Edge Functions:
   ```bash
   supabase functions deploy ai-quiz
   supabase functions deploy match-action
   ```
4. To enable Google login in the frontend, set:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
   ```
   and configure Google OAuth in Supabase Authentication → Providers with redirect URL `<YOUR_ORIGIN>/auth/callback`.

---

## Deployment to Vercel

1. Push this repo to GitHub and import it into Vercel.
2. Build settings (auto-detected):
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
3. `vercel.json` is already included to rewrite client routes to `/index.html`.
4. Set Vercel Environment Variables:
   - `VITE_API_URL` (your deployed Node backend URL, e.g. Render/Railway/Fly.io running `node server/index.js`)
   - `VITE_WS_URL` (e.g. `wss://your-backend.example.com/ws`)
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (if using Google OAuth / Supabase)

---

## Two-Player Multiplayer Testing Instructions

1. Run `npm run dev`.
2. Open **Browser Window A** at `http://localhost:5173` and click **Play as guest** (e.g. `player_one`).
3. Open an **Incognito / Browser Window B** at `http://localhost:5173` and click **Play as guest** (e.g. `player_two`).
4. In Window A: click **Create Room**, choose *Python Output Prediction*, toggle **Power-ups** on, and click **Open Private Lobby**. Copy the 6-digit code or invite link.
5. In Window B: paste the 6-digit code on Home (or open the copied `/join/XXXXXX` link) to enter the lobby.
6. Verify both windows show **2/10 players** with live green online dots.
7. Click **I’m Ready** in both windows. In Window A (host), click **Start Battle!**.
8. Verify:
   - Both windows transition simultaneously to the exact same question and synchronized countdown timer.
   - Submit an answer in Window A — Window B shows **Locked** on Window A WITHOUT revealing what Window A picked.
   - Submit an answer in Window B — both reveal simultaneously with accurate scores, streaks, speed bonuses, and explanation.
   - Finish all questions to verify both windows see the **exact same final standings**, podium, stats, and **Rematch** button.
