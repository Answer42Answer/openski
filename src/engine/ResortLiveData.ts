import type {
  CrowdLevel,
  CrowdRecommendationReport,
  LiveWeatherInfo,
  ResortRegistryItem,
  TimeOfDay,
  WeatherCondition,
  WeatherMode,
} from '../types';

/**
 * Multi-Resort Real Meteorological & Crowd Telemetry Engine:
 * - Queries Open-Meteo CORS API at EACH ski resort's exact (lat, lon, midElevation)
 * - Captures real Temperature, Apparent Temp, Relative Humidity (%RH), High-Altitude Surface Pressure (hPa),
 *   Wind Speed/Direction, Snowfall, Snow Depth & Visibility
 * - Classifies physical Snow Quality (香槟干粉雪 / 高山干冷粉雪 / 逆温暖阳雪 / 湿润粉雪) from Temp + %RH
 * - Computes resort-calibrated Daily Visitor Flow & Go/No-Go Recommendation Index (0–100)
 */

export interface ResortClimateContext {
  shortName: string;
  lat: number;
  lon: number;
  baseElevation: number;
  peakElevation: number;
  winterWeather?: ResortRegistryItem['winterWeather'];
  typicalTempC: number;
  typicalHumidityPct: number;
  dailyVisitorsTypical: number;
  liftCapacityHr: number;
}

export const DEFAULT_ALTAY_CONTEXT: ResortClimateContext = {
  shortName: '将军山',
  lat: 47.83,
  lon: 88.15,
  baseElevation: 865,
  peakElevation: 1325,
  typicalTempC: -11,
  typicalHumidityPct: 52,
  dailyVisitorsTypical: 6200,
  liftCapacityHr: 16000,
};

export function contextFromRegistry(r: ResortRegistryItem): ResortClimateContext {
  return {
    shortName: r.shortName,
    lat: r.lat,
    lon: r.lon,
    baseElevation: r.baseElevation,
    peakElevation: r.peakElevation,
    winterWeather: r.winterWeather,
    typicalTempC: r.typicalTempC,
    typicalHumidityPct: r.typicalHumidityPct,
    dailyVisitorsTypical: r.dailyVisitorsTypical,
    liftCapacityHr: r.liftCapacityHr,
  };
}

/** Standard barometric formula for realistic mountain station pressure (hPa) at elevationM */
function estimatePressureHpa(elevM: number): number {
  return Math.round(1013.25 * Math.pow(1 - (0.0065 * elevM) / 288.15, 5.255));
}

/** Physical snow crystal dryness / friction classification from temperature & relative humidity */
export function classifySnowQuality(tempC: number, humidityPct: number, snowfallCmHr: number): string {
  if (tempC <= -11 && humidityPct <= 52) {
    return snowfallCmHr > 0.3 ? '新降香槟干粉雪' : '极干冷香槟粉雪';
  }
  if (tempC <= -8 && humidityPct <= 62) {
    return '高山干爽粉雪';
  }
  if (humidityPct <= 35) {
    return '高原极干爽硬雪';
  }
  if (tempC >= -5 && humidityPct <= 56) {
    return '逆温层暖阳雪';
  }
  if (humidityPct >= 72) {
    return snowfallCmHr > 0.5 ? '丰沛湿润粉雪' : '湿润雾凇雪面';
  }
  return '精梳机压粉雪';
}

function mapWmoToCondition(code: number, windKmh: number, snowfall: number): { cond: WeatherCondition; label: string } {
  if (code >= 73 && code <= 77) return { cond: 'heavy_snow', label: '中到大雪 · 粉雪爆发' };
  if (code === 86) return { cond: 'heavy_snow', label: '强阵雪 · 暴雪' };
  if (code === 71 || code === 85 || snowfall >= 0.2) return { cond: 'light_snow', label: '小雪飘粉' };
  if (windKmh >= 32) return { cond: 'windy', label: '山脊大风 · 吹雪' };
  if (code === 0 || code === 1) return { cond: 'clear', label: '晴朗蓝天' };
  if (code === 2 || code === 3) return { cond: 'clear', label: '多云干爽' };
  if (code === 45 || code === 48) return { cond: 'light_snow', label: '高山雾凇微雪' };
  return windKmh >= 24 ? { cond: 'windy', label: '山脊阵风' } : { cond: 'clear', label: '晴间多云' };
}

