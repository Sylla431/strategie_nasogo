"use client";

import type Player from "@vimeo/player";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

// Sans abonnement Vimeo payant, l'écran de fin du lecteur propose d'autres
// vidéos. On arrête donc la lecture juste avant la fin, on remet le lecteur
// à zéro et on affiche notre propre écran de fin par-dessus.
const MARGE_FIN_SECONDES = 0.75;

type Props = {
  videoId: string;
  title: string;
  className?: string;
  /** Contenu ajouté à l'écran de fin, sous le bouton « Revoir la vidéo ». */
  endScreen?: ReactNode;
};

export default function VimeoPlayer({ videoId, title, className, endScreen }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<Player | null>(null);
  const finTraiteeRef = useRef(false);
  const [finie, setFinie] = useState(false);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    let annule = false;

    const terminer = async () => {
      if (finTraiteeRef.current) return;
      finTraiteeRef.current = true;
      setFinie(true);
      const player = playerRef.current;
      if (!player) return;
      await player.pause().catch(() => {});
      await player.exitFullscreen().catch(() => {});
      await player.unload().catch(() => {});
    };

    import("@vimeo/player").then(({ default: VimeoPlayerApi }) => {
      if (annule) return;
      const player = new VimeoPlayerApi(iframe);
      playerRef.current = player;

      player.on("timeupdate", ({ seconds, duration }) => {
        if (duration > 0 && duration - seconds <= MARGE_FIN_SECONDES) {
          void terminer();
        } else if (finTraiteeRef.current && duration - seconds > MARGE_FIN_SECONDES + 1) {
          // Lecture relancée depuis le lecteur lui-même (après un retour en arrière).
          finTraiteeRef.current = false;
          setFinie(false);
        }
      });
      // Filet de sécurité si l'arrêt anticipé a été manqué.
      player.on("ended", () => void terminer());
    });

    return () => {
      annule = true;
      playerRef.current?.off("timeupdate");
      playerRef.current?.off("ended");
      playerRef.current = null;
    };
  }, [videoId]);

  const revoir = async () => {
    finTraiteeRef.current = false;
    setFinie(false);
    const player = playerRef.current;
    if (!player) return;
    await player.setCurrentTime(0).catch(() => {});
    // Le navigateur peut refuser la lecture automatique : la personne
    // n'a alors qu'à cliquer sur le bouton de lecture de Vimeo.
    await player.play().catch(() => {});
  };

  return (
    <div className={`relative h-full w-full ${className ?? ""}`}>
      <iframe
        ref={iframeRef}
        className="absolute inset-0 h-full w-full rounded-2xl"
        src={`https://player.vimeo.com/video/${videoId}?title=0&byline=0&portrait=0`}
        title={title}
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
      />
      {finie && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#0f1016]/95 p-4 text-center">
          <button
            type="button"
            onClick={() => void revoir()}
            className="rounded-full bg-white/10 px-5 py-2 text-sm font-semibold text-white hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-brand"
          >
            ▶ Revoir la vidéo
          </button>
          {endScreen}
        </div>
      )}
    </div>
  );
}
