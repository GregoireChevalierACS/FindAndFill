import {
  remplirFormulaire,
  type CelluleDeFormulaire,
  type Classeur,
  type ErreurDeFormulaire,
  type ModeleDeFormulaire,
} from '@findandfill/domain';
import type {
  FichierEntrant,
  GabaritDeFormulaire,
  LecteurSources,
  OuvreurDeFormulaire,
} from './ports.js';

export interface DemandeDeFormulaire {
  readonly modele: ModeleDeFormulaire;
  /** Fichier fourni pour chaque source du modèle, par identifiant de source. */
  readonly sources: ReadonlyMap<string, FichierEntrant>;
  /** Valeur de chaque paramètre du modèle : n° de commande, client… */
  readonly parametres: ReadonlyMap<string, string>;
  readonly gabarit: FichierEntrant;
}

export type ErreurDePreparationDeFormulaire =
  | ErreurDeFormulaire
  | { readonly nature: 'fichier-illisible'; readonly fichier: string; readonly detail: string };

export type PreparationDeFormulaire =
  | { readonly ok: false; readonly erreurs: readonly ErreurDePreparationDeFormulaire[] }
  | {
      readonly ok: true;
      /** Ce qui sera écrit, avec l'origine de chaque valeur. */
      readonly cellules: readonly CelluleDeFormulaire[];
      /** Écrit le gabarit rempli : rien n'est écrit avant. */
      readonly confirmer: () => Promise<Uint8Array>;
    };

const detail = (erreur: unknown): string =>
  erreur instanceof Error ? erreur.message : String(erreur);

/**
 * Lit les sources et le gabarit, puis calcule le formulaire sans rien écrire. Un fichier
 * illisible devient une erreur, pas une exception.
 */
export async function preparerFormulaire(
  demande: DemandeDeFormulaire,
  ports: { readonly lecteur: LecteurSources; readonly ouvreur: OuvreurDeFormulaire },
): Promise<PreparationDeFormulaire> {
  const erreurs: ErreurDePreparationDeFormulaire[] = [];
  const illisible = (fichier: FichierEntrant, erreur: unknown) => {
    erreurs.push({ nature: 'fichier-illisible', fichier: fichier.nom, detail: detail(erreur) });
  };

  const lectures = await Promise.all(
    [...demande.sources].map(async ([id, fichier]): Promise<[string, Classeur] | null> => {
      try {
        return [id, await ports.lecteur.lire(fichier)];
      } catch (erreur) {
        illisible(fichier, erreur);
        return null;
      }
    }),
  );
  let gabarit: GabaritDeFormulaire | null = null;
  try {
    gabarit = await ports.ouvreur.ouvrir(demande.gabarit);
  } catch (erreur) {
    illisible(demande.gabarit, erreur);
  }
  if (gabarit === null || erreurs.length > 0) return { ok: false, erreurs };

  const sources = new Map(lectures.filter((lecture) => lecture !== null));
  const resultat = remplirFormulaire(demande.modele, sources, demande.parametres, gabarit);
  if (!resultat.ok) return { ok: false, erreurs: resultat.erreurs };
  const ouvert = gabarit;
  return {
    ok: true,
    cellules: resultat.cellules,
    confirmer: () => ouvert.ecrireDesValeurs(resultat.cellules),
  };
}
