---
name: open-meteo-weather
description: Free, no-auth weather forecast via Open-Meteo
when_to_use: When the orchestrator wants per-day weather to annotate itinerary days.
requires_env: []
kind: runtime
---

# Open-Meteo daily forecast

Wraps `https://api.open-meteo.com/v1/forecast`. No auth.

## Inputs / outputs

`getForecast({ lat, lng, days }) -> DailyForecast[]`

```ts
interface DailyForecast {
  date: string;        // YYYY-MM-DD
  high: number;        // °C
  low: number;         // °C
  precipitationProbability: number; // %
  weatherCode: number; // WMO code
  condition: string;   // English label from WMO code
}
```

## Critical input validation

`lat` and `lng` MUST be checked with `Number.isFinite()` before constructing the URL.
If either is NaN/undefined/Infinity, **throw** a clear error rather than letting Open-Meteo
respond with an opaque HTTP 400:

```
throw new Error(`getForecast called with invalid coords: lat=${lat} lng=${lng}`)
```

On any non-OK HTTP response, throw with the response body included so callers see the
actual reason, not just the status code:

```
throw new Error(`Open-Meteo forecast failed: ${res.status} ${res.body}`)
```

## Weathercode legend (WMO 4677, abbreviated)

- 0: Clear
- 1–3: Mainly clear / Partly cloudy / Overcast
- 45/48: Fog
- 51/53/55: Drizzle
- 61/63/65: Rain
- 71/73/75: Snow
- 80/81/82: Rain showers
- 95: Thunderstorm