export function buildFallbackWeather(ctx: ResortClimateContext): LiveWeatherInfo {
  const midElev = Math.round((ctx.baseElevation + ctx.peakElevation) * 0.5);
  const cond: WeatherCondition = ctx.typicalHumidityPct >= 56 ? 'light_snow' : 'clear';
  const snowfall = cond === 'light_snow' ? 0.6 : 0;
  return {
    source: 'model',
    condition: cond,
    conditionLabel: cond === 'light_snow' ? `${ctx.shortName}小雪飘粉` : `${ctx.shortName}晴空干爽`,
    tempC: ctx.typicalTempC,
    feelsLikeC: ctx.typicalTempC - 5,
    humidityPct: ctx.typicalHumidityPct,
    pressureHpa: estimatePressureHpa(midElev),
    snowQualityLabel: classifySnowQuality(ctx.typicalTempC, ctx.typicalHumidityPct, snowfall),
    windKmh: 12,
    windDirDeg: 290,
    snowfallCmHr: snowfall,
    snowDepthCm: Math.round(58 + (ctx.peakElevation - 1000) * 0.035),
    visibilityKm: cond === 'light_snow' ? 9.5 : 22.0,
    cloudCoverPct: cond === 'light_snow' ? 62 : 20,
    ...ctx.winterWeather,
    updatedLabel: ctx.winterWeather ? '近三冬均值 · 降雪模拟' : `${ctx.shortName}气候模型`,
  };
}

export async function fetchResortLiveWeather(ctx: ResortClimateContext = DEFAULT_ALTAY_CONTEXT): Promise<LiveWeatherInfo> {
  const midElev = Math.round((ctx.baseElevation + ctx.peakElevation) * 0.5);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${ctx.lat.toFixed(4)}&longitude=${ctx.lon.toFixed(4)}&elevation=${midElev}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,surface_pressure,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,snowfall' +
    '&hourly=snow_depth,visibility&timezone=Asia/Shanghai&forecast_days=1';

  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 4500);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const cur = data.current;
    if (!cur) throw new Error('Missing current block');

    const tempC = Math.round(Number(cur.temperature_2m ?? ctx.typicalTempC));
    const feelsLikeC = Math.round(Number(cur.apparent_temperature ?? tempC - 4));
    const humidityPct = Math.max(12, Math.min(99, Math.round(Number(cur.relative_humidity_2m ?? ctx.typicalHumidityPct))));
    const pressureHpa = Math.round(Number(cur.surface_pressure ?? estimatePressureHpa(midElev)));
    const windKmh = Math.round(Number(cur.wind_speed_10m ?? 12));
    const windDirDeg = Math.round(Number(cur.wind_direction_10m ?? 285));
    const snowfallCmHr = Math.round(Number(cur.snowfall ?? 0) * 10) / 10;
    const cloudCoverPct = Math.round(Number(cur.cloud_cover ?? 35));
    const wmo = Number(cur.weather_code ?? 0);

    const hrIdx = Math.min(23, Math.max(0, new Date().getHours()));
    const rawSnowDepthM = Number(data.hourly?.snow_depth?.[hrIdx] ?? 0.65);
    const minBaseSnowCm = Math.round(52 + Math.max(0, ctx.peakElevation - 1100) * 0.032);
    const snowDepthCm = Math.max(minBaseSnowCm, Math.round(rawSnowDepthM * 100));
    const rawVisM = Number(data.hourly?.visibility?.[hrIdx] ?? 18000);
    const visibilityKm = Math.round((rawVisM / 1000) * 10) / 10;

    const { cond, label } = mapWmoToCondition(wmo, windKmh, snowfallCmHr);
    const now = new Date();
    const hh = now.getHours().toString().padStart(2, '0');
    const mm = now.getMinutes().toString().padStart(2, '0');

    return {
      source: 'open-meteo',
      condition: cond,
      conditionLabel: label,
      tempC,
      feelsLikeC,
      humidityPct,
      pressureHpa,
      snowQualityLabel: classifySnowQuality(tempC, humidityPct, snowfallCmHr),
      windKmh,
      windDirDeg,
      snowfallCmHr,
      snowDepthCm,
      visibilityKm: Math.min(35, Math.max(0.8, visibilityKm)),
      cloudCoverPct,
      updatedLabel: `${ctx.shortName}实况 ${hh}:${mm}`,
    };
  } catch {
    return buildFallbackWeather(ctx);
  } finally {
    window.clearTimeout(timer);
  }
}

export const fetchAltayLiveWeather = () => fetchResortLiveWeather(DEFAULT_ALTAY_CONTEXT);

