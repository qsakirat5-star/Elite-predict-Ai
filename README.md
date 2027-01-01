# Elite Predict AI

A deployable React + Express sports dashboard using API-Sports football and basketball feeds.

## Included in this starter

- Responsive dark dashboard branded **Elite Predict AI**
- Football fixtures from API-Football
- Basketball fixtures from API-Basketball
- Football prediction lookup via API-Football `/predictions?fixture=...`
- Server-side API key handling
- Short server cache to reduce repeated requests
- Basketball projection guardrails: it deliberately does **not** invent an over/under line without the team-stat inputs required for a defensible model

## Important accuracy note

No sports system can guarantee 98% prediction accuracy. This starter is an integration-ready first version, not a validated 98%-accurate model. API-Sports football predictions are provider-generated estimates; they are not guaranteed outcomes. Basketball totals require a separate statistical model trained and backtested on historical team data. Do not publish a claimed hit rate until it has been measured on out-of-sample settled fixtures.

## Requirements

- Node.js 20 or newer
- API-Sports key with access to **API-Football** and **API-Basketball** products. A single API-Sports account may offer access to multiple sports products, but check your dashboard subscription and quota.

## Run locally

1. Extract the ZIP.
2. Open a terminal in the project folder.
3. Install packages:

   ```bash
   npm install
   ```

4. Create your private environment file:

   ```bash
   cp .env.example .env
   ```

5. Edit `.env` and set:

   ```env
   API_SPORTS_KEY=your_real_key_here
   PORT=3001
   ALLOWED_ORIGIN=http://localhost:5173
   ```

6. Start the app:

   ```bash
   npm run dev
   ```

7. Open http://localhost:5173

Never put your key in `client/src`, `VITE_*` variables, or a public Git repository.

## Production deployment

This app serves the built frontend and API from one Node service.

1. Push this project to a private or public Git repository **without `.env`**.
2. Create a Node web service on Render, Railway, Fly.io, or another Node host.
3. Build command: `npm install && npm run build`
4. Start command: `npm start`
5. Add environment variables in the host dashboard:
   - `API_SPORTS_KEY` = your key
   - `PORT` = provided by host (if required)
   - `ALLOWED_ORIGIN` = your deployed site origin, e.g. `https://your-domain.com`
6. Deploy. The Express server serves `dist/` and the `/api/*` endpoints.

For Vercel/Netlify, this Express server needs to be adapted to serverless functions; use a Node host for the simplest deployment.

## API routes

- `GET /api/health`
- `GET /api/football/fixtures?date=YYYY-MM-DD&timezone=Africa/Lagos`
- `GET /api/football/prediction/:fixtureId`
- `GET /api/basketball/games?date=YYYY-MM-DD&timezone=Africa/Lagos`

## Next engineering milestones

1. Add historical team form, injuries, pace, offensive/defensive ratings and player availability.
2. Build basketball expected-points model using rolling team statistics, pace adjustment, opponent defense and rest/travel features.
3. Add persistent database storage for fixtures, forecasts and settled outcomes.
4. Add calibration, walk-forward backtesting and confidence reliability charts.
5. Add authentication and an admin panel before exposing user accounts or paid picks.

## API references

- API-Football: https://www.api-football.com/documentation-v3
- API-Basketball: https://www.api-basketball.com/documentation
