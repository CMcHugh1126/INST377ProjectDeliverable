// api/dayfit.js
// Vercel Serverless Function
// GET /api/dayfit?query=College%20Park OR /api/dayfit?query=20742
//
// Environment variables needed in Vercel (and locally if testing):
//   WEATHERSTACK_API_KEY=your_key_here
//
// NOTE: This endpoint tries to use Weatherstack "forecast" first (better for "throughout the day").
// If forecast data isn't available on your plan, it falls back to "current".

function toF(celsius) {
  return Math.round((celsius * 9) / 5 + 32);
}

function safeArray(x) {
  return Array.isArray(x) ? x : [];
}

function buildAdvice({ tempF, precip, windMph, humidity, uvIndex, description }) {
  const wear = [];
  const bring = [];
  const alerts = [];

  // Temperature-based wear guidance
  if (tempF <= 32) wear.push("Heavy coat", "Gloves", "Warm hat");
  else if (tempF <= 45) wear.push("Warm jacket", "Long pants");
  else if (tempF <= 60) wear.push("Light jacket or hoodie", "Long pants");
  else if (tempF <= 75) wear.push("T-shirt or light layers");
  else wear.push("Light, breathable clothing");

  // Rain / precipitation hints
  if (precip >= 0.05) {
    bring.push("Umbrella");
    wear.push("Water-resistant jacket (optional)");
    alerts.push("Rain possible — plan for wet conditions.");
  }

  // Wind guidance
  if (windMph >= 18) {
    alerts.push("Windy — it may feel cooler than the temperature.");
    if (!wear.includes("Light jacket or hoodie") && tempF <= 65) {
      wear.push("Light windbreaker");
    }
  }

  // Humidity guidance
  if (humidity >= 80 && tempF >= 70) {
    alerts.push("Humid — expect it to feel warmer and stickier.");
  }

  // UV guidance (if available)
  if (uvIndex >= 6) {
    bring.push("Sunscreen");
    bring.push("Sunglasses");
    alerts.push("High UV — protect your skin and eyes.");
  } else if (uvIndex >= 3) {
    bring.push("Sunglasses");
  }

  // Default "bring" if nothing else
  if (bring.length === 0) {
    bring.push("Water bottle");
  }

  // Summary
  const summaryParts = [];
  if (description) summaryParts.push(description);
  summaryParts.push(`${tempF}°F`);
  if (precip >= 0.05) summaryParts.push("chance of rain");
  if (windMph >= 18) summaryParts.push("windy");

  const summary = summaryParts.join(" • ");

  return { wear, bring, alerts, summary };
}

async function fetchWeatherstackForecast(query, key) {
  // Forecast endpoint (best-case)
  const url =
    `https://api.weatherstack.com/forecast` +
    `?access_key=${encodeURIComponent(key)}` +
    `&query=${encodeURIComponent(query)}` +
    `&forecast_days=1` +
    `&hourly=1` +
    `&interval=3`;

  const r = await fetch(url);
  const data = await r.json();

  // Weatherstack often includes "success: false" + error object
  if (data?.success === false) return { ok: false, data };
  if (data?.error) return { ok: false, data };

  // Must have at least location + something usable
  if (!data?.location) return { ok: false, data };
  return { ok: true, data };
}

async function fetchWeatherstackCurrent(query, key) {
  const url =
    `https://api.weatherstack.com/current` +
    `?access_key=${encodeURIComponent(key)}` +
    `&query=${encodeURIComponent(query)}`;

  const r = await fetch(url);
  const data = await r.json();

  if (data?.success === false) return { ok: false, data };
  if (data?.error) return { ok: false, data };
  if (!data?.location || !data?.current) return { ok: false, data };

  return { ok: true, data };
}

