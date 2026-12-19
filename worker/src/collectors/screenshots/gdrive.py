import json
import os
import re
import httpx


async def resolve_gdrive_folder(url: str) -> list[str]:
    api_key = os.environ.get("DRIVE_API_KEY")
    if not api_key:
        return []
    m = re.search(r"/folders/([a-zA-Z0-9_-]+)", url)
    if not m:
        return []
    folder_id = m.group(1)
    api_url = (
        "https://www.googleapis.com/drive/v3/files"
        f"?q='{folder_id}'+in+parents+and+mimeType+contains+'image/'&fields=files(id,name)&key={api_key}"
    )
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(api_url)
            if resp.status_code != 200:
                return []
            data = json.loads(resp.text)
            return [
                f"https://lh3.googleusercontent.com/d/{f['id']}"
                for f in (data.get("files") or [])[:8]
                if f.get("id")
            ]
    except Exception:
        return []
