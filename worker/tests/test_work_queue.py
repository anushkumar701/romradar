from src.queue.planner import compute_priority, reclaim_expired_leases
from src.queue.worker import (
    allocate_quota_slots,
    claim_next_task,
    cleanup_done_work_items,
    fail_task,
)


def test_priority_and_aging():
    p1 = compute_priority(tier_weight=40, never_searched=True, waiting_hours=0)
    p2 = compute_priority(tier_weight=40, never_searched=False, waiting_hours=0)
    p3 = compute_priority(tier_weight=40, never_searched=False, waiting_hours=120)
    assert p1 > p2
    assert p3 > p2


def test_quota_allocation_with_unused_share_flowing_over():
    alloc = allocate_quota_slots(
        total_slots=10,
        available_by_bucket={"collection": 2, "discovery": 10, "maintenance": 0},
    )
    assert alloc["collection"] == 2
    assert alloc["maintenance"] == 0
    assert alloc["discovery"] == 8
    assert sum(alloc.values()) == 10


def test_claim_lease_and_reclaim_sql():
    class _Cur:
        def __init__(self):
            self.sqls = []
        def __enter__(self):
            return self
        def __exit__(self, *a):
            return False
        def execute(self, sql, params=None):
            self.sqls.append(sql)
        def fetchone(self):
            return {"id": 7, "kind": "link_check", "target_type": "release", "target_id": 99, "priority": 25, "attempts": 0}
        @property
        def rowcount(self):
            return 1

    class _Conn:
        def __init__(self):
            self.c = _Cur()
        def cursor(self):
            return self.c

    conn = _Conn()
    task = claim_next_task(conn, "worker-1", ["link_check"])
    assert task["id"] == 7
    assert any("FOR UPDATE SKIP LOCKED" in s for s in conn.c.sqls)
    assert any("lease_expires_at < NOW()" in s for s in conn.c.sqls)


def test_floodwait_backoff_deadletter_and_cleanup():
    class _Cur:
        def __init__(self):
            self.sqls = []
            self.params = []
        def __enter__(self):
            return self
        def __exit__(self, *a):
            return False
        def execute(self, sql, params=None):
            self.sqls.append(sql)
            self.params.append(params)
        @property
        def rowcount(self):
            return 3

    class _Conn:
        def __init__(self):
            self.c = _Cur()
        def cursor(self):
            return self.c

    c_fw = _Conn()
    st_fw = fail_task(c_fw, 1, "FloodWait", attempts=0, flood_wait_seconds=120)
    assert st_fw == "deferred_floodwait"
    assert c_fw.c.params[0][0] >= 125

    c_fail = _Conn()
    st_fail = fail_task(c_fail, 2, "Timeout", attempts=1)
    assert st_fail == "failed"

    c_def = _Conn()
    st_def = fail_task(c_def, 3, "Permanent error", attempts=4)
    assert st_def == "deferred"
    assert any("state = 'deferred'" in s for s in c_def.c.sqls)

    c_clean = _Conn()
    deleted = cleanup_done_work_items(c_clean)
    assert deleted == 3
    assert any("DELETE FROM work_items" in s for s in c_clean.c.sqls)


def test_parse_lineageos_oems():
    from src.queue.catalog_sync import parse_lineageos_oems

    sample = [
        {"name": "Google", "devices": [{"model": "shiba", "name": "Pixel 8"}, {"model": "husky", "name": "Pixel 8 Pro"}]},
        {"name": "Xiaomi", "devices": [{"model": "marble", "name": "POCO F5"}]},
    ]
    parsed = parse_lineageos_oems(sample)
    assert ("Google", "shiba", "Pixel 8") in parsed
    assert ("Google", "husky", "Pixel 8 Pro") in parsed
    assert ("Xiaomi", "marble", "POCO F5") in parsed


def test_catalog_sync_does_not_create_zero_rom_devices():
    import asyncio
    from unittest.mock import AsyncMock, patch
    from src.queue.catalog_sync import sync_official_catalog

    class _Cur:
        def __init__(self):
            self.sqls = []
        def __enter__(self):
            return self
        def __exit__(self, *a):
            return False
        def execute(self, sql, params=None):
            self.sqls.append(sql)
        def fetchall(self):
            return [{"id": 1, "codename": "shiba"}]
        def fetchone(self):
            return {"id": 99}

    class _Conn:
        def __init__(self):
            self.c = _Cur()
        def cursor(self):
            return self.c

    class _Resp:
        def __init__(self, status_code, payload):
            self.status_code = status_code
            self._payload = payload
        def json(self):
            return self._payload

    async def fake_get(self, url, **kwargs):
        if "lineageos.org" in url:
            return _Resp(200, [{"name": "Google", "devices": [{"model": "shiba", "name": "Pixel 8"}, {"model": "unknown_zero", "name": "Unknown Zero"}]}])
        return _Resp(200, [])

    conn = _Conn()
    with patch("httpx.AsyncClient.get", new=fake_get):
        stats = asyncio.run(sync_official_catalog(conn))

    assert stats["devices_ensured"] == 1
    assert not any("INSERT INTO devices" in s for s in conn.c.sqls)
