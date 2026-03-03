import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/**
 * Bait of the Day (Sweden) — enhanced version
 *
 * ✅ Hour-by-hour weather (Open‑Meteo)
 * ✅ Fishing window selector (Now / Morning / Midday / Evening / Night)
 * ✅ Moon phase computed locally
 * ✅ Water type toggle (Inland freshwater vs Coast/Sea)
 * ✅ Species-specific setups (type + size + color guidance)
 * ✅ List of 20 common fish in Sweden (EN + SV)
 *
 * APIs:
 * - Geocoding: https://geocoding-api.open-meteo.com/
 * - Forecast:   https://api.open-meteo.com/
 */

// ---------------- Moon phase (deterministic approximation) ----------------
function moonAgeDays(date = new Date()) {
  const ref = Date.UTC(2000, 0, 6, 18, 14, 0); // reference new moon
  const synodic = 29.530588853;
  const daysSince = (date.getTime() - ref) / 86400000;
  return ((daysSince % synodic) + synodic) % synodic;
}

function moonPhaseName(age) {
  const synodic = 29.530588853;
  const frac = age / synodic;
  const i = Math.floor(frac * 8 + 0.5) % 8;
  return [
    "New Moon",
    "Waxing Crescent",
    "First Quarter",
    "Waxing Gibbous",
    "Full Moon",
    "Waning Gibbous",
    "Last Quarter",
    "Waning Crescent",
  ][i];
}

function moonIllumination(age) {
  const synodic = 29.530588853;
  const phase = (2 * Math.PI * age) / synodic;
  return (1 - Math.cos(phase)) / 2; // 0=new, 1=full
}

// ---------------- Fish list (20 common in Sweden) ----------------
const SWEDEN_COMMON_FISH_20 = [
  { en: "European perch", sv: "Abborre", habitat: ["inland", "coast"] },
  { en: "Northern pike", sv: "Gädda", habitat: ["inland", "coast"] },
  { en: "Zander (pike-perch)", sv: "Gös", habitat: ["inland", "coast"] },
  { en: "Roach", sv: "Mört", habitat: ["inland"] },
  { en: "Common bream", sv: "Braxen", habitat: ["inland"] },
  { en: "Rudd", sv: "Sarv", habitat: ["inland"] },
  { en: "Ide", sv: "Id", habitat: ["inland"] },
  { en: "Common dace", sv: "Stäm", habitat: ["inland"] },
  { en: "Tench", sv: "Sutare", habitat: ["inland"] },
  { en: "Ruffe", sv: "Gärs", habitat: ["inland"] },
  { en: "Bleak", sv: "Löja", habitat: ["inland"] },
  { en: "White bream", sv: "Björkna", habitat: ["inland"] },
  { en: "Vendace", sv: "Siklöja", habitat: ["inland"] },
  { en: "European whitefish", sv: "Sik", habitat: ["inland", "coast"] },
  { en: "European smelt", sv: "Nors", habitat: ["coast", "inland"] },
  { en: "Burbot", sv: "Lake", habitat: ["inland"] },
  { en: "Brown trout", sv: "Öring", habitat: ["inland"] },
  { en: "Sea trout", sv: "Havsöring", habitat: ["coast"] },
  { en: "Atlantic salmon", sv: "Lax", habitat: ["coast"] },
  { en: "Baltic/Atlantic herring", sv: "Sill / Strömming", habitat: ["coast"] },
];

