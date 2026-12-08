/** The style guide editor sections (navigation + preview anchors). */
export type SectionId = 'brand' | 'colors' | 'typography' | 'spacing' | 'components' | 'guidelines'

export const SECTIONS: { id: SectionId; label: string; hint: string }[] = [
  { id: 'brand', label: 'Brand', hint: 'Name, description, voice' },
  { id: 'colors', label: 'Colors', hint: 'Palette & semantic tokens' },
  { id: 'typography', label: 'Typography', hint: 'Fonts & type scale' },
  { id: 'spacing', label: 'Spacing & shape', hint: 'Spacing, radius, shadows, breakpoints' },
  { id: 'components', label: 'Components', hint: 'Buttons, inputs, cards' },
  { id: 'guidelines', label: 'Guidelines', hint: "Do's, don'ts, accessibility" },
]
