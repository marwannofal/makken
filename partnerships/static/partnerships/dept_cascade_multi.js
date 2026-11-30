(function () {
  "use strict";

  function initAll() {
    var dataEl = document.getElementById("mk-dept-tree");
    if (!dataEl) return;
    var nodes = [];
    try {
      nodes = JSON.parse(dataEl.textContent || "[]");
    } catch (e) {
      return;
    }
    if (!nodes.length) return;

    var byId = Object.create(null);
    var childrenByParent = Object.create(null);
    nodes.forEach(function (n) {
      var sid = String(n["id"]);
      byId[sid] = n;
      var pid = n["parent_id"] === null || n["parent_id"] === undefined ? "root" : String(n["parent_id"]);
      if (!childrenByParent[pid]) childrenByParent[pid] = [];
      childrenByParent[pid].push(n);
    });

    document.querySelectorAll("[data-mk-dept-cascade]").forEach(function (host) {
      setupOne(host, byId, childrenByParent);
    });
  }

  function setupOne(host, byId, childrenByParent) {
    if (host.dataset.cascadeReady === "1") return;
    var nativeSelect = host.querySelector('select[name$="concerned_departments"]');
    var levelsWrap = host.querySelector("[data-mk-dept-levels]");
    var chipsWrap = host.querySelector("[data-mk-dept-chips]");
    var addBtn = host.querySelector("[data-mk-dept-add]");
    if (!nativeSelect || !levelsWrap || !chipsWrap || !addBtn) return;

    host.dataset.cascadeReady = "1";
    host.classList.add("is-ready");

    var levelTitles = [
      "المستوى الأول (الرئيسي)",
      "المستوى الثاني",
      "المستوى الثالث",
      "المستوى الرابع",
      "المستوى الخامس"
    ];

    var pinnedIds = [];
    Array.from(nativeSelect.options).forEach(function (opt) {
      if (opt.selected && opt.value) pinnedIds.push(String(opt.value));
    });

    function clearFrom(depth) {
      levelsWrap.querySelectorAll("[data-depth]").forEach(function (el) {
        if (Number(el.getAttribute("data-depth")) >= depth) el.remove();
      });
    }

    function deepestSelectedValue() {
      var val = "";
      levelsWrap.querySelectorAll("select[data-cascade-select]").forEach(function (sel) {
        if (sel.value) val = sel.value;
      });
      return val;
    }

    function syncNative() {
      var active = deepestSelectedValue();
      var chosen = new Set(pinnedIds);
      if (active) chosen.add(active);

      Array.from(nativeSelect.options).forEach(function (opt) {
        opt.selected = chosen.has(String(opt.value));
      });
      addBtn.disabled = !active;
    }

    function pathLabel(id) {
      var parts = [];
      var cur = String(id);
      var guard = 0;
      while (cur && byId[cur] && guard < 12) {
        parts.unshift(byId[cur]["name"]);
        var p = byId[cur]["parent_id"];
        cur = p === null || p === undefined ? "" : String(p);
        guard += 1;
      }
      return parts.join(" ← ");
    }

    function renderChips() {
      chipsWrap.innerHTML = "";
      pinnedIds.forEach(function (id) {
        if (!byId[id]) return;
        var chip = document.createElement("span");
        chip.className = "mk-dept-chip";
        chip.textContent = pathLabel(id) + " ";
        var rm = document.createElement("button");
        rm.type = "button";
        rm.setAttribute("aria-label", "إزالة " + byId[id]["name"]);
        rm.textContent = "×";
        rm.addEventListener("click", function () {
          pinnedIds = pinnedIds.filter(function (x) { return x !== id; });
          renderChips();
          syncNative();
        });
        chip.appendChild(rm);
        chipsWrap.appendChild(chip);
      });
    }

    function renderLevel(depth, parentKey) {
      clearFrom(depth);
      var list = childrenByParent[parentKey];
      if (!list || !list.length) return;

      var wrap = document.createElement("div");
      wrap.className = "mk-dept-level";
      wrap.setAttribute("data-depth", String(depth));

      var lbl = document.createElement("label");
      lbl.className = "mk-dept-level-label";
      lbl.textContent = levelTitles[depth] || ("المستوى " + (depth + 1));
      wrap.appendChild(lbl);

      var sel = document.createElement("select");
      sel.setAttribute("data-cascade-select", "1");

      var emptyOpt = document.createElement("option");
      emptyOpt.value = "";
      emptyOpt.textContent = depth === 0 ? "— اختر من القائمة —" : "— اختر التبعية (اختياري) —";
      sel.appendChild(emptyOpt);

      list.forEach(function (item) {
        var opt = document.createElement("option");
        opt.value = String(item["id"]);
        opt.textContent = item["name"];
        sel.appendChild(opt);
      });

      sel.addEventListener("change", function () {
        clearFrom(depth + 1);
        var chosen = sel.value;
        if (chosen && childrenByParent[chosen] && childrenByParent[chosen].length) {
          renderLevel(depth + 1, chosen);
        }
        syncNative();
      });

      wrap.appendChild(sel);
      levelsWrap.appendChild(wrap);
    }

    addBtn.addEventListener("click", function () {
      var active = deepestSelectedValue();
      if (!active) return;
      if (pinnedIds.indexOf(active) === -1) pinnedIds.push(active);
      renderChips();
      renderLevel(0, "root");
      syncNative();
    });

    renderChips();
    renderLevel(0, "root");
    syncNative();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
