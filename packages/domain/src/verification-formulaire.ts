import { lireAdresse, numeroColonne } from './colonnes.js';
import type { FiltreDeFormulaire, ModeleDeFormulaire } from './formulaire.js';

/**
 * Vérifications d'un modèle de formulaire sans ouvrir aucun fichier : un modèle versionné est
 * vérifié au chargement, avant tout remplissage. Restent au remplissage les vérifications qui
 * demandent les fichiers (structure des sources, onglets du gabarit, formules).
 */
export type ProblemeDeFormulaire =
  | { readonly nature: 'formulaire-vide' }
  | {
      readonly nature: 'identifiant-en-double';
      readonly quoi: 'source' | 'element' | 'parametre';
      readonly id: string;
    }
  | { readonly nature: 'entetes-vides'; readonly source: string }
  | { readonly nature: 'entete-en-double'; readonly source: string; readonly entete: string }
  | { readonly nature: 'source-inconnue'; readonly element: string; readonly source: string }
  | { readonly nature: 'colonne-inconnue'; readonly element: string; readonly colonne: string }
  | { readonly nature: 'parametre-inconnu'; readonly element: string; readonly parametre: string }
  | { readonly nature: 'tableau-sans-colonne'; readonly element: string }
  | {
      readonly nature: 'cible-invalide';
      readonly element: string;
      readonly champ: string;
      readonly valeur: string;
    };

function doublons(valeurs: readonly string[]): string[] {
  return [...new Set(valeurs.filter((valeur, index) => valeurs.indexOf(valeur) !== index))];
}

const valide = (verifier: () => unknown): boolean => {
  try {
    verifier();
    return true;
  } catch {
    return false;
  }
};

const ligneValide = (ligne: number): boolean => Number.isInteger(ligne) && ligne >= 1;

const parametresDes = (filtres: readonly FiltreDeFormulaire[]): string[] =>
  filtres.flatMap((filtre) => ('parametre' in filtre ? [filtre.parametre] : []));

export function verifierModeleDeFormulaire(modele: ModeleDeFormulaire): ProblemeDeFormulaire[] {
  const problemes: ProblemeDeFormulaire[] = [];
  const { sources, champs, tableaux } = modele;
  if (champs.length === 0 && tableaux.length === 0) {
    problemes.push({ nature: 'formulaire-vide' });
  }
  const elements = [...champs.map(({ id }) => id), ...tableaux.map(({ id }) => id)];
  for (const [quoi, ids] of [
    ['source', sources.map(({ id }) => id)],
    ['element', elements],
    ['parametre', modele.parametres],
  ] as const) {
    for (const id of doublons(ids)) problemes.push({ nature: 'identifiant-en-double', quoi, id });
  }
  for (const { id, empreinte } of sources) {
    if (empreinte.entetes.every((entete) => entete === '')) {
      problemes.push({ nature: 'entetes-vides', source: id });
    }
    for (const entete of doublons(empreinte.entetes.filter((e) => e !== ''))) {
      problemes.push({ nature: 'entete-en-double', source: id, entete });
    }
  }

  /** La source et les colonnes lues par un champ ou un tableau. */
  const lecture = (element: string, source: string, colonnes: readonly string[]) => {
    const declaree = sources.find(({ id }) => id === source);
    if (declaree === undefined) {
      problemes.push({ nature: 'source-inconnue', element, source });
      return;
    }
    for (const colonne of new Set(colonnes)) {
      if (!declaree.empreinte.entetes.includes(colonne)) {
        problemes.push({ nature: 'colonne-inconnue', element, colonne });
      }
    }
  };
  const parametres = (element: string, utilises: readonly string[]) => {
    for (const parametre of new Set(utilises)) {
      if (!modele.parametres.includes(parametre)) {
        problemes.push({ nature: 'parametre-inconnu', element, parametre });
      }
    }
  };
  const cible = (element: string, champ: string, valeur: string, correcte: boolean) => {
    if (!correcte) problemes.push({ nature: 'cible-invalide', element, champ, valeur });
  };

  for (const champ of champs) {
    if (champ.nature === 'parametre') {
      parametres(champ.id, [champ.parametre]);
    } else {
      lecture(champ.id, champ.source, [champ.colonne, ...champ.filtres.map((f) => f.colonne)]);
      parametres(champ.id, parametresDes(champ.filtres));
    }
    const { adresse } = champ.cible;
    cible(
      champ.id,
      'adresse',
      adresse,
      valide(() => lireAdresse(adresse)),
    );
  }

  for (const tableau of tableaux) {
    const { id, colonnes, filtres } = tableau;
    if (colonnes.length === 0) problemes.push({ nature: 'tableau-sans-colonne', element: id });
    lecture(id, tableau.source, [
      ...colonnes.map(({ colonne }) => colonne),
      ...filtres.map(({ colonne }) => colonne),
    ]);
    parametres(id, parametresDes(filtres));
    const { premiereLigne, derniereLigne } = tableau.cible;
    cible(id, 'premiereLigne', String(premiereLigne), ligneValide(premiereLigne));
    cible(
      id,
      'derniereLigne',
      String(derniereLigne),
      ligneValide(derniereLigne) && derniereLigne >= premiereLigne,
    );
    for (const { vers } of colonnes) {
      cible(
        id,
        'vers',
        vers,
        valide(() => numeroColonne(vers)),
      );
    }
  }
  return problemes;
}
