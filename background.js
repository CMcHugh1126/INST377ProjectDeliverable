// js/backgrounds.js
// Seasonal animated backgrounds for DayFit
// Home page: <body class="snow">   -> falling snowflakes
// About page: <body class="leaves"> -> falling autumn leaves
// Project page: no class -> no animation

(function () {
  const bg = document.getElementById("background");
  if (!bg) return;

  const isSnow = document.body.classList.contains("snow");
  const isLeaves = document.body.classList.contains("leaves");

  // If no seasonal class, do nothing
  if (!isSnow && !isLeaves) return;

  const MAX_PARTICLES = 60;
  let count = 0;

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function createSnowflake() {
    const el = document.createElement("span");
    el.className = "snowflake";

    el.style.left = rand(0, 100) + "vw";
    el.style.opacity = rand(0.3, 0.95);
    const size = rand(3, 7);
    el.style.width = size + "px";
    el.style.height = size + "px";
    el.style.animationDuration = rand(5, 11) + "s";

    // slight horizontal drift
    el.style.transform = `translateX(${rand(-20, 20)}px)`;

    bg.appendChild(el);

    setTimeout(() => {
      el.remove();
      count = Math.max(0, count - 1);
    }, 13000);
  }

  function createLeaf() {
    const el = document.createElement("span");

    // color variation
    const r = Math.random();
    if (r < 0.33) el.className = "leaf leaf2";
    else if (r < 0.66) el.className = "leaf leaf3";
    else el.className = "leaf";

    el.style.left = rand(0, 100) + "vw";
    el.style.opacity = rand(0.45, 0.95);
    const size = rand(10, 18);
    el.style.width = size + "px";
    el.style.height = size + "px";
    el.style.animationDuration = rand(6, 12) + "s";

    // random initial rotation
    el.style.transform = `rotate(${rand(0, 360)}deg)`;

    bg.appendChild(el);

    setTimeout(() => {
      el.remove();
      count = Math.max(0, count - 1);
    }, 13000);
  }

  function spawn() {
    if (count >= MAX_PARTICLES) return;
    count++;

    if (isSnow) createSnowflake();
    if (isLeaves) createLeaf();
  }

  // spawn rate
  const interval = isSnow ? 220 : 320;
  setInterval(spawn, interval);
})();
