"use client";

import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // Di mode dev nama file tidak berubah, jadi cache service worker membuat tampilan lama tertahan.
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => regs.forEach((reg) => reg.unregister()));
      caches.keys().then((keys) => keys.forEach((key) => caches.delete(key)));
      return;
    }

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Abaikan bila browser memblokir SW (mis. mode incognito tertentu)
    });
  }, []);

  return null;
}
