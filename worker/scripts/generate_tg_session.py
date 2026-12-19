"""
Run this script locally once to generate a Telethon StringSession
for TELEGRAM_SESSION_STRING (used in worker/.env and GitHub Secrets).
"""
from telethon.sync import TelegramClient
from telethon.sessions import StringSession


def main():
    api_id = int(input("Enter TELEGRAM_API_ID (from https://my.telegram.org): ").strip())
    api_hash = input("Enter TELEGRAM_API_HASH: ").strip()

    with TelegramClient(StringSession(), api_id, api_hash) as client:
        session_str = client.session.save()
        print("\n=== COPY THIS INTO TELEGRAM_SESSION_STRING (KEEP SECRET!) ===")
        print(session_str)
        print("=============================================================\n")


if __name__ == "__main__":
    main()
