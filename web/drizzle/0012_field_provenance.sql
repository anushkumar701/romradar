CREATE TABLE IF NOT EXISTS field_provenance (
  id SERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  field TEXT NOT NULL,
  value JSONB NOT NULL,
  source_url TEXT NOT NULL,
  source_type TEXT NOT NULL,
  fetched_at TIMESTAMP NOT NULL DEFAULT NOW(),
  confidence INTEGER NOT NULL DEFAULT 80,
  evidence_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE INDEX IF NOT EXISTS field_provenance_entity_idx
  ON field_provenance (entity_type, entity_id, field, status);
