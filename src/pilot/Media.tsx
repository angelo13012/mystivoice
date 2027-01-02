import { useEffect, useState } from "react";
import { Lock, AudioLines } from "lucide-react";
import { secureMedia } from "./api";
export function SecureMedia({
  path,
  kind,
  revision = 0,
}: {
  path: string;
  kind: "photo" | "audio";
  revision?: number | string;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    let object = "";
    setUrl("");
    secureMedia(path, abort.signal)
      .then((next) => {
        if (abort.signal.aborted) URL.revokeObjectURL(next);
        else {
          object = next;
          setUrl(next);
        }
      })
      .catch(() => {});
    return () => {
      abort.abort();
      if (object) URL.revokeObjectURL(object);
    };
  }, [path, revision]);
  if (!url)
    return (
      <div className="pilot-media-placeholder">
        {kind === "photo" ? <Lock /> : <AudioLines />}
        <small>Média protégé</small>
      </div>
    );
  return kind === "photo" ? (
    <img
      className="pilot-photo"
      src={url}
      alt="Portrait au niveau de dévoilement autorisé"
    />
  ) : (
    <audio controls playsInline src={url} aria-label="Écouter le vocal" />
  );
}
