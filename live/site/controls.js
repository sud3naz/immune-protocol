const nav = document.querySelector("nav"),
  toggle = nav.querySelector(".mobile"),
  resources = document.querySelector("#resources"),
  dialog = document.querySelector("dialog");
function menu(open) {
  nav.classList.toggle("expanded", open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.querySelector("use").setAttribute("href", open ? "#close" : "#menu");
  if (!open) resources.open = false;
}
toggle.onclick = () => menu(!nav.classList.contains("expanded"));
document.addEventListener("click", (event) => {
  if (!resources.contains(event.target)) resources.open = false;
  if (!nav.contains(event.target) || event.target.closest("a")) menu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (resources.open) {
      resources.open = false;
      resources.querySelector("summary").focus();
    } else if (nav.classList.contains("expanded")) {
      menu(false);
      toggle.focus();
    }
  }
});
document.querySelector("#learn").onclick = () => dialog.showModal();
dialog.querySelector(".close").onclick = dialog.querySelector("a").onclick =
  () => dialog.close();
dialog.addEventListener("click", (e) => {
  const r = dialog.getBoundingClientRect();
  if (
    e.target === dialog &&
    (e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom)
  )
    dialog.close();
});
const links = nav.querySelector("#links").querySelectorAll('a[href^="#"]');
function reflectSection() {
  const explore =
    document.querySelector("#payments").getBoundingClientRect().top <= 110;
  links.forEach((link) => {
    if (link.hash === (explore ? "#payments" : "#ten"))
      link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", reflectSection, { passive: true });
reflectSection();
import("./ten-app.js").catch((error) => {
  console.error(error);
  document.getElementById("init").textContent =
    "Could not verify the archived records. Reload the page to try again.";
  document.querySelector(".filters").hidden = true;
});
