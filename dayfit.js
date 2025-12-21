
const locationInput = document.getElementById("locationInput");
const getAdviceBtn = document.getElementById("getAdviceBtn");
const resultsSection = document.getElementById("results");
const adviceTextDiv = document.getElementById("adviceText");
const chartCanvas = document.getElementById("tempChart");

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
          tension: 0.25
        }
      ]
    },
    options: {
      responsive: true,
      scales: {
        y: {
          ticks: { callback: (v) => `${v}°` }
        }
      }
    }
  });
}

async function getAdvice(query) {
  const res = await fetch(`/api/dayfit?query=${encodeURIComponent(query)}`);
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || "Failed to fetch data");
  }
  return data;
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
