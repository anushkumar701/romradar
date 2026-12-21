from src.ai.extractor import ExtractedRelease
from src.db import normalize_rom_token, run_cleanup_job
from src.pipeline.verifier import calculate_confidence_and_status


class _FakeCursor:
    def __init__(self, mb_size: float):
        self.mb_size = mb_size
        self.queries: list[str] = []
        self.rowcount = 2

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def execute(self, sql, params=None):
        self.queries.append(sql)

    def fetchone(self):
        return {"mb": self.mb_size}


class _FakeConn:
    def __init__(self, mb_size: float):
        self.cur = _FakeCursor(mb_size)

    def cursor(self):
        return self.cur


def test_cleanup_job_normal_and_aggressive_thresholds():
    normal_conn = _FakeConn(mb_size=50.0)
    stats_normal = run_cleanup_job(normal_conn)
    assert "automation_logs" in stats_normal
    assert any("INTERVAL '14 days'" in q for q in normal_conn.cur.queries)
    assert any("INTERVAL '30 days'" in q for q in normal_conn.cur.queries)
    assert any("SET raw_text = ''" in q for q in normal_conn.cur.queries)
    assert not any("SET raw_text = NULL" in q for q in normal_conn.cur.queries)

    big_conn = _FakeConn(mb_size=400.0)
    run_cleanup_job(big_conn)
    assert any("INTERVAL '3 days'" in q for q in big_conn.cur.queries)
    assert any("INTERVAL '7 days'" in q for q in big_conn.cur.queries)


def test_held_status_and_rom_alias_normalization():
    ext = ExtractedRelease(
        is_rom_related=True,
        announcement_type="new_release",
        rom_name="ElixirOS",
        codenames=["veux"],
        android_version="15",
        rom_version=None,
        build_date=None,
        download_url="https://sourceforge.net/projects/elixir/files/veux/rom.zip",
    )
    dev = {"id": 1, "codename": "veux", "aliases": []}
    _, status, _ = calculate_confidence_and_status(ext, dev, 90, True, "HTTP 200 OK", codename_status="verified")
    assert status == "held"
    assert normalize_rom_token("Project Elixir") == "projectelixir"
    assert normalize_rom_token("PE") == "pe"
