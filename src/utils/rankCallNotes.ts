import type { PersonaMemoryNote } from './personaMemory';

// Providers only receive the first 8–12 notes. Keep explicit pins first,
// then surface older details relevant to the caller's current topic.
export function rankCallNotes(notes: PersonaMemoryNote[], history: {role:string; content:string}[]) {
  const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []);
  const topic = words(history.filter(turn => turn.role === 'user').slice(-3)
    .map(turn => turn.content.slice(-500)).join(' '));
  return notes.map(note => {
    const matches = [...words(note.text)].filter(word => topic.has(word)).length;
    const priority = note.source === 'default' ? 0 : note.pinned ? 3 : matches ? 2 : 1;
    return { note, priority, matches };
  }).sort((a,b) => b.priority - a.priority || b.matches - a.matches)
    .slice(0,30).map(({note}) => note.text);
}
