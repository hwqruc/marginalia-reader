import { describe, expect, it } from 'vitest'
import { cleanText, placePopover } from './pdf'

describe('PDF selection cleanup', () => {
  it('joins hard-hyphen line wrapping and preserves in-line punctuation', () => {
    expect(cleanText('inter-\nnational\tstudy\nof an in-line variable [3]')).toBe('international study of an in-line variable [3]')
  })

  it('preserves scientific symbols, references and CJK text', () => {
    expect(cleanText('Δy = β₁x\n[12]   城市')).toBe('Δy = β₁x [12] 城市')
  })
})

describe('floating translation geometry', () => {
  const viewport = {width:1000,height:650}
  it('places the panel below the selection if there is room', () => {
    expect(placePopover({left:40,top:90,bottom:109},350,200,viewport)).toEqual({x:40,y:121})
  })
  it('flips near the bottom and clamps at the right edge', () => {
    expect(placePopover({left:970,top:580,bottom:600},350,200,viewport)).toEqual({x:638,y:368})
  })
})
