import { CrossingLink } from "@/components/Crossing";
import { HomeMark } from "@/components/HomeMark";
import { PasskeyLockGate } from "@/components/auth/PasskeyLockGate";
import { BioSpotlight } from "@/components/room/BioSpotlight";
import { HeroOverlay } from "@/components/room/HeroOverlay";
import {
  GITHUB_PATH,
  IndustrialGlyph,
  LINKEDIN_PATH,
  SteamGlyph,
  UiucGlyph,
  VinskalGlyph,
  YonseiGlyph,
} from "@/components/room/glyphs";
import { MorphLink } from "@/components/room/MorphLink";
import { FrameNode, FrameRails, FrameRule } from "@/components/room/PageFrame";
import { RoomRail } from "@/components/room/RoomRail";
import { SpatialTimeline } from "@/components/room/SpatialTimeline";
import { UnicornHero } from "@/components/room/UnicornHero";

const STEAM_URL = "https://steamcommunity.com/id/kaushreverse/";

const RESUME_URL = "/Kaushal_Rajesh_Resume.pdf";

const links = [
  { label: "LinkedIn", mark: LINKEDIN_PATH, href: "https://www.linkedin.com/in/kaushrajesh" },
  { label: "GitHub", mark: GITHUB_PATH, href: "https://github.com/Kaush10" },
];

export default function Room() {
  return <PasskeyLockGate route="about"><RoomContent /></PasskeyLockGate>;
}

function RoomContent() {
  return (
    <main className="relative flex flex-1 flex-col bg-background">
      <FrameRails />

      <section className="hero relative overflow-hidden bg-background select-none">
        <UnicornHero />

        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-background"
        />

        <HeroOverlay />

        <div className="room-chrome absolute left-[var(--frame-x)] z-10 flex h-[max(44px,var(--frame-top))] items-center">
          <HomeMark as={CrossingLink} />
        </div>

        <h1 className="hero-title horizon-display">
          About <span>&amp;</span> Resume
        </h1>

        <FrameRule>
          <FrameNode className="frame-lamp" />
        </FrameRule>
      </section>

      {/* The rest of the page is a step down from the hero: one floor, from the bio's rule to the closing rule. */}
      <div className="well relative">
        <BioSpotlight>
          <p className="font-mono text-[11px] tracking-widest text-pretty text-white/60">
            LAST UPDATED: <span className="whitespace-nowrap">SEPTEMBER 2026</span>{" // CHAMPAIGN, IL"}
          </p>

          <div className="mt-6 space-y-5 md:mt-9 md:space-y-6 font-serif text-[clamp(1.26rem,2.16vw,1.575rem)] leading-[1.5] text-pretty text-white/90">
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

          <nav aria-label="Links" className="mt-16 md:mt-14">
            <ul className="bio-links">
              {links.map((link) => (
                <li key={link.label}>
                  <a href={link.href} target="_blank" rel="noreferrer">
                    <span className="flex items-center gap-2.5">
                      <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className="size-3.5 shrink-0">
                        <path d={link.mark} />
                      </svg>
                      {link.label}
                    </span>{" "}
                    <span aria-hidden>↗</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </BioSpotlight>

        <div id="archive-page" className="relative pt-[var(--frame-top)]">
          <SpatialTimeline resumeHref={RESUME_URL} />
          {/* After the timeline, so its square covers the top of the spine. */}
          <FrameRule index="02" label="archive">
            <FrameNode className="frame-hollow" />
          </FrameRule>
        </div>

        {/* The frame closes here, under the face from the corner, with its boba. It leads home too. */}
        <footer className="frame-foot">
          <FrameRule
            index="end"
            label={`© ${new Date().getFullYear()}`}
            position="bottom"
          />
          <HomeMark as={CrossingLink} face="/brand/boba.webp" className="frame-boba" />
        </footer>
      </div>

      <RoomRail />
    </main>
  );
}
