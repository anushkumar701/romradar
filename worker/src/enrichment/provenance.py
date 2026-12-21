import json

SOURCE_PRIORITY: dict[str, int] = {
    "official_website": 100,
    "official_ota": 90,
    "official_telegram": 80,
    "maintainer_github": 70,
    "community_group": 50,
}


def resolve_priority_decision(
    existing_source_type: str | None,
    existing_value: object,
    new_source_type: str,
    new_value: object,
) -> str:
    """
    Pure priority resolver:
    - Returns 'insert_active' if no existing active row
    - Returns 'refresh' if same value
    - Returns 'conflict' if existing source has strictly higher priority
    - Returns 'supersede' if new source has >= priority
    """
    if existing_source_type is None:
        return "insert_active"
    if existing_value == new_value:
        return "refresh"
    existing_prio = SOURCE_PRIORITY.get(existing_source_type, 0)
    new_prio = SOURCE_PRIORITY.get(new_source_type, 0)
    if existing_prio > new_prio:
        return "conflict"
    return "supersede"


def upsert_field_provenance(
    conn,
    entity_type: str,
    entity_id: int,
    field: str,
    value: object,
    source_url: str,
    source_type: str,
    confidence: int,
    evidence_hash: str,
) -> str:
    """Persist provenance with strict source priority; never overwrites higher-priority active values."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, source_type, value
            FROM field_provenance
            WHERE entity_type = %s AND entity_id = %s AND field = %s AND status = 'active'
            ORDER BY id DESC
            LIMIT 1
            """,
            (entity_type, entity_id, field),
        )
        existing = cur.fetchone()
        decision = resolve_priority_decision(
            existing["source_type"] if existing else None,
            existing["value"] if existing else None,
            source_type,
            value,
        )
        if decision == "refresh" and existing:
            cur.execute(
                "UPDATE field_provenance SET fetched_at = NOW(), source_url = %s WHERE id = %s",
                (source_url, existing["id"]),
            )
            return "refresh"
        if decision == "conflict":
            cur.execute(
                """
                INSERT INTO field_provenance
                  (entity_type, entity_id, field, value, source_url, source_type, confidence, evidence_hash, status)
                VALUES (%s, %s, %s, %s::jsonb, %s, %s, %s, %s, 'conflict')
                """,
                (entity_type, entity_id, field, json.dumps(value), source_url, source_type, confidence, evidence_hash),
            )
            return "conflict"
        if decision == "supersede" and existing:
            cur.execute(
                "UPDATE field_provenance SET status = 'superseded' WHERE id = %s",
                (existing["id"],),
            )
        cur.execute(
            """
            INSERT INTO field_provenance
              (entity_type, entity_id, field, value, source_url, source_type, confidence, evidence_hash, status)
            VALUES (%s, %s, %s, %s::jsonb, %s, %s, %s, %s, 'active')
            """,
            (entity_type, entity_id, field, json.dumps(value), source_url, source_type, confidence, evidence_hash),
        )
        return decision