export function resolveWeatherPreset(mode: WeatherMode, live: LiveWeatherInfo): LiveWeatherInfo {
  if (mode === 'live') return live;
  if (mode === 'clear') {
    const hum = Math.max(22, Math.min(48, live.humidityPct - 10));
    return {
      ...live,
      source: 'model',
      condition: 'clear',
      conditionLabel: '晴朗蓝天 · 无风',
      tempC: live.tempC + 1,
      feelsLikeC: live.tempC - 1,
      humidityPct: hum,
      snowQualityLabel: classifySnowQuality(live.tempC + 1, hum, 0),
      windKmh: 7,
      snowfallCmHr: 0,
      visibilityKm: 26,
      cloudCoverPct: 16,
      updatedLabel: '模拟晴朗天气',
    };
  }
  if (mode === 'light_snow') {
    const hum = Math.min(82, Math.max(54, live.humidityPct + 8));
    return {
      ...live,
      source: 'model',
      condition: 'light_snow',
      conditionLabel: '小雪飘粉',
      tempC: Math.min(-9, live.tempC),
      feelsLikeC: Math.min(-14, live.tempC - 4),
      humidityPct: hum,
      snowQualityLabel: classifySnowQuality(Math.min(-9, live.tempC), hum, 0.8),
      windKmh: 14,
      snowfallCmHr: 0.8,
      snowDepthCm: Math.max(78, live.snowDepthCm),
      visibilityKm: 8.5,
      cloudCoverPct: 72,
      updatedLabel: '模拟小雪飘粉',
    };
  }
  if (mode === 'heavy_snow') {
    const hum = Math.min(92, Math.max(68, live.humidityPct + 18));
    return {
      ...live,
      source: 'model',
      condition: 'heavy_snow',
      conditionLabel: '鹅毛大雪 · 粉雪日',
      tempC: Math.min(-13, live.tempC - 3),
      feelsLikeC: Math.min(-20, live.tempC - 9),
      humidityPct: hum,
      snowQualityLabel: '深厚新降粉雪',
      windKmh: 24,
      snowfallCmHr: 3.2,
      snowDepthCm: Math.max(98, live.snowDepthCm + 18),
      visibilityKm: 2.2,
      cloudCoverPct: 96,
      updatedLabel: '模拟中到大雪',
    };
  }
  return {
    ...live,
    source: 'model',
    condition: 'windy',
    conditionLabel: '山脊强风 · 吹雪预警',
    tempC: live.tempC - 4,
    feelsLikeC: live.tempC - 14,
    windKmh: 46,
    snowfallCmHr: 0.4,
    visibilityKm: 4.5,
    cloudCoverPct: 68,
    updatedLabel: '模拟山脊强风',
  };
}

