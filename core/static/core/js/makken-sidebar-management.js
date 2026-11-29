(() => {
  "use strict";
  const revealActive = navigation => {
    if (!navigation || !navigation.clientHeight) return;
    const active = navigation.querySelector('.nav-link[aria-current="page"]');
    if (!active || !active.getClientRects().length) return;
    const item = active.getBoundingClientRect(), box = navigation.getBoundingClientRect();
    if (item.bottom > box.bottom) navigation.scrollTop += item.bottom - box.bottom + 10;
    else if (item.top < box.top) navigation.scrollTop -= box.top - item.top + 10;
  };
  const revealGroup = (navigation, group) => {
    if (!navigation || !navigation.clientHeight || !group || !group.getClientRects().length) return;
    const g = group.getBoundingClientRect(), box = navigation.getBoundingClientRect();
    let targetTop = navigation.scrollTop;
    if (g.height >= box.height - 16) {
      targetTop += g.top - box.top - 8;
    } else if (g.bottom > box.bottom) {
      targetTop += g.bottom - box.bottom + 12;
    } else if (g.top < box.top) {
      targetTop -= box.top - g.top + 8;
    } else {
      return;
    }
    navigation.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
  };
  document.querySelectorAll("[data-management-group]").forEach(group => {
    group.addEventListener("toggle", () => {
      if (group.open) {
        requestAnimationFrame(() => revealGroup(group.closest(".sidebar-navigation"), group));
      }
    });
  });
  const trigger = document.querySelector("[data-menu-open]");
  if (trigger) trigger.addEventListener("click", () => {
    requestAnimationFrame(() => revealActive(document.querySelector("#mobile-sidebar .sidebar-navigation")));
  });
  requestAnimationFrame(() => document.querySelectorAll(".sidebar-navigation").forEach(revealActive));
})();
