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
//   motion       per-part offsets / scale (drop-ins, the inflating penny-farthing wheel)
//   placeholders Focus states of a second, motion-free copy of the bike: the Ghost that stays behind where a part will land
//   drive/driveTo/blend  which cog + chainring the chain is on, and the morph between two (shifting gears)
//   chainReveal  the chain streams in; squeeze/lever  brake pads clamp, levers pull
import React from "react";
import { FocusProvider, type FocusKeyframe, type FocusProviderProps } from "../../../../shared";
import { Brakes } from "./Brakes";
import { BikeMotionProvider, resolveMotion, type BikeMotion } from "./BikePart";
import { Cockpit, Seating } from "./Cockpit";
import { Drivetrain, PennyCranks, drivetrainAngles } from "./Drivetrain";
import type { DriveSpec } from "./driveline";
import { Frameset } from "./Frameset";
import { FRONT_AXLE, MM } from "./dims";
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
  /** Ghost cranks + pedals on the front hub (the first bikes): fade-in 0..1 and crank angle in rad. */
  pennyCranks?: { appear: number; angle: number };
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
}

const Body: React.FC<BodyProps> = ({ pedalTurns, roll, frontRoll, cogAngle, ringAngle, drive, driveTo, blend, chainReveal, squeeze, lever, blur, frontBlur }) => (
  <>
    <Wheel side="front" angle={frontRoll} blur={frontBlur} />
    <Wheel side="rear" angle={roll} blur={blur} />
    <Frameset />
    <Cockpit lever={lever} />
    <Seating />
    <Brakes squeeze={squeeze} />
    <Drivetrain pedalTurns={pedalTurns} drive={drive} driveTo={driveTo} blend={blend} chainReveal={chainReveal} cogAngle={cogAngle} ringAngle={ringAngle} />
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
  pennyCranks,
  ...focus
}) => {
  const a = drivetrainAngles(pedalTurns, blend !== undefined && blend > 0.5 && driveTo ? driveTo : drive);
  const roll = rollAngle ?? (wheelsRoll ? a.cog : 0);
  const frontRoll = frontRollAngle ?? roll;
  const m = motion ?? {};
  const fw = resolveMotion(m, "wheel_front", ["wheels"]);
  const body: BodyProps = { pedalTurns, roll, frontRoll, cogAngle: cogAngle ?? rollAngle, ringAngle, drive, driveTo, blend, chainReveal, squeeze, lever, blur: wheelBlur, frontBlur: frontWheelBlur ?? wheelBlur };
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
            <Body {...body} />
          </FocusProvider>
        </BikeMotionProvider>
      ) : null}
      {pennyCranks ? (
        <PennyCranks
          appear={pennyCranks.appear}
          angle={pennyCranks.angle}
          position={[FRONT_AXLE[0] * MM + (fw?.dx ?? 0), FRONT_AXLE[1] * MM + (fw?.dy ?? 0), 0]}
        />
      ) : null}
    </>
  );
};
