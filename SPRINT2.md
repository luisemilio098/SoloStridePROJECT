# Sprint 2 Report

## Project Recap
SoloStride is a single-user running tracker. A runner logs a run (date, distance, time, workout type, optional notes), reviews their history and weekly mileage goal, and selects a run to analyze. In Sprint 2 the data moved out of browser localStorage into a Flask backend with a SQLite database, and the frontend now talks to it with fetch().

The backend runs on http://localhost:5000 and the frontend is served separately on http://localhost:8000 (CORS is enabled with flask-cors).

## API Contract

1. /api/runs, verb GET, no request payload, 200 JSON success response, 500 error response
2. /api/runs, verb POST, {"date": "YYYY-MM-DD", "distance": 3.1, "durationSeconds": 1500, "type": "Easy", "notes": "optional"} request payload, 201 success response including its generated id, 400 {"error": "Validation failed.", "fields": {...}} or {"error": "Request body must be valid JSON."}; 500
3. /api/runs/<id>, verb DELETE, no request payload, 204 success response, 404 {"error": "Run <id> not found."}; 500
4. any unknown path, any verb, no request payload, N/A success response, 404 JSON; 405 JSON for a wrong verb

The run object returned by the API:
{
  "id": 3,
  "date": "2026-11-24",
  "distance": 3.0,
  "durationSeconds": 1080,
  "type": "Easy",
  "notes": ""
}

Server-side validation rules:
- DATE must be a real YYYY-MM-DD date and cannot be in the future.
- DISTANCE must be a number greater than 0 (booleans and strings are rejected).
- durationSeconds must be a whole number from 1 to 86,400.
- Pace faster than 4:00 per mile is rejected as a likely typo.
- TYPES must be one of Easy, Long Run, Tempo, Intervals, Recovery, Race.
-NOTES is optional, trimmed, and limited to 200 characters.

Database Schema
SQLite database file: backend/solostride.db

The file is created automatically when the Flask app starts, using the SQL in backend/schema.sql. It is not committed to Git, because it gets recreated on startup.

The database has one table, called runs, with one row for each logged run. It has six columns:

- ID is an integer and the primary key. It uses AUTOINCREMENT, so SQLite assigns a new unique number every time a run is added, and the app never sets it by hand.
- DATE is text that cannot be empty. It is stored in YYYY-MM-DD format, which also sorts correctly by date.
- DISTANCE is a decimal number (REAL) in miles. It cannot be empty and must be greater than zero.
- duration_seconds is an integer holding the run's total time in seconds. It cannot be empty and must be greater than zero and at most 86,400 (24 hours).
- TYPE is text that cannot be empty. It must be one of the six workout types: Easy, Long Run, Tempo, Intervals, Recovery, or Race.
- NOTES is optional text. It defaults to an empty string and can be at most 200 characters.

The Flask routes check the input first and return a 400 error with details when something is wrong. The constraints on the table are a second layer of protection, so the database itself refuses bad rows even if a bug gets past the route code. Every query uses ? placeholders instead of building SQL strings by hand, which prevents SQL injection.

## How to Run & Test

1. Clone and Install

git clone <YOUR-REPO-URL>
cd SoloStridePROJECT/backend
python -m venv venv
venv\Scripts\Activate.ps1        (Windows PowerShell; use `source venv/bin/activate` on Mac/Linux)
pip install -r requirements.txt

2. Start the backend (from backend/) python app.py. It creates solostride.db on first runs and listens on localhost:5000. 
3. Start the frontend in a second terminal (from frontend/): python -m http.server 8000, then open http://localhost:8000.
4. Test the workflow in the browser.
- Save a valid run and see it appear in Run History (201).
- Save 5 miles in 10 minutes and see the pace error under Time (400 from the server).
- Delete a run and refresh the page; it stays gone (204).
- Restart test: add a run, stop the backend with Ctrl+C, start it again with python app.py, and refresh the page. The run is still there.

To check the API without the UI, open http://localhost:5000/api/runs in a browser to see the saved runs as JSON.

## AI Usage Log & Reflection

Throughout working on sprint 2, I focused on building the backend of my project by using Python and SQLite to build data and functions for my app. I used Claude to help me with the backend and to walk with me through step by step. The AI got things wrong or incomplete for my setup, and I had to catch and fix them. For example, AI was giving me the mistake about looking at the data for solostride.db but I just needed to download the SQLite Viewer extension on VS code to be able to view the results. Also, while I was using AI, the test commands it gave used curl with escaped quotes, which Powershell was about to mangle, so the server correctly returned 400. I switched to InvokeRestMethod, which builds the JSON itself. The venv activation path it gave didn't match my environment, which puts its scripts in venv\
bin. My first requirements.txt came from pip freeze and listed many unused packages (openai, pydantic, SQLAlchemy and others), so I deleted most of the packages and trimmed it too Flask and flask-cors. I also had to fix a typo of my own (schema.sql with  the digit 1 instead of l haha) that caused a FileNotFoundError. On the frontend, the AI had to account for the database returning integer IDs, while my Sprint 1 code used string UUIDS and compared IDs with ===; without the Number(...) conversions, SELECT and DELETE would silently fail. Looking at the 2 paths the students can go, I went straight to the relational database (Path B) instead of building a JSON-file stage first, so this comes from reasoning about what I avoided rather than from hitting the problems myself. With a JSON file, every save would mean reading and rewriting the whole file, I would have to generate unique IDs by hand, and two requests arriving at the same time could overwrite each other. SQLite handles all three: it assigns IDs with AUTOINCREMENT, as it inserts or deletes a single row instead of rewriting everything, and enforces constraints (like distance > 0) even if my route code has a bug. It also made the data independent of any one browser, since localStorage only exists in one browser on one machine.