// Token Radar dashboard. Reads window.RADAR (written beside dashboard/ by
// main.ts from the same ranked board) and renders the board, the filters,
// the per-protocol detail view and the live-token table. No network: every
// byte shown is in data.js. Deep links: ?protocol=<slug> opens a detail,
// ?category=<name> and ?watchlist=1 preset the filters (used by the
// screenshots), and #<slug> also opens a detail.
(function () {
  var DATA = window.RADAR;
  if (!DATA) { document.body.innerHTML = "<p style='padding:32px'>Token Radar data (data.js) did not load.</p>"; return; }
  var rows = DATA.rows, live = DATA.live;
  var $ = function (id) { return document.getElementById(id); };

  function money(n) {
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(0) + "K";
    return "$" + Math.round(n);
  }
  function pct(x) { return x === null || x === undefined ? "—" : (x > 0 ? "+" : "") + x.toFixed(1) + "%"; }
  function pctCls(x) { return x === null ? "flat" : x > 0.5 ? "up" : x < -0.5 ? "down" : "flat"; }
  function ageText(d) {
    if (d === null || d === undefined) return "unknown";
    if (d < 365) return Math.round(d / 30.4) + " mo";
    return (d / 365).toFixed(1) + " yr";
  }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  var params = new URLSearchParams(window.location.search);
  var state = {
    q: params.get("q") || "",
    cat: params.get("category") || "",
    chain: params.get("chain") || "",
    mintvl: Number(params.get("mintvl") || 0),
    watchonly: params.get("watchlist") === "1",
    sort: params.get("sort") || "implied",
    dir: 1,
    selected: params.get("protocol") || (window.location.hash ? window.location.hash.slice(1) : "") || "",
  };

  // Header, stats, model note.
  $("snap").innerHTML = "Snapshot <b>" + esc(DATA.as_of) + "</b><br>" + esc(DATA.source) + "<br>Watchlist floor <b>" + money(DATA.floor_usd) + "</b> · model " + esc(DATA.model_version);
  var watchRows = rows.filter(function (r) { return r.on_watchlist; });
  var totalImplied = rows.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
  var med = rows.slice().sort(function (a, b) { return a.implied_value_usd - b.implied_value_usd; })[Math.floor(rows.length / 2)].implied_value_usd;
  $("stats").innerHTML =
    stat(rows.length, "protocols ranked") + stat(watchRows.length + " / " + DATA.watchlist.length, "watchlist covered") +
    stat(money(med), "median implied value") + stat(money(totalImplied), "total implied value") +
    stat(money(rows[0].implied_value_usd), "#1 · " + rows[0].name);
  function stat(v, label) { return '<div class="stat"><b>' + esc(String(v)) + '</b><span>' + esc(label) + '</span></div>'; }
  $("model-note").textContent = DATA.model_note;
  $("foot-asof").textContent = DATA.as_of;
  $("foot-src").textContent = DATA.source;

  // Filter options.
  var cats = [], chains = [];
  rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  cats.sort(); chains.sort();
  cats.forEach(function (c) { $("cat").appendChild(opt(c, c)); });
  chains.forEach(function (c) { $("chain").appendChild(opt(c, c)); });
  function opt(v, t) { var o = document.createElement("option"); o.value = v; o.textContent = t; return o; }

  // Controls.
  $("q").value = state.q; $("cat").value = state.cat; $("chain").value = state.chain;
  $("mintvl").value = String(state.mintvl); $("watchonly").checked = state.watchonly; $("sort").value = state.sort;
  ["q", "cat", "chain", "mintvl", "watchonly", "sort"].forEach(function (id) {
    $(id).addEventListener("input", function () {
      state.q = $("q").value; state.cat = $("cat").value; state.chain = $("chain").value;
      state.mintvl = Number($("mintvl").value); state.watchonly = $("watchonly").checked; state.sort = $("sort").value;
      render();
    });
  });
  $("reset").addEventListener("click", function () {
    state.q = ""; state.cat = ""; state.chain = ""; state.mintvl = 0; state.watchonly = false; state.sort = "implied";
    $("q").value = ""; $("cat").value = ""; $("chain").value = ""; $("mintvl").value = "0"; $("watchonly").checked = false; $("sort").value = "implied";
    render();
  });

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return rows.filter(function (r) {
      if (state.watchonly && !r.on_watchlist) return false;
      if (r.tvl_usd < state.mintvl) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (q && (r.name + " " + r.slug + " " + (r.category || "")).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function sorted(list) {
    var key = state.sort, dir = state.dir;
    var get = {
      rank: function (r) { return r.rank; }, name: function (r) { return r.name.toLowerCase(); },
      category: function (r) { return (r.category || "zzz").toLowerCase(); },
      tvl: function (r) { return r.tvl_usd; }, growth: function (r) { return r.change_7d === null ? -999 : r.change_7d; },
      age: function (r) { return r.age_days === null ? -1 : r.age_days; },
      chains: function (r) { return r.chains.length; }, implied: function (r) { return r.implied_value_usd; },
    }[key] || function (r) { return r.implied_value_usd; };
    return list.slice().sort(function (a, b) {
      var x = get(a), y = get(b);
      return (x < y ? -1 : x > y ? 1 : a.rank - b.rank) * (key === "implied" || key === "tvl" || key === "growth" || key === "age" ? -dir : dir);
    });
  }

  function render() {
    var list = sorted(filtered());
    $("count").textContent = "Showing " + list.length + " of " + rows.length + " ranked protocols" +
      (state.watchonly ? " · watchlist only" : "") + (state.cat ? " · " + state.cat : "") + (state.chain ? " · " + state.chain : "");
    $("empty").hidden = list.length > 0;
    var html = "";
    list.forEach(function (r) {
      html += '<tr data-slug="' + esc(r.slug) + '"' + (r.slug === state.selected ? ' class="sel"' : "") + ">" +
        '<td class="num">' + r.rank + "</td>" +
        '<td><span class="name">' + esc(r.name) + '</span> <span class="slug">' + esc(r.slug) + "</span>" +
        (r.on_watchlist ? ' <span class="badge watch">Watchlist</span>' : "") + "</td>" +
        "<td>" + esc(r.category || "—") + "</td>" +
        '<td class="num">' + money(r.tvl_usd) + "</td>" +
        '<td class="num ' + pctCls(r.change_7d) + '">' + pct(r.change_7d) + "</td>" +
        '<td class="num">' + ageText(r.age_days) + "</td>" +
        '<td class="num">' + r.chains.length + " · " + esc(r.chains.slice(0, 2).join(", ")) + (r.chains.length > 2 ? " +" + (r.chains.length - 2) : "") + "</td>" +
        '<td class="num implied">' + money(r.implied_value_usd) + "</td>" +
        '<td class="farmcell">' + esc(r.farm_steps[0].slice(0, 64)) + "…</td></tr>";
    });
    $("rows").innerHTML = html;
    document.querySelectorAll("#rows tr").forEach(function (tr) {
      tr.addEventListener("click", function () { select(tr.getAttribute("data-slug")); });
    });
    renderDetail();
  }

  function select(slug) {
    state.selected = slug;
    try { window.history.replaceState(null, "", "#" + slug); } catch (e) { /* file:// */ }
    render();
    var d = $("detail");
    if (d && !d.hidden) d.scrollIntoView({ block: "nearest" });
  }

  function renderDetail() {
    var d = $("detail");
    var r = rows.filter(function (x) { return x.slug === state.selected; })[0];
    if (!r) { d.hidden = true; d.innerHTML = ""; return; }
    var m = r.model;
    var math = money(r.tvl_usd) + " TVL × " + m.category_multiple.toFixed(3) + " (" + esc(r.category || "no category") + " multiple" +
      (m.comparables ? ", median of " + m.comparables + " live-token comparables" : ", global median — fewer than 3 comparables in this category") + ")" +
      " × " + m.growth_multiplier.toFixed(3) + " growth" +
      " × " + m.maturity_multiplier.toFixed(3) + " maturity" +
      " × " + m.breadth_multiplier.toFixed(3) + " breadth (" + m.chain_count + " chain" + (m.chain_count === 1 ? "" : "s") + ")" +
      " = " + money(r.implied_value_usd);
    d.hidden = false;
    d.innerHTML =
      '<button class="close" type="button" id="detail-close">Close ✕</button>' +
      "<h2>#" + r.rank + " · " + esc(r.name) + "</h2>" +
      '<p class="meta"><b>' + esc(r.slug) + "</b> · " + esc(r.category || "no category") + " · " + esc(r.chains.join(", ")) +
      " · TVL <b>" + money(r.tvl_usd) + "</b> · 7-day <b>" + pct(r.change_7d) + "</b> · listed <b>" + esc(r.listed_at || "unknown") +
      "</b> (" + ageText(r.age_days) + " with no token recorded)" + (r.on_watchlist ? ' · <span class="badge watch">On the watchlist</span>' : "") + "</p>" +
      "<h3>Implied value — " + money(r.implied_value_usd) + "</h3>" +
      '<p class="math">' + esc(math) + "</p>" +
      "<h3>How to farm it — 5 steps</h3><ol>" +
      r.farm_steps.map(function (s, i) { return "<li><b>Step " + (i + 1) + ".</b> " + esc(s) + "</li>"; }).join("") + "</ol>" +
      '<p class="fine">This protocol records no token in the snapshot. That is the record, not proof — check its own site before acting, and never farm with money you cannot afford to lose.</p>';
    $("detail-close").addEventListener("click", function () { state.selected = ""; render(); });
  }

  // Sortable headers.
  document.querySelectorAll("#board thead th[data-sort]").forEach(function (th) {
    th.addEventListener("click", function () {
      var k = th.getAttribute("data-sort");
      if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = 1; }
      $("sort").value = (k === "rank" || k === "category" || k === "chains") ? state.sort : k;
      render();
    });
  });

  // Live-token table (set aside, never ranked).
  $("liverows").innerHTML = live.map(function (p) {
    return "<tr><td><span class='name'>" + esc(p.name) + '</span> <span class="slug">' + esc(p.slug) + "</span></td>" +
      "<td>" + esc(p.category || "—") + '</td><td class="num">' + money(p.mcap_usd) + '</td><td class="num">' + money(p.tvl_usd) +
      '</td><td class="num">' + p.multiple.toFixed(2) + "×</td></tr>";
  }).join("");

  render();
})();
