from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = ""

    # Telegram MTProto
    telegram_api_id: int | None = None
    telegram_api_hash: str = ""
    telegram_session_string: str = ""
    telegram_max_messages_per_source: int = 30
    telegram_delay_seconds: float = 2.5

    # AI APIs
    gemini_api_key: str = ""
    groq_api_key: str = ""

    # GitHub
    github_token: str = ""

    # Notifications
    resend_api_key: str = ""
    resend_from_email: str = "ROMRadar <alerts@romradar.dev>"
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:admin@romradar.dev"
    site_url: str = "http://localhost:3000"

    # Execution
    dry_run: bool = False

    # Cloudflare R2 (public screenshot cache)
    r2_endpoint: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_public_bucket: str = ""
    r2_public_base_url: str = ""


settings = Settings()
