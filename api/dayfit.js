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

  // Weatherstack precip is typically mm (when present). Use a small threshold.
  if (Number(precip) >= 0.5) {
    bring.push("Umbrella");
    alerts.push("Rain possible");
  }

  if (Number(windMph) >= 18) alerts.push("Windy — may feel colder");
  if (Number(humidity) >= 80 && Number(tempF) >= 70) alerts.push("Humid conditions");

  if (Number(uvIndex) >= 6) bring.push("Sunscreen", "Sunglasses");
  else if (Number(uvIndex) >= 3) bring.push("Sunglasses");

  if (!bring.length) bring.push("Water bottle");

  return {
    wear,
    bring,
    alerts,
    summary: `${description || "Current conditions"} • ${Math.round(tempF)}°F`,
  };
}

async function fetchCurrent(query, key) {
  const url =
    `https://api.weatherstack.com/current` +
    `?access_key=${encodeURIComponent(key)}` +
    `&query=${encodeURIComponent(query)}` +
    `&units=f`;

  const r = await fetch(url);
  const data = await r.json();

  // Weatherstack often returns { success:false, error:{...} }
  if (data?.success === false || data?.error) {
    return { ok: false, data };
  }
  return { ok: true, data };
}

function queryVariants(query) {
  const variants = [query];

  // If 5-digit ZIP, try a couple more explicit strings
  if (/^\d{5}$/.test(query)) {
    variants.push(`${query}, United States`);
    variants.push(`${query}, USA`);
  }

  return [...new Set(variants)];
}

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json");

  try {
    if (req.method !== "GET") {
      return res.status(405).json({ error: "GET only" });
    }

    const key = process.env.WEATHERSTACK_API_KEY;
    if (!key) {
      return res.status(500).json({ error: "Missing WEATHERSTACK_API_KEY (Vercel env var)" });
    }

    const qRaw =
      (req.query?.query ?? req.query?.q ?? req.query?.location ?? "").toString().trim();

    if (!qRaw) {
      return res.status(400).json({ error: "Missing query parameter (use ?query=...)" });
    }

    let result = null;
    let usedVariant = null;

    for (const variant of queryVariants(qRaw)) {
      const attempt = await fetchCurrent(variant, key);
      if (attempt.ok) {
        result = attempt.data;
        usedVariant = variant;
        break;
      }
    }

    if (!result) {
      return res.status(502).json({
        error: "Weather lookup failed",
        details: "Weatherstack returned an error for all query variants.",
      });
    }

    const loc = result.location || {};
    const cur = result.current || {};

    const tempF = Number(cur.temperature);
    const advice = buildAdvice({
      tempF,
      precip: Number(cur.precip || 0),
      windMph: Number(cur.wind_speed || 0),
      humidity: Number(cur.humidity || 0),
      uvIndex: Number(cur.uv_index || 0),
      description: safeArray(cur.weather_descriptions).join(", "),
    });

    return res.status(200).json({
      locationName: [loc.name, loc.region, loc.country].filter(Boolean).join(", "),
      ...advice,
      chart: {
        labels: ["Now", "+3h", "+6h", "+9h", "+12h"],
        temps: [Math.round(tempF), Math.round(tempF), Math.round(tempF), Math.round(tempF), Math.round(tempF)],
      },
      debug: {
        input: qRaw,
        tried: queryVariants(qRaw),
        resolved: [loc.name, loc.region, loc.country].filter(Boolean).join(", "),
        usedUnits: "f",
        usedVariant,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: "Server error", details: String(err) });
  }
};
//test