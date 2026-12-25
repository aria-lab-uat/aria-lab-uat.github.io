// Hey Aria UAT has moved: this worker takes the old copy's place, steps aside and shows the page that leads to the new home. It deletes nothing.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => { const all = await self.clients.matchAll({type: "window"}); await self.registration.unregister(); for (const c of all) c.navigate(c.url).catch(() => {}); })()));
