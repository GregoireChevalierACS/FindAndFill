import { texteCellule, type Classeur, type ValeurCellule } from './classeur.js';
import { ecrireAdresse, lireAdresse, numeroColonne } from './colonnes.js';
import { lireDate, type DateIso } from './dates.js';
import type { SourceDuModele } from './modele-remplissage.js';
import { montantDeCellule, type Centimes } from './montant.js';
import type { VueCible } from './remplissage.js';
import { repererTableau, type ChangementStructure, type TableauRepere } from './structure.js';

/**
 * Formulaire : un document à remplir (bon de commande, fiche d'intervention…), et non un tableau
 * de bord. Là où le remplissage mensuel additionne des montants, un formulaire recopie : des
 * paramètres donnés à chaque remplissage (n° de commande, client…), une valeur lue dans une
 * source, et des lignes de source recopiées dans des lignes consécutives du gabarit. Les mêmes
 * garanties s'appliquent : structure des sources vérifiée, provenance de chaque valeur, aucune
 * formule écrasée, et rien de deviné.
 */

export type TypeDeValeur = 'texte' | 'nombre' | 'montant' | 'date';

export type ValeurEcrite =
  | { readonly nature: 'texte'; readonly texte: string }
  | { readonly nature: 'nombre'; readonly nombre: number }
  | { readonly nature: 'montant'; readonly montant: Centimes }
  | { readonly nature: 'date'; readonly date: DateIso };

/** Filtre sur une colonne de la source, par une valeur fixe ou par un paramètre du remplissage. */
export type FiltreDeFormulaire = {
  readonly colonne: string;
  readonly operateur: 'egal' | 'different';
} & ({ readonly valeur: string } | { readonly parametre: string });

export interface CibleDeCellule {
  readonly onglet: string;
  readonly adresse: string;
}

export type ChampDeFormulaire =
  | {
      readonly id: string;
      readonly nature: 'parametre';
      readonly parametre: string;
      readonly cible: CibleDeCellule;
    }
  | {
      /** Une colonne de l'unique ligne retenue par les filtres : ni zéro, ni plusieurs. */
      readonly id: string;
      readonly nature: 'colonne';
      readonly source: string;
      readonly filtres: readonly FiltreDeFormulaire[];
      readonly colonne: string;
      readonly type: TypeDeValeur;
      readonly cible: CibleDeCellule;
    };

/** Les lignes retenues d'une source, recopiées à partir de `premiereLigne`, sans dépasser la dernière. */
export interface TableauDeFormulaire {
  readonly id: string;
  readonly source: string;
  readonly filtres: readonly FiltreDeFormulaire[];
  readonly cible: {
    readonly onglet: string;
    readonly premiereLigne: number;
    readonly derniereLigne: number;
  };
  /** Pour chaque colonne de la source : son type, et la colonne du gabarit (« A », « B »…). */
  readonly colonnes: readonly {
    readonly colonne: string;
    readonly type: TypeDeValeur;
    readonly vers: string;
  }[];
}

export interface ModeleDeFormulaire {
  readonly nom: string;
  readonly sources: readonly SourceDuModele[];
  /** Noms des paramètres attendus à chaque remplissage. */
  readonly parametres: readonly string[];
  readonly champs: readonly ChampDeFormulaire[];
  readonly tableaux: readonly TableauDeFormulaire[];
}

/** Origine d'une valeur écrite : le champ ou le tableau, et les lignes sources (à partir de 1). */
export interface ProvenanceDeFormulaire {
  readonly element: string;
  /** null pour un paramètre. */
  readonly source: string | null;
  readonly lignes: readonly number[];
}

export interface CelluleDeFormulaire {
  readonly onglet: string;
  readonly adresse: string;
  readonly valeur: ValeurEcrite;
  readonly provenance: ProvenanceDeFormulaire;
}

