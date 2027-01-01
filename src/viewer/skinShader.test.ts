import { ShaderChunk, ShaderLib } from 'three'
import { describe, expect, it } from 'vitest'
import { DIRECT_DIFFUSE, withSkin } from './skinShader'

describe('withSkin', () => {
  // The shader is three.js's own with lines replaced: an update that renames them would silently
  // turn the skin back to plastic.
  it('finds every line of three.js that it replaces', () => {
    expect(ShaderChunk.lights_physical_pars_fragment.split(DIRECT_DIFFUSE)).toHaveLength(2)
    const shader = withSkin(ShaderLib.physical.fragmentShader)
    expect(shader).toContain('scatteredLight( dot(')
    expect(shader).toContain('diffuseColor.rgb *= 1.0 + mottle')
    expect(shader).toContain('float grain =')
  })
})
