import { Fragment } from "react";
import { Figure, Section } from "@/components/paper/ProjectStory";
import type { Project } from "..";
import jobs from "./jobs.webp";
import question from "./question.webp";
import styles from "./status.module.css";

export const vinskal = {
  title: "Vinskal",
  role: "Founding designer",
  year: "2026",
  summary: "A workspace for your job search. Find roles, tailor your résumé and track who writes back.",
  links: [
    { label: "Try the demo", href: "https://vinskal.com/#/demo" },
    { label: "vinskal.com", href: "https://vinskal.com" },
  ],
  Story,
} satisfies Project;

const states = [
  {
    label: "Tailoring",
    color: "#ff599f",
    dots: [
      "  xxx   xxx",
      "",
      "xxxxxxxxxxxxx",
      "xxxxxxxxx",
      "xxxx",
    ],
    detail: "Vinskal is drafting a cover letter for this role.",
  },
  {
    label: "Needs you",
    color: "#ffbf27",
    dots: [
      "   x     x",
      "   x     x",
      "   x     x",
      "",
      "     xxx",
      "       x",
      "      x",
    ],
    detail: "The employer needs your earliest start date.",
  },
  {
    label: "Ready",
    color: "#70f4cc",
    dots: [
      "   x     x",
      "  x x   x x",
      " x   x x   x",
    ],
    detail: "Your application is ready for you to review.",
  },
];

function StatusFace() {
  return (
    <fieldset className={styles.stage}>
      <legend className="sr-only">Vinskal application status</legend>
      {states.map(({ label, color, dots, detail }, index) => (
        <Fragment key={label}>
          <label>
            <input
              type="radio"
              name="status"
              className="sr-only"
              defaultChecked={label === "Ready"}
              aria-describedby={`status-${index}`}
            />
            {label}
          </label>
          <svg aria-hidden viewBox="-0.5 -0.5 13 9" color={color}>
            <g fill="currentColor">
              {dots.map((row, y) => (
                <g key={y} transform={`translate(0 ${y + (9 - dots.length) / 2})`}>
                  {[...row].map((dot, x) => dot === "x" && <circle key={x} cx={x} r=".26" />)}
                </g>
              ))}
            </g>
          </svg>
          <p id={`status-${index}`}>{detail}</p>
        </Fragment>
      ))}
    </fieldset>
  );
}

function Story() {
  return (
    <>
      <StatusFace />
      <Section title="When can you start?">
        <p>
          Vinskal can draft a cover letter from your work history. It can’t tell
          whether you need two weeks to move.
        </p>
        <p>
          I designed the face in the top bar so you can keep browsing while
          Vinskal works. Amber means a form needs your input. Open the panel
          and you can see the question and the job it belongs to. Mint means
          the draft is ready. You decide what gets sent.
        </p>
      </Section>
      <div className={styles.question}>
        <Figure
          image={question}
          alt="The amber face beside a request for your earliest start date."
          caption="“Needs you” in the top bar, expanded."
        />
      </div>
      <Section title="Why this job?">
        <p>
          The top job here scores a 98. That tells you where it ranks,
          but would you spend an evening applying for it?
        </p>
        <p>
          I put the reasons for each match beside the list. In this case,
          the applicant’s forecasting and financial modeling skills match
          the posting. Pick another job and you can compare the overlap
          without losing your place.
        </p>
      </Section>
      <Figure
        image={jobs}
        alt="An Anthropic role with the applicant’s matching skills under How you line up."
        caption="Jobs in the light theme, with sample data."
        className={styles.jobs}
      />
    </>
  );
}