// Simple profiles so we can make species-specific recommendations.
const FISH_PROFILES = {
  "European perch": {
    group: "predator_light",
    notes: "Jigs, small crankbaits, spinners. Often near structure." ,
  },
  "Northern pike": {
    group: "predator_heavy",
    notes: "Big profile, flash, steady vibration. Weed edges and bays.",
  },
  "Zander (pike-perch)": {
    group: "predator_bottom",
    notes: "Soft plastics close to bottom; excellent in low light.",
  },
  Roach: { group: "coarse", notes: "Maggots, bread, worms; light rigs." },
  "Common bream": { group: "coarse", notes: "Worms/corn; groundbait helps." },
  Rudd: { group: "coarse_surface", notes: "Bread/insects; can feed near surface." },
  Ide: { group: "coarse_mixed", notes: "Worms and small spinners; rivers/lakes." },
  "Common dace": { group: "coarse_river", notes: "Tiny hooks, maggots; small spinners." },
  Tench: { group: "coarse_tench", notes: "Corn/worm/pellets; dawn/dusk edges." },
  Ruffe: { group: "coarse_bottom", notes: "Worm pieces; near bottom." },
  Bleak: { group: "coarse_mid", notes: "Tiny hooks; midwater." },
  "White bream": { group: "coarse", notes: "Worms/corn; feeder rigs." },
  Vendace: { group: "salmonid_lake", notes: "Small lures/flies; local rules apply." },
  "European whitefish": { group: "salmonid_lake", notes: "Small spoons/flies; can be selective." },
  "European smelt": { group: "marine_small", notes: "Small jigs; often used as baitfish." },
  Burbot: { group: "bottom_night", notes: "Cold water, often after dark; deadbait/worms." },
  "Brown trout": { group: "salmonid_river", notes: "Spinners, spoons, nymphs/dry flies." },
  "Sea trout": { group: "salmonid_coast", notes: "Coastal flies and small spoons; low light is strong." },
  "Atlantic salmon": { group: "salmonid_coast", notes: "Flies/spinners; rules/permits often required." },
  "Baltic/Atlantic herring": { group: "marine_school", notes: "Sabiki-style rigs; small shiny hooks." },
};

// ---------------- Bait & color system ----------------
const COLOR_SYSTEM = {
  natural: {
    name: "Natural",
    examples: ["silver/white", "perch", "roach", "smelt", "brown/olive"],
  },
  contrast: {
    name: "Contrast",
    examples: ["black", "dark purple", "motor oil", "two-tone"],
  },
  bright: {
    name: "Bright",
    examples: ["chartreuse", "firetiger", "pink/orange"],
  },
  uv: {
    name: "UV/Glow",
    examples: ["UV perch", "glow white", "glow chartreuse"],
  },
};

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function weatherSignals({ tempC, wind, precip, cloud }) {
  const cold = clamp((12 - tempC) / 12, 0, 1);
  const warm = clamp((tempC - 12) / 12, 0, 1);
  const windy = clamp(wind / 10, 0, 1);
  const wet = clamp(precip / 2, 0, 1); // hourly mm; 2mm/hr is quite wet
  const overcast = clamp(cloud / 100, 0, 1);
  return { cold, warm, windy, wet, overcast };
}

function pickColorKey({ overcast, wet, moonIllum }) {
  // rough: clarity proxy via rain, and light proxy via cloud+moon
  const lowLight = clamp(0.65 * overcast + 0.35 * (1 - moonIllum), 0, 1);
  const lowClarity = wet > 0.35 ? 1 : wet > 0.15 ? 0.6 : 0.2;

  if (lowClarity > 0.7) return "bright";
  if (lowLight > 0.7) return "contrast";
  if (lowLight < 0.35 && lowClarity < 0.35) return "natural";
  return "uv";
}

