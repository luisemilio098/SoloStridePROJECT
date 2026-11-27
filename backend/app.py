import os
import sqlite3
from datetime import date as date_cls, datetime

from flask import Flask, jsonify, request
from flask_cors import CORS

from pydantic import ValidationError

from schemas.run_schema import ParseRunRequest
from services.ai_service import AIServiceError, parse_run_text

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "solostride.db")
SCHEMA_PATH = os.path.join(BASE_DIR, "schema.sql")

WORKOUT_TYPES = ["Easy", "Long Run", "Tempo", "Intervals", "Recovery", "Race"]

app = Flask(__name__)
CORS(app)


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with open(SCHEMA_PATH) as f:
        schema = f.read()
    conn = get_db()
    conn.executescript(schema)
    conn.commit()
    conn.close()


def row_to_dict(row):
    return {
        "id": row["id"],
        "date": row["date"],
        "distance": row["distance"],
        "durationSeconds": row["duration_seconds"],
        "type": row["type"],
        "notes": row["notes"],
    }


def validate_run(data):
    """Return (cleaned_dict, errors_dict). Errors are keyed by field name."""
    errors = {}
    if not isinstance(data, dict):
        return None, {"body": "Request body must be a JSON object."}

    # date
    run_date = data.get("date")
    if not isinstance(run_date, str):
        errors["date"] = "Date is required (YYYY-MM-DD)."
    else:
        run_date = run_date.strip()
        try:
            parsed = datetime.strptime(run_date, "%Y-%m-%d").date()
            if parsed > date_cls.today():
                errors["date"] = "Date cannot be in the future."
        except ValueError:
            errors["date"] = "Date must be a valid YYYY-MM-DD date."

    # distance
    distance = data.get("distance")
    if isinstance(distance, bool) or not isinstance(distance, (int, float)) or distance <= 0:
        errors["distance"] = "Distance must be a number greater than zero."
    else:
        distance = float(distance)

    # duration
    duration = data.get("durationSeconds")
    if isinstance(duration, bool) or not isinstance(duration, int) or not (0 < duration <= 86400):
        errors["durationSeconds"] = "Duration must be a whole number of seconds, 1 to 86400."

    # pace sanity check (same rule as Sprint 1: faster than 4:00/mi is likely a typo)
    if "distance" not in errors and "durationSeconds" not in errors:
        if duration / distance < 240:
            errors["durationSeconds"] = "Pace is faster than 4:00 per mile. Check the distance and time."

    # type
    run_type = data.get("type")
    if run_type not in WORKOUT_TYPES:
        errors["type"] = "Type must be one of: " + ", ".join(WORKOUT_TYPES) + "."

    # notes (optional)
    notes = data.get("notes", "")
    if notes is None:
        notes = ""
    if not isinstance(notes, str):
        errors["notes"] = "Notes must be text."
    else:
        notes = notes.strip()
        if len(notes) > 200:
            errors["notes"] = "Notes must be 200 characters or fewer."

    if errors:
        return None, errors
    return {
        "date": run_date,
        "distance": distance,
        "duration_seconds": duration,
        "type": run_type,
        "notes": notes,
    }, None


@app.get("/api/runs")
def list_runs():
    conn = get_db()
    try:
        rows = conn.execute("SELECT * FROM runs ORDER BY date DESC, id DESC").fetchall()
        return jsonify([row_to_dict(r) for r in rows]), 200
    finally:
        conn.close()


@app.post("/api/runs")
def create_run():
    data = request.get_json(silent=True)
    if data is None:
        return jsonify({"error": "Request body must be valid JSON."}), 400

    cleaned, errors = validate_run(data)
    if errors:
        return jsonify({"error": "Validation failed.", "fields": errors}), 400

    conn = get_db()
    try:
        cur = conn.execute(
            "INSERT INTO runs (date, distance, duration_seconds, type, notes) "
            "VALUES (?, ?, ?, ?, ?)",
            (cleaned["date"], cleaned["distance"], cleaned["duration_seconds"],
             cleaned["type"], cleaned["notes"]),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM runs WHERE id = ?", (cur.lastrowid,)).fetchone()
        return jsonify(row_to_dict(row)), 201
    finally:
        conn.close()


@app.delete("/api/runs/<int:run_id>")
def delete_run(run_id):
    conn = get_db()
    try:
        cur = conn.execute("DELETE FROM runs WHERE id = ?", (run_id,))
        conn.commit()
        if cur.rowcount == 0:
            return jsonify({"error": f"Run {run_id} not found."}), 404
        return "", 204
    finally:
        conn.close()

@app.post("/api/ai/parse-run")
def ai_parse_run():
    payload = request.get_json(silent=True)
    if payload is None:
        return jsonify({"error": "Request body must be valid JSON."}), 400

    try:
        req = ParseRunRequest.model_validate(payload)
    except ValidationError:
        return jsonify({"error": "Send {\"text\": ...} with 3 to 500 characters describing your run."}), 400

    text = req.text.strip()
    if len(text) < 3:
        return jsonify({"error": "Describe your run in a few words."}), 400

    try:
        parsed = parse_run_text(text)
    except AIServiceError as e:
        return jsonify({"error": e.message}), e.status_code

    return jsonify(parsed.model_dump(exclude={"has_distance_and_time"})), 200


@app.errorhandler(404)
def not_found(_e):
    return jsonify({"error": "Not found."}), 404


@app.errorhandler(405)
def method_not_allowed(_e):
    return jsonify({"error": "Method not allowed."}), 405


@app.errorhandler(Exception)
def handle_unexpected(e):
    app.logger.exception("Unhandled error: %s", e)  # full trace goes to the server log only
    return jsonify({"error": "Internal server error."}), 500


init_db()

if __name__ == "__main__":
    app.run(host="localhost", port=5000, debug=True)