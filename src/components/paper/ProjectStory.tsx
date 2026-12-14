import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="my-[clamp(52px,7vw,96px)] grid gap-5 md:grid-cols-2 md:gap-12">
      <h2 className="font-serif text-[clamp(36px,4vw,60px)] leading-none tracking-[-0.035em] text-balance">{title}</h2>
      <div className="w-full max-w-[32rem] space-y-4 text-[17px] leading-[1.55] tracking-[-0.012em] text-pretty md:justify-self-end">
        {children}
      </div>
    </section>
  );
}

type FigureProps = {
  image: StaticImageData;
  alt: string;
  caption: string;
  className?: string;
};

export function Figure({ image, alt, caption, className }: FigureProps) {
  return (
    <figure className={className}>
      <Image src={image} alt={alt} unoptimized className="w-full" />
      <figcaption className="mt-3 text-[13px] text-[#555550]">{caption}</figcaption>
    </figure>
  );
}
