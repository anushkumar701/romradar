from datetime import datetime, timedelta, timezone
from src.discovery.queries import build_device_search_queries
from src.discovery.runner import register_discovery_result
from src.discovery.validator import ValidationResult, score_channel_for_device


def test_build_device_search_queries():
    dev = {"id": 1, "name": "Nothing Phone (1)", "codename": "spacewar"}
    qs = build_device_search_queries(dev)
    assert "Nothing Phone (1) updates" in qs
    assert "Nothing Phone (1) roms" in qs
    assert "spacewar" in qs
    assert "spacewar updates" in qs
    assert len(qs) == len(set(qs))


def test_score_channel_good_chatty_wrong_and_spam():
    now = datetime(2026, 12, 19, 12, 0, tzinfo=timezone.utc)
    recent_dt = (now - timedelta(days=5)).isoformat()
    spacewar = {"id": 1, "name": "Nothing Phone (1)", "codename": "spacewar", "aliases": []}
    all_devs = [
        spacewar,
        {"id": 2, "name": "POCO X4 Pro 5G", "codename": "veux", "aliases": ["peux"]},
    ]
    roms = [{"name": "crDroid", "aliases": ["crDroidAndroid"]}, {"name": "Evolution X", "aliases": []}]

    # 1. Good channel
    good_meta = {"title": "Nothing Phone 1 Updates", "username": "@spacewar_updates", "description": "ROMs for spacewar"}
    good_posts = [
        {"raw_text": "crDroid 11.0 Official for spacewar\nDownload: https://sourceforge.net/projects/crdroid/files/spacewar/rom.zip", "date": recent_dt},
        {"raw_text": "Evolution X 10.2 for spacewar\nDownload: https://github.com/Evolution-X/releases/download/spacewar.zip", "date": recent_dt},
    ]
    res_good = score_channel_for_device(good_meta, good_posts, spacewar, all_devs, roms, now=now)
    assert res_good.passed is True
    assert res_good.state == "active"
    assert res_good.score >= 55

    # 2. Chatty group
    chatty_meta = {"title": "Nothing Phone 1 Chat", "username": "@spacewar_chat", "description": "Offtopic"}
    chatty_posts = [{"raw_text": f"hi bro how is battery today {i}?"} for i in range(10)]
    res_chatty = score_channel_for_device(chatty_meta, chatty_posts, spacewar, all_devs, roms, now=now)
    assert res_chatty.passed is False
    assert res_chatty.state == "rejected"

    # 3. Wrong-device channel
    wrong_meta = {"title": "POCO X4 Pro Updates", "username": "@veux_updates", "description": "veux only"}
    wrong_posts = [
        {"raw_text": "crDroid for veux https://sourceforge.net/projects/crdroid/files/veux/rom.zip", "date": recent_dt},
        {"raw_text": "DerpFest for veux https://sourceforge.net/projects/derpfest/files/veux/rom.zip", "date": recent_dt},
    ]
    res_wrong = score_channel_for_device(wrong_meta, wrong_posts, spacewar, all_devs, roms, now=now)
    assert res_wrong.passed is False
    assert res_wrong.state == "rejected"

    # 4. Spam channel
    spam_meta = {"title": "Crypto Airdrop VIP", "username": "@airdrop_spam", "description": "18+ casino"}
    res_spam = score_channel_for_device(spam_meta, [{"raw_text": "join airdrop"}], spacewar, all_devs, roms, now=now)
    assert res_spam.passed is False
    assert res_spam.state == "rejected"


def test_register_discovery_state_transitions():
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
            return {"id": 42}

    class _Conn:
        def __init__(self):
            self.c = _Cur()
        def cursor(self):
            return self.c

    cand = {"handle": "@spacewar_updates", "url": "https://t.me/spacewar_updates", "device_id": 1}

    c_active = _Conn()
    register_discovery_result(c_active, cand, ValidationResult(True, 85, "active", "ok"))
    assert any("INTO sources" in s and "'active'" in s for s in c_active.c.sqls)
    assert any("INTO source_devices" in s for s in c_active.c.sqls)

    c_rej = _Conn()
    register_discovery_result(c_rej, cand, ValidationResult(False, 20, "rejected", "chatty"))
    assert any("'rejected'" in s and "60 days" in s for s in c_rej.c.sqls)

    c_dead = _Conn()
    register_discovery_result(c_dead, cand, ValidationResult(False, 0, "dead", "empty"))
    assert any("'dead'" in s and "7" in s for s in c_dead.c.sqls)
