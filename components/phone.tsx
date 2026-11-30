import { cn } from "./ui";

/** A clean iPhone frame around a real screenshot (the screenshots already include the status bar). */
export function Phone({ src, alt, className, eager }: { src: string; alt: string; className?: string; eager?: boolean }) {
  return (
    <div
      className={cn(
        "relative aspect-[1000/2173] rounded-[13%/6%] bg-[#0B0F17] p-[3.2%] shadow-[0_0_0_1px_rgba(255,255,255,.10),0_30px_60px_-20px_rgba(0,0,0,.9),inset_0_0_0_1px_rgba(255,255,255,.04)]",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className="size-full rounded-[11%/5.2%] bg-white object-cover"
      />
    </div>
  );
}
