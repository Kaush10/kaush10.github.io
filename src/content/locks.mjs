/** Where a page starts out when it isn't public and shown everywhere. The Worker reads this too. A setting saved in the Site Console replaces it. */
export const lockedByDefault = {
  world: { locked: true, note: "Locked while under renovation." },
  "project:cyberworlds": { locked: true, note: "Locked while rebuilding in Unreal Engine 5." },
  "project:fuhdev": { locked: true, note: "Locked until Dev looks up from his phone.", showOnHome: false, showInProjects: false },
};

/** Every setting a page has: its lock, and the places that list it. */
export const routeDefaults = route => ({
  locked: false,
  note: "",
  ...(route.startsWith("project:") ? { showOnHome: true, showInProjects: true } : { showInNav: true }),
  ...lockedByDefault[route],
});
