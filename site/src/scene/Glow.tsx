import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { HalfFloatType, Vector2, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/** Draws the scene with a soft glow around bright edges. */
export function Glow() {
  const { gl, scene, camera, size, viewport } = useThree();

  const composer = useMemo(() => {
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    const made = new EffectComposer(gl, target);
    made.addPass(new RenderPass(scene, camera));
    made.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.42, 0.45, 0.3));
    made.addPass(new OutputPass());
    return made;
  }, [gl, scene, camera]);

  useEffect(() => {
    composer.setPixelRatio(viewport.dpr);
    composer.setSize(size.width, size.height);
  }, [composer, size.width, size.height, viewport.dpr]);

  // A priority above 0 replaces the normal render.
  useFrame((_, delta) => composer.render(delta), 1);
  return null;
}
