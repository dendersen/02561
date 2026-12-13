struct VSOut {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(perspective) worldPosition: vec3f,
};

struct Uniforms {
  mvp: mat4x4f,
  Mtex: mat4x4f,
  lightDirection: vec4f,
  lightEmission: vec4f,
  lightAmbient: vec4f,
  reflective: u32,
  eyePosition: vec4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

@group(0) @binding(1)
var textureSampler: sampler;

@group(0) @binding(2)
var diffuseTexture: texture_cube<f32>;


@vertex
fn main_vs(@location(0) inPos: vec4f) -> VSOut {
  return VSOut(
    uniforms.mvp * inPos,
    (uniforms.Mtex * inPos).xyz
  );
}

@fragment
fn main_fs(
  @location(0) @interpolate(perspective) worldPosition: vec3f
) -> @location(0) vec4f {
  let direction = normalize(worldPosition);
  let v = select(
    -direction,
    normalize(uniforms.eyePosition.xyz - worldPosition),
    uniforms.reflective == 1u
  );
  let reflectionDirection = reflect(-v, direction);
  let textureDirection = select(
    direction,
    reflectionDirection,
    uniforms.reflective == 1u
  );
  let kd = textureSample(diffuseTexture, textureSampler, textureDirection);
  let toLight = normalize(-uniforms.lightDirection.xyz);
  let diffuse = uniforms.lightEmission.xyz * max(dot(direction, toLight), 0.0);
  return vec4f(kd.rgb/* * (uniforms.lightAmbient.xyz + diffuse)*/, kd.a);
}
