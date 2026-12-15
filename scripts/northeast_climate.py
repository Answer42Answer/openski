"""Cache representative DJF climate for offline weather. No current observations."""
import json
from pathlib import Path
import requests
import numpy as np
from northeast_sources import cfg, raw

URL = "https://archive-api.open-meteo.com/v1/archive"
if __name__ == "__main__":
    for year in (2023, 2024, 2025):
        file = raw / f"winter-seamless-{year}.json"
        if file.exists():
            continue
        response = requests.get(
            URL,
            params={
                "latitude": ",".join(str(lat) for _, lat, _ in cfg.values()),
                "longitude": ",".join(str(lon) for lon, _, _ in cfg.values()),
                "start_date": f"{year}-12-01",
                "end_date": f"{year+1}-02-28",
                "timezone": "Asia/Shanghai",
                "models": "era5_seamless",
                "daily": "temperature_2m_mean,relative_humidity_2m_mean,wind_speed_10m_mean,apparent_temperature_mean,surface_pressure_mean,wind_direction_10m_dominant",
            },
            timeout=60,
        )
        response.raise_for_status()
        records = response.json()
        assert len(records) == len(cfg)
        out = {}
        for k, site in zip(cfg, records):
            lon, lat, _ = cfg[k]
            assert abs(site["latitude"] - lat) < 0.25 and abs(site["longitude"] - lon) < 0.25
            out[k] = site["daily"]
        file.write_text(json.dumps(out))
        print(file, flush=True)


def climate(k):
    winters = [
        json.loads((raw / f"winter-seamless-{y}.json").read_text())[k] for y in (2023, 2024, 2025)
    ]

    def mean(field):
        x = np.array([w[field] for w in winters], float)
        assert np.isfinite(x).all() and x.shape == (3, 90)
        return round(x.mean().item(), 1)

    theta = np.radians([w["wind_direction_10m_dominant"] for w in winters])
    direction = np.degrees(np.arctan2(np.sin(theta).mean(), np.cos(theta).mean()))
    return dict(
        typicalTempC=mean("temperature_2m_mean"),
        typicalHumidityPct=mean("relative_humidity_2m_mean"),
        winterWeather=dict(
            windKmh=mean("wind_speed_10m_mean"),
            feelsLikeC=mean("apparent_temperature_mean"),
            pressureHpa=mean("surface_pressure_mean"),
            windDirDeg=round(direction) % 360,
        ),
    )
