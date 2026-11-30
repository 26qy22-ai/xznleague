// Shared script for every page of the XZN League site.
// Each page calls init("<page>") and the matching renderer fills #page-body.
(function () {
  // The bot's public address (no trailing slash).
  const API_BASE = "https://utilities-xpt1.onrender.com";

  const $ = (id) => document.getElementById(id);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function showStatus(container, message, isError) {
    container.replaceChildren(el("div", "status" + (isError ? " error" : ""), message));
  }

  // Only https addresses from the API are used for pictures.
  function iconNode(url, name) {
    if (typeof url === "string" && url.startsWith("https://")) {
      const img = el("img", "team-icon");
      img.src = url;
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      return img;
    }
    const letters = (name || "?").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";
    return el("div", "team-fallback", letters);
  }

  function pct(v) {
    return Number(v || 0).toFixed(3).replace(/^0/, "");
  }

  function signed(n) {
    return (n > 0 ? "+" : "") + n;
  }

  function signClass(n) {
    return n > 0 ? "pos" : n < 0 ? "neg" : "";
  }

  function recordOf(data, name) {
    for (const region of ["NA", "EU"]) {
      const row = (data.standings[region] || []).find((r) => r.name === name);
      if (row) return row;
    }
    return { w: 0, l: 0, pct: 0, diff: 0, rank: null };
  }

  function teamGames(data, name) {
    return data.games.filter((g) => g.home === name || g.away === name);
  }

  function gameLine(g, name) {
    const isHome = g.home === name;
    const opp = isHome ? g.away : g.home;
    const row = el("div", "team-game");
    row.appendChild(el("span", "", "Wk " + (g.week ?? "-") + "  vs " + opp));
    if (g.status === "scheduled") {
      row.appendChild(el("span", "muted", "Upcoming"));
    } else {
      const mine = isHome ? g.hp : g.ap;
      const theirs = isHome ? g.ap : g.hp;
      const won = mine > theirs;
      row.appendChild(el("span", won ? "pos" : "neg", (won ? "W " : "L ") + mine + "-" + theirs));
    }
    return row;
  }

  // ---------- renderers ----------

  function renderStandings(data, body) {
    body.replaceChildren();
    for (const region of ["NA", "EU"]) {
      const rows = data.standings[region] || [];
      const card = el("div", "card");
      card.appendChild(el("div", "panel-title", region));
      if (!rows.length) {
        card.appendChild(el("p", "muted", "No " + region + " teams yet."));
        body.appendChild(card);
        continue;
      }
      const wrap = el("div", "table-wrap");
      const table = el("table");
      const head = el("tr");
      for (const h of ["#", "Team", "W", "L", "Pct", "Diff"]) head.appendChild(el("th", "", h));
      table.appendChild(el("thead")).appendChild(head);
      const tbody = el("tbody");
      for (const r of rows) {
        const tr = el("tr");
        tr.appendChild(el("td", "rank", r.rank));
        const nameCell = el("td");
        const teamWrap = el("div", "team-cell");
        teamWrap.appendChild(iconNode(r.icon, r.name));
        teamWrap.appendChild(el("span", "", r.name));
        nameCell.appendChild(teamWrap);
        tr.appendChild(nameCell);
        tr.appendChild(el("td", "num", r.w));
        tr.appendChild(el("td", "num", r.l));
        tr.appendChild(el("td", "num", pct(r.pct)));
        tr.appendChild(el("td", "num " + signClass(r.diff), signed(r.diff)));
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      wrap.appendChild(table);
      card.appendChild(wrap);
      body.appendChild(card);
    }
  }

  function renderTeams(data, body) {
    body.replaceChildren();
    if (!data.franchises.length) {
      showStatus(body, "No teams yet.");
      return;
    }
    const grid = el("div", "grid");
    for (const f of data.franchises) {
      const card = el("div", "card");
      const head = el("div", "franchise-head");
      head.appendChild(iconNode(f.icon, f.name));
      head.appendChild(el("h3", "", f.name));
      head.appendChild(el("span", "tag", f.region));
      card.appendChild(head);

      const rec = recordOf(data, f.name);
      const stats = el("div", "record");
      for (const [label, value] of [
        ["Wins", rec.w],
        ["Losses", rec.l],
        ["Pct", pct(rec.pct)],
        ["Rank", rec.rank ? "#" + rec.rank : "-"],
      ]) {
        const s = el("div", "stat");
        s.appendChild(el("b", "", value));
        s.appendChild(el("span", "", label));
        stats.appendChild(s);
      }
      card.appendChild(stats);

      const games = teamGames(data, f.name);
      card.appendChild(el("div", "sub-label", "Games"));
      if (!games.length) {
        card.appendChild(el("p", "muted", "No games yet."));
      } else {
        const list = el("div", "team-games");
        for (const g of games) list.appendChild(gameLine(g, f.name));
        card.appendChild(list);
      }

      card.appendChild(el("div", "sub-label", "Players"));
      if (!f.players.length) {
        card.appendChild(el("p", "muted", "No players listed yet."));
      } else {
        const chips = el("div", "players");
        for (const p of f.players) chips.appendChild(el("span", "player", p));
        card.appendChild(chips);
      }
      grid.appendChild(card);
    }
    body.appendChild(grid);
  }

  function renderSchedule(data, body) {
    body.replaceChildren();
    if (!data.games.length) {
      showStatus(body, "No games yet.");
      return;
    }
    const list = el("div", "game-list");
    const sorted = [...data.games].sort((a, b) => (a.week || 0) - (b.week || 0));
    for (const g of sorted) {
      const row = el("div", "game");
      row.appendChild(el("div", "wk", "Wk " + (g.week ?? "-")));
      row.appendChild(el("div", "teams", g.home + " vs " + g.away));
      row.appendChild(el("div", "score", g.status === "scheduled" ? "-" : g.hp + " - " + g.ap));
      const label = g.status === "scheduled" ? "Scheduled" : g.status === "forfeit" ? "Forfeit" : "Final";
      row.appendChild(el("div", "pill " + g.status, label));
      list.appendChild(row);
    }
    body.appendChild(list);
  }

  function renderPickups(data, body) {
    body.replaceChildren();
    const rows = data.pickups || [];
    if (!rows.length) {
      showStatus(body, "No pickup games have been played yet.");
      return;
    }
    const card = el("div", "card");
    card.appendChild(el("div", "panel-title", "Leaderboard, best MMR first"));
    const wrap = el("div", "table-wrap");
    const table = el("table");
    const head = el("tr");
    for (const h of ["#", "Player", "MMR", "Peak", "W", "L", "Win %", "Games", "Streak", "Best streak"]) {
      head.appendChild(el("th", "", h));
    }
    table.appendChild(el("thead")).appendChild(head);
    const tbody = el("tbody");
    for (const r of rows) {
      const tr = el("tr");
      tr.appendChild(el("td", "rank", r.rank));
      tr.appendChild(el("td", "", r.name));
      tr.appendChild(el("td", "num", r.mmr));
      tr.appendChild(el("td", "num", r.peak));
      tr.appendChild(el("td", "num", r.wins));
      tr.appendChild(el("td", "num", r.losses));
      tr.appendChild(el("td", "num", pct(r.winrate)));
      tr.appendChild(el("td", "num", r.games));
      tr.appendChild(el("td", "num " + signClass(r.streak), signed(r.streak)));
      tr.appendChild(el("td", "num", r.peak_streak));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    card.appendChild(wrap);
    body.appendChild(card);
  }

  function renderTicker(data) {
    const track = $("ticker");
    if (!track) return;
    const recent = data.games.filter((g) => g.status !== "scheduled").slice(-10);
    const upcoming = data.games.filter((g) => g.status === "scheduled").slice(0, 6);
    const items = [...recent, ...upcoming];
    track.replaceChildren();
    if (!items.length) {
      track.appendChild(el("span", "", "No games yet this season"));
      return;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const g of items) {
        const text = g.status === "scheduled"
          ? "Wk " + (g.week ?? "-") + ": " + g.home + " vs " + g.away
          : g.home + " " + (g.hp ?? "-") + " - " + (g.ap ?? "-") + " " + g.away;
        track.appendChild(el("span", "", text));
      }
    }
  }

  function setMeta(data) {
    document.querySelectorAll("[data-season]").forEach((n) => (n.textContent = data.season));
    document.querySelectorAll("[data-week]").forEach((n) => (n.textContent = data.week));
    const updated = $("updated");
    if (updated) updated.textContent = "Updated " + new Date(data.updated).toLocaleString();
  }

  // The bot's free host can take a while to wake up, so give each try 20 seconds and retry once.
  async function fetchLeague() {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(API_BASE + "/api/league", { cache: "no-cache", signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error("HTTP " + res.status);
        return await res.json();
      } catch (err) {
        clearTimeout(timer);
        if (attempt === 0) await new Promise((r) => setTimeout(r, 3000));
      }
    }
    return null;
  }

  const RENDERERS = {
    standings: renderStandings,
    teams: renderTeams,
    schedule: renderSchedule,
    pickups: renderPickups,
  };

  // Called by each page. The home page only needs the header numbers and the ticker.
  window.init = async function init(page) {
    const body = $("page-body");
    const data = await fetchLeague();
    if (!data) {
      if (body) showStatus(body, "The league server is waking up. Give it a minute, then refresh the page.", true);
      return;
    }
    setMeta(data);
    renderTicker(data);
    if (body && RENDERERS[page]) RENDERERS[page](data, body);
  };
})();
