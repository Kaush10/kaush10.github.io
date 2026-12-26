/** The pages that start locked. The Worker reads this too. A lock saved in the Site Console replaces it. */
export const lockedByDefault = {
  world: { locked: true, note: "Locked while under renovation." },
  "project:cyberworlds": { locked: true, note: "Locked while rebuilding in Unreal Engine 5." },
  "project:fuhdev": { locked: true, note: "Locked until Dev looks up from his phone." },
};