module.exports = async (req, res) => {
  try {
    if (req.method !== "GET") {
      res.statusCode = 405;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Method not allowed. Use GET." }));
      return;
    }

    const apiKey = process.env.WEATHERSTACK_API_KEY;
    if (!apiKey) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Missing WEATHERSTACK_API_KEY env var." }));
      return;
    }

    const query = (req.query?.query || "").toString().trim();
    if (!query) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Missing query. Use ?query=city_or_zip" }));
      return;
    }

    // Try forecast first (better for “throughout the day”)
    let weather = await fetchWeatherstackForecast(query, apiKey);
    let used = "forecast";

    // Fallback to current if forecast not available on your plan
    if (!weather.ok) {
      weather = await fetchWeatherstackCurrent(query, apiKey);
      used = "current";
    }

    if (!weather.ok) {
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          error: "Weather provider error",
          details: weather.data?.error || weather.data
        })
      );
      return;
    }

    const data = weather.data;

    // Build a friendly location name
    const loc = data.location || {};
    const locationName = [loc.name, loc.region, loc.country]
      .filter(Boolean)
      .join(", ");

    // Pull core readings (handle both forecast + current formats)
    let tempF = null;
    let precip = 0;
    let windMph = 0;
    let humidity = 0;
    let uvIndex = 0;
    let description = "";

    // CHART data defaults
    let chartLabels = [];
    let chartTemps = [];

    if (used === "forecast") {
      // Forecast mode:
      // Current snapshot may still exist on forecast responses, but not always.
      // We'll create a simple chart using available hourly data if present.

      // Use current if present
      if (data.current) {
        tempF = data.current.temperature != null ? toF(data.current.temperature) : null;
        precip = Number(data.current.precip || 0);
        windMph = Math.round(Number(data.current.wind_speed || 0));
        humidity = Number(data.current.humidity || 0);
        uvIndex = Number(data.current.uv_index || 0);
        description = safeArray(data.current.weather_descriptions).join(", ");
      }

      // Hourly forecast data:
      // Some plans return forecast like data.forecast["YYYY-MM-DD"].hourly
      const forecastObj = data.forecast || {};
      const dayKey = Object.keys(forecastObj)[0];
      const hourly = dayKey ? safeArray(forecastObj[dayKey]?.hourly) : [];

      if (hourly.length > 0) {
        // labels: 00:00, 03:00, ...
        chartLabels = hourly.map(h => {
          const t = (h.time || "").toString().padStart(4, "0"); // e.g. "300" -> "0300"
          const hh = t.slice(0, 2);
          const mm = t.slice(2, 4);
          return `${hh}:${mm}`;
        });

        chartTemps = hourly.map(h => {
          const c = Number(h.temperature);
          return Number.isFinite(c) ? toF(c) : null;
        }).filter(v => v != null);

        // If we didn't have current temp, derive it from first hourly
        if (tempF == null && chartTemps.length > 0) tempF = chartTemps[0];

        // Precip/wind/humidity hints from first hourly block if current missing
        if (!data.current && hourly[0]) {
          precip = Number(hourly[0].precip || 0);
          windMph = Math.round(Number(hourly[0].wind_speed || 0));
          humidity = Number(hourly[0].humidity || 0);
          uvIndex = Number(hourly[0].uv_index || 0);
          description = safeArray(hourly[0].weather_descriptions).join(", ");
        }
      }
    }

    if (used === "current") {
      const cur = data.current;

      tempF = cur.temperature != null ? toF(cur.temperature) : 60;
      precip = Number(cur.precip || 0);
      windMph = Math.round(Number(cur.wind_speed || 0));
      humidity = Number(cur.humidity || 0);
      uvIndex = Number(cur.uv_index || 0);
      description = safeArray(cur.weather_descriptions).join(", ");

      // No hourly data in pure current mode; create a simple placeholder chart
      // (keeps Chart.js happy and the UI consistent)
      chartLabels = ["Now", "+3h", "+6h", "+9h", "+12h"];
      chartTemps = [tempF, tempF, tempF, tempF, tempF];
    }

    // Final safety defaults
    if (tempF == null) tempF = 60;

    const advice = buildAdvice({
      tempF,
      precip,
      windMph,
      humidity,
      uvIndex,
      description
    });

    // Response payload expected by your front-end
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");

    res.end(
      JSON.stringify({
        locationName: locationName || query,
        summary: advice.summary,
        wear: advice.wear,
        bring: advice.bring,
        alerts: advice.alerts,
        chart: {
          labels: chartLabels,
          temps: chartTemps
        }
      })
    );
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Server error", details: String(err) }));
  }
};
