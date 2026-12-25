import { useEffect, useRef, useState } from "react";
import { ChevronLeft, RefreshCw } from "lucide-react";

/**
 * Annie's own camera, live in the attachment drawer. Works with a phone's camera or a computer's webcam.
 * The camera is let go as soon as this leaves the screen.
 */
export function CameraView({ onShot, onBack, onRefused }: { onShot: (f: File) => void; onBack: () => void; onRefused: (why: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [several, setSeveral] = useState(false);
  const [ready, setReady] = useState(false);
  const [mirror, setMirror] = useState(false);
  const refused = useRef(onRefused);
  refused.current = onRefused;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let gone = false;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    setReady(false);
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false })
      .then(async (s) => {
        stream = s;
        if (gone) return stop();
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => {}); }
        // A webcam faces you, whatever was asked for: show it the way a mirror would.
        setMirror(s.getVideoTracks()[0]?.getSettings().facingMode !== "environment");
        setSeveral((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput").length > 1);
        setReady(true);
      })
      .catch((e: Error) => { if (!gone) refused.current(e.name === "NotAllowedError" ? "Your browser isn't letting Annie use the camera. Allow it in the address bar, or choose a photo." : "Annie couldn't find a camera here. Choose a photo instead."); });
    return () => { gone = true; stop(); };
  }, [facing]);

  const shoot = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement("canvas");
    // The long side the server reads best; a webcam is smaller and stays as it is.
    const k = Math.min(1, 2048 / Math.max(v.videoWidth, v.videoHeight));
    c.width = Math.round(v.videoWidth * k);
    c.height = Math.round(v.videoHeight * k);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((b) => b && onShot(new File([b], `Photo ${new Date().toTimeString().slice(0, 5).replace(":", ".")}.jpg`, { type: "image/jpeg" })), "image/jpeg", 0.85);
  };
  const round = "grid h-[52px] w-[52px] place-items-center rounded-full bg-black/60 text-white";
  return (
    <div className="relative aspect-[3/4] max-h-[62dvh] w-full overflow-hidden rounded-[var(--a-r-card)] bg-black">
      <video ref={video} playsInline muted aria-label="What the camera sees" className={`h-full w-full object-cover transition-opacity duration-300 ${ready ? "" : "opacity-0"} ${mirror ? "-scale-x-100" : ""}`} />
      {!ready && <p role="status" className="absolute inset-0 grid place-items-center text-[14.5px] font-extrabold text-white/80">Opening the camera…</p>}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between p-4">
        <button type="button" onClick={onBack} aria-label="Back to photos and files" className={round}><ChevronLeft className="h-6 w-6" strokeWidth={2.4} /></button>
        <button type="button" onClick={shoot} disabled={!ready} aria-label="Take the picture" className="grid h-[76px] w-[76px] place-items-center rounded-full border-4 border-white p-[5px] transition-transform active:scale-90 disabled:opacity-50">
          <span className="grid h-full w-full place-items-center rounded-full bg-white">
            <svg viewBox="0 0 14 13" shapeRendering="crispEdges" aria-hidden="true" className="w-[30px]"><path fill="#14161B" d="M4 7h6v1H4zM3 8h8v3H3zM4 11h6v1H4zM1 4h2v3H1zM4 1h2v4H4zM8 1h2v4H8zM11 4h2v3h-2z" /></svg>
          </span>
        </button>
        {several ? <button type="button" onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))} aria-label="Turn the camera around" className={round}><RefreshCw className="h-6 w-6" strokeWidth={2.2} /></button> : <span className="w-[52px]" />}
      </div>
    </div>
  );
}
