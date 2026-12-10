/** The coachee's photo, or their initials on a colour. Photos are small and come from the coachee's own app. */
export default function Avatar({ photo, label, size = 44 }: { photo?: string | null; label: string; size?: number }) {
  const initials = label.replace(/[^A-Za-z0-9 ]/g, "").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
  const hue = [...label].reduce((t, ch) => t + ch.charCodeAt(0), 0) % 360;
  return photo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={photo} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flex: "none", border: "2px solid var(--glass-edge)" }} />
    : <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", flex: "none", display: "inline-grid", placeItems: "center", font: `600 ${Math.round(size * 0.38)}px var(--f-head)`, color: "#fff", background: `linear-gradient(135deg, hsl(${hue} 60% 48%), hsl(${(hue + 40) % 360} 60% 38%))` }}>{initials}</span>;
}
