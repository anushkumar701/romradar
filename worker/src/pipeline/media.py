import hashlib
import io
import logging
import httpx

from src.config import settings

logger = logging.getLogger(__name__)


async def cache_screenshots_to_r2(urls: list[str], prefix: str = "screenshots") -> list[str]:
    """
    Downloads up to 6 screenshots, converts them to WebP (max 1080px, quality=75),
    uploads to Cloudflare R2, and returns the R2 public URLs (falling back to the
    original URL if R2 is not configured or any step fails). Never raises.
    """
    if not urls:
        return []

    selected = urls[:6]
    if not (
        settings.r2_endpoint
        and settings.r2_access_key_id
        and settings.r2_secret_access_key
        and settings.r2_public_bucket
        and settings.r2_public_base_url
    ):
        return selected

    try:
        import boto3
        from PIL import Image
    except Exception as e:
        logger.warning("Pillow/boto3 unavailable for R2 screenshot caching: %s", e)
        return selected

    try:
        s3 = boto3.client(
            "s3",
            endpoint_url=settings.r2_endpoint,
            aws_access_key_id=settings.r2_access_key_id,
            aws_secret_access_key=settings.r2_secret_access_key,
            region_name="auto",
        )
    except Exception as e:
        logger.warning("R2 client init failed: %s", e)
        return selected

    base_url = settings.r2_public_base_url.rstrip("/")
    results: list[str] = []
    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        for orig_url in selected:
            if orig_url.startswith(base_url):
                results.append(orig_url)
                continue
            try:
                resp = await client.get(orig_url, headers={"User-Agent": "ROMRadar-Media/1.0"})
                if resp.status_code >= 400 or not resp.content:
                    results.append(orig_url)
                    continue

                img = Image.open(io.BytesIO(resp.content)).convert("RGB")
                img.thumbnail((1080, 1080), Image.Resampling.LANCZOS)
                buf = io.BytesIO()
                img.save(buf, format="WEBP", quality=75, method=6)
                buf.seek(0)

                digest = hashlib.sha256(orig_url.encode("utf-8")).hexdigest()[:24]
                key = f"{prefix}/{digest}.webp"
                s3.put_object(
                    Bucket=settings.r2_public_bucket,
                    Key=key,
                    Body=buf.getvalue(),
                    ContentType="image/webp",
                    CacheControl="public, max-age=31536000, immutable",
                )
                results.append(f"{base_url}/{key}")
            except Exception as e:
                logger.warning("Screenshot R2 cache failed for %s: %s", orig_url, e)
                results.append(orig_url)

    return results
