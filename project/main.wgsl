struct VSOut {
  @builtin(position) position: vec4f,
  @location(0) color: vec4f,
  @location(1) texcoord: vec2f,
};

struct Uniforms {
  mvp: mat4x4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;
@group(0) @binding(1)
var textureSampler: sampler;
@group(0) @binding(2)
var diffuseTexture: texture_2d<f32>;

@vertex
fn main_vs(
  @location(0) inPos: vec4f,
  @location(1) inColor: vec4f,
  @location(2) inTexcoord: vec2f,
) -> VSOut {
  return VSOut(uniforms.mvp * inPos, inColor, inTexcoord);
}

// Untextured meshes bind a 1x1 white texture, so the vertex color passes through unchanged.
// Texels below half alpha (from FBX transparency masks) are cut out.
@fragment
fn main_fs(
  @location(0) inColor: vec4f,
  @location(1) inTexcoord: vec2f,
) -> @location(0) vec4f {
  let texel = textureSample(diffuseTexture, textureSampler, inTexcoord);
  if (texel.a < 0.5) {
    discard;
  }
  return texel * inColor;
}
