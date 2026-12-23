import { routePattern } from "./vendor/static/screen-registry.js";
import { addRedirect, addRoute, lazyRoute, navigate, start, stop } from "./vendor/static/router.js";
import { mountDesktopShell } from "./vendor/static/desktop-shell.js";
import { bootMotion } from "./vendor/static/motion-setting.js";
import { isPhone, mountPhone, PHONE_QUERY, phoneRoute } from "./vendor/static/phone/shell.js";
import { corpPager, corpPlaceOf, isCorpPlace } from "./vendor/static/corp-pager.js";
import { live, store } from "./vendor/static/live.js";
import "./vendor/static/tooltip.js";
import "./vendor/static/field-escape.js";
import "./vendor/ds/orb.js";
import "./vendor/ds/hairline-ds.js";

const room = (load) => lazyRoute(async () => {
  const phone = isPhone();
  const [frame, mount] = await Promise.all([
    phone ? import("./vendor/static/company-frame.js") : import("./vendor/static/company-desktop.js"),
    load(),
  ]);
  await frame.prepareCompanyStyles();
  return phone ? frame.withinPhoneCompany(mount) : frame.withinCompany(mount);
});

const chats = name => lazyRoute(async () => {
  const app = await import("./vendor/static/company-app.js");
  await app.prepareCompanyStyles();
  return app[name];
});

export function mountDemo(root, location, onUnavailable) {
  const phone = isPhone();
  const people = lazyRoute(async () => {
    const list = await import("./vendor/static/company-list.js");
    await list.prepareCompanyStyles();
    return list.mountPhoneChats;
  });
  const work = room(() => import("./vendor/static/company-work.js").then(m => m.mountWork));
  const history = room(() => import("./vendor/static/company-history.js").then(m => m.mountHistory));
  const now = room(() => import("./vendor/static/company-now.js").then(m => m.mountNow));
  const releases = room(() => import("./vendor/static/company-ships.js").then(m => m.mountReleases));
  const pager = phone ? corpPager({ people, runs: history, work, now, releases }) : null;
  const places = mount => pager ? Object.assign((el, params) => (
    isCorpPlace(location.pathname) ? pager.mount(el, params) : mount(el, params)
  ), { prefetch: mount.prefetch }) : mount;
  const routes = {
    "company:people": phone ? places(people) : chats("mountDesktop"),
    "company:chat": chats(phone ? "mountPhoneChat" : "mountDesktop"),
    "company:work": places(work),
    "company:runs": places(history),
    "company:now": places(now),
    "company:releases": places(releases),
    "company:long-runs": room(() => import("./vendor/static/company-long-runs.js").then(m => m.mountLongRuns)),
    "company:search": room(() => import("./vendor/static/company-search.js").then(m => m.mountSearch)),
    "company:picture": room(() => import("./vendor/static/company-picture.js").then(m => m.mountPicture)),
    "company:how": room(() => import("./vendor/static/company-how.js").then(m => m.mountHow)),
    "company:review": room(() => import("./vendor/static/company-review.js").then(m => m.mountReview)),
    "company:models": room(() => import("./vendor/static/company-models.js").then(m => m.mountModels)),
    "company:health": room(() => import("./vendor/static/company-health.js").then(m => m.mountHealth)),
    "company:settings": room(() => import("./vendor/static/company-controls.js").then(m => m.mountCompanyControls)),
    "company:mail": room(() => import("./vendor/static/company-mail-room.js").then(m => m.mountMailRoom)),
    "company:employee": room(() => import("./vendor/static/employee.js").then(m => m.mountEmployee)),
    "company:thread": room(() => import("./vendor/static/employee.js").then(m => m.mountWatch)),
    library: lazyRoute(() => import("./vendor/static/company-library.js").then(m => m.mountLibraryApp)),
  };
  const patterns = Object.entries(routes).map(([id, mount]) => {
    const pattern = routePattern(id);
    const wrapped = phone ? phoneRoute(mount) : mount;
    wrapped.prefetch = mount.prefetch;
    addRoute(pattern, wrapped);
    return pattern;
  });
  addRedirect(/^\/(?:apps\/company)?$/, () => "/apps/company/people");
  addRedirect(/^\/settings\/company(?:\/([\w-]+))?$/, ([, section]) => `/apps/company/settings${section ? `/${section}` : ""}`);
  addRedirect(/^\/apps\/company\/mail$/, () => "/apps/company/S59/mail");
  const canOpen = path => path === "/apps/company/mail" || path === "/" || patterns.some(pattern => pattern.test(path)) || /^\/(?:apps\/company|settings\/company(?:\/(?:speed|connections|models|compaction|storage|github))?)$/.test(path);
  window.companyDemoRoute = path => {
    if (canOpen(path)) return true;
    onUnavailable();
    return false;
  };
  if (!canOpen(location.pathname)) window.history.replaceState(null, "", "/apps/company/S59");

  bootMotion();
  store.connection = "connected";
  store.lastSeen = Date.now();
  const shell = phone ? mountPhone(root) : mountDesktopShell(root);
  start(shell.outlet || root);
  live.emit("open");
  // The staff list and the seats wait for the app’s own signal before they read the schedule again.
  addEventListener("kaushos:data", event => { if (event.detail.path === "/api/company/scheduler") live.emit("requests", event.detail); });
  // A collapsed iframe loses its horizontal scroll position. Keep the routed
  // phone page in view before the pager commits a change to the first tab.
  if (phone) window.addEventListener("resize", () => {
    const place = corpPlaceOf(location.pathname);
    const pages = root.querySelector(".ph-corp .k-pages");
    const current = pages?.querySelector(`[data-page="${place}"]`);
    if (current) pages.scrollLeft = current.offsetLeft;
  });
  matchMedia(PHONE_QUERY).addEventListener("change", () => {
    // A transient iframe resize can settle back on the current layout.
    if (isPhone() === phone) return;
    stop();
    shell.unmount();
    // Reload the local document to choose the other upstream shell.
    window.location.reload();
  });
  return { navigate, canOpen };
}
