PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL,
 password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('citizen','authority'))
) STRICT;
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS reports (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, description TEXT NOT NULL,
 transcript TEXT NOT NULL, location TEXT NOT NULL, lat REAL NOT NULL CHECK(lat BETWEEN -90 AND 90),
 lng REAL NOT NULL CHECK(lng BETWEEN -180 AND 180), category TEXT NOT NULL, department TEXT NOT NULL,
 severity INTEGER NOT NULL CHECK(severity BETWEEN 0 AND 100), duplicate TEXT REFERENCES reports(id),
 method TEXT NOT NULL, language TEXT NOT NULL, vision TEXT, status TEXT NOT NULL
 CHECK(status IN ('submitted','assigned','in_progress','resolved','verified')), created INTEGER NOT NULL,
 updated INTEGER NOT NULL, resolved_at INTEGER, deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN(0,1))
) STRICT;
CREATE INDEX IF NOT EXISTS reports_owner ON reports(owner,created);
CREATE TABLE IF NOT EXISTS media (
 report TEXT NOT NULL REFERENCES reports(id), kind TEXT NOT NULL CHECK(kind IN('photo','audio','evidence')),
 mime TEXT NOT NULL, hash TEXT NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(report,kind)
) STRICT;
CREATE TABLE IF NOT EXISTS notifications (
 id INTEGER PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), report TEXT NOT NULL REFERENCES reports(id),
 message TEXT NOT NULL, at INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0 CHECK(read IN(0,1))
) STRICT;
CREATE INDEX IF NOT EXISTS notifications_owner ON notifications(owner,id);
CREATE TABLE IF NOT EXISTS readings (
 device TEXT NOT NULL, taken INTEGER NOT NULL, lat REAL NOT NULL CHECK(lat BETWEEN -90 AND 90),
 lng REAL NOT NULL CHECK(lng BETWEEN -180 AND 180), level REAL NOT NULL CHECK(level>=0),
 threshold REAL NOT NULL CHECK(threshold>0), PRIMARY KEY(device,taken)
) STRICT;
CREATE INDEX IF NOT EXISTS readings_time ON readings(taken);
CREATE TABLE IF NOT EXISTS ledger (
 seq INTEGER PRIMARY KEY, previous TEXT NOT NULL, report TEXT REFERENCES reports(id), actor TEXT NOT NULL REFERENCES users(id),
 action TEXT NOT NULL, at INTEGER NOT NULL, payload TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, signature TEXT NOT NULL
) STRICT;
CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT,'Ledger is append-only'); END;
CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT,'Ledger is append-only'); END;
CREATE TABLE IF NOT EXISTS report_shares (
 report TEXT PRIMARY KEY REFERENCES reports(id)
) STRICT;
CREATE TABLE IF NOT EXISTS reactions (
 user TEXT NOT NULL REFERENCES users(id), report TEXT NOT NULL REFERENCES reports(id),
 kind TEXT NOT NULL CHECK(kind IN ('vote','bookmark')), PRIMARY KEY(user,report,kind)
) STRICT;
CREATE TABLE IF NOT EXISTS comments (
 id TEXT PRIMARY KEY, report TEXT NOT NULL REFERENCES reports(id), author TEXT NOT NULL REFERENCES users(id),
 text TEXT NOT NULL, created INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS comments_report ON comments(report,created);
CREATE TABLE IF NOT EXISTS account_dates (
 user TEXT PRIMARY KEY REFERENCES users(id), joined INTEGER NOT NULL
) STRICT;
