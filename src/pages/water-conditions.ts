import { numberByName, WEATHERS, type WeatherNumber, WIND_DIRECTIONS } from '../codes.js';
import type { PageDocument } from '../page-document.js';
import { toFloat, toInt } from '../text.js';

export interface WaterConditions {
  wind_speed_source: string | null;
  /** In metres per second. */
  wind_speed: number | null;
  /** The page shows an icon only, so this is the name of the direction, not a printed text. */
  wind_direction_number_source: string | null;
  wind_direction_number: number | null;
  wave_height_source: string | null;
  /** In centimetres. */
  wave_height: number | null;
  weather_number_source: string | null;
  weather_number: WeatherNumber | null;
  air_temperature_source: string | null;
  /** In degrees Celsius. */
  air_temperature: number | null;
  water_temperature_source: string | null;
  /** In degrees Celsius. */
  water_temperature: number | null;
}

/** Reads the panel the preview and the result page have in common. */
export function parseWaterConditions(page: PageDocument, panel: string): WaterConditions {
  const airTemperature = page.text(`${panel}/div[1]/div/span[2]`);
  const weather = page.text(`${panel}/div[2]/div/span`);
  const windSpeed = page.text(`${panel}/div[3]/div/span[2]`);
  const windIcon = page.className(`${panel}/div[4]/p`);
  const waterTemperature = page.text(`${panel}/div[5]/div/span[2]`);
  const waveHeight = page.text(`${panel}/div[6]/div/span[2]`);

  const windDirectionNumber = toInt(/is-wind(\d+)/.exec(windIcon ?? '')?.[1] ?? null);
  const windDirection = WIND_DIRECTIONS.find(({ number }) => number === windDirectionNumber);

  return {
    wind_speed_source: windSpeed,
    wind_speed: toInt(windSpeed),
    wind_direction_number_source: windDirection?.name ?? null,
    wind_direction_number: windDirectionNumber,
    wave_height_source: waveHeight,
    wave_height: toInt(waveHeight),
    weather_number_source: weather,
    weather_number: numberByName(WEATHERS, weather),
    air_temperature_source: airTemperature,
    air_temperature: toFloat(airTemperature),
    water_temperature_source: waterTemperature,
    water_temperature: toFloat(waterTemperature),
  };
}
