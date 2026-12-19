import os
import psycopg
from dotenv import load_dotenv


def main():
    for p in [".env", ".env.local", "web/.env.local", "worker/.env"]:
        if os.path.exists(p):
            load_dotenv(p)

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT d.codename,
                       d.name,
                       COUNT(DISTINCT s.id) FILTER (
                           WHERE s.is_active AND s.type IN ('telegram_channel', 'telegram_group')
                             AND s.discovery_method = 'auto_discovered'
                       ) AS active_discovered_tg,
                       d.last_discovery_at,
                       COUNT(DISTINCT r.id) FILTER (
                           WHERE r.verification_status IN ('auto_published', 'verified')
                       ) AS published_releases
                FROM devices d
                LEFT JOIN source_devices sd ON sd.device_id = d.id
                LEFT JOIN sources s ON s.id = sd.source_id
                LEFT JOIN device_roms dr ON dr.device_id = d.id
                LEFT JOIN releases r ON r.device_rom_id = dr.id
                GROUP BY d.id, d.codename, d.name, d.last_discovery_at
                ORDER BY published_releases DESC, d.codename ASC
                """
            )
            rows = cur.fetchall()
            print(f"{'Codename':<12} {'Device':<24} {'Discovered TG':<14} {'Last Discovery':<22} {'Releases':<8}")
            print("-" * 84)
            no_channel = []
            for code, name, disc_cnt, last_disc, rel_cnt in rows:
                ld = last_disc.strftime("%Y-%m-%d %H:%M") if last_disc else "Never"
                print(f"{code:<12} {name[:23]:<24} {disc_cnt:<14} {ld:<22} {rel_cnt:<8}")
                if disc_cnt == 0 and rel_cnt == 0:
                    no_channel.append(code)
            if no_channel:
                print("\nNo channel/releases found yet:", ", ".join(no_channel))


if __name__ == "__main__":
    main()
