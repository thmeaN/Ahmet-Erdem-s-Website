/* Bölümler ekrana girerken bir kez, hafifçe belirir. */
(function () {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.IntersectionObserver) return;
  document.documentElement.classList.add("motion");

  const items = document.querySelectorAll(".row-text, .certs article, .numbers > div, .team-list li, .duo > div, .skill-row");
  const observer = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((entry) => {
      entry.target.classList.add("seen");
      setTimeout(() => entry.target.classList.remove("reveal", "seen"), 700);
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12 });
  items.forEach((el) => { el.classList.add("reveal"); observer.observe(el); });
})();
