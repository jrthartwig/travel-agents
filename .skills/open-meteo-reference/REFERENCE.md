# Open-Meteo Forecast API — distilled reference

Source: https://open-meteo.com/en/docs

## 1. Base URL & auth

```
https://api.open-meteo.com/v1/forecast
```

**No auth.** No API key. No headers required. Free for non-commercial use; commercial uses
should switch to the paid endpoint, but for a demo this is fine.

## 2. Required query parameters

| param | example | notes |
|---|---|---|
| `latitude` | `59.33` | decimal degrees |
| `longitude` | `18.06` | decimal degrees |

## 3. Useful query parameters

| param | example | notes |
|---|---|---|
| `daily` | `temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode` | comma-separated daily variables |
| `hourly` | `temperature_2m,precipitation` | comma-separated hourly variables |
| `forecast_days` | `7` | 1–16 |
| `timezone` | `auto` | `auto` derives from lat/lng |
| `temperature_unit` | `celsius` (default) or `fahrenheit` | |
| `precipitation_unit` | `mm` (default) or `inch` | |

## 4. Response shape (daily)

```json
{
  "latitude": 59.33,
  "longitude": 18.06,
  "timezone": "Europe/Stockholm",
  "daily_units": { "temperature_2m_max": "°C", "weathercode": "wmo code" },
  "daily": {
    "time": ["2026-06-01", "2026-06-02"],
    "temperature_2m_max": [18.1, 17.4],
    "temperature_2m_min": [9.2, 8.7],
    "precipitation_probability_max": [10, 30],
    "weathercode": [3, 61]
  }
}
```

All daily arrays are aligned by index.

## 5. WMO weather code (4677) — minimal legend

| code | meaning |
|---|---|
| 0 | Clear |
| 1 | Mainly clear |
| 2 | Partly cloudy |
| 3 | Overcast |
| 45/48 | Fog / Depositing rime fog |
| 51/53/55 | Drizzle (light/moderate/dense) |
| 61/63/65 | Rain (light/moderate/heavy) |
| 71/73/75 | Snow (light/moderate/heavy) |
| 80/81/82 | Rain showers (slight/moderate/violent) |
| 95 | Thunderstorm |
| 96/99 | Thunderstorm with slight/heavy hail |

## 6. Worked examples

### Stockholm, 3-day daily forecast

```bash
curl -s 'https://api.open-meteo.com/v1/forecast?latitude=59.33&longitude=18.06&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode&forecast_days=3&timezone=auto'
```

### Tokyo, with auto timezone

```bash
curl -s 'https://api.open-meteo.com/v1/forecast?latitude=35.68&longitude=139.69&daily=temperature_2m_max,weathercode&forecast_days=5&timezone=auto'
```

## 7. Gotchas

- A non-numeric `latitude`/`longitude` returns **HTTP 400** with a JSON error body that is
  easy to miss. Always validate `Number.isFinite()` before the call, and always include
  the response body when throwing.
- Without `timezone=auto`, `daily.time` is UTC midnight, which can mis-align days for the
  user's local clock.
- `forecast_days` >16 is rejected.
- No rate limits documented for free use, but be polite — cache.
