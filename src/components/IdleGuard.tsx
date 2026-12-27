import { useEffect, useRef, useState } from "react";
import { useAuth } from "../lib/auth";
import { Modal } from "./kit";

const IDLE_MS = 30 * 60 * 1000, WARN_MS = 60 * 1000; // 30 minutes of inactivity, then a 60 second warning
const EVENTS = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "click"] as const;

/** Signs the person out after a period of inactivity, which protects shared school computers. */
export default function IdleGuard() {
  const { signOut } = useAuth();
  const last = useRef(Date.now()); const warning = useRef(false);
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const bump = () => { if (!warning.current) last.current = Date.now(); };
    EVENTS.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => {
      const idle = Date.now() - last.current;
      if (idle >= IDLE_MS + WARN_MS) { void signOut("You were signed out because of inactivity. Please sign in again."); }
      else if (idle >= IDLE_MS) { warning.current = true; setLeft(Math.ceil((IDLE_MS + WARN_MS - idle) / 1000)); }
      else { warning.current = false; setLeft(null); }
    }, 1000);
    return () => { EVENTS.forEach((e) => window.removeEventListener(e, bump)); clearInterval(t); };
  }, [signOut]);
  const stay = () => { warning.current = false; last.current = Date.now(); setLeft(null); };
  if (left === null) return null;
  return (
    <Modal title="Are you still there?" small onClose={stay}>
      <p>For your security you will be signed out in <b>{left}</b> second{left === 1 ? "" : "s"} because there has been no activity.</p>
      <div className="kt-actions"><button className="btn btn-w" onClick={() => void signOut()}>Sign out now</button><button className="btn btn-c" onClick={stay}>Stay signed in</button></div>
    </Modal>
  );
}
