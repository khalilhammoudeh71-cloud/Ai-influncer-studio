export function SpokenImageCallHelp({ superAgent = false }: { superAgent?: boolean }) {
  return <details className="w-full max-w-sm text-xs text-zinc-400">
    <summary className="cursor-pointer">Generate an image by voice</summary>
    <p className="mt-2">
      {superAgent ? 'Set up Speaker Lock in Persona Chat first. ' : 'Turn on Speaker Lock. '}
      Say “Generate an image of a sunset by the sea.” Studio tries GPT Image 2.6 Sunburst first, with Seedream 5.5 available if it’s unavailable.
      Say “using Seedream 5.5” to use that model only.
    </p>
  </details>;
}
