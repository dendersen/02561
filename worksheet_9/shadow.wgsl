@group(1) @binding(0)
var<uniform> lightViewProjection: mat4x4f;

@group(1) @binding(1)
var lightDepth: texture_2d<f32>;

fn shadowVisibility(worldPosition: vec3f, normal: vec3f, toLight: vec3f) -> f32 {
  let clip = lightViewProjection * vec4f(worldPosition, 1.0);
  let ndc = clip.xyz / clip.w;
  let dx = dpdx(ndc);
  let dy = dpdy(ndc);
  let determinant = dx.x * dy.y - dx.y * dy.x;
  let validSlope = abs(determinant) > 1.0e-10;
  let denominator = select(1.0, determinant, validSlope);
  let depthSlope = select(
    vec2f(0.0),
    vec2f(dx.z * dy.y - dy.z * dx.y, dx.x * dy.z - dy.x * dx.z) / denominator,
    validSlope
  );
  if (clip.w <= 0.0) {
    return 1.0;
  }
  if (any(abs(ndc.xy) > vec2f(1.0)) || ndc.z < 0.0 || ndc.z > 1.0) {
    return 1.0;
  }
  let uv = vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  let size = vec2i(textureDimensions(lightDepth));
  let pixel = clamp(vec2i(uv * vec2f(size)), vec2i(0), size - vec2i(1));
  let storedDepth = textureLoad(lightDepth, pixel, 0).r;
  let texelUV = (vec2f(pixel) + vec2f(0.5)) / vec2f(size);
  let texelNDC = vec2f(texelUV.x * 2.0 - 1.0, 1.0 - texelUV.y * 2.0);
  // Compare both depths at the texel center on the receiver's local plane.
  let receiverDepth = ndc.z + dot(depthSlope, texelNDC - ndc.xy);
  let bias = max(0.003 * (1.0 - max(dot(normal, toLight), 0.0)), 0.0005);
  return select(0.0, 1.0, receiverDepth - bias <= storedDepth);
}
