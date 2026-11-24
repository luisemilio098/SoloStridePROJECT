CREATE TABLE IF NOT EXISTS runs (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    date             TEXT    NOT NULL,
    distance         REAL    NOT NULL CHECK (distance > 0),
    duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0 AND duration_seconds <= 86400),
    type             TEXT    NOT NULL CHECK (type IN ('Easy','Long Run','Tempo','Intervals','Recovery','Race')),
    notes            TEXT    NOT NULL DEFAULT '' CHECK (length(notes) <= 200)
);
