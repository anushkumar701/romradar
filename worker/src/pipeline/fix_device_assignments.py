import argparse
import json
import os
import re
import psycopg
from dotenv import load_dotenv


def find_target_codename(url: str, code_to_dev: dict[str, str]) -> str | None:
    if not url:
        return None
    u = url.lower()
    m_sf = re.search(r"/files/([a-z0-9_]+)/", u)
    if m_sf:
        seg = m_sf.group(1)
        if seg in code_to_dev:
            return code_to_dev[seg]
    m_lin = re.search(r"/full/([a-z0-9_]+)/", u)
    if m_lin and m_lin.group(1) in code_to_dev:
        return code_to_dev[m_lin.group(1)]
    for tok, canonical in code_to_dev.items():
        if re.search(rf"(?<![a-z0-9]){re.escape(tok)}(?![a-z0-9])", u):
            return canonical
    return None


def main():
    parser = argparse.ArgumentParser(description="Reversibly fix mismatched device assignments from download URLs.")
    parser.add_argument("--apply", action="store_true", help="Apply changes (default is dry-run).")
    args = parser.parse_args()

    for p in [".env", ".env.local", "web/.env.local", "worker/.env"]:
        if os.path.exists(p):
            load_dotenv(p)

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, codename, aliases FROM devices")
            dev_rows = cur.fetchall()
            dev_id_by_code: dict[str, int] = {}
            code_to_dev: dict[str, str] = {}
            for did, code, aliases in dev_rows:
                c = code.lower()
                dev_id_by_code[c] = did
                code_to_dev[c] = c
                for a in aliases or []:
                    al = str(a).lower().strip()
                    if len(al) >= 3 and al.isalnum():
                        code_to_dev[al] = c

            cur.execute(
                """
                SELECT r.id, r.device_rom_id, dr.device_id, dr.rom_project_id,
                       dr.official_status, d.codename, r.download_url
                FROM releases r
                JOIN device_roms dr ON r.device_rom_id = dr.id
                JOIN devices d ON dr.device_id = d.id
                ORDER BY r.id
                """
            )
            releases = cur.fetchall()

            moves: list[tuple[int, int, int, int, str, str, str]] = []
            for rid, old_dr_id, old_dev_id, rom_proj_id, off_status, old_code, dl_url in releases:
                target_code = find_target_codename(dl_url or "", code_to_dev)
                if not target_code or target_code == old_code.lower():
                    continue
                new_dev_id = dev_id_by_code[target_code]
                moves.append((rid, old_dr_id, old_dev_id, rom_proj_id, off_status, old_code, target_code))

            print(f"Found {len(moves)} releases to reassign (apply={args.apply}).")
            from collections import Counter
            print("Before -> After summary:", dict(Counter((m[5], m[6]) for m in moves)))

            if not args.apply:
                return

            touched_dr_ids: set[int] = set()
            for rid, old_dr_id, _, rom_proj_id, off_status, old_code, target_code in moves:
                new_dev_id = dev_id_by_code[target_code]
                cur.execute(
                    "SELECT id FROM device_roms WHERE device_id = %s AND rom_project_id = %s",
                    (new_dev_id, rom_proj_id),
                )
                row = cur.fetchone()
                if row:
                    new_dr_id = row[0]
                else:
                    cur.execute(
                        """
                        INSERT INTO device_roms (device_id, rom_project_id, official_status, lifecycle_status, supported_codenames)
                        VALUES (%s, %s, %s, 'active', %s)
                        RETURNING id
                        """,
                        (new_dev_id, rom_proj_id, off_status or "official", json.dumps([target_code])),
                    )
                    new_dr_id = cur.fetchone()[0]

                cur.execute("UPDATE releases SET device_rom_id = %s WHERE id = %s", (new_dr_id, rid))
                cur.execute(
                    "INSERT INTO release_history (release_id, change_type, diff_summary, actor) VALUES (%s, %s, %s, %s)",
                    (
                        rid,
                        "device_reassigned",
                        json.dumps({"old_device_rom_id": old_dr_id, "new_device_rom_id": new_dr_id, "from": old_code, "to": target_code}),
                        "worker_fix",
                    ),
                )
                touched_dr_ids.add(old_dr_id)
                touched_dr_ids.add(new_dr_id)

            for dr_id in touched_dr_ids:
                cur.execute("UPDATE releases SET is_latest = false WHERE device_rom_id = %s", (dr_id,))
                cur.execute(
                    """
                    UPDATE releases SET is_latest = true
                    WHERE id = (
                        SELECT id FROM releases
                        WHERE device_rom_id = %s
                          AND verification_status IN ('auto_published', 'verified')
                        ORDER BY COALESCE(build_date, '0000-00-00') DESC, release_date DESC
                        LIMIT 1
                    )
                    """,
                    (dr_id,),
                )
        conn.commit()
        print("Applied device reassignments successfully.")


if __name__ == "__main__":
    main()
