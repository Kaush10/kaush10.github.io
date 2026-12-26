/** Where a page starts out when it isn't public, shown everywhere and written up. The Worker reads this too. A setting saved in the Site Console replaces it. */
export const lockedByDefault = {
  world: { locked: true, note: "Locked while under renovation." },
  "project:cyberworlds": { locked: true, note: "Locked while rebuilding in Unreal Engine 5." },
  "project:wirt-dash": { unwritten: true },
  "project:fuhdev": { locked: true, note: "Locked until Dev looks up from his phone.", showOnHome: false, showInProjects: false, unwritten: true },
};

/** Every setting a page has: its lock, the places that list it, and whether a project is only pictures. */
export const routeDefaults = route => ({
  locked: false,
  note: "",
  ...(route.startsWith("project:") ? { showOnHome: true, showInProjects: true, unwritten: false } : { showInNav: true }),
  ...lockedByDefault[route],
});
