// <Scene3D>: the R3F canvas every 3D scene runs in. Sets up background, toon key light, shadows, and the camera pose.
import React, { useLayoutEffect, useMemo } from "react";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { BibleProvider, hasGradientBackdrop, useBible } from "./bible";
import type { CameraPose } from "./camera";
import { CAMERA_DISTANCE, GHOST_NEAR_FADE, GHOST_OPACITY, GHOST_VIEWPORT, GHOST_WINDOW } from "./toon";

const AMBIENT = 0.34;

const CameraRig: React.FC<{ pose: CameraPose }> = ({ pose }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const { safe_zones: safe, ghost } = useBible();
  const { position, target, fov } = pose;
  // The Ghost is drawn inside the side margins and the stage zone only (see GHOST_WINDOW): a small allowance outside the
  // zone, because the Ghost fades softly towards the window edge.
  GHOST_VIEWPORT.value.set(size.width, size.height);
  GHOST_WINDOW.value.set(safe.side_margin - 0.02, safe.stage_zone[0] - 0.05, 1 - safe.side_margin + 0.02, safe.stage_zone[1] + 0.04);
  // Distance-based Ghost opacity (bible ghost.opacity_far / opacity_near): far wide shots a little fainter, macro shots a little stronger.
  CAMERA_DISTANCE.value = Math.hypot(position[0] - target[0], position[1] - target[1], position[2] - target[2]);
  GHOST_OPACITY.value.set(ghost.opacity_far ?? ghost.opacity, ghost.opacity_near ?? ghost.opacity, ghost.distance_near, ghost.distance_far);
  GHOST_NEAR_FADE.value.set(ghost.near_fade?.[0] ?? 0, ghost.near_fade?.[1] ?? 0.001);
  useLayoutEffect(() => {
    camera.position.set(...position);
    camera.fov = fov;
    camera.near = 0.5;
    camera.far = 300;
    camera.lookAt(...target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }, [camera, position[0], position[1], position[2], target[0], target[1], target[2], fov]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

export interface Scene3DProps {
  width: number;
  height: number;
  pose: CameraPose;
  /** Cast shadows from the key light. Default true. */
  shadows?: boolean;
  /** Key light direction (position of the light looking at the origin). */
  lightPosition?: [number, number, number];
  /** Half size (world units) of the area the key light's shadow map covers around `lightTarget`. Default 6. */
  shadowExtent?: number;
  /** Point the key light (and its shadow map) is centred on: follow the subject when it travels far from the origin. Default: the origin. */
  lightTarget?: [number, number, number];
  children?: React.ReactNode;
}

export const Scene3D: React.FC<Scene3DProps> = ({
  width,
  height,
  pose,
  shadows = true,
  lightPosition = [-6, 10, 9],
  shadowExtent = 6,
  lightTarget = [0, 0, 0],
  children,
}) => {
  const bible = useBible();
  // The key light and its target are real scene objects (the target must be in the scene graph to get its matrix updated), so the
  // light direction and the shadow map are a pure function of the props on every render, including a tab's very first one.
  const light = useMemo(() => new THREE.DirectionalLight(), []);
  return (
    <ThreeCanvas
      width={width}
      height={height}
      flat
      shadows={shadows ? { type: THREE.PCFShadowMap } : false}
      dpr={1}
      gl={{ antialias: true }}
      camera={{ fov: pose.fov, near: 0.5, far: 300, position: pose.position }}
    >
      <BibleProvider bible={bible}>
        {/* gradient backdrop: the CSS background of the composition shows through the (transparent) canvas */}
        {hasGradientBackdrop(bible) ? null : <color attach="background" args={[bible.palette.background]} />}
        <CameraRig pose={pose} />
        {/* Key light drives the toon bands (N.L); a little ambient keeps shadows readable instead of black.
            Intensities are x pi to cancel the Lambert 1/pi; top band = ambient + key = pi, i.e. the exact palette color. */}
        <ambientLight intensity={Math.PI * AMBIENT} />
        <primitive
          object={light}
          position={[lightPosition[0] + lightTarget[0], lightPosition[1] + lightTarget[1], lightPosition[2] + lightTarget[2]]}
          intensity={Math.PI * (1 - AMBIENT)}
          castShadow={shadows}
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-shadowExtent}
          shadow-camera-right={shadowExtent}
          shadow-camera-top={shadowExtent}
          shadow-camera-bottom={-shadowExtent}
          shadow-camera-near={1}
          shadow-camera-far={40 + shadowExtent * 4}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
        />
        <primitive object={light.target} position={lightTarget} />
        {children}
      </BibleProvider>
    </ThreeCanvas>
  );
};
