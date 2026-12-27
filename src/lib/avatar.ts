import { useEffect, useState } from "react";
import { supabase } from "./supabase";
// Avatars live in a private bucket, so we show them through short-lived signed links.
export function useAvatar(path?: string | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let off = false;
    if (!path) { setUrl(""); return; }
    supabase.storage.from("avatars").createSignedUrl(path, 3600).then(({ data }) => { if (!off) setUrl(data?.signedUrl ?? ""); });
    return () => { off = true; };
  }, [path]);
  return url;
}
