// api/dayfit.js

function safeArray(x) {
  return Array.isArray(x) ? x : [];
}

function buildAdvice({ tempF, precipMM, windMph, humidity, uvIndex, description }) {
  const wear = [];
  const bring = [];
  const alerts = [];

  // Wear (temp-based)
  if (tempF <= 32) wear.push("Heavy coat", "Gloves", "Warm hat");
  else if (tempF <= 45) wear.push("Warm jacket", "Long pants");
  else if (tempF <= 60) wear.push("Light jacket or hoodie", "Long pants");
  else if (tempF <= 75) wear.push("T-shirt or light layers");
  else wear.push("Light, breathable clothing");

  // Precip (Weatherstack precip is usually in mm)
  if (precipMM >= 1) {
    bring.push("Umbrella");
    alerts.push("Rain possible");
  } else if (precipMM > 0) {
    bring.push("Light rain jacket");
    alerts.push("Light precipitation possible");
  }

  // Wind
  if (windMph >= 18) alerts.push("Windy — may feel colder");

  // Humidity
  if (humidity >= 80 && tempF >= 70) alerts.push("Humid conditions");

  // UV
  if (uvIndex >= 6) bring.push("Sunscreen", "Sunglasses");
  else if (uvIndex >= 3) bring.push("Sunglasses");

  if (!bring.length) bring.push("Water bottle");

  return {
    wear,
    bring,
    alerts,
    summary: `${description} • ${tempF}°F`
  };
}

function queryVariants(raw) {
  const q = String(raw || "").trim();
  const variants = [q];

  // If 5-digit ZIP, add common disambiguations
  if (/^\d{5}$/.test(q)) {
    variants.push(`${q} US`);
    variants.push(`${q}, US`);
    variants.push(`${q} USA`);
    variants.push(`${q}, USA`);
    variants.push(`${q}, United States`);
    variants.push(`${q} United States`);
  }

  // If it looks like "City, ST" keep as-is (already good)
  // If it looks like city only, optionally bias to US (harmless)
  if (!/^\d{5}$/.test(q) && /^[a-zA-Z\s.-]+$/.test(q)) {
    variants.push(`${q}, US`);
  }

  // Remove duplicates
  return [...new Set(variants.filter(Boolean))];
}

async function fetchCurrentWeatherstack(query, key) {
  // Force Fahrenheit to avoid conversion mistakes:
  // Weatherstack supports units: m, f, s (metric/imperial/scientific)
  const url =
    `https://api.weatherstack.com/current` +
    `?access_key=${encodeURIComponent(key)}` +
    `&query=${encodeURIComponent(query)}` +
    `&units=f`;

  const r = await fetch(url);
  const data = await r.json();

  // Weatherstack errors often come back 200 OK with { success:false, error:{...} }
  if (data?.success === false || data?.error) {
    return { ok: false, data };
  }
  if (!data?.location || !data?.current) {
    return { ok: false, data: { error: { info: "Malformed response from Weatherstack." } } };
  }

  return { ok: true, data };
}

module.exports = async (req, res) => {
  try {
    if (req.method !== "GET") {
      return res.status(405).json({ error: "GET only" });
    }

    const key = process.env.WEATHERSTACK_API_KEY;
    if (!key) {
      return res.status(500).json({ error: "Missing WEATHERSTACK_API_KEY (Vercel env var)" });
    }

    // Accept either ?query= or ?q=
    const q = String(req.query.query || req.query.q || "").trim();
    if (!q) {
      return res.status(400).json({ error: "Missing query parameter (?query=...)" });
    }

    let result = null;
    let lastErrorInfo = null;

    for (const variant of queryVariants(q)) {
      const attempt = await fetchCurrentWeatherstack(variant, key);
      if (attempt.ok) {
        result = attempt.data;
        break;
      } else {
        lastErrorInfo = attempt.data?.error?.info || attempt.data?.error || attempt.data;
      }
    }

    if (!result) {
      return res.status(502).json({
        error: "Weather lookup failed for that location/ZIP.",
        details: lastErrorInfo || "Unknown Weatherstack error"
      });
    }

    const loc = result.location;
    const cur = result.current;

    const tempF = Math.round(Number(cur.temperature));
    const precipMM = Number(cur.precip || 0); // Weatherstack: precip (mm)
    const windMph = Number(cur.wind_speed || 0); // With units=f, wind_speed is mph
    const humidity = Number(cur.humidity || 0);
    const uvIndex = Number(cur.uv_index || 0);
    const description = safeArray(cur.weather_descriptions).join(", ") || "Current conditions";

    const advice = buildAdvice({
      tempF,
      precipMM,
      windMph,
      humidity,
      uvIndex,
      description
    });

    return res.status(200).json({
      locationName: [loc.name, loc.region, loc.country].filter(Boolean).join(", "),
      ...advice,

      // (Still a simple “today” chart; Weatherstack free tier doesn’t give hourly forecast)
      chart: {
        labels: ["Now", "+3h", "+6h", "+9h", "+12h"],
        temps: [tempF, tempF, tempF, tempF, tempF]
      },

      // Helpful for debugging on your end (optional—remove if you want)
      debug: {
        input: q,
        resolved: [loc.name, loc.region, loc.country].filter(Boolean).join(", "),
        usedUnits: "f"
      }
    });
  } catch (err) {
    return res.status(500).json({ error: "Server error", details: String(err?.message || err) });
  }
};
