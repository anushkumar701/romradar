# Contributing to ROMRadar

Thank you for helping expand ROMRadar!

## Adding a New Device or ROM Source

The device and source catalog lives in `data/devices.yml` and is validated on every pull request by `.github/workflows/ci.yml`.

1. Edit `data/devices.yml` and add your device entry under `devices:`:
   ```yaml
   - brand: POCO
     name: POCO F6
     codename: peridot
     aliases: []
     marketing_names: ["POCO F6", "Redmi Turbo 3"]
     sources:
       - type: ota_json
         name: LineageOS Official API v2 (peridot)
         url: https://download.lineageos.org/api/v2/devices/peridot/builds
   ```
2. Validate locally before committing:
   ```bash
   cd worker
   ./.venv/bin/python -m src.sync_devices --validate-only
   ./.venv/bin/python -m pytest -v
   ```
3. Open a pull request. Never commit secrets, `.env` files, or Telegram `.session` files.
