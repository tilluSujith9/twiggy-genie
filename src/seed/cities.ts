export const CITY_CENTRES: Record<string, { lat: number; lng: number }> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  pune: { lat: 18.5204, lng: 73.8567 },
};

const ALIASES: Record<string, string> = { bangalore: "bengaluru", bombay: "mumbai", "new delhi": "delhi", madras: "chennai" };

export function normaliseCity(city: string): string {
  const c = city.trim().toLowerCase();
  return ALIASES[c] ?? c;
}