function buildSpeciesSetups({ fishEn, waterType, tempC, wind, precip, cloud, moonIllum }) {
  const prof = FISH_PROFILES[fishEn] ?? { group: "predator_light", notes: "" };
  const s = weatherSignals({ tempC, wind, precip, cloud });
  const colorKey = pickColorKey({ overcast: s.overcast, wet: s.wet, moonIllum });
  const color = COLOR_SYSTEM[colorKey];

  const lowLight = clamp(0.65 * s.overcast + 0.35 * (1 - moonIllum), 0, 1);
  const bright = 1 - lowLight;

  // Global guidance strings
  const why = [];
  if (s.cold > 0.55) why.push("Cold water window: slow down and keep the bait in the strike zone longer.");
  if (s.warm > 0.55) why.push("Warm window: fish often roam and chase—cover water.");
  if (s.windy > 0.5) why.push("Wind: add vibration/flash and fish wind-blown banks/points.");
  if (s.wet > 0.25) why.push("Rain/runoff risk: visibility can drop—use brighter/contrasty options.");
  if (lowLight > 0.55) why.push("Low light: silhouettes + vibration are usually strong.");
  if (bright > 0.6) why.push("Bright conditions: natural colors and finesse often outperform.");

  // Water-type nuance
  if (waterType === "coast") {
    why.push("Coast/sea: current and waves matter—use weight to hold depth and keep contact.");
  } else {
    why.push("Inland: focus on structure (weed edges, drop-offs, inflows/outflows)." );
  }

  const setups = [];

  // Helper to push a setup
  function addSetup({ title, lure, size, colorTip, retrieve, when }) {
    setups.push({ title, lure, size, colorTip, retrieve, when });
  }

  // Species-specific logic
  switch (prof.group) {
    case "predator_heavy": {
      // Pike
      const slow = s.cold > 0.55;
      addSetup({
        title: "Swimbait / soft plastic",
        lure: "Paddle-tail or shad body",
        size: slow ? "12–18 cm" : "15–25 cm",
        colorTip: `${color.name}: ${color.examples.join(", ")}`,
        retrieve: slow ? "Slow roll with pauses; let it hang over weeds." : "Steady retrieve; vary speed on turns.",
        when: "Best around bays, weed edges, and wind-blown shorelines.",
      });
      addSetup({
        title: "Spinnerbait / bucktail",
        lure: "Big blades for thump",
        size: "20–40 g",
        colorTip: lowLight > 0.55 ? "Contrast or Bright blades" : "Natural/metallic flash",
        retrieve: "Slow enough to feel the blades; bump into cover.",
        when: "Great in wind and stained water.",
      });
      addSetup({
        title: "Spoon",
        lure: "Classic pike spoon",
        size: "18–35 g",
        colorTip: bright > 0.6 ? "Silver/copper" : "Gold/bright patterns",
        retrieve: "Steady with occasional flutter drop.",
        when: "Search tool over flats and along reed lines.",
      });
      break;
    }

    case "predator_bottom": {
      // Zander
      const slow = s.cold > 0.45;
      addSetup({
        title: "Jig + soft plastic",
        lure: "Paddle-tail / curl-tail",
        size: "7–12 cm",
        colorTip: `${color.name}: ${color.examples.join(", ")}`,
        retrieve: slow ? "Short hops + long pauses; keep contact with bottom." : "Hop and swim; keep it near bottom.",
        when: "Best at dusk/dawn/night; fish drop-offs and deep edges.",
      });
      addSetup({
        title: "Blade bait / lipless",
        lure: "Vibration lure",
        size: "10–20 g",
        colorTip: lowLight > 0.55 ? "Dark/UV" : "Natural metallic",
        retrieve: "Lift-fall on bottom; feel the vibration on lift.",
        when: "Good when fish are spread and you need reaction bites.",
      });
      addSetup({
        title: "Suspending jerkbait (if shallow)",
        lure: "Narrow minnow profile",
        size: "8–12 cm",
        colorTip: bright > 0.6 ? "Natural" : "UV/contrast",
        retrieve: "Twitch-twitch… long pause.",
        when: "Shallow evening bites near rocks/points.",
      });
      break;
    }

    case "predator_light": {
      // Perch
      const slow = s.cold > 0.55;
      addSetup({
        title: "Micro jig",
        lure: "Small jig + soft bait",
        size: slow ? "2–5 cm" : "3–7 cm",
        colorTip: `${color.name}: ${color.examples.join(", ")}`,
        retrieve: slow ? "Tiny hops, dead-sticks; vertical if possible." : "Swim + hop along edges.",
        when: "Structure: docks, rocks, weed edges.",
      });
      addSetup({
        title: "Inline spinner",
        lure: "Mepps-style spinner",
        size: "#0–#3",
        colorTip: s.windy > 0.5 ? "More flash (silver/gold)" : "Natural/bronze",
        retrieve: "Steady; speed up briefly to trigger.",
        when: "Search shallow areas quickly.",
      });
      addSetup({
        title: "Small crankbait",
        lure: "Shallow/medium diver",
        size: "4–7 cm",
        colorTip: bright > 0.6 ? "Natural baitfish" : "UV/contrast belly",
        retrieve: "Bump cover; pause after deflections.",
        when: "Windy banks and rocky points.",
      });
      break;
    }

    case "salmonid_coast": {
      // Sea trout / salmon (coast)
      addSetup({
        title: "Coastal spoon",
        lure: "Slim spoon",
        size: "12–25 g",
        colorTip: bright > 0.6 ? "Silver/blue" : "Copper/gold + contrast",
        retrieve: "Medium pace with occasional stops to flutter.",
        when: "Windy shorelines, points, and current lines.",
      });
      addSetup({
        title: "Coastal fly / streamer",
        lure: "Baitfish imitation",
        size: "6–10 cm (hook #4–#8)",
        colorTip: lowLight > 0.55 ? "Dark/UV" : "Natural/transparent",
        retrieve: "Strip-pause; speed up in waves.",
        when: "Low light and moving water.",
      });
      addSetup({
        title: "Soft plastic on jig head",
        lure: "Small shad",
        size: "7–11 cm",
        colorTip: `${color.name}: ${color.examples.join(", ")}`,
        retrieve: "Keep contact; lift-drop in current.",
        when: "If you need depth control in wind/current.",
      });
      break;
    }

    case "salmonid_river":
    case "salmonid_lake": {
      // Trout / whitefish / vendace
      const finesse = bright > 0.6 && s.wet < 0.2;
      addSetup({
        title: "Small spinner",
        lure: "Inline spinner",
        size: "#0–#3",
        colorTip: finesse ? "Natural (silver/bronze)" : "UV/contrast accent",
        retrieve: "Steady; vary angle across current.",
        when: "Rivers/stream mouths; active fish.",
      });
      addSetup({
        title: "Small spoon",
        lure: "Light spoon",
        size: "5–15 g",
        colorTip: bright > 0.6 ? "Silver" : "Copper/gold",
        retrieve: "Slow-medium; let it wobble.",
        when: "Lakes and deeper edges.",
      });
      addSetup({
        title: "Fly (nymph/emerger/dry)",
        lure: "Match hatch / small baitfish",
        size: "Hook #10–#16",
        colorTip: finesse ? "Natural" : "Small UV hotspot",
        retrieve: "Dead-drift or gentle strips.",
        when: "Clear water and calmer wind.",
      });
      break;
    }

    case "marine_school": {
      // Herring
      addSetup({
        title: "Sabiki / herring rig",
        lure: "Multi-hook string",
        size: "Hooks #10–#16",
        colorTip: "Shiny + glow beads if low light",
        retrieve: "Small jigs vertically; keep it midwater.",
        when: "Piers, harbors, and schooling areas.",
      });
      addSetup({
        title: "Small metal jig",
        lure: "Micro jig",
        size: "5–20 g",
        colorTip: bright > 0.6 ? "Silver" : "Glow/UV",
        retrieve: "Vertical lift-fall.",
        when: "When fish are deeper.",
      });
      addSetup({
        title: "Tiny spoon",
        lure: "Small spoon",
        size: "3–10 g",
        colorTip: "Silver/pearl",
        retrieve: "Slow wobble.",
        when: "Shallow schooling fish.",
      });
      break;
    }

    case "bottom_night": {
      // Burbot
      addSetup({
        title: "Deadbait on bottom",
        lure: "Small fish piece / smelt",
        size: "5–10 cm bait piece",
        colorTip: "Scent matters more than color",
        retrieve: "Static; occasional tiny lifts.",
        when: "Evening/night near deep structure.",
      });
      addSetup({
        title: "Worm / leech rig",
        lure: "Natural bait",
        size: "1–3 worms",
        colorTip: "Natural",
        retrieve: "Static; keep close to bottom.",
        when: "Cold snaps and low light.",
      });
      addSetup({
        title: "Slow jig",
        lure: "Jig with soft bait",
        size: "10–25 g",
        colorTip: "UV/glow if very dark",
        retrieve: "Lift-fall slowly.",
        when: "If you want to cover a little water.",
      });
      break;
    }

    default: {
      // Coarse fish (general)
      addSetup({
        title: "Float + maggots",
        lure: "Maggots / pinkies",
        size: "Hook #14–#18",
        colorTip: "Natural",
        retrieve: "Slow drift; feed little and often.",
        when: "Roach/dace/bleak; canals, bays, slow rivers.",
      });
      addSetup({
        title: "Feeder + worms/corn",
        lure: "Worms + sweetcorn",
        size: "Hook #10–#14",
        colorTip: "Natural",
        retrieve: "Cast, wait; recast with small groundbait.",
        when: "Bream/white bream/tench.",
      });
      addSetup({
        title: "Surface bread (calm water)",
        lure: "Bread flake",
        size: "Hook #10–#14",
        colorTip: "Natural",
        retrieve: "Freeline; minimal weight.",
        when: "Rudd/ide on warm calm evenings.",
      });
    }
  }

  // Coast/inland compatibility note
  const fishHab = SWEDEN_COMMON_FISH_20.find((x) => x.en === fishEn)?.habitat ?? [];
  const habitatOk = fishHab.includes(waterType);

  const headline = habitatOk
    ? `Recommended setups (${color.name} color bias)`
    : `Heads-up: ${fishEn} is less typical for ${waterType === "coast" ? "coast/sea" : "inland"} in many areas — setups still shown.`;

  return {
    headline,
    why,
    colorKey,
    color,
    setups,
  };
}

