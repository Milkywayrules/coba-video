import { useEffect, useMemo, type DependencyList } from "react";
import type * as THREE from "three";

/** Memoised geometry that is disposed when the component unmounts / the deps change. */
export const useGeometry = (make: () => THREE.BufferGeometry, deps: DependencyList = []): THREE.BufferGeometry => {
  const g = useMemo(make, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => g.dispose(), [g]);
  return g;
};
