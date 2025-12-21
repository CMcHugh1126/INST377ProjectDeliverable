function toF(c) {
  return Math.round((c * 9) / 5 + 32);
}

function safeArray(x) {
  return Array.isArray(x) ? x : [];
}

function buildAdvice({ tempF, precip, windMph, humidity, uvIndex, description }) {
  const wear = [];
  const bring = [];
  const alerts = [];

  if (tempF <= 32) wear.push("Heavy coat", "Gloves", "Warm hat");
  else if (tempF <= 45) wear.push("Warm jacket", "Long pants");
  else if (tempF <= 60) wear.push("Light jacket or hoodie", "Long pants");
  else if (tempF <= 75) wear.push("T-shirt or light layers");
  else wear.push("Light, breathable clothing");

  if (precip >= 0.05) {
    bring.push("Umbrella");
    alerts.push("Rain possible");
  }

  if (windMph >= 18) alerts.push("Windy — may feel colder");
  if (humidity >= 80 && tempF >= 70) alerts.push("Humid conditions");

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

async function fetchCurrent(query, key) {
  const url =
    `https://api.weatherstack.com/current` +
    `?access_key=${encodeURIComponent(key)}` +
    `&query=${encodeURIComponent(query)}`;

  const r = await fetch(url);
  const data = await r.json();

  if (data?.success === false || data?.error) {
    return { ok: false, data };
  }
  return { ok: true, data };
}

function queryVariants(query) {
  const variants = [query];
  if (/^\d{5}$/.test(query)) {
    variants.push(`${query}, United States`);
    variants.push(`${query}, USA`);
  }
  return [...new Set(variants)];
}

module.exports = async (req, res) => {
  try {
    if (req.method !== "GET") {
      return res.status(405).json({ error: "GET only" });
    }

    const key = process.env.WEATHERSTACK_API_KEY;
    if (!key) {
      return res.status(500).json({ error: "Missing WEATHERSTACK_API_KEY" });
    }

    const q = (req.query.query || "").trim();
    if (!q) {
      return res.status(400).json({ error: "Missing query parameter" });
    }

    let result = null;
    for (const variant of queryVariants(q)) {
      const attempt = await fetchCurrent(variant, key);
      if (attempt.ok) {
        result = attempt.data;
        break;
      }
    }

    if (!result) {
      return res.status(502).json({ error: "Weather lookup failed" });
    }

    const loc = result.location;
    const cur = result.current;

    const tempF = toF(cur.temperature);
    const advice = buildAdvice({
      tempF,
      precip: Number(cur.precip || 0),
      windMph: Number(cur.wind_speed || 0),
      humidity: Number(cur.humidity || 0),
      uvIndex: Number(cur.uv_index || 0),
      description: safeArray(cur.weather_descriptions).join(", ")
    });

    res.json({
      locationName: [loc.name, loc.region, loc.country].filter(Boolean).join(", "),
      ...advice,
      chart: {
        labels: ["Now", "+3h", "+6h", "+9h", "+12h"],
        temps: [tempF, tempF, tempF, tempF, tempF]
      }
    });
  } catch (err) {
    res.status(500).json({ error: "Server error", details: String(err) });
  }
};
