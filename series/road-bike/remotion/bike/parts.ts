// Stable part ids of the reference road bike and the groups (tags) they belong to, nearest group first.
// These ids are the vocabulary for episode.yaml (`parts_added`, `callouts[].part`), Focus states and Highlights.
// A state / highlight key may be any id or any group: { drivetrain: "solid", "*": "ghost" }, highlight={["crankset"]}.
export const PART_TAGS = {
  // wheels
  tire_front: ["wheel_front", "wheels"],
  rim_front: ["wheel_front", "wheels"],
  spokes_front: ["wheel_front", "wheels"],
  hub_front: ["wheel_front", "wheels"],
  tire_rear: ["wheel_rear", "wheels"],
  rim_rear: ["wheel_rear", "wheels"],
  spokes_rear: ["wheel_rear", "wheels"],
  hub_rear: ["wheel_rear", "wheels"],
  // frameset (frame + fork)
  top_tube: ["frame", "frameset"],
  down_tube: ["frame", "frameset"],
  seat_tube: ["frame", "frameset"],
  head_tube: ["frame", "frameset"],
  seat_stays: ["frame", "frameset"],
  chain_stays: ["frame", "frameset"],
  bb_shell: ["frame", "frameset"],
  fork: ["frameset"],
  // cockpit
  headset: ["cockpit"],
  stem: ["cockpit"],
  handlebar: ["cockpit"],
  brake_lever_left: ["cockpit"],
  brake_lever_right: ["cockpit"],
  // seating
  saddle: ["seating"],
  seatpost: ["seating"],
  // drivetrain
  chainring_big: ["crankset", "drivetrain"],
  chainring_small: ["crankset", "drivetrain"],
  crank_right: ["crankset", "drivetrain"],
  crank_left: ["crankset", "drivetrain"],
  pedal_right: ["crankset", "drivetrain"],
  pedal_left: ["crankset", "drivetrain"],
  chain: ["drivetrain"],
  // cassette cogs, one part each (the "cassette" group is all of them): 11-12-13-14-15-17-19-21-24-27-30
  cog_11: ["cassette", "drivetrain"],
  cog_12: ["cassette", "drivetrain"],
  cog_13: ["cassette", "drivetrain"],
  cog_14: ["cassette", "drivetrain"],
  cog_15: ["cassette", "drivetrain"],
  cog_17: ["cassette", "drivetrain"],
  cog_19: ["cassette", "drivetrain"],
  cog_21: ["cassette", "drivetrain"],
  cog_24: ["cassette", "drivetrain"],
  cog_27: ["cassette", "drivetrain"],
  cog_30: ["cassette", "drivetrain"],
  derailleur_rear: ["drivetrain"],
  derailleur_front: ["drivetrain"],
  // freehub internals (Ep02 "The click", bike/Freehub.tsx): drawn only when Bike gets the `freehub` prop; hub_rear stays the whole-bike hub
  hub_shell_rear: ["wheel_rear", "wheels"],
  ratchet_ring: ["freehub"],
  freehub_body: ["freehub"],
  pawls: ["freehub"],
  pawl_springs: ["freehub"],
  cog_fixed: ["drivetrain"],
  // brakes
  brake_front: ["brakes"],
  brake_rear: ["brakes"],
  cable_brake: ["cables", "brakes"],
  cable_shift: ["cables", "drivetrain"],
  // detailed rear derailleur (Ep03, bike/RearDerailleur.tsx): drawn only when Bike gets `rdDetail`, in place of derailleur_rear. All carry the
  // tag "derailleur_rear" too (a state / highlight / motion on that old id reaches the whole derailleur) and the group "derailleur".
  guide_pulley: ["derailleur_rear", "derailleur", "drivetrain"],
  tension_pulley: ["derailleur_rear", "derailleur", "drivetrain"],
  rd_cage: ["derailleur_rear", "derailleur", "drivetrain"],
  rd_parallelogram: ["derailleur_rear", "derailleur", "drivetrain"],
  rd_knuckles: ["derailleur_rear", "derailleur", "drivetrain"],
  rd_springs: ["derailleur_rear", "derailleur", "drivetrain"],
  limit_screws: ["derailleur_rear", "derailleur", "drivetrain"],
  shifter_right: ["cockpit", "derailleur"], // Ep03 shift paddle: drawn only with `rdDetail`
} as const;

export type PartId = keyof typeof PART_TAGS;
/**
 * Opt-in parts: drawn only when Bike gets `rdDetail` (Ep03). They are NOT in PART_IDS, so the Ep01/Ep02 choreographies (which build a state for every
 * id in PART_IDS) and their goldens stay exactly as approved. A new episode's choreo that shows them builds its id list from PART_IDS_ALL.
 */
export const OPT_IN_PART_IDS = ["guide_pulley", "tension_pulley", "rd_cage", "rd_parallelogram", "rd_knuckles", "rd_springs", "limit_screws", "shifter_right"] as const satisfies readonly PartId[];
/** Every reference-bike id including the opt-in ones (debug id pass, scripts, Ep03+ choreography). */
export const PART_IDS_ALL = Object.keys(PART_TAGS) as PartId[];
/** The ids of the bike as Ep01 and Ep02 draw it. */
export const PART_IDS: PartId[] = PART_IDS_ALL.filter((id) => !(OPT_IN_PART_IDS as readonly string[]).includes(id));
/** Groups usable as state / highlight keys. */
export const GROUPS = ["wheels", "wheel_front", "wheel_rear", "frameset", "frame", "cockpit", "seating", "drivetrain", "crankset", "cassette", "freehub", "derailleur", "brakes", "cables"] as const;
export type GroupId = (typeof GROUPS)[number];

// The high-wheeler (penny-farthing) of the "first pedal bikes" gag (bike/HighWheeler.tsx): its own part ids, never part of the reference road bike.
export const HW_PART_TAGS = {
  hw_wheel_front: ["highwheeler"],
  hw_wheel_rear: ["highwheeler"],
  hw_backbone: ["highwheeler"],
  hw_fork: ["highwheeler"],
  hw_saddle: ["highwheeler"],
  hw_handlebar: ["highwheeler"],
  hw_cranks: ["highwheeler"],
} as const;
export type HwPartId = keyof typeof HW_PART_TAGS;
export const HW_PART_IDS = Object.keys(HW_PART_TAGS) as HwPartId[];
