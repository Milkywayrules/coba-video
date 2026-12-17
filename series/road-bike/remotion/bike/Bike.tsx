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
import React from "react";
import { FocusProvider, type FocusProviderProps } from "../../../../shared";
import { Brakes } from "./Brakes";
import { Cockpit, Seating } from "./Cockpit";
import { Drivetrain, drivetrainAngles } from "./Drivetrain";
import { Frameset } from "./Frameset";
import { Wheel } from "./Wheel";

export interface BikeProps extends Omit<FocusProviderProps, "children"> {
  /** Pedal turns so far (1.0 = one full crank revolution). The cog and wheels turn 50/11 times as fast. */
  pedalTurns: number;
  /** Wheels roll with the cassette (default true). */
  wheelsRoll?: boolean;
}

/** Origin: on the ground below the bottom bracket, +X forward, +Z drive side. 1 unit = 100 mm. */
export const Bike: React.FC<BikeProps> = ({ pedalTurns, wheelsRoll = true, ...focus }) => {
  const a = drivetrainAngles(pedalTurns);
  const roll = wheelsRoll ? a.cog : 0;
  return (
    <FocusProvider {...focus}>
      <Wheel side="front" angle={roll} />
      <Wheel side="rear" angle={roll} />
      <Frameset />
      <Cockpit />
      <Seating />
      <Brakes />
      <Drivetrain pedalTurns={pedalTurns} />
    </FocusProvider>
  );
};
