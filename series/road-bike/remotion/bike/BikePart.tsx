import React from "react";
import { FocusPart } from "../../../../shared";
import { PART_TAGS, type PartId } from "./parts";

/** FocusPart for a reference-bike part: tags (groups) come from the registry in parts.ts. */
export const BikePart: React.FC<{ id: PartId; children?: React.ReactNode }> = ({ id, children }) => (
  <FocusPart id={id} tags={PART_TAGS[id]}>
    {children}
  </FocusPart>
);
