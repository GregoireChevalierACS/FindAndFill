import type {
  CelluleARemplir,
  CelluleDeFormulaire,
  Classeur,
  TexteDuPdf,
  VueCible,
} from '@findandfill/domain';

/** Un fichier fourni par l'utilisateur : son nom (pour l'extension et les messages) et son contenu. */
export interface FichierEntrant {
  readonly nom: string;
  readonly octets: Uint8Array;
}

/** Lit un fichier source (Excel, CSV, FEC…) en vue neutre. Rejette si le fichier est illisible. */
export interface LecteurSources {
  lire(fichier: FichierEntrant): Promise<Classeur>;
}

/** Gabarit ouvert : consultable sans modification, puis écrit en une fois. */
export interface GabaritOuvert extends VueCible {
  /** Renvoie le contenu du gabarit rempli ; seules les cellules données changent. */
  ecrire(cellules: readonly CelluleARemplir[]): Promise<Uint8Array>;
}

export interface OuvreurGabarit {
  ouvrir(fichier: FichierEntrant): Promise<GabaritOuvert>;
}

/** Gabarit de formulaire ouvert : consultable sans modification, puis écrit en une fois. */
export interface GabaritDeFormulaire extends VueCible {
  /** Renvoie le gabarit rempli : textes, nombres, montants, dates ; seules ces cellules changent. */
  ecrireDesValeurs(
    cellules: readonly Pick<CelluleDeFormulaire, 'onglet' | 'adresse' | 'valeur'>[],
  ): Promise<Uint8Array>;
}

export interface OuvreurDeFormulaire {
  ouvrir(fichier: FichierEntrant): Promise<GabaritDeFormulaire>;
}

/** Extrait le texte d'un PDF, fragment par fragment, avec sa position. Rejette si le fichier est illisible. */
export interface LecteurPdf {
  lire(fichier: FichierEntrant): Promise<TexteDuPdf>;
}