// ---------------- Fishing windows ----------------
const WINDOWS = [
  { key: "now", label: "Now (next 3h)", type: "relative" },
  { key: "morning", label: "Morning (05–10)", type: "fixed", start: 5, end: 10 },
  { key: "midday", label: "Midday (10–15)", type: "fixed", start: 10, end: 15 },
  { key: "evening", label: "Evening (15–21)", type: "fixed", start: 15, end: 21 },
  { key: "night", label: "Night (21–05)", type: "wrap", start: 21, end: 5 },
];

function hourFromISO(iso, tzOffsetMinutes) {
  // iso is already in local time when requesting timezone=auto, but we keep this helper in case.
  // If iso is local, Date parses as local.
  const d = new Date(iso);
  return d.getHours();
}

function avg(nums) {
  const arr = nums.filter((x) => Number.isFinite(x));
  if (!arr.length) return null;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function sum(nums) {
  const arr = nums.filter((x) => Number.isFinite(x));
  if (!arr.length) return null;
  return arr.reduce((a, b) => a + b, 0);
}

function sliceWindow({ times, values, windowKey }) {
  const w = WINDOWS.find((x) => x.key === windowKey) ?? WINDOWS[0];
  if (!times?.length) return [];

  const now = new Date();

  if (w.type === "relative") {
    // next 3 hours from current local time
    const startMs = now.getTime();
    const endMs = startMs + 3 * 3600 * 1000;
    const out = [];
    for (let i = 0; i < times.length; i++) {
      const t = new Date(times[i]).getTime();
      if (t >= startMs && t < endMs) out.push(values[i]);
    }
    return out;
  }

  const out = [];
  for (let i = 0; i < times.length; i++) {
    const h = new Date(times[i]).getHours();
    if (w.type === "fixed") {
      if (h >= w.start && h < w.end) out.push(values[i]);
    } else {
      // wrap (night): hour >= start OR hour < end
      if (h >= w.start || h < w.end) out.push(values[i]);
    }
  }
  return out;
}

// ---------------- API helpers ----------------
async function geocodeCity(name) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    name
  )}&count=5&language=en&format=json`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("Geocoding failed");
  const j = await r.json();
  if (!j?.results?.length) return null;
  const se = j.results.find((x) => x.country_code === "SE");
  return se ?? j.results[0];
}

async function fetchHourlyWeather(lat, lon) {
  // Include 48 hours so "night" window works even after midnight.
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    timezone: "auto",
    forecast_days: "2",
    hourly: [
      "temperature_2m",
      "precipitation",
      "cloudcover",
      "windspeed_10m",
      "windgusts_10m",
    ].join(","),
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("Weather fetch failed");
  const j = await r.json();
  const h = j?.hourly;
  if (!h?.time?.length) throw new Error("No hourly weather data");
  return {
    times: h.time,
    temp: h.temperature_2m,
    precip: h.precipitation,
    cloud: h.cloudcover,
    wind: h.windspeed_10m,
    gust: h.windgusts_10m,
    meta: { lat: j.latitude, lon: j.longitude, tz: j.timezone },
  };
}

function computeWindowSummary(hourly, windowKey) {
  if (!hourly) return null;
  const tempW = sliceWindow({ times: hourly.times, values: hourly.temp, windowKey });
  const precipW = sliceWindow({ times: hourly.times, values: hourly.precip, windowKey });
  const cloudW = sliceWindow({ times: hourly.times, values: hourly.cloud, windowKey });
  const windW = sliceWindow({ times: hourly.times, values: hourly.wind, windowKey });
  const gustW = sliceWindow({ times: hourly.times, values: hourly.gust, windowKey });

  return {
    tempAvg: avg(tempW),
    precipSum: sum(precipW),
    cloudAvg: avg(cloudW),
    windAvg: avg(windW),
    gustAvg: avg(gustW),
    hoursCount: tempW.length,
  };
}

export default function SwedenBaitOfTheDay() {
  const [status, setStatus] = useState("");
  const [city, setCity] = useState("Stockholm");
  const [place, setPlace] = useState(null);
  const [hourly, setHourly] = useState(null);

  const [waterType, setWaterType] = useState("inland"); // inland | coast
  const [windowKey, setWindowKey] = useState("now");
  const [fish, setFish] = useState("European perch");

  const moon = useMemo(() => {
    const now = new Date();
    const age = moonAgeDays(now);
    const illum = moonIllumination(age);
    return {
      age,
      illum,
      name: moonPhaseName(age),
      pct: Math.round(illum * 100),
    };
  }, []);

  const windowSummary = useMemo(() => {
    return computeWindowSummary(hourly, windowKey);
  }, [hourly, windowKey]);

  const rec = useMemo(() => {
    if (!windowSummary || windowSummary.tempAvg == null) return null;
    return buildSpeciesSetups({
      fishEn: fish,
      waterType,
      tempC: windowSummary.tempAvg,
      wind: windowSummary.windAvg ?? 0,
      precip: windowSummary.precipSum ?? 0,
      cloud: windowSummary.cloudAvg ?? 0,
      moonIllum: moon.illum,
    });
  }, [windowSummary, fish, waterType, moon]);

  async function loadByCity() {
    try {
      setStatus("Looking up location…");
      const g = await geocodeCity(city);
      if (!g) {
        setStatus("Couldn’t find that place. Try a Swedish city name.");
        return;
      }
      setPlace(g);
      setStatus("Fetching hourly weather…");
      const h = await fetchHourlyWeather(g.latitude, g.longitude);
      setHourly(h);
      setStatus("Ready.");
    } catch (e) {
      setStatus(String(e?.message ?? e));
    }
  }

  async function loadByGPS() {
    setStatus("Requesting GPS permission…");
    if (!navigator.geolocation) {
      setStatus("Geolocation not available in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          setStatus("Fetching hourly weather…");
          const h = await fetchHourlyWeather(pos.coords.latitude, pos.coords.longitude);
          setHourly(h);
          setPlace({
            name: "Your location",
            country: "",
            admin1: "",
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
          setStatus("Ready.");
        } catch (e) {
          setStatus(String(e?.message ?? e));
        }
      },
      (err) => setStatus(err?.message ?? "GPS permission denied"),
      { enableHighAccuracy: false, timeout: 12000 }
    );
  }

  useEffect(() => {
    loadByCity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fishMeta = SWEDEN_COMMON_FISH_20.find((x) => x.en === fish);
  const habitatOk = fishMeta?.habitat?.includes(waterType);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl p-4 md:p-8 space-y-6">
        <header className="space-y-2">
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">
            Bait of the Day (Sweden)
          </h1>
          <p className="text-muted-foreground">
            Hourly weather + moon + water type → practical setups. Always check local rules
            (seasons, protected areas, and permits).
          </p>
        </header>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4 md:p-6 space-y-5">
            <div className="grid lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 space-y-2">
                <div className="text-sm font-medium">Location</div>
                <div className="flex gap-2">
                  <Input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Try: Stockholm, Göteborg, Umeå…"
                  />
                  <Button onClick={loadByCity}>Use city</Button>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" onClick={loadByGPS}>
                    Use my GPS
                  </Button>
                  <div className="text-sm text-muted-foreground truncate">{status}</div>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="text-sm font-medium">Water type</div>
                  <Select value={waterType} onValueChange={setWaterType}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Choose water" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inland">Inland (freshwater)</SelectItem>
                      <SelectItem value="coast">Coast / Sea</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <div className="text-sm font-medium">Fishing window</div>
                  <Select value={windowKey} onValueChange={setWindowKey}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Choose time" />
                    </SelectTrigger>
                    <SelectContent>
                      {WINDOWS.map((w) => (
                        <SelectItem key={w.key} value={w.key}>
                          {w.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="text-xs text-muted-foreground">
                    Uses hour-by-hour forecast for the selected window.
                  </div>
                </div>

                <div>
                  <div className="text-sm font-medium">Target fish</div>
                  <Select value={fish} onValueChange={setFish}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Choose fish" />
                    </SelectTrigger>
                    <SelectContent>
                      {SWEDEN_COMMON_FISH_20.map((f) => (
                        <SelectItem key={f.en} value={f.en}>
                          {f.en} ({f.sv})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="text-xs text-muted-foreground">{FISH_PROFILES[fish]?.notes}</div>
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <Card className="rounded-2xl">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">Window conditions</div>
                    {place ? (
                      <Badge variant="secondary" className="rounded-full">
                        {place.name}
                        {place.admin1 ? `, ${place.admin1}` : ""}
                        {place.country ? `, ${place.country}` : ""}
                      </Badge>
                    ) : null}
                  </div>

                  {windowSummary ? (
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div className="rounded-xl border p-3">
                        <div className="text-muted-foreground">Temp (avg)</div>
                        <div className="text-lg font-semibold">
                          {windowSummary.tempAvg != null ? Math.round(windowSummary.tempAvg) : "–"}°C
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {windowSummary.hoursCount} forecast hours
                        </div>
                      </div>
                      <div className="rounded-xl border p-3">
                        <div className="text-muted-foreground">Wind (avg)</div>
                        <div className="text-lg font-semibold">
                          {windowSummary.windAvg != null ? Math.round(windowSummary.windAvg) : "–"} m/s
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Gust avg: {windowSummary.gustAvg != null ? Math.round(windowSummary.gustAvg) : "–"} m/s
                        </div>
                      </div>
                      <div className="rounded-xl border p-3">
                        <div className="text-muted-foreground">Precip (sum)</div>
                        <div className="text-lg font-semibold">
                          {windowSummary.precipSum != null ? Math.round(windowSummary.precipSum * 10) / 10 : "–"} mm
                        </div>
                        <div className="text-xs text-muted-foreground">Higher → lower clarity risk</div>
                      </div>
                      <div className="rounded-xl border p-3">
                        <div className="text-muted-foreground">Cloud (avg)</div>
                        <div className="text-lg font-semibold">
                          {windowSummary.cloudAvg != null ? Math.round(windowSummary.cloudAvg) : "–"}%
                        </div>
                        <div className="text-xs text-muted-foreground">Overcast → stronger silhouettes</div>
                      </div>
                      {hourly?.meta?.tz ? (
                        <div className="col-span-2 text-xs text-muted-foreground">
                          Timezone: {hourly.meta.tz}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">No hourly weather loaded yet.</div>
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-2xl">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">Moon</div>
                    <Badge variant="secondary" className="rounded-full">
                      {moon.name}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div className="rounded-xl border p-3">
                      <div className="text-muted-foreground">Illumination</div>
                      <div className="text-lg font-semibold">{moon.pct}%</div>
                    </div>
                    <div className="rounded-xl border p-3">
                      <div className="text-muted-foreground">Lunar age</div>
                      <div className="text-lg font-semibold">{moon.age.toFixed(1)} d</div>
                    </div>
                    <div className="rounded-xl border p-3">
                      <div className="text-muted-foreground">Bias</div>
                      <div className="text-xs leading-snug">
                        {moon.pct >= 75 ? "Natural" : moon.pct <= 25 ? "Contrast" : "Neutral"}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Moon is a secondary factor; wind + cloud + clarity usually matter more.
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="rounded-2xl border-2">
              <CardContent className="p-4 md:p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm text-muted-foreground">Bait setups for</div>
                    <div className="text-xl md:text-2xl font-semibold">
                      {fish} ({fishMeta?.sv})
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <Badge variant="secondary" className="rounded-full">
                        {waterType === "coast" ? "Coast/Sea" : "Inland"}
                      </Badge>
                      <Badge
                        variant={habitatOk ? "secondary" : "destructive"}
                        className="rounded-full"
                      >
                        {habitatOk ? "Habitat match" : "Less typical"}
                      </Badge>
                    </div>
                  </div>
                  {rec ? (
                    <Badge className="rounded-full text-sm">{rec.color.name} colors</Badge>
                  ) : (
                    <Badge variant="secondary" className="rounded-full">
                      Load weather first
                    </Badge>
                  )}
                </div>

                {rec ? (
                  <>
                    <div className="grid lg:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="font-medium">Why these today</div>
                        <ul className="list-disc pl-5 text-sm space-y-1">
                          {rec.why.slice(0, 6).map((x, i) => (
                            <li key={i}>{x}</li>
                          ))}
                        </ul>
                        <div className="text-xs text-muted-foreground">
                          Color bias: <span className="font-medium">{rec.color.name}</span> — {rec.color.examples.join(", ")}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="font-medium">Recommended setups</div>
                        <div className="space-y-2">
                          {rec.setups.map((s, i) => (
                            <div key={i} className="rounded-xl border p-3 text-sm space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <div className="font-medium">{s.title}</div>
                                <Badge variant="secondary" className="rounded-full">{s.size}</Badge>
                              </div>
                              <div><span className="text-muted-foreground">Lure:</span> {s.lure}</div>
                              <div><span className="text-muted-foreground">Color:</span> {s.colorTip}</div>
                              <div><span className="text-muted-foreground">Retrieve:</span> {s.retrieve}</div>
                              <div className="text-xs text-muted-foreground">{s.when}</div>
                            </div>
                          ))}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Quick rule: if you can clearly see your lure in the water → go more natural; if you can’t → go brighter/contrasty.
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-muted-foreground">No recommendation yet.</div>
                )}
              </CardContent>
            </Card>
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="p-4 md:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">20 common fish in Sweden</h2>
              <Badge variant="secondary" className="rounded-full">English • Svenska</Badge>
            </div>
            <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {SWEDEN_COMMON_FISH_20.map((f) => {
                const ok = f.habitat.includes(waterType);
                return (
                  <div key={f.en} className="rounded-xl border p-3 text-sm flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">{f.en}</div>
                      <div className="text-muted-foreground">{f.sv}</div>
                    </div>
                    <Badge variant={ok ? "secondary" : "outline"} className="rounded-full">
                      {ok ? "OK" : waterType === "coast" ? "Mostly inland" : "Mostly coast"}
                    </Badge>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 text-xs text-muted-foreground">
              “Common” varies by region. Some species are mostly inland or mostly coastal; this UI flags typical habitat.
            </div>
          </CardContent>
        </Card>

        <footer className="text-xs text-muted-foreground pb-6">
          Built with Open‑Meteo hourly weather + a simple moon approximation. No tracking; runs in your browser.
        </footer>
      </div>
    </div>
  );
}
