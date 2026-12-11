# SSW 215 - SoloStride Final Report

My project is called SoloStride, a single-user running tracker app for runners who want to log runs and track progrerss without a social platform. In most running apps, like Strava, they are built around social features like followers, kudos, and leaderboards. But a lot of runners just want a simple, private place to log their runs and see whether they're improving. That's who SoloStride is for and the problem that SoloStride wants to solve.

GitHub Repository URL: https://github.com/luisemilio098/SoloStridePROJECT.git

## System Architecture & Tech Stack

### Frontend (HTML/CSS/JS)
The SoloStride frontend is built with HTML, CSS and vanilla Javascript. It uses fetch() to load, save and delete runs through the Flask REST API without reloading the page. Users can also describe a run in plain language, and the AI fills in the form so they can review it before saving. The interface includes run history, per-run pace analysis, a weekly mileage goal with a progress bar, light and dark modes, and a responsive layout. The goal and theme preference are stored in the brower's 'localStorage'.

### Backend (Flask REST routes)
SoloStride's backend is a Flask REST API that stores runs in a SQLite database. The 'runs' table holds each run's ID, date, distance, duration, workout type and notes, with 'CHECK' constraints on the values. The API validates input before saving it, including rejecting future dates and paces faster than 4:00 per mile, and uses parameterized SQL queries.

For the AI feature, the backend sends the user's description to an OpenAI model ('gpt-4o-mini' by default) and requires a structured response matching a Pydantic schema ('ParsedRun'). The result fills the frontend form and is saved only after the user reviews it and clicks Save Run. The API key is loaded from a '.env' file on the server, and AI failures return clear error messages.

| Method | Route               | Purpose                          | Status codes                 |
|--------|---------------------|----------------------------------|------------------------------|
| GET    | `/api/runs`         | List all runs, newest first      | 200, 500                     |
| POST   | `/api/runs`         | Validate and save a run          | 201, 400, 500                |
| DELETE | `/api/runs/<id>`    | Delete a run                     | 204, 404, 500                |
| POST   | `/api/ai/parse-run` | Turn a description into run data | 200, 400, 500, 502, 503, 504 |

### Database (SQLite)
SoloStride stores runs in one SQLite table, 'runs', defined in 'schema.sql' and created automatically when the app starts. Data persists across page refreshes and server restarts.

| Column             | Type    | Rules                               |
|--------------------|---------|-------------------------------------|
| `id`               | INTEGER | Primary key, auto-increment         |
| `date`             | TEXT    | Required                            |
| `distance`         | REAL    | Greater than 0 (miles)              |
| `duration_seconds` | INTEGER | 1 to 86,400                         |
| `type`             | TEXT    | One of six workout types            |
| `notes`            | TEXT    | Up to 200 characters, default empty |

### AI Service (OpenAI + Pydantic)
Users can describe a run in plain language, such as "easy 5k yesterday in 28 minutes." The backend sends this text to an OpenAI mode ('gpt-4o-mini' by default), which returns structured data matching the 'ParsedRun' Pydantic schema: date, distance, duration, workout type and notes. The prompt tells the model to convert kilometers to miles, resolve words like "yesterday," and never invent a missing distance or time. If either is missing, the user is asked to add it. The AI only fills the form; the user reviews it before saving.

## Key Features & API Summary

### Core User Workflows
- **Log a run:** enter the date, distance, time, workout type and optional notes.
- **Log a run with AI:** describe it in plain language, review the filled form, then save.
- **View run history:** see saved runs, newest first, with pace for each.
- **Analyze a run:** select a run to see its details and pace summary.
- **Delete a run:** remove it from the history and database.
- **Track a weekly goal:** set a mileage goal and see progress over the last 7 days.

### REST API Summary

| Method | Route               | Purpose                          |
|--------|---------------------|----------------------------------|
| GET    | `/api/runs`         | List all saved runs              |
| POST   | `/api/runs`         | Validate and save a new run      |
| DELETE | `/api/runs/<id>`    | Delete a run                     |
| POST   | `/api/ai/parse-run` | Turn a description into run data |

## How to Run Locally

**Prerequisites:**
Python 3.14, Git and OPENAI API KEY

1. **Clone the repository**
   ```bash
   git clone <https://github.com/luisemilio098/SoloStridePROJECT.git>
   cd <C:\Users\luise\OneDrive\Desktop\projs\SoloStridePROJECT/backend>
   ```

2. **Create and activate a virtual environment**
   ```bash
   python -m venv venv
   source venv/bin/activate     # macOS/Linux
   venv\Scripts\activate        # Windows
   ```

3. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

4. **Configure `.env`** by creating it in the same folder as `app.py`:
   ```
   OPENAI_API_KEY=your-api-key-here
   ```

5. **Initialize the database and start the server**
   ```bash
   python app.py (Backend)
   ```

   ```bash
   python -m http.server 8000 (Frontend)
   ```
   IMPORTANT! Make sure that you start up each server on separate terminals.

   The database (`solostride.db`) is created automatically from `schema.sql`.
   The API runs at `http://localhost:5000`.

6. **Open the app** by opening `index.html` in your browser while the server is running. OR you can open `http://localhost:8000` on your website browser.

## AI-Assisted Engineering Reflection

### What Worked Well

What worked well for me was how AI sped up scaffolding the most. GitHub Copilot gave me the first HTML, CSS, and JavaScript structure, including the responsive layout. Claude helped me build the Flask backend step by step, draft the Pydantic schema, AI service, route and frontend `fetch()` code, and debug setup problems.

### What AI Got Wrong and How I Caught It

- **Invented runs:** when I tested gibberish or "I went for a run," the model made up a run (0.05 miles in 300 seconds) that passed Pydantic validation. I added a `has_distance_and_time` field and prompt rule, so the app now returns a 400 error instead.
- **Wrong dates:** manual testing showed that "Sunday" resolved to today's date, a Friday. I added today's weekday and a rule for weekday names to the prompt, then retested.
- AI had a base error message of "Can't go faster than 3:00 per mile" so then I changed it too "Can't go faster than 4:00 per mile"

### Evolution from Sprint 1

Sprint 1 was a frontend-only running tracker with a simulated AI analysis. SoloStride now has a Flask REST API, a persistent SQLite database, server-side validation and a real AI feature that fills the run form from plain language. "Analyze Run" remains a local JavaScript summary.

The main lesson was that valid-looking output is not always correct, so AI output should be validated, tested with bad input and reviewed by a person before saving.

My main takeaway is to treat AI output, both from coding assistants and from the model in my app, as untrusted: constrain it, validate it, test it with bad input, and keep a human in the loop before anything gets saved. 



