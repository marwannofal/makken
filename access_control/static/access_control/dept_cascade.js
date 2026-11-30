(function () {
  "use strict";

  function initDeptCascade() {
    var host = document.querySelector("[data-dept-cascade]");
    var dataEl = document.getElementById("ac-dept-tree");
    if (!host || !dataEl) return;

    var nativeSelect = host.querySelector('select[name="department"]');
    var levelsWrap = host.querySelector("[data-dept-levels]");
    if (!nativeSelect || !levelsWrap) return;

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

    var levelTitles = [
      "المستوى الأول (الرئيسي)",
      "المستوى الثاني",
      "المستوى الثالث",
      "المستوى الرابع",
      "المستوى الخامس"
    ];

    host.classList.add("is-ready");

    function setNativeValue(val, notify) {
      nativeSelect.value = val || "";
      if (notify) {
        nativeSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }

    function clearFrom(depth) {
      var existing = levelsWrap.querySelectorAll("[data-depth]");
      existing.forEach(function (el) {
        if (Number(el.getAttribute("data-depth")) >= depth) {
          el.remove();
        }
      });
    }

    function deepestSelectedValue() {
      var selects = levelsWrap.querySelectorAll("select[data-cascade-select]");
      var val = "";
      selects.forEach(function (sel) {
        if (sel.value) val = sel.value;
      });
      return val;
    }

    function renderLevel(depth, parentKey, preselectId) {
      clearFrom(depth);
      var list = childrenByParent[parentKey];
      if (!list || !list.length) return;

      var wrap = document.createElement("div");
      wrap.className = "ac-dept-level";
      wrap.setAttribute("data-depth", String(depth));

      if (depth >= 0) {
        var lbl = document.createElement("label");
        lbl.className = "ac-dept-level-label";
        lbl.textContent = levelTitles[depth] || ("المستوى " + (depth + 1));
        wrap.appendChild(lbl);
      }

      var sel = document.createElement("select");
      sel.setAttribute("data-cascade-select", "1");
      sel.setAttribute("aria-label", levelTitles[depth] || "الإدارة أو الوحدة");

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

      if (preselectId && byId[preselectId]) {
        sel.value = preselectId;
      }

      sel.addEventListener("change", function () {
        clearFrom(depth + 1);
        var chosen = sel.value;
        setNativeValue(deepestSelectedValue(), true);
        if (chosen && childrenByParent[chosen] && childrenByParent[chosen].length) {
          renderLevel(depth + 1, chosen, "");
        }
      });

      wrap.appendChild(sel);
      levelsWrap.appendChild(wrap);
    }

    // Build initial ancestor chain if editing an existing user
    var initialId = nativeSelect.value ? String(nativeSelect.value) : "";
    var chain = [];
    var cursor = initialId;
    var guard = 0;
    while (cursor && byId[cursor] && guard < 12) {
      chain.unshift(cursor);
      var p = byId[cursor]["parent_id"];
      cursor = p === null || p === undefined ? "" : String(p);
      guard += 1;
    }

    if (chain.length) {
      var parentKey = "root";
      chain.forEach(function (nodeId, idx) {
        renderLevel(idx, parentKey, nodeId);
        parentKey = nodeId;
      });
      // If the saved node itself has children, show the next optional level too
      if (childrenByParent[parentKey] && childrenByParent[parentKey].length) {
        renderLevel(chain.length, parentKey, "");
      }
    } else {
      renderLevel(0, "root", "");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDeptCascade);
  } else {
    initDeptCascade();
  }
})();
