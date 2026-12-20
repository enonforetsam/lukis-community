// Shared by the offline editor, the invite service and both local adapters.
function lukisDesignGuide(knowledge) {
  if (knowledge.version !== 1) throw Error('Unsupported Lukis design guide');
  const lines = ['Lukis design guide · v1',
    'For a new design honour the brief, brand, language, assets and exact copy first. For edits preserve unrelated work. These are defaults within the tools and permissions already available.',
    ...Object.values(knowledge.core),
    'Choose a style to suit the audience. Vary the composition for distinct alternatives. When an Art direction field is available use its exact Lukis name for a matching starting point.'];
  for (const [name, style] of Object.entries(knowledge.styles)) {
    const settings = Object.keys(knowledge.core).map(key => {
      const n = style.tuning[key];
      if (n !== 0 && n !== 1) throw Error('Invalid Lukis design choice for ' + name);
      return style.choices[key][n];
    });
    lines.push('Lukis ' + style.description + '. ' + settings.join(', ') + '.');
  }
  return lines.join('\n');
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = lukisDesignGuide(require('./design-knowledge.json'));
}
