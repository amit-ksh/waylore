import { useMutation } from "@tanstack/react-query";
import { motion } from "motion/react";
import { datesText, go, onPhone } from "../lib";
import { sharePicture } from "../native";
import { isNative } from "../offline";
import type { TabProps } from "../Trip";
import { Credit, Icon, Photo, Says, useToast } from "../ui";
import { useScene } from "../world/scene";
import { inOrder, mine, pinsKey, pinsOf, placeOf } from "./scene";

export default function Story({ data, tripId, frame }: TabProps) {
  const toast = useToast();
  const visited = data.quests.filter((q) => q.checkins.length);
  const pins = pinsOf(inOrder(data).filter(mine));
  useScene({ place: placeOf(data), pins }, [pinsKey(pins), data.city.lat]);
  const main = visited.filter((q) => q.type === "main").length;
  const points = data.members.reduce((n, m) => n + m.points, 0);
  const dates = datesText(data.trip.startDate, data.trip.endDate);
  const photos = visited.map((q) => q.stop.photo).filter(Boolean);
  const numbers: [string, string][] = [[String(main), "main quests"], [String(visited.length - main), "side quests"], [String(points), "XP"]];

  const shareIt = useMutation({
    mutationFn: async () => {
      const { drawCard } = await import("./shareCard");
      const blob = await drawCard({ title: data.trip.name, dates, stats: numbers, photos: photos.length ? photos : [data.city.photo] });
      const file = new File([blob], `${data.trip.name.replace(/\W+/g, "-").toLowerCase()}.jpg`, { type: "image/jpeg" });
      if (isNative()) {
        await sharePicture(file, data.trip.name).catch((e: Error) => {
          if (!/cancell?ed/i.test(e.message)) throw e;
        });
        return "shared";
      }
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
    return frame(
      <div className="stack">
        <Says pose="sleep">Your story starts at the first check-in. I'll collect every place, with your crew's photos and a picture to share.</Says>
        <button className="btn full" onClick={() => go(`/trip/${tripId}?tab=quest`, true)}>Go to the quest</button>
      </div>,
    );

  return frame(
    <div className="stack" style={{ gap: 24 }}>
      <section className="photo" style={{ aspectRatio: "4 / 5", padding: 20, justifyContent: "flex-end", gap: 16, borderRadius: 30 }}>
        <Photo photo={photos[0] ?? data.city.photo} kind="chest" big eager />
        <div>
          <h2 style={{ fontSize: 32 }}>{data.trip.name}</h2>
          <p>{dates}</p>
        </div>
        <dl className="stats">{numbers.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <button className="btn full" disabled={shareIt.isPending} onClick={() => shareIt.mutate()}><Icon name="share" /> {shareIt.isPending ? "Making your picture" : "Share as a picture"}</button>
      </section>
      <section>
        <div className="section-head"><h2>What you collected</h2></div>
        <ul style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
          {visited.map((q, i) => {
            const own = q.checkins.find((c) => c.photo)?.photo;
            return (
              <motion.li key={q._id} className={`photo ${own || q.stop.photo ? "" : "bare"}`} style={{ aspectRatio: "3 / 4", justifyContent: "flex-end" }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                {own ? <img src={own} alt="" loading="lazy" /> : <Photo photo={q.stop.photo} kind={q.stop.kind} />}
                <h3>{q.stop.name}</h3>
                <span className="small">{q.checkins.map((c) => c.name).join(", ")}</span>
                {!own && <Credit photo={q.stop.photo} />}
              </motion.li>
            );
          })}
        </ul>
      </section>
    </div>,
  );
}
