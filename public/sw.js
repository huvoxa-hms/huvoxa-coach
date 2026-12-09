// Reminder service worker for the coachee app. It shows a generic notification and opens the app. It caches nothing.
self.addEventListener("push", (event) => {
  let d = { title: "Your coaching", body: "You have something waiting." };
  try { d = Object.assign(d, event.data ? event.data.json() : {}); } catch (e) {}
  event.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: "/icons/coachee-192.png", badge: "/icons/coachee-192.png" }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ("focus" in c) return c.focus(); }
    return self.clients.openWindow(self.registration.scope);
  }));
});
