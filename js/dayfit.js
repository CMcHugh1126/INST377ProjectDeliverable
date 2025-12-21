
const locationInput = document.getElementById("locationInput");
const getAdviceBtn = document.getElementById("getAdviceBtn");
const resultsSection = document.getElementById("results");
const adviceTextDiv = document.getElementById("adviceText");
const chartCanvas = document.getElementById("tempChart");
const recentList = document.getElementById("recentList");

let tempChartInstance = null;

function showResults() {
  resultsSection.classList.remove("hidden");
}

function showError(message) {
  showResults();
  adviceTextDiv.innerHTML = `<p><strong>Error:</strong> ${message}</p>`;
  if (tempChartInstance) {
    tempChartInstance.destroy();
    tempChartInstance = null;
  }
}

function renderTempChart(labels, temps) {
  if (tempChartInstance) tempChartInstance.destroy();

  tempChartInstance = new Chart(chartCanvas, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Temperature (°F)",
          data: temps,
          tension: 0.25,
        },
      ],
    },
    options: {
      responsive: true,
      scales: {
        y: {
          ticks: { callback: (v) => `${v}°` },
        },
      },
    },
  });
}

async function getAdvice(query) {
  const res = await fetch(`/api/dayfit?query=${encodeURIComponent(query)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// Fetch #2: save query to Supabase
async function saveLocation(query) {
  const res = await fetch("/api/location", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Save failed (${res.status})`);
  return data;
}

// Fetch #3: load recent queries from Supabase
async function loadRecent() {
  if (!recentList) return;

  const res = await fetch("/api/location");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return;

  const locations = data.locations || [];
  recentList.innerHTML = locations
    .map(
      (l) =>
        `<li><button class="link-btn" data-q="${String(l.query).replace(/"/g, "&quot;")}">${l.query}</button></li>`
    )
    .join("");

  recentList.querySelectorAll("button[data-q]").forEach((btn) => {
    btn.addEventListener("click", () => {
      locationInput.value = btn.getAttribute("data-q") || "";
      getAdviceBtn.click();
    });
  });
}

getAdviceBtn.addEventListener("click", async () => {
  const query = locationInput.value.trim();

  if (!query) {
    showError("Please enter a city or ZIP code.");
    return;
  }

  showResults();
  adviceTextDiv.innerHTML = "<p>Loading...</p>";

  try {
    const data = await getAdvice(query);

    // Save successful searches (doesn't block showing advice)
    saveLocation(query).then(loadRecent).catch(() => {});

    adviceTextDiv.innerHTML = `
      <p><strong>Location:</strong> ${data.locationName}</p>
      <p><strong>Summary:</strong> ${data.summary}</p>

      <h4>Wear</h4>
      <ul>${data.wear.map((i) => `<li>${i}</li>`).join("")}</ul>

      <h4>Bring</h4>
      <ul>${data.bring.map((i) => `<li>${i}</li>`).join("")}</ul>

      ${
        data.alerts?.length
          ? `<h4>Alerts</h4><ul>${data.alerts.map((a) => `<li>${a}</li>`).join("")}</ul>`
          : ""
      }
    `;

    renderTempChart(data.chart.labels, data.chart.temps);
  } catch (err) {
    showError(err.message || "Could not load weather advice. Try a different location.");
    console.error(err);
  }
});

locationInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") getAdviceBtn.click();
});

// Load recent searches on page load
loadRecent();

// test