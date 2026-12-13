struct VSOut {
  @builtin(position) position: vec4f,
  @location(0) worldPosition: vec3f,
  @location(1) texcoord: vec2f,
};

struct Uniforms {
  viewProjection: mat4x4f,
  lightPosition: vec4f,
  lightEmission: vec4f,
  lightAmbient: vec4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

@group(0) @binding(1)
var marbleSampler: sampler;

@group(0) @binding(2)
var marbleTexture: texture_2d<f32>;

@vertex
fn main_vs(
  @location(0) position: vec4f,
  @location(1) color: vec4f,
  @location(2) texcoord: vec2f
) -> VSOut {
  return VSOut(uniforms.viewProjection * position, position.xyz, texcoord);
}

@fragment
fn main_fs(
  @location(0) worldPosition: vec3f,
  @location(1) texcoord: vec2f
) -> @location(0) vec4f {
  let marble = textureSample(marbleTexture, marbleSampler, texcoord);
  let normal = vec3f(0.0, 1.0, 0.0);
  let toLight = normalize(uniforms.lightPosition.xyz - worldPosition);
  let visibility = shadowVisibility(worldPosition, normal, toLight);
  let diffuse = uniforms.lightEmission.xyz * max(dot(normal, toLight), 0.0);
  return vec4f(marble.rgb * (uniforms.lightAmbient.xyz + visibility * diffuse), marble.a);
}
