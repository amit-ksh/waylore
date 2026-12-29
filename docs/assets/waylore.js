/* Shared by the four Waylore documents: theme, nav, icons, original art, app mockups, diagrams. */
(function () {
  const APP = "Waylore";
  const root = document.documentElement;
  const asked = new URLSearchParams(location.search).get("theme");
  let saved = null;
  try { saved = localStorage.getItem("waylore-theme"); } catch (e) {}
  root.dataset.theme = asked || saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  const icon = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    trips: '<rect x="4" y="7" width="16" height="13" rx="3"/><path d="M9 7V4h6v3"/>',
    crew: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3.5 3.5 0 010 7M18 14c2 1 3 3 3 6"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    bell: '<path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4"/>',
    pin: '<path d="M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    check: '<path d="M5 13l4 4L19 7"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="3"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    camera: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    link: '<path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>'
  };
  const ic = (n) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icon[n]}</svg>`;

  const logo = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 31s11-9.5 11-18A11 11 0 105 13c0 8.5 11 18 11 18z" fill="#f26b1d"/><path d="M16 6l2.2 4.8L23 13l-4.8 2.2L16 20l-2.2-4.8L9 13l4.8-2.2z" fill="#fff"/></svg>';

  // Original flat art. Simple city shapes, drawn for this project.
  const sky = (c) => `<rect width="200" height="140" fill="${c}"/>`;
  const sun = '<circle cx="160" cy="30" r="14" fill="#f6c945"/>';
  const ground = (c) => `<path d="M0 112q50-12 100 0t100 0v28H0z" fill="${c}"/>`;
  const windows = (x, y, n, gap) => Array.from({ length: n }, (_, i) => `<path d="M${x + i * gap} ${y + 12}v-8a4 4 0 018 0v8z" fill="#7c2f3a"/>`).join("");
  const art = {
    palace: sky("#cfeaf6") + sun + '<g fill="#e58a7b"><path d="M42 112V66h20V48q10-16 20 0v-8q18-26 36 0v8q10-16 20 0v18h20v46z"/></g>' +
      windows(52, 70, 8, 13) + windows(52, 90, 8, 13) + windows(87, 46, 3, 10) + '<g stroke="#b85c56" stroke-width="3"><path d="M42 66h116M42 86h116"/></g>' + ground("#7fae54"),
    fort: sky("#d8eef2") + sun + '<path d="M0 118L58 58l34 30 30-42 78 72z" fill="#a9c46c"/><path d="M76 82h78v-18h-8v6h-8v-6h-8v6h-8v-12q-7-12-14 0v12h-8v-6h-8v6h-8v-6h-8z" fill="#e8b26a"/>' + windows(84, 66, 5, 14) + ground("#5f9446"),
    garden: sky("#e4f1d9") + sun + '<g fill="#cfeaf6" stroke="#4f7d6b" stroke-width="3"><path d="M34 112V82a22 22 0 0144 0v30zM122 112V82a22 22 0 0144 0v30zM74 112V66a26 30 0 0152 0v46z"/></g><path d="M100 36v-14M56 60v50M144 60v50M100 44v66M74 82h52M34 92h44M122 92h44" stroke="#4f7d6b" stroke-width="2" fill="none"/>' + ground("#86b35a"),
    lake: sky("#d3ecf7") + sun + '<path d="M0 74l46-30 38 30 44-40 72 40v12H0z" fill="#9cc078"/><path d="M62 92V68h14V58q8-12 16 0v10h16V58q8-12 16 0v10h14v24z" fill="#e8c07a"/>' + windows(70, 72, 5, 13) + '<rect y="92" width="200" height="48" fill="#5bc4e8"/><path d="M30 106h40M110 116h52M60 128h34" stroke="#d7f3fc" stroke-width="3" stroke-linecap="round"/>',
    food: sky("#fde8d3") + '<ellipse cx="100" cy="104" rx="76" ry="20" fill="#fff"/><g fill="#e0913c"><ellipse cx="72" cy="90" rx="30" ry="21"/><ellipse cx="128" cy="90" rx="30" ry="21"/><ellipse cx="100" cy="72" rx="32" ry="23" fill="#eda64f"/></g><g stroke="#b86a22" stroke-width="3" fill="none"><path d="M86 66q14-9 28 0M60 88q12-7 24 0M116 88q12-7 24 0"/></g><path d="M88 40q-8-10 0-20M110 42q-8-10 0-20" stroke="#c9a58b" stroke-width="4" fill="none" stroke-linecap="round"/>',
    bazaar: sky("#e6e3f7") + '<g fill="#e58a7b"><path d="M16 118V54h52v64zM74 118V44h52v74zM132 118V54h52v64z"/></g><g fill="#7c2f3a"><path d="M26 118V88a16 16 0 0132 0v30zM84 118V82a16 16 0 0132 0v36zM142 118V88a16 16 0 0132 0v30z"/></g><path d="M12 54h60l-6 14H18zM70 44h60l-6 14H76zM128 54h60l-6 14h-48z" fill="#f26b1d"/><path d="M10 26q90 26 180 0" stroke="#646877" fill="none"/>' + ground("#c9b79a")
  };
  const pic = (name, cls) => `<svg class="art ${cls || ""}" viewBox="0 0 200 140" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${name} illustration">${art[name]}</svg>`;

  const mapSvg = `<svg class="map" viewBox="0 0 400 420" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Example quest map">
    <rect x="-600" y="-300" width="1600" height="1100" fill="var(--mint)"/>
    <g stroke="var(--surface)" stroke-width="12" fill="none" stroke-linecap="round"><path d="M-600 90h1600M-600 220h1600M-600 340h1600M80-300v1100M220-300v1100M330-300v1100"/></g>
    <path d="M250 250q60 20 90 80t70 40v60H250z" fill="#7fbf6a" opacity=".45"/>
    <path d="M80 340V220h140V90h110" stroke="#f26b1d" stroke-width="6" fill="none" stroke-dasharray="1 13" stroke-linecap="round"/>
    ${[[80, 340, 1, 1], [220, 220, 2, 0], [330, 90, 3, 0]].map(([x, y, n, d]) => `<g transform="translate(${x} ${y})"><circle r="19" fill="${d ? "#236b3e" : "#f26b1d"}" stroke="#fff" stroke-width="4"/><text y="6" text-anchor="middle" font-size="17" font-weight="900" fill="#fff">${n}</text></g>`).join("")}
    ${[[130, 150], [285, 180], [160, 385]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="11" fill="var(--surface)" stroke="#f26b1d" stroke-width="4"/></g>`).join("")}
    <circle cx="120" cy="280" r="10" fill="#2b7de9" stroke="#fff" stroke-width="4"/></svg>`;

  const quest = (p, title, meta, type, label, on) =>
    `<div class="quest ${on ? "on" : ""}">${pic(p)}<div><small>${meta}</small><b>${title}</b><span class="tag ${type}">${label}</span></div></div>`;

  const nav = [["home", "Home"], ["flag", "Quests"], ["trips", "Trips"], ["crew", "Crew"], ["me", "Me"]];
  const items = (active) => nav.map(([i, l]) => `<div class="navitem ${l === active ? "on" : ""}">${ic(i)}<span>${l}</span></div>`).join("");
  const top = (t, sub) => `<div class="row between"><div><div class="muted small">${sub}</div><p class="title">${t}</p></div><div class="row"><span class="roundbtn">${ic("bell")}</span><span class="avatar">A</span></div></div>`;

  const suggest = (p, title, meta, added) =>
    `<div class="quest">${pic(p)}<div class="grow"><small>${meta}</small><b>${title}</b><div class="row"><span class="btn sm ${added ? "soft" : ""}">${ic(added ? "check" : "plus")}${added ? "Added" : "Add"}</span><span class="heart">${ic("heart")}${added ? 2 : 0}</span></div></div></div>`;
  const quoted = `<div class="quote">“The exact sentence from the web page appears here.”<div class="source">${ic("link")}Source site · searched today</div><span class="small report">Report wrong</span></div>`;

  const screens = {
    home: ["Home", () => `${top("Where to?", "Plan a trip")}
      <div class="row"><div class="search filled">${ic("search")}Bengaluru</div><span class="chip">${ic("clock")}3 to 4 Jan</span></div>
      <div class="row"><span class="chip on">For you</span><span class="chip">Food</span><span class="chip">Sights</span><span class="chip">Events</span></div>
      <div class="split"><div class="list">${suggest("palace", "Bangalore Palace", "Sight", true)}${suggest("food", "VV Puram food street", "Food", false)}${suggest("bazaar", "Commercial Street walk", "Activity", false)}<div class="skeleton"><span></span>Searching for events on your dates…</div></div>
      <div class="list pane"><div class="sheet"><b>Your main quest</b>${quest("palace", "Bangalore Palace", "Day 1 · stop 1", "main", "Main quest")}<div class="muted small">Add two more stops, or let Waylore fill the day.</div><span class="btn">Invite your crew</span></div></div></div>`],
    quests: ["Quests", () => `${top("Garden City day", "Day 1 · 1 of 3 done")}<div class="bar"><i style="width:33%"></i></div>
      <div class="split">${mapSvg}<div class="list">
      ${quest("palace", "Bangalore Palace", "Stop 1", "done", "Verified here · +100")}${quest("garden", "Lalbagh Glass House", "Stop 2 · 2 km", "main", "Main quest", true)}${quest("lake", "Ulsoor Lake", "Stop 3 · golden hour", "main", "Main quest")}${quest("food", "VV Puram food street", "Side · 900 m", "side", "+40")}</div></div>`],
    place: ["Quests", () => `<div class="row between"><span class="roundbtn">${ic("back")}</span><span class="tag main">Main quest · stop 2</span></div>
      <div class="split"><div class="list">${pic("garden", "place-art")}<span class="btn">${ic("camera")}Check in</span><span class="small muted center">Not there? Mark it visited for fewer points.</span><div class="sheet"><p class="title">Lalbagh Glass House</p>${quoted}</div></div>
      <div class="list pane"><div class="sheet"><b>Ask the guide</b><span class="chip">When was this built?</span><span class="chip">Where can we eat after this?</span></div>
      <div class="sheet"><b>Your crew here</b><div class="row stack"><span class="avatar">A</span><span class="avatar">R</span><span class="avatar">M</span></div></div></div></div>`],
    speak: ["Crew", () => `${top("Your turn", "Only you see your budget")}
      <div class="split"><div class="list"><div class="hero-card">${pic("bazaar", "speak-art")}<b>Tell us about your ideal day</b><div class="muted small">About 30 seconds</div><p></p><button class="mic listening" aria-label="Recording">${ic("mic")}</button><div class="small">Listening…</div></div></div>
      <div class="list pane"><div class="sheet"><b>We heard</b><div class="row" style="flex-wrap:wrap"><span class="chip on">Gardens</span><span class="chip on">Street food</span><span class="chip on">Slow mornings</span><span class="chip">Vegetarian</span></div>
      <b>${ic("lock")} Daily limit (private)</b><div class="bar"><i style="width:45%"></i></div><div class="muted small">₹2,500 a day</div><span class="btn">Looks right</span></div></div></div>`],
    vote: ["Trips", () => `${top("Pick a plan", "3 of 4 voted · all fit everyone")}
      <div class="split"><div class="list">${quest("palace", "Garden City day", "3 stops · easy pace", "main", "2 votes", true)}${quest("lake", "Lakes and sunset", "3 stops · more walking", "side", "1 vote")}${quest("food", "Eat around VV Puram", "5 stops · mostly food", "side", "0 votes")}</div>
      <div class="list pane"><div class="sheet"><b>Why it fits</b><div>${ic("check")} Gardens and street food</div><div>${ic("check")} Starts after 10 AM</div><div>${ic("check")} Within every private limit</div><span class="btn">Vote for this</span></div></div></div>`]
  };

  const sizes = { phone: [360, 740], tablet: [820, 640], desktop: [1200, 740] };
  function mockup(el) {
    const [w, h] = sizes[el.dataset.device || "phone"];
    const [active, body] = screens[el.dataset.screen || "home"];
    el.innerHTML = `<div class="device ${w > 500 ? "big" : ""}" style="width:${w}px;height:${h}px" inert><div class="app">
      <nav class="app-nav"><div class="brand label-app">${logo}${APP}</div>${items(active)}</nav>
      <div class="app-main"><div class="scr">${body()}</div><div class="tabbar">${items(active)}</div>${el.dataset.screen === "quests" ? `<button class="mic fab" aria-label="Ask the guide">${ic("mic")}</button>` : ""}</div></div></div>`;
    const fit = () => {
      const max = Number(el.dataset.max) || w;
      const box = getComputedStyle(el.parentElement);
      const room = el.parentElement.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight);
      const s = Math.min(1, max / w, room / w);
      el.style.width = w * s + "px";
      el.style.height = h * s + "px";
      el.firstElementChild.style.transform = `scale(${s})`;
    };
    fit();
    addEventListener("resize", () => { el.style.width = "100%"; fit(); });
  }

  // Sequence diagram from data: <div data-seq='{"who":[..],"steps":[[from,to,"text"]]}'>
  function sequence(el) {
    const { who, steps } = JSON.parse(el.dataset.seq);
    const col = 190, W = who.length * col, H = 70 + steps.length * 46;
    const x = (i) => col / 2 + i * col;
    let s = who.map((n, i) => `<line x1="${x(i)}" y1="44" x2="${x(i)}" y2="${H}" stroke="var(--line)" stroke-width="2"/><rect x="${x(i) - 80}" y="8" width="160" height="34" rx="17" fill="var(--chip)"/><text x="${x(i)}" y="30" text-anchor="middle" font-size="13" font-weight="800" fill="var(--on-chip)">${n}</text>`).join("");
    steps.forEach(([a, b, text], k) => {
      const y = 78 + k * 46;
      if (a === b) s += `<circle cx="${x(a)}" cy="${y}" r="5" fill="#f26b1d"/><text x="${x(a) + (a === who.length - 1 ? -10 : 10)}" y="${y - 6}" text-anchor="${a === who.length - 1 ? "end" : "start"}" font-size="12.5" fill="var(--ink)">${k + 1}. ${text}</text>`;
      else {
        const d = b > a ? -1 : 1;
        s += `<line x1="${x(a)}" y1="${y}" x2="${x(b)}" y2="${y}" stroke="#f26b1d" stroke-width="2"/><path d="M${x(b)} ${y}l${d * 9} -5v10z" fill="#f26b1d"/><text x="${(x(a) + x(b)) / 2}" y="${y - 7}" text-anchor="middle" font-size="12.5" fill="var(--ink)">${k + 1}. ${text}</text>`;
      }
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="display:block;margin:auto;width:100%;max-width:${W * 1.15}px;min-width:${Math.min(W, 720)}px" role="img" aria-label="Sequence diagram">${s}</svg>`;
  }

  addEventListener("DOMContentLoaded", () => {
    const pages = [["plan.html", "Plan"], ["design-system.html", "Design"], ["architecture.html", "Architecture"], ["landing.html", "Landing"]];
    const here = location.pathname.split("/").pop();
    const bar = document.createElement("header");
    bar.className = "docnav";
    bar.innerHTML = `<a class="brand" href="plan.html">${logo}${APP}</a>` +
      pages.map(([h, l]) => `<a class="tab" href="${h}" ${h === here ? 'aria-current="page"' : ""}>${l}</a>`).join("") +
      '<button class="btn soft sm" id="theme">Light / dark</button>';
    document.body.prepend(bar);
    document.getElementById("theme").onclick = () => {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("waylore-theme", root.dataset.theme); } catch (e) {}
    };
    document.querySelectorAll("[data-art]").forEach((e) => (e.innerHTML = pic(e.dataset.art)));
    document.querySelectorAll("[data-icon]").forEach((e) => (e.innerHTML = ic(e.dataset.icon)));
    document.querySelectorAll("[data-screen]").forEach(mockup);
    document.querySelectorAll("[data-seq]").forEach(sequence);
  });
})();
