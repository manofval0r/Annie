import type { DatabaseSync } from "node:sqlite";
import { isUrlAllowed } from "../core/policy.js";
import { sanitiseExternalData } from "../core/sanitise.js";

const AMENITY_TAGS: Readonly<Record<string, [string, string]>> = {
  pharmacy: ["amenity", "pharmacy"],
  cafe: ["amenity", "cafe"],
  library: ["amenity", "library"],
  clinic: ["amenity", "clinic"],
  hospital: ["amenity", "hospital"],
  supermarket: ["shop", "supermarket"],
  restaurant: ["amenity", "restaurant"],
  park: ["leisure", "park"],
  bank: ["amenity", "bank"],
};

function isValidCoord(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

export interface NearbyPlace {
  name: string;
  amenity: string;
  lat: number;
  lon: number;
  mapsUrl: string;
}

/**
 * Finds nearby places around a user's saved place using keyless OpenStreetMap Overpass API.
 * Strictly maps allow-listed names to real OSM key/value tags to prevent Overpass QL injection.
 */
export async function findNearbyPlaces(
  db: DatabaseSync,
  userId: string,
  rawAmenity: string,
  placeLabel?: string,
  signal?: AbortSignal
): Promise<{ summary: string; places: NearbyPlace[] }> {
  const amenity = rawAmenity.toLowerCase().trim();
  const tag = AMENITY_TAGS[amenity];
  if (!tag) {
    return {
      summary: `Supported nearby searches: ${Object.keys(AMENITY_TAGS).join(", ")}.`,
      places: [],
    };
  }

  const label = placeLabel?.toLowerCase().trim();
  const saved = (
    label
      ? db
          .prepare("SELECT label, lat, lon FROM saved_places WHERE user_id = ? AND label = ?")
          .get(userId, label)
      : db
          .prepare("SELECT label, lat, lon FROM saved_places WHERE user_id = ? AND label = 'home'")
          .get(userId)
  ) as { label: string; lat: number; lon: number } | undefined;

  const hasValidSaved = saved && isValidCoord(saved.lat, saved.lon);
  const lat = hasValidSaved ? saved.lat : 38.7223;
  const lon = hasValidSaved ? saved.lon : -9.1393;
  const anchorText = hasValidSaved
    ? saved.label
    : "Lisbon center (default; enable Sandbox to set home/school)";

  const url = "https://overpass-api.de/api/interpreter";
  const check = isUrlAllowed(url);
  if (!check.allowed) throw new Error(`SSRF blocked Overpass: ${check.reason}`);

  const [tagKey, tagVal] = tag;
  const query = `[out:json][timeout:10];nwr(around:1200,${lat},${lon})["${tagKey}"="${tagVal}"];out center 5;`;
  const t = AbortSignal.timeout(8_000);
  const combined = signal ? AbortSignal.any([signal, t]) : t;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "AnnieAgent/1.0 (+https://github.com/manofval0r/Annie)",
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: combined,
      redirect: "manual",
    });
    if (!res.ok) {
      return {
        summary: `Nearby ${amenity} lookup near ${anchorText} is temporarily unavailable (HTTP ${res.status}).`,
        places: [],
      };
    }
    const data = (await res.json()) as {
      elements?: Array<{
        lat?: number;
        lon?: number;
        center?: { lat?: number; lon?: number };
        tags?: { name?: string };
      }>;
    };
    const places: NearbyPlace[] = (data.elements ?? [])
      .map((e) => ({
        lat: e.lat ?? e.center?.lat,
        lon: e.lon ?? e.center?.lon,
        name: e.tags?.name,
      }))
      .filter((e): e is { lat: number; lon: number; name: string | undefined } =>
        typeof e.lat === "number" && typeof e.lon === "number"
      )
      .slice(0, 3)
      .map((e, i) => {
        const cleanName = sanitiseExternalData(e.name || `${amenity} #${i + 1}`).clean.slice(0, 60);
        return {
          name: cleanName || `${amenity} #${i + 1}`,
          amenity,
          lat: e.lat,
          lon: e.lon,
          mapsUrl: `https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lon}#map=17/${e.lat}/${e.lon}`,
        };
      });

    if (places.length === 0) {
      return { summary: `No ${amenity} found within 1.2 km of ${anchorText}.`, places: [] };
    }
    const lines = places.map((p) => `${p.name} (${p.mapsUrl})`).join("; ");
    return { summary: `Nearby ${amenity} near ${anchorText}: ${lines}.`, places };
  } catch (err) {
    if (signal?.aborted) throw err;
    return { summary: `Nearby ${amenity} lookup timed out; try again shortly.`, places: [] };
  }
}