export type ErreurDeFormulaire =
  | { readonly nature: 'source-absente'; readonly source: string }
  | {
      readonly nature: 'structure-modifiee';
      readonly source: string;
      readonly changements: readonly ChangementStructure[];
    }
  | { readonly nature: 'parametre-manquant'; readonly element: string; readonly parametre: string }
  | { readonly nature: 'source-inconnue'; readonly element: string; readonly source: string }
  | { readonly nature: 'colonne-inconnue'; readonly element: string; readonly colonne: string }
  | {
      readonly nature: 'onglet-cible-introuvable';
      readonly element: string;
      readonly onglet: string;
    }
  | { readonly nature: 'aucune-ligne'; readonly element: string }
  | {
      readonly nature: 'plusieurs-lignes';
      readonly element: string;
      readonly lignes: readonly number[];
    }
  | {
      readonly nature: 'trop-de-lignes';
      readonly element: string;
      readonly lignes: number;
      readonly capacite: number;
    }
  | {
      readonly nature: 'valeur-illisible';
      readonly element: string;
      readonly ligne: number;
      readonly colonne: string;
      readonly type: TypeDeValeur;
      readonly valeur: string;
    }
  | {
      readonly nature: 'cible-formule' | 'cible-en-double';
      readonly element: string;
      readonly onglet: string;
      readonly adresse: string;
    };

export type ResultatFormulaire =
  | { readonly ok: true; readonly cellules: readonly CelluleDeFormulaire[] }
  | { readonly ok: false; readonly erreurs: readonly ErreurDeFormulaire[] };

const NOMBRE = /^[+-]?\d+(?:[.,]\d+)?$/;

/** Lit une valeur selon son type, ou null si elle n'en est pas une. Une quantité vide n'en est pas une. */
export function lireValeur(valeur: ValeurCellule, type: TypeDeValeur): ValeurEcrite | null {
  switch (type) {
    case 'texte':
      return { nature: 'texte', texte: texteCellule(valeur) };
    case 'nombre': {
      // Un nombre de la source passe par son texte : 2.5 devient « 2.5 », l'infini est refusé.
      const texte = texteCellule(valeur).replace(/\s/g, '');
      return NOMBRE.test(texte)
        ? { nature: 'nombre', nombre: Number(texte.replace(',', '.')) }
        : null;
    }
    case 'montant': {
      const montant = montantDeCellule(valeur);
      return montant === null ? null : { nature: 'montant', montant };
    }
    case 'date': {
      const date = lireDate(valeur);
      return date === null ? null : { nature: 'date', date };
    }
  }
}

interface LigneLue {
  readonly numero: number;
  readonly valeurs: readonly ValeurCellule[];
}

function lignesDe({ feuille, ligneEntetes }: TableauRepere): LigneLue[] {
  return feuille.lignes
    .map((valeurs, index) => ({ valeurs, numero: index + 1 }))
    .slice(ligneEntetes + 1)
    .filter(({ valeurs }) => valeurs.some((valeur) => texteCellule(valeur) !== ''));
}

class Remplissage {
  readonly erreurs: ErreurDeFormulaire[] = [];
  private readonly cellules = new Map<string, CelluleDeFormulaire>();
  private readonly doublons = new Set<string>();

  constructor(
    private readonly tableaux: ReadonlyMap<string, TableauRepere>,
    private readonly declarees: ReadonlySet<string>,
    private readonly parametres: ReadonlyMap<string, string>,
    private readonly onglets: readonly string[],
  ) {}

  private parametre(element: string, nom: string): string | null {
    const valeur = this.parametres.get(nom);
    if (valeur === undefined) {
      this.erreurs.push({ nature: 'parametre-manquant', element, parametre: nom });
      return null;
    }
    return valeur;
  }

  private ecrire(cellule: CelluleDeFormulaire): void {
    const cle = `${cellule.onglet}!${cellule.adresse}`;
    const existante = this.cellules.get(cle);
    if (existante === undefined) {
      this.cellules.set(cle, cellule);
    } else if (!this.doublons.has(cle)) {
      this.doublons.add(cle);
      this.erreurs.push({
        nature: 'cible-en-double',
        element: cellule.provenance.element,
        onglet: cellule.onglet,
        adresse: cellule.adresse,
      });
    }
  }

