def build_device_search_queries(device: dict) -> list[str]:
    """
    Build deduplicated Telegram public channel search queries from a device's
    name, codename, and aliases.
    """
    name = (device.get("name") or "").strip()
    codename = (device.get("codename") or "").strip().lower()
    queries: list[str] = []

    def _add(q: str):
        q_clean = " ".join(q.split()).strip()
        if q_clean and q_clean.lower() not in {x.lower() for x in queries}:
            queries.append(q_clean)

    if name:
        _add(f"{name} updates")
        _add(f"{name} roms")
        _add(f"{name} custom rom")
    if codename:
        _add(codename)
        _add(f"{codename} updates")
        _add(f"{codename} roms")

    return queries
