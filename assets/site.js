// Shared script for every page of the XZN League site.
// Each page calls init("<page>") and the matching renderer fills #page-body.
(function () {
  // The bot's public address (no trailing slash).
  const API_BASE = "https://worker-production-241f0b49.up.railway.app";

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

  // Every franchise on the site, so any team name can be shown with its role icon and colours.
  let teamIndex = [];
  function findTeam(name) {
    const low = String(name || "").toLowerCase();
    return teamIndex.find((f) => String(f.name).toLowerCase() === low) || { name: name, icon: null, colours: [] };
  }

  // A team name as its Discord role shows it: the role icon, then the name in the role's colours.
  function teamNode(name, icon) {
    const f = findTeam(name);
    return franchiseNode({ name: f.name, icon: icon || f.icon, colours: f.colours });
  }

  function teamGames(data, name) {
    return data.games.filter((g) => g.home === name || g.away === name);
  }

  function gameLine(g, name) {
    const isHome = g.home === name;
    const opp = isHome ? g.away : g.home;
    const row = el("div", "team-game");
    const matchup = el("span", "");
    matchup.append("Wk " + (g.week ?? "-") + "  vs ", teamNode(opp));
    row.appendChild(matchup);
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
        nameCell.appendChild(teamNode(r.name, r.icon));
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

  // Overall order used for the Top 3 / 5 / 10 filters: the same ordering as the standings, across both regions.
  function overallRanks(data) {
    const rows = [...(data.standings.NA || []), ...(data.standings.EU || [])];
    rows.sort((a, b) => b.pct - a.pct || b.w - a.w || a.l - b.l || a.name.localeCompare(b.name));
    const ranks = {};
    rows.forEach((r, i) => (ranks[r.name] = i + 1));
    return ranks;
  }

  // A person's name as a blue, underlined link to their Discord profile.
  function personNode(p) {
    if (!p || !p.id) return el("span", "person-plain", p ? p.name : "");
    const a = el("a", "person", p.name);
    a.href = "https://discord.com/users/" + encodeURIComponent(p.id);
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }

  const FILTER_GROUPS = [
    { key: "top", label: "Top", options: [["3", "Top 3"], ["5", "Top 5"], ["10", "Top 10"]] },
    { key: "region", label: "Region", options: [["NA", "NA"], ["EU", "EU"]] },
    { key: "order", label: "Order", options: [["az", "A-Z"], ["za", "Z-A"]] },
  ];

  function renderTeams(data, body) {
    body.replaceChildren();
    if (!data.franchises.length) {
      showStatus(body, "No teams yet.");
      return;
    }
    const ranks = overallRanks(data);
    const state = { search: "", top: null, region: null, order: null };

    // Controls: search, then the filter chips. Clicking an active chip turns it off.
    const controls = el("div", "controls");
    const search = el("input", "search");
    search.type = "search";
    search.placeholder = "Search teams, owners, coaches or players";
    search.setAttribute("aria-label", "Search teams");
    search.addEventListener("input", () => { state.search = search.value.trim().toLowerCase(); draw(); });
    controls.appendChild(search);

    const chipRows = el("div", "chips");
    const groupKeys = { top: "top", region: "region", order: "order" };
    const chips = [];
    for (const group of FILTER_GROUPS) {
      for (const [value, text] of group.options) {
        const chip = el("button", "chip", text);
        chip.type = "button";
        chip.setAttribute("aria-pressed", "false");
        const key = groupKeys[group.key];
        chip.addEventListener("click", () => {
          // Picking a chip sets its group to that value; picking it again clears the group.
          state[key] = state[key] === value ? null : value;
          for (const c of chips) c.chip.setAttribute("aria-pressed", String(state[c.key] === c.value));
          draw();
        });
        chips.push({ chip, key, value });
        chipRows.appendChild(chip);
      }
    }
    controls.appendChild(chipRows);
    const count = el("div", "muted count");
    controls.appendChild(count);
    body.appendChild(controls);

    const grid = el("div", "grid");
    body.appendChild(grid);

    function matches(f) {
      if (state.region && f.region !== state.region) return false;
      if (state.top && !(ranks[f.name] <= Number(state.top))) return false;
      if (state.search) {
        const hay = [f.name, ...(f.owners || []).map((o) => o.name), ...f.coaches.map((c) => c.name), ...f.players.map((p) => p.name)]
          .filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(state.search)) return false;
      }
      return true;
    }

    function draw() {
      let list = data.franchises.filter(matches);
      if (state.order === "az") list.sort((a, b) => a.name.localeCompare(b.name));
      else if (state.order === "za") list.sort((a, b) => b.name.localeCompare(a.name));
      else list.sort((a, b) => (ranks[a.name] || 999) - (ranks[b.name] || 999));
      count.textContent = list.length + " of " + data.franchises.length + " teams";
      grid.replaceChildren();
      if (!list.length) {
        grid.appendChild(el("div", "status", "No teams match those filters."));
        return;
      }
      for (const f of list) grid.appendChild(teamCard(data, f));
    }

    draw();
  }

  function teamCard(data, f) {
    const card = el("div", "card");
    const head = el("div", "franchise-head");
    const title = el("h3", "");
    title.appendChild(teamNode(f.name, f.icon));
    head.appendChild(title);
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

    const owners = f.owners || (f.owner ? [f.owner] : []);
    card.appendChild(el("div", "sub-label", owners.length > 1 ? "Owners" : "Owner"));
    if (!owners.length) {
      card.appendChild(el("p", "muted", "No owner listed."));
    } else {
      const line = el("div", "people");
      owners.forEach((o, i) => {
        if (i) line.appendChild(document.createTextNode(", "));
        line.appendChild(personNode(o));
      });
      card.appendChild(line);
    }

    card.appendChild(el("div", "sub-label", "Coaches"));
    if (!f.coaches.length) {
      card.appendChild(el("p", "muted", "No coaches listed."));
    } else {
      const list = el("div", "people");
      for (const c of f.coaches) {
        const row = el("div", "coach");
        row.appendChild(personNode(c));
        row.appendChild(el("span", "tag", c.role));
        list.appendChild(row);
      }
      card.appendChild(list);
    }

    card.appendChild(el("div", "sub-label", "Players"));
    if (!f.players.length) {
      card.appendChild(el("p", "muted", "No players listed yet."));
    } else {
      const chips = el("div", "players");
      for (const p of f.players) {
        const chip = el("span", "player");
        chip.appendChild(personNode(p));
        chips.appendChild(chip);
      }
      card.appendChild(chips);
    }
    return card;
  }

  function renderProof(data, body) {
    body.replaceChildren();
    const items = data.proof || [];
    if (!items.length) {
      body.appendChild(el("div", "proof-empty", "Box scores from /report will appear here."));
      return;
    }
    const grid = el("div", "proof-grid");
    for (const p of items) {
      const card = el("div", "card proof-card");
      const title = "Wk " + (p.week ?? "-") + ": " + p.home + " " + (p.hp ?? "-") + " - " + (p.ap ?? "-") + " " + p.away;
      card.appendChild(el("div", "proof-title", title));
      if (p.available === false) {
        card.appendChild(el("p", "muted", "The box score file for this game isn't on the server."));
        grid.appendChild(card);
        continue;
      }
      const link = el("a");
      link.href = API_BASE + p.image;
      link.target = "_blank";
      link.rel = "noopener";
      const img = el("img", "proof-img");
      img.src = API_BASE + p.image;
      img.alt = title;
      img.loading = "lazy";
      img.onerror = () => {
        link.replaceChildren(el("p", "muted", "The box score couldn't be loaded."));
      };
      link.appendChild(img);
      card.appendChild(link);
      grid.appendChild(card);
    }
    body.appendChild(grid);
  }

  // Shades of one colour (as hsl text): the colour, a lighter one, a hue-shifted one and a deeper one.
  function toneSet(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const l = (max + min) / 2;
    let h = 0, sat = 0;
    if (d) {
      sat = d / (1 - Math.abs(2 * l - 1));
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    const hsl = (hh, ll) => "hsl(" + Math.round(hh) + " " + Math.round(Math.min(1, sat) * 100) + "% " +
      Math.round(Math.max(0.1, Math.min(0.92, ll)) * 100) + "%)";
    return [hex, hsl(h, l + 0.16), hsl((h + 30) % 360, l), hsl(h, l - 0.14)];
  }

  // A franchise chip: its role icon, then its name in the role's colours, flowing slowly like the Discord role.
  function franchiseNode(f) {
    const wrap = el("span", "fr");
    if (f.icon) {
      const img = el("img", "fr-icon");
      img.src = f.icon;
      img.alt = "";
      img.loading = "lazy";
      wrap.appendChild(img);
    }
    const name = el("span", "fr-name", f.name);
    const cols = f.colours || [];
    if (cols.length) {
      const p = cols.length > 1
        ? [cols[0], cols[1], toneSet(cols[0])[2], toneSet(cols[1])[3]]
        : toneSet(cols[0]);
      name.classList.add("fr-flow");
      name.style.setProperty("--fr-a", p[0]);
      name.style.setProperty("--fr-b", p[1]);
      name.style.setProperty("--fr-c", p[2]);
      name.style.setProperty("--fr-d", p[3]);
    }
    wrap.appendChild(name);
    return wrap;
  }

  // Transaction text as written, with the franchise name (or its @mention) turned into a franchise chip.
  function richText(text) {
    const frag = document.createDocumentFragment();
    const names = teamIndex.map((f) => f.name).filter(Boolean).sort((a, b) => b.length - a.length);
    if (!names.length || !text) {
      frag.append(text || "");
      return frag;
    }
    const alt = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    for (const part of String(text).split(new RegExp("(@?(?:" + alt + "))", "g"))) {
      if (!part) continue;
      const bare = part.replace(/^@/, "");
      if (names.includes(bare)) frag.appendChild(teamNode(bare));
      else frag.append(part);
    }
    return frag;
  }

  const MOVE_KIND = { signed: "Signed", transaction: "Transaction", demand: "Demand" };

  function moveCard(it) {
    const row = el("article", "move move-" + (it.kind || "post"));

    const head = el("div", "move-head");
    head.appendChild(el("span", "move-kind", MOVE_KIND[it.kind] || "Post"));
    if (it.season) head.appendChild(el("span", "move-week", "Season " + it.season + " · Week " + (it.week ?? "-")));
    row.appendChild(head);

    const line = el("div", "move-line");
    const verb = it.kind === "signed" ? " signed to " : it.kind === "demand" ? " demanded a release from " : null;
    if (verb && it.player && it.franchise) {
      line.append(personNode(it.player), el("span", "move-verb", verb), teamNode(it.franchise.name, it.franchise.icon));
    } else {
      line.appendChild(richText(it.text || ""));
    }
    row.appendChild(line);

    const facts = [["Coach", it.coach], ["Owner", it.owner], ["Roster", it.roster], ["Reason", it.reason]]
      .filter(([, value]) => value);
    if (facts.length) {
      const dl = el("dl", "move-facts");
      for (const [label, value] of facts) {
        const fact = el("div", "move-fact");
        fact.appendChild(el("dt", "", label));
        const dd = el("dd", "");
        if (typeof value === "string") dd.textContent = value;
        else dd.appendChild(personNode(value));
        fact.appendChild(dd);
        dl.appendChild(fact);
      }
      row.appendChild(dl);
    }

    row.appendChild(el("div", "move-time muted", new Date(it.ts).toLocaleString()));
    return row;
  }

  function renderMoves(data, body) {
    body.replaceChildren();
    const moves = data.moves || { transactions: [], demands: [] };
    const sections = [
      ["Transactions", moves.transactions, "No transactions yet."],
      ["Demands", moves.demands, "No demands yet."],
    ];
    for (const [title, items, empty] of sections) {
      const card = el("div", "card");
      card.appendChild(el("div", "panel-title", title));
      if (!items.length) {
        card.appendChild(el("p", "muted", empty));
      } else {
        const list = el("div", "moves");
        for (const it of items) list.appendChild(moveCard(it));
        card.appendChild(list);
      }
      body.appendChild(card);
    }
  }

  function scheduleRow(g) {
    const row = el("div", "game");
    row.appendChild(el("div", "wk", "Wk " + (g.week ?? "-")));
    const teams = el("div", "teams");
    teams.append(teamNode(g.home), " vs ", teamNode(g.away));
    row.appendChild(teams);
    if (g.status === "scheduled") {
      row.appendChild(el("div", "score when", g.time || "TBD"));
      row.appendChild(el("div", "pill scheduled", "Upcoming"));
    } else {
      row.appendChild(el("div", "score", g.status === "forfeit" ? "Forfeit" : g.hp + " - " + g.ap));
      row.appendChild(el("div", "pill " + g.status, g.status === "forfeit" ? "Forfeit" : "Final"));
    }
    return row;
  }

  function renderSchedule(data, body) {
    body.replaceChildren();
    if (!data.games.length) {
      showStatus(body, "No games scheduled yet.");
      return;
    }

    // This week: the games still to play in the current week, in the order they were scheduled.
    const thisWeek = data.games.filter((g) => g.status === "scheduled" && g.week === data.week)
      .sort((a, b) => (a.ts || 0) - (b.ts || 0));
    const current = el("div", "card");
    current.appendChild(el("div", "panel-title", "This week · Week " + data.week));
    if (!thisWeek.length) {
      current.appendChild(el("p", "muted", "No games scheduled for this week yet."));
    } else {
      const list = el("div", "game-list");
      for (const g of thisWeek) list.appendChild(scheduleRow(g));
      current.appendChild(list);
    }
    body.appendChild(current);

    // Every week, grouped, with results where they are in.
    const weeks = [...new Set(data.games.map((g) => g.week ?? 0))].sort((a, b) => a - b);
    for (const w of weeks) {
      const games = data.games.filter((g) => (g.week ?? 0) === w);
      const block = el("div", "week-block");
      block.appendChild(el("div", "panel-title", w ? "Week " + w : "No week"));
      const list = el("div", "game-list");
      for (const g of games) list.appendChild(scheduleRow(g));
      block.appendChild(list);
      body.appendChild(block);
    }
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
        const span = el("span", "");
        if (g.status === "scheduled") {
          span.append("Wk " + (g.week ?? "-") + ": ", teamNode(g.home), " vs ", teamNode(g.away));
        } else {
          span.append(teamNode(g.home), " " + (g.hp ?? "-") + " - " + (g.ap ?? "-") + " ", teamNode(g.away));
        }
        track.appendChild(span);
      }
    }
  }

  // A season reset is announced at the top of every page for a week.
  function showResetNotice(data) {
    const node = $("announce");
    if (!node || !data.reset_at) return;
    const when = new Date(data.reset_at);
    if (Number.isNaN(when.getTime()) || Date.now() - when.getTime() > 7 * 24 * 60 * 60 * 1000) return;
    node.replaceChildren(
      el("b", "", "Season reset"),
      document.createTextNode("The season was reset on " + when.toLocaleString() + ". Team records, the schedule and " +
        "franchise owners are starting over, and the franchises are open for owners to claim.")
    );
    node.hidden = false;
  }

  function setMeta(data) {
    document.querySelectorAll("[data-season]").forEach((n) => (n.textContent = data.season));
    document.querySelectorAll("[data-week]").forEach((n) => (n.textContent = data.week));
    document.querySelectorAll("[data-members]").forEach((n) => (n.textContent = data.members ?? "-"));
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
    proof: renderProof,
    transactions: renderMoves,
  };

  // Called by each page. The home page only needs the header numbers and the ticker.
  // Counts one view of the home page and shows the total.
  async function countView() {
    const node = document.querySelector("[data-views]");
    if (!node) return;
    try {
      const res = await fetch(API_BASE + "/api/league/views", { method: "POST" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      node.textContent = Number((await res.json()).total).toLocaleString();
    } catch (err) {
      node.textContent = "-";
    }
  }

  window.init = async function init(page) {
    if (page === "home") countView();
    const body = $("page-body");
    const data = await fetchLeague();
    if (!data) {
      if (body) showStatus(body, "The league server is waking up. Give it a minute, then refresh the page.", true);
      return;
    }
    teamIndex = data.franchises || [];
    setMeta(data);
    showResetNotice(data);
    renderTicker(data);
    if (body && RENDERERS[page]) {
      try {
        RENDERERS[page](data, body);
      } catch (err) {
        console.error(err);
        showStatus(body, "This page could not be shown: " + (err && err.message ? err.message : err), true);
      }
    }
  };
})();
