import { motion } from "motion/react";
import { go } from "./App";
import { Icon, Logo, Scene } from "./ui";

const rise = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 120, damping: 18 } },
} as const;
const group = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } };
const reveal = { initial: "hidden", whileInView: "show", viewport: { once: true, amount: 0.25 }, variants: group } as const;

const steps = [
  { n: "1", title: "Name a city", text: "Places appear at once. Web ideas fill in as they are found.", soon: false },
  { n: "2", title: "Plan with your crew", text: "Speak your preferences, keep your budget private and vote.", soon: true },
  { n: "3", title: "Play it", text: "Your plan becomes a main quest, with side quests nearby.", soon: true },
];

function CityForm() {
  return (
    <form
      className="cityform"
      onSubmit={(e) => {
        e.preventDefault();
        const city = String(new FormData(e.currentTarget).get("city")).trim();
        if (city) go(`/explore?city=${encodeURIComponent(city)}`);
      }}
    >
      <Icon name="pin" />
      <input name="city" aria-label="City" placeholder="Where are you going?" required />
      <motion.button className="btn" whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
        Explore
      </motion.button>
    </form>
  );
}

function Ring() {
  const arcs = [
    { color: "#3a7d55", length: 0.33, start: 0 },
    { color: "#f7d030", length: 0.25, start: 0.36 },
    { color: "#e58ae8", length: 0.17, start: 0.64 },
    { color: "#f28b82", length: 0.13, start: 0.84 },
  ];
  return (
    <svg className="ring" viewBox="0 0 120 120" role="img" aria-label="Example: one of three stops done">
      <circle cx="60" cy="60" r="48" className="ring-track" />
      {arcs.map((a, i) => (
        <g key={a.color} transform={`rotate(${a.start * 360 - 90} 60 60)`}>
          <motion.circle
            cx="60"
            cy="60"
            r="48"
            fill="none"
            stroke={a.color}
            strokeWidth="7"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            whileInView={{ pathLength: a.length }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, delay: 0.15 * i, ease: "easeOut" }}
          />
        </g>
      ))}
      <text x="60" y="64" className="ring-big">1</text>
      <text x="60" y="80" className="ring-small">of 3 stops</text>
    </svg>
  );
}

export default function Landing() {
  return (
    <div className="shell">
      <header className="top">
        <Logo />
        <button className="btn dark" onClick={() => go("/explore")}>
          Open app
        </button>
      </header>

      <section className="hero">
        <motion.div initial="hidden" animate="show" variants={group}>
          <motion.h1 variants={rise}>
            Plan together.
            <br />
            Then <em>play</em> the city.
          </motion.h1>
          <motion.p variants={rise} className="lede">
            Name a city and Waylore goes looking for things to do. Its guide shows you the sentence it found, or says it doesn't know.
          </motion.p>
          <motion.div variants={rise}>
            <CityForm />
          </motion.div>
          <motion.p variants={rise} className="muted small">
            No sign-in needed to explore.
          </motion.p>
        </motion.div>

        <motion.div className="device" initial={{ opacity: 0, y: 60, rotate: 2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 70, damping: 14 }}>
          <div className="photo">
            <Scene />
            <motion.div className="photo-text" initial="hidden" animate="show" variants={group}>
              <motion.h3 variants={rise}>Garden City day</motion.h3>
              <motion.div variants={rise} className="row">
                <span className="pill yellow">Main quest</span>
                <span className="pill green">Bengaluru</span>
              </motion.div>
              <motion.dl variants={rise} className="stats">
                <div><dt>Stops</dt><dd>3</dd></div>
                <div><dt>Side quests</dt><dd>5</dd></div>
                <div><dt>Days</dt><dd>2</dd></div>
              </motion.dl>
            </motion.div>
          </div>
          <div className="glass route">
            <b>Today's route</b>
            <span className="muted small">Example</span>
            <svg viewBox="0 0 260 60" aria-hidden="true">
              <motion.path d="M12 44C60 44 56 16 110 18s56 32 138 -4" fill="none" stroke="#3a7d55" strokeWidth="4" strokeDasharray="1 10" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.8, delay: 0.6 }} />
              {[[12, 44], [110, 18], [248, 14]].map(([x, y], i) => (
                <motion.circle key={x} cx={x} cy={y} r="8" fill={i === 0 ? "#3a7d55" : "#f7d030"} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.7 + i * 0.5, type: "spring" }} />
              ))}
            </svg>
          </div>
          <motion.div className="dock" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }} aria-hidden="true">
            <span className="on"><Icon name="home" /></span>
            <span><Icon name="compass" /></span>
            <span><Icon name="pin" /></span>
            <span><Icon name="mic" /></span>
          </motion.div>
        </motion.div>
      </section>

      <motion.section {...reveal}>
        <h2>From group chat to city quest</h2>
        <div className="three">
          {steps.map((s) => (
            <motion.article key={s.n} className="glass" variants={rise} whileHover={{ y: -6 }}>
              <span className="num">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              {s.soon && <span className="pill soft">Coming next</span>}
            </motion.article>
          ))}
        </div>
      </motion.section>

      <motion.section className="two" {...reveal}>
        <motion.div className="glass insights" variants={rise}>
          <Ring />
          <ul>
            <li><i style={{ background: "#3a7d55" }} />Verified here</li>
            <li><i style={{ background: "#f7d030" }} />Main quest</li>
            <li><i style={{ background: "#e58ae8" }} />Side quests</li>
            <li><i style={{ background: "#f28b82" }} />Food stops</li>
          </ul>
        </motion.div>
        <motion.div variants={rise}>
          <span className="pill soft">Coming next</span>
          <h2>One main quest. Plenty of side quests.</h2>
          <p className="lede">The day you chose is the main quest. Popular places nearby become side quests you can take or skip.</p>
        </motion.div>
      </motion.section>

      <motion.section className="two" {...reveal}>
        <motion.div variants={rise}>
          <h2>A guide that shows its work</h2>
          <p className="lede">Every answer carries the exact sentence from a web page, the link and the date. No matching sentence, no answer.</p>
        </motion.div>
        <motion.div className="glass" variants={rise}>
          <b>Where can we eat near here?</b>
          <blockquote>“The exact sentence from the page appears here.”</blockquote>
          <span className="muted small"><Icon name="link" /> Source site · date searched · Report wrong</span>
        </motion.div>
      </motion.section>

      <motion.section className="cta" {...reveal}>
        <motion.h2 variants={rise}>Where are you going next?</motion.h2>
        <motion.div variants={rise}>
          <CityForm />
        </motion.div>
      </motion.section>

      <footer className="muted small">Map and place data © OpenStreetMap contributors. Places powered by Geoapify.</footer>
    </div>
  );
}
