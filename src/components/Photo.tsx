"use client";

import { useEffect, useState } from "react";
import { Barbell } from "./icons";

export function Photo({ id, alt }: { id: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [id]);
  if (!id || failed) {
    return (
      <div className="photo placeholder" role="img" aria-label={alt}>
        <div>
          <Barbell size={42} />
          <div>Body weight or dumbbells</div>
        </div>
      </div>
    );
  }
  return <img className="photo" alt={alt} src={`/api/equipment/${id}/photo`} onError={() => setFailed(true)} />;
}

export function Banner({ kind, children }: { kind?: "bad" | "good"; children: string }) {
  if (!children) return null;
  return (
    <p className={kind ? `note ${kind}` : "note"} role={kind === "bad" ? "alert" : undefined}>
      {children}
    </p>
  );
}
