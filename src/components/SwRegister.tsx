"use client";

import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Abaikan bila browser memblokir SW (mis. mode incognito tertentu)
      });
    }
  }, []);

  return null;
}
