# SeoulWalk

**Summary:** A map-first mobile tour guide for Gyeongbokgung Palace built around visible uncertainty and safe handoffs instead of confident guesses.

- **Role:** Co-Author, Product Designer, Frontend Engineer, and Study Lead
- **Year:** Spring 2026 (Yonsei University, CAS 4127 Human-AI Interaction)
- **Collaborator:** Hwi Joo Park (built the FastAPI backend, ChromaDB retrieval, and LLM routing pipeline; I owned the app UI, interaction design, Expo React Native frontend, user study, and writing)
- **Advisor:** Prof. Dae Hyun Kim (with TAs Taewon Yoo and Yujin Gim)
- **Scope:** Mobile HCI research prototype, Expo SDK 54 frontend, two-phase qualitative study (6 participants), 11-page paper, and 14-slide final presentation

---

I built SeoulWalk with my classmate Hwi Joo Park during my spring 2026 exchange semester at Yonsei University for Prof. Dae Hyun Kim's Human-AI Interaction course. Foreign visitors in Seoul run into an immediate map split. Google Maps lacks normal walking directions in Korea, while Naver Map has detailed local data but breaks down on English searches and romanized place names. Walking around Gyeongbokgung Palace ends up as a juggle between a map, a translator, blogs, and a chatbot, and the chatbot is the one tool happy to invent a street or opening hour.

We treated the guide as an interaction design problem rather than a prompting exercise. Hwi Joo built the FastAPI server, ChromaDB palace knowledge store, and deterministic routing pipeline. I designed the interface, built the Expo React Native frontend, ran the user study, and co-wrote our 11-page paper and final presentation.

Our March 12 proposal promised way too much: a voice guide talking in your earbuds, proactive alerts announcing buildings as you approached, automatic camera recognition, and a study of eight to ten tourists hitting a fixed usability target. One early mock line even had the app announcing that "the ticket booth is 50 meters ahead on your right." One round of April 25 feedback from Prof. Kim and our classmates cut that scope in half. Prof. Kim reminded us that tourists near Gyeongbokgung are walking near cars, and told us to test fewer people so we could physically follow them around instead of only interviewing them afterward. Classmates pushed back on unprompted voice interruptions, telling us to nudge rather than announce, and argued that a tourist wants a right answer more than a fast one. We dropped automatic announcements, made voice an explicit mic and speaker toggle, replaced fabricated directions with a direct Naver Map handoff, and kept the map as the permanent anchor.

To stop the assistant from guessing in a physical place, we built SeoulWalk around a strict zero-guess policy across both the UI and the backend. Visitors pick hotspots around the palace, available time, and budget. The backend generates an alternating stop-and-travel timeline validated against opening hours and time limits, and the app holds it as a reviewable preview you can reorder before saving. On the Leaflet map, tapping a waypoint lets you read a short story or attach that landmark to our assistant Buddy as a visible, removable context chip above the text box so the model never silently guesses what "this" or "here" means. Rather than running an open-ended agent with unpredictable latency, the backend routes each question into one of four fixed lanes: palace history retrieval in ChromaDB, live web search through Tavily, Naver geocoding, or a static map snapshot. Photo questions go through a two-stage vision pass that extracts structured evidence first and then runs through the same zero-guess policy. When the system cannot ground a direction or spatial claim, it says what it does not know and offers an "Open in Naver" button translated into a local query.

We tested the app in a two-phase formative study with six participants: P1 and P2 in early lab sessions, P3 and P4 walking on site at Gyeongbokgung Palace and Gwanghwamun, and P5 and P6 running the same task script in a situated lab simulation. Participants P1 through P5 also completed an exploratory NASA-TLX workload survey, averaging 40.33 out of 100 across weighted scores from 25.00 to 50.33, with no control baseline and P6 omitted for scheduling. Six people at one palace cannot prove statistical workload reduction, and our paper states that plainly. Watching them use it did show exactly where the design held up and where it cracked.

Three things stood out from the field. First, map and chat still fought over a phone screen. P3 kept tapping static base-map icons instead of our overlays, and P5 said you are "either in the chat or on the map," noting that attaching a red waypoint chip was "as close as you can make them be together." That failure was on my frontend, which needed sharper visual separation from the base map and cleaner sheet states. Second, saying "I don't know" bought real credibility. P2 trusted Buddy's confident answers more after seeing it admit limits, and participants read the Naver handoff as sensible delegation rather than failure. One early test also exposed how fragile handoff translation can be when a request to "go home" sent a literal Korean search for the word `jip` into Naver instead of resolving a destination. Third, walking kills typing. Stationary testers typed fine, while walking testers wanted voice or camera questions like "I just saw this, what is nearby?" and ran straight into latency and discoverability bugs in my early hold-to-talk mic button.

I spent a semester putting AI into a tour guide, and most of my half of the work turned out to be deciding where to hold the AI back: what context it is allowed to assume, how visibly it shows uncertainty, and when it should step aside for Naver Map. Those exact lessons carried directly into Vinskal a few months later.

---

<!-- Evidence & Verification Notes
- Sources:
  - Final paper: `travellers_paper.pdf` (11 pages, "SeoulWalk: Designing a Spatiotemporal Multimodal Mobile Tour Guide for Gyeongbokgung Palace", Hwi Joo Park and Kaushal Rajesh, Yonsei University, Spring 2026). Verified: ODA framework, DG1 to DG4, Expo SDK 54 + React Native + Zustand + Leaflet WebView frontend, FastAPI + SQLite + ChromaDB + Tavily + Naver + Open-Meteo backend, two-stage vision pipeline, 6 participants (P1/P2 formative lab, P3/P4 in situ at Gyeongbokgung/Gwanghwamun, P5/P6 situated simulation), quotes from P1, P2, P3, P5, "go home" -> `"jip"` handoff bug, Table 6 weighted NASA-TLX (`25.00, 49.33, 32.67, 44.33, 50.33` -> mean `40.33/100` across P1 to P5, no baseline, P6 omitted), Prof. Dae Hyun Kim, TAs Taewon Yoo and Yujin Gim, CHI 2026 Xu et al. citation.
  - Final presentation: 14-slide Team 5 presentation PDF.
  - Parked branch `wip/seoulwalk-blog-v3` (`notes/seoulwalk/README.md`, `index-entry.ts`, and Paper v3 text): March 12 proposal vs April 25 feedback timeline, strict ownership split with Hwi Joo Park, privacy reminders (do not publish raw PDF with emails; crop/consent check indoor participant photo).
- Open items for Kaush before live publish:
  1. Confirm whether to add a short personal Yonsei/Seoul exchange postscript and photos or keep this purely as a Work essay.
  2. Check participant consent/cropping on the indoor field-study photo before shipping images.
-->
