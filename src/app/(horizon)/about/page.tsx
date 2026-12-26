import Image from "next/image";
import { CrossingLink } from "@/components/Crossing";
import { HomeMark } from "@/components/HomeMark";
import { PasskeyLockGate } from "@/components/auth/PasskeyLockGate";
import { BioSpotlight } from "@/components/room/BioSpotlight";
import { HeroOverlay } from "@/components/room/HeroOverlay";
import {
  IndustrialGlyph,
  SteamGlyph,
  UiucGlyph,
  VinskalGlyph,
  YonseiGlyph,
} from "@/components/room/glyphs";
import { MorphLink } from "@/components/room/MorphLink";
import { FrameDot, FrameRails, FrameRule } from "@/components/room/PageFrame";
import { RoomRail } from "@/components/room/RoomRail";
import { SpatialTimeline } from "@/components/room/SpatialTimeline";
import { UnicornHero } from "@/components/room/UnicornHero";

const STEAM_URL = "https://steamcommunity.com/id/kaushreverse/";

const RESUME_URL = "/Kaushal_Rajesh_Resume.pdf";

const links = [
  { label: "linkedin", href: "https://www.linkedin.com/in/kaushrajesh" },
  { label: "github", href: "https://github.com/Kaush10" },
];

export default function Room() {
  return <PasskeyLockGate route="about"><RoomContent /></PasskeyLockGate>;
}

function RoomContent() {
  return (
    <main className="relative flex flex-1 flex-col bg-background">
      <FrameRails />

      <section className="hero relative overflow-hidden bg-black select-none">
        <UnicornHero />

        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-black"
        />

        <HeroOverlay />

        <div className="room-chrome absolute left-[var(--frame-x)] z-10 flex h-[max(44px,var(--frame-top))] items-center">
          <HomeMark as={CrossingLink} />
        </div>

        <h1 className="hero-title horizon-display">
          <span>About</span> <span>&amp; Resume</span>
        </h1>

        <FrameRule index="00" label="about">
          <FrameDot variant="lamp" />
        </FrameRule>
      </section>

      <BioSpotlight>
        <p className="font-mono text-[11px] tracking-widest text-pretty text-white/60">
          LAST UPDATED: <span className="whitespace-nowrap">SEPTEMBER 2026</span>{" // CHAMPAIGN, IL"}
        </p>

        <div className="mt-6 space-y-5 md:mt-9 md:space-y-6 font-serif text-[clamp(1.26rem,2.16vw,1.575rem)] leading-[1.5] text-pretty text-white/75">
          <p>
            im a senior studying brain & cognitive science with cs & informatics
            at{" "}
            <MorphLink href="https://illinois.edu" glyph={<UiucGlyph />}>
              uiuc
            </MorphLink>
            . im currently designing and building{" "}
            <MorphLink href="https://vinskal.com" glyph={<VinskalGlyph />}>
              vinskal
            </MorphLink>{" "}
            to fix the job search.
          </p>
          <p>
            previously, i’ve explored multimodal interaction models and human-ai
            interaction principles at{" "}
            <MorphLink href="https://www.yonsei.ac.kr" glyph={<YonseiGlyph />}>
              yonsei
            </MorphLink>
            , and engineered enterprise systems across{" "}
            <MorphLink href="#enterprise" glyph={<IndustrialGlyph />}>
              industrial environments
            </MorphLink>
            .
          </p>
          <p>
            outside of screens & design, my time’s spent climbing, hardware
            tinkering, and late nights chipping away at my{" "}
            <MorphLink href={STEAM_URL} glyph={<SteamGlyph />}>
              steam
            </MorphLink>{" "}
            backlog.
          </p>
        </div>

        <nav aria-label="Links" className="mt-8 md:mt-10">
          <ul className="flex flex-wrap gap-2">
            {links.map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center rounded-full border border-white/20 px-4 font-mono text-xs text-white/80 transition-colors hover:border-white/50 hover:text-white"
                >
                  [{link.label}]
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </BioSpotlight>

      <div id="archive-page" className="relative pt-[calc(var(--frame-top)*1.5)]">
        <FrameRule index="02" label="archive">
          <FrameDot variant="ring" />
        </FrameRule>
        <SpatialTimeline resumeHref={RESUME_URL} />
      </div>

      {/* The frame closes here, with the face from the corner, sat on the rule with its boba. */}
      <footer className="relative h-[13svh] md:h-[22svh]">
        <FrameRule
          index="end"
          label={`© ${new Date().getFullYear()}`}
          position="bottom"
        >
          <Image src="/brand/boba.webp" alt="" width={64} height={64} unoptimized className="frame-boba" />
        </FrameRule>
      </footer>

      <RoomRail />
    </main>
  );
}
