struct VSOut {
  @builtin(position) position: vec4f,
  @location(0) texcoord: vec2f,
};

@group(0) @binding(0)
var<uniform> viewProjection: mat4x4f;

@group(0) @binding(2)
var lightDepth: texture_2d<f32>;

@vertex
fn main_vs(
  @location(0) position: vec4f,
  @location(1) color: vec4f,
  @location(2) texcoord: vec2f
) -> VSOut {
  return VSOut(viewProjection * position, texcoord);
}

@fragment
fn main_fs(@location(0) texcoord: vec2f) -> @location(0) vec4f {
  let size = vec2i(textureDimensions(lightDepth));
  let uv = vec2f(texcoord.x, 1.0 - texcoord.y);
  let pixel = clamp(vec2i(uv * vec2f(size)), vec2i(0), size - vec2i(1));
  let depth = textureLoad(lightDepth, pixel, 0).r;
  return vec4f(vec3f(depth), 1.0);
}
