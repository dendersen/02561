struct Uniforms {
  viewProjection: mat4x4f,
  model: mat4x4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

@vertex
fn main_vs(@location(0) position: vec4f) -> @builtin(position) vec4f {
  return uniforms.viewProjection * uniforms.model * position;
}

@fragment
fn main_fs(@builtin(position) position: vec4f) -> @location(0) vec4f {
  return vec4f(vec3f(position.z), 1.0);
}