  private ongletConnu(element: string, onglet: string): boolean {
    if (this.onglets.includes(onglet)) return true;
    this.erreurs.push({ nature: 'onglet-cible-introuvable', element, onglet });
    return false;
  }

  /** Le tableau repéré de la source, ses colonnes vérifiées ; null en cas d'erreur, déjà notée. */
  private source(element: string, source: string, colonnes: readonly string[]) {
    if (!this.declarees.has(source)) {
      this.erreurs.push({ nature: 'source-inconnue', element, source });
      return null;
    }
    const tableau = this.tableaux.get(source);
    // Source absente ou de structure modifiée : l'erreur a été notée une fois, pour la source.
    if (tableau === undefined) return null;
    const inconnues = [...new Set(colonnes)].filter((colonne) => !tableau.colonnes.has(colonne));
    for (const colonne of inconnues) {
      this.erreurs.push({ nature: 'colonne-inconnue', element, colonne });
    }
    return inconnues.length === 0 ? tableau : null;
  }

  /** Les lignes retenues par les filtres ; null si un paramètre manque. */
  private retenues(
    element: string,
    tableau: TableauRepere,
    filtres: readonly FiltreDeFormulaire[],
  ): LigneLue[] | null {
    const attendus: { indice: number; valeur: string; egal: boolean }[] = [];
    for (const filtre of filtres) {
      const valeur =
        'parametre' in filtre ? this.parametre(element, filtre.parametre) : filtre.valeur;
      if (valeur === null) return null;
      attendus.push({
        // Les colonnes ont été vérifiées avant lecture : l'indice existe toujours.
        indice: tableau.colonnes.get(filtre.colonne) as number,
        valeur,
        egal: filtre.operateur === 'egal',
      });
    }
    return lignesDe(tableau).filter(({ valeurs }) =>
      attendus.every(
        ({ indice, valeur, egal }) => (texteCellule(valeurs[indice] ?? null) === valeur) === egal,
      ),
    );
  }

  private valeur(
    element: string,
    tableau: TableauRepere,
    ligne: LigneLue,
    colonne: string,
    type: TypeDeValeur,
  ): ValeurEcrite | null {
    // Les colonnes ont été vérifiées avant lecture ; une ligne plus courte a ses cellules vides.
    const brute = ligne.valeurs[tableau.colonnes.get(colonne) as number] ?? null;
    const lue = lireValeur(brute, type);
    if (lue === null) {
      this.erreurs.push({
        nature: 'valeur-illisible',
        element,
        ligne: ligne.numero,
        colonne,
        type,
        valeur: texteCellule(brute),
      });
    }
    return lue;
  }

  champ(champ: ChampDeFormulaire): void {
    const { id, cible } = champ;
    if (!this.ongletConnu(id, cible.onglet)) return;
    const adresse = ecrireAdresse(lireAdresse(cible.adresse));
    if (champ.nature === 'parametre') {
      const texte = this.parametre(id, champ.parametre);
      if (texte === null) return;
      this.ecrire({
        onglet: cible.onglet,
        adresse,
        valeur: { nature: 'texte', texte },
        provenance: { element: id, source: null, lignes: [] },
      });
      return;
    }
    const colonnes = [champ.colonne, ...champ.filtres.map(({ colonne }) => colonne)];
    const tableau = this.source(id, champ.source, colonnes);
    if (tableau === null) return;
    const lignes = this.retenues(id, tableau, champ.filtres);
    if (lignes === null) return;
    const [ligne, ...autres] = lignes;
    if (ligne === undefined) {
      this.erreurs.push({ nature: 'aucune-ligne', element: id });
      return;
    }
    if (autres.length > 0) {
      this.erreurs.push({
        nature: 'plusieurs-lignes',
        element: id,
        lignes: lignes.map(({ numero }) => numero),
      });
      return;
    }
    const valeur = this.valeur(id, tableau, ligne, champ.colonne, champ.type);
    if (valeur === null) return;
    this.ecrire({
      onglet: cible.onglet,
      adresse,
      valeur,
      provenance: { element: id, source: champ.source, lignes: [ligne.numero] },
    });
  }

