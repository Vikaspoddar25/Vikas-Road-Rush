CREATE TABLE rooms (code TEXT PRIMARY KEY, state TEXT NOT NULL, version INTEGER NOT NULL, updated INTEGER NOT NULL, queue INTEGER UNIQUE);
--> statement-breakpoint
CREATE INDEX rooms_expiry ON rooms(updated);
