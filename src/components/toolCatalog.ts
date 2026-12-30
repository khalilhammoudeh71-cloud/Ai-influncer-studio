import { supportsMedia, type ToolMedia } from './editingTools';
import { soundShelves } from './soundTools';

import { shelves, type Shelf } from '../../shared/studioCatalog';
export { shelves, type Shelf, type ToolCard } from '../../shared/studioCatalog';

export function shelvesForMedia(media: ToolMedia): Shelf[] {
  if (media === 'audio') return soundShelves;
  const first = media === 'image' ? 'Photo editing' : 'Video & voice';
  return shelves
    .map(shelf => ({ ...shelf, cards: shelf.cards.filter(([id]) => supportsMedia(id, media)) }))
    .filter(shelf => shelf.cards.length)
    .sort((a, b) => Number(b.category === first) - Number(a.category === first));
}
