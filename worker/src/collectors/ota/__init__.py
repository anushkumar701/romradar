from src.collectors.ota_json import collect_ota_json
from src.collectors.grapheneos import collect_grapheneos
from src.collectors.ota.lineageos import collect_lineageos
from src.collectors.ota.crdroid import collect_crdroid
from src.collectors.ota.evox import collect_evox
from src.collectors.ota.infinityx import collect_infinityx


async def collect_ota_source(source: dict):
    url = (source.get("url") or "").lower()
    if "releases.grapheneos.org" in url:
        return await collect_grapheneos(source)
    if "download.lineageos.org/api/v2" in url:
        return await collect_lineageos(source)
    if "crdroidandroid" in url:
        return await collect_crdroid(source)
    if "evolution-x" in url:
        return await collect_evox(source)
    if "projectinfinity-x/official_devices" in url:
        return await collect_infinityx(source)
    return await collect_ota_json(source)
