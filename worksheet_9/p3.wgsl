struct VSOut {
  @builtin(position) position: vec4f,
  @location(0) worldPosition: vec3f,
  @location(1) normal: vec3f,
};

struct Uniforms {
  mvp: mat4x4f,
  model: mat4x4f,
  lightPosition: vec4f,
  lightEmission: vec4f,
  lightAmbient: vec4f,
  diffuseColor: vec4f,
  specularColor: vec4f,
  material: vec4f,
  eyePosition: vec4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

@fragment
fn main_fs(
  @location(0) worldPosition: vec3f,
  @location(1) normal: vec3f
) -> @location(0) vec4f {
  let surfaceNormal = normalize(normal);
  let toLight = normalize(uniforms.lightPosition.xyz - worldPosition);
  let toEye = normalize(uniforms.eyePosition.xyz - worldPosition);
  let diffuseFactor = max(dot(surfaceNormal, toLight), 0.0);
  let reflectedLight = reflect(-toLight, surfaceNormal);
  let specularFactor = pow(
    max(dot(reflectedLight, toEye), 0.0),
    uniforms.material.z
  );
  let ambient = uniforms.material.x * uniforms.lightAmbient.xyz *
    uniforms.diffuseColor.xyz;
  let diffuse = uniforms.material.x * uniforms.lightEmission.xyz *
    uniforms.diffuseColor.xyz * diffuseFactor;
  let specular = uniforms.material.y * uniforms.lightEmission.xyz *
    uniforms.specularColor.xyz * specularFactor;
  let visibility = shadowVisibility(worldPosition, surfaceNormal, toLight);
  return vec4f(ambient + visibility * (diffuse + specular), 1.0);
}

@vertex
fn main_vs(
  @location(0) inPos: vec4f,
  @location(1) inColor: vec4f,
  @location(2) inNormal: vec4f
) -> VSOut {
  let worldPosition = uniforms.model * inPos;
  let worldNormal = uniforms.model * vec4f(inNormal.xyz, 0.0);
  return VSOut(
    uniforms.mvp * worldPosition,
    worldPosition.xyz,
    normalize(worldNormal.xyz)
  );
}
