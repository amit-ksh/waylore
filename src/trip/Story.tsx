import { useMutation } from "@tanstack/react-query";
import { motion } from "motion/react";
import { datesText, go, onPhone } from "../lib";
import type { TabProps } from "../Trip";
import { Credit, Icon, Photo, useToast } from "../ui";

export default function Story({ data, tripId }: TabProps) {
  const toast = useToast();
  const visited = data.quests.filter((q) => q.checkins.length);
  const main = visited.filter((q) => q.type === "main").length;
  const points = data.members.reduce((n, m) => n + m.points, 0);
  const dates = datesText(data.trip.startDate, data.trip.endDate);
  const photos = visited.map((q) => q.stop.photo).filter(Boolean);
  const numbers: [string, string][] = [[String(main), "main stops"], [String(visited.length - main), "side quests"], [String(points), "points"]];

  const shareIt = useMutation({
    mutationFn: async () => {
      const { drawCard } = await import("./shareCard");
      const blob = await drawCard({ title: data.trip.name, dates, stats: numbers, photos: photos.length ? photos : [data.city.photo] });
      const file = new File([blob], `${data.trip.name.replace(/\W+/g, "-").toLowerCase()}.jpg`, { type: "image/jpeg" });
      if (onPhone() && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: data.trip.name });
        } catch (e) {
          if ((e as Error).name !== "AbortError") throw e;
        }
        return "shared";
      }
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return "saved";
    },
    onSuccess: (what) => what === "saved" && toast({ text: "Picture saved" }),
    onError: () => toast({ text: "The picture could not be made. Try again." }),
  });

  if (!visited.length)
    return (
      <div className="card stack">
        <h2>Your story starts at the first stop</h2>
        <p className="quiet">Check in somewhere and it is collected here, with your crew's photos and a picture to share.</p>
        <button className="btn" style={{ justifySelf: "start" }} onClick={() => go(`/trip/${tripId}?tab=quest`, true)}>Go to the quest</button>
      </div>
    );

  return (
    <div className="two">
      <section className="photo on-photo" style={{ aspectRatio: "4 / 5", padding: 24, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 20, borderRadius: "var(--r-l)" }}>
        <Photo photo={photos[0] ?? data.city.photo} big eager />
        <div>
          <h2 style={{ fontSize: 34 }}>{data.trip.name}</h2>
          <p>{dates}</p>
        </div>
        <dl className="stats">{numbers.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <button className="btn full" disabled={shareIt.isPending} onClick={() => shareIt.mutate()}><Icon name="share" /> {shareIt.isPending ? "Making your picture" : "Share as a picture"}</button>
      </section>
      <section>
        <div className="section-head"><h2>What you collected</h2></div>
        <ul className="shots" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
          {visited.map((q, i) => {
            const own = q.checkins.find((c) => c.photo)?.photo;
            return (
              <motion.li key={q._id} className="photo shot on-photo" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                {own ? <img src={own} alt="" loading="lazy" /> : <Photo photo={q.stop.photo} />}
                <div className="open"><h3>{q.stop.name}</h3><small>{q.checkins.map((c) => c.name).join(", ")}</small>{!own && <Credit photo={q.stop.photo} />}</div>
              </motion.li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