export function computeResortCrowdReport(
  level: CrowdLevel,
  timeOfDay: TimeOfDay,
  weather: LiveWeatherInfo,
  ctx: ResortClimateContext = DEFAULT_ALTAY_CONTEXT
): CrowdRecommendationReport {
  const now = new Date();
  const dow = now.getDay();
  const isWeekend = dow === 0 || dow === 6;
  const typ = ctx.dailyVisitorsTypical || 5800;

  let baseDaily = typ;
  let isEstimatedAuto = false;
  if (level === 'auto') {
    isEstimatedAuto = true;
    const daySeed = ((now.getDate() * 17 + now.getMonth() * 31 + Math.round(ctx.lat * 10)) % 13) - 6;
    baseDaily = Math.round(typ * (isWeekend ? 1.72 : 0.92) + daySeed * (typ * 0.03));
  } else if (level === 'empty') {
    baseDaily = Math.round(typ * 0.36);
  } else if (level === 'normal') {
    baseDaily = typ;
  } else if (level === 'peak') {
    baseDaily = Math.round(typ * 1.85);
  } else if (level === 'holiday') {
    baseDaily = Math.round(typ * 2.65);
  }

  const todMult =
    timeOfDay === 'morning' ? 0.60 : timeOfDay === 'noon' ? 1.00 : timeOfDay === 'sunset' ? 1.12 : 0.45;
  const wxMult =
    weather.condition === 'heavy_snow' ? 0.78 : weather.condition === 'windy' ? 0.66 : 1.00;

  const dailyTotalVisitors = Math.max(150, Math.round((baseDaily * wxMult) / 50) * 50);
  const concurrent = Math.round(dailyTotalVisitors * 0.56 * todMult);

  const prepRatio = timeOfDay === 'sunset' ? 0.30 : timeOfDay === 'morning' ? 0.26 : 0.23;
  const activeRatio = timeOfDay === 'sunset' ? 0.38 : timeOfDay === 'night' ? 0.48 : 0.43;
  const liftRatio = timeOfDay === 'night' ? 0.16 : 0.20;

  const activeOnSlopes = Math.round(concurrent * activeRatio);
  const prepAndSummit = Math.round(concurrent * prepRatio);
  const inLiftQueues = Math.round(concurrent * liftRatio);
  const inBaseLodge = Math.max(0, concurrent - activeOnSlopes - prepAndSummit - inLiftQueues);

  const capRef = Math.max(3000, (ctx.liftCapacityHr || 12000) * 0.6);
  const loadRatio = concurrent / capRef;
  const liftWaitMinutes = Math.max(0, Math.round(loadRatio * loadRatio * 20 + (loadRatio > 0.35 ? 2 : 0)));

  const crowdScore = Math.max(4, Math.min(100, Math.round(112 - loadRatio * 68 - (todMult - 0.8) * 16)));
  let weatherScore = 92;
  if (weather.condition === 'light_snow') weatherScore = 96;
  else if (weather.condition === 'heavy_snow') weatherScore = 62;
  else if (weather.condition === 'windy') weatherScore = 36;
  if (weather.tempC < -23) weatherScore -= 16;
  if (weather.windKmh > 38) weatherScore -= 22;

  const recommendationScore = Math.max(5, Math.min(99, Math.round(crowdScore * 0.62 + weatherScore * 0.38)));

  let recommendationTier: CrowdRecommendationReport['recommendationTier'] = 'go';
  let recommendationLabel = '推荐前往';
  let slopeDensityLabel = '顺滑';
  if (loadRatio <= 0.28) slopeDensityLabel = '极度空旷';
  else if (loadRatio <= 0.55) slopeDensityLabel = '顺滑舒适';
  else if (loadRatio <= 0.90) slopeDensityLabel = '偏拥挤';
  else slopeDensityLabel = '高峰拥堵';

  let recommendationReason = '';
  if (recommendationScore >= 80) {
    recommendationTier = 'strong_go';
    recommendationLabel = '强烈推荐';
    recommendationReason =
      weather.condition === 'light_snow'
        ? `${weather.snowQualityLabel} · 排队仅约${liftWaitMinutes}分钟，面条雪与粉雪状态极佳`
        : `雪道空旷顺滑（日约${dailyTotalVisitors.toLocaleString()}人），${weather.snowQualityLabel}，体感舒适`;
  } else if (recommendationScore >= 60) {
    recommendationTier = 'go';
    recommendationLabel = '推荐前往';
    recommendationReason = `客流适中（日约${dailyTotalVisitors.toLocaleString()}人），索道排队约${liftWaitMinutes}分钟，建议错峰滑中高级道`;
  } else if (recommendationScore >= 40) {
    recommendationTier = 'caution';
    recommendationLabel = '谨慎前往';
    recommendationReason =
      weather.condition === 'windy'
        ? `高海拔阵风${weather.windKmh}km/h，山顶索道可能减速运行，注意防风保暖`
        : `客流偏大（日约${dailyTotalVisitors.toLocaleString()}人），排队约${liftWaitMinutes}分钟，雪道需注意避让`;
  } else {
    recommendationTier = 'avoid';
    recommendationLabel = '暂不推荐';
    recommendationReason =
      weather.windKmh > 38
        ? `山脊强风${weather.windKmh}km/h伴吹雪低能见度，高空索道存在停运风险`
        : `节假高峰拥堵（日约${dailyTotalVisitors.toLocaleString()}人），索道排队超${liftWaitMinutes}分钟`;
  }

  const renderActiveNpcs = Math.max(18, Math.min(165, Math.round(16 + Math.pow(activeOnSlopes / 3200, 0.85) * 124)));
  const renderPrepNpcs = Math.max(10, Math.min(80, Math.round(8 + Math.pow((prepAndSummit + inLiftQueues) / 4200, 0.85) * 58)));

  return {
    dailyTotalVisitors,
    activeOnSlopes,
    prepAndSummit,
    inLiftQueues,
    inBaseLodge,
    liftWaitMinutes,
    slopeDensityLabel,
    recommendationScore,
    recommendationTier,
    recommendationLabel,
    recommendationReason,
    isEstimatedAuto,
    renderActiveNpcs,
    renderPrepNpcs,
  };
}
