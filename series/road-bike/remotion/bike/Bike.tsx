// The complete procedural reference road bike (size 54, 2x11 rim-brake road bike), one component per part with stable ids
// (see parts.ts). Drive it per frame with Focus states and Highlights:
//
//   <Bike
//     pedalTurns={frame / 120}
//     timeline={[{ frame: 0, states: { "*": "solid" } }, { frame: 30, states: { drivetrain: "solid", "*": "ghost" } }]}
//     highlight={[{ ids: "chainring_big", from: 75, to: 120 }]}
//   />
//
// or statically: <Bike states={{ drivetrain: "solid", "*": "ghost" }} highlight={["chainring_big"]} ghostOpacity={0.2} />.
//
// Episode extras (all optional, all a function of the frame):
//   motion       per-part offsets / scale (drop-ins)
//   placeholders Focus states of a second, motion-free copy of the bike: the Ghost that stays behind where a part will land
//   drive/driveTo/blend  which cog + chainring the chain is on, and the morph between two (shifting gears)
//   chainReveal  the chain streams in; squeeze/lever  brake pads clamp, levers pull
import React from "react";
import { FocusProvider, type FocusKeyframe, type FocusProviderProps } from "../../../../shared";
import { Brakes } from "./Brakes";
import { BikeMotionProvider, type BikeMotion } from "./BikePart";
import { Cockpit, Seating } from "./Cockpit";
import { Drivetrain, drivetrainAngles } from "./Drivetrain";
import { withSwing, type DriveSpec } from "./driveline";
import { Frameset } from "./Frameset";
import type { FreehubSpec } from "./Freehub";
import { Wheel } from "./Wheel";

export interface BikeProps extends Omit<FocusProviderProps, "children"> {
  /** Pedal turns so far (1.0 = one full crank revolution). The cog and wheels turn with the chain layout's ratio (50/11 by default). */
  pedalTurns: number;
  /** Wheels roll with the cassette (default true). */
  wheelsRoll?: boolean;
  /** Spin angle (rad) of the rear wheel + cassette, overriding the chain (coasting, or gears shown without a chain). */
  rollAngle?: number;
  /** Spin angle (rad) of the front wheel (default: same as the rear wheel). */
  frontRollAngle?: number;
  /** Cassette angle (rad) when it must not follow the wheel: coasting, the cogs stand still while the wheel spins (freehub). */
  cogAngle?: number;
  /** Rad the wheels turn per frame (drives the spoke motion blur). */
  wheelBlur?: number;
  frontWheelBlur?: number;
  /** Chainring/crank angle (rad) overriding the pedal turns. */
  ringAngle?: number;
  drive?: DriveSpec;
  driveTo?: DriveSpec;
  blend?: number;
  chainReveal?: number;
  motion?: BikeMotion;
  /** Focus timeline of the motion-free placeholder copy (see above). Omit for none. */
  placeholders?: FocusKeyframe[];
  /** 0 = brake open, 1 = clamped (default: resting). */
  squeeze?: number;
  /** 0..1: brake levers pulled. */
  lever?: number;
  /** Ep02: draw the freehub internals in the rear wheel (hub_shell_rear, ratchet_ring, freehub_body, pawls, pawl_springs, cog_fixed). Omit for the normal bike (nothing extra is drawn). */
  freehub?: FreehubSpec;
  /** Ep03: 0..1 how far the right brake lever is swung inward = cable pulled, bigger cog (needs `rdDetail`). */
  shifterPull?: number;
  /** Ep03: 0..1 how far the short lever behind it is pushed = cable let go, smaller cog (needs `rdDetail`). */
  shifterRelease?: number;
  /** Ep03: the detailed rear derailleur (guide_pulley, tension_pulley, rd_cage, rd_parallelogram, rd_knuckles, rd_springs, limit_screws) and the shifter_right lever replace the simplified `derailleur_rear`. Omit for the normal bike (Ep01/Ep02 stay pixel-identical). */
  rdDetail?: boolean;
}

interface BodyProps {
  pedalTurns: number;
  roll: number;
  frontRoll: number;
  cogAngle?: number;
  ringAngle?: number;
  drive?: DriveSpec;
  driveTo?: DriveSpec;
  blend?: number;
  chainReveal?: number;
  squeeze?: number;
  lever?: number;
  blur?: number;
  frontBlur?: number;
  freehub?: FreehubSpec;
  rdDetail?: boolean;
  shifterPull?: number;
  shifterRelease?: number;
}

const Body: React.FC<BodyProps> = ({ pedalTurns, roll, frontRoll, cogAngle, ringAngle, drive, driveTo, blend, chainReveal, squeeze, lever, blur, frontBlur, freehub, rdDetail, shifterPull, shifterRelease }) => (
  <>
    <Wheel side="front" angle={frontRoll} blur={frontBlur} />
    <Wheel side="rear" angle={roll} blur={blur} freehub={freehub} bodyAngle={cogAngle} />
    <Frameset />
    <Cockpit lever={lever} shifter={rdDetail} shifterPull={shifterPull} shifterRelease={shifterRelease} />
    <Seating />
    <Brakes squeeze={squeeze} rdDetail={rdDetail} />
    <Drivetrain pedalTurns={pedalTurns} drive={drive} driveTo={driveTo} blend={blend} chainReveal={chainReveal} cogAngle={cogAngle} ringAngle={ringAngle} rdDetail={rdDetail} />
  </>
);

/** Origin: on the ground below the bottom bracket, +X forward, +Z drive side. 1 unit = 100 mm. */
export const Bike: React.FC<BikeProps> = ({
  pedalTurns,
  wheelsRoll = true,
  rollAngle,
  frontRollAngle,
  cogAngle,
  wheelBlur,
  frontWheelBlur,
  ringAngle,
  drive,
  driveTo,
  blend,
  chainReveal,
  motion,
  placeholders,
  squeeze,
  lever,
  freehub,
  rdDetail,
  shifterPull,
  shifterRelease,
  ...focus
}) => {
  const swung = (d: DriveSpec | undefined) => (rdDetail && d ? withSwing(d) : d);
  const a = drivetrainAngles(pedalTurns, blend !== undefined && blend > 0.5 && driveTo ? swung(driveTo) : swung(drive));
  const roll = rollAngle ?? (wheelsRoll ? a.cog : 0);
  const frontRoll = frontRollAngle ?? roll;
  const m = motion ?? {};
    const body: BodyProps = { pedalTurns, roll, frontRoll, cogAngle: cogAngle ?? rollAngle, ringAngle, drive, driveTo, blend, chainReveal, squeeze, lever, blur: wheelBlur, frontBlur: frontWheelBlur ?? wheelBlur, freehub, rdDetail, shifterPull, shifterRelease };
  return (
    <>
      <BikeMotionProvider value={m}>
        <FocusProvider {...focus}>
          <Body {...body} />
        </FocusProvider>
      </BikeMotionProvider>
      {placeholders ? (
        <BikeMotionProvider value={{}}>
          <FocusProvider timeline={placeholders} idPass={focus.idPass} ghostOpacity={focus.ghostOpacity}>
            <Body {...body} freehub={undefined} />
          </FocusProvider>
        </BikeMotionProvider>
      ) : null}
    </>
  );
};
