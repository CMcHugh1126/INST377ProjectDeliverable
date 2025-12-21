const { createClient } = require("@supabase/supabase-js");

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key);
}

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json");

  try {
    const supabase = getSupabase();

    // GET: return latest saved locations
    if (req.method === "GET") {
      const { data, error } = await supabase
        .from("locations")
        .select("id, query, created_at")
        .order("created_at", { ascending: false })
        .limit(10);

      if (error) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: error.message }));
      }

      res.statusCode = 200;
      return res.end(JSON.stringify({ locations: data || [] }));
    }

    // POST: save a location
    if (req.method === "POST") {
      let body = "";
      await new Promise((resolve) => {
        req.on("data", (chunk) => (body += chunk));
        req.on("end", resolve);
      });

      let parsed;
      try {
        parsed = JSON.parse(body || "{}");
      } catch {
        res.statusCode = 400;
        return res.end(JSON.stringify({ error: "Invalid JSON body" }));
      }

      const query = (parsed.query || "").toString().trim();
      if (!query) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ error: "Missing query in request body" }));
      }

      const { data, error } = await supabase
        .from("locations")
        .insert([{ query }])
        .select("id, query, created_at")
        .single();

      if (error) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: error.message }));
      }

      res.statusCode = 201;
      return res.end(JSON.stringify({ saved: data }));
    }

    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "Method not allowed" }));
  } catch (err) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ error: String(err.message || err) }));
  }
};
//test