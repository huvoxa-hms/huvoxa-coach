// Service worker for push notifications, used by the coachee app and the coach app. It shows a generic notification
// and opens the right screen. It caches nothing.
self.addEventListener("push", (event) => {
  let d = { title: "Your coaching", body: "You have something waiting.", url: "", tag: "" };
  try { d = Object.assign(d, event.data ? event.data.json() : {}); } catch (e) {}
  const opts = { body: d.body, icon: "/icons/coachee-192.png", badge: "/icons/coachee-192.png", data: { url: d.url || "" } };
  if (d.tag) { opts.tag = d.tag; opts.renotify = true; }
  event.waitUntil(self.registration.showNotification(d.title, opts));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "";
  const target = path ? new URL(path, self.registration.scope).href : self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) {
      if ("focus" in c) { return (path && "navigate" in c ? c.navigate(target).catch(() => c) : Promise.resolve(c)).then((w) => (w || c).focus()); }
    }
    return self.clients.openWindow(target);
  }));
});
