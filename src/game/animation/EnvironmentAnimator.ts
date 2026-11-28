import type { Environment } from '../rendering/Environment';

export function updateEnvironment(env: Environment, dt: number, time: number, night: number): void {
  for (const tree of env.trees) {
    tree.obj.rotation.z = Math.sin(time * 0.85 + tree.phase) * 0.018 * tree.amp;
    tree.obj.rotation.x = Math.cos(time * 0.62 + tree.phase * 1.3) * 0.012 * tree.amp;
  }
  for (const cloud of env.clouds) {
    cloud.obj.position.x += cloud.speed * dt;
    if (cloud.obj.position.x > 85) cloud.obj.position.x = -85;
  }
  if (env.waterMat) {
    env.waterMat.uniforms.uTime.value = time;
    env.waterMat.uniforms.uNight.value = night;
  }
}
