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
  cassette: ["drivetrain"],
  derailleur_rear: ["drivetrain"],
  derailleur_front: ["drivetrain"],
  // brakes
  brake_front: ["brakes"],
  brake_rear: ["brakes"],
  cables: ["brakes"],
} as const;

export type PartId = keyof typeof PART_TAGS;
export const PART_IDS = Object.keys(PART_TAGS) as PartId[];
/** Groups usable as state / highlight keys. */
export const GROUPS = ["wheels", "wheel_front", "wheel_rear", "frameset", "frame", "cockpit", "seating", "drivetrain", "crankset", "brakes"] as const;
export type GroupId = (typeof GROUPS)[number];