  tableau(definition: TableauDeFormulaire): void {
    const { id, cible } = definition;
    if (!this.ongletConnu(id, cible.onglet)) return;
    const colonnes = [
      ...definition.colonnes.map(({ colonne }) => colonne),
      ...definition.filtres.map(({ colonne }) => colonne),
    ];
    const tableau = this.source(id, definition.source, colonnes);
    if (tableau === null) return;
    const lignes = this.retenues(id, tableau, definition.filtres);
    if (lignes === null) return;
    const capacite = cible.derniereLigne - cible.premiereLigne + 1;
    if (lignes.length === 0) {
      this.erreurs.push({ nature: 'aucune-ligne', element: id });
      return;
    }
    if (lignes.length > capacite) {
      // Rien n'est écrit : un bon de commande tronqué serait pire qu'un bon refusé.
      this.erreurs.push({ nature: 'trop-de-lignes', element: id, lignes: lignes.length, capacite });
      return;
    }
    lignes.forEach((ligne, rang) => {
      for (const { colonne, type, vers } of definition.colonnes) {
        const valeur = this.valeur(id, tableau, ligne, colonne, type);
        if (valeur === null) continue;
        this.ecrire({
          onglet: cible.onglet,
          adresse: ecrireAdresse({
            colonne: numeroColonne(vers),
            ligne: cible.premiereLigne + rang,
          }),
          valeur,
          provenance: { element: id, source: definition.source, lignes: [ligne.numero] },
        });
      }
    });
  }

  resultat(): readonly CelluleDeFormulaire[] {
    return [...this.cellules.values()];
  }
}

/**
 * Calcule, sans rien écrire, les cellules du formulaire et l'origine de chaque valeur, pour les
 * paramètres donnés. Toute anomalie est renvoyée en erreur, et alors rien n'est à écrire.
 */
export function remplirFormulaire(
  modele: ModeleDeFormulaire,
  sources: ReadonlyMap<string, Classeur>,
  parametres: ReadonlyMap<string, string>,
  cible: VueCible,
): ResultatFormulaire {
  const erreursDesSources: ErreurDeFormulaire[] = [];
  const tableaux = new Map<string, TableauRepere>();
  for (const source of modele.sources) {
    const classeur = sources.get(source.id);
    if (classeur === undefined) {
      erreursDesSources.push({ nature: 'source-absente', source: source.id });
      continue;
    }
    const reperage = repererTableau(classeur, source.empreinte);
    if (reperage.ok) {
      tableaux.set(source.id, reperage.tableau);
    } else {
      erreursDesSources.push({
        nature: 'structure-modifiee',
        source: source.id,
        changements: reperage.changements,
      });
    }
  }

  const remplissage = new Remplissage(
    tableaux,
    new Set(modele.sources.map(({ id }) => id)),
    parametres,
    cible.onglets(),
  );
  for (const champ of modele.champs) remplissage.champ(champ);
  for (const tableau of modele.tableaux) remplissage.tableau(tableau);

  const cellules = remplissage.resultat();
  const formules: ErreurDeFormulaire[] = cellules
    .filter(({ onglet, adresse }) => cible.contenu(onglet, adresse) === 'formule')
    .map(({ onglet, adresse, provenance }) => ({
      nature: 'cible-formule',
      element: provenance.element,
      onglet,
      adresse,
    }));

  const erreurs = [...erreursDesSources, ...remplissage.erreurs, ...formules];
  return erreurs.length > 0 ? { ok: false, erreurs } : { ok: true, cellules };
}
