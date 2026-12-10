/**
 * Funkel – Texte und Vorlagen (Block 3 ergänzt die Inhalte).
 */
import type { Grammar } from '../../core/content/textgen';

/** Stimmungswörter (klein) und Zeichen für die einfache Stimmungserkennung */
export const MOOD_WORDS = {
  positiv: [
    'schön', 'toll', 'super', 'genial', 'liebe', 'lieben', 'glücklich', 'freue', 'freude', 'herrlich', 'wunderbar', 'perfekt', 'stolz',
    'lecker', 'gemütlich', 'endlich', 'danke', 'dankbar', 'traumhaft', 'großartig', 'klasse', 'mega', 'happy', 'spaß', 'lustig',
    'entspannt', 'sonnig', 'gewonnen', 'geschafft', 'beste', 'besten', 'yay', 'juhu', 'wow', 'grandios', 'zufrieden', 'cool',
  ],
  negativ: [
    'schlecht', 'mies', 'doof', 'blöd', 'traurig', 'ärger', 'ärgerlich', 'nervt', 'nervig', 'hasse', 'furchtbar', 'schrecklich',
    'enttäuscht', 'enttäuschend', 'müde', 'kaputt', 'verloren', 'regen', 'stress', 'krank', 'langweilig', 'teuer', 'leider',
    'sauer', 'wütend', 'katastrophe', 'peinlich', 'mist', 'chaos', 'pleite', 'schade', 'genervt', 'grau', 'frust',
  ],
  positivZeichen: ['😊', '😍', '🥰', '❤', '🎉', '☀', '😄', '😂', '👍', '✨', '💪', '🙌'],
  negativZeichen: ['😞', '😢', '😭', '😡', '👎', '💔', '😩', '🙄'],
};

export const funkelGrammar: Grammar = {};
